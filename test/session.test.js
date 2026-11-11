const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {encode, createParser} = require('../src/common/protocol');

const PORT = 18080 + Math.floor(Math.random() * 1000);
const PWD = 'mot-de-passe-fictif';
let serverProcess;
let serverOutput = '';
let tmpDir;

test.before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-session-'));
    serverProcess = spawn('node', ['src/server/server.js'], {
        env: {...process.env, PORT: String(PORT), DB_PATH: path.join(tmpDir, 'chat.db'), BCRYPT_COST: '4', DEBUG: 'action'}
    });
    serverProcess.stdout.on('data', (d) => (serverOutput += d));
    serverProcess.stderr.on('data', (d) => (serverOutput += d));
    await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('le serveur ne démarre pas')), 5000);
        serverProcess.stdout.on('data', (d) => {
            if (String(d).includes('Server listening')) {
                clearTimeout(timer);
                resolve();
            }
        });
    });
});

test.after(() => {
    serverProcess.kill();
    fs.rmSync(tmpDir, {recursive: true, force: true});
});

function connect() {
    return new Promise((resolve) => {
        const socket = net.connect(PORT, '127.0.0.1');
        const received = [];
        const waiters = [];
        socket.on('data', createParser((msg) => {
            received.push(msg);
            waiters.slice().forEach((w) => w());
        }, () => {}));
        const client = {
            socket,
            received,
            send: (msg) => socket.write(encode(msg)),
            waitFor(predicate) {
                return new Promise((res, rej) => {
                    const timer = setTimeout(() => rej(new Error('timeout, reçu : ' + JSON.stringify(received))), 3000);
                    const check = () => {
                        const found = received.find(predicate);
                        if (found) {
                            clearTimeout(timer);
                            waiters.splice(waiters.indexOf(check), 1);
                            res(found);
                        }
                    };
                    waiters.push(check);
                    check();
                });
            },
            close: () => new Promise((res) => { socket.once('close', res); socket.end(); })
        };
        socket.on('connect', () => resolve(client));
    });
}

async function createAccount(name) {
    const c = await connect();
    c.send({action: 'register', name, password: PWD});
    const r = await c.waitFor((m) => m.action === 'auth-result');
    assert.equal(r.ok, true);
    await c.close();
}

async function login(name, password = PWD) {
    const c = await connect();
    c.send({action: 'auth', name, password});
    c.waitFor((m) => m.action === 'auth-result' && m.ok).then(() => c.send({action: 'client-hello', sender: name})).catch(() => {});
    return c;
}

test('avant authentification : les commandes de messagerie sont refusées', async () => {
    const c = await connect();
    c.send({action: 'client-list-clients', sender: 'alice'});
    const err = await c.waitFor((m) => m.action === 'server-error');
    assert.equal(err.msg, 'Authentication required');
    await c.close();
});

test('mauvais mot de passe : auth-failed, et la messagerie reste fermée', async () => {
    await createAccount('alice');
    const c = await login('alice', 'mauvais-mot-de-passe');
    const r = await c.waitFor((m) => m.action === 'auth-result');
    assert.deepEqual([r.ok, r.code], [false, 'auth-failed']);
    c.send({action: 'client-broadcast', sender: 'alice', msg: 'coucou'});
    await c.waitFor((m) => m.action === 'server-error');
    await c.close();
});

test('authentification réussie : la messagerie est ouverte', async () => {
    const c = await login('alice');
    const r = await c.waitFor((m) => m.action === 'auth-result');
    assert.deepEqual([r.ok, r.code], [true, 'ok']);
    await c.waitFor((m) => m.action === 'server-hello');
    c.send({action: 'client-list-clients', sender: 'alice'});
    const list = await c.waitFor((m) => m.action === 'server-list-clients' && m.cmd === undefined && m.clients.includes('alice'));
    assert.ok(list.clients.includes('alice'));
    await c.close();
});

test('hello après authentification : le serveur répond avec le nom de la session, pas avec sender', async () => {
    const c = await login('alice');
    await c.waitFor((m) => m.action === 'server-hello');
    c.send({action: 'client-hello', sender: 'bob'});
    await c.waitFor((m) => m.action === 'server-hello' && m !== c.received.find((x) => x.action === 'server-hello'));
    assert.ok(c.received.filter((m) => m.action === 'server-hello').every((m) => m.sender === 'alice'));
    await c.close();
});

test('hello avant authentification : refusé', async () => {
    const c = await connect();
    c.send({action: 'client-hello', sender: 'alice'});
    const err = await c.waitFor((m) => m.action === 'server-error');
    assert.equal(err.msg, 'Authentication required');
    await c.close();
});

test('usurpation : le champ sender est ignoré, seule la session compte', async () => {
    await createAccount('bob');
    const alice = await login('alice');
    const bob = await login('bob');
    await alice.waitFor((m) => m.action === 'server-hello');
    await bob.waitFor((m) => m.action === 'server-hello');

    alice.send({action: 'client-send', sender: 'bob', dest: 'bob', msg: 'message truqué'});
    const received = await bob.waitFor((m) => m.action === 'server-send');
    assert.equal(received.sender, 'alice'); 

    alice.send({action: 'cgroupe', sender: 'alice', group: 'g1'});
    await alice.waitFor((m) => m.action === 'server-create-group');
    alice.send({action: 'msgs', sender: 'bob', group: 'g1'});
    const err = await alice.waitFor((m) => m.action === 'server-error' && /identity/i.test(m.msg));
    assert.ok(err);
    await alice.close();
    await bob.close();
});

test('un même compte ne peut pas ouvrir deux sessions', async () => {
    const first = await login('alice');
    await first.waitFor((m) => m.action === 'server-hello');
    const second = await login('alice');
    const r = await second.waitFor((m) => m.action === 'auth-result');
    assert.deepEqual([r.ok, r.code], [false, 'already-connected']);
    await first.close();
    await second.close();
});

test('fermeture : la session est effacée, le compte peut se reconnecter', async () => {
    const bob = await login('bob');
    await bob.waitFor((m) => m.action === 'server-hello');
    const alice = await login('alice');
    await alice.waitFor((m) => m.action === 'server-hello');
    await alice.close();
    await bob.waitFor((m) => m.action === 'server-user-disconnected' && m.sender === 'alice');

    bob.send({action: 'client-list-clients', sender: 'bob', cmd: true});
    const list = await bob.waitFor((m) => m.action === 'server-list-clients' && m.cmd === true);
    assert.ok(!list.clients.includes('alice'));

    const again = await login('alice');
    const r = await again.waitFor((m) => m.action === 'auth-result');
    assert.equal(r.ok, true);
    await again.close();
    await bob.close();
});

test('comptes : doublon, nom invalide, mot de passe trop court (tests manuels 2 à 4)', async () => {
    const c = await connect();
    c.send({action: 'register', name: 'alice', password: PWD});
    assert.equal((await c.waitFor((m) => m.action === 'auth-result')).code, 'name-taken');
    c.send({action: 'register', name: 'a b', password: PWD});
    assert.equal((await c.waitFor((m) => m.action === 'auth-result' && m.code === 'invalid-name')).ok, false);
    c.send({action: 'register', name: 'carl', password: 'court'});
    assert.equal((await c.waitFor((m) => m.action === 'auth-result' && m.code === 'invalid-password')).ok, false);
    await c.close();
});

test('compte inexistant : même réponse qu\'un mauvais mot de passe (tests manuels 7 et 8)', async () => {
    const wrong = await login('alice', 'mauvais-mot-de-passe');
    const unknown = await login('zoe');
    const a = await wrong.waitFor((m) => m.action === 'auth-result');
    const b = await unknown.waitFor((m) => m.action === 'auth-result');
    assert.deepEqual(a, b);
    await wrong.close();
    await unknown.close();
});

test('JSON invalide : erreur renvoyée, le serveur continue de fonctionner (test manuel 15)', async () => {
    const c = await connect();
    c.socket.write('ceci n est pas du json\n');
    const err = await c.waitFor((m) => m.action === 'server-error');
    assert.equal(err.msg, 'Invalid JSON message');
    c.send({action: 'client-list-clients'});
    await c.waitFor((m) => m.msg === 'Authentication required');
    await c.close();
});

test('non-régression parties 1 et 2 : privé, diffusion, liste, groupe (test manuel de la section 4)', async () => {
    const alice = await login('alice');
    const bob = await login('bob');
    await alice.waitFor((m) => m.action === 'server-hello');
    await bob.waitFor((m) => m.action === 'server-hello');

    alice.send({action: 'client-send', sender: 'alice', dest: 'bob', msg: 'salut'});
    const priv = await bob.waitFor((m) => m.action === 'server-send');
    assert.deepEqual([priv.sender, priv.dest, priv.msg], ['alice', 'bob', 'salut']);

    alice.send({action: 'client-broadcast', sender: 'alice', msg: 'coucou'});
    await alice.waitFor((m) => m.action === 'server-broadcast' && m.msg === 'coucou');
    await bob.waitFor((m) => m.action === 'server-broadcast' && m.msg === 'coucou');

    alice.send({action: 'client-list-clients', sender: 'alice', cmd: true});
    const list = await alice.waitFor((m) => m.action === 'server-list-clients' && m.cmd === true);
    assert.deepEqual([...list.clients].sort(), ['alice', 'bob']);

    alice.send({action: 'cgroupe', sender: 'alice', group: 'wob'});
    await alice.waitFor((m) => m.action === 'server-create-group');
    alice.send({action: 'invite', sender: 'alice', group: 'wob', dest: 'bob'});
    await bob.waitFor((m) => m.action === 'server-invite-group');
    bob.send({action: 'join', sender: 'bob', group: 'wob'});
    await bob.waitFor((m) => m.action === 'server-join-group');
    bob.send({action: 'gbroadcast', sender: 'bob', group: 'wob', msg: 'hello'});
    await alice.waitFor((m) => m.action === 'server-broadcast-group' && m.msg === 'hello');
    alice.send({action: 'msgs', sender: 'alice', group: 'wob'});
    const hist = await alice.waitFor((m) => m.action === 'server-messages-group');
    assert.deepEqual(hist.messages.map((m) => m.msg), ['hello']);

    await alice.close();
    await bob.close();
});

test('les mots de passe n\'apparaissent jamais dans les traces du serveur', () => {
    assert.ok(serverOutput.includes('auth from'));
    assert.ok(!serverOutput.includes(PWD));
});
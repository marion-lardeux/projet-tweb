const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const {startServer, connect, createAccount, login} = require('./helpers');

const PORT = 18080 + Math.floor(Math.random() * 1000);
const PWD = 'mot-de-passe-fictif';
let server;
let tmpDir;

test.before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-session-'));
    server = await startServer(PORT, path.join(tmpDir, 'chat.db'));
});

test.after(async () => {
    await server.stop();
    fs.rmSync(tmpDir, {recursive: true, force: true});
});

async function tryLogin(name, password) {
    const c = await connect(PORT);
    c.send({action: 'auth', name, password});
    return c;
}

test('avant authentification : les commandes de messagerie sont refusées', async () => {
    const c = await connect(PORT);
    c.send({action: 'client-list-clients', sender: 'alice'});
    const err = await c.waitFor((m) => m.action === 'non-valid');
    assert.equal(err.msg, 'Authentication required');
    await c.close();
});

test('mauvais mot de passe : auth-failed, et la messagerie reste fermée', async () => {
    await createAccount(PORT, 'alice', PWD);
    const c = await tryLogin('alice', 'mauvais-mot-de-passe');
    const r = await c.waitFor((m) => m.action === 'auth-result');
    assert.deepEqual([r.ok, r.code], [false, 'auth-failed']);
    c.send({action: 'client-broadcast', sender: 'alice', msg: 'coucou'});
    await c.waitFor((m) => m.action === 'non-valid');
    await c.close();
});

test('authentification réussie : la messagerie est ouverte', async () => {
    const c = await login(PORT, 'alice', PWD);
    c.send({action: 'client-list-clients', sender: 'alice', cmd: true});
    const list = await c.waitFor((m) => m.action === 'server-list-clients' && m.cmd === true);
    assert.ok(list.clients.includes('alice'));
    await c.close();
});

test('hello après authentification : le serveur répond avec le nom de la session, pas avec sender', async () => {
    const c = await login(PORT, 'alice', PWD);
    c.send({action: 'client-hello', sender: 'bob'});
    await c.waitFor((m) => m.action === 'server-hello' && m !== c.received.find((x) => x.action === 'server-hello'));
    assert.ok(c.received.filter((m) => m.action === 'server-hello').every((m) => m.sender === 'alice'));
    await c.close();
});

test('hello avant authentification : refusé', async () => {
    const c = await connect(PORT);
    c.send({action: 'client-hello', sender: 'alice'});
    const err = await c.waitFor((m) => m.action === 'non-valid');
    assert.equal(err.msg, 'Authentication required');
    await c.close();
});

test('usurpation : le champ sender est ignoré, seule la session compte', async () => {
    await createAccount(PORT, 'bob', PWD);
    const alice = await login(PORT, 'alice', PWD);
    const bob = await login(PORT, 'bob', PWD);

    alice.send({action: 'client-send', sender: 'bob', dest: 'bob', msg: 'message truqué'});
    const received = await bob.waitFor((m) => m.action === 'server-send');
    assert.equal(received.sender, 'alice');

    alice.send({action: 'client-cgroupe', sender: 'alice', group: 'g1'});
    await alice.waitFor((m) => m.action === 'server-cgroupe');
    alice.send({action: 'client-msgs', sender: 'bob', group: 'g1'});
    const err = await alice.waitFor((m) => m.action === 'non-valid' && /identity/i.test(m.msg));
    assert.ok(err);
    await alice.close();
    await bob.close();
});

test('un même compte ne peut pas ouvrir deux sessions', async () => {
    const first = await login(PORT, 'alice', PWD);
    const second = await tryLogin('alice', PWD);
    const r = await second.waitFor((m) => m.action === 'auth-result');
    assert.deepEqual([r.ok, r.code], [false, 'already-connected']);
    await first.close();
    await second.close();
});

test('fermeture : la session est effacée, le compte peut se reconnecter', async () => {
    const bob = await login(PORT, 'bob', PWD);
    const alice = await login(PORT, 'alice', PWD);
    await bob.waitFor((m) => m.action === 'server-hello' && m.sender === 'alice' && m.msg === undefined);
    await alice.close();
    await bob.waitFor((m) => m.action === 'server-quit' && m.sender === 'alice');

    bob.send({action: 'client-list-clients', sender: 'bob', cmd: true});
    const list = await bob.waitFor((m) => m.action === 'server-list-clients' && m.cmd === true);
    assert.ok(!list.clients.includes('alice'));

    const again = await login(PORT, 'alice', PWD);
    await again.close();
    await bob.close();
});

test('comptes : doublon, nom invalide, mot de passe trop court', async () => {
    const c = await connect(PORT);
    c.send({action: 'register', name: 'alice', password: PWD});
    assert.equal((await c.waitFor((m) => m.action === 'auth-result')).code, 'name-taken');
    c.send({action: 'register', name: 'a b', password: PWD});
    assert.equal((await c.waitFor((m) => m.action === 'auth-result' && m.code === 'invalid-name')).ok, false);
    c.send({action: 'register', name: 'carl', password: 'court'});
    assert.equal((await c.waitFor((m) => m.action === 'auth-result' && m.code === 'invalid-password')).ok, false);
    await c.close();
});

test('compte inexistant : même réponse qu\'un mauvais mot de passe', async () => {
    const wrong = await tryLogin('alice', 'mauvais-mot-de-passe');
    const unknown = await tryLogin('zoe', PWD);
    const a = await wrong.waitFor((m) => m.action === 'auth-result');
    const b = await unknown.waitFor((m) => m.action === 'auth-result');
    assert.deepEqual(a, b);
    await wrong.close();
    await unknown.close();
});

test('non-régression parties 1 et 2 : privé, diffusion, liste, groupe', async () => {
    const alice = await login(PORT, 'alice', PWD);
    const bob = await login(PORT, 'bob', PWD);

    alice.send({action: 'client-send', sender: 'alice', dest: 'bob', msg: 'salut'});
    const priv = await bob.waitFor((m) => m.action === 'server-send');
    assert.deepEqual([priv.sender, priv.dest, priv.msg], ['alice', 'bob', 'salut']);

    alice.send({action: 'client-broadcast', sender: 'alice', msg: 'coucou'});
    await alice.waitFor((m) => m.action === 'server-broadcast' && m.msg === 'coucou');
    await bob.waitFor((m) => m.action === 'server-broadcast' && m.msg === 'coucou');

    alice.send({action: 'client-list-clients', sender: 'alice', cmd: true});
    const list = await alice.waitFor((m) => m.action === 'server-list-clients' && m.cmd === true);
    assert.deepEqual([...list.clients].sort(), ['alice', 'bob']);

    alice.send({action: 'client-cgroupe', sender: 'alice', group: 'wob'});
    await alice.waitFor((m) => m.action === 'server-cgroupe');
    alice.send({action: 'client-invite', sender: 'alice', group: 'wob', dest: 'bob'});
    await bob.waitFor((m) => m.action === 'server-invite');
    bob.send({action: 'client-join', sender: 'bob', group: 'wob'});
    await bob.waitFor((m) => m.action === 'server-join');
    bob.send({action: 'client-gbroadcast', sender: 'bob', group: 'wob', msg: 'hello'});
    await alice.waitFor((m) => m.action === 'server-gbroadcast' && m.message === 'hello');
    alice.send({action: 'client-msgs', sender: 'alice', group: 'wob'});
    const hist = await alice.waitFor((m) => m.action === 'server-msgs');
    assert.deepEqual(hist.messages.map((m) => m.msg), ['hello']);

    await alice.close();
    await bob.close();
});

test('départ de l’admin : server-new-admin pour le membre suivant ; dernier départ : server-delete-group', async () => {
    const alice = await login(PORT, 'alice', PWD);
    const bob = await login(PORT, 'bob', PWD);
    alice.send({action: 'client-cgroupe', sender: 'alice', group: 'adm'});
    await alice.waitFor((m) => m.action === 'server-cgroupe');
    alice.send({action: 'client-invite', sender: 'alice', group: 'adm', dest: 'bob'});
    await bob.waitFor((m) => m.action === 'server-invite');
    bob.send({action: 'client-join', sender: 'bob', group: 'adm'});
    await bob.waitFor((m) => m.action === 'server-join');

    alice.send({action: 'client-leave', sender: 'alice', group: 'adm'});
    const newAdmin = await bob.waitFor((m) => m.action === 'server-new-admin');
    assert.deepEqual([newAdmin.group, newAdmin.newAdmin], ['adm', 'bob']);

    bob.send({action: 'client-leave', sender: 'bob', group: 'adm'});
    const deleted = await bob.waitFor((m) => m.action === 'server-delete-group');
    assert.equal(deleted.group, 'adm');

    await alice.close();
    await bob.close();
});

test('les mots de passe n\'apparaissent jamais dans les traces du serveur', () => {
    assert.ok(server.getOutput().includes('auth from'));
    assert.ok(!server.getOutput().includes(PWD));
});
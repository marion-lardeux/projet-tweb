const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const {startServer, createAccount, login, getHistory, connect} = require('./helpers');

const PORT = 19080 + Math.floor(Math.random() * 500);
const PWD = 'mot-de-passe-fictif';
let tmpDir;
let dbFile;
let server;

test.before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-history-'));
    dbFile = path.join(tmpDir, 'chat.db');
    server = await startServer(PORT, dbFile);
    await createAccount(PORT, 'alice', PWD);
    await createAccount(PORT, 'bob', PWD);
    await createAccount(PORT, 'carl', PWD);
});

test.after(async () => {
    await server.stop();
    fs.rmSync(tmpDir, {recursive: true, force: true});
});

test('un message privé est enregistré chez l\'expéditeur et chez le destinataire, pas chez un tiers', async () => {
    const alice = await login(PORT, 'alice', PWD);
    const bob = await login(PORT, 'bob', PWD);
    const carl = await login(PORT, 'carl', PWD);

    alice.send({action: 'client-send', sender: 'alice', dest: 'bob', msg: 'secret-entre-alice-et-bob'});
    await bob.waitFor((m) => m.action === 'server-send');

    assert.ok((await getHistory(alice)).includes('alice -> bob : secret-entre-alice-et-bob'));
    assert.ok((await getHistory(bob)).includes('alice -> bob : secret-entre-alice-et-bob'));
    assert.ok(!(await getHistory(carl)).some((b) => b.includes('secret-entre-alice-et-bob')));

    await alice.close(); await bob.close(); await carl.close();
});

test('cloisonnement : changer un champ du JSON ne permet pas de lire l\'historique d\'un autre', async () => {
    const carl = await login(PORT, 'carl', PWD);
    carl.send({action: 'client-history', sender: 'alice', name: 'alice', user: 'alice', userId: 1, user_id: 1});
    const answer = await carl.waitFor((m) => m.action === 'server-history');
    assert.equal(answer.sender, 'carl');
    assert.ok(!answer.history.some((h) => h.body.includes('secret-entre-alice-et-bob')));
    await carl.close();
});

test('diffusion et message de groupe sont enregistrés chez les personnes concernées', async () => {
    const alice = await login(PORT, 'alice', PWD);
    const bob = await login(PORT, 'bob', PWD);
    const carl = await login(PORT, 'carl', PWD);

    alice.send({action: 'client-broadcast', sender: 'alice', msg: 'a-tous'});
    await carl.waitFor((m) => m.action === 'server-broadcast');
    assert.ok((await getHistory(carl)).includes('alice : a-tous'));

    alice.send({action: 'client-cgroupe', sender: 'alice', group: 'hist'});
    await alice.waitFor((m) => m.action === 'server-cgroupe');
    alice.send({action: 'client-invite', sender: 'alice', group: 'hist', dest: 'bob'});
    await bob.waitFor((m) => m.action === 'server-invite');
    bob.send({action: 'client-join', sender: 'bob', group: 'hist'});
    await bob.waitFor((m) => m.action === 'server-join');
    alice.send({action: 'client-gbroadcast', sender: 'alice', group: 'hist', msg: 'entre-membres'});
    await bob.waitFor((m) => m.action === 'server-gbroadcast');

    assert.ok((await getHistory(bob)).includes('[hist] alice : entre-membres'));
    assert.ok(!(await getHistory(carl)).some((b) => b.includes('entre-membres')));

    await alice.close(); await bob.close(); await carl.close();
});

test('l\'historique survit au redémarrage du serveur et reste rattaché au bon compte', async () => {
    await server.stop();
    server = await startServer(PORT, dbFile);

    const bob = await login(PORT, 'bob', PWD);
    const history = await getHistory(bob);
    assert.ok(history.includes('alice -> bob : secret-entre-alice-et-bob'));
    assert.ok(history.includes('[hist] alice : entre-membres'));
    await bob.close();
});

test('la commande history exige une authentification', async () => {
    const c = await connect(PORT);
    c.send({action: 'client-history'});
    const err = await c.waitFor((m) => m.action === 'non-valid');
    assert.equal(err.msg, 'Authentication required');
    await c.close();
});
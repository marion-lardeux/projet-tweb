const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const {encode} = require('../../src/common/protocol');
const {startServer, connect, createAccount, login, getHistory} = require('./helpers');

const PORT = 20080 + Math.floor(Math.random() * 500);
const PWD = 'mot-de-passe-fictif';
let server;
let tmpDir;

test.before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-secure-'));
    server = await startServer(PORT, path.join(tmpDir, 'chat.db'));
    await createAccount(PORT, 'alice', PWD);
    await createAccount(PORT, 'bob', PWD);
});

test.after(async () => {
    await server.stop();
    fs.rmSync(tmpDir, {recursive: true, force: true});
});

function expectClosed(client) {
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('connexion non fermée')), 3000).unref());
    return Promise.race([client.closed, timeout]);
}

function tamper(envelope, field) {
    const bytes = Buffer.from(envelope[field], 'base64');
    bytes[0] ^= 0x01;
    return {...envelope, [field]: bytes.toString('base64')};
}

test('sur le réseau, ni le mot de passe ni le contenu des messages ne sont lisibles', async () => {
    const alice = await login(PORT, 'alice', PWD);
    const bob = await login(PORT, 'bob', PWD);
    alice.send({action: 'client-send', sender: 'alice', dest: 'bob', msg: 'texte-secret-de-test'});
    await bob.waitFor((m) => m.action === 'server-send');

    const traffic = alice.wire.join('');
    assert.ok(!traffic.includes(PWD));
    assert.ok(!traffic.includes('texte-secret-de-test'));
    assert.ok(!traffic.includes('"action":"auth"'));
    assert.ok(traffic.includes('"action":"server-key"'));
    assert.ok(traffic.includes('"action":"secure"'));
    await alice.close();
    await bob.close();
});

test('sans négociation, une commande en clair est refusée et la connexion fermée', async () => {
    const c = await connect(PORT, {secure: false});
    c.send({action: 'client-list-clients', sender: 'alice'});
    const err = await c.waitFor((m) => m.action === 'non-valid');
    assert.equal(err.msg, 'Secure channel required');
    await expectClosed(c);
});

test('sans négociation, un mot de passe envoyé en clair n\'est pas accepté et aucun compte n\'est créé', async () => {
    const c = await connect(PORT, {secure: false});
    c.send({action: 'register', name: 'intrus-clair', password: PWD});
    await expectClosed(c);
    await createAccount(PORT, 'intrus-clair', PWD);
});

test('après la négociation, un message en clair est rejeté et la connexion fermée', async () => {
    const c = await connect(PORT);
    c.sendRaw(encode({action: 'client-list-clients'}));
    await expectClosed(c);
});

test('enveloppe altérée : connexion fermée, et ni les groupes, ni l\'historique, ni la base ne changent', async () => {
    const alice = await login(PORT, 'alice', PWD);
    const bob = await login(PORT, 'bob', PWD);

    alice.sendRaw(encode(tamper(alice.channel.seal({action: 'client-cgroupe', sender: 'alice', group: 'pirate'}), 'mac')));
    await expectClosed(alice);

    const alice2 = await login(PORT, 'alice', PWD);
    alice2.sendRaw(encode(tamper(alice2.channel.seal({action: 'client-broadcast', sender: 'alice', msg: 'jamais-diffuse'}), 'ciphertext')));
    await expectClosed(alice2);

    const anonymous = await connect(PORT);
    anonymous.sendRaw(encode(tamper(anonymous.channel.seal({action: 'register', name: 'intrus-altere', password: PWD}), 'iv')));
    await expectClosed(anonymous);

    bob.send({action: 'client-groups', name: 'bob'});
    const groups = await bob.waitFor((m) => m.action === 'server-groups');
    assert.ok(!groups.groups.includes('pirate'));
    assert.ok(!(await getHistory(bob)).some((b) => b.includes('jamais-diffuse')));
    assert.ok(!bob.received.some((m) => m.msg === 'jamais-diffuse'));
    await createAccount(PORT, 'intrus-altere', PWD);
    await bob.close();
});

test('rejeu : une enveloppe valide envoyée deux fois n\'est exécutée qu\'une fois, puis la connexion est fermée', async () => {
    const alice = await login(PORT, 'alice', PWD);
    const bob = await login(PORT, 'bob', PWD);

    const line = encode(alice.channel.seal({action: 'client-broadcast', sender: 'alice', msg: 'une-seule-fois'}));
    alice.sendRaw(line);
    await bob.waitFor((m) => m.action === 'server-broadcast' && m.msg === 'une-seule-fois');
    alice.sendRaw(line);
    await expectClosed(alice);

    assert.equal(bob.received.filter((m) => m.msg === 'une-seule-fois').length, 1);
    assert.equal((await getHistory(bob)).filter((b) => b.includes('une-seule-fois')).length, 1);
    await bob.close();
});
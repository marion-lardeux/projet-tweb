const test = require('node:test');
const assert = require('node:assert/strict');
const {createDatabase} = require('../src/server/database');

test('le schéma est créé et la création est idempotente', async () => {
    const db = await createDatabase(':memory:');
    const tables = await db.query("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','messages')");
    assert.equal(tables.length, 2);
    await db.close();
});

test('createUser : id retourné, nom unique', async () => {
    const db = await createDatabase(':memory:');
    const id = await db.createUser('alice', 'hash-bidon');
    assert.equal(typeof id, 'number');
    await assert.rejects(() => db.createUser('alice', 'autre'), (e) => e.message === 'name-taken');
    await db.close();
});

test('findUserByName : trouve ou retourne null', async () => {
    const db = await createDatabase(':memory:');
    await db.createUser('alice', 'h');
    assert.equal((await db.findUserByName('alice')).name, 'alice');
    assert.equal(await db.findUserByName('personne'), null);
    await db.close();
});

test('les clés étrangères sont actives : historique d\'un utilisateur inexistant refusé', async () => {
    const db = await createDatabase(':memory:');
    await assert.rejects(() => db.addHistory(999, 'private', 'x'), (e) => e.message === 'unknown-user');
    await db.close();
});

test('historique : cloisonné par utilisateur, ordonné, limité', async () => {
    const db = await createDatabase(':memory:');
    const a = await db.createUser('alice', 'h');
    const b = await db.createUser('bob', 'h');
    for (let i = 1; i <= 5; i++) await db.addHistory(a, 'private', `a${i}`);
    await db.addHistory(b, 'private', 'secret-de-bob');
    const hist = await db.getHistory(a, 3);
    assert.deepEqual(hist.map((m) => m.body), ['a3', 'a4', 'a5']);
    assert.ok(!hist.some((m) => m.body === 'secret-de-bob'));
    await db.close();
});

test('requêtes paramétrées : une injection SQL reste une simple chaîne', async () => {
    const db = await createDatabase(':memory:');
    await db.createUser('alice', 'h');
    assert.equal(await db.findUserByName("' OR 1=1 --"), null);
    await db.close();
});

test('base fichier : les données survivent à une réouverture, la création des tables est idempotente', async () => {
    const os = require('node:os');
    const fs = require('node:fs');
    const path = require('node:path');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-'));
    const file = path.join(dir, 'chat.db');

    let db = await createDatabase(file);
    const id = await db.createUser('alice', 'h');
    await db.addHistory(id, 'private', 'salut');
    await db.close();

    db = await createDatabase(file);
    assert.equal((await db.findUserByName('alice')).id, id);
    assert.deepEqual((await db.getHistory(id)).map((m) => m.body), ['salut']);
    await db.close();
    fs.rmSync(dir, {recursive: true});
});

test('conservation : seuls les derniers éléments de chaque utilisateur sont gardés', async () => {
    const {MAX_HISTORY_PER_USER} = require('../src/server/database');
    const db = await createDatabase(':memory:');
    const a = await db.createUser('alice', 'h');
    const b = await db.createUser('bob', 'h');
    await db.addHistory(b, 'private', 'message-de-bob');
    for (let i = 1; i <= MAX_HISTORY_PER_USER + 5; i++) await db.addHistory(a, 'private', `m${i}`);

    const hist = await db.getHistory(a, 1000);
    assert.equal(hist.length, MAX_HISTORY_PER_USER);
    assert.equal(hist[0].body, 'm6');
    assert.equal((await db.getHistory(b, 1000)).length, 1);
    await db.close();
});
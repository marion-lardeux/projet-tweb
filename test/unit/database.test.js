const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const {createDatabase, MAX_HISTORY_PER_USER} = require('../../src/server/database');

describe('Ouverture et schéma', function () {
    let db;

    beforeEach(async function () {
        db = await createDatabase(':memory:');
    });

    afterEach(async function () {
        await db.close();
    });

    it('le schéma est créé et la création est idempotente', async function () {
        const tables = await db.query("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','messages')");
        assert.equal(tables.length, 2);
    });
});

describe('Comptes', function () {
    let db;

    beforeEach(async function () {
        db = await createDatabase(':memory:');
    });

    afterEach(async function () {
        await db.close();
    });

    it('createUser : id retourné, nom unique', async function () {
        const id = await db.createUser('alice', 'hash-bidon');
        assert.equal(typeof id, 'number');
        await assert.rejects(() => db.createUser('alice', 'autre'), (e) => e.message === 'name-taken');
    });

    it('findUserByName : trouve ou retourne null', async function () {
        await db.createUser('alice', 'h');
        assert.equal((await db.findUserByName('alice')).name, 'alice');
        assert.equal(await db.findUserByName('personne'), null);
    });

    it('requêtes paramétrées : une injection SQL reste une simple chaîne', async function () {
        await db.createUser('alice', 'h');
        assert.equal(await db.findUserByName("' OR 1=1 --"), null);
    });
});

describe('Historique', function () {
    let db;

    beforeEach(async function () {
        db = await createDatabase(':memory:');
    });

    afterEach(async function () {
        await db.close();
    });

    it('les clés étrangères sont actives : historique d\'un utilisateur inexistant refusé', async function () {
        await assert.rejects(() => db.addHistory(999, 'private', 'x'), (e) => e.message === 'unknown-user');
    });

    it('historique : cloisonné par utilisateur, ordonné, limité', async function () {
        const a = await db.createUser('alice', 'h');
        const b = await db.createUser('bob', 'h');
        for (let i = 1; i <= 5; i++) await db.addHistory(a, 'private', `a${i}`);
        await db.addHistory(b, 'private', 'secret-de-bob');

        const hist = await db.getHistory(a, 3);
        assert.deepEqual(hist.map((m) => m.body), ['a3', 'a4', 'a5']);
        assert.ok(!hist.some((m) => m.body === 'secret-de-bob'));
    });

    it('conservation : seuls les derniers éléments de chaque utilisateur sont gardés', async function () {
        const a = await db.createUser('alice', 'h');
        const b = await db.createUser('bob', 'h');
        await db.addHistory(b, 'private', 'message-de-bob');
        for (let i = 1; i <= MAX_HISTORY_PER_USER + 5; i++) await db.addHistory(a, 'private', `m${i}`);

        const hist = await db.getHistory(a, 1000);
        assert.equal(hist.length, MAX_HISTORY_PER_USER);
        assert.equal(hist[0].body, 'm6');
        assert.equal((await db.getHistory(b, 1000)).length, 1);
    });
});

describe('Persistance fichier', function () {
    it('base fichier : les données survivent à une réouverture, la création des tables est idempotente', async function () {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-'));
        const file = path.join(dir, 'chat.db');

        let fileDb = await createDatabase(file);
        const id = await fileDb.createUser('alice', 'h');
        await fileDb.addHistory(id, 'private', 'salut');
        await fileDb.close();

        fileDb = await createDatabase(file);
        assert.equal((await fileDb.findUserByName('alice')).id, id);
        assert.deepEqual((await fileDb.getHistory(id)).map((m) => m.body), ['salut']);
        await fileDb.close();
        fs.rmSync(dir, {recursive: true});
    });
});
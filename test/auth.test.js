process.env.BCRYPT_COST = '4';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createDatabase} = require('../src/server/database');
const {register, authenticate} = require('../src/server/auth');

const PWD = 'mot-de-passe-fictif';

test('register puis authenticate : cas nominal', async () => {
    const db = await createDatabase(':memory:');
    const r = await register(db, 'vincent', PWD);
    assert.equal(r.ok, true);
    const a = await authenticate(db, 'vincent', PWD);
    assert.equal(a.ok, true);
    assert.equal(a.userId, r.userId);
    await db.close();
});

test('aucun mot de passe en clair dans la base', async () => {
    const db = await createDatabase(':memory:');
    await register(db, 'vincent', PWD);
    const row = await (await db.query('SELECT * FROM users WHERE name = ?', ['vincent']))[0];
    assert.match(row.password_hash, /^\$2[aby]\$04\$/);
    assert.ok(!JSON.stringify(row).includes(PWD));
    await db.close();
});

test('deux comptes, même mot de passe => hachages différents (sel)', async () => {
    const db = await createDatabase(':memory:');
    await register(db, 'alice', PWD);
    await register(db, 'bob', PWD);
    const rows = await db.query('SELECT password_hash FROM users');
    assert.notEqual(rows[0].password_hash, rows[1].password_hash);
    await db.close();
});

test('refus : noms vides/invalides/trop longs, mots de passe trop courts/longs/non-chaînes', async () => {
    const db = await createDatabase(':memory:');
    for (const bad of ['', ' ', 'a b', '__proto__!', 'x'.repeat(33), null, 42, {}]) {
        assert.equal((await register(db, bad, PWD)).code, 'invalid-name', `nom ${JSON.stringify(bad)}`);
    }
    for (const bad of ['court', 'é'.repeat(37), null, 12345678, []]) {
        assert.equal((await register(db, 'alice', bad)).code, 'invalid-password', `mdp ${JSON.stringify(bad)}`);
    }
    await db.close();
});

test('doublon de nom => name-taken', async () => {
    const db = await createDatabase(':memory:');
    await register(db, 'alice', PWD);
    assert.equal((await register(db, 'alice', 'autre-mot-de-passe')).code, 'name-taken');
    await db.close();
});

test('échec d\'authentification : même réponse pour mauvais mdp, nom inconnu et entrées absurdes', async () => {
    const db = await createDatabase(':memory:');
    await register(db, 'alice', PWD);
    const wrongPwd = await authenticate(db, 'alice', 'mauvais-mot-de-passe');
    const unknown = await authenticate(db, 'inconnu', PWD);
    const garbage = await authenticate(db, {$ne: null}, undefined);
    assert.deepEqual(wrongPwd, {ok: false, code: 'auth-failed'});
    assert.deepEqual(unknown, wrongPwd);
    assert.deepEqual(garbage, wrongPwd);
    await db.close();
});

test('mauvais mot de passe : refus ; bon mot de passe après un échec : accepté', async () => {
    const db = await createDatabase(':memory:');
    await register(db, 'alice', PWD);
    assert.equal((await authenticate(db, 'alice', 'faux-mot-de-passe')).ok, false);
    assert.equal((await authenticate(db, 'alice', PWD)).ok, true);
    await db.close();
});
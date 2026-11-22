process.env.BCRYPT_COST = '4';
const assert = require('node:assert/strict');
const sinon = require('sinon');
const {createDatabase} = require('../../src/server/database');
const {createAuthService, BCRYPT_COST} = require('../../src/server/auth');

const PWD = 'mot-de-passe-fictif';

describe('Register avec des dépendances simulées', function () {
    it('hache le mot de passe avant de l’enregistrer', async function () {
        const hashPassword = sinon.fake.resolves('hachage-fictif');
        const createUser = sinon.fake.resolves(7);
        const auth = createAuthService({createUser, findUserByName: sinon.fake()}, {hashPassword});

        const result = await auth.register('alice', PWD);

        assert.deepEqual(result, {ok: true, code: 'ok', userId: 7});
        assert.equal(hashPassword.callCount, 1);
        assert.equal(hashPassword.firstCall.args[0], PWD);
        assert.equal(createUser.callCount, 1);
        assert.deepEqual(createUser.firstCall.args, ['alice', 'hachage-fictif']);
    });

    it('ne consulte pas la base pour un nom invalide', async function () {
        const createUser = sinon.fake();
        const auth = createAuthService({createUser, findUserByName: sinon.fake()});

        const result = await auth.register('a b', PWD);

        assert.deepEqual(result, {ok: false, code: 'invalid-name'});
        assert.equal(createUser.callCount, 0);
    });

    it('ne consulte pas la base pour un mot de passe trop court', async function () {
        const createUser = sinon.fake();
        const auth = createAuthService({createUser, findUserByName: sinon.fake()});

        const result = await auth.register('alice', 'court');

        assert.deepEqual(result, {ok: false, code: 'invalid-password'});
        assert.equal(createUser.callCount, 0);
    });

    it('refuse un deuxième compte avec le même nom sans remplacer le premier', async function () {
        const hashPassword = sinon.fake.resolves('hachage-fictif');
        const createUser = sinon.fake.throws(new Error('name-taken'));
        const auth = createAuthService({createUser, findUserByName: sinon.fake()}, {hashPassword});

        const result = await auth.register('alice', PWD);

        assert.deepEqual(result, {ok: false, code: 'name-taken'});
        assert.equal(createUser.callCount, 1);
    });

    it('propage une erreur inattendue de la base', async function () {
        const createUser = sinon.fake.throws(new Error('disque plein'));
        const auth = createAuthService({createUser, findUserByName: sinon.fake()}, {hashPassword: sinon.fake.resolves('hachage-fictif')});

        await assert.rejects(auth.register('alice', PWD), /disque plein/);
    });
});

describe('Authenticate avec des dépendances simulées', function () {
    it('accepte le compte et fournit l’identité de la session', async function () {
        const findUserByName = sinon.fake.resolves({id: 7, name: 'alice', password_hash: 'hachage-fictif'});
        const comparePassword = sinon.fake.resolves(true);
        const auth = createAuthService({findUserByName, createUser: sinon.fake()}, {comparePassword});

        const result = await auth.authenticate('alice', PWD);

        assert.deepEqual(result, {ok: true, code: 'ok', userId: 7, name: 'alice'});
        assert.equal(findUserByName.callCount, 1);
        assert.deepEqual(findUserByName.firstCall.args, ['alice']);
        assert.equal(comparePassword.callCount, 1);
        assert.deepEqual(comparePassword.firstCall.args, [PWD, 'hachage-fictif']);
    });

    it('refuse un mauvais mot de passe sans authentifier la session', async function () {
        const findUserByName = sinon.fake.resolves({id: 7, name: 'alice', password_hash: 'hachage-fictif'});
        const comparePassword = sinon.fake.resolves(false);
        const auth = createAuthService({findUserByName, createUser: sinon.fake()}, {comparePassword});

        const result = await auth.authenticate('alice', 'mauvais-mot-de-passe');

        assert.deepEqual(result, {ok: false, code: 'auth-failed'});
        assert.deepEqual(comparePassword.firstCall.args, ['mauvais-mot-de-passe', 'hachage-fictif']);
    });

    it('répond comme un mauvais mot de passe pour un compte inexistant', async function () {
        const findUserByName = sinon.fake.resolves(null);
        const comparePassword = sinon.fake.resolves(true);
        const auth = createAuthService({findUserByName, createUser: sinon.fake()}, {comparePassword});

        const absent = await auth.authenticate('zoe', PWD);

        assert.deepEqual(absent, {ok: false, code: 'auth-failed'});
        assert.equal(comparePassword.callCount, 0);
    });

    it('ne consulte pas la base pour un nom invalide', async function () {
        const findUserByName = sinon.fake();
        const auth = createAuthService({findUserByName, createUser: sinon.fake()});

        const result = await auth.authenticate('', PWD);

        assert.deepEqual(result, {ok: false, code: 'auth-failed'});
        assert.equal(findUserByName.callCount, 0);
    });

    it('propage l’échec de la recherche de compte', async function () {
        const findUserByName = sinon.fake.rejects(new Error('base hors service'));
        const comparePassword = sinon.fake();
        const auth = createAuthService({findUserByName, createUser: sinon.fake()}, {comparePassword});

        await assert.rejects(auth.authenticate('alice', PWD), /base hors service/);
        assert.equal(findUserByName.callCount, 1);
        assert.equal(comparePassword.callCount, 0);
    });

    it('propage l’échec de la comparaison bcrypt', async function () {
        const findUserByName = sinon.fake.resolves({id: 7, name: 'alice', password_hash: 'hachage-fictif'});
        const comparePassword = sinon.fake.rejects(new Error('bcrypt indisponible'));
        const auth = createAuthService({findUserByName, createUser: sinon.fake()}, {comparePassword});

        await assert.rejects(auth.authenticate('alice', PWD), /bcrypt indisponible/);
        assert.equal(comparePassword.callCount, 1);
    });
});

describe('Comptes avec la vraie base SQLite', function () {
    let db, auth;

    beforeEach(async function () {
        db = await createDatabase(':memory:');
        auth = createAuthService(db);
    });

    afterEach(async function () {
        await db.close();
    });

    it('register puis authenticate : cas nominal', async function () {
        const r = await auth.register('vincent', PWD);
        assert.equal(r.ok, true);

        const a = await auth.authenticate('vincent', PWD);
        assert.equal(a.ok, true);
        assert.equal(a.userId, r.userId);
    });

    it('deux register avec le même nom : le second est refusé, le premier reste utilisable', async function () {
        await auth.register('alice', PWD);
        const second = await auth.register('alice', PWD);

        assert.equal(second.ok, false);
        assert.equal(second.code, 'name-taken');

        const rows = await db.query('SELECT * FROM users');
        assert.equal(rows.length, 1);

        const a = await auth.authenticate('alice', PWD);
        assert.equal(a.ok, true);
    });

    it('conserve un hachage, jamais le mot de passe en clair', async function () {
        await auth.register('alice', PWD);

        const rows = await db.query('SELECT * FROM users WHERE name = ?', ['alice']);
        assert.match(rows[0].password_hash, /^\$2[aby]\$/);
        assert.ok(!JSON.stringify(rows).includes(PWD));
    });

    it('deux comptes, même mot de passe : hachages différents (sel)', async function () {
        await auth.register('alice', PWD);
        await auth.register('bob', PWD);

        const rows = await db.query('SELECT password_hash FROM users');
        assert.notEqual(rows[0].password_hash, rows[1].password_hash);
    });

    it('auth avec un mauvais mot de passe : refus', async function () {
        await auth.register('alice', PWD);

        const a = await auth.authenticate('alice', 'mauvais-mot-de-passe');
        assert.deepEqual(a, {ok: false, code: 'auth-failed'});
    });

    it('auth avec un nom absent : même réponse publique qu’un mauvais mot de passe', async function () {
        const absent = await auth.authenticate('zoe', PWD);
        const wrong = await auth.authenticate('alice', 'mauvais-mot-de-passe');

        assert.deepEqual(absent, wrong);
        assert.deepEqual(absent, {ok: false, code: 'auth-failed'});
    });

    it('refus : noms vides/invalides/trop longs, mots de passe trop courts/longs/non-chaînes', async function () {
        for (const bad of ['', ' ', 'a b', '__proto__!', 'x'.repeat(31), null, 42, {}]) {
            assert.equal((await auth.register(bad, PWD)).code, 'invalid-name', `nom ${JSON.stringify(bad)}`);
        }
        for (const bad of ['court', 'é'.repeat(37), 'x'.repeat(31), null, 12345678, []]) {
            assert.equal((await auth.register('alice', bad)).code, 'invalid-password', `mdp ${JSON.stringify(bad)}`);
        }
    });

    it('mauvais mot de passe : refus ; bon mot de passe après un échec : accepté', async function () {
        await auth.register('alice', PWD);

        assert.equal((await auth.authenticate('alice', 'faux-mot-de-passe')).ok, false);
        assert.equal((await auth.authenticate('alice', PWD)).ok, true);
    });
});
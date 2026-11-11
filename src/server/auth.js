const bcrypt = require('bcrypt');

const BCRYPT_COST = Number(process.env.BCRYPT_COST) || 12;
const NAME_MAX = 32;
const NAME_PATTERN = /^[A-Za-z0-9_.-]+$/;
const PASSWORD_MIN = 8;
const PASSWORD_MAX_BYTES = 72;

function validateName(name) {
    return typeof name === 'string' && name.length <= NAME_MAX && NAME_PATTERN.test(name);
}

function validatePassword(password) {
    return typeof password === 'string'
        && password.length >= PASSWORD_MIN
        && Buffer.byteLength(password, 'utf8') <= PASSWORD_MAX_BYTES;
}

async function register(db, name, password) {
    if (!validateName(name)) return {ok: false, code: 'invalid-name'};
    if (!validatePassword(password)) return {ok: false, code: 'invalid-password'};

    const hash = await bcrypt.hash(password, BCRYPT_COST);
    try {
        const userId = await db.createUser(name, hash);
        return {ok: true, code: 'ok', userId};
    } catch (err) {
        if (err.message === 'name-taken') return {ok: false, code: 'name-taken'};
        throw err;
    }
}

async function authenticate(db, name, password) {
    const failure = {ok: false, code: 'auth-failed'};
    if (!validateName(name) || typeof password !== 'string') return failure;

    const user = await db.findUserByName(name);
    if (!user) return failure;

    const accepted = await bcrypt.compare(password, user.password_hash);
    if (!accepted) return failure;

    return {ok: true, code: 'ok', userId: user.id, name: user.name};
}

module.exports = {register, authenticate, BCRYPT_COST};
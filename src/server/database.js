const path = require('node:path');
const fs = require('node:fs');
const sqlite3 = require('sqlite3');
const {LIMITS} = require('../common/constants');

const DEFAULT_DB_PATH = path.join(__dirname, '..', '..', 'data', 'chat.db');
const MAX_HISTORY_PER_USER = LIMITS.HISTORY;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
`;

function run(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function (err) {
            if (err) reject(err);
            else resolve(this.lastID);
        });
    });
}

function get(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => (err ? reject(err) : resolve(row)));
    });
}

function all(db, sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => (err ? reject(err) : resolve(rows)));
    });
}

function exec(db, sql) {
    return new Promise((resolve, reject) => {
        db.exec(sql, (err) => (err ? reject(err) : resolve()));
    });
}

async function createDatabase(file = process.env.DB_PATH || DEFAULT_DB_PATH) {
    if (file !== ':memory:') {
        fs.mkdirSync(path.dirname(file), {recursive: true});
    }
    const db = await new Promise((resolve, reject) => {
        const d = new sqlite3.Database(file, (err) => (err ? reject(err) : resolve(d)));
    });

    db.serialize();
    await exec(db, 'PRAGMA foreign_keys = ON;');
    await exec(db, SCHEMA); 

    return {
        async findUserByName(name) {
            const row = await get(db, 'SELECT id, name, password_hash FROM users WHERE name = ?', [name]);
            return row || null;
        },

        async createUser(name, passwordHash) {
            try {
                return await run(db, 'INSERT INTO users (name, password_hash) VALUES (?, ?)', [name, passwordHash]);
            } catch (err) {
                if (err.code === 'SQLITE_CONSTRAINT') throw new Error('name-taken');
                throw err;
            }
        },

        async addHistory(userId, kind, body) {
            try {
                const id = await run(db, 'INSERT INTO messages (user_id, kind, body) VALUES (?, ?, ?)', [userId, kind, body]);
                await run(db, 'DELETE FROM messages WHERE user_id = ? AND id NOT IN (SELECT id FROM messages WHERE user_id = ? ORDER BY id DESC LIMIT ?)', [userId, userId, MAX_HISTORY_PER_USER]);
                return id;
            } catch (err) {
                if (err.code === 'SQLITE_CONSTRAINT') throw new Error('unknown-user');
                throw err;
            }
        },

        async getHistory(userId, limit = 100) {
            const rows = await all(db,
                'SELECT id, kind, body, created_at FROM messages WHERE user_id = ? ORDER BY id DESC LIMIT ?',
                [userId, limit]);
            return rows.reverse();
        },

        query: (sql, params) => all(db, sql, params),

        close() {
            return new Promise((resolve, reject) => db.close((err) => (err ? reject(err) : resolve())));
        }
    };
}

module.exports = {createDatabase, DEFAULT_DB_PATH, MAX_HISTORY_PER_USER};
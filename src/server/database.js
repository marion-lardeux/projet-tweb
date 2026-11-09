const sqlite3 = require('sqlite3');

const db = new sqlite3.Database('../data/chat.db');

function initConn() {
    db.run('PRAGMA foreign_keys = ON;');
}

function createAccount(username, password) {
    db.run("INSERT INTO users VALUES (?, ?);", username, password);
}

function authAccount(username, password) {
    db.get("SELECT * FROM users WHERE name = ? AND password_hash = ?", username, password);
}
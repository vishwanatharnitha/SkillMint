/* Upgrading a database from the original SkillSwap project keeps its rows. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'first500-'));
process.env.DB_DRIVER = 'sqlite';
process.env.SQLITE_FILE = path.join(dir, 'old.sqlite');
const { DatabaseSync } = require('node:sqlite');
const old = new DatabaseSync(process.env.SQLITE_FILE);
old.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username VARCHAR(255) UNIQUE, email VARCHAR(255) UNIQUE, password VARCHAR(255), avatar TEXT, timeCredits INT DEFAULT 10, bio TEXT, role VARCHAR(255), location VARCHAR(255), website VARCHAR(255), is_online BOOLEAN DEFAULT 0);
CREATE TABLE skills (id INTEGER PRIMARY KEY AUTOINCREMENT, title VARCHAR(255), description TEXT, category VARCHAR(255), hours DECIMAL(5,2), user_id INT, created_at TIMESTAMP);
CREATE TABLE messages (id INTEGER PRIMARY KEY AUTOINCREMENT, sender_id INT NOT NULL, receiver_id INT NOT NULL, text TEXT NOT NULL, created_at TIMESTAMP);
INSERT INTO users (username, email, password) VALUES ('old-user', 'old@example.test', 'hash');
INSERT INTO skills (title, user_id) VALUES ('Guitar', 1);
INSERT INTO messages (sender_id, receiver_id, text) VALUES (1, 1, 'hello');`);
old.close();

const db = require('../db');
const migrate = require('../db/migrate');
test.after(async () => { await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('migration is additive, repeatable and keeps existing rows', async () => {
    await migrate();
    await migrate();
    const user = await db.get("SELECT username, account_type, workspace, suspended FROM users WHERE email = 'old@example.test'");
    assert.deepEqual({ ...user }, { username: 'old-user', account_type: 'student', workspace: 'live', suspended: 0 });
    assert.equal((await db.get('SELECT title FROM skills')).title, 'Guitar');
    assert.equal((await db.get('SELECT text FROM messages')).text, 'hello');
});

/*
 * Database access. One small async API over two drivers:
 *   - mysql  : the project's real database (mysql2 pool)
 *   - sqlite : a local database using Node's built-in node:sqlite, for running
 *              without MySQL and for the optional offline demo.
 * All SQL in the app is written to be valid in both and is always parameterised.
 */
const fs = require('fs');
const path = require('path');
const { AsyncLocalStorage } = require('async_hooks');
const config = require('../config');

let driver = null;
let local = null; // offline demo database, opened only when someone asks for it
const txStore = new AsyncLocalStorage();
const offlineStore = new AsyncLocalStorage();

async function mysqlDriver() {
    const mysql = require('mysql2/promise');
    const c = config.db;
    const ca = c.ssl && c.readCa();
    const server = {
        host: c.host || 'localhost', port: c.port, user: c.user, password: c.password, connectTimeout: 8000,
        ssl: c.ssl ? { ...(ca && { ca }) } : undefined,
        // MySQL 8 logins need this without TLS. Only safe when MySQL is on this machine,
        // so a remote server has to use DB_SSL=true.
        allowPublicKeyRetrieval: ['localhost', '127.0.0.1', '::1'].includes(c.host || 'localhost'),
    };
    const pool = mysql.createPool({
        ...server, database: c.database,
        waitForConnections: true, connectionLimit: c.poolSize, queueLimit: 0,
        ...(config.vercel && { maxIdle: 1, idleTimeout: 5000 }),
        dateStrings: true, charset: 'utf8mb4',
        stringifyObjects: true, // never expand objects into SQL fragments
    });
    // Closes idle connections before Vercel pauses the app.
    if (config.vercel) require('@vercel/functions').attachDatabasePool(pool.pool);
    const wrap = (conn) => ({
        async all(sql, params) { return (await conn.query(sql, params))[0]; },
        async run(sql, params) {
            const [r] = await conn.query(sql, params);
            return { lastID: r.insertId, changes: r.affectedRows };
        },
    });
    try { await pool.query('SELECT 1'); } catch (e) {
        if (e.code !== 'ER_BAD_DB_ERROR') { await pool.end(); throw e; }
        // First run: create the database if this user is allowed to.
        const conn = await mysql.createConnection(server);
        try { await conn.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci', [c.database]); } finally { await conn.end(); }
        await pool.query('SELECT 1');
    }
    return {
        name: 'mysql', label: 'MySQL', ...wrap(pool),
        async tx(fn) {
            const conn = await pool.getConnection();
            try {
                // After waiting for a lock, read what others just saved and not an older copy.
                await conn.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
                await conn.beginTransaction();
                const out = await fn(wrap(conn));
                await conn.commit();
                return out;
            } catch (e) { await conn.rollback().catch(() => {}); throw e; } finally { conn.release(); }
        },
        /* Run fn while holding a lock that every copy of the app respects. */
        async exclusive(fn) {
            const conn = await pool.getConnection();
            try {
                const [[row]] = await conn.query("SELECT GET_LOCK(CONCAT(DATABASE(), '.setup'), 50) AS ok");
                if (!row.ok) throw Object.assign(new Error('Another copy of the app is still preparing the database.'), { code: 'DB_DOWN' });
                try { return await fn(); } finally { await conn.query("SELECT RELEASE_LOCK(CONCAT(DATABASE(), '.setup'))"); }
            } finally { conn.release(); }
        },
        close: () => pool.end(),
    };
}

function sqliteDriver(file) {
    const { DatabaseSync } = require('node:sqlite');
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    const raw = new DatabaseSync(file);
    raw.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    const exec = {
        all: async (sql, params) => raw.prepare(sql).all(...params).map((r) => ({ ...r })),
        run: async (sql, params) => {
            const r = raw.prepare(sql).run(...params);
            return { lastID: Number(r.lastInsertRowid), changes: Number(r.changes) };
        },
    };
    // A single connection: statements outside a transaction wait for it to finish.
    let tail = Promise.resolve();
    const locked = (fn) => {
        const next = tail.then(fn);
        tail = next.catch(() => {});
        return next;
    };
    return {
        name: 'sqlite', label: 'Local demo database',
        all: (s, p) => locked(() => exec.all(s, p)),
        run: (s, p) => locked(() => exec.run(s, p)),
        tx: (fn) => locked(async () => {
            raw.exec('BEGIN');
            try { const out = await fn(exec); raw.exec('COMMIT'); return out; } catch (e) { raw.exec('ROLLBACK'); throw e; }
        }),
        exclusive: (fn) => fn(),
        close: async () => raw.close(),
    };
}

const usesMysql = config.db.driver === 'mysql' || (config.db.driver !== 'sqlite' && Boolean(config.db.host || config.production));
const base = () => offlineStore.getStore() || driver;
const DOWN = ['DB_DOWN', 'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'EHOSTUNREACH', 'EPIPE', 'PROTOCOL_CONNECTION_LOST', 'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR', 'ER_CON_COUNT_ERROR', 'ER_SERVER_SHUTDOWN', 'ER_ACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR', 'HANDSHAKE_SSL_ERROR', 'HANDSHAKE_NO_SSL_SUPPORT'];
async function connect() {
    if (base()) return base();
    driver = usesMysql ? await mysqlDriver() : sqliteDriver(config.db.sqliteFile);
    return driver;
}

const bind = (params) => (params || []).map((p) => (p === undefined ? null : typeof p === 'boolean' ? Number(p) : p));
// Inside db.tx() every call made through `db` automatically uses the transaction.
const current = () => {
    const conn = txStore.getStore() || base();
    if (!conn) throw Object.assign(new Error('The database is not connected.'), { code: 'DB_DOWN' });
    return conn;
};

const db = {
    connect,
    usesMysql,
    get driver() { const d = base(); return d && { name: d.name, label: d.label }; },
    get offline() { return Boolean(offlineStore.getStore()); },
    isUnavailable: (e) => DOWN.includes(e?.code),
    isConflict: (e) => ['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(e?.code) || e?.errno === 9007, // 9007: TiDB write conflict
    /* Run fn against the separate local demo database. Only for visitors who chose it. */
    async withOfflineDemo(prepare, fn) {
        local ||= (async () => {
            const d = sqliteDriver(config.db.sqliteFile);
            await offlineStore.run(d, prepare);
            return d;
        })().catch((e) => { local = null; throw e; });
        return offlineStore.run(await local, fn);
    },
    all: async (sql, params) => current().all(sql, bind(params)),
    get: async (sql, params) => (await current().all(sql, bind(params)))[0],
    run: async (sql, params) => current().run(sql, bind(params)),
    tx: async (fn) => { if (txStore.getStore()) return fn(); current(); return base().tx((conn) => txStore.run(conn, fn)); },
    exclusive: (fn) => base().exclusive(fn),
    insert(table, row) {
        const keys = Object.keys(row);
        return db.run(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, Object.values(row)).then((r) => r.lastID);
    },
    update(table, row, where, params) {
        const keys = Object.keys(row);
        return db.run(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE ${where}`, [...Object.values(row), ...params]).then((r) => r.changes);
    },
    isDuplicate: (e) => e.code === 'ER_DUP_ENTRY' || /UNIQUE constraint failed/.test(e.message),
    async close() { if (driver) await driver.close(); if (local) await (await local).close(); driver = null; local = null; },
};
module.exports = db;

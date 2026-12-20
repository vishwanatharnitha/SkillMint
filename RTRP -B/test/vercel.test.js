/* The Vercel entry: no startup step, so the first request prepares the database. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skillmint-vercel-'));
if (process.env.TEST_DB !== 'mysql') { process.env.DB_DRIVER = 'sqlite'; process.env.SQLITE_FILE = path.join(dir, 'app.sqlite'); }
process.env.DEMO_MODE = 'true';
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const db = require('../db');
const app = require('../index');

const root = path.join(__dirname, '..');
const config = JSON.parse(fs.readFileSync(path.join(root, '..', 'vercel.json'), 'utf8'));
let server; let base;
test.before(async () => { server = app.listen(0, '127.0.0.1'); await new Promise((r) => { server.once('listening', r); }); base = `http://127.0.0.1:${server.address().port}/api`; });
test.after(async () => { server.close(); server.closeAllConnections(); await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('the first requests prepare the database once, together', async () => {
    if (process.env.TEST_DB === 'mysql') { // make this look like a new version of the schema
        await db.connect();
        await db.run("DELETE FROM app_state WHERE name = 'schema'").catch((e) => { if (e.code !== 'ER_NO_SUCH_TABLE') throw e; });
        // Several copies of the app starting at the same moment.
        const start = () => promisify(execFile)(process.execPath, ['-e', "require('./db/ready')().then(() => require('./db').close()).catch((e) => { console.error(e); process.exit(1); })"], { cwd: root });
        await Promise.all([start(), start(), start()]);
    }
    const all = await Promise.all(['/health', '/meta', '/meta', '/health'].map((p) => fetch(base + p)));
    assert.deepEqual(all.map((r) => r.status), [200, 200, 200, 200]);
    assert.equal(Number((await db.get('SELECT COUNT(*) AS n FROM app_state')).n), 1);
    assert.equal(Number((await db.get("SELECT COUNT(*) AS n FROM users WHERE workspace = 'demo' AND full_name = 'Ananya Rao'")).n), 1);
});

test('vercel.json sends the API to the backend and everything else to the frontend', () => {
    assert.deepEqual(config.rewrites.map((r) => [r.source, r.destination.service]), [['/api/(.*)', 'backend'], ['/(.*)', 'frontend']]);
    for (const s of Object.values(config.services)) assert.ok(fs.existsSync(path.join(root, '..', s.root, 'package.json')), s.root);
    assert.ok(fs.existsSync(path.join(root, config.services.backend.entrypoint)));
    assert.ok(!JSON.stringify(config.services).includes('legacy'));
});

test('a certificate can be given as text, for hosts without files', async () => {
    const pem = '-----BEGIN CERTIFICATE-----\\nAAAA\\n-----END CERTIFICATE-----';
    const { stdout } = await promisify(execFile)(process.execPath, ['-e', "process.stdout.write(JSON.stringify(require('./config').db.readCa()))"], { cwd: root, env: { ...process.env, DB_SSL_CA: pem } });
    assert.equal(JSON.parse(stdout), pem.replace(/\\n/g, '\n'));
});

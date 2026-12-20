/* MySQL is configured but cannot be reached. The app must say so, and must never
 * show other data unless the visitor asks for the separate demo. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skillmint-outage-'));
Object.assign(process.env, { DB_DRIVER: 'auto', DB_HOST: '127.0.0.1', DB_PORT: '1', DB_USER: 'nobody', DB_PASSWORD: '', DEMO_MODE: 'true', SQLITE_FILE: path.join(dir, 'demo.sqlite') });
const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../db');
const migrate = require('../db/migrate');
const app = require('../app');

let server; let base;
const call = async (url, { token, offline, ...body } = {}, method = 'GET') => {
    const res = await fetch(`${base}/api${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...(offline && { 'X-Offline-Demo': '1' }) }, body: method === 'GET' ? undefined : JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
};
test.before(async () => { server = app.listen(0, '127.0.0.1'); await new Promise((r) => { server.once('listening', r); }); base = `http://127.0.0.1:${server.address().port}`; });
test.after(async () => { server.close(); server.closeAllConnections(); await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('a database outage is reported and never replaced silently', async () => {
    await assert.rejects(migrate(), (e) => db.isUnavailable(e));
    assert.equal(db.driver, null);
    const health = await call('/health');
    assert.deepEqual([health.status, health.data.connected, health.data.database], [503, false, 'mysql']);
    for (const [url, method] of [['/meta'], ['/auth/login', 'POST'], ['/auth/signup', 'POST']]) {
        const r = await call(url, { email: 'a@example.test', password: 'long-enough', fullName: 'A Person', accountType: 'student' }, method);
        assert.equal(r.status, 503, url);
        assert.match(r.data.message, /cannot reach its database/);
        assert.equal(r.data.demoAvailable, true);
        assert.ok(!/nobody|127\.0\.0\.1|ECONN/.test(JSON.stringify(r.data)), 'no connection details leak');
    }
});

test('the offline demo is opt-in, separate and cannot open live accounts', async () => {
    const meta = await call('/meta', { offline: true });
    assert.deepEqual([meta.status, meta.data.offlineDemo, meta.data.database.name], [200, true, 'sqlite']);
    const login = await call('/demo/login', { offline: true, account: 'ananya' }, 'POST');
    assert.equal(login.status, 200);
    assert.equal((await call('/auth/me', { offline: true, token: login.data.token })).data.workspace, 'demo');
    assert.equal((await call('/auth/me', { token: login.data.token })).status, 401, 'a demo session is refused outside the demo');
    const signup = { offline: true, fullName: 'A Person', email: 'a@example.test', password: 'long-enough', accountType: 'student' };
    assert.equal((await call('/auth/signup', signup, 'POST')).status, 503, 'no live sign-up while the live database is down');
    assert.equal((await call('/auth/signup', { ...signup, workspace: 'demo' }, 'POST')).status, 201);
});

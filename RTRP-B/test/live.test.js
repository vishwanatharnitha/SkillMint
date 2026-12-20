/* The live workspace from end to end: two new accounts, one ₹200 gig, one payment,
 * then a database restart. SQLite file by default, or MySQL with TEST_DB=mysql. */
const fs = require('fs');
const os = require('os');
const path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skillmint-live-'));
if (process.env.TEST_DB !== 'mysql') { process.env.DB_DRIVER = 'sqlite'; process.env.SQLITE_FILE = path.join(dir, 'live.sqlite'); }
const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../db');
const migrate = require('../db/migrate');
const app = require('../app');

let server; let base;
const run = Date.now();
const mails = { student: `student.${run}@live-flow.test`, employer: `employer.${run}@live-flow.test`, rival: `rival.${run}@live-flow.test`, other: `other.${run}@live-flow.test` };
const password = `Pw-${run}-long`;
async function call(token, method, url, body) {
    const res = await fetch(`${base}/api${url}`, { method, headers: { ...(token && { Authorization: `Bearer ${token}` }), 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    return { status: res.status, data: await res.json() };
}
const want = async (status, ...a) => { const r = await call(...a); assert.equal(r.status, status, `${a[1]} ${a[2]} -> ${r.status} ${JSON.stringify(r.data).slice(0, 300)}`); return r.data; };
const login = async (who) => (await want(200, null, 'POST', '/auth/login', { email: mails[who], password })).token;
const cleanUp = () => db.run("DELETE FROM users WHERE email LIKE '%@live-flow.test'");

test.before(async () => {
    await migrate();
    server = app.listen(0, '127.0.0.1');
    await new Promise((r) => { server.once('listening', r); });
    base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { await cleanUp(); server.close(); server.closeAllConnections(); await db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

test('live workflow: register, publish, apply, select, submit, approve, pay, persist', async () => {
    assert.equal((await want(200, null, 'GET', '/health')).connected, true);
    const s0 = await want(201, null, 'POST', '/auth/register', { fullName: 'Live Student', email: mails.student, password, role: 'student' });
    const e0 = await want(201, null, 'POST', '/auth/register', { fullName: 'Live Employer', businessName: 'Live Studio', email: mails.employer, password, role: 'employer' });
    assert.deepEqual([s0.user.workspace, e0.user.workspace, e0.user.orgName], ['live', 'live', 'Live Studio']);
    const hash = (await db.get('SELECT password FROM users WHERE email = ?', [mails.student])).password;
    assert.match(hash, /^\$2[aby]\$10\$/, 'the password is stored as a bcrypt hash');
    await want(409, null, 'POST', '/auth/register', { fullName: 'Copy', email: mails.student.toUpperCase(), password, role: 'student' });
    await want(401, null, 'POST', '/auth/login', { email: mails.student, password: 'wrong-password' });
    await want(401, null, 'POST', '/auth/login', { email: "' OR 1=1 -- ", password: "' OR '1'='1" });

    let e = await login('employer');
    const draft = { title: 'Poster for a coding club meetup', category: 'Design', description: 'Design one A4 poster for a college coding club meetup. The text and the logo are provided.', deliverables: ['One A4 poster as PDF'], requirements: [{ skill_id: 'canva', level: 1 }], payment: 200, payment_terms: 'Within 3 days of approval', minutes: 90, deadline: new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), work_mode: 'remote', flexible: true, first_timer: true, revisions: 1 };
    const gig = await want(201, e, 'POST', '/gigs', draft);

    let s = await login('student');
    await want(200, s, 'POST', '/student/onboarding', { answers: { presentations: 2 }, skills: [{ skillId: 'canva', proficiency: 2 }], profile: {}, availability: { college_start: '09:00', college_end: '16:00', free_start: '17:00', free_end: '21:00', days: [1, 2, 3, 4, 5], weekend: true, weekend_start: '10:00', weekend_end: '18:00', max_hours_week: 8 } });
    const skills = await want(201, s, 'POST', '/students/skills', { skillId: 'excel', proficiency: 1 });
    assert.deepEqual(skills.map((x) => x.skill_id).sort(), (await want(200, s, 'GET', '/students/skills')).map((x) => x.skill_id).sort());
    await want(409, s, 'POST', '/students/skills', { skillId: 'excel' });
    assert.equal((await want(200, s, 'GET', '/challenges')).length, 7);
    assert.equal((await want(200, s, 'GET', '/skill-passport')).student.id, s0.user.id);

    const found = (await want(200, s, 'GET', '/gigs?q=coding')).gigs.find((g) => g.id === gig.id);
    assert.ok(found.match.score > 0 && found.match.score <= 100);
    assert.equal((await want(200, s, 'GET', '/gigs?q=coding')).gigs[0].match.score, found.match.score, 'scores are repeatable');
    const body = { gigId: gig.id, intro: 'I make posters for my own college club.', confirmAvailability: true };
    const twice = await Promise.all([call(s, 'POST', '/applications', body), call(s, 'POST', '/applications', body)]);
    assert.deepEqual(twice.map((x) => x.status).sort(), [201, 409], 'two clicks make one application');
    const id = twice.find((x) => x.status === 201).data.id;
    assert.equal((await want(200, s, 'GET', '/applications/my')).length, 1);

    const inbox = await want(200, e, 'GET', '/employer/applications');
    assert.deepEqual([inbox.length, inbox[0].id, inbox[0].student], [1, id, 'Live S.']);
    await want(409, e, 'DELETE', `/gigs/${gig.id}`);

    // Another employer, another student and the applicant cannot step outside their role.
    const rival = (await want(201, null, 'POST', '/auth/register', { fullName: 'Rival Boss', businessName: 'Rival Co', email: mails.rival, password, role: 'employer' })).token;
    const other = (await want(201, null, 'POST', '/auth/register', { fullName: 'Other Student', email: mails.other, password, role: 'student' })).token;
    for (const t of [rival, other]) await want(404, t, 'PATCH', `/applications/${id}/status`, { status: 'selected' });
    await want(404, rival, 'PUT', `/gigs/${gig.id}`, draft);
    await want(404, rival, 'DELETE', `/gigs/${gig.id}`);
    await want(403, s, 'GET', '/employer/applications');
    await want(409, s, 'PATCH', `/applications/${id}/status`, { status: 'selected' });

    await want(200, e, 'PATCH', `/applications/${id}/status`, { status: 'selected' });
    assert.equal((await want(200, s, 'GET', `/applications/${id}`)).status, 'selected');
    assert.ok((await want(200, s, 'GET', '/notifications')).some((n) => /selected/.test(n.title)));
    await want(200, s, 'PATCH', `/applications/${id}/status`, { status: 'in_progress' });
    const sent = await want(201, s, 'POST', `/applications/${id}/submit-work`, { link: 'https://example.com/poster.pdf' });
    const work = sent.submissions[0].id;
    assert.equal((await want(200, e, 'GET', `/applications/${id}`)).submissions[0].link, 'https://example.com/poster.pdf');

    await want(403, s, 'PATCH', `/work/${work}/approve`);
    await want(404, rival, 'PATCH', `/work/${work}/approve`);
    await want(400, e, 'PATCH', `/work/${work}/request-revision`, {});
    await want(200, e, 'PATCH', `/work/${work}/request-revision`, { feedback: 'Please make the date larger.' });
    await want(409, e, 'PATCH', `/work/${work}/approve`);
    const again = await want(201, s, 'POST', `/applications/${id}/submit-work`, { body: 'The date is larger now.' });
    const approvals = await Promise.all([1, 2].map(() => call(e, 'PATCH', `/work/${again.submissions[0].id}/approve`, { feedback: 'Great work.', rating: 5 })));
    assert.deepEqual(approvals.map((x) => x.status).sort(), [200, 409], 'work is approved once');

    // Practice payout account: only an ending is accepted, and only the paying employer sees it.
    const bank = { method: 'bank', holderName: 'Live Student', provider: 'Demo Bank', ending: '5678' };
    assert.equal((await want(200, s, 'GET', '/wallet/methods')).length, 0);
    const unpaid = await want(200, e, 'GET', `/applications/${id}`);
    assert.equal(unpaid.payments[0].payTo.method, null);
    await want(400, s, 'POST', '/wallet/methods', { ...bank, ending: '000012345678' });
    await want(400, s, 'POST', '/wallet/methods', { ...bank, provider: 'Demo 000012345678' });
    await want(403, e, 'POST', '/wallet/methods', bank);
    await want(201, s, 'POST', '/wallet/methods', { method: 'upi', holderName: 'Live Student', provider: 'demobank', ending: 'dent' });
    await want(201, s, 'POST', '/wallet/methods', bank);
    await want(201, s, 'POST', '/wallet/methods', bank);
    assert.equal((await want(200, other, 'GET', '/wallet/methods')).length, 0);
    assert.deepEqual((await want(200, e, 'GET', `/applications/${id}`)).payments[0].payTo, { student: 'Live Student', method: 'bank', holder_name: 'Live Student', provider: 'Demo Bank', ending: '5678' });

    const [pay, ...more] = await want(200, s, 'GET', '/payments/my');
    assert.deepEqual([pay.amount, pay.status, more.length], [200, 'pending', 0]);
    const owed = await want(200, s, 'GET', '/earnings/summary');
    assert.deepEqual([owed.received, owed.pending, owed.percent], [0, 200, 0], 'pending money is not earned yet');
    await want(403, s, 'PATCH', `/payments/${pay.id}/status`, { status: 'received' });
    await want(404, rival, 'PATCH', `/payments/${pay.id}/status`, { status: 'received' });
    const marks = await Promise.all([1, 2, 3].map(() => call(e, 'PATCH', `/payments/${pay.id}/status`, { status: 'received' })));
    assert.deepEqual(marks.map((x) => x.status).sort(), [200, 409, 409], 'a payment is recorded once');

    assert.equal((await want(200, e, 'GET', `/applications/${id}`)).payments[0].payTo, undefined, 'hidden again once paid');
    const expected = { goal: 500, received: 200, pending: 0, remaining: 300, percent: 40, paidGigs: 1 };
    assert.deepEqual(await want(200, s, 'GET', '/earnings/summary'), expected);

    // Log out on the server, restart the database connection, and log in again.
    await want(200, s, 'POST', '/auth/logout'); await want(200, e, 'POST', '/auth/logout');
    await want(401, s, 'GET', '/auth/me'); await want(401, e, 'GET', '/employer/dashboard');
    await db.close(); await migrate();
    s = await login('student'); e = await login('employer');
    assert.deepEqual(await want(200, s, 'GET', '/earnings/summary'), expected);
    assert.equal((await want(200, s, 'GET', '/student/mission')).percent, 40);
    assert.equal((await want(200, s, 'GET', '/applications/my'))[0].status, 'payment_received');
    assert.equal((await want(200, s, 'GET', '/students/profile')).skills.length, 2);
    assert.equal((await want(200, s, 'GET', '/wallet/methods')).length, 2, 'saving twice keeps one');
    assert.equal((await want(200, e, 'GET', '/gigs/mine'))[0].status, 'completed');
    assert.equal((await want(200, e, 'GET', '/employer/dashboard')).stats.paid, 200);
});

test('two payments recorded together are both counted, and earnings can pass ₹500', async () => {
    const [student, employer] = await Promise.all(['student', 'employer'].map(async (w) => (await db.get('SELECT id FROM users WHERE email = ?', [mails[w]])).id));
    const e = await login('employer'); const s = await login('student');
    const ids = [];
    for (const [n, payment] of [[1, 250], [2, 300]]) {
        const gigId = await db.insert('gigs', { employer_id: employer, title: `Second round ${n}`, category: 'Design', description: 'x', deliverables: '[]', payment, status: 'filled', created_at: '2026-01-01 00:00:00' });
        const app1 = await db.insert('applications', { gig_id: gigId, student_id: student, status: 'payment_pending', created_at: '2026-01-01 00:00:00', updated_at: '2026-01-01 00:00:00' });
        ids.push(await db.insert('simulated_payments', { application_id: app1, student_id: student, amount: payment, created_at: '2026-01-01 00:00:00' }));
    }
    await Promise.all(ids.map((p) => want(200, e, 'PATCH', `/payments/${p}/status`, { status: 'received' })));
    const sum = await want(200, s, 'GET', '/earnings/summary');
    assert.deepEqual([sum.received, sum.remaining, sum.percent, sum.paidGigs], [750, 0, 100, 3]);
    assert.equal((await want(200, s, 'GET', '/student/mission')).celebrate, true);
});

test('an employer can take down a gig nobody is working on', async () => {
    const e = await login('employer');
    const employer = (await want(200, e, 'GET', '/auth/me')).id;
    const id = await db.insert('gigs', { employer_id: employer, title: 'Unused gig', category: 'Design', description: 'x', deliverables: '[]', payment: 100, created_at: '2026-01-01 00:00:00' });
    await want(200, e, 'DELETE', `/gigs/${id}`);
    assert.equal((await db.get('SELECT status FROM gigs WHERE id = ?', [id])).status, 'removed');
    await want(404, e, 'DELETE', `/gigs/${id}`);
});

test('simulated withdrawals: limits, duplicates, refunds and privacy', async () => {
    const { timing } = require('../domain/wallet');
    const s = await login('student'); const other = await login('other'); const e = await login('employer');
    const key = () => `key-${Math.random().toString(16).slice(2).padEnd(16, '0')}`;
    const bank = { method: 'bank', holderName: 'Live Student', provider: 'Wallet Bank', ending: '9999' };
    const ask = (amount, extra = {}) => call(s, 'POST', '/wallet/withdrawals', { amount, requestKey: key(), details: bank, ...extra });
    const money = async (who) => { const w = await want(200, who, 'GET', '/wallet'); return [w.available, w.reserved, w.withdrawn]; };
    const mission = await want(200, s, 'GET', '/earnings/summary');
    const all = mission.received;
    assert.deepEqual(await money(s), [all, 0, 0]);

    for (const amount of [0, -5, 10.5, 'abc', null]) assert.equal((await ask(amount)).status, 400, `amount ${amount}`);
    assert.equal((await ask(all + 1)).status, 422);
    for (const details of [null, { ...bank, ending: '000012349999' }, { ...bank, holderName: '' }, { ...bank, method: 'card' }, { method: 'upi', holderName: 'A B', provider: 'demo', ending: 'a b' }]) assert.equal((await ask(10, { details })).status, 400);
    await want(403, e, 'GET', '/wallet'); await want(401, null, 'GET', '/wallet');
    assert.deepEqual(await money(s), [all, 0, 0], 'refused requests change nothing');

    try {
        timing.stepMs = 1e9; // hold transfers in place
        const requestKey = key();
        const same = await Promise.all([1, 2, 3].map(() => ask(100, { requestKey })));
        assert.deepEqual(same.map((x) => x.status), [201, 201, 201]);
        assert.equal(new Set(same.map((x) => x.data.reference)).size, 1, 'the same request makes one withdrawal');
        assert.deepEqual(await money(s), [all - 100, 100, 0], 'the money is reserved');
        const race = await Promise.all([1, 2, 3].map(() => ask(all - 100)));
        assert.deepEqual(race.map((x) => x.status).sort(), [201, 422, 422], 'the balance cannot be spent twice');
        assert.deepEqual(await money(s), [0, all, 0]);

        const { id } = same[0].data;
        await want(404, other, 'GET', `/wallet/withdrawals/${id}`);
        assert.equal((await want(200, other, 'GET', '/wallet/transactions')).length, 0);
        const method = (await want(200, s, 'GET', '/wallet/methods')).find((m) => m.ending === '9999').id;
        await want(404, other, 'DELETE', `/wallet/methods/${method}`);

        timing.stepMs = 0; // everything open settles on the next look
        await Promise.all([1, 2, 3].map(() => want(200, s, 'GET', '/wallet')));
        assert.deepEqual(await money(s), [0, 0, all]);
        assert.deepEqual((await want(200, s, 'GET', `/wallet/withdrawals/${id}`)).events.map((x) => x.status), ['requested', 'processing', 'successful']);

        // A failed transfer stays reserved until it is refunded, and comes back once.
        timing.stepMs = 1e9;
        const { application_id: app1 } = await db.get('SELECT MAX(application_id) AS application_id FROM simulated_payments p JOIN users u ON u.id = p.student_id WHERE u.email = ?', [mails.student]);
        await db.insert('simulated_payments', { application_id: app1, student_id: (await want(200, other, 'GET', '/auth/me')).id, amount: 80, status: 'received', created_at: '2026-01-01 00:00:00' });
        await want(404, other, 'POST', '/wallet/withdrawals', { amount: 10, requestKey: key(), methodId: method });
        const failing = await want(201, other, 'POST', '/wallet/withdrawals', { amount: 80, requestKey: key(), details: { ...bank, provider: 'Fail Bank' } });
        assert.deepEqual(await money(other), [0, 80, 0]);
        timing.stepMs = 0;
        await Promise.all([1, 2, 3, 4].map(() => want(200, other, 'GET', `/wallet/withdrawals/${failing.id}`)));
        const after = await want(200, other, 'GET', `/wallet/withdrawals/${failing.id}`);
        assert.deepEqual(after.events.map((x) => x.status), ['requested', 'processing', 'failed', 'refunded']);
        assert.deepEqual(await money(other), [80, 0, 0], 'refunded exactly once');
        assert.equal((await want(200, other, 'GET', '/notifications')).filter((n) => /returned to your balance/.test(n.title)).length, 1);
    } finally { timing.stepMs = 1500; }

    assert.deepEqual(await want(200, s, 'GET', '/earnings/summary'), mission, 'First ₹500 is not reduced');
    await db.close(); await migrate();
    const again = await login('student');
    assert.deepEqual((await want(200, again, 'GET', '/wallet/transactions')).filter((t) => t.kind === 'withdrawal').map((t) => t.status), ['successful', 'successful']);
});

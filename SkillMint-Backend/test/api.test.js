/* End-to-end API tests over real HTTP. SQLite in memory by default, or MySQL with TEST_DB=mysql. */
process.env.DEMO_MODE = 'true';
if (process.env.TEST_DB !== 'mysql') { process.env.DB_DRIVER = 'sqlite'; process.env.SQLITE_FILE = ':memory:'; }
const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('../db');
const migrate = require('../db/migrate');
const { resetDemo, DEMO_PASSWORD, mail } = require('../db/seed');
const app = require('../app');

let base; let server;
async function call(token, method, url, body, raw) {
    const res = await fetch(`${base}/api${url}`, { method, headers: { ...(token && { Authorization: `Bearer ${token}` }), 'Content-Type': raw ? 'application/octet-stream' : 'application/json' }, body: raw || (body && JSON.stringify(body)) });
    const text = await res.text();
    let data; try { data = JSON.parse(text); } catch { data = text; }
    return { status: res.status, data, headers: res.headers };
}
const ok = async (...a) => { const r = await call(...a); assert.ok(r.status < 300, `${a[1]} ${a[2]} -> ${r.status} ${JSON.stringify(r.data).slice(0, 300)}`); return r.data; };
const fails = async (status, ...a) => { const r = await call(...a); assert.equal(r.status, status, `${a[1]} ${a[2]} -> ${r.status} ${JSON.stringify(r.data).slice(0, 300)}`); return r.data; };
const as = async (account) => (await ok(null, 'POST', '/demo/login', { account })).token;
const login = async (key) => (await ok(null, 'POST', '/auth/login', { email: mail(key), password: DEMO_PASSWORD })).token;

const availability = { college_start: '09:00', college_end: '16:00', free_start: '17:00', free_end: '21:00', days: [1, 2, 3, 4, 5], weekend: true, weekend_start: '10:00', weekend_end: '18:00', max_hours_week: 8 };
const onboard = (t, extra = {}) => ok(t, 'POST', '/student/onboarding', { answers: { presentations: 2, spreadsheets: 2 }, skills: [{ skillId: 'presentation-design', proficiency: 2 }, { skillId: 'canva', proficiency: 1 }, { skillId: 'excel', proficiency: 2 }, { skillId: 'data-entry', proficiency: 1 }], profile: { interests: ['Design', 'Data'], work_mode: 'remote', ...extra }, availability });
const slide = { headline: 'Put your shop in front of students', bullets: ['3,000 students expected', 'Two days, 14 events', 'Book a stall for ₹5,000'], visual: 'number', self: [2, 2, 1] };
const gigNamed = async (t, title) => (await ok(t, 'GET', '/gigs')).gigs.find((g) => g.title.startsWith(title));
const applyTo = (t, gig, evidenceIds = []) => call(t, 'POST', '/applications', { gigId: gig.id, intro: 'I would like to help with this and can start tomorrow.', confirmAvailability: true, evidenceIds });

test.before(async () => {
    await migrate(); await resetDemo();
    await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
    base = `http://127.0.0.1:${server.address().port}`;
});
test.after(async () => { if (process.env.TEST_DB === 'mysql') await db.run("DELETE FROM users WHERE email LIKE '%@example.test'"); server.close(); server.closeAllConnections(); await db.close(); });

test('the complete First ₹500 journey, with a newly registered student', async () => {
    const reg = await ok(null, 'POST', '/auth/signup', { fullName: 'Ananya Test', email: 'ananya.test@example.test', password: 'a-long-password', accountType: 'student', workspace: 'demo' });
    const s = reg.token;
    assert.equal(reg.user.onboarded, false);
    assert.equal((await ok(s, 'GET', '/student/home')).next.to, '/onboarding');
    const dna = await ok(s, 'POST', '/student/dna', { answers: { presentations: 2, spreadsheets: 2 } });
    assert.deepEqual(dna.suggestions.slice(0, 2).map((x) => x.skillId).sort(), ['excel', 'presentation-design']);
    const profile = await onboard(s);
    assert.ok(profile.skills.every((k) => k.source === 'dna' && k.reason));
    const before = await gigNamed(s, 'College event poster');
    const graded = await ok(s, 'POST', '/student/challenges/slide/submit', { answer: slide });
    assert.equal(graded.score, 100);
    const gig = await gigNamed(s, 'College event poster');
    assert.ok(gig.match.score > before.match.score, 'evidence raises the match');
    assert.equal(gig.risk.level, 'low');
    const home = await ok(s, 'GET', '/student/home');
    assert.equal(home.mission.next.gig.payment, 200);
    const detail = await ok(s, 'GET', `/gigs/${gig.id}`);
    const app1 = await applyTo(s, gig, detail.evidence.map((e) => e.id));
    assert.equal(app1.status, 201);
    assert.equal((await applyTo(s, gig)).status, 409, 'duplicates are refused');

    const e = await login('rhea');
    async function employerRun(gigId, appId, revise) {
        const { applicants } = await ok(e, 'GET', `/gigs/${gigId}/applicants`);
        const mine = applicants.find((a) => a.id === appId);
        assert.equal(mine.student.name, 'Ananya T.', 'surname hidden before selection');
        assert.ok(!/Institute|University|\byour\b/.test(JSON.stringify(applicants.map((a) => [a.student, a.match]))), 'college is hidden and reasons are written for employers');
        await ok(e, 'POST', `/applications/${appId}/status`, { to: 'under_review' });
        await ok(e, 'POST', `/applications/${appId}/status`, { to: 'shortlisted' });
        await ok(e, 'POST', `/applications/${appId}/status`, { to: 'selected' });
        await ok(s, 'POST', `/applications/${appId}/status`, { to: 'in_progress' });
        await fails(400, s, 'POST', `/applications/${appId}/submissions`, {});
        await ok(s, 'POST', `/applications/${appId}/submissions`, { link: 'https://example.com/work' });
        if (revise) {
            await fails(400, e, 'POST', `/applications/${appId}/status`, { to: 'revision_requested' });
            await ok(e, 'POST', `/applications/${appId}/status`, { to: 'revision_requested', note: 'Please make the date larger.' });
            await ok(s, 'POST', `/applications/${appId}/submissions`, { body: 'The date is larger now.' });
        }
        await ok(e, 'POST', `/applications/${appId}/status`, { to: 'approved', note: 'Great work.', rating: 5 });
        return ok(s, 'GET', '/student/mission');
    }
    const pending = await employerRun(gig.id, app1.data.id, true);
    assert.deepEqual([pending.received, pending.pending], [0, 200], 'pending money is not counted as earned');
    await ok(e, 'POST', `/applications/${app1.data.id}/status`, { to: 'payment_received' });
    const mid = await ok(s, 'GET', '/student/mission');
    assert.deepEqual([mid.received, mid.percent, mid.next.gig.payment], [200, 40, 300]);
    assert.match(mid.next.gig.title, /Spreadsheet/);

    const app2 = await applyTo(s, mid.next.gig);
    assert.equal(app2.status, 201);
    await employerRun(mid.next.gig.id, app2.data.id, false);
    await ok(e, 'POST', `/applications/${app2.data.id}/status`, { to: 'payment_received' });
    const end = await ok(s, 'GET', '/student/mission');
    assert.deepEqual([end.received, end.percent, end.celebrate], [500, 100, true]);
    await ok(s, 'POST', '/student/mission/seen');
    assert.equal((await ok(s, 'GET', '/student/mission')).celebrate, false);
    const history = (await ok(s, 'GET', `/applications/${app1.data.id}`)).history.map((h) => h.to_status);
    assert.deepEqual(history, ['applied', 'under_review', 'shortlisted', 'selected', 'in_progress', 'submitted', 'revision_requested', 'submitted', 'approved', 'payment_pending', 'payment_received']);
    const journey = await ok(s, 'GET', `/demo/journey?student=${reg.user.id}`);
    assert.equal(journey.steps.length, 17);
    assert.ok(journey.steps.every((x) => x.done), JSON.stringify(journey.steps.filter((x) => !x.done)));
    await resetDemo(); // the gigs above are now finished, so give later tests a fresh set
});

test('authentication, roles and ownership are enforced on the server', async () => {
    const [student, employer, admin, other] = [await as('zoya'), await as('rhea'), await as('admin'), await as('meera')];
    await fails(401, null, 'GET', '/student/home');
    await fails(401, 'not-a-token', 'GET', '/student/home');
    await fails(401, null, 'POST', '/auth/login', { email: mail('zoya'), password: 'wrong' });
    await fails(400, null, 'POST', '/auth/login', { email: mail('zoya'), password: { password: 1 } });
    await fails(400, null, 'POST', '/auth/signup', { fullName: 'Evil Admin', email: 'x@example.test', password: 'long-enough', accountType: 'admin' });
    await fails(409, null, 'POST', '/auth/signup', { fullName: 'Copy Cat', email: mail('zoya'), password: 'long-enough', accountType: 'student' });
    await fails(403, student, 'GET', '/employer/dashboard');
    await fails(403, employer, 'GET', '/student/home');
    await fails(403, student, 'GET', '/admin/overview');
    await fails(403, admin, 'POST', '/gigs', {});
    const gig = await gigNamed(student, 'Presentation redesign');
    const a = (await applyTo(student, gig)).data;
    await fails(404, other, 'GET', `/applications/${a.id}`);
    await fails(404, other, 'POST', `/applications/${a.id}/status`, { to: 'withdrawn' });
    await fails(409, student, 'POST', `/applications/${a.id}/status`, { to: 'selected' });
    await fails(409, employer, 'POST', `/applications/${a.id}/status`, { to: 'payment_received' });
    await fails(409, student, 'POST', `/applications/${a.id}/submissions`, { body: 'Too early.' });
    const me = await ok(student, 'GET', '/auth/me');
    await ok(admin, 'POST', `/admin/users/${me.id}/suspend`, { suspended: true });
    await fails(403, student, 'GET', '/student/home');
    await ok(admin, 'POST', `/admin/users/${me.id}/suspend`, { suspended: false });
    assert.ok(!JSON.stringify(await ok(employer, 'GET', `/gigs/${gig.id}/applicants`)).includes('@'), 'no contact details leak');
});

test('places cannot be overfilled and unrelated withdrawals do not reopen a gig', async () => {
    const employer = await as('rhea');
    const [x, y] = [await as('rohan'), await as('zoya')];
    const gig = (await ok(employer, 'GET', '/gigs/mine')).find((g) => g.title.startsWith('Presentation redesign'));
    const b = (await ok(y, 'GET', '/applications')).find((q) => q.gig_id === gig.id);
    const r = await applyTo(x, gig);
    assert.equal(r.status, 201, JSON.stringify(r.data));
    const results = await Promise.all([r.data.id, b.id].map((id) => call(employer, 'POST', `/applications/${id}/status`, { to: 'selected' })));
    assert.deepEqual(results.map((q) => q.status).sort(), [200, 409]);
    const loser = results[0].status === 409 ? [x, r.data.id] : [y, b.id];
    await ok(loser[0], 'POST', `/applications/${loser[1]}/status`, { to: 'withdrawn' });
    assert.equal((await ok(employer, 'GET', '/gigs/mine')).find((g) => g.id === gig.id).status, 'filled');
});

test('search, filters, risk and Skill Bridge', async () => {
    const t = await as('rohan');
    const list = async (q) => (await ok(t, 'GET', `/gigs?${q}`)).gigs;
    assert.ok((await list('q=spreadsheet')).some((g) => /Spreadsheet/.test(g.title)));
    assert.ok((await list('remote=1')).every((g) => g.work_mode === 'remote'));
    assert.ok((await list('minPay=300&maxPay=500')).every((g) => g.payment >= 300 && g.payment <= 500));
    assert.ok((await list('maxMinutes=90')).every((g) => g.minutes <= 90));
    assert.ok((await list('type=team')).every((g) => g.gig_type === 'team'));
    assert.ok((await list('skill=excel')).every((g) => g.requirements.some((r) => r.skill_id === 'excel')));
    assert.ok((await list('verified=1')).every((g) => g.employer.verification === 'demo_verified'));
    const first = await list('first=1');
    assert.ok(first.length && first.every((g) => g.first_timer && g.risk.level !== 'high' && g.experience_level === 'none'));
    const high = await list('risk=high');
    assert.equal(high.length, 1);
    assert.equal((await list('sort=pay_high'))[0].payment, 5000);
    const pays = (await list('sort=pay_low')).map((g) => g.payment);
    assert.deepEqual(pays, [...pays].sort((a, b) => a - b));
    assert.ok(!(await ok(t, 'GET', '/student/home')).top.some((g) => g.risk.level === 'high'));
    const gap = await ok(t, 'GET', `/gigs/${(await gigNamed(t, 'Spreadsheet')).id}`);
    assert.equal(gap.match.eligible, false);
    assert.ok(gap.bridge.challenges.some((c) => c.id === 'sheet') && gap.bridge.alternatives.length);
    assert.equal((await applyTo(t, gap)).status, 422);
    await ok(t, 'POST', '/reports', { targetType: 'gig', targetId: high[0].id, reason: 'Asks for money' });
    await fails(409, t, 'POST', '/reports', { targetType: 'gig', targetId: high[0].id, reason: 'Asks for money' });
});

test('Campus Mode keeps exam days free and changes recommendations', async () => {
    const t = (await ok(null, 'POST', '/auth/signup', { fullName: 'Exam Student', email: 'exam@example.test', password: 'a-long-password', accountType: 'student', workspace: 'demo' })).token;
    await onboard(t);
    const gig = await gigNamed(t, 'College event poster');
    assert.equal(gig.match.schedule.fits, true);
    await ok(t, 'POST', '/student/exams', { label: 'Semester exams', start_date: new Date(Date.now() - 86400000).toISOString().slice(0, 10), end_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10) });
    const after = await gigNamed(t, 'College event poster');
    assert.equal(after.match.schedule.fits, false);
    assert.equal((await ok(t, 'GET', '/student/home')).top.length, 0);
    await fails(400, t, 'PUT', '/student/availability', { ...availability, free_start: '22:00' });
});

test('Smart Gig Builder blocks unclear or risky listings', async () => {
    const e = await as('rhea');
    const draft = { title: 'Poster for a science fair', category: 'Design', description: 'Design a single A4 poster for a fictional school science fair. Text is provided.', deliverables: ['One A4 poster as PDF'], requirements: [{ skill_id: 'canva', level: 1 }], payment: 220, payment_terms: 'Paid within 3 days of approval', minutes: 90, deadline: new Date(Date.now() + 8 * 86400000).toISOString().slice(0, 10), revisions: 1, first_timer: true };
    const r = await ok(e, 'POST', '/gigs/review', draft);
    assert.equal(r.canPublish, true);
    assert.ok(r.summary.some((s) => s.includes('₹220')));
    await fails(422, e, 'POST', '/gigs', { ...draft, deliverables: [] });
    await fails(422, e, 'POST', '/gigs', { ...draft, description: `${draft.description} Pay a registration fee to start.` });
    const gig = await ok(e, 'POST', '/gigs', draft);
    await ok(e, 'PUT', `/gigs/${gig.id}`, { ...draft, payment: 260 });
    await fails(404, await as('rohan'), 'GET', '/gigs/999999');
    await ok(e, 'POST', `/gigs/${gig.id}/status`, { status: 'closed' });
    assert.ok(!await gigNamed(await as('rohan'), 'Poster for a science'));
});

test('Team-Up: consent, agreed split and shared payment', async () => {
    const [lead, two, three, e, outsider] = [await as('zoya'), await as('meera'), (await ok(null, 'POST', '/auth/login', { email: mail('kabir'), password: DEMO_PASSWORD })).token, (await ok(null, 'POST', '/auth/login', { email: mail('vikram'), password: DEMO_PASSWORD })).token, await as('rohan')];
    const gig = await gigNamed(lead, 'Promotional website');
    const team = await ok(lead, 'POST', '/teams', { gigId: gig.id, name: 'Three Tabs' });
    await fails(404, outsider, 'GET', `/teams/${team.id}`);
    const ideas = await ok(lead, 'GET', `/teams/${team.id}/suggestions`);
    const ananya = await ok(await as('ananya'), 'GET', '/auth/me');
    assert.ok(!ideas.some((p) => p.id === ananya.id), 'students who did not opt in are not suggested');
    await fails(403, lead, 'POST', `/teams/${team.id}/invite`, { userId: ananya.id, skillId: 'content-writing' });
    for (const [tok, skill] of [[two, 'content-writing'], [three, 'web-development']]) {
        await ok(lead, 'POST', `/teams/${team.id}/invite`, { userId: (await ok(tok, 'GET', '/auth/me')).id, skillId: skill });
        assert.equal((await ok(tok, 'GET', `/teams/${team.id}`)).messages.length, 0);
        await ok(tok, 'POST', `/teams/${team.id}/respond`, { accept: true });
    }
    const body = { gigId: gig.id, teamId: team.id, intro: 'We cover build, design and writing between us.', confirmAvailability: true };
    await fails(400, lead, 'POST', '/applications', body);
    const plan = (await ok(lead, 'GET', `/teams/${team.id}`)).members.map((m, i) => ({ userId: m.userId, share: [33, 33, 34][i], responsibility: m.responsibility }));
    await fails(400, lead, 'PUT', `/teams/${team.id}/plan`, { members: plan.map((p) => ({ ...p, share: 50 })) });
    await ok(lead, 'PUT', `/teams/${team.id}/plan`, { members: plan });
    await ok(two, 'POST', `/teams/${team.id}/agree`);
    await ok(three, 'POST', `/teams/${team.id}/agree`);
    await ok(two, 'POST', `/teams/${team.id}/messages`, { text: 'Draft copy is ready.' });
    const full = await ok(two, 'POST', `/teams/${team.id}/tasks`, { title: 'Check on mobile' });
    await ok(two, 'PATCH', `/teams/${team.id}/tasks/${full.tasks[0].id}`, { done: true });
    const a = await ok(lead, 'POST', '/applications', body);
    await fails(403, two, 'POST', `/applications/${a.id}/submissions`, { body: 'Not the lead.' });
    await ok(e, 'POST', `/applications/${a.id}/status`, { to: 'selected' });
    await ok(lead, 'POST', `/applications/${a.id}/status`, { to: 'in_progress' });
    await ok(lead, 'POST', `/applications/${a.id}/submissions`, { link: 'https://example.com/site' });
    await ok(e, 'POST', `/applications/${a.id}/status`, { to: 'approved', note: 'Lovely teamwork.' });
    const done = await ok(e, 'POST', `/applications/${a.id}/status`, { to: 'payment_received' });
    assert.equal(done.payments.reduce((n, p) => n + p.amount, 0), 1500);
    assert.equal((await ok(three, 'GET', '/student/earnings')).received, 510);
});

test('messaging needs a relationship and respects blocks', async () => {
    const [e, t] = [await as('rhea'), await as('rohan')];
    const ids = [(await ok(e, 'GET', '/auth/me')).id, (await ok(t, 'GET', '/auth/me')).id];
    const quick = await db.get('SELECT id FROM users WHERE email = ?', [mail('quick')]);
    await fails(403, t, 'POST', `/messages/${quick.id}`, { text: 'Hello' });
    const app = (await ok(t, 'GET', '/applications')).find((a) => a.title.startsWith('College event poster'));
    const st = await call(e, 'POST', `/applications/${app.id}/status`, { to: 'shortlisted' });
    assert.equal(st.status, 200);
    await ok(e, 'POST', `/messages/${ids[1]}`, { text: 'Can you start on Friday?' });
    assert.equal((await ok(t, 'GET', '/messages')).find((c) => c.id === ids[0]).unread, 1);
    assert.equal((await ok(t, 'GET', `/messages/${ids[0]}`)).length, 1);
    await ok(t, 'POST', '/blocks', { userId: ids[0] });
    await fails(403, e, 'POST', `/messages/${ids[1]}`, { text: 'Hello?' });
    await ok(t, 'DELETE', `/blocks/${ids[0]}`);
});

test('files are checked, private and shared only with the right employer', async () => {
    const [t, other, e] = [await as('rohan'), await as('meera'), await as('rhea')];
    await fails(400, t, 'POST', '/files?name=run.exe', null, Buffer.from('MZ'));
    await fails(400, t, 'POST', '/files?name=fake.png', null, Buffer.from('not a png'));
    await fails(413, t, 'POST', '/files?name=big.txt', null, Buffer.alloc(3 * 1024 * 1024 + 10, 65));
    const f = await ok(t, 'POST', '/files?name=notes.txt', null, Buffer.from('hello'));
    await fails(404, other, 'GET', `/files/${f.id}`);
    await fails(404, e, 'GET', `/files/${f.id}`);
    await ok(t, 'POST', '/student/evidence', { skillId: 'canva', title: 'Club poster', fileId: f.id });
    assert.equal((await call(e, 'GET', `/files/${f.id}`)).data, 'hello');
    await fails(404, other, 'POST', '/student/evidence', { skillId: 'canva', title: 'Stolen', fileId: f.id });
    await fails(400, t, 'POST', '/student/evidence', { skillId: 'canva', title: 'Script', url: 'javascript:alert(1)' });
});

test('admin moderation, and a demo reset that leaves live accounts alone', async () => {
    const live = await ok(null, 'POST', '/auth/signup', { fullName: 'Live Student', email: 'live@example.test', password: 'a-long-password', accountType: 'student' });
    await onboard(live.token);
    assert.equal((await ok(live.token, 'GET', '/gigs')).gigs.length, 0, 'demo gigs never mix with live accounts');
    await fails(403, live.token, 'POST', '/demo/reset');
    const admin = await as('admin');
    const o = await ok(admin, 'GET', '/admin/overview');
    assert.ok(o.flagged.length && o.verifications.length && !o.users.some((u) => u.name === 'Live S.'));
    await ok(admin, 'POST', `/admin/verifications/${o.verifications[0].id}`, { approve: true });
    await ok(admin, 'POST', `/admin/reports/${o.reports.at(-1).id}`, { status: 'upheld', resolution: 'It asks for an upfront fee.' });
    await ok(admin, 'POST', `/admin/gigs/${o.flagged[0].id}/remove`, { reason: 'It asks for an upfront fee.' });
    assert.ok(!await gigNamed(await as('rohan'), 'Work from home'));
    await ok(admin, 'POST', '/demo/reset');
    await fails(401, admin, 'GET', '/auth/me');
    assert.ok(await gigNamed(await as('rohan'), 'Work from home'));
    assert.equal((await ok(live.token, 'GET', '/student/profile')).skills.length, 4);
});

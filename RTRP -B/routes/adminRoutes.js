/* Lightweight moderation. An admin only ever sees their own workspace. */
const express = require('express');
const db = require('../db');
const { role } = require('../middleware/auth');
const { ApiError, notFound, v } = require('../services/http');
const { loadGigs, notify, shortName } = require('../services/store');
const { sqlNow } = require('../domain/time');

const router = express.Router();
router.use(role('admin'));
const n = async (sql, params) => Number((await db.get(sql, params)).n);

router.get('/overview', async (req, res) => {
    const ws = req.user.workspace;
    const gigs = await loadGigs('g.workspace = ?', [ws]);
    const reports = await db.all('SELECT * FROM reports WHERE workspace = ? ORDER BY id DESC LIMIT 200', [ws]);
    const users = await db.all("SELECT u.id, u.full_name, u.username, u.account_type, u.suspended, e.org_name FROM users u LEFT JOIN employer_profiles e ON e.user_id = u.id WHERE u.workspace = ? AND u.account_type <> 'admin' ORDER BY u.id LIMIT 300", [ws]);
    const title = new Map(gigs.map((g) => [g.id, g.title]));
    const person = new Map(users.map((u) => [u.id, u.org_name || shortName(u.full_name || u.username)]));
    const appIds = new Map((await db.all('SELECT a.id, g.title FROM applications a JOIN gigs g ON g.id = a.gig_id WHERE g.workspace = ?', [ws])).map((a) => [a.id, a.title]));
    const names = { gig: title, user: person, application: appIds };
    const verifications = await db.all("SELECT r.*, e.org_name, e.website, e.about FROM verification_records r JOIN employer_profiles e ON e.user_id = r.employer_id JOIN users u ON u.id = r.employer_id WHERE u.workspace = ? AND r.status = 'requested' ORDER BY r.id", [ws]);
    res.json({
        stats: {
            students: users.filter((u) => u.account_type === 'student').length, employers: users.filter((u) => u.account_type === 'employer').length, openGigs: gigs.filter((g) => g.status === 'open').length,
            applications: appIds.size, openReports: reports.filter((r) => r.status === 'open').length,
            paid: await n("SELECT SUM(p.amount) AS n FROM simulated_payments p JOIN users u ON u.id = p.student_id WHERE u.workspace = ? AND p.status = 'received'", [ws]),
        },
        reports: reports.map((r) => ({ ...r, reporter: person.get(r.reporter_id) || 'User', target: names[r.target_type].get(r.target_id) || 'Removed item' })),
        flagged: gigs.filter((g) => g.risk.level === 'high' && g.status !== 'removed').map((g) => ({ id: g.id, title: g.title, status: g.status, employer: g.employer, risk: g.risk })),
        verifications, users: users.map((u) => ({ id: u.id, name: person.get(u.id), type: u.account_type, suspended: Boolean(u.suspended) })),
    });
});
router.post('/reports/:id', async (req, res) => {
    const r = await db.get('SELECT * FROM reports WHERE id = ? AND workspace = ?', [v.id(req.params.id), req.user.workspace]);
    if (!r) throw notFound('Report');
    if (r.status !== 'open') throw new ApiError(409, 'This report is already closed.');
    const status = v.oneOf(req.body.status, 'Decision', ['upheld', 'dismissed']);
    const resolution = v.text(req.body.resolution, 'Reason for the decision', { min: 5, max: 500 });
    await db.tx(async () => {
        await db.update('reports', { status, resolution }, 'id = ?', [r.id]);
        await notify(r.reporter_id, 'report', `Your report was ${status === 'upheld' ? 'upheld' : 'reviewed'}`, resolution.slice(0, 380), '/settings');
    });
    res.json({ ok: true });
});
router.post('/gigs/:id/remove', async (req, res) => {
    const gig = await db.get('SELECT * FROM gigs WHERE id = ? AND workspace = ?', [v.id(req.params.id), req.user.workspace]);
    if (!gig) throw notFound('Gig');
    if (gig.status === 'removed') throw new ApiError(409, 'This listing is already removed.');
    const reason = v.text(req.body.reason, 'Reason', { min: 5, max: 300 });
    await db.tx(async () => {
        await db.run("UPDATE gigs SET status = 'removed' WHERE id = ?", [gig.id]);
        await notify(gig.employer_id, 'moderation', `Listing removed: ${gig.title}`, reason, '/employer');
        for (const a of await db.all("SELECT student_id, id FROM applications WHERE gig_id = ? AND status NOT IN ('rejected', 'withdrawn')", [gig.id])) await notify(a.student_id, 'moderation', `A gig you applied to was removed: ${gig.title}`, 'An admin removed it after a review.', `/applications/${a.id}`);
    });
    res.json({ ok: true });
});
router.post('/verifications/:id', async (req, res) => {
    const r = await db.get("SELECT r.* FROM verification_records r JOIN users u ON u.id = r.employer_id WHERE r.id = ? AND u.workspace = ? AND r.status = 'requested'", [v.id(req.params.id), req.user.workspace]);
    if (!r) throw notFound('Verification request');
    const approve = req.body.approve === true;
    const note = v.text(req.body.note, 'Note', { max: 400 });
    await db.tx(async () => {
        await db.update('verification_records', { status: approve ? 'approved' : 'declined', decision_note: note, decided_at: sqlNow() }, 'id = ?', [r.id]);
        await db.update('employer_profiles', { verification: approve ? 'demo_verified' : 'unverified' }, 'user_id = ?', [r.employer_id]);
        await notify(r.employer_id, 'moderation', approve ? 'Your organisation is demo-verified' : 'Verification was not approved', note || (approve ? 'This is a simulated check.' : 'Add more detail and try again.'), '/employer/profile');
    });
    res.json({ ok: true });
});
router.post('/users/:id/suspend', async (req, res) => {
    const changes = await db.update('users', { suspended: v.flag(req.body.suspended) }, "id = ? AND workspace = ? AND account_type <> 'admin'", [v.id(req.params.id), req.user.workspace]);
    if (!changes) throw notFound('User');
    res.json({ ok: true });
});
module.exports = router;

const express = require('express');
const db = require('../db');
const { role } = require('../middleware/auth');
const { ApiError, notFound, v } = require('../services/http');
const { shortName, loadGigs, loadStudents, withMatch, notify, isBlocked } = require('../services/store');
const { recommendable, forEmployer } = require('../domain/matching');
const { STATUS } = require('../domain/workflow');
const { sqlNow } = require('../domain/time');

const router = express.Router();
router.use(role('employer'));

const profile = (id) => db.get('SELECT * FROM employer_profiles WHERE user_id = ?', [id]);

router.get('/dashboard', async (req, res) => {
    const gigs = await loadGigs("g.employer_id = ? AND g.status <> 'removed'", [req.user.id]);
    const apps = await db.all(`SELECT a.id, a.gig_id, a.status, a.updated_at, g.title, g.payment, u.full_name FROM applications a JOIN gigs g ON g.id = a.gig_id JOIN users u ON u.id = a.student_id WHERE g.employer_id = ? AND a.status <> 'withdrawn' ORDER BY a.updated_at DESC, a.id DESC`, [req.user.id]);
    const pay = await db.all('SELECT p.status, SUM(p.amount) AS total FROM simulated_payments p JOIN applications a ON a.id = p.application_id JOIN gigs g ON g.id = a.gig_id WHERE g.employer_id = ? GROUP BY p.status', [req.user.id]);
    const count = (...s) => apps.filter((a) => s.includes(a.status)).length;
    const total = (s) => Number(pay.find((p) => p.status === s)?.total || 0);
    const short = (name) => { const p = name.split(' '); return p.length > 1 ? `${p[0]} ${p.at(-1)[0]}.` : name; };
    res.json({
        profile: await profile(req.user.id), gigs: gigs.reverse(),
        stats: {
            active: gigs.filter((g) => g.status === 'open').length, applicants: apps.length, shortlisted: count('shortlisted'),
            selected: count('selected', 'in_progress', 'submitted', 'revision_requested'), reviews: count('submitted'),
            completed: gigs.filter((g) => g.status === 'completed').length, paid: total('received'), due: total('pending'),
        },
        attention: apps.filter((a) => ['applied', 'under_review', 'submitted', 'payment_pending'].includes(a.status))
            .sort((a, b) => ['submitted', 'payment_pending', 'applied', 'under_review'].indexOf(a.status) - ['submitted', 'payment_pending', 'applied', 'under_review'].indexOf(b.status))
            .slice(0, 6).map((a) => ({ ...a, full_name: undefined, student: short(a.full_name || 'Student'), statusLabel: STATUS[a.status].label })),
    });
});

router.get('/applications', async (req, res) => {
    const rows = await db.all(`SELECT a.id, a.gig_id, a.status, a.match_score, a.created_at, a.updated_at, g.title, g.payment, u.full_name FROM applications a JOIN gigs g ON g.id = a.gig_id JOIN users u ON u.id = a.student_id WHERE g.employer_id = ? AND a.status <> 'withdrawn' ORDER BY a.updated_at DESC, a.id DESC`, [req.user.id]);
    res.json(rows.map(({ full_name, ...a }) => ({ ...a, student: shortName(full_name), statusLabel: STATUS[a.status].label })));
});
router.get('/profile', async (req, res) => res.json(await profile(req.user.id)));
router.put('/profile', async (req, res) => {
    const b = req.body;
    await db.update('employer_profiles', {
        org_name: v.text(b.org_name, 'Organisation name', { min: 2, max: 120 }), org_type: v.text(b.org_type, 'Type', { max: 60 }),
        about: v.text(b.about, 'About', { max: 1000 }), website: v.url(b.website, 'Website'), city: v.text(b.city, 'City', { max: 80 }),
    }, 'user_id = ?', [req.user.id]);
    res.json(await profile(req.user.id));
});

router.post('/verification', async (req, res) => {
    const p = await profile(req.user.id);
    if (p.verification !== 'unverified') throw new ApiError(409, p.verification === 'requested' ? 'Your request is already waiting for review.' : 'This organisation is already demo-verified.');
    const note = v.text(req.body.note, 'Note', { min: 20, max: 600 });
    await db.tx(async () => {
        await db.insert('verification_records', { employer_id: req.user.id, note, status: 'requested', created_at: sqlNow() });
        await db.update('employer_profiles', { verification: 'requested' }, 'user_id = ?', [req.user.id]);
    });
    res.status(201).json(await profile(req.user.id));
});

/* Students who chose to be discoverable, ranked against this employer's open gigs. */
router.get('/talent', async (req, res) => {
    const gigs = await loadGigs("g.employer_id = ? AND g.status = 'open'", [req.user.id]);
    const ids = (await db.all('SELECT u.id FROM users u JOIN student_profiles p ON p.user_id = u.id WHERE u.workspace = ? AND u.suspended = 0 AND p.onboarded = 1 AND p.discoverable = 1 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = u.id AND b.blocked_id = ?) OR (b.blocker_id = ? AND b.blocked_id = u.id)) ORDER BY u.id LIMIT 100', [req.user.workspace, req.user.id, req.user.id])).map((r) => r.id);
    const applied = new Set((await db.all('SELECT a.gig_id, a.student_id FROM applications a JOIN gigs g ON g.id = a.gig_id WHERE g.employer_id = ?', [req.user.id])).map((a) => `${a.gig_id}:${a.student_id}`));
    const talent = (await loadStudents(ids)).map((s) => {
        const best = withMatch(s, gigs).filter((g) => recommendable(g) && !applied.has(`${g.id}:${s.id}`)).sort((a, b) => b.match.score - a.match.score)[0];
        return best && {
            id: s.id, name: s.shortName, headline: s.profile.headline, completedGigs: s.completedGigs, skills: s.skills.map((x) => x.name),
            evidence: s.evidence.filter((e) => e.visible).slice(0, 4), gig: { id: best.id, title: best.title }, score: best.match.score, reasons: forEmployer(best.match).filter((b) => ['skills', 'evidence', 'availability'].includes(b.key)).map((b) => b.reason),
        };
    }).filter(Boolean).sort((a, b) => b.score - a.score || a.id - b.id).slice(0, 12);
    res.json(talent);
});
router.post('/invite', async (req, res) => {
    const studentId = v.id(req.body.studentId, 'Student');
    const [gig] = await loadGigs("g.id = ? AND g.employer_id = ? AND g.status = 'open'", [v.id(req.body.gigId, 'Gig'), req.user.id]);
    const student = await db.get('SELECT u.id FROM users u JOIN student_profiles p ON p.user_id = u.id WHERE u.id = ? AND u.workspace = ? AND p.discoverable = 1 AND p.onboarded = 1', [studentId, req.user.workspace]);
    if (!gig || !student || await isBlocked(req.user.id, studentId)) throw notFound('Gig or student');
    const link = `/gigs/${gig.id}`;
    if (await db.get("SELECT id FROM notifications WHERE user_id = ? AND kind = 'invite' AND link = ?", [studentId, link])) throw new ApiError(409, 'You already invited this student.');
    await notify(studentId, 'invite', `${gig.employer.name} invited you to apply`, `${gig.title} pays ₹${gig.payment} (simulated).`, link);
    res.status(201).json({ ok: true });
});
module.exports = router;

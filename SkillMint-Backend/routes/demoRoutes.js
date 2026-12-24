/* Jury tools. Mounted only when demo mode is on, and limited to the demo workspace. */
const express = require('express');
const db = require('../db');
const { signToken, auth } = require('../middleware/auth');
const { notFound, forbidden, rateLimit, v } = require('../services/http');
const { ACCOUNTS, resetDemo, mail } = require('../db/seed');
const { describe } = require('./authRoutes');

const router = express.Router();

router.post('/login', async (req, res) => {
    const account = ACCOUNTS.find((a) => a.key === req.body.account);
    const user = account && await db.get("SELECT * FROM users WHERE email = ? AND workspace = 'demo'", [mail(account.key)]);
    if (!user) throw notFound('Demo account');
    res.json({ token: signToken(user), user: await describe(user) });
});

router.post('/reset', auth, rateLimit({ windowMs: 60000, max: 10 }), async (req, res) => {
    if (req.user.workspace !== 'demo') throw forbidden('Switch to a demo account to reset the demo.');
    await resetDemo();
    res.json({ ok: true });
});

/* The story, step by step. Every tick comes from stored state. */
router.get('/journey', auth, async (req, res) => {
    if (req.user.workspace !== 'demo') throw forbidden('The guided demo runs in the demo workspace.');
    const wanted = req.query.student ? v.id(req.query.student) : null;
    const student = (wanted && await db.get("SELECT id, full_name, email FROM users WHERE id = ? AND workspace = 'demo' AND account_type = 'student'", [wanted]))
        || await db.get('SELECT id, full_name, email FROM users WHERE email = ?', [mail('ananya')]);
    if (!student) throw notFound('Demo student');
    const id = student.id;
    const name = student.full_name.split(' ')[0];
    const one = (sql, ...p) => db.get(sql, [id, ...p]);
    const profile = await one('SELECT onboarded FROM student_profiles WHERE user_id = ?');
    const dna = await one("SELECT COUNT(*) AS n FROM student_skills WHERE user_id = ? AND source = 'dna'");
    const tries = await one('SELECT COUNT(*) AS n FROM challenge_submissions WHERE user_id = ?');
    const proof = await one('SELECT COUNT(*) AS n FROM skill_evidence WHERE user_id = ?');
    const views = await one('SELECT COUNT(*) AS n FROM gig_views WHERE user_id = ?');
    const paid = (await db.all("SELECT amount FROM simulated_payments WHERE student_id = ? AND status = 'received' ORDER BY id", [id])).map((p) => p.amount);
    const total = paid.reduce((a, b) => a + b, 0);
    const apps = await db.all('SELECT a.id, a.gig_id, a.status, g.payment, g.employer_id, e.org_name FROM applications a JOIN gigs g ON g.id = a.gig_id JOIN employer_profiles e ON e.user_id = g.employer_id WHERE a.student_id = ? ORDER BY a.id', [id]);
    const hist = new Set((await db.all('SELECT DISTINCT h.to_status FROM application_history h JOIN applications a ON a.id = h.application_id WHERE a.student_id = ?', [id])).map((h) => h.to_status));
    const reached = (...s) => s.some((x) => hist.has(x));
    const live = [...apps].reverse().find((a) => !['rejected', 'withdrawn', 'payment_received'].includes(a.status)) || apps.at(-1);
    const gigLink = live ? `/employer/gigs/${live.gig_id}?applicant=${live.id}` : '/employer';
    const appLink = live ? `/applications/${live.id}` : '/gigs';
    const S = 'student'; const E = 'employer';
    const steps = [
        [S, `${name} registers as a student`, true, '/'],
        [S, 'Completes Skill DNA', profile?.onboarded, '/onboarding'],
        [S, 'Skills are discovered from everyday activities', Number(dna.n) > 0, '/passport'],
        [S, 'Takes a short practice challenge', Number(tries.n) > 0, '/passport/challenge/slide'],
        [S, 'Skill Passport is updated', Number(proof.n) > 0, '/passport'],
        [S, 'Gets personalised gig matches', profile?.onboarded, '/gigs'],
        [S, 'Checks a gig on Trust Radar', Number(views.n) > 0, '/gigs'],
        [S, 'Applies for a beginner-friendly gig', apps.length > 0, '/gigs'],
        [E, 'Employer reviews the skill evidence', reached('under_review', 'shortlisted', 'selected'), gigLink],
        [E, `Employer selects ${name}`, reached('selected'), gigLink],
        [S, `${name} starts and submits the work`, reached('submitted'), appLink],
        live?.status === 'revision_requested' && !reached('approved') ? [S, `${name} sends the changes the employer asked for`, false, appLink] : [E, 'Employer approves the work', reached('approved'), gigLink],
        [E, 'Simulated payment is recorded', paid.length > 0, gigLink],
        [S, 'First ₹500 progress moves', total > 0, '/mission'],
        [S, 'Applies for the next recommended gig', paid.length > 0 && apps.length > 1, '/mission'],
        [live && paid.length === 1 && ['selected', 'in_progress', 'revision_requested'].includes(live.status) ? S : E, 'Second gig is completed and paid', paid.length > 1, live && ['selected', 'in_progress', 'revision_requested'].includes(live.status) ? appLink : gigLink],
        [S, 'First ₹500 milestone is reached', total >= 500, '/mission'],
    ].map(([who, label, done, link], i) => ({ n: i + 1, who, label, done: Boolean(done), link }));
    const employer = live && await db.get('SELECT email FROM users WHERE id = ?', [live.employer_id]);
    res.json({
        student: { id, name, key: ACCOUNTS.find((a) => mail(a.key) === student.email)?.key || null }, total, steps, next: steps.find((s) => !s.done) || null,
        employer: live ? { name: live.org_name, key: ACCOUNTS.find((a) => employer && mail(a.key) === employer.email)?.key || null } : { name: 'Campus Canvas Events', key: 'rhea' },
    });
});
module.exports = router;

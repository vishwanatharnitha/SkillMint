const express = require('express');
const db = require('../db');
const { auth, role } = require('../middleware/auth');
const { bad, notFound, forbidden, ApiError, v } = require('../services/http');
const { CATEGORIES, skillById, skillName } = require('../domain/catalog');
const { CHALLENGES } = require('../domain/challenges');
const { assessRisk } = require('../domain/risk');
const { matchGig, recommendable, byMatch } = require('../domain/matching');
const { duration } = require('../domain/schedule');
const { sqlNow, istDate } = require('../domain/time');
const { OPEN_GIGS, loadStudent, loadGig, loadGigs, withMatch } = require('../services/store');
const { applicantsFor } = require('../services/applications');

const router = express.Router();

/* --- Student marketplace --- */
const SORTS = {
    match: (a, b) => (b.match.eligible - a.match.eligible) || (a.risk.level === 'high') - (b.risk.level === 'high') || byMatch(a, b),
    pay_high: (a, b) => (b.payment || 0) - (a.payment || 0) || byMatch(a, b),
    pay_low: (a, b) => (a.payment || 0) - (b.payment || 0) || byMatch(a, b),
    shortest: (a, b) => (a.minutes || 1e9) - (b.minutes || 1e9) || byMatch(a, b),
    deadline: (a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999') || byMatch(a, b),
    newest: (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id,
};
/* A first-opportunity gig has to earn the label, not just claim it. */
const firstOpportunity = (g) => Boolean(g.first_timer) && g.experience_level === 'none' && g.payment > 0 && g.deliverables.length > 0 && g.minutes > 0 && g.minutes <= 360 && g.risk.level !== 'high' && g.gig_type === 'individual';

router.get('/', role('student'), async (req, res) => {
    const q = req.query;
    const str = (k) => (typeof q[k] === 'string' ? q[k].trim() : '');
    const on = (k) => str(k) === '1';
    const student = await loadStudent(req.user.id);
    const all = withMatch(student, await loadGigs(OPEN_GIGS, [req.user.workspace]));
    const applied = new Map((await db.all(`SELECT a.gig_id, a.id FROM applications a WHERE a.student_id = ? OR a.team_id IN (SELECT team_id FROM team_members WHERE user_id = ? AND status = 'accepted')`, [req.user.id, req.user.id])).map((a) => [a.gig_id, a.id]));
    const needle = str('q').toLowerCase();
    const tests = [
        needle && ((g) => [g.title, g.description, g.category, g.employer.name, ...g.requirements.map((r) => r.name)].join(' ').toLowerCase().includes(needle)),
        str('skill') && ((g) => g.requirements.some((r) => r.skill_id === str('skill'))),
        on('beginner') && ((g) => g.experience_level === 'none'),
        on('remote') && ((g) => g.work_mode === 'remote'),
        on('flexible') && ((g) => g.flexible),
        on('verified') && ((g) => g.employer.verification === 'demo_verified'),
        on('campus') && ((g) => g.match.campusFriendly),
        on('first') && firstOpportunity,
        on('eligible') && ((g) => g.match.eligible),
        str('risk') && ((g) => g.risk.level === str('risk')),
        str('type') && ((g) => g.gig_type === str('type')),
        Number(q.minPay) > 0 && ((g) => g.payment >= Number(q.minPay)),
        Number(q.maxPay) > 0 && ((g) => g.payment <= Number(q.maxPay)),
        Number(q.maxMinutes) > 0 && ((g) => g.minutes && g.minutes <= Number(q.maxMinutes)),
    ].filter(Boolean);
    const gigs = all.filter((g) => tests.every((t) => t(g))).sort(SORTS[str('sort')] || SORTS.match)
        .map((g) => ({ ...g, applicationId: applied.get(g.id) || null, firstOpportunity: firstOpportunity(g) }));
    res.json({ gigs, total: all.length });
});

/* Skill Bridge: turn a gap into a next step. */
function skillBridge(student, gig, others) {
    const gaps = gig.match.skills.filter((s) => s.state !== 'match' || s.proof === 0);
    const challenges = CHALLENGES.filter((c) => c.skills.some((s) => gaps.some((g) => g.id === s))).map((c) => ({ id: c.id, title: c.title, minutes: c.minutes, builds: c.skills.filter((s) => gaps.some((g) => g.id === s)).map(skillName) }));
    const covered = new Set(CHALLENGES.flatMap((c) => c.skills));
    const learning = gaps.map((s) => ({
        skill: s.name, state: s.state,
        tip: s.state === 'match' ? 'You have this skill. Add evidence so employers can see it.'
            : s.state === 'related' ? `You are close: you already use ${s.via}. ${covered.has(s.id) ? 'One challenge would bridge the gap.' : 'Make one small sample and add it to your passport.'}`
                : covered.has(s.id) ? 'Start with the practice challenge, then try a small project of your own.' : 'Make one small sample for a club or friend, then add it to your passport.',
    }));
    const alternatives = others.filter((g) => g.id !== gig.id && g.gig_type === 'individual' && recommendable(g) && g.experience_level === 'none').sort(byMatch).slice(0, 3);
    return { coverage: gig.match.coverage, have: gig.match.skills.filter((s) => s.state === 'match').map((s) => s.name), related: gig.match.skills.filter((s) => s.state === 'related'), missing: gig.match.skills.filter((s) => s.state === 'missing').map((s) => s.name), challenges, learning, alternatives };
}

router.get('/mine', role('employer'), async (req, res) => res.json(await loadGigs("g.employer_id = ? AND g.status <> 'removed'", [req.user.id])));

router.get('/:id', auth, async (req, res) => {
    const gig = await loadGig(v.id(req.params.id));
    if (!gig || gig.workspace !== req.user.workspace) throw notFound('Gig');
    const owner = gig.employer_id === req.user.id;
    if (req.user.account_type === 'employer' && !owner) throw notFound('Gig');
    if (req.user.account_type !== 'student') return res.json(gig);

    const mine = await db.get("SELECT id, status FROM applications WHERE gig_id = ? AND (student_id = ? OR team_id IN (SELECT team_id FROM team_members WHERE user_id = ? AND status = 'accepted'))", [gig.id, req.user.id, req.user.id]);
    if (gig.status === 'removed' && !mine) throw notFound('Gig');
    const student = await loadStudent(req.user.id);
    gig.match = matchGig(student, gig);
    gig.firstOpportunity = firstOpportunity(gig);
    gig.application = mine || null;
    gig.team = await db.get("SELECT t.id, t.name, t.lead_id, m.status FROM teams t JOIN team_members m ON m.team_id = t.id WHERE t.gig_id = ? AND m.user_id = ? AND m.status IN ('accepted', 'invited')", [gig.id, req.user.id]) || null;
    gig.bridge = skillBridge(student, gig, withMatch(student, await loadGigs(OPEN_GIGS, [req.user.workspace])));
    gig.evidence = student.evidence.filter((e) => gig.requirements.some((r) => r.skill_id === e.skill_id) || gig.match.skills.some((s) => s.state === 'related' && s.via === e.skill));
    gig.reported = Boolean(await db.get("SELECT id FROM reports WHERE reporter_id = ? AND target_type = 'gig' AND target_id = ?", [req.user.id, gig.id]));
    if (!await db.get('SELECT id FROM gig_views WHERE user_id = ? AND gig_id = ?', [req.user.id, gig.id])) {
        await db.insert('gig_views', { user_id: req.user.id, gig_id: gig.id, viewed_at: sqlNow() }).catch((e) => { if (!db.isDuplicate(e)) throw e; });
    }
    return res.json(gig);
});

/* --- Smart Gig Builder --- */
function readGig(b) {
    const gigType = v.oneOf(b.gig_type, 'Gig type', ['individual', 'team'], 'individual');
    const requirements = v.list(b.requirements, 'Required skills', { max: 6 }).map((r) => {
        if (!skillById[r?.skill_id]) throw bad('One of the required skills is not recognised.');
        return { skill_id: r.skill_id, level: v.int(r.level, 'Skill level', { min: 1, max: 3, fallback: 1 }), name: skillName(r.skill_id) };
    });
    if (new Set(requirements.map((r) => r.skill_id)).size !== requirements.length) throw bad('Each required skill can only be added once.');
    return {
        requirements,
        fields: {
            title: v.text(b.title, 'Title', { max: 160 }), category: v.oneOf(b.category, 'Category', CATEGORIES, 'Design'),
            description: v.text(b.description, 'Description', { max: 3000 }),
            deliverables: v.list(b.deliverables, 'Deliverables', { max: 8 }).map((d) => v.text(d, 'Deliverable', { max: 200 })).filter(Boolean),
            payment: v.int(b.payment, 'Payment', { min: 0, max: 100000, fallback: null }), payment_terms: v.text(b.payment_terms, 'Payment timing', { max: 300 }),
            minutes: v.int(b.minutes, 'Estimated time', { min: 15, max: 6000, fallback: null }), deadline: v.date(b.deadline, 'Deadline', { required: false }),
            work_mode: v.oneOf(b.work_mode, 'Work mode', ['remote', 'onsite'], 'remote'), city: v.text(b.city, 'City', { max: 80 }),
            flexible: v.flag(b.flexible), time_window: v.oneOf(b.time_window, 'Working time', ['any', 'evening', 'daytime', 'weekend'], 'any'),
            experience_level: v.oneOf(b.experience_level, 'Experience', ['none', 'some'], 'none'), adults_only: v.flag(b.adults_only), first_timer: v.flag(b.first_timer),
            revisions: v.int(b.revisions, 'Revisions', { min: 0, max: 5, fallback: null }), positions: v.int(b.positions, 'Places', { min: 1, max: 20, fallback: 1 }),
            gig_type: gigType, team_size: gigType === 'team' ? v.int(b.team_size, 'Team size', { min: 2, max: 6, fallback: 3 }) : 1,
        },
    };
}
function review({ fields: f, requirements }, employer) {
    const risk = assessRisk({ ...f, upfront_fee: 0 }, employer);
    const items = [];
    const need = (ok, text, required = true) => items.push({ ok: Boolean(ok), text, required });
    need(f.title?.length >= 8, 'A specific title, such as “Poster for a college music night”');
    need(f.description?.length >= 60, 'A description of at least 60 characters');
    need(f.deliverables.length, 'At least one exact deliverable');
    need(requirements.length, 'At least one required skill');
    need(f.payment > 0, 'A payment amount');
    need(f.payment_terms, 'When the student will be paid');
    need(f.minutes, 'An estimated time');
    need(f.deadline && f.deadline >= istDate(), 'A deadline that has not passed');
    need(f.revisions !== null, 'How many revisions you expect');
    need(f.work_mode !== 'onsite' || f.city, 'The city, because this is on-site');
    need(!f.first_timer || f.experience_level === 'none', 'First-timer gigs cannot ask for experience');
    need(!f.first_timer || (f.minutes && f.minutes <= 360), 'First-timer gigs should take six hours or less', false);
    need(!f.first_timer || f.gig_type === 'individual', 'First-timer gigs should be for one person', false);
    const warnings = risk.signals.filter((s) => s.level !== 'low' && !['verification', 'reports', 'deadline', 'deliverables'].includes(s.key) && !(s.key === 'payment' && (!f.payment || !f.payment_terms))).map((s) => ({ level: s.level, text: s.detail }));
    const missing = items.filter((i) => !i.ok);
    // The summary restates what was entered. Nothing is invented.
    const summary = [];
    if (f.deliverables.length) summary.push(`You will deliver: ${f.deliverables.join('; ')}.`);
    if (requirements.length) summary.push(`You need: ${requirements.map((r) => r.name).join(', ')}.`);
    if (f.minutes) summary.push(`It should take about ${duration(f.minutes)}${f.gig_type === 'team' ? ` shared by a team of ${f.team_size}` : ''}.`);
    if (f.payment) summary.push(`It pays ₹${f.payment}${f.payment_terms ? `. ${f.payment_terms}` : ''}${/[.!?]$/.test(f.payment_terms || '') ? '' : '.'}`);
    if (f.deadline) summary.push(`It is due by ${new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(f.deadline))}.`);
    if (f.revisions !== null) summary.push(f.revisions ? `Up to ${f.revisions} round${f.revisions > 1 ? 's' : ''} of changes.` : 'No revisions expected.');
    return { items, warnings, summary, hourly: risk.hourly, completeness: Math.round(((items.length - missing.length) / items.length) * 100), canPublish: !missing.some((i) => i.required) && !warnings.some((w) => w.level === 'high') };
}
const employerOf = async (id) => (await db.get('SELECT org_name AS name, about, website, verification FROM employer_profiles WHERE user_id = ?', [id])) || {};

router.post('/review', role('employer'), async (req, res) => res.json(review(readGig(req.body), await employerOf(req.user.id))));

async function checkedGig(req) {
    const gig = readGig(req.body);
    const result = review(gig, await employerOf(req.user.id));
    if (!result.canPublish) {
        const first = result.items.find((i) => !i.ok && i.required)?.text || result.warnings.find((w) => w.level === 'high').text;
        throw new ApiError(422, `Not ready to publish yet. Needed: ${first}`, { review: result });
    }
    return gig;
}
const saveRequirements = async (gigId, requirements) => { for (const r of requirements) await db.insert('gig_requirements', { gig_id: gigId, skill_id: r.skill_id, level: r.level }); };

router.post('/', role('employer'), async (req, res) => {
    const { fields, requirements } = await checkedGig(req);
    const id = await db.tx(async () => {
        const gigId = await db.insert('gigs', { ...fields, deliverables: JSON.stringify(fields.deliverables), employer_id: req.user.id, workspace: req.user.workspace, status: 'open', created_at: sqlNow() });
        await saveRequirements(gigId, requirements);
        return gigId;
    });
    res.status(201).json(await loadGig(id));
});
async function ownGig(req) {
    const gig = await loadGig(v.id(req.params.id));
    if (!gig || gig.employer_id !== req.user.id || gig.status === 'removed') throw notFound('Gig');
    return gig;
}
router.put('/:id', role('employer'), async (req, res) => {
    const gig = await ownGig(req);
    if (gig.status !== 'open') throw forbidden('Only open gigs can be edited.');
    // Students applied to specific terms, so those terms cannot change under them.
    if (gig.applicantCount) throw new ApiError(409, 'Students have already applied, so the terms are locked. Close this gig and post a new one instead.');
    const { fields, requirements } = await checkedGig(req);
    await db.tx(async () => {
        await db.update('gigs', { ...fields, deliverables: JSON.stringify(fields.deliverables) }, 'id = ?', [gig.id]);
        await db.run('DELETE FROM gig_requirements WHERE gig_id = ?', [gig.id]);
        await saveRequirements(gig.id, requirements);
    });
    res.json(await loadGig(gig.id));
});
router.post('/:id/status', role('employer'), async (req, res) => {
    const gig = await ownGig(req);
    const to = v.oneOf(req.body.status, 'Status', ['open', 'closed']);
    if (gig.status !== (to === 'open' ? 'closed' : 'open')) throw new ApiError(409, `This gig is ${gig.status}, so it cannot be ${to === 'open' ? 'reopened' : 'closed'}.`);
    await db.run('UPDATE gigs SET status = ? WHERE id = ?', [to, gig.id]);
    res.json(await loadGig(gig.id));
});
/* Takes a listing down. The row stays, so reports and history keep their meaning. */
router.delete('/:id', role('employer'), async (req, res) => {
    const gig = await ownGig(req);
    if (await db.get("SELECT id FROM applications WHERE gig_id = ? AND status NOT IN ('rejected', 'withdrawn')", [gig.id])) throw new ApiError(409, 'Students have applied for this gig. Close it, or finish those applications first.');
    await db.run("UPDATE gigs SET status = 'removed' WHERE id = ?", [gig.id]);
    res.json({ ok: true });
});
router.get('/:id/applicants', role('employer'), async (req, res) => {
    const gig = await ownGig(req);
    res.json({ gig, applicants: await applicantsFor(gig) });
});

module.exports = router;

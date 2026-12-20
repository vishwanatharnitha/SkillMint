const express = require('express');
const db = require('../db');
const { role } = require('../middleware/auth');
const { ApiError, bad, notFound, v } = require('../services/http');
const { SKILLS, CATEGORIES, ACTIVITIES, skillById, analyseDna } = require('../domain/catalog');
const { CHALLENGES, gradeChallenge, publicChallenge, byId } = require('../domain/challenges');
const { recommendable, byMatch } = require('../domain/matching');
const { sqlNow, istDate, toMin } = require('../domain/time');
const { loadStudent, recordEvidence, parse } = require('../services/store');
const { reach, openGigsFor, missionFor, nextAction } = require('../services/mission');
const { myApplications } = require('../services/applications');

const router = express.Router();
router.use(role('student'));

const ownFile = async (req, id) => {
    if (!id) return null;
    const f = await db.get('SELECT id FROM files WHERE id = ? AND owner_id = ?', [v.id(id, 'File'), req.user.id]);
    if (!f) throw notFound('File');
    return f.id;
};

router.get('/profile', async (req, res) => res.json(await loadStudent(req.user.id)));

function profileFields(b) {
    const out = {};
    const set = (key, fn) => { if (b[key] !== undefined) out[key] = fn(b[key]); };
    set('college', (x) => v.text(x, 'College', { max: 160 }));
    set('course', (x) => v.text(x, 'Course', { max: 120 }));
    set('year_of_study', (x) => v.int(x, 'Year of study', { min: 1, max: 6, fallback: null }));
    set('age_band', (x) => v.oneOf(x, 'Age group', ['under18', '18plus']));
    set('city', (x) => v.text(x, 'City', { max: 80 }));
    set('headline', (x) => v.text(x, 'Headline', { max: 160 }));
    set('bio', (x) => v.text(x, 'About you', { max: 1000 }));
    set('portfolio_url', (x) => v.url(x, 'Portfolio link'));
    set('interests', (x) => JSON.stringify(v.list(x, 'Interests').filter((i) => CATEGORIES.includes(i))));
    set('work_mode', (x) => v.oneOf(x, 'Work preference', ['remote', 'onsite', 'any']));
    set('min_pay', (x) => v.int(x, 'Minimum pay', { min: 0, max: 100000 }));
    set('experience_level', (x) => v.oneOf(x, 'Experience', ['none', 'some']));
    set('discoverable', v.flag);
    set('open_to_team', v.flag);
    return out;
}
router.put('/profile', async (req, res) => {
    const name = req.body.name === undefined ? null : v.text(req.body.name, 'Name', { min: 2, max: 80 });
    const fields = profileFields(req.body);
    await db.tx(async () => {
        if (name) await db.update('users', { full_name: name }, 'id = ?', [req.user.id]);
        if (!await db.get('SELECT user_id FROM student_profiles WHERE user_id = ?', [req.user.id])) await db.insert('student_profiles', { user_id: req.user.id, interests: '[]' });
        if (Object.keys(fields).length) await db.update('student_profiles', fields, 'user_id = ?', [req.user.id]);
    });
    res.json(await loadStudent(req.user.id));
});

function availabilityFields(b) {
    const a = {
        college_start: v.time(b.college_start, 'College start'), college_end: v.time(b.college_end, 'College end'),
        free_start: v.time(b.free_start, 'Free from'), free_end: v.time(b.free_end, 'Free until'),
        days: JSON.stringify([...new Set(v.list(b.days, 'Weekdays', { max: 5 }))].filter((d) => Number.isInteger(d) && d >= 1 && d <= 5).sort()),
        weekend: v.flag(b.weekend), weekend_start: v.time(b.weekend_start, 'Weekend start'), weekend_end: v.time(b.weekend_end, 'Weekend end'),
        max_hours_week: v.int(b.max_hours_week, 'Weekly limit', { min: 1, max: 20 }),
    };
    for (const [s, e, label] of [['college_start', 'college_end', 'College hours'], ['free_start', 'free_end', 'Weekday free time'], ['weekend_start', 'weekend_end', 'Weekend free time']]) {
        if (toMin(a[s]) >= toMin(a[e])) throw bad(`${label}: the end time must be later than the start time.`);
    }
    return a;
}
async function saveAvailability(userId, a) {
    if (await db.get('SELECT user_id FROM availability WHERE user_id = ?', [userId])) await db.update('availability', a, 'user_id = ?', [userId]);
    else await db.insert('availability', { user_id: userId, ...a });
}
router.put('/availability', async (req, res) => {
    await saveAvailability(req.user.id, availabilityFields(req.body));
    res.json(await loadStudent(req.user.id));
});
router.post('/exams', async (req, res) => {
    const row = { user_id: req.user.id, label: v.text(req.body.label, 'Exam name', { min: 2, max: 80 }), start_date: v.date(req.body.start_date, 'Start date'), end_date: v.date(req.body.end_date, 'End date') };
    if (row.end_date < row.start_date) throw bad('The end date must be on or after the start date.');
    if (row.end_date < istDate()) throw bad('These dates are already over.');
    await db.insert('exam_periods', row);
    res.status(201).json(await loadStudent(req.user.id));
});
router.delete('/exams/:id', async (req, res) => {
    const { changes } = await db.run('DELETE FROM exam_periods WHERE id = ? AND user_id = ?', [v.id(req.params.id), req.user.id]);
    if (!changes) throw notFound('Exam period');
    res.json(await loadStudent(req.user.id));
});

/* Replace the skill list the student has confirmed. */
async function saveSkills(userId, list) {
    const clean = new Map();
    for (const s of v.list(list, 'Skills', { max: SKILLS.length })) {
        if (!skillById[s?.skillId]) throw bad('One of the skills is not recognised.');
        clean.set(s.skillId, { proficiency: v.int(s.proficiency, 'Skill level', { min: 1, max: 3 }), source: s.source === 'dna' ? 'dna' : 'manual', reason: v.text(s.reason, 'Reason', { max: 250 }) });
    }
    const old = new Map((await db.all('SELECT * FROM student_skills WHERE user_id = ?', [userId])).map((s) => [s.skill_id, s]));
    for (const id of old.keys()) if (!clean.has(id)) await db.run('DELETE FROM student_skills WHERE user_id = ? AND skill_id = ?', [userId, id]);
    for (const [id, s] of clean) {
        if (old.has(id)) await db.run('UPDATE student_skills SET proficiency = ? WHERE user_id = ? AND skill_id = ?', [s.proficiency, userId, id]);
        else await db.insert('student_skills', { user_id: userId, skill_id: id, ...s });
    }
}
router.get('/skills', async (req, res) => res.json((await loadStudent(req.user.id)).skills));
router.post('/skills', async (req, res) => {
    if (!skillById[req.body.skillId]) throw bad('Choose a skill from the list.');
    const row = { proficiency: v.int(req.body.proficiency, 'Skill level', { min: 1, max: 3, fallback: 1 }) };
    if (await db.get('SELECT id FROM student_skills WHERE user_id = ? AND skill_id = ?', [req.user.id, req.body.skillId])) throw new ApiError(409, 'This skill is already on your profile.');
    await db.insert('student_skills', { user_id: req.user.id, skill_id: req.body.skillId, ...row, source: 'manual', reason: null }).catch((e) => { if (!db.isDuplicate(e)) throw e; });
    res.status(201).json((await loadStudent(req.user.id)).skills);
});
router.put('/skills', async (req, res) => {
    await db.tx(() => saveSkills(req.user.id, req.body.skills));
    res.json(await loadStudent(req.user.id));
});

/* --- Skill DNA --- */
const cleanAnswers = (a) => Object.fromEntries(ACTIVITIES.map((x) => [x.id, [1, 2].includes(Number(a?.[x.id])) ? Number(a[x.id]) : 0]));
router.post('/dna', (req, res) => res.json(analyseDna(cleanAnswers(req.body.answers))));

router.post('/onboarding', async (req, res) => {
    const b = req.body;
    const answers = cleanAnswers(b.answers);
    if (!v.list(b.skills, 'Skills').length) throw bad('Keep at least one skill so we can match you with gigs.');
    const fields = { ...profileFields(b.profile || {}), dna: JSON.stringify(answers), onboarded: 1 };
    const availability = availabilityFields(b.availability || {});
    // Reasons are generated on the server so they always reflect the real answers.
    const reasons = Object.fromEntries(analyseDna(answers).suggestions.map((s) => [s.skillId, s.reason]));
    const skills = b.skills.map((s) => ({ ...s, source: reasons[s?.skillId] ? 'dna' : 'manual', reason: reasons[s?.skillId] || null }));
    await db.tx(async () => {
        if (!await db.get('SELECT user_id FROM student_profiles WHERE user_id = ?', [req.user.id])) await db.insert('student_profiles', { user_id: req.user.id, interests: '[]' });
        await db.update('student_profiles', fields, 'user_id = ?', [req.user.id]);
        await saveAvailability(req.user.id, availability);
        await saveSkills(req.user.id, skills);
    });
    res.json(await loadStudent(req.user.id));
});

/* --- Dashboard --- */
router.get('/home', async (req, res) => {
    const student = await loadStudent(req.user.id);
    const [gigs, apps, notifications] = await Promise.all([
        openGigsFor(student), myApplications(req.user.id),
        db.all('SELECT * FROM notifications WHERE user_id = ? AND is_read = 0 ORDER BY id DESC LIMIT 4', [req.user.id]),
    ]);
    const mission = await missionFor(student, gigs);
    const top = gigs.filter(recommendable).sort(byMatch);
    const proven = new Set(student.evidence.filter((e) => e.kind !== 'sample').map((e) => e.skill_id));
    res.json({
        student, mission, next: nextAction(student, apps, mission), top: top.slice(0, 4),
        campus: top.filter((g) => g.match.campusFriendly).sort((a, b) => a.minutes - b.minutes).slice(0, 3),
        firstTimers: gigs.filter((g) => g.first_timer && recommendable(g)).length,
        applications: apps.slice(0, 5), notifications,
        passport: { skills: student.skills.length, proven: student.skills.filter((s) => proven.has(s.skill_id)).length },
    });
});
router.get('/mission', async (req, res) => {
    const student = await loadStudent(req.user.id);
    const gigs = await openGigsFor(student);
    res.json({ ...await missionFor(student, gigs), options: gigs.filter((g) => recommendable(g) && g.gig_type === 'individual').sort(byMatch).slice(0, 4) });
});
router.post('/mission/seen', async (req, res) => {
    await db.run("UPDATE earning_milestones SET seen = 1 WHERE user_id = ? AND code = 'earned_500'", [req.user.id]);
    res.json({ ok: true });
});
router.get('/earnings', async (req, res) => {
    const payments = await db.all(`SELECT p.*, g.title, g.payment AS gig_payment, a.team_id, e.org_name,
            (SELECT MAX(created_at) FROM work_submissions w WHERE w.application_id = a.id) AS submitted_at
        FROM simulated_payments p JOIN applications a ON a.id = p.application_id JOIN gigs g ON g.id = a.gig_id JOIN employer_profiles e ON e.user_id = g.employer_id
        WHERE p.student_id = ? ORDER BY p.id DESC`, [req.user.id]);
    const sum = (s) => payments.filter((p) => p.status === s).reduce((n, p) => n + p.amount, 0);
    res.json({ received: sum('received'), pending: sum('pending'), payments });
});

/* --- Passport and practice challenges --- */
router.get('/passport', async (req, res) => {
    const student = await loadStudent(req.user.id);
    const attempts = await db.all('SELECT challenge_id, MAX(score) AS best, MAX(passed) AS passed, COUNT(*) AS n FROM challenge_submissions WHERE user_id = ? GROUP BY challenge_id', [req.user.id]);
    const feedback = await db.all('SELECT a.rating, a.feedback, g.title, e.org_name FROM applications a JOIN gigs g ON g.id = a.gig_id JOIN employer_profiles e ON e.user_id = g.employer_id WHERE a.student_id = ? AND a.rating IS NOT NULL ORDER BY a.updated_at DESC', [req.user.id]);
    const own = new Set(student.skills.map((s) => s.skill_id));
    const challenges = CHALLENGES.map((c) => {
        const a = attempts.find((x) => x.challenge_id === c.id);
        return { ...publicChallenge(c), best: a?.best ?? null, passed: Boolean(a?.passed), attempts: Number(a?.n || 0), relevant: c.skills.some((s) => own.has(s)) };
    });
    res.json({ student, challenges, feedback });
});
router.get('/challenges', async (req, res) => {
    const rows = await db.all(`SELECT c.id, c.title, c.minutes, c.method, c.skills, MAX(s.score) AS best, MAX(s.passed) AS passed, COUNT(s.id) AS attempts
        FROM practice_challenges c LEFT JOIN challenge_submissions s ON s.challenge_id = c.id AND s.user_id = ? GROUP BY c.id, c.title, c.minutes, c.method, c.skills ORDER BY c.minutes, c.id`, [req.user.id]);
    res.json(rows.map((c) => ({ ...c, skills: parse(c.skills, []), passed: Boolean(c.passed), attempts: Number(c.attempts) })));
});
router.get('/challenges/:id', async (req, res) => {
    const c = byId[req.params.id];
    if (!c) throw notFound('Challenge');
    const last = await db.get('SELECT result, created_at FROM challenge_submissions WHERE user_id = ? AND challenge_id = ? ORDER BY id DESC LIMIT 1', [req.user.id, c.id]);
    res.json({ ...publicChallenge(c), last: last ? { ...parse(last.result, {}), createdAt: last.created_at } : null });
});
router.post('/challenges/:id/submit', async (req, res) => {
    const c = byId[req.params.id];
    if (!c) throw notFound('Challenge');
    const answer = req.body.answer;
    if (!answer || typeof answer !== 'object' || JSON.stringify(answer).length > 8000) throw bad('This answer could not be read. Please try again.');
    const link = v.url(answer.link, 'Link');
    const fileId = await ownFile(req, answer.fileId);
    if (c.method === 'self_review' && !link && !fileId) throw bad('Upload your work or paste a link to it.');
    if (c.rubric && v.list(answer.self, 'Self-review').filter((n) => n > 0).length < c.rubric.length) throw bad('Rate your work on every point of the self-review.');
    const result = gradeChallenge(c, answer);
    await db.tx(async () => {
        await db.insert('challenge_submissions', { user_id: req.user.id, challenge_id: c.id, answer: JSON.stringify(answer), result: JSON.stringify(result), score: result.score, passed: result.passed, created_at: sqlNow() });
        if (!result.passed) return;
        for (const skill of c.skills) {
            await recordEvidence({ user_id: req.user.id, skill_id: skill, kind: 'challenge', title: c.title, detail: c.summary(answer).slice(0, 2000), url: link, file_id: fileId, method: c.method, score: result.score, strength: result.strength, source_id: c.id, created_at: sqlNow() });
        }
        await reach(req.user.id, 'first_proof');
    });
    res.json({ ...result, skills: c.skills });
});
router.post('/evidence', async (req, res) => {
    const b = req.body;
    if (!skillById[b.skillId]) throw bad('Choose the skill this work shows.');
    const url = v.url(b.url, 'Link');
    const fileId = await ownFile(req, b.fileId);
    if (!url && !fileId) throw bad('Add a link or upload a file.');
    await recordEvidence({ user_id: req.user.id, skill_id: b.skillId, kind: 'sample', title: v.text(b.title, 'Title', { min: 3, max: 160 }), detail: v.text(b.detail, 'Description', { max: 1000 }), url, file_id: fileId, method: 'self_added', score: null, strength: 30, source_id: null, created_at: sqlNow() });
    res.status(201).json(await loadStudent(req.user.id));
});
router.patch('/evidence/:id', async (req, res) => {
    const changes = await db.update('skill_evidence', { visible: v.flag(req.body.visible) }, 'id = ? AND user_id = ?', [v.id(req.params.id), req.user.id]);
    if (!changes) throw notFound('Evidence');
    res.json({ ok: true });
});
router.delete('/evidence/:id', async (req, res) => {
    const { changes } = await db.run("DELETE FROM skill_evidence WHERE id = ? AND user_id = ? AND kind = 'sample'", [v.id(req.params.id), req.user.id]);
    if (!changes) throw notFound('Work sample');
    res.json({ ok: true });
});

module.exports = router;

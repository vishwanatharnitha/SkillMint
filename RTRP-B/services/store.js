/* Shared reads and writes used by several routes. */
const db = require('../db');
const { skillName } = require('../domain/catalog');
const { METHODS } = require('../domain/challenges');
const { assessRisk } = require('../domain/risk');
const { matchGig } = require('../domain/matching');
const { WORKING } = require('../domain/workflow');
const { sqlNow } = require('../domain/time');

const parse = (s, fallback) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };
const marks = (list) => list.map(() => '?').join(', ');
const groupBy = (rows, key) => rows.reduce((m, r) => ((m[r[key]] ||= []).push(r), m), {});
const firstName = (name) => String(name || 'Student').trim().split(/\s+/)[0];
// Public student name: first name plus last initial, never contact details.
const shortName = (name) => { const p = String(name || 'Student').trim().split(/\s+/); return p.length > 1 ? `${p[0]} ${p.at(-1)[0]}.` : p[0]; };

const DEFAULT_AVAILABILITY = { college_start: '09:00', college_end: '16:00', free_start: '17:00', free_end: '21:00', days: [1, 2, 3, 4, 5], weekend: 1, weekend_start: '10:00', weekend_end: '18:00', max_hours_week: 8 };

function shapeEvidence(e) {
    return {
        id: e.id, userId: e.user_id, skill_id: e.skill_id, skill: skillName(e.skill_id), kind: e.kind, title: e.title, detail: e.detail,
        url: e.url, fileId: e.file_id, method: e.method, methodLabel: METHODS[e.method]?.label || e.method, methodNote: METHODS[e.method]?.note,
        score: e.score, strength: e.strength, visible: Boolean(e.visible), createdAt: e.created_at,
    };
}

async function loadStudents(ids) {
    if (!ids.length) return [];
    const inList = `(${marks(ids)})`;
    const [users, profiles, skills, evidence, availability, exams, active, done] = await Promise.all([
        db.all(`SELECT id, full_name, username, workspace, suspended FROM users WHERE id IN ${inList}`, ids),
        db.all(`SELECT * FROM student_profiles WHERE user_id IN ${inList}`, ids),
        db.all(`SELECT * FROM student_skills WHERE user_id IN ${inList} ORDER BY id`, ids),
        db.all(`SELECT * FROM skill_evidence WHERE user_id IN ${inList} ORDER BY strength DESC, id DESC`, ids),
        db.all(`SELECT * FROM availability WHERE user_id IN ${inList}`, ids),
        db.all(`SELECT * FROM exam_periods WHERE user_id IN ${inList} ORDER BY start_date`, ids),
        db.all(`SELECT a.student_id, SUM(g.minutes / g.team_size) AS minutes FROM applications a JOIN gigs g ON g.id = a.gig_id WHERE a.student_id IN ${inList} AND a.status IN (${marks(WORKING)}) GROUP BY a.student_id`, [...ids, ...WORKING]),
        db.all(`SELECT student_id, COUNT(*) AS n, SUM(amount) AS total FROM simulated_payments WHERE status = 'received' AND student_id IN ${inList} GROUP BY student_id`, ids),
    ]);
    const by = (rows, id, key = 'user_id') => rows.find((r) => r[key] === id);
    const skillsBy = groupBy(skills, 'user_id');
    const evidenceBy = groupBy(evidence, 'user_id');
    const examsBy = groupBy(exams, 'user_id');
    return ids.map((id) => users.find((u) => u.id === id)).filter(Boolean).map((u) => {
        const p = by(profiles, u.id) || { user_id: u.id, work_mode: 'any', min_pay: 0, experience_level: 'none', age_band: '18plus', onboarded: 0, discoverable: 1, open_to_team: 0 };
        const av = by(availability, u.id);
        return {
            id: u.id, name: u.full_name || u.username, shortName: shortName(u.full_name || u.username), firstName: firstName(u.full_name || u.username),
            workspace: u.workspace, suspended: Boolean(u.suspended),
            profile: { ...p, interests: parse(p.interests, []), dna: parse(p.dna, {}) },
            skills: (skillsBy[u.id] || []).map((s) => ({ ...s, name: skillName(s.skill_id) })),
            evidence: (evidenceBy[u.id] || []).map(shapeEvidence),
            availability: av ? { ...av, days: parse(av.days, []) } : { ...DEFAULT_AVAILABILITY },
            exams: examsBy[u.id] || [],
            committedMinutes: Math.round(Number(by(active, u.id, 'student_id')?.minutes || 0)),
            completedGigs: Number(by(done, u.id, 'student_id')?.n || 0),
            earned: Number(by(done, u.id, 'student_id')?.total || 0),
        };
    });
}
const loadStudent = async (id) => (await loadStudents([id]))[0];

/* A team applies as one candidate with the members' combined skills. */
function combineTeam(members) {
    const [lead] = members;
    const skills = new Map();
    for (const m of members) for (const s of m.skills) if (!skills.has(s.skill_id) || skills.get(s.skill_id).proficiency < s.proficiency) skills.set(s.skill_id, s);
    return { ...lead, skills: [...skills.values()], evidence: members.flatMap((m) => m.evidence), completedGigs: Math.max(...members.map((m) => m.completedGigs)) };
}

// Open listings in one workspace, leaving out suspended employers.
const OPEN_GIGS = "g.workspace = ? AND g.status = 'open' AND g.employer_id NOT IN (SELECT id FROM users WHERE suspended = 1)";
async function loadGigs(where, params = []) {
    const rows = await db.all(
        `SELECT g.*, e.org_name, e.org_type, e.about AS org_about, e.website AS org_website, e.city AS org_city, e.verification,
            (SELECT COUNT(*) FROM reports r WHERE r.target_type = 'gig' AND r.target_id = g.id AND r.status <> 'dismissed') AS report_count,
            (SELECT COUNT(*) FROM applications a WHERE a.gig_id = g.id AND a.status <> 'withdrawn') AS applicant_count
         FROM gigs g JOIN employer_profiles e ON e.user_id = g.employer_id WHERE ${where} ORDER BY g.id LIMIT 500`, params);
    if (!rows.length) return [];
    const ids = rows.map((r) => r.id);
    const reqs = groupBy(await db.all(`SELECT * FROM gig_requirements WHERE gig_id IN (${marks(ids)}) ORDER BY id`, ids), 'gig_id');
    return rows.map((r) => {
        const { org_name, org_type, org_about, org_website, org_city, verification, report_count, applicant_count, ...g } = r;
        const gig = {
            ...g, deliverables: parse(g.deliverables, []), applicantCount: Number(applicant_count),
            requirements: (reqs[g.id] || []).map((q) => ({ skill_id: q.skill_id, name: skillName(q.skill_id), level: q.level })),
            employer: { id: g.employer_id, name: org_name, type: org_type, about: org_about, website: org_website, city: org_city, verification },
        };
        gig.risk = assessRisk(gig, gig.employer, Number(report_count));
        return gig;
    });
}
const loadGig = async (id) => (await loadGigs('g.id = ?', [id]))[0];
const withMatch = (student, gigs, now) => gigs.map((g) => ({ ...g, match: matchGig(student, g, now) }));

const notify = (userId, kind, title, body, link) => db.insert('notifications', { user_id: userId, kind, title, body: body || null, link: link || null, created_at: sqlNow() });

/* Keep only the best attempt per skill and source. */
async function recordEvidence(e) {
    const old = e.source_id && await db.get('SELECT id, strength FROM skill_evidence WHERE user_id = ? AND skill_id = ? AND kind = ? AND source_id = ?', [e.user_id, e.skill_id, e.kind, e.source_id]);
    if (old) {
        if (e.strength >= old.strength) await db.update('skill_evidence', e, 'id = ?', [old.id]);
        return old.id;
    }
    const id = await db.insert('skill_evidence', e);
    if (!await db.get('SELECT id FROM student_skills WHERE user_id = ? AND skill_id = ?', [e.user_id, e.skill_id])) {
        await db.insert('student_skills', { user_id: e.user_id, skill_id: e.skill_id, proficiency: 1, source: 'proof', reason: `Shown by: ${e.title}`.slice(0, 250) });
    }
    return id;
}

const isBlocked = async (a, b) => Boolean(await db.get('SELECT id FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)', [a, b, b, a]));

module.exports = { parse, marks, groupBy, firstName, shortName, shapeEvidence, loadStudents, loadStudent, combineTeam, OPEN_GIGS, loadGigs, loadGig, withMatch, notify, recordEvidence, isBlocked, DEFAULT_AVAILABILITY };

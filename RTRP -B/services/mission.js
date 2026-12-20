/* First ₹500 Mission: progress counts only payments recorded as received. */
const db = require('../db');
const { OPEN_GIGS, loadGigs, withMatch, notify } = require('./store');
const { recommendable, byMatch } = require('../domain/matching');
const { CHALLENGES } = require('../domain/challenges');
const { CLOSED } = require('../domain/workflow');
const { sqlNow } = require('../domain/time');

const GOAL = 500;
const MILESTONES = [
    { code: 'first_proof', label: 'First skill proven', detail: 'Complete one practice challenge' },
    { code: 'first_application', label: 'First application sent', detail: 'Apply for one gig' },
    { code: 'first_selection', label: 'First time selected', detail: 'Get chosen by an employer' },
    { code: 'first_earning', label: 'First earning', detail: 'Receive one simulated payment' },
    { code: 'earned_500', label: 'First ₹500', detail: 'Reach ₹500 in received simulated payments' },
];
async function reach(userId, code) {
    if (await db.get('SELECT id FROM earning_milestones WHERE user_id = ? AND code = ?', [userId, code])) return false;
    await db.insert('earning_milestones', { user_id: userId, code, reached_at: sqlNow() });
    return true;
}

async function afterPayment(userId) {
    const row = await db.get("SELECT SUM(amount) AS total FROM simulated_payments WHERE student_id = ? AND status = 'received'", [userId]);
    await reach(userId, 'first_earning');
    if (Number(row.total) >= GOAL && await reach(userId, 'earned_500')) {
        await notify(userId, 'milestone', 'You reached your First ₹500', 'All payments here are simulated. The skills are yours.', '/mission');
    }
}

/* Open gigs this student has not already applied to, alone or in a team. */
async function openGigsFor(student, now) {
    const gigs = await loadGigs(
        `${OPEN_GIGS}
         AND NOT EXISTS (SELECT 1 FROM applications a WHERE a.gig_id = g.id AND a.student_id = ?)
         AND NOT EXISTS (SELECT 1 FROM applications a JOIN team_members m ON m.team_id = a.team_id WHERE a.gig_id = g.id AND m.user_id = ? AND m.status = 'accepted')`,
        [student.workspace, student.id, student.id]);
    return withMatch(student, gigs, now);
}

function pickNextGig(gigs, remaining) {
    const good = gigs.filter((g) => recommendable(g) && g.gig_type === 'individual' && g.match.score >= 60).sort(byMatch);
    if (!good.length) return null;
    if (remaining <= 0 || remaining === GOAL) return { gig: good[0], why: remaining === GOAL ? 'Your strongest match for a first gig.' : 'Your strongest match right now.' };
    const finishing = good.filter((g) => g.payment >= remaining).sort((a, b) => a.payment - b.payment || byMatch(a, b))[0];
    if (finishing) return { gig: finishing, why: finishing.payment === remaining ? `Pays ₹${finishing.payment}, exactly what is left to reach ₹${GOAL}.` : `Pays ₹${finishing.payment}, enough to pass ₹${GOAL}.` };
    return { gig: good[0], why: `Moves you ₹${good[0].payment} closer to ₹${GOAL}.` };
}

/* Read from the payment rows every time, so it can never drift or count twice. */
async function earningsSummary(userId) {
    const payments = await db.all('SELECT amount, status FROM simulated_payments WHERE student_id = ?', [userId]);
    const sum = (s) => payments.filter((p) => p.status === s).reduce((n, p) => n + p.amount, 0);
    const received = sum('received');
    return { goal: GOAL, received, pending: sum('pending'), remaining: Math.max(0, GOAL - received), percent: Math.min(100, Math.round((received / GOAL) * 100)), paidGigs: payments.filter((p) => p.status === 'received').length };
}
async function missionFor(student, gigs) {
    const [summary, reached] = await Promise.all([
        earningsSummary(student.id),
        db.all('SELECT code, reached_at, seen FROM earning_milestones WHERE user_id = ?', [student.id]),
    ]);
    return {
        ...summary,
        next: pickNextGig(gigs, summary.remaining),
        milestones: MILESTONES.map((m) => { const r = reached.find((x) => x.code === m.code); return { ...m, reachedAt: r?.reached_at || null }; }),
        celebrate: reached.some((r) => r.code === 'earned_500' && !r.seen),
    };
}

/* One clear next step, most urgent first. */
function nextAction(student, apps, mission) {
    const find = (...s) => apps.find((a) => s.includes(a.status));
    const go = (title, body, cta, to) => ({ title, body, cta, to });
    if (!student.profile.onboarded) return go('Find the skills you already have', 'Answer ten quick questions about everyday college life.', 'Start Skill DNA', '/onboarding');
    const revise = find('revision_requested');
    if (revise) return go(`Update your work for ${revise.title}`, 'The employer left feedback for you.', 'See feedback', `/applications/${revise.id}`);
    const selected = find('selected');
    if (selected) return go(`You were selected for ${selected.title}`, 'Confirm you are starting so the employer knows.', 'Start the gig', `/applications/${selected.id}`);
    const working = find('in_progress');
    if (working) return go(`Finish ${working.title}`, 'Submit a file, a link or a written answer.', 'Submit work', `/applications/${working.id}`);
    if (!student.evidence.length) {
        const own = new Set(student.skills.map((s) => s.skill_id));
        const c = CHALLENGES.filter((x) => x.skills.some((s) => own.has(s))).sort((a, b) => b.skills.filter((s) => own.has(s)).length - a.skills.filter((s) => own.has(s)).length)[0] || CHALLENGES[0];
        return go('Prove one skill before you apply', `${c.title} takes about ${c.minutes} minutes and gives employers something to look at.`, 'Take the challenge', `/passport/challenge/${c.id}`);
    }
    const active = apps.filter((a) => !CLOSED.includes(a.status));
    if (mission.received >= mission.goal && !active.length) return go('You did it. Keep going.', 'Your passport now includes employer-approved work.', 'See your passport', '/passport');
    if (mission.next && active.length < 3) {
        const g = mission.next.gig;
        return go(`Apply for ${g.title}`, `${mission.next.why} About ${g.match.effort}.`, 'View this gig', `/gigs/${g.id}`);
    }
    if (active.length) return go('Your applications are with employers', 'Add more evidence while you wait.', 'Open your passport', '/passport');
    return go('Explore more gigs', 'No strong match right now. See what is close and what would unlock it.', 'Browse gigs', '/gigs');
}
module.exports = { GOAL, reach, afterPayment, earningsSummary, openGigsFor, missionFor, nextAction };

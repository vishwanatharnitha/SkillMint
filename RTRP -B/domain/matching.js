/*
 * Transparent, deterministic matching. The same inputs always give the same
 * score. Weights follow the product brief (see docs/PRODUCT.md).
 */
const { andList, RELATED, skillName } = require('./catalog');
const { planSchedule, duration } = require('./schedule');
const { istDate } = require('./time');

const WEIGHTS = { skills: 35, evidence: 20, availability: 20, experience: 10, interests: 10, preferences: 5 };
const LABELS = { skills: 'Skills', evidence: 'Proof of skill', availability: 'Availability', experience: 'Experience', interests: 'Interests', preferences: 'Work preferences' };
const RELATED_CREDIT = 0.5;
const MIN_COVERAGE = 0.5;

function matchGig(student, gig, now = new Date()) {
    const p = student.profile;
    const own = new Map(student.skills.map((s) => [s.skill_id, s]));
    const proof = (id) => Math.max(0, ...student.evidence.filter((e) => e.skill_id === id).map((e) => e.strength)) / 100;

    const skills = gig.requirements.map(({ skill_id: id, level }) => {
        const mine = own.get(id);
        if (mine) return { id, name: skillName(id), level, state: 'match', credit: mine.proficiency >= level ? 1 : 0.75, proof: proof(id) };
        const near = (RELATED[id] || []).find((r) => own.has(r));
        if (near) return { id, name: skillName(id), level, state: 'related', via: skillName(near), credit: RELATED_CREDIT, proof: proof(near) * RELATED_CREDIT };
        return { id, name: skillName(id), level, state: 'missing', credit: 0, proof: 0 };
    });
    const avg = (key) => (skills.length ? skills.reduce((n, s) => n + s[key], 0) / skills.length : 0);
    const coverage = avg('credit');
    const evidence = avg('proof');
    const schedule = planSchedule(student, gig, now);
    const exact = skills.filter((s) => s.state === 'match');
    const related = skills.filter((s) => s.state === 'related');

    const needsExperience = gig.experience_level === 'some' && p.experience_level === 'none' && student.completedGigs === 0;
    const interested = p.interests.includes(gig.category);
    const modeFits = p.work_mode === 'any' || p.work_mode === gig.work_mode;
    const payFits = (gig.payment || 0) >= p.min_pay;

    let skillReason = 'None of the required skills are on your profile yet.';
    if (exact.length) skillReason = `Matches your ${andList(exact.map((s) => s.name))} skill${exact.length > 1 ? 's' : ''}.`;
    else if (related.length) skillReason = `Close to your ${andList([...new Set(related.map((r) => r.via))])} skill.`;
    let evidenceReason = 'No evidence yet. A practice challenge would raise this score.';
    if (evidence >= 0.6) evidenceReason = 'Your Skill Passport already shows evidence for this.';
    else if (evidence > 0) evidenceReason = 'You have some evidence for this. Another challenge would strengthen it.';
    let experienceReason = 'You meet the experience requirement.';
    if (needsExperience) experienceReason = 'Asks for some earlier experience.';
    else if (gig.experience_level === 'none') experienceReason = 'No professional experience required.';
    let preferenceReason = 'Fits your work and pay preferences.';
    if (!modeFits) preferenceReason = `This is ${gig.work_mode === 'onsite' ? 'on-site' : 'remote'} work, which is not your preference.`;
    else if (!payFits) preferenceReason = `Pays below your ₹${p.min_pay} minimum.`;

    const parts = {
        skills: [coverage, skillReason],
        evidence: [evidence, evidenceReason],
        availability: [schedule.score, schedule.notes[0]],
        experience: [needsExperience ? 0 : 1, experienceReason],
        interests: [interested ? 1 : 0, interested ? `You said you enjoy ${gig.category.toLowerCase()} work.` : `${gig.category} is not in your interests.`],
        preferences: [(modeFits ? 0.6 : 0) + (payFits ? 0.4 : 0), preferenceReason],
    };
    const breakdown = Object.entries(WEIGHTS).map(([key, weight]) => ({
        key, label: LABELS[key], weight, points: Math.round(parts[key][0] * weight * 10) / 10, reason: parts[key][1],
    }));
    const score = Math.round(Object.entries(WEIGHTS).reduce((n, [k, w]) => n + parts[k][0] * w, 0));

    // Eligibility is decided before ranking and is separate from the score.
    const blockers = [];
    const block = (key, text) => blockers.push({ key, text });
    const team = gig.gig_type === 'team';
    if (gig.status !== 'open') block('closed', 'This gig is no longer accepting applications.');
    if (gig.deadline && gig.deadline < istDate(now)) block('expired', 'The deadline has passed.');
    if (p.age_band === 'under18' && (gig.adults_only || gig.work_mode === 'onsite')) block('age', gig.adults_only ? 'This gig is limited to students aged 18 or over.' : 'On-site gigs are limited to students aged 18 or over.');
    if (needsExperience) block('experience', 'Asks for earlier experience. Completing one gig unlocks this.');
    if (team && !exact.length) block('skills', 'You need at least one of the required skills to join a team.');
    if (!team && coverage < MIN_COVERAGE) block('skills', `You cover ${Math.round(coverage * 100)}% of the required skills. You need at least ${MIN_COVERAGE * 100}%.`);

    const reasons = breakdown.filter((b) => b.points >= b.weight * 0.5).sort((a, b) => b.points - a.points).map((b) => b.reason);
    return {
        score, eligible: blockers.length === 0, blockers, reasons, breakdown, skills,
        coverage: Math.round(coverage * 100), schedule,
        campusFriendly: schedule.fits && modeFits,
        effort: duration(schedule.neededMinutes),
    };
}

/* The same score, described to an employer instead of to the student. */
function forEmployer(match) {
    const has = match.skills.filter((s) => s.state === 'match');
    const missing = match.skills.filter((s) => s.state === 'missing').map((s) => s.name);
    const related = match.skills.filter((s) => s.state === 'related').map((s) => `${s.via}, close to ${s.name}`);
    const proven = match.skills.filter((s) => s.proof > 0).map((s) => s.name);
    const get = (key) => match.breakdown.find((b) => b.key === key);
    const full = (key) => get(key).points >= get(key).weight;
    const text = {
        skills: [has.length && `Has ${andList(has.map((s) => s.name))}.`, related.length && `Knows ${related.join('; ')}.`, missing.length && `Missing ${andList(missing)}.`].filter(Boolean).join(' '),
        evidence: proven.length ? `Evidence for ${andList(proven)}.` : 'No evidence for the required skills yet.',
        availability: match.schedule.fits ? `Has time for the ${match.effort} this needs.` : 'Limited free time before the deadline.',
        experience: full('experience') ? 'Meets the experience requirement.' : 'Below the experience you asked for.',
        interests: full('interests') ? 'Interested in this kind of work.' : 'Has not listed this area as an interest.',
        preferences: full('preferences') ? 'Work and pay preferences fit.' : 'Work or pay preferences only partly fit.',
    };
    return match.breakdown.map((b) => ({ ...b, reason: text[b.key] }));
}

// High-risk, ineligible or unworkable gigs are never put forward as recommendations.
const recommendable = (g) => g.match.eligible && g.risk.level !== 'high' && g.match.schedule.fits;
// Ties break towards beginner-friendly, then shorter, then older listings.
const byMatch = (a, b) => b.match.score - a.match.score || b.first_timer - a.first_timer || (a.minutes || 1e9) - (b.minutes || 1e9) || a.id - b.id;

module.exports = { WEIGHTS, MIN_COVERAGE, matchGig, forEmployer, recommendable, byMatch };

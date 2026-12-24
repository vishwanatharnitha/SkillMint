const test = require('node:test');
const assert = require('node:assert/strict');
const { matchGig, WEIGHTS, recommendable, byMatch } = require('../domain/matching');
const { assessRisk } = require('../domain/risk');
const { planSchedule } = require('../domain/schedule');
const { analyseDna } = require('../domain/catalog');
const { byId, gradeChallenge, publicChallenge, CHALLENGES } = require('../domain/challenges');
const { canMove, STATUS, FLOW } = require('../domain/workflow');

const NOW = new Date('2027-01-04T04:30:00Z'); // Monday, 10:00 IST
const availability = { college_start: '09:00', college_end: '16:00', free_start: '17:00', free_end: '21:00', days: [1, 2, 3, 4, 5], weekend: 1, weekend_start: '10:00', weekend_end: '18:00', max_hours_week: 8 };
const student = (o = {}) => ({ profile: { interests: ['Design'], work_mode: 'remote', min_pay: 0, experience_level: 'none', age_band: '18plus', ...o.profile }, skills: [{ skill_id: 'canva', proficiency: 1 }], evidence: [{ skill_id: 'canva', strength: 70 }], availability, exams: [], committedMinutes: 0, completedGigs: 0, ...o, ...(o.profile && { profile: { interests: ['Design'], work_mode: 'remote', min_pay: 0, experience_level: 'none', age_band: '18plus', ...o.profile } }) });
const gig = (o = {}) => ({ id: 1, title: 'Poster', description: 'Design a poster.', status: 'open', category: 'Design', payment: 200, payment_terms: 'Paid in 3 days', minutes: 75, deadline: '2027-01-10', work_mode: 'remote', flexible: 1, time_window: 'any', experience_level: 'none', gig_type: 'individual', team_size: 1, first_timer: 1, deliverables: ['One A4 poster'], requirements: [{ skill_id: 'canva', level: 1 }], ...o });
const employer = { about: 'A club', verification: 'demo_verified' };

test('weights add up to 100 and points add up to the score', () => {
    assert.equal(Object.values(WEIGHTS).reduce((a, b) => a + b), 100);
    const m = matchGig(student(), gig(), NOW);
    assert.equal(m.score, 94);
    assert.equal(Math.round(m.breakdown.reduce((n, b) => n + b.points, 0)), m.score);
    assert.deepEqual(matchGig(student(), gig(), NOW), m, 'same input, same output');
});
test('related skills earn partial credit and say so', () => {
    const m = matchGig(student(), gig({ requirements: [{ skill_id: 'graphic-design', level: 1 }] }), NOW);
    assert.equal(m.skills[0].state, 'related');
    assert.equal(m.coverage, 50);
});
test('eligibility is decided before ranking', () => {
    const keys = (s, g) => matchGig(s, g, NOW).blockers.map((b) => b.key);
    assert.deepEqual(keys(student(), gig({ requirements: [{ skill_id: 'excel', level: 1 }] })), ['skills']);
    assert.deepEqual(keys(student(), gig({ experience_level: 'some' })), ['experience']);
    assert.deepEqual(keys(student({ completedGigs: 1 }), gig({ experience_level: 'some' })), []);
    assert.deepEqual(keys(student({ profile: { age_band: 'under18' } }), gig({ work_mode: 'onsite' })), ['age']);
    assert.deepEqual(keys(student(), gig({ deadline: '2027-01-03' })), ['expired']);
    assert.equal(recommendable({ match: matchGig(student(), gig(), NOW), risk: { level: 'high' } }), false);
});
test('ties break in a stable order', () => {
    const list = [gig({ id: 3, minutes: 120 }), gig({ id: 2 }), gig({ id: 1, first_timer: 0 })].map((g) => ({ ...g, match: matchGig(student(), g, NOW) }));
    assert.deepEqual(list.sort(byMatch).map((g) => g.id), [2, 3, 1]);
});
test('Campus Mode avoids college hours, exams and overload', () => {
    const base = { availability, exams: [], committedMinutes: 0 };
    const plan = planSchedule(base, gig(), NOW);
    assert.deepEqual([plan.fits, plan.slots[0].start, plan.slots[0].end], [true, '17:00', '18:15']);
    assert.equal(planSchedule(base, gig({ time_window: 'daytime', deadline: '2027-01-08' }), NOW).fits, false);
    assert.equal(planSchedule({ ...base, availability: { ...availability, weekend: 1, weekend_start: '10:00', weekend_end: '18:00' } }, gig({ time_window: 'daytime', deadline: '2027-01-12' }), NOW).fits, false, 'weekday office hours are not weekend work');
    const exam = planSchedule({ ...base, exams: [{ start_date: '2027-01-04', end_date: '2027-01-10' }] }, gig(), NOW);
    assert.deepEqual([exam.fits, exam.examDays], [false, 7]);
    assert.equal(planSchedule({ ...base, committedMinutes: 450 }, gig(), NOW).fits, false, 'existing work counts');
    assert.equal(planSchedule(base, gig({ minutes: 900 }), NOW).fits, false, 'never above the weekly limit');
    const overlap = planSchedule({ ...base, availability: { ...availability, free_start: '14:00' } }, gig(), NOW);
    assert.equal(overlap.slots[0].start, '16:00');
});
test('Trust Radar explains every level and understands negation', () => {
    assert.equal(assessRisk(gig(), employer).level, 'low');
    assert.equal(assessRisk(gig({ description: 'There is no registration fee. Never pay a security deposit.' }), employer).level, 'low');
    for (const description of ['Pay a registration fee of ₹99.', 'Earn ₹5,000 daily from home', 'Message us on Telegram to begin', 'Send your Aadhaar and OTP', 'Guaranteed income for all']) assert.equal(assessRisk(gig({ description }), employer).level, 'high', description);
    assert.equal(assessRisk(gig({ payment: null }), employer).level, 'high');
    assert.equal(assessRisk(gig({ deadline: null }), employer).level, 'caution');
    assert.equal(assessRisk(gig(), { ...employer, verification: 'unverified' }).level, 'caution');
    assert.deepEqual([1, 3].map((n) => assessRisk(gig(), employer, n).level), ['caution', 'high']);
    assert.ok(assessRisk(gig(), employer).signals.every((s) => s.detail));
});
test('Skill DNA explains each suggestion and ignores bad input', () => {
    const r = analyseDna({ presentations: 2, spreadsheets: 1, nonsense: 2, posters: 9 });
    assert.equal(r.suggestions[0].skillId, 'presentation-design');
    assert.ok(r.suggestions.every((s) => s.reason.startsWith('You ')));
    assert.equal(analyseDna(null).suggestions.length, 0);
});
test('challenge grading is objective and does not leak answers', () => {
    const sheet = byId.sheet;
    const rows = sheet.sheet.map((cells) => ({ cells: [...cells] }));
    assert.ok(!gradeChallenge(sheet, { rows }).passed);
    rows[3].removed = true; rows[1].cells[0] = 'Meera Iyer'; rows[2].cells[2] = '12-01-2027'; rows[4].cells[1] = 'Quiz'; rows[5].cells[3] = '75';
    assert.equal(gradeChallenge(sheet, { rows, total: '₹375' }).score, 100);
    assert.ok(!gradeChallenge(byId.proofread, { text: byId.proofread.starter }).passed);
    const fixed = 'The college fest starts on Friday and there will be fourteen events. Every student can register at the front desk. Registration is free, but seats are limited. Please carry your ID card and arrive before 9 am. We hope to see you there!';
    assert.equal(gradeChallenge(byId.proofread, { text: fixed }).score, 100);
    assert.equal(gradeChallenge(byId.code, { answers: ['7', '3', '.filter()', 'alt='] }).score, 100);
    assert.equal(gradeChallenge(byId.poster, { self: [2, 2, 2, 2] }).score, null, 'creative work gets no automatic score');
    assert.ok(gradeChallenge(byId.slide, {}).strength === 0);
    for (const c of CHALLENGES) assert.ok(!/grade|375|filter\b/.test(JSON.stringify(Object.keys(publicChallenge(c)))));
});
test('the workflow has no dead ends or role leaks', () => {
    for (const role of Object.values(FLOW)) for (const [from, tos] of Object.entries(role)) { assert.ok(STATUS[from]); tos.forEach((t) => assert.ok(STATUS[t])); }
    assert.ok(!canMove('student', 'submitted', 'approved') && !canMove('student', 'payment_pending', 'payment_received') && !canMove('employer', 'in_progress', 'submitted') && !canMove('member', 'applied', 'withdrawn'));
});

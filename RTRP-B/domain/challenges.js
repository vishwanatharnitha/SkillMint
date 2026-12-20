/*
 * Practice challenges and their grading. Only objective things are scored
 * automatically. Creative quality is never auto-scored: it is self-reviewed
 * against a visible rubric and labelled that way.
 */
const words = (s) => String(s || '').trim().split(/\s+/).filter(Boolean);
const has = (s, re) => re.test(String(s || ''));
const check = (label, pass, tip) => ({ label, pass: Boolean(pass), tip: pass ? null : tip });
const norm = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');
const lines = (a) => (Array.isArray(a.bullets) ? a.bullets : []).map(norm).filter(Boolean);

const SHEET = [
    ['Aarav Shah', 'Dance', '12-01-2027', '100'],
    ['meera iyer', 'Quiz', '13-01-2027', '50'],
    ['Kabir Das', 'Dance', '2027/01/12', '100'],
    ['Aarav Shah', 'Dance', '12-01-2027', '100'],
    ['Nisha Paul', 'Quizz', '13-01-2027', '50'],
    ['Dev Rao', 'Music', '14-01-2027', 'Rs 75/-'],
];
const PASSAGE = 'The college fest start on Friday and their will be fourteen events. Every students can register at the front desk. Registration are free, but seats is limited. Please carry you’re ID card and arrive before 9 am. We hope to see you their!';
const PROOF_FIXES = [
    ['“fest starts”', /fest (starts|will start)\b/i, 'Match the verb to “fest”.'],
    ['“there will be”', /\band there will be\b/i, '“Their” shows possession.'],
    ['“Every student” or “All students”', /\b(every student|all students)\b/i, '“Every” takes a singular noun.'],
    ['“Registration is free”', /registration is free/i, '“Registration” is singular.'],
    ['“seats are limited”', /seats are limited/i, '“Seats” is plural.'],
    ['“your ID card”', /\bcarry your id card/i, '“You’re” means “you are”.'],
    ['“see you there”', /see you there/i, 'This is about a place.'],
];

const CHALLENGES = [
    {
        id: 'slide', title: 'Build one clear sponsor slide', skills: ['presentation-design', 'canva'], minutes: 8, method: 'checks_and_self',
        brief: 'A college fest needs one slide that convinces a local shop to sponsor it. Use the facts below.',
        facts: ['3,000 students expected', '2 days, 14 events', 'Sponsor stall costs ₹5,000', 'Organisers reply within 24 hours'],
        rubric: ['The main message is clear in five seconds', 'Nothing on the slide is there just to fill space', 'A shop owner would know what to do next'],
        steps: 'Write a headline, add two to four bullets, then pick the main visual.',
        grade(a) {
            const bullets = lines(a);
            const all = [a.headline, ...bullets].join(' ');
            const n = words(a.headline).length;
            return [
                check('Headline is 3 to 10 words', n >= 3 && n <= 10, 'Shorten or expand the headline to one clear idea.'),
                check('Two to four bullets', bullets.length >= 2 && bullets.length <= 4, 'Keep between two and four bullets.'),
                check('Every bullet is 12 words or fewer', bullets.length && bullets.every((b) => words(b).length <= 12), 'Trim long bullets so they can be read at a glance.'),
                check('Shows the audience size', has(all, /3[, ]?000/), 'Sponsors care most about reach. Mention the 3,000 students.'),
                check('Says what the sponsor should do or pay', has(all, /5[, ]?000|stall|sponsor|book|reply|contact/i), 'Add the stall price or a next step.'),
                check('Uses a visual that supports the message', ['number', 'chart', 'photo'].includes(a.visual), 'A block of text is not a visual. Choose a big number, chart or photo.'),
            ];
        },
        summary: (a) => `Headline: ${norm(a.headline)}\n${lines(a).map((b) => `• ${b}`).join('\n')}`,
    },
    {
        id: 'sheet', title: 'Clean a messy registration sheet', skills: ['excel', 'data-entry'], minutes: 10, method: 'auto_checked',
        brief: 'This event sheet has six problems: a duplicate, a date, a name, a spelling, a fee and the missing total.',
        facts: ['Dates use DD-MM-YYYY', 'Fees are plain numbers', 'Names use capital first letters'],
        steps: 'Edit the cells, remove the repeated row, then enter the total fee.',
        columns: ['Name', 'Event', 'Date', 'Fee (₹)'], sheet: SHEET,
        grade(a) {
            const rows = Array.isArray(a.rows) ? a.rows : [];
            const cell = (r, c) => norm(rows[r]?.cells?.[c]);
            const gone = (r) => Boolean(rows[r]?.removed);
            const toFix = new Set(['1,0', '2,2', '4,1', '5,3']);
            const untouched = SHEET.every((row, r) => row.every((v, c) => toFix.has(`${r},${c}`) || cell(r, c) === v)) && ![1, 2, 4, 5].some(gone);
            return [
                check('Removed one copy of the duplicate row', gone(0) !== gone(3), 'Aarav Shah appears twice with identical details. Keep one.'),
                check('Fixed the name capitals', cell(1, 0) === 'Meera Iyer', 'Row 2 should read Meera Iyer.'),
                check('Fixed the date format', cell(2, 2) === '12-01-2027', 'Row 3 should use DD-MM-YYYY.'),
                check('Fixed the event spelling', cell(4, 1) === 'Quiz', 'Row 5 should match the other Quiz entry.'),
                check('Turned the fee into a number', cell(5, 3) === '75', 'A spreadsheet cannot add “Rs 75/-”. Use 75.'),
                check('Entered the correct total', norm(a.total).replace(/[₹, ]/g, '') === '375', 'Add the five remaining fees.'),
                check('Left correct data unchanged', untouched, 'One of the cells that was already correct has changed.'),
            ];
        },
        summary: (a) => `Corrected a six-row registration sheet. Total entered: ${norm(a.total)}`,
    },
    {
        id: 'proofread', title: 'Correct an event announcement', skills: ['proofreading', 'content-writing'], minutes: 6, method: 'auto_checked',
        brief: 'Fix the seven grammar mistakes. Keep the meaning and the length.', facts: ['Seven mistakes', 'Do not rewrite the message'],
        steps: 'Edit the text directly.', starter: PASSAGE,
        grade(a) {
            const t = norm(a.text).replace(/’/g, "'");
            const n = words(t).length;
            return [
                ...PROOF_FIXES.map(([label, re, tip]) => check(label, has(t, re), tip)),
                check('Kept the original message', n >= 34 && n <= 50 && has(t, /fourteen/i) && has(t, /9 ?am/i), 'Keep the facts and roughly the same length.'),
            ];
        },
        summary: (a) => norm(a.text),
    },
    {
        id: 'code', title: 'Read and fix small programs', skills: ['web-development'], minutes: 10, method: 'auto_checked',
        brief: 'Four short JavaScript and HTML questions. No editor needed.', facts: ['Answers ignore spaces'],
        steps: 'Type the exact output or the missing code.',
        questions: [
            { code: 'const a = [2, 4, 6];\nconsole.log(a.length + a[1]);', ask: 'What does this print?' },
            { code: 'for (let i = 0; i < 3; i++) {\n  total += i;\n}', ask: 'total starts at 0. What is it at the end?' },
            { code: 'const paid = gigs.____(g => g.status === "paid");', ask: 'Which array method returns only the paid gigs?' },
            { code: '<img src="poster.png" ____="Fest poster">', ask: 'Which attribute describes the image for screen readers?' },
        ],
        grade(a) {
            const ans = (i) => norm(a.answers?.[i]).replace(/\s|[.()"'`=]/g, '').toLowerCase();
            return [
                check('Array length and index', ans(0) === '7', 'length is 3 and a[1] is 4.'),
                check('Loop total', ans(1) === '3', 'The loop adds 0, 1 and 2.'),
                check('Filtering an array', ans(2) === 'filter', 'map changes items and find returns one. You need the method that keeps matching items.'),
                check('Accessible images', ans(3) === 'alt', 'Screen readers announce the alt text.'),
            ];
        },
        summary: () => 'Answered four JavaScript and HTML reading questions.',
    },
    {
        id: 'product', title: 'Write a product description', skills: ['content-writing'], minutes: 8, method: 'checks_and_self',
        brief: 'Describe a reusable steel bottle for a campus store page in 40 to 80 words.',
        facts: ['750 ml', 'Keeps drinks cold for 12 hours', 'Fits a backpack side pocket', 'Price ₹349'],
        rubric: ['It says why a student would want it', 'Every sentence adds something new', 'It sounds like a person, not an advert'],
        steps: 'Use the facts. Do not invent any.', starter: '',
        grade(a) {
            const t = norm(a.text);
            const n = words(t).length;
            return [
                check('40 to 80 words', n >= 40 && n <= 80, `You wrote ${n} words.`),
                check('States the size', has(t, /750/), 'Mention 750 ml.'),
                check('States how long drinks stay cold', has(t, /12[- ]?(hour|hr)/i), 'Mention 12 hours.'),
                check('States the price', has(t, /349/), 'Mention ₹349.'),
                check('Makes no claims it cannot support', t && !has(t, /best in the world|guarantee|100%|no\.? ?1\b|number one/i), 'Remove claims the facts do not support.'),
            ];
        },
        summary: (a) => norm(a.text),
    },
    {
        id: 'caption', title: 'Review and rewrite a caption', skills: ['caption-writing', 'social-media-design'], minutes: 6, method: 'checks_and_self',
        brief: 'A café posted the caption below. Choose what is wrong with it, then write a better one.',
        facts: ['Offer: cold coffee for ₹99', 'For students with a college ID', 'Monday to Thursday, 3 to 6 pm'],
        sample: 'BEST COFFEE EVER!!! COME FAST!!! #coffee #food #love #instagood #cafe #viral #trending',
        options: [
            { id: 'caps', label: 'All capitals make it hard to read' },
            { id: 'offer', label: 'It never mentions the offer' },
            { id: 'tags', label: 'The hashtags are generic' },
            { id: 'short', label: 'It needs to be much longer' },
            { id: 'emoji', label: 'It must use more emoji' },
        ],
        rubric: ['The first line gives a reason to keep reading', 'It speaks to students', 'It sounds like the café, not a template'],
        steps: 'Select every real problem, then write your version.', starter: '',
        grade(a) {
            const picks = Array.isArray(a.issues) ? [...a.issues].sort().join() : '';
            const t = norm(a.text);
            return [
                check('Found the real problems', picks === 'caps,offer,tags', 'There are three: the capitals, the missing offer and the generic hashtags.'),
                check('Mentions the ₹99 offer', has(t, /99/), 'Say what it costs.'),
                check('Says who it is for or when', has(t, /student|college|\bid\b|monday|thursday|[36] ?(pm|to)/i), 'Add the audience or the timing.'),
                check('Under 40 words', t && words(t).length <= 40, 'Captions work best when they are short.'),
                check('Avoids shouting', t && t !== t.toUpperCase() && !has(t, /!!/), 'Use sentence case and at most one exclamation mark.'),
            ];
        },
        summary: (a) => norm(a.text),
    },
    {
        id: 'poster', title: 'Design a sample event poster', skills: ['graphic-design', 'canva'], minutes: 25, method: 'self_review',
        brief: 'Design an A4 poster for a fictional college open-mic night. Use any tool, then upload it or share a link.',
        facts: ['Open Mic Night', 'Friday 6 pm, Main Lawn', 'Free entry, register at the desk'],
        rubric: ['The event name is the first thing you notice', 'Date, time and place are easy to find', 'Text is readable from two metres away', 'Colours and fonts feel like one set'],
        steps: 'Upload a PNG, JPG or PDF up to 3 MB, or paste a public link.',
        grade: null,
        summary: (a) => norm(a.notes) || 'Sample poster for a fictional open-mic night.',
    },
];
const METHODS = {
    auto_checked: { label: 'Auto-checked', note: 'Every answer was checked against a fixed key.' },
    checks_and_self: { label: 'Format checks + self-review', note: 'Basic requirements were checked automatically. Creative quality is self-reviewed.' },
    self_review: { label: 'Self-reviewed', note: 'Rated by the student against a rubric. An employer should judge the work.' },
    self_added: { label: 'Added by student', note: 'A work sample the student shared. Not checked.' },
    employer_approved: { label: 'Employer approved', note: 'Work approved by an employer on this platform.' },
};
const PASS = 60;

function gradeChallenge(challenge, answer) {
    const self = (challenge.rubric || []).map((label, i) => ({ label, rating: Math.max(0, Math.min(2, Number(answer.self?.[i]) || 0)) }));
    if (!challenge.grade) {
        const ready = self.every((s) => s.rating > 0);
        return { score: null, passed: ready, strength: ready ? 40 : 0, checks: [], self, method: challenge.method };
    }
    const checks = challenge.grade(answer);
    const score = Math.round((checks.filter((c) => c.pass).length / checks.length) * 100);
    const factor = challenge.method === 'auto_checked' ? 0.9 : 0.7;
    const passed = score >= PASS;
    return { score, passed, strength: passed ? Math.round(score * factor) : 0, checks, self, method: challenge.method };
}
// Everything except the grading functions is safe to send to the browser.
function publicChallenge(c) {
    const { grade, summary, ...rest } = c;
    return { ...rest, methodLabel: METHODS[c.method].label, methodNote: METHODS[c.method].note };
}
const byId = Object.fromEntries(CHALLENGES.map((c) => [c.id, c]));
module.exports = { CHALLENGES, METHODS, PASS, gradeChallenge, publicChallenge, byId };

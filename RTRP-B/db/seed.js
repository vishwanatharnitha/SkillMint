/*
 * Fictional demo data. Every person, organisation, gig, check and payment here
 * is invented. Demo data lives in the "demo" workspace, so resetting it can
 * never touch accounts in the "live" workspace.
 */
const bcrypt = require('bcryptjs');
const db = require('./index');
const { sqlNow, istDate, addDays } = require('../domain/time');

// Public by design: it only opens fictional accounts. See README > Demo accounts.
const DEMO_PASSWORD = 'First500Demo!';
const mail = (name) => `${name}@demo.first500.test`;

const ACCOUNTS = [
    { key: 'ananya', name: 'Ananya Rao', type: 'student', note: 'First-year student, no experience. Start the story here.' },
    { key: 'rhea', name: 'Rhea Kapoor', type: 'employer', note: 'Campus Canvas Events. Reviews Ananya and approves her work.' },
    { key: 'rohan', name: 'Rohan Verma', type: 'student', note: 'Second-year student, already part of the way to ₹500.' },
    { key: 'zoya', name: 'Zoya Khan', type: 'student', note: 'Designer who is open to teams.' },
    { key: 'meera', name: 'Meera Joshi', type: 'student', note: 'Writer who is open to teams.' },
    { key: 'admin', name: 'Demo Admin', type: 'admin', note: 'Moderates reports and simulated verification.' },
];

const STUDENTS = [
    { key: 'ananya', name: 'Ananya Rao', p: { college: 'Greenfield Degree College (fictional)', course: 'B.Com', year_of_study: 1, city: 'Hyderabad' } },
    {
        key: 'rohan', name: 'Rohan Verma', p: { college: 'Lakeside Institute (fictional)', course: 'BBA', year_of_study: 2, city: 'Pune', headline: 'Writes captions people finish reading', interests: ['Writing', 'Design'], open_to_team: 1 },
        skills: { 'caption-writing': 2, 'social-media-design': 2, canva: 1 },
        proof: [['caption-writing', 'caption', 'Review and rewrite a caption', 'Cold coffee, ₹99, all week. Show your college ID before 6.', 'checks_and_self', 100, 70], ['social-media-design', 'caption', 'Review and rewrite a caption', 'Cold coffee, ₹99, all week. Show your college ID before 6.', 'checks_and_self', 100, 70]],
    },
    {
        key: 'zoya', name: 'Zoya Khan', p: { college: 'Riverside College of Arts (fictional)', course: 'BFA', year_of_study: 3, city: 'Hyderabad', headline: 'Posters, posts and brand basics', interests: ['Design'], open_to_team: 1, experience_level: 'some' },
        skills: { 'graphic-design': 3, 'social-media-design': 3, canva: 3 },
        proof: [['graphic-design', 'poster', 'Design a sample event poster', 'Open Mic Night poster with a two-colour layout.', 'self_review', null, 40], ['social-media-design', 'caption', 'Review and rewrite a caption', 'Found all three problems and rewrote the caption.', 'checks_and_self', 80, 56]],
    },
    {
        key: 'meera', name: 'Meera Joshi', p: { college: 'Hillview University (fictional)', course: 'BA English', year_of_study: 2, city: 'Mumbai', headline: 'Clear writing, careful editing', interests: ['Writing'], open_to_team: 1 },
        skills: { 'content-writing': 3, proofreading: 3, 'caption-writing': 2 },
        proof: [['proofreading', 'proofread', 'Correct an event announcement', 'Corrected all seven mistakes.', 'auto_checked', 100, 90], ['content-writing', 'product', 'Write a product description', 'A 58-word description of a steel bottle.', 'checks_and_self', 100, 70], ['caption-writing', 'caption', 'Review and rewrite a caption', 'Third lecture of the day? Cold coffee is ₹99 with your college ID.', 'checks_and_self', 80, 56]],
    },
    {
        key: 'kabir', name: 'Kabir Nair', p: { college: 'Lakeside Institute (fictional)', course: 'B.Tech CSE', year_of_study: 3, city: 'Bengaluru', headline: 'Builds small, fast websites', interests: ['Tech'], open_to_team: 1, experience_level: 'some' },
        skills: { 'web-development': 3 }, proof: [['web-development', 'code', 'Read and fix small programs', 'Answered four JavaScript and HTML reading questions.', 'auto_checked', 100, 90]],
    },
    {
        key: 'ishaan', name: 'Ishaan Gupta', p: { college: 'Hillview University (fictional)', course: 'B.Com', year_of_study: 1, city: 'Delhi', headline: 'Learning design one poster at a time', interests: ['Design', 'Data'] },
        skills: { canva: 1, excel: 1 }, proof: [],
    },
];

const EMPLOYERS = [
    { key: 'rhea', name: 'Rhea Kapoor', org: 'Campus Canvas Events', type: 'Student events', city: 'Hyderabad', about: 'A fictional team that helps colleges run fests, talks and club nights.', verification: 'demo_verified' },
    { key: 'arjun', name: 'Arjun Menon', org: 'Chai & Chapters Café', type: 'Café', city: 'Pune', about: 'A fictional café and reading room near a college campus.', verification: 'demo_verified' },
    { key: 'sana', name: 'Sana Iqbal', org: 'BrightDesk Learning', type: 'Education', city: 'Mumbai', about: 'A fictional study-notes publisher for school students.', verification: 'requested' },
    { key: 'vikram', name: 'Vikram Shetty', org: 'Nimbus Student Ventures', type: 'Startup', city: 'Bengaluru', about: 'A fictional incubator for student startups.', verification: 'demo_verified' },
    { key: 'quick', name: 'Quick Cash', org: 'QuickCash Promotions', type: null, city: null, about: null, verification: 'unverified' },
];

const G = (employer, title, category, payment, minutes, days, requirements, description, deliverables, extra = {}) => ({ employer, title, category, payment, minutes, days, requirements, description, deliverables, payment_terms: 'Paid within 3 days of approval', revisions: 1, first_timer: 0, ...extra });
const GIGS = [
    G('rhea', 'College event poster design', 'Design', 200, 75, 6, { canva: 1 }, 'Design one A4 poster for an inter-college music night. We share the text, logo and a Canva template, so you can focus on layout and colour.', ['One A4 poster as a PDF', 'An editable Canva link'], { first_timer: 1 }),
    G('rhea', 'Presentation redesign for a club pitch', 'Design', 250, 120, 9, { 'presentation-design': 1, canva: 1 }, 'Our drama club has ten plain slides for a sponsor meeting. Make them clear and consistent. The words are final, so this is about layout.', ['Ten redesigned slides', 'An editable source file'], { first_timer: 1 }),
    G('rhea', 'Spreadsheet cleaning for fest registrations', 'Data', 300, 90, 8, { excel: 1 }, 'Clean a sheet of about 200 registrations. Remove duplicates, fix date formats and add totals for each event. We share a short checklist.', ['One cleaned spreadsheet', 'A short note of what changed'], { first_timer: 1 }),
    G('arjun', 'Five social media captions', 'Writing', 150, 60, 7, { 'caption-writing': 1 }, 'Write five short captions for our monsoon menu. Photos and prices are ready. Keep them warm and under 30 words each.', ['Five captions in one document'], { first_timer: 1 }),
    G('arjun', 'Edit a 30-second café reel', 'Design', 400, 180, 8, { 'video-editing': 2 }, 'We have 12 clips from a poetry evening. Cut them into one 30-second vertical reel with on-screen text. Music is provided.', ['One vertical video file', 'A cover image'], { revisions: 2 }),
    G('vikram', 'Landing page for a student startup', 'Tech', 500, 240, 12, { 'web-development': 2 }, 'Build a one-page site from a finished layout. It needs a header, three sections and a contact link. It must work on phones.', ['Source code in a repository or zip', 'A working preview link'], { revisions: 2 }),
    G('sana', 'Proofread two study guides', 'Writing', 200, 75, 7, { proofreading: 1 }, 'Check two six-page study guides for grammar, spelling and consistent headings. Please leave comments instead of rewriting.', ['Two marked-up documents'], { first_timer: 1 }),
    G('sana', 'Basic data entry from printed forms', 'Data', 250, 120, 6, { 'data-entry': 1 }, 'Type 120 scanned feedback forms into a spreadsheet with six columns. Names are already removed from the scans.', ['One completed spreadsheet'], { first_timer: 1 }),
    G('sana', 'Infographic on water use', 'Design', 300, 150, 10, { 'graphic-design': 2, research: 1 }, 'Turn one page of verified facts into a single infographic for Class 8 students. The facts and sources are provided.', ['One infographic as PNG and PDF']),
    G('rhea', 'Sponsor kit for a club fest', 'Design', 900, 360, 14, { 'presentation-design': 1, 'social-media-design': 2, 'caption-writing': 1 }, 'Create a small sponsor kit: a six-slide deck, four social posts and their captions. Best done by three people who share the work.', ['A six-slide sponsor deck', 'Four social media posts', 'Four matching captions'], { gig_type: 'team', team_size: 3, revisions: 2 }),
    G('vikram', 'Promotional website for a campus app', 'Tech', 1500, 720, 18, { 'web-development': 2, 'graphic-design': 2, 'content-writing': 2 }, 'Plan, write, design and build a three-page promotional site for a fictional campus app. Each person owns one part.', ['A three-page responsive website', 'Four original graphics', 'Final website copy'], { gig_type: 'team', team_size: 3, revisions: 2 }),
    G('rhea', 'Weekend registration desk helper', 'People', 600, 300, 9, { 'event-coordination': 1 }, 'Welcome guests and check names at a college fest on Saturday. You get a briefing, water, breaks and a named supervisor.', ['Five hours at the registration desk'], { work_mode: 'onsite', city: 'Hyderabad', time_window: 'weekend', flexible: 0, adults_only: 1, revisions: 0 }),
    G('sana', 'Weekday library records update', 'Data', 350, 180, 7, { 'data-entry': 1, excel: 1 }, 'Update library records at our office on a weekday between 10 am and 5 pm. A team member sits with you for the first hour.', ['An updated records sheet'], { work_mode: 'onsite', city: 'Mumbai', time_window: 'daytime', flexible: 0, adults_only: 1 }),
    G('vikram', 'Product demo video for an app', 'Design', 1200, 480, 14, { 'video-editing': 3, 'content-writing': 2 }, 'Script and edit a 90-second product demo from screen recordings. You should have edited product videos before.', ['A 90-second edited video', 'The final script'], { experience_level: 'some', revisions: 2 }),
    G('arjun', 'Explain algebra basics in a short lesson', 'People', 350, 120, 10, { tutoring: 1 }, 'Prepare and record a 15-minute lesson on linear equations for a community study group. An outline is provided.', ['One 15-minute lesson recording', 'A one-page practice sheet'], { first_timer: 1 }),
    G('quick', 'Instagram page helper', 'Writing', 300, 600, null, { 'caption-writing': 1 }, 'Help us manage our page and grow followers. Pay is performance based. More details after you join.', [], { payment_terms: null, revisions: null }),
    G('quick', 'Work from home typing job', 'Data', 5000, 60, 5, { 'data-entry': 1 }, 'Earn ₹5,000 daily from home with guaranteed income. Pay a refundable registration fee of ₹499 and message us on Telegram with your Aadhaar to start.', ['Typing work'], { upfront_fee: 499, payment_terms: 'Paid daily' }),
];

async function seedDemo() {
    const now = sqlNow();
    const today = istDate();
    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const ids = {};
    const addUser = async (key, name, type) => { ids[key] = await db.insert('users', { username: `demo-${key}`, email: mail(key), password: hash, full_name: name, account_type: type, workspace: 'demo' }); };

    await addUser('admin', 'Demo Admin', 'admin');
    for (const e of EMPLOYERS) {
        await addUser(e.key, e.name, 'employer');
        await db.insert('employer_profiles', { user_id: ids[e.key], org_name: e.org, org_type: e.type, about: e.about, website: null, city: e.city, verification: e.verification });
        if (e.verification === 'requested') await db.insert('verification_records', { employer_id: ids[e.key], note: 'We publish study notes and would like to offer regular gigs. (Fictional request)', status: 'requested', created_at: now });
    }
    for (const s of STUDENTS) {
        await addUser(s.key, s.name, 'student');
        const { interests = [], ...p } = s.p;
        const ready = Boolean(s.skills);
        await db.insert('student_profiles', { user_id: ids[s.key], ...p, interests: JSON.stringify(interests), onboarded: ready });
        await db.insert('availability', { user_id: ids[s.key], days: '[1,2,3,4,5]' });
        for (const [skill, level] of Object.entries(s.skills || {})) await db.insert('student_skills', { user_id: ids[s.key], skill_id: skill, proficiency: level, source: 'manual', reason: null });
        for (const [skill, source, title, detail, method, score, strength] of s.proof || []) await db.insert('skill_evidence', { user_id: ids[s.key], skill_id: skill, kind: 'challenge', title, detail, method, score, strength, source_id: source, created_at: now });
        if (s.proof?.length) await db.insert('earning_milestones', { user_id: ids[s.key], code: 'first_proof', reached_at: now });
    }
    const gigIds = {};
    const addGig = async (g, status = 'open') => {
        const { employer, days, requirements, deliverables, ...fields } = g;
        const id = await db.insert('gigs', { ...fields, employer_id: ids[employer], workspace: 'demo', deliverables: JSON.stringify(deliverables), deadline: days === null ? null : addDays(today, days), status, created_at: now });
        for (const [skill, level] of Object.entries(requirements)) await db.insert('gig_requirements', { gig_id: id, skill_id: skill, level });
        gigIds[g.title] = id;
        return id;
    };
    for (const g of GIGS) await addGig(g);

    const addApp = async (gigId, student, intro, history) => {
        const proof = await db.all('SELECT id FROM skill_evidence WHERE user_id = ?', [ids[student]]);
        const id = await db.insert('applications', { gig_id: gigId, student_id: ids[student], intro, availability_note: 'Weekday evenings after 5 pm.', evidence_ids: JSON.stringify(proof.map((p) => p.id)), status: history.at(-1)[0], created_at: now, updated_at: now });
        let from = null;
        for (const [to, actor] of history) { await db.insert('application_history', { application_id: id, from_status: from, to_status: to, actor_id: null, actor_role: actor, note: null, created_at: now }); from = to; }
        await db.insert('earning_milestones', { user_id: ids[student], code: 'first_application', reached_at: now }).catch((e) => { if (!db.isDuplicate(e)) throw e; });
        return id;
    };
    const poster = gigIds['College event poster design'];
    await addApp(poster, 'rohan', 'I design posts for our college music club and would like to try a full poster.', [['applied', 'student']]);
    await addApp(poster, 'ishaan', 'I am learning Canva and can follow your template closely.', [['applied', 'student']]);
    await addApp(gigIds['Spreadsheet cleaning for fest registrations'], 'ishaan', 'I keep the accounts sheet for our hostel mess and can start this week.', [['applied', 'student']]);

    // Rohan has one finished gig, so the mid-journey state can be shown at once.
    const done = await addGig(G('arjun', 'Captions for a poetry evening', 'Writing', 150, 60, 2, { 'caption-writing': 1 }, 'Three captions for a poetry evening at the café. Photos and timings are provided.', ['Three captions in one document'], { first_timer: 1 }), 'completed');
    const steps = [['applied', 'student'], ['shortlisted', 'employer'], ['selected', 'employer'], ['in_progress', 'student'], ['submitted', 'student'], ['approved', 'employer'], ['payment_pending', 'system'], ['payment_received', 'employer']];
    const app = await addApp(done, 'rohan', 'I run the page for our college poetry club.', steps);
    await db.run('UPDATE applications SET rating = 5, feedback = ? WHERE id = ?', ['Friendly tone and right on time.', app]);
    await db.insert('work_submissions', { application_id: app, version: 1, body: 'Three captions, as agreed. (Sample demo submission)', status: 'approved', feedback: 'Friendly tone and right on time.', created_at: now, reviewed_at: now });
    await db.insert('simulated_payments', { application_id: app, student_id: ids.rohan, amount: 150, status: 'received', expected_date: today, created_at: now, received_at: now });
    await db.insert('skill_evidence', { user_id: ids.rohan, skill_id: 'caption-writing', kind: 'gig', title: 'Completed: Captions for a poetry evening', detail: 'Friendly tone and right on time.', method: 'employer_approved', strength: 100, source_id: String(app), created_at: now });
    for (const code of ['first_selection', 'first_earning']) await db.insert('earning_milestones', { user_id: ids.rohan, code, reached_at: now });
    await db.insert('reports', { reporter_id: ids.meera, workspace: 'demo', target_type: 'gig', target_id: gigIds['Work from home typing job'], reason: 'Asks for money', details: 'It asks for ₹499 before any work. (Sample demo report)', created_at: now });
}

/* Removes only the demo workspace. Foreign keys cascade to everything it owns. */
const resetDemo = () => db.tx(async () => {
    await db.run("DELETE FROM users WHERE workspace = 'demo'");
    await seedDemo();
});
/* Seeds a missing sandbox, or refreshes one whose deadlines have gone by. */
async function demoIsStale() {
    const row = await db.get("SELECT MIN(deadline) AS first FROM gigs WHERE workspace = 'demo' AND status = 'open'");
    return !row?.first || row.first < istDate();
}
async function ensureDemo() {
    if (!await demoIsStale()) return false;
    await resetDemo();
    return true;
}
module.exports = { seedDemo, resetDemo, ensureDemo, demoIsStale, ACCOUNTS, DEMO_PASSWORD, mail };

if (require.main === module) {
    require('./migrate')().then(resetDemo)
        .then(() => { console.log(`Demo workspace reset (${db.driver.label}). Live accounts were not touched.`); return db.close(); })
        .catch((e) => { console.error('Seeding failed:', e.message); process.exit(1); });
}

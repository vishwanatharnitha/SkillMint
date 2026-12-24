const db = require('../db');
const { STATUS, FLOW, canMove, HIRED } = require('../domain/workflow');
const { matchGig, forEmployer } = require('../domain/matching');
const { sqlNow, istDate, addDays } = require('../domain/time');
const { ApiError, bad, notFound, forbidden, v } = require('./http');
const { parse, marks, loadStudents, loadGig, combineTeam, notify, recordEvidence, isBlocked } = require('./store');
const { reach, afterPayment } = require('./mission');

const label = (s) => STATUS[s].label;
const PAYMENT_DAYS = 3;

/* Applications the student owns, or is part of through an accepted team place. */
async function myApplications(userId) {
    const rows = await db.all(`SELECT a.id, a.gig_id, a.team_id, a.status, a.match_score, a.created_at, a.updated_at, g.title, g.category, g.payment, g.deadline, e.org_name, t.name AS team_name
        FROM applications a JOIN gigs g ON g.id = a.gig_id JOIN employer_profiles e ON e.user_id = g.employer_id LEFT JOIN teams t ON t.id = a.team_id
        WHERE a.student_id = ? OR a.team_id IN (SELECT team_id FROM team_members WHERE user_id = ? AND status = 'accepted')
        ORDER BY a.updated_at DESC, a.id DESC`, [userId, userId]);
    return rows.map((r) => ({ ...r, statusLabel: label(r.status) }));
}

const teamOf = (teamId) => db.all("SELECT m.*, u.full_name FROM team_members m JOIN users u ON u.id = m.user_id WHERE m.team_id = ? AND m.status = 'accepted' ORDER BY m.id", [teamId]);

/* Load an application and work out what this viewer is to it. */
async function access(id, user) {
    const app = await db.get('SELECT * FROM applications WHERE id = ?', [id]);
    if (!app) throw notFound('Application');
    const gig = await loadGig(app.gig_id);
    const team = app.team_id ? await teamOf(app.team_id) : [];
    let viewer = null;
    if (gig.employer_id === user.id) viewer = 'employer';
    else if (app.student_id === user.id) viewer = 'student';
    else if (team.some((m) => m.user_id === user.id)) viewer = 'member';
    else if (user.account_type === 'admin' && user.workspace === gig.workspace) viewer = 'admin';
    // Outsiders get the same answer as for an id that does not exist.
    if (!viewer) throw notFound('Application');
    return { app, gig, team, viewer };
}

async function candidateFor(app, gig, team) {
    const members = await loadStudents(team.length ? team.map((m) => m.user_id) : [app.student_id]);
    const student = team.length ? combineTeam(members) : members[0];
    // The gig may be closed by now. The employer still needs a fair comparison.
    const match = matchGig(student, { ...gig, status: 'open', deadline: gig.deadline && gig.deadline < istDate() ? null : gig.deadline });
    return { members, student, match };
}

/* What an employer sees: skills and proof. College, age and city stay hidden. */
function evaluationView(app, gig, { members, student, match }, team) {
    const attached = new Set(parse(app.evidence_ids, []));
    const needed = new Set(gig.requirements.map((r) => r.skill_id));
    const hired = HIRED.includes(app.status);
    const evidence = members.flatMap((m) => m.evidence.map((e) => ({ ...e, owner: m.shortName }))).filter((e) => e.visible || attached.has(e.id))
        .map((e) => ({ ...e, attached: attached.has(e.id), relevant: needed.has(e.skill_id) }))
        .sort((a, b) => b.attached - a.attached || b.relevant - a.relevant || b.strength - a.strength);
    return {
        id: app.id, status: app.status, statusLabel: label(app.status), createdAt: app.created_at, intro: app.intro, availabilityNote: app.availability_note, rating: app.rating, feedback: app.feedback,
        student: { id: app.student_id, name: hired ? student.name : student.shortName, headline: student.profile.headline, completedGigs: student.completedGigs, portfolio: student.profile.portfolio_url, skills: student.skills.map((s) => ({ id: s.skill_id, name: s.name, proficiency: s.proficiency })) },
        team: team.map((m) => ({ id: m.user_id, name: members.find((x) => x.id === m.user_id)?.shortName, skill_id: m.skill_id, responsibility: m.responsibility, share: m.share })),
        match: { score: match.score, coverage: match.coverage, breakdown: forEmployer(match), skills: match.skills, fits: match.schedule.fits },
        evidence, proof: match.breakdown.find((b) => b.key === 'evidence').points,
        actions: FLOW.employer[app.status] || [],
    };
}

async function detail(id, user) {
    const ctx = await access(id, user);
    const { app, gig, team, viewer } = ctx;
    const [history, submissions, payments] = await Promise.all([
        db.all('SELECT * FROM application_history WHERE application_id = ? ORDER BY id', [id]),
        db.all('SELECT w.*, f.name AS file_name FROM work_submissions w LEFT JOIN files f ON f.id = w.file_id WHERE w.application_id = ? ORDER BY w.version DESC', [id]),
        db.all('SELECT * FROM simulated_payments WHERE application_id = ?', [id]),
    ]);
    // The employer sees where to pay only while a payment is waiting to be recorded.
    if (viewer === 'employer') for (const p of payments.filter((x) => x.status === 'pending')) {
        // Two plain queries: TiDB does not allow a subquery in a join condition.
        const who = await db.get('SELECT full_name AS student FROM users WHERE id = ?', [p.student_id]);
        const method = await db.get('SELECT method, holder_name, provider, ending FROM payout_methods WHERE user_id = ? ORDER BY id DESC LIMIT 1', [p.student_id]);
        p.payTo = who && { ...who, method: null, holder_name: null, provider: null, ending: null, ...method };
    }
    const candidate = await candidateFor(app, gig, team);
    const out = {
        id: app.id, viewer, status: app.status, statusLabel: label(app.status), meaning: STATUS[app.status], createdAt: app.created_at, updatedAt: app.updated_at,
        intro: app.intro, availabilityNote: app.availability_note, teamId: app.team_id, rating: app.rating, feedback: app.feedback, gig,
        history: history.map((h) => ({ ...h, label: label(h.to_status) })), submissions,
        payments: viewer === 'member' ? payments.filter((p) => p.student_id === user.id) : payments,
        actions: FLOW[viewer]?.[app.status] || [],
    };
    if (viewer === 'employer' || viewer === 'admin') out.candidate = evaluationView(app, gig, candidate, team);
    else {
        const ids = new Set(parse(app.evidence_ids, []));
        out.attached = candidate.members.flatMap((m) => m.evidence).filter((e) => ids.has(e.id));
        out.match = candidate.match;
    }
    return out;
}

async function apply(user, body) {
    const gig = await loadGig(v.id(body.gigId, 'Gig'));
    if (!gig || gig.workspace !== user.workspace) throw notFound('Gig');
    const intro = v.text(body.intro, 'Introduction', { min: 20, max: 600 });
    const availabilityNote = v.text(body.availabilityNote, 'Availability', { max: 300 });
    if (body.confirmAvailability !== true) throw bad('Confirm that you can finish this before the deadline.');
    if (await isBlocked(user.id, gig.employer_id)) throw forbidden('You cannot apply to this employer.');

    let team = [];
    let members;
    if (gig.gig_type === 'team') {
        if (!body.teamId) throw bad('This is a team gig. Create or join a team first.');
        const t = await db.get('SELECT * FROM teams WHERE id = ? AND gig_id = ? AND lead_id = ?', [v.id(body.teamId, 'Team'), gig.id, user.id]);
        if (!t) throw forbidden('Only the team lead can apply.');
        team = await teamOf(t.id);
        if (team.length < 2) throw bad('At least two people need to accept before the team can apply.');
        if (team.some((m) => !m.agreed)) throw bad('Every member needs to agree to the plan first.');
        if (team.reduce((n, m) => n + m.share, 0) !== 100) throw bad('Earnings shares must add up to 100%.');
        members = await loadStudents(team.map((m) => m.user_id));
        const clash = await db.get(`SELECT a.id FROM applications a JOIN team_members m ON m.team_id = a.team_id AND m.status = 'accepted' WHERE a.gig_id = ? AND m.user_id IN (${marks(team)})`, [gig.id, ...team.map((m) => m.user_id)]);
        if (clash) throw new ApiError(409, 'Someone in this team has already applied for this gig.');
    } else {
        if (body.teamId) throw bad('This gig is for individual students.');
        members = await loadStudents([user.id]);
    }
    const student = team.length ? combineTeam(members) : members[0];
    const match = matchGig(student, gig);
    if (!match.eligible) throw new ApiError(422, match.blockers[0].text, { blockers: match.blockers });
    if (gig.risk.level === 'high' && body.acceptRisk !== true) throw new ApiError(422, 'This listing has serious warning signs. Review Trust Radar before you apply.');

    const allowed = new Set(members.flatMap((m) => m.evidence.map((e) => e.id)));
    const evidenceIds = [...new Set(v.list(body.evidenceIds, 'Evidence', { max: 12 }))].filter((x) => allowed.has(x));
    const now = sqlNow();
    try {
        return await db.tx(async () => {
            const id = await db.insert('applications', { gig_id: gig.id, student_id: user.id, team_id: team.length ? body.teamId : null, intro, availability_note: availabilityNote, evidence_ids: JSON.stringify(evidenceIds), status: 'applied', match_score: match.score, created_at: now, updated_at: now });
            await db.insert('application_history', { application_id: id, from_status: null, to_status: 'applied', actor_id: user.id, actor_role: 'student', note: null, created_at: now });
            await notify(gig.employer_id, 'application', `New application for ${gig.title}`, `${student.shortName} applied${evidenceIds.length ? ` with ${evidenceIds.length} piece${evidenceIds.length === 1 ? '' : 's'} of evidence` : ''}.`, `/employer/gigs/${gig.id}?applicant=${id}`);
            for (const m of members) await reach(m.id, 'first_application');
            return id;
        });
    } catch (e) {
        if (db.isDuplicate(e)) throw new ApiError(409, 'You have already applied for this gig.');
        throw e;
    }
}

/* Compare-and-set, so two people acting at once cannot both succeed. */
async function setStatus(app, to, actor, role, note) {
    if (!canMove(role, app.status, to)) throw new ApiError(409, `This cannot move from “${label(app.status)}” to “${label(to)}”.`);
    const now = sqlNow();
    const { changes } = await db.run('UPDATE applications SET status = ?, updated_at = ? WHERE id = ? AND status = ?', [to, now, app.id, app.status]);
    if (!changes) throw new ApiError(409, 'This application was just updated. Refresh to see the latest status.');
    await db.insert('application_history', { application_id: app.id, from_status: app.status, to_status: to, actor_id: actor, actor_role: role, note: note || null, created_at: now });
    app.status = to;
}

function splitAmount(total, team) {
    const parts = team.map((m) => ({ userId: m.user_id, amount: Math.floor((total * m.share) / 100) }));
    parts[0].amount += total - parts.reduce((n, p) => n + p.amount, 0); // rounding goes to the lead
    return parts;
}

async function move(id, user, body) {
    const to = v.oneOf(body.to, 'Status', Object.keys(STATUS));
    const note = v.text(body.note, 'Note', { max: 1000 });
    const { app, gig, team, viewer } = await access(id, user);
    if (!['employer', 'student'].includes(viewer)) throw forbidden('Only the employer or the applicant can update this.');
    if (to === 'submitted') throw bad('Submit your work to move to this step.');
    if (to === 'revision_requested' && (!note || note.length < 10)) throw bad('Tell the student what to change, in at least 10 characters.');
    const people = team.length ? team.map((m) => m.user_id) : [app.student_id];
    const tell = async (title, text) => { for (const p of people) await notify(p, 'status', title, text, `/applications/${app.id}`); };

    const from = app.status;
    await db.tx(async () => {
        await setStatus(app, to, user.id, viewer, note);
        if (to === 'under_review') await tell(`${gig.title}: under review`, 'The employer is looking at your skill evidence.');
        if (to === 'shortlisted') await tell(`You are shortlisted for ${gig.title}`, note || 'You can now message the employer.');
        if (to === 'rejected') await tell(`${gig.title}: not selected`, note || 'Open it to see what would help next time.');
        if (to === 'selected') {
            // Claim a place by moving the gig row, then check nobody overfilled it.
            await db.run('UPDATE gigs SET positions = positions WHERE id = ?', [gig.id]);
            const taken = Number((await db.get(`SELECT COUNT(*) AS n FROM applications WHERE gig_id = ? AND status IN (${marks(HIRED)})`, [gig.id, ...HIRED])).n);
            if (taken > gig.positions) throw new ApiError(409, 'Every place on this gig is already filled.');
            if (taken === gig.positions) await db.run("UPDATE gigs SET status = 'filled' WHERE id = ? AND status = 'open'", [gig.id]);
            for (const p of people) await reach(p, 'first_selection');
            await tell(`You were selected for ${gig.title}`, note || `Agreed payment: ₹${gig.payment} (simulated).`);
        }
        if (to === 'in_progress') await notify(gig.employer_id, 'status', `Work has started on ${gig.title}`, null, `/employer/gigs/${gig.id}?applicant=${app.id}`);
        if (to === 'withdrawn') {
            if (from === 'selected') await db.run("UPDATE gigs SET status = 'open' WHERE id = ? AND status = 'filled'", [gig.id]);
            await notify(gig.employer_id, 'status', `An applicant withdrew from ${gig.title}`, null, `/employer/gigs/${gig.id}`);
        }
        if (to === 'revision_requested' || to === 'approved') {
            await db.run("UPDATE work_submissions SET status = ?, feedback = ?, reviewed_at = ? WHERE application_id = ? AND status = 'submitted'", [to, note, sqlNow(), app.id]);
        }
        if (to === 'revision_requested') await tell(`Changes requested on ${gig.title}`, note);
        if (to === 'approved') {
            const rating = v.int(body.rating, 'Rating', { min: 1, max: 5, fallback: null });
            await db.run('UPDATE applications SET rating = ?, feedback = ? WHERE id = ?', [rating, note, app.id]);
            const expected = addDays(istDate(), PAYMENT_DAYS);
            const shares = team.length ? splitAmount(gig.payment, team) : [{ userId: app.student_id, amount: gig.payment }];
            for (const s of shares) await db.insert('simulated_payments', { application_id: app.id, student_id: s.userId, amount: s.amount, status: 'pending', expected_date: expected, created_at: sqlNow() });
            for (const p of people) {
                const skills = team.length ? [team.find((m) => m.user_id === p).skill_id] : gig.requirements.map((r) => r.skill_id);
                for (const skill of skills) await recordEvidence({ user_id: p, skill_id: skill, kind: 'gig', title: `Completed: ${gig.title}`.slice(0, 190), detail: note || `Approved by ${gig.employer.name}.`, url: null, file_id: null, method: 'employer_approved', score: null, strength: 100, source_id: String(app.id), created_at: sqlNow() });
            }
            await setStatus(app, 'payment_pending', null, 'system', 'Simulated payment created.');
            await tell(`${gig.title} was approved`, `Simulated payment expected by ${expected}.`);
        }
        if (to === 'payment_received') {
            // Lock each student first, so two payments landing together are both counted.
            for (const p of [...people].sort((a, b) => a - b)) await db.run('UPDATE student_profiles SET onboarded = onboarded WHERE user_id = ?', [p]);
            await db.run("UPDATE simulated_payments SET status = 'received', received_at = ? WHERE application_id = ? AND status = 'pending'", [sqlNow(), app.id]);
            for (const p of people) await afterPayment(p);
            const paid = Number((await db.get("SELECT COUNT(*) AS n FROM applications WHERE gig_id = ? AND status = 'payment_received'", [gig.id])).n);
            if (paid >= gig.positions) await db.run("UPDATE gigs SET status = 'completed' WHERE id = ?", [gig.id]);
            await tell(`Payment recorded for ${gig.title}`, 'This is a simulated payment. No real money moved.');
        }
    });
    return detail(id, user);
}

async function submitWork(id, user, body) {
    const { app, gig, viewer } = await access(id, user);
    if (viewer !== 'student') throw forbidden(viewer === 'member' ? 'Your team lead submits the work.' : 'Only the student can submit work.');
    const text = v.text(body.body, 'Written answer', { max: 5000 });
    const link = v.url(body.link, 'Link');
    let fileId = null;
    if (body.fileId) {
        fileId = (await db.get('SELECT id FROM files WHERE id = ? AND owner_id = ?', [v.id(body.fileId, 'File'), user.id]))?.id;
        if (!fileId) throw notFound('File');
    }
    if (!text && !link && !fileId) throw bad('Add a written answer, a link or a file.');
    await db.tx(async () => {
        await setStatus(app, 'submitted', user.id, 'student', null);
        const last = await db.get('SELECT MAX(version) AS n FROM work_submissions WHERE application_id = ?', [app.id]);
        const version = Number(last.n || 0) + 1;
        await db.insert('work_submissions', { application_id: app.id, version, body: text, link, file_id: fileId, status: 'submitted', created_at: sqlNow() });
        await notify(gig.employer_id, 'work', `Work submitted for ${gig.title}`, `Version ${version} is ready to review.`, `/employer/gigs/${gig.id}?applicant=${app.id}`);
    });
    return detail(id, user);
}

async function applicantsFor(gig) {
    const apps = await db.all("SELECT * FROM applications WHERE gig_id = ? AND status <> 'withdrawn' ORDER BY id", [gig.id]);
    const out = [];
    for (const app of apps) {
        const team = app.team_id ? await teamOf(app.team_id) : [];
        out.push(evaluationView(app, gig, await candidateFor(app, gig, team), team));
    }
    // Demonstrated evidence for this gig comes first, then overall match.
    return out.sort((a, b) => b.proof - a.proof || b.match.score - a.match.score || a.id - b.id);
}

module.exports = { myApplications, access, detail, apply, move, submitWork, applicantsFor };

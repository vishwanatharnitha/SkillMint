/* Team-Up Gigs: opt-in teams with complementary skills and an agreed split. */
const express = require('express');
const db = require('../db');
const { role } = require('../middleware/auth');
const { ApiError, bad, forbidden, notFound, v } = require('../services/http');
const { andList, skillById, skillName } = require('../domain/catalog');
const { sqlNow } = require('../domain/time');
const { loadGig, loadStudents, marks, notify, isBlocked } = require('../services/store');

const router = express.Router();
router.use(role('student'));

async function member(teamId, userId, statuses = ['accepted']) {
    const m = await db.get('SELECT * FROM team_members WHERE team_id = ? AND user_id = ?', [teamId, userId]);
    if (!m || !statuses.includes(m.status)) throw notFound('Team');
    return m;
}
const applicationOf = (teamId) => db.get('SELECT id, status FROM applications WHERE team_id = ?', [teamId]);
async function editable(req) {
    const team = await db.get('SELECT * FROM teams WHERE id = ?', [v.id(req.params.id)]);
    if (!team) throw notFound('Team');
    await member(team.id, req.user.id);
    if (team.lead_id !== req.user.id) throw forbidden('Only the team lead can change the plan.');
    if (await applicationOf(team.id)) throw new ApiError(409, 'The team has applied, so the plan is locked.');
    return team;
}

async function view(teamId, userId) {
    const me = await member(teamId, userId, ['accepted', 'invited']);
    const team = await db.get('SELECT * FROM teams WHERE id = ?', [teamId]);
    const gig = await loadGig(team.gig_id);
    const rows = await db.all("SELECT * FROM team_members WHERE team_id = ? AND status IN ('accepted', 'invited') ORDER BY id", [teamId]);
    const people = await loadStudents(rows.map((r) => r.user_id));
    const members = rows.map((r) => { const s = people.find((p) => p.id === r.user_id); return { userId: r.user_id, name: s.shortName, isLead: r.user_id === team.lead_id, isMe: r.user_id === userId, skill_id: r.skill_id, skill: skillName(r.skill_id), responsibility: r.responsibility, share: r.share, status: r.status, agreed: Boolean(r.agreed), evidence: s.evidence.filter((e) => e.visible && e.skill_id === r.skill_id).slice(0, 2) }; });
    const accepted = rows.filter((r) => r.status === 'accepted');
    const has = new Set(people.filter((p) => accepted.some((a) => a.user_id === p.id)).flatMap((p) => p.skills.map((s) => s.skill_id)));
    const coverage = gig.requirements.map((r) => ({ ...r, covered: has.has(r.skill_id) }));
    const shares = members.filter((m) => m.status === 'accepted').reduce((n, m) => n + m.share, 0);
    const joined = me.status === 'accepted';
    const todo = [];
    if (accepted.length < 2) todo.push('At least one more person needs to accept.');
    if (coverage.some((c) => !c.covered)) todo.push(`Find someone with ${andList(coverage.filter((c) => !c.covered).map((c) => c.name))}.`);
    if (shares !== 100) todo.push(`Shares add up to ${shares}%. They need to reach 100%.`);
    if (accepted.some((a) => !a.agreed)) todo.push('Every member needs to agree to the plan.');
    return {
        id: team.id, name: team.name, isLead: team.lead_id === userId, myStatus: me.status, myAgreed: Boolean(me.agreed), gig, members, coverage, shares, todo, ready: todo.length === 0,
        application: await applicationOf(teamId) || null,
        // Tasks and chat open only after someone accepts.
        tasks: joined ? await db.all('SELECT * FROM team_tasks WHERE team_id = ? ORDER BY id', [teamId]) : [],
        messages: joined ? (await db.all('SELECT m.id, m.sender_id, m.text, m.created_at, u.full_name FROM team_messages m JOIN users u ON u.id = m.sender_id WHERE m.team_id = ? ORDER BY m.id DESC LIMIT 100', [teamId])).reverse().map(({ full_name: n, ...m }) => ({ ...m, mine: m.sender_id === userId, sender: n.split(' ')[0] })) : [],
    };
}

router.get('/', async (req, res) => {
    const rows = await db.all("SELECT t.id, t.name, t.lead_id, m.status, g.title, g.payment, g.team_size, (SELECT COUNT(*) FROM team_members x WHERE x.team_id = t.id AND x.status = 'accepted') AS joined FROM team_members m JOIN teams t ON t.id = m.team_id JOIN gigs g ON g.id = t.gig_id WHERE m.user_id = ? AND m.status IN ('accepted', 'invited') ORDER BY t.id DESC", [req.user.id]);
    const p = await db.get('SELECT open_to_team FROM student_profiles WHERE user_id = ?', [req.user.id]);
    res.json({ teams: rows.map((r) => ({ ...r, joined: Number(r.joined), isLead: r.lead_id === req.user.id })), openToTeam: Boolean(p?.open_to_team) });
});

router.post('/', async (req, res) => {
    const gig = await loadGig(v.id(req.body.gigId, 'Gig'));
    if (!gig || gig.workspace !== req.user.workspace || gig.status !== 'open') throw notFound('Gig');
    if (gig.gig_type !== 'team') throw bad('This gig is for individual students.');
    const name = v.text(req.body.name, 'Team name', { min: 2, max: 60 });
    const [me] = await loadStudents([req.user.id]);
    const skill = gig.requirements.find((r) => me.skills.some((s) => s.skill_id === r.skill_id));
    if (!skill) throw new ApiError(422, 'You need at least one of the required skills to start this team.');
    try {
        const id = await db.tx(async () => {
            const teamId = await db.insert('teams', { gig_id: gig.id, lead_id: req.user.id, name, created_at: sqlNow() });
            await db.insert('team_members', { team_id: teamId, user_id: req.user.id, skill_id: skill.skill_id, responsibility: skill.name, share: 100, status: 'accepted', agreed: 1 });
            for (const d of gig.deliverables) await db.insert('team_tasks', { team_id: teamId, title: d, created_at: sqlNow() });
            return teamId;
        });
        res.status(201).json(await view(id, req.user.id));
    } catch (e) {
        if (db.isDuplicate(e)) throw new ApiError(409, 'You already lead a team for this gig.');
        throw e;
    }
});

router.get('/:id', async (req, res) => res.json(await view(v.id(req.params.id), req.user.id)));

/* Only students who turned on "open to teams" are ever suggested. */
router.get('/:id/suggestions', async (req, res) => {
    const team = await view(v.id(req.params.id), req.user.id);
    if (team.myStatus !== 'accepted') throw notFound('Team');
    const open = team.coverage.filter((c) => !c.covered).map((c) => c.skill_id);
    if (!open.length) return res.json([]);
    const taken = team.members.map((m) => m.userId);
    const rows = await db.all(`SELECT DISTINCT u.id FROM users u JOIN student_profiles p ON p.user_id = u.id JOIN student_skills s ON s.user_id = u.id WHERE u.workspace = ? AND u.suspended = 0 AND p.open_to_team = 1 AND p.onboarded = 1 AND s.skill_id IN (${marks(open)}) AND u.id NOT IN (${marks(taken)}) AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = u.id AND b.blocked_id = ?) OR (b.blocker_id = ? AND b.blocked_id = u.id)) ORDER BY u.id LIMIT 30`, [req.user.workspace, ...open, ...taken, req.user.id, req.user.id]);
    const people = (await loadStudents(rows.map((r) => r.id))).map((s) => {
        const brings = open.filter((k) => s.skills.some((x) => x.skill_id === k));
        const proof = s.evidence.filter((e) => e.visible && brings.includes(e.skill_id));
        return { id: s.id, name: s.shortName, headline: s.profile.headline, brings: brings.map((k) => ({ id: k, name: skillName(k) })), evidence: proof.slice(0, 2), reason: `Brings ${andList(brings.map(skillName))}, which your team is missing${proof.length ? ', with evidence' : ''}.`, rank: brings.length * 100 + (proof[0]?.strength || 0) };
    }).sort((a, b) => b.rank - a.rank || a.id - b.id);
    return res.json(people);
});

router.post('/:id/invite', async (req, res) => {
    const team = await editable(req);
    const gig = await loadGig(team.gig_id);
    const userId = v.id(req.body.userId, 'Student');
    if (!gig.requirements.some((r) => r.skill_id === req.body.skillId)) throw bad('Choose a skill this gig needs.');
    const target = await db.get('SELECT u.id FROM users u JOIN student_profiles p ON p.user_id = u.id WHERE u.id = ? AND u.workspace = ? AND u.suspended = 0 AND p.open_to_team = 1', [userId, req.user.workspace]);
    if (!target || await isBlocked(req.user.id, userId)) throw forbidden('This student is not open to team invitations.');
    const current = await db.all("SELECT * FROM team_members WHERE team_id = ? AND status IN ('accepted', 'invited')", [team.id]);
    if (current.some((m) => m.user_id === userId)) throw new ApiError(409, 'This student is already in the team or invited.');
    if (current.length >= gig.team_size) throw new ApiError(409, `This gig is for a team of ${gig.team_size}.`);
    await db.tx(async () => {
        const row = { skill_id: req.body.skillId, responsibility: v.text(req.body.responsibility, 'Responsibility', { max: 200 }) || skillName(req.body.skillId), status: 'invited', share: 0, agreed: 0 };
        const old = await db.get('SELECT id FROM team_members WHERE team_id = ? AND user_id = ?', [team.id, userId]);
        if (old) await db.update('team_members', row, 'id = ?', [old.id]);
        else await db.insert('team_members', { team_id: team.id, user_id: userId, ...row });
        await notify(userId, 'team', `Team invitation: ${team.name}`, `Join a team for ${gig.title}. You can accept or decline.`, `/teams/${team.id}`);
    });
    res.status(201).json(await view(team.id, req.user.id));
});

/* When the team changes, start from an even split and ask everyone to agree again. */
async function rebalance(teamId, leadId) {
    const rows = await db.all("SELECT * FROM team_members WHERE team_id = ? AND status = 'accepted' ORDER BY id", [teamId]);
    const base = Math.floor(100 / rows.length);
    for (const r of rows) await db.run('UPDATE team_members SET share = ?, agreed = 0 WHERE id = ?', [r.user_id === leadId ? 100 - base * (rows.length - 1) : base, r.id]);
}
router.post('/:id/respond', async (req, res) => {
    const id = v.id(req.params.id);
    const m = await member(id, req.user.id, ['invited']);
    const team = await db.get('SELECT * FROM teams WHERE id = ?', [id]);
    if (await applicationOf(id)) throw new ApiError(409, 'This team has already applied.');
    const accept = req.body.accept === true;
    await db.tx(async () => {
        await db.run('UPDATE team_members SET status = ? WHERE id = ?', [accept ? 'accepted' : 'declined', m.id]);
        if (accept) await rebalance(id, team.lead_id);
        await notify(team.lead_id, 'team', `${(req.user.full_name || 'A student').split(' ')[0]} ${accept ? 'joined' : 'declined'} ${team.name}`, accept ? 'Review the split and agree together.' : null, `/teams/${id}`);
    });
    res.json(accept ? await view(id, req.user.id) : { ok: true });
});
router.put('/:id/plan', async (req, res) => {
    const team = await editable(req);
    const rows = await db.all("SELECT * FROM team_members WHERE team_id = ? AND status = 'accepted'", [team.id]);
    const plan = v.list(req.body.members, 'Members', { max: 6 }).map((m) => ({ userId: v.id(m?.userId, 'Member'), share: v.int(m.share, 'Share', { min: 1, max: 100 }), responsibility: v.text(m.responsibility, 'Responsibility', { min: 2, max: 200 }), skillId: m.skillId }));
    if (plan.length !== rows.length || rows.some((r) => !plan.some((p) => p.userId === r.user_id))) throw bad('The plan must include every member once.');
    if (plan.some((p) => p.skillId && !skillById[p.skillId])) throw bad('One of the skills is not recognised.');
    if (plan.reduce((n, p) => n + p.share, 0) !== 100) throw bad('Earnings shares must add up to 100%.');
    await db.tx(async () => {
        for (const p of plan) {
            await db.run('UPDATE team_members SET share = ?, responsibility = ?, agreed = ? WHERE team_id = ? AND user_id = ?', [p.share, p.responsibility, p.userId === req.user.id, team.id, p.userId]);
            if (p.userId !== req.user.id) await notify(p.userId, 'team', `Plan updated for ${team.name}`, `Your share is now ${p.share}%. Please agree or discuss.`, `/teams/${team.id}`);
        }
    });
    res.json(await view(team.id, req.user.id));
});
router.post('/:id/agree', async (req, res) => {
    const id = v.id(req.params.id);
    await member(id, req.user.id);
    await db.run('UPDATE team_members SET agreed = 1 WHERE team_id = ? AND user_id = ?', [id, req.user.id]);
    res.json(await view(id, req.user.id));
});
router.post('/:id/leave', async (req, res) => {
    const id = v.id(req.params.id);
    const team = await db.get('SELECT * FROM teams WHERE id = ?', [id]);
    await member(id, req.user.id, ['accepted']);
    if (await applicationOf(id)) throw new ApiError(409, 'The team has applied. Talk to your team lead about withdrawing.');
    await db.tx(async () => {
        if (team.lead_id === req.user.id) { await db.run('DELETE FROM teams WHERE id = ?', [id]); return; }
        await db.run("UPDATE team_members SET status = 'left', agreed = 0, share = 0 WHERE team_id = ? AND user_id = ?", [id, req.user.id]);
        await rebalance(id, team.lead_id);
    });
    res.json({ ok: true });
});

router.post('/:id/tasks', async (req, res) => {
    const id = v.id(req.params.id);
    await member(id, req.user.id);
    await db.insert('team_tasks', { team_id: id, title: v.text(req.body.title, 'Task', { min: 2, max: 200 }), created_at: sqlNow() });
    res.status(201).json(await view(id, req.user.id));
});
router.patch('/:id/tasks/:taskId', async (req, res) => {
    const id = v.id(req.params.id);
    await member(id, req.user.id);
    const set = {};
    if (req.body.done !== undefined) set.done = v.flag(req.body.done);
    if (req.body.assigneeId !== undefined) {
        set.assignee_id = req.body.assigneeId ? v.id(req.body.assigneeId, 'Member') : null;
        if (set.assignee_id) await member(id, set.assignee_id);
    }
    if (!Object.keys(set).length) throw bad('Nothing to update.');
    if (!await db.update('team_tasks', set, 'id = ? AND team_id = ?', [v.id(req.params.taskId), id])) throw notFound('Task');
    res.json(await view(id, req.user.id));
});
router.post('/:id/messages', async (req, res) => {
    const id = v.id(req.params.id);
    await member(id, req.user.id);
    await db.insert('team_messages', { team_id: id, sender_id: req.user.id, text: v.text(req.body.text, 'Message', { min: 1, max: 2000 }), created_at: sqlNow() });
    res.status(201).json(await view(id, req.user.id));
});
module.exports = router;

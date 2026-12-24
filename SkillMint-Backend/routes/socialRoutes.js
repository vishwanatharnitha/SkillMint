/* Messages (extends the original SkillSwap table), notifications, reports, blocks and files. */
const express = require('express');
const db = require('../db');
const { auth } = require('../middleware/auth');
const { ApiError, bad, forbidden, notFound, v } = require('../services/http');
const { shortName, marks, isBlocked } = require('../services/store');
const { HIRED } = require('../domain/workflow');
const { sqlNow } = require('../domain/time');

const router = express.Router();
router.use(auth);

/* --- Messages: only between people with a real working relationship --- */
const CAN_TALK = ['shortlisted', ...HIRED];
async function contacts(userId) {
    const list = marks(CAN_TALK);
    const rows = await db.all(`SELECT g.employer_id AS id, e.org_name AS name, g.title AS context FROM applications a JOIN gigs g ON g.id = a.gig_id JOIN employer_profiles e ON e.user_id = g.employer_id WHERE a.student_id = ? AND a.status IN (${list})
        UNION SELECT a.student_id AS id, u.full_name AS name, g.title AS context FROM applications a JOIN gigs g ON g.id = a.gig_id JOIN users u ON u.id = a.student_id WHERE g.employer_id = ? AND a.status IN (${list})
        UNION SELECT m2.user_id AS id, u.full_name AS name, t.name AS context FROM team_members m1 JOIN team_members m2 ON m2.team_id = m1.team_id AND m2.user_id <> m1.user_id JOIN teams t ON t.id = m1.team_id JOIN users u ON u.id = m2.user_id WHERE m1.user_id = ? AND m1.status = 'accepted' AND m2.status = 'accepted'`,
    [userId, ...CAN_TALK, userId, ...CAN_TALK, userId]);
    const orgs = new Set((await db.all('SELECT user_id FROM employer_profiles')).map((r) => r.user_id));
    const map = new Map();
    for (const r of rows) if (!map.has(r.id)) map.set(r.id, { id: r.id, name: orgs.has(r.id) ? r.name : shortName(r.name), context: r.context });
    return map;
}
router.get('/messages', async (req, res) => {
    const people = await contacts(req.user.id);
    const recent = await db.all('SELECT * FROM messages WHERE sender_id = ? OR receiver_id = ? ORDER BY id DESC LIMIT 500', [req.user.id, req.user.id]);
    const blocked = new Set((await db.all('SELECT blocked_id FROM blocks WHERE blocker_id = ?', [req.user.id])).map((b) => b.blocked_id));
    const out = [...people.values()].map((p) => {
        const mine = recent.filter((m) => m.sender_id === p.id || m.receiver_id === p.id);
        return { ...p, blocked: blocked.has(p.id), last: mine[0] ? { text: mine[0].text, at: mine[0].created_at, id: mine[0].id } : null, unread: mine.filter((m) => m.receiver_id === req.user.id && !m.is_read).length };
    });
    res.json(out.sort((a, b) => (b.last?.id || 0) - (a.last?.id || 0)));
});
router.get('/messages/:userId', async (req, res) => {
    const other = v.id(req.params.userId);
    if (!(await contacts(req.user.id)).has(other)) throw notFound('Conversation');
    const rows = await db.all('SELECT * FROM messages WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?) ORDER BY id DESC LIMIT 200', [req.user.id, other, other, req.user.id]);
    await db.run('UPDATE messages SET is_read = 1 WHERE sender_id = ? AND receiver_id = ? AND is_read = 0', [other, req.user.id]);
    res.json(rows.reverse().map((m) => ({ id: m.id, text: m.text, at: m.created_at, mine: m.sender_id === req.user.id })));
});
router.post('/messages/:userId', async (req, res) => {
    const other = v.id(req.params.userId);
    const text = v.text(req.body.text, 'Message', { min: 1, max: 2000 });
    if (!(await contacts(req.user.id)).has(other)) throw forbidden('Messaging opens once an application is shortlisted.');
    if (await isBlocked(req.user.id, other)) throw forbidden('Messages between you are blocked.');
    const at = sqlNow();
    const id = await db.insert('messages', { sender_id: req.user.id, receiver_id: other, text, created_at: at });
    res.status(201).json({ id, text, at, mine: true });
});

/* --- Notifications --- */
router.get('/notifications', async (req, res) => res.json(await db.all('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50', [req.user.id])));
router.post('/notifications/read', async (req, res) => {
    if (req.body.id) await db.run('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND id = ?', [req.user.id, v.id(req.body.id)]);
    else await db.run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.user.id]);
    res.json({ ok: true });
});

/* --- Reports and blocks --- */
const REASONS = ['Asks for money', 'Misleading payment', 'Asks for personal information', 'Unclear or fake listing', 'Harassment or inappropriate content', 'Payment or work dispute', 'Something else'];
router.get('/reports', async (req, res) => res.json({ reasons: REASONS, reports: await db.all('SELECT id, target_type, target_id, reason, details, status, resolution, created_at FROM reports WHERE reporter_id = ? ORDER BY id DESC', [req.user.id]) }));
router.post('/reports', async (req, res) => {
    const type = v.oneOf(req.body.targetType, 'Report type', ['gig', 'user', 'application']);
    const id = v.id(req.body.targetId, 'Report target');
    const target = {
        gig: () => db.get('SELECT id FROM gigs WHERE id = ? AND workspace = ?', [id, req.user.workspace]),
        user: () => db.get('SELECT id FROM users WHERE id = ? AND workspace = ? AND id <> ?', [id, req.user.workspace, req.user.id]),
        application: () => db.get("SELECT a.id FROM applications a JOIN gigs g ON g.id = a.gig_id WHERE a.id = ? AND (a.student_id = ? OR g.employer_id = ? OR a.team_id IN (SELECT team_id FROM team_members WHERE user_id = ? AND status = 'accepted'))", [id, req.user.id, req.user.id, req.user.id]),
    };
    if (!await target[type]()) throw notFound('The item you are reporting was');
    try {
        await db.insert('reports', { reporter_id: req.user.id, workspace: req.user.workspace, target_type: type, target_id: id, reason: v.oneOf(req.body.reason, 'Reason', REASONS), details: v.text(req.body.details, 'Details', { max: 1000 }), created_at: sqlNow() });
    } catch (e) {
        if (db.isDuplicate(e)) throw new ApiError(409, 'You have already reported this. An admin will review it.');
        throw e;
    }
    res.status(201).json({ ok: true });
});
router.get('/blocks', async (req, res) => {
    const rows = await db.all('SELECT b.blocked_id AS id, u.full_name, e.org_name FROM blocks b JOIN users u ON u.id = b.blocked_id LEFT JOIN employer_profiles e ON e.user_id = u.id WHERE b.blocker_id = ?', [req.user.id]);
    res.json(rows.map((r) => ({ id: r.id, name: r.org_name || shortName(r.full_name) })));
});
router.post('/blocks', async (req, res) => {
    const id = v.id(req.body.userId, 'User');
    if (id === req.user.id) throw bad('You cannot block yourself.');
    if (!await db.get('SELECT id FROM users WHERE id = ? AND workspace = ?', [id, req.user.workspace])) throw notFound('User');
    await db.insert('blocks', { blocker_id: req.user.id, blocked_id: id }).catch((e) => { if (!db.isDuplicate(e)) throw e; });
    res.status(201).json({ ok: true });
});
router.delete('/blocks/:id', async (req, res) => {
    await db.run('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?', [req.user.id, v.id(req.params.id)]);
    res.json({ ok: true });
});

/* --- Files: type is checked from the content, not only the name --- */
const MAX_FILE = 3 * 1024 * 1024;
const starts = (buf, ...bytes) => bytes.every((b, i) => buf[i] === b);
const isText = (buf) => !buf.includes(0);
const ZIP = (b) => starts(b, 0x50, 0x4b, 3, 4);
const TYPES = {
    png: ['image/png', (b) => starts(b, 0x89, 0x50, 0x4e, 0x47)], jpg: ['image/jpeg', (b) => starts(b, 0xff, 0xd8, 0xff)], jpeg: ['image/jpeg', (b) => starts(b, 0xff, 0xd8, 0xff)],
    webp: ['image/webp', (b) => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'], pdf: ['application/pdf', (b) => b.toString('latin1', 0, 5) === '%PDF-'],
    txt: ['text/plain', isText], csv: ['text/csv', isText],
    docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', ZIP], xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ZIP], pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation', ZIP],
};
router.post('/files', express.raw({ type: 'application/octet-stream', limit: MAX_FILE }), async (req, res) => {
    const name = v.text(req.query.name, 'File name', { min: 3, max: 180 }).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_');
    const type = TYPES[name.split('.').pop().toLowerCase()];
    if (!type) throw bad(`Use one of these file types: ${Object.keys(TYPES).join(', ')}.`);
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw bad('The file is empty.');
    if (!type[1](req.body)) throw bad('The file content does not match its type.');
    const used = await db.get('SELECT COUNT(*) AS n FROM files WHERE owner_id = ?', [req.user.id]);
    if (Number(used.n) >= 50) throw bad('You have reached the limit of 50 files.');
    const id = await db.insert('files', { owner_id: req.user.id, name, mime: type[0], size: req.body.length, data: req.body, created_at: sqlNow() });
    res.status(201).json({ id, name, size: req.body.length });
});
async function canRead(fileId, ownerId, user) {
    if (ownerId === user.id) return true;
    const uid = user.id;
    const work = await db.get("SELECT w.id FROM work_submissions w JOIN applications a ON a.id = w.application_id JOIN gigs g ON g.id = a.gig_id WHERE w.file_id = ? AND (g.employer_id = ? OR a.student_id = ? OR a.team_id IN (SELECT team_id FROM team_members WHERE user_id = ? AND status = 'accepted'))", [fileId, uid, uid, uid]);
    if (work) return true;
    return Boolean(await db.get("SELECT e.id FROM skill_evidence e JOIN applications a ON a.status <> 'withdrawn' JOIN gigs g ON g.id = a.gig_id WHERE e.file_id = ? AND e.visible = 1 AND g.employer_id = ? AND (a.student_id = e.user_id OR a.team_id IN (SELECT team_id FROM team_members WHERE user_id = e.user_id AND status = 'accepted'))", [fileId, uid]));
}
router.get('/files/:id', async (req, res) => {
    const f = await db.get('SELECT * FROM files WHERE id = ?', [v.id(req.params.id)]);
    if (!f || !await canRead(f.id, f.owner_id, req.user)) throw notFound('File');
    res.set({ 'Content-Type': f.mime, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, 'Cache-Control': 'private, no-store' });
    res.send(Buffer.from(f.data));
});
module.exports = router;

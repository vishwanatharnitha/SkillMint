const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../db');
const config = require('../config');
const { auth, signToken } = require('../middleware/auth');
const { ApiError, bad, v, rateLimit } = require('../services/http');
const { sqlNow } = require('../domain/time');
const { DEFAULT_AVAILABILITY } = require('../services/store');

const router = express.Router();
const limited = rateLimit({ windowMs: 10 * 60000, max: 60, message: 'Too many attempts. Please wait a few minutes.' });

async function describe(user) {
    const out = { id: user.id, name: user.full_name || user.username, email: user.email, accountType: user.account_type, workspace: user.workspace };
    if (user.account_type === 'student') out.onboarded = Boolean((await db.get('SELECT onboarded FROM student_profiles WHERE user_id = ?', [user.id]))?.onboarded);
    if (user.account_type === 'employer') {
        const e = await db.get('SELECT org_name, verification FROM employer_profiles WHERE user_id = ?', [user.id]);
        out.orgName = e?.org_name; out.verification = e?.verification;
    }
    out.unread = Number((await db.get('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND is_read = 0', [user.id])).n);
    out.unreadMessages = Number((await db.get('SELECT COUNT(*) AS n FROM messages WHERE receiver_id = ? AND is_read = 0', [user.id])).n);
    return out;
}

async function createUser({ fullName, email, hash, accountType, orgName, workspace }) {
    return db.tx(async () => {
        const id = await db.insert('users', {
            username: `${fullName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${crypto.randomBytes(3).toString('hex')}`,
            email, password: hash, full_name: fullName, account_type: accountType, workspace,
        });
        if (accountType === 'student') {
            await db.insert('student_profiles', { user_id: id, interests: '[]' });
            await db.insert('availability', { user_id: id, ...DEFAULT_AVAILABILITY, days: JSON.stringify(DEFAULT_AVAILABILITY.days) });
        } else if (accountType === 'employer') await db.insert('employer_profiles', { user_id: id, org_name: orgName });
        return id;
    });
}

router.post('/signup', limited, async (req, res) => {
    const b = { ...req.body, accountType: req.body.accountType ?? req.body.role, orgName: req.body.orgName ?? req.body.businessName };
    const fullName = v.text(b.fullName, 'Name', { min: 2, max: 80 });
    const email = v.text(b.email, 'Email', { min: 5, max: 200 }).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw bad('Enter a valid email address.');
    if (typeof b.password !== 'string' || b.password.length < 8) throw bad('Use a password with at least 8 characters.');
    if (Buffer.byteLength(b.password) > 72) throw bad('Use a password of 72 characters or fewer.');
    // Administrator accounts can never be created from the public form.
    const accountType = v.oneOf(b.accountType, 'Account type', ['student', 'employer']);
    const orgName = accountType === 'employer' ? v.text(b.orgName, 'Organisation name', { min: 2, max: 120 }) : null;
    const workspace = config.demoMode && b.workspace === 'demo' ? 'demo' : 'live';
    if (db.offline && workspace === 'live') throw new ApiError(503, 'The live workspace is unavailable right now. Choose the demo workspace, or try again later.');
    try {
        const id = await createUser({ fullName, email, hash: await bcrypt.hash(b.password, 10), accountType, orgName, workspace });
        const user = await db.get('SELECT * FROM users WHERE id = ?', [id]);
        res.status(201).json({ token: signToken(user), user: await describe(user) });
    } catch (e) {
        if (db.isDuplicate(e)) throw new ApiError(409, 'An account with this email already exists. Try logging in.');
        throw e;
    }
});

const DUMMY = bcrypt.hashSync('not-a-real-password', 10);
router.post('/login', limited, async (req, res) => {
    const email = v.text(req.body.email, 'Email', { min: 3, max: 200 }).toLowerCase();
    const password = v.text(req.body.password, 'Password', { min: 1, max: 200 });
    const user = await db.get('SELECT * FROM users WHERE email = ?', [email]);
    const ok = await bcrypt.compare(password, user?.password || DUMMY);
    if (!user || !ok) throw new ApiError(401, 'That email and password do not match.');
    if (user.suspended) throw new ApiError(403, 'This account is suspended.');
    if (db.offline && user.workspace !== 'demo') throw new ApiError(503, 'The live workspace is unavailable right now. Please try again later.');
    res.json({ token: signToken(user), user: await describe(user) });
});

router.post('/logout', auth, async (req, res) => {
    await db.run('DELETE FROM revoked_tokens WHERE expires_at < ?', [sqlNow()]);
    await db.insert('revoked_tokens', { jti: req.session.jti, expires_at: sqlNow(new Date(req.session.exp * 1000)) }).catch((e) => { if (!db.isDuplicate(e)) throw e; });
    res.json({ ok: true });
});
router.get('/me', auth, async (req, res) => res.json(await describe(req.user)));

module.exports = { router, createUser, describe };

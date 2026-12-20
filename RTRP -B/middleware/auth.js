const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const { ApiError, forbidden } = require('../services/http');

// A session belongs to one database: an offline demo session never opens a live account.
const place = () => (db.offline ? 'offline' : 'main');
const signToken = (user) => jwt.sign({ id: user.id, db: place() }, config.jwtSecret, { expiresIn: '12h', algorithm: 'HS256', jwtid: crypto.randomUUID() });

/* The user is reloaded on every request, so role changes and suspensions apply at once. */
async function auth(req, res, next) {
    const token = req.get('Authorization')?.replace(/^Bearer /, '');
    if (!token) throw new ApiError(401, 'Please log in to continue.');
    let session;
    const ended = () => new ApiError(401, 'Your session has ended. Please log in again.');
    try { session = (jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] })); } catch { throw ended(); }
    if (session.db !== place() || await db.get('SELECT jti FROM revoked_tokens WHERE jti = ?', [session.jti])) throw ended();
    const user = await db.get('SELECT id, username, full_name, email, account_type, workspace, suspended FROM users WHERE id = ?', [session.id]);
    if (!user) throw new ApiError(401, 'This account no longer exists. Please log in again.');
    if (user.suspended) throw forbidden('This account is suspended.');
    if (db.offline && user.workspace !== 'demo') throw ended();
    req.user = user;
    req.session = session;
    next();
}
const role = (...types) => [auth, (req, res, next) => next(types.includes(req.user.account_type) ? undefined : forbidden(`This is only available to ${types.join(' or ')} accounts.`))];

module.exports = { auth, role, signToken };

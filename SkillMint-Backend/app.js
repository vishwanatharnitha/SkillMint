const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const db = require('./db');
const { ApiError, rateLimit } = require('./services/http');
const { SKILLS, CATEGORIES, ACTIVITIES, FREQUENCY } = require('./domain/catalog');
const { WEIGHTS } = require('./domain/matching');
const { STATUS } = require('./domain/workflow');
const { ACCOUNTS, ensureDemo } = require('./db/seed');
const migrate = require('./db/migrate');

const app = express();
app.disable('x-powered-by');
if (config.production) app.set('trust proxy', 1);

app.use((req, res, next) => {
    res.set({
        'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    });
    next();
});
app.use('/api', cors({ origin: config.corsOrigins }), rateLimit({ windowMs: 60000, max: 600 }), (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
/* On hosts that start on demand, the first request prepares the database. */
app.use('/api', async (req, res, next) => {
    if (!app.locals.ready) return next();
    try { await app.locals.ready(); } catch (e) {
        // The health check and the offline demo have their own answer to an outage.
        if (!db.isUnavailable(e) || !(req.path === '/health' || req.get('X-Offline-Demo') === '1')) throw e;
    }
    return next();
});
app.use(express.json({ limit: '100kb' }));
app.use((req, res, next) => { req.body ??= {}; next(); });

app.get('/api/health', async (req, res) => {
    try { await db.get('SELECT 1 AS ok'); } catch (e) {
        if (!db.isUnavailable(e)) throw e;
        return res.status(503).json({ status: 'unavailable', database: db.usesMysql ? 'mysql' : 'sqlite', connected: false });
    }
    return res.json({ status: 'ok', database: db.driver.name, connected: true });
});
/* Optional demo while MySQL is down. It uses a separate local database, only for
 * visitors who pressed the button, and never opens a live account. */
app.use('/api', async (req, res, next) => {
    if (!config.demoMode || !db.usesMysql || req.get('X-Offline-Demo') !== '1') return next();
    try { await db.get('SELECT 1 AS ok'); return next(); } catch (e) { if (!db.isUnavailable(e)) throw e; }
    return db.withOfflineDemo(async () => { await migrate(); await ensureDemo(); }, next);
});
/* Alternative names for existing addresses, so each action has one implementation. */
const ALIASES = [
    ['post', '/auth/register', () => '/auth/signup'],
    ['get', '/skill-passport', () => '/student/passport'],
    ['get', '/challenges', () => '/student/challenges'],
    ['get', '/challenges/:id', (p) => `/student/challenges/${p.id}`],
    ['post', '/challenges/:id/submit', (p) => `/student/challenges/${p.id}/submit`],
    ['get', '/applications/my', () => '/applications'],
    ['post', '/applications/:id/submit-work', (p) => `/applications/${p.id}/submissions`],
];
for (const [method, from, to] of ALIASES) app[method](`/api${from}`, (req, res, next) => { req.url = `/api${to(Object.fromEntries(Object.entries(req.params).map(([k, x]) => [k, encodeURIComponent(x)])))}`; next(); });

app.get('/api/meta', async (req, res) => { await db.get('SELECT 1 AS ok'); res.json({
    skills: SKILLS, categories: CATEGORIES, activities: ACTIVITIES.map(({ id, label }) => ({ id, label })), frequency: FREQUENCY, weights: WEIGHTS, statuses: STATUS,
    demoMode: config.demoMode, demoAccounts: config.demoMode ? ACCOUNTS : [], database: db.driver, offlineDemo: db.offline,
}); });
app.use('/api/auth', require('./routes/authRoutes').router);
if (config.demoMode) app.use('/api/demo', require('./routes/demoRoutes'));
app.use(['/api/student', '/api/students'], require('./routes/studentRoutes'));
app.use('/api/gigs', require('./routes/gigRoutes'));
app.use('/api/applications', require('./routes/applicationRoutes'));
app.use('/api/employer', require('./routes/employerRoutes'));
app.use('/api/teams', require('./routes/teamRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/wallet', require('./routes/walletRoutes'));
app.use('/api', require('./routes/paymentRoutes'));
app.use('/api', require('./routes/socialRoutes'));
app.use('/api', (req, res, next) => next(new ApiError(404, 'This address does not exist.')));

// In production one server can host both the API and the built frontend.
const dist = path.join(__dirname, '..', 'SkillMint-Frontend', 'dist');
if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }));
    app.use(express.static(dist));
    app.get('/{*path}', (req, res) => res.sendFile('index.html', { root: dist }));
} else app.get('/', (req, res) => res.send('SkillMint API is running. Build the frontend to serve it from here.'));

app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof ApiError) return res.status(err.status).json({ message: err.message, ...err.extra });
    if (err.type === 'entity.too.large') return res.status(413).json({ message: 'That is too large. Files can be up to 3 MB.' });
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ message: err.status === 404 ? 'Not found.' : 'The request could not be read.' });
    if (db.isUnavailable(err)) {
        console.error('Database unavailable:', err.code);
        return res.status(503).json({ message: 'SkillMint cannot reach its database right now, so nothing can be loaded or saved. Please try again in a moment.', demoAvailable: config.demoMode && db.usesMysql });
    }
    if (db.isConflict(err)) return res.status(409).json({ message: 'Someone else was saving at the same moment. Please try again.' });
    console.error(err);
    return res.status(500).json({ message: 'Something went wrong on our side. Please try again.' });
});
module.exports = app;

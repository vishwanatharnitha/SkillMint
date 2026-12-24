const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

const env = process.env;
const vercel = ['production', 'preview'].includes(env.VERCEL_ENV); // a real deployment, not `vercel dev`
const production = env.NODE_ENV === 'production' || vercel;

if (production && !env.JWT_SECRET) {
    throw new Error('JWT_SECRET must be set in production. See .env.example.');
}

module.exports = {
    production,
    vercel,
    port: Number(env.PORT) || 5000,
    // Without a configured secret, development uses a random one per start.
    jwtSecret: env.JWT_SECRET || crypto.randomBytes(48).toString('hex'),
    // Demo sandbox (quick account switching + reset) is opt-in for production.
    demoMode: env.DEMO_MODE ? env.DEMO_MODE === 'true' : !production,
    // FRONTEND_URL is the deployed frontend. CORS_ORIGIN can list more addresses. In production no other site is allowed by default.
    corsOrigins: ([env.FRONTEND_URL, env.CORS_ORIGIN].filter(Boolean).join(',') || (production ? '' : 'http://localhost:5173,http://127.0.0.1:5173')).split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
    db: {
        // auto: MySQL when DB_HOST is set, otherwise the local database. A configured
        // MySQL server is never swapped for the local one behind the user's back.
        driver: env.DB_DRIVER || 'auto',
        // The TIDB_ names are filled in by TiDB Cloud's own Vercel integration.
        host: env.DB_HOST || env.TIDB_HOST,
        port: Number(env.DB_PORT || env.TIDB_PORT) || 3306,
        user: env.DB_USER || env.TIDB_USER || 'root',
        password: env.DB_PASSWORD || env.TIDB_PASSWORD || '',
        database: env.DB_NAME || 'skillmint_db',
        ssl: env.DB_SSL ? env.DB_SSL === 'true' : Boolean(env.TIDB_HOST),
        // The provider's own CA certificate, when it has one: a file path or the text itself.
        readCa: () => env.DB_SSL_CA && (env.DB_SSL_CA.includes('BEGIN CERTIFICATE') ? env.DB_SSL_CA.replace(/\\n/g, '\n') : fs.readFileSync(env.DB_SSL_CA, 'utf8')),
        // Vercel can run several copies of the app, and small databases allow few connections.
        poolSize: Number(env.DB_POOL_SIZE) || (vercel ? 4 : 10),
        sqliteFile: env.SQLITE_FILE || path.join(vercel ? os.tmpdir() : path.join(__dirname, 'data'), 'first500-demo.sqlite'),
    },
};

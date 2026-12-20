const crypto = require('crypto');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });

const env = process.env;
const production = env.NODE_ENV === 'production';

if (production && !env.JWT_SECRET) {
    throw new Error('JWT_SECRET must be set in production. See .env.example.');
}

module.exports = {
    production,
    port: Number(env.PORT) || 5000,
    // Without a configured secret, development uses a random one per start.
    jwtSecret: env.JWT_SECRET || crypto.randomBytes(48).toString('hex'),
    // Demo sandbox (quick account switching + reset) is opt-in for production.
    demoMode: env.DEMO_MODE ? env.DEMO_MODE === 'true' : !production,
    // FRONTEND_URL is the deployed frontend. CORS_ORIGIN can list more addresses.
    corsOrigins: ([env.FRONTEND_URL, env.CORS_ORIGIN].filter(Boolean).join(',') || 'http://localhost:5173,http://127.0.0.1:5173').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean),
    db: {
        // auto: MySQL when DB_HOST is set, otherwise the local database. A configured
        // MySQL server is never swapped for the local one behind the user's back.
        driver: env.DB_DRIVER || 'auto',
        host: env.DB_HOST,
        port: Number(env.DB_PORT) || 3306,
        user: env.DB_USER || 'root',
        password: env.DB_PASSWORD || '',
        database: env.DB_NAME || 'skillmint_db',
        ssl: env.DB_SSL === 'true',
        sslCa: env.DB_SSL_CA, // path to the provider's CA certificate, when it uses its own
        sqliteFile: env.SQLITE_FILE || path.join(__dirname, 'data', 'first500-demo.sqlite'),
    },
};

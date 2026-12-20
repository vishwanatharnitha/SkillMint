const config = require('./config');
const db = require('./db');
const migrate = require('./db/migrate');
const { ensureDemo } = require('./db/seed');
const app = require('./app');

async function prepare() {
    await migrate();
    if (config.demoMode && await ensureDemo()) console.log('Demo workspace is ready.');
}
/* If MySQL is down, keep answering with a clear error and keep trying to connect. */
async function start() {
    let retry;
    const attempt = async () => {
        try { await prepare(); console.log(`Database connected (${db.driver.label}).`); } catch (e) {
            if (!db.isUnavailable(e)) throw e;
            console.error(`The database is unavailable (${e.code}). Trying again in 10 seconds.`);
            retry = setTimeout(() => attempt().catch(fail), 10000);
        }
    };
    await attempt();
    const server = app.listen(config.port, (err) => {
        if (err) { console.error(`Could not start on port ${config.port}: ${err.message}`); process.exit(1); }
        console.log(`SkillMint is running at http://localhost:${config.port}`);
    });
    const stop = () => { clearTimeout(retry); server.close(() => db.close().then(() => process.exit(0))); };
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
}
const fail = (e) => { console.error('Could not start the server:', e.code || '', e.message); process.exit(1); };
start().catch(fail);

/* Prepares the database on the first request, for hosts that start the app on demand.
 * Tables are only checked again after the schema or catalogue changes, and a lock
 * stops two copies of the app from doing it at the same time. */
const crypto = require('crypto');
const config = require('../config');
const db = require('./index');
const migrate = require('./migrate');
const { ensureDemo, demoIsStale } = require('./seed');
const { tables, addedColumns } = require('./schema');
const { SKILLS } = require('../domain/catalog');
const { CHALLENGES } = require('../domain/challenges');

const version = crypto.createHash('sha256').update(JSON.stringify([tables, addedColumns, SKILLS, CHALLENGES])).digest('hex').slice(0, 40);

async function isCurrent() {
    try { return (await db.get("SELECT value FROM app_state WHERE name = 'schema'"))?.value === version; } catch (e) {
        if (e.code === 'ER_NO_SUCH_TABLE' || /no such table/.test(e.message)) return false;
        throw e;
    }
}
async function prepare() {
    await db.connect();
    if (!await isCurrent()) {
        await db.exclusive(async () => {
            if (await isCurrent()) return;
            await migrate();
            if (!await db.update('app_state', { value: version }, "name = 'schema'", [])) await db.insert('app_state', { name: 'schema', value: version });
        });
    }
    if (config.demoMode && await demoIsStale()) await db.exclusive(ensureDemo);
}

let running = null;
/* Everyone waits for the same attempt. A failed one is tried again on the next request. */
module.exports = () => {
    running ||= prepare().catch((e) => { running = null; throw e; });
    return running;
};

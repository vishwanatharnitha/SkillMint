const db = require('./index');
const { statements, addedColumns } = require('./schema');
const { SKILLS } = require('../domain/catalog');
const { CHALLENGES } = require('../domain/challenges');

async function migrate() {
    await db.connect();
    for (const sql of statements(db.driver.name)) await db.run(sql);
    for (const [table, column, definition] of addedColumns) {
        const exists = db.driver.name === 'mysql'
            ? await db.get('SELECT 1 AS ok FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ?', [table, column])
            : (await db.all(`PRAGMA table_info(${table})`)).some((c) => c.name === column);
        if (!exists) await db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
    const known = new Set((await db.all('SELECT id FROM skill_catalog')).map((r) => r.id));
    for (const s of SKILLS) if (!known.has(s.id)) await db.insert('skill_catalog', { id: s.id, name: s.name, category: s.category });
    const saved = new Map((await db.all('SELECT * FROM practice_challenges')).map((r) => [r.id, r]));
    for (const { id, title, minutes, method, skills } of CHALLENGES) {
        const row = { title, minutes, method, skills: JSON.stringify(skills) };
        const old = saved.get(id);
        if (!old) await db.insert('practice_challenges', { id, ...row });
        else if (Object.keys(row).some((k) => old[k] !== row[k])) await db.update('practice_challenges', row, 'id = ?', [id]);
    }
}
module.exports = migrate;

if (require.main === module) {
    migrate().then(() => { console.log(`Schema is up to date (${db.driver.label}).`); return db.close(); })
        .catch((e) => { console.error('Migration failed:', e.message); process.exit(1); });
}

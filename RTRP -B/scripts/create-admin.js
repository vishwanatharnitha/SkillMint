/* Creates an administrator for the live workspace.
 * Set ADMIN_EMAIL and ADMIN_PASSWORD in the environment, then: npm run create-admin */
const bcrypt = require('bcryptjs');
const db = require('../db');
const migrate = require('../db/migrate');
const { createUser } = require('../routes/authRoutes');

(async () => {
    const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
    if (!email || !password || password.length < 12) throw new Error('Set ADMIN_EMAIL, and ADMIN_PASSWORD with at least 12 characters.');
    await migrate();
    await createUser({ fullName: 'Administrator', email: email.toLowerCase(), hash: await bcrypt.hash(password, 10), accountType: 'admin', workspace: 'live' });
    console.log('Administrator created.');
    await db.close();
})().catch((e) => { console.error(e.message); process.exit(1); });

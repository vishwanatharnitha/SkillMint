/* Runs the tests on the MySQL server from .env, always in a separate database
 * named skillmint_test, so real data is never touched. */
const { spawnSync } = require('child_process');
const path = require('path');
const env = { ...process.env, TEST_DB: 'mysql', DB_DRIVER: 'mysql', DB_NAME: 'skillmint_test' };
process.exit(spawnSync(process.execPath, ['--test', '--test-concurrency=1'], { cwd: path.join(__dirname, '..'), env, stdio: 'inherit' }).status);

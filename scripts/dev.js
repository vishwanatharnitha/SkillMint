/* Runs the API (port 5000) and the Vite dev server (port 5173) together. */
const { spawn } = require('child_process');
const path = require('path');

const root = path.join(__dirname, '..');
const run = (folder) => spawn('npm run dev', { cwd: path.join(root, folder), stdio: 'inherit', shell: true });
const children = [run('SkillMint-Backend'), run('SkillMint-Frontend')];
const stop = () => { children.forEach((c) => c.kill()); process.exit(); };
children.forEach((c) => c.on('exit', stop));
process.on('SIGINT', stop);

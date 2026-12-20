// The product is for students in India, so calendar days are computed in IST.
const IST = 330 * 60000;
const DAY = 86400000;
const sqlNow = (now = new Date()) => now.toISOString().slice(0, 19).replace('T', ' ');
const istDate = (now = new Date()) => new Date(now.getTime() + IST).toISOString().slice(0, 10);
const istMinutes = (now = new Date()) => { const d = new Date(now.getTime() + IST); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const weekday = (ymd) => new Date(`${ymd}T00:00:00Z`).getUTCDay(); // 0 = Sunday
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
const toMin = (hm) => { const [h, m] = String(hm).split(':').map(Number); return h * 60 + m; };
const toHm = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
module.exports = { sqlNow, istDate, istMinutes, addDays, weekday, daysBetween, isDate, toMin, toHm };

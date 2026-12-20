export const rupees = (n) => (n === null || n === undefined ? 'Not stated' : `₹${Number(n).toLocaleString('en-IN')}`);
export const minutes = (m) => {
  if (!m) return 'Time not stated';
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m / 60} hr`;
};
const parse = (s) => new Date(s.length === 10 ? `${s}T00:00:00Z` : `${s.replace(' ', 'T')}Z`);
const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const stamp = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });
export const date = (s) => (s ? day.format(parse(s)) : 'No deadline');
export const when = (s) => (s ? stamp.format(parse(s)) : '');
export const clock = (hm) => { const [h, m] = hm.split(':').map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'am' : 'pm'}`; };
export const today = (plus = 0) => new Date(Date.now() + 330 * 60000 + plus * 86400000).toISOString().slice(0, 10);
export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const cx = (...c) => c.filter(Boolean).join(' ');
export const accountLine = (a) => (a.method === 'bank' ? `${a.provider} •••• ${a.ending}` : `UPI ••••${a.ending}@${a.provider}`);
export const LEVELS = { 1: 'Beginner', 2: 'Comfortable', 3: 'Strong' };
export const andList = (items) => new Intl.ListFormat('en-GB').format(items);

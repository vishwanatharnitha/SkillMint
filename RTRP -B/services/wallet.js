/* Student wallet. The balance is always worked out from payments and withdrawals,
 * never stored, so it cannot drift. First ₹500 reads payments only and is unaffected. */
const crypto = require('crypto');
const db = require('../db');
const { FEE, OPEN, nextStatus } = require('../domain/wallet');
const { sqlNow } = require('../domain/time');
const { ApiError, bad, notFound, v } = require('./http');
const { notify } = require('./store');

const MAX_METHODS = 5;
const FIELDS = 'id, reference, amount, fee, method, holder_name, provider, ending, status, created_at, updated_at';

async function balance(userId) {
    const pay = await db.all('SELECT status, SUM(amount) AS total FROM simulated_payments WHERE student_id = ? GROUP BY status', [userId]);
    const out = await db.all('SELECT status, SUM(amount) AS total FROM withdrawals WHERE user_id = ? GROUP BY status', [userId]);
    const sum = (rows, ...s) => rows.filter((r) => s.includes(r.status)).reduce((n, r) => n + Number(r.total), 0);
    const reserved = sum(out, ...OPEN);
    const withdrawn = sum(out, 'successful');
    return { available: sum(pay, 'received') - reserved - withdrawn, pending: sum(pay, 'pending'), withdrawn, reserved, fee: FEE };
}

/* The browser sends only the ending. A full number is refused, so it can never be stored. */
function readMethod(b) {
    const method = v.oneOf(b?.method, 'Payment method', ['bank', 'upi']);
    const row = { method, holder_name: v.text(b.holderName, 'Account holder', { min: 2, max: 80 }), provider: v.text(b.provider, method === 'bank' ? 'Bank name' : 'UPI handle', { min: 2, max: 60 }), ending: b.ending };
    if (typeof b.ending !== 'string' || !(method === 'bank' ? /^\d{4}$/ : /^[A-Za-z0-9._-]{1,4}$/).test(b.ending)) throw bad('Send only the last 4 characters of the account number or UPI ID.');
    if (/\d{5,}/.test(`${row.holder_name} ${row.provider}`)) throw bad('Do not put a number in the name fields.');
    return row;
}
const methods = (userId) => db.all('SELECT id, method, holder_name, provider, ending FROM payout_methods WHERE user_id = ? ORDER BY id DESC', [userId]);
async function saveMethod(userId, row) {
    const list = await methods(userId);
    const same = list.find((m) => ['method', 'holder_name', 'provider', 'ending'].every((k) => m[k] === row[k]));
    if (same) return same;
    if (list.length >= MAX_METHODS) throw new ApiError(409, `You can save up to ${MAX_METHODS} payment methods. Remove one in Privacy and settings first.`);
    const id = await db.insert('payout_methods', { user_id: userId, ...row, created_at: sqlNow() });
    return { id, ...row };
}
/* Everyone else using this student's wallet waits here until the transaction ends. */
const lock = (userId) => db.run('UPDATE users SET suspended = suspended WHERE id = ?', [userId]);
const addMethod = (userId, body) => {
    const row = readMethod(body);
    return db.tx(async () => { await lock(userId); await saveMethod(userId, row); });
};

/* Move simulated transfers along when their time has come. Each change checks the
 * status it starts from, so two requests at once cannot settle or refund twice. */
async function advance(userId) {
    const open = await db.all(`SELECT id, reference, amount, provider, status, created_at FROM withdrawals WHERE user_id = ? AND status IN (${OPEN.map(() => '?').join(', ')})`, [userId, ...OPEN]);
    for (const w of open) {
        for (let to = nextStatus(w); to; to = nextStatus(w)) {
            const next = to;
            const moved = await db.tx(async () => {
                const now = sqlNow();
                const { changes } = await db.run('UPDATE withdrawals SET status = ?, updated_at = ? WHERE id = ? AND status = ?', [next, now, w.id, w.status]);
                if (!changes) return false;
                await db.insert('withdrawal_events', { withdrawal_id: w.id, status: next, created_at: now });
                if (next === 'successful') await notify(userId, 'wallet', `₹${w.amount} withdrawal successful`, `${w.reference}. This is a simulation. No real money moved.`, '/earnings/history');
                if (next === 'refunded') await notify(userId, 'wallet', `₹${w.amount} returned to your balance`, `${w.reference} failed and was refunded. This is a simulation.`, '/earnings/history');
                return true;
            });
            if (!moved) break;
            w.status = next;
        }
    }
}

async function withdrawal(userId, id) {
    const w = await db.get(`SELECT ${FIELDS} FROM withdrawals WHERE id = ? AND user_id = ?`, [id, userId]);
    if (!w) throw notFound('Withdrawal');
    return { ...w, receives: w.amount - w.fee, events: await db.all('SELECT status, created_at FROM withdrawal_events WHERE withdrawal_id = ? ORDER BY id', [id]) };
}

async function withdraw(userId, body) {
    const amount = v.int(body.amount, 'Amount', { min: 1, max: 1e7 });
    if (amount <= FEE) throw bad(`Enter more than the ₹${FEE} fee.`);
    if (typeof body.requestKey !== 'string' || !/^[A-Za-z0-9-]{16,40}$/.test(body.requestKey)) throw bad('This request could not be read. Please start again.');
    const fresh = body.methodId ? null : readMethod(body.details);
    const methodId = body.methodId ? v.id(body.methodId, 'Payment method') : null;
    await advance(userId);
    const id = await db.tx(async () => {
        await lock(userId);
        const again = await db.get('SELECT id FROM withdrawals WHERE user_id = ? AND request_key = ?', [userId, body.requestKey]);
        if (again) return again.id;
        const { available } = await balance(userId);
        if (amount > available) throw new ApiError(422, available > 0 ? `You can withdraw up to ₹${available}.` : 'You have no balance to withdraw yet.');
        const to = fresh ? await saveMethod(userId, fresh) : await db.get('SELECT id, method, holder_name, provider, ending FROM payout_methods WHERE id = ? AND user_id = ?', [methodId, userId]);
        if (!to) throw notFound('Payment method');
        const now = sqlNow();
        // The details are copied, so a receipt stays true if the saved method is removed.
        const wid = await db.insert('withdrawals', {
            user_id: userId, request_key: body.requestKey, reference: `SM-${now.slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
            amount, fee: FEE, method: to.method, holder_name: to.holder_name, provider: to.provider, ending: to.ending, status: 'requested', created_at: now, updated_at: now,
        });
        await db.insert('withdrawal_events', { withdrawal_id: wid, status: 'requested', created_at: now });
        return wid;
    });
    return withdrawal(userId, id);
}

async function transactions(userId) {
    const earned = await db.all('SELECT p.id, p.application_id, p.amount, p.status, p.created_at, p.received_at, g.title, e.org_name FROM simulated_payments p JOIN applications a ON a.id = p.application_id JOIN gigs g ON g.id = a.gig_id JOIN employer_profiles e ON e.user_id = g.employer_id WHERE p.student_id = ?', [userId]);
    const sent = await db.all(`SELECT ${FIELDS} FROM withdrawals WHERE user_id = ?`, [userId]);
    return [...earned.map((p) => ({ ...p, kind: 'earning', at: p.received_at || p.created_at })), ...sent.map((w) => ({ ...w, kind: 'withdrawal', at: w.created_at }))]
        .sort((a, b) => b.at.localeCompare(a.at) || b.id - a.id);
}
module.exports = { balance, methods, addMethod, advance, withdraw, withdrawal, transactions };

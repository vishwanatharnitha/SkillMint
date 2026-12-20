/* Rules for simulated withdrawals. No money moves and no bank is contacted. */
const FEE = 0; // a simulated fee in rupees, taken from the amount sent
const FAILS = /fail/i; // a made-up bank or UPI handle containing "fail" shows the refund path
// Each stage, when it ends (in steps after the request) and what comes next.
const STAGES = {
    requested: { after: 1, next: () => 'processing' },
    processing: { after: 3, next: (w) => (FAILS.test(w.provider) ? 'failed' : 'successful') },
    failed: { after: 4, next: () => 'refunded' },
};
const timing = { stepMs: 1500 };
const nextStatus = (w, now = Date.now()) => {
    const stage = STAGES[w.status];
    if (!stage) return null;
    const started = Date.parse(`${w.created_at.replace(' ', 'T')}Z`);
    return now - started >= stage.after * timing.stepMs ? stage.next(w) : null;
};
// Money stays reserved until a failed transfer is refunded, so it can only come back once.
const OPEN = Object.keys(STAGES);
module.exports = { FEE, OPEN, timing, nextStatus };

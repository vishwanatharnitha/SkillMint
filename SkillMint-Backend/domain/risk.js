/*
 * Gig Trust Radar: explainable checks over what a listing says. It reports
 * observed risk signals only and never claims that a listing is safe.
 */
const NEGATION = /\b(no|not|never|without|don'?t|won'?t|zero|avoid)\b[^.!?]{0,24}$/i;
function mentions(text, pattern) {
    for (const m of text.matchAll(new RegExp(pattern, 'gi'))) {
        if (!NEGATION.test(text.slice(Math.max(0, m.index - 40), m.index))) return m[0].trim();
    }
    return null;
}
const FEE = String.raw`(registration|joining|security|training|processing|refundable)\s+(fee|deposit|charge)s?|pay\s+(₹|rs\.?\s?)?\d*\s*(to|before)\s+(start|join|apply)`;
const PROMISE = String.raw`guaranteed\s+(income|earnings?|money)|earn\s+(up\s?to\s+)?(₹|rs\.?\s?)\s?[\d,]+\s*(\/|per|a|every)?\s*(day|daily|hour|week)|easy money|get rich|unlimited earnings?`;
const OFF_PLATFORM = String.raw`(whats?app|telegram)\s+(us|me|only|group|number|on)|(message|contact|dm)\s+(us\s+)?(on|via)\s+(whats?app|telegram)|gift\s?cards?|crypto|bitcoin|send\s+(money|payment)|scan\s+(this|the)\s+qr`;
const SENSITIVE = String.raw`aadhaa?r|\bpan\s?card|\botp\b|bank\s+(password|pin|login)|\bcvv\b|passport\s+(copy|scan)`;
const VAGUE_PAY = String.raw`commission\s+only|performance[- ]based|payment\s+(will be\s+)?(discussed|decided)\s+later|paid\s+in\s+exposure|unpaid\s+trial`;

const LABELS = { low: 'Low observed risk', caution: 'Caution', high: 'High observed risk' };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function assessRisk(gig, employer, reportCount = 0) {
    const text = [gig.title, gig.description, gig.payment_terms, ...(gig.deliverables || [])].filter(Boolean).join('. ');
    const signals = [];
    const add = (key, label, level, detail) => signals.push({ key, label, level, detail });

    const fee = mentions(text, FEE);
    if (gig.upfront_fee > 0) add('fee', 'Upfront fee', 'high', `Asks students to pay ₹${gig.upfront_fee} before starting. Genuine work should not cost you money.`);
    else if (fee) add('fee', 'Upfront fee', 'high', `The listing mentions “${fee}”. Never pay to get work.`);
    else add('fee', 'Upfront fee', 'low', 'No upfront fee is mentioned.');

    const vague = mentions(text, VAGUE_PAY);
    if (!gig.payment) add('payment', 'Payment terms', 'high', 'No payment amount is stated.');
    else if (vague) add('payment', 'Payment terms', 'caution', `Payment wording is unclear: “${vague}”.`);
    else if (!gig.payment_terms) add('payment', 'Payment terms', 'caution', `₹${gig.payment} is stated, but not when it will be paid.`);
    else add('payment', 'Payment terms', 'low', `₹${Number(gig.payment).toLocaleString('en-IN')} is stated with payment timing.`);

    const hourly = gig.payment && gig.minutes ? Math.round(gig.payment / (gig.minutes / 60)) : null;
    const promise = mentions(text, PROMISE);
    if (promise) add('promise', 'Earning promises', 'high', `Makes an unrealistic promise: “${promise}”.`);
    else if (hourly > 2000) add('promise', 'Earning promises', 'caution', `Works out to about ₹${hourly} an hour, which is unusually high for student work.`);
    else if (hourly && hourly < 75) add('promise', 'Pay for effort', 'caution', `Works out to about ₹${hourly} an hour. Check that the workload is fair.`);
    else add('promise', 'Earning promises', 'low', hourly ? `About ₹${hourly} an hour, with no unrealistic promises.` : 'No unrealistic promises found.');

    const off = mentions(text, OFF_PLATFORM);
    add('offplatform', 'Off-platform requests', off ? 'high' : 'low', off ? `Pushes contact or payment outside the platform: “${off}”.` : 'No request to pay or chat outside the platform.');

    const sensitive = mentions(text, SENSITIVE);
    add('sensitive', 'Sensitive information', sensitive ? 'high' : 'low', sensitive ? `Asks for sensitive information: “${sensitive}”. Do not share it.` : 'Does not ask for identity or bank details.');

    const items = (gig.deliverables || []).filter((d) => d.trim().length >= 8);
    if (!items.length) add('deliverables', 'Deliverables', 'caution', 'It is not clear exactly what you must deliver.');
    else add('deliverables', 'Deliverables', 'low', `${plural(items.length, 'clear deliverable')} listed.`);

    if (!gig.deadline) add('deadline', 'Deadline', 'caution', 'No deadline is given.');
    else add('deadline', 'Deadline', 'low', 'A deadline is given.');

    if (!employer.about && !employer.website) add('employer', 'Employer information', 'caution', 'The employer has not described who they are.');
    else add('employer', 'Employer information', 'low', 'The employer profile is filled in.');

    if (employer.verification === 'demo_verified') add('verification', 'Verification', 'low', 'Reviewed by a platform admin. This is a simulated check, not real-world verification.');
    else add('verification', 'Verification', 'caution', 'This employer has not been reviewed yet.');

    if (reportCount >= 3) add('reports', 'Student reports', 'high', `${reportCount} students have reported this listing.`);
    else if (reportCount) add('reports', 'Student reports', 'caution', `${plural(reportCount, 'student has', 'students have')} reported this listing.`);
    else add('reports', 'Student reports', 'low', 'No reports so far.');

    const count = (l) => signals.filter((s) => s.level === l).length;
    const level = count('high') ? 'high' : count('caution') ? 'caution' : 'low';
    const order = { high: 0, caution: 1, low: 2 };
    signals.sort((a, b) => order[a.level] - order[b.level]);
    const summary = {
        high: `${plural(count('high'), 'serious warning sign')}. We recommend you do not apply.`,
        caution: `${plural(count('caution'), 'thing')} to check before you commit.`,
        low: 'No warning signs in what we could check. Stay alert anyway.',
    }[level];
    return { level, label: LABELS[level], summary, hourly, signals };
}
module.exports = { assessRisk };

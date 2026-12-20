const { isDate } = require('../domain/time');

class ApiError extends Error {
    constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
const bad = (message) => new ApiError(400, message);
const notFound = (what) => new ApiError(404, `${what} not found.`);
const forbidden = (message = 'You do not have access to this.') => new ApiError(403, message);

/* Input validation. Every value is type-checked before it reaches a query. */
const v = {
    text(value, label, { min = 0, max = 500, required = min > 0 } = {}) {
        if (value === undefined || value === null || value === '') {
            if (required) throw bad(`${label} is required.`);
            return null;
        }
        if (typeof value !== 'string') throw bad(`${label} must be text.`);
        const s = value.trim();
        if (required && !s) throw bad(`${label} is required.`);
        if (s.length < min) throw bad(`${label} needs at least ${min} characters.`);
        if (s.length > max) throw bad(`${label} must be ${max} characters or fewer.`);
        return s || null;
    },
    int(value, label, { min = 0, max = 1e6, fallback } = {}) {
        if ((value === undefined || value === null || value === '') && fallback !== undefined) return fallback;
        const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
        if (!Number.isInteger(n)) throw bad(`${label} must be a whole number.`);
        if (n < min || n > max) throw bad(`${label} must be between ${min} and ${max}.`);
        return n;
    },
    oneOf(value, label, options, fallback) {
        if ((value === undefined || value === null || value === '') && fallback !== undefined) return fallback;
        if (!options.includes(value)) throw bad(`${label} must be one of: ${options.join(', ')}.`);
        return value;
    },
    flag: (value) => (value === true || value === 1 || value === 'true' ? 1 : 0),
    list(value, label, { max = 20 } = {}) {
        if (value === undefined || value === null) return [];
        if (!Array.isArray(value)) throw bad(`${label} must be a list.`);
        if (value.length > max) throw bad(`${label} can have at most ${max} items.`);
        return value;
    },
    date(value, label, { required = true } = {}) {
        if (!value && !required) return null;
        if (!isDate(value)) throw bad(`${label} must be a valid date.`);
        return value;
    },
    time(value, label) {
        if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw bad(`${label} must be a time such as 17:00.`);
        return value;
    },
    url(value, label) {
        const s = v.text(value, label, { max: 500 });
        if (!s) return null;
        let u;
        try { u = new URL(s); } catch { throw bad(`${label} must be a full link starting with https://.`); }
        if (!['http:', 'https:'].includes(u.protocol)) throw bad(`${label} must be a web link.`);
        return s;
    },
    id: (value, label = 'Id') => v.int(value, label, { min: 1, max: 2147483647 }),
};

/* Small fixed-window limiter. Enough for one instance; documented as such. */
function rateLimit({ windowMs, max, message }) {
    const hits = new Map();
    return (req, res, next) => {
        const now = Date.now();
        if (hits.size > 5000) for (const [k, h] of hits) if (h.reset < now) hits.delete(k);
        const key = req.ip;
        const entry = hits.get(key);
        if (!entry || entry.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return next(); }
        if (++entry.n > max) return next(new ApiError(429, message || 'Too many requests. Please wait a moment.'));
        return next();
    };
}
module.exports = { ApiError, bad, notFound, forbidden, v, rateLimit };

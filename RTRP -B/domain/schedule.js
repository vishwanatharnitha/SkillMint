/* Campus Mode: can this student realistically finish this gig around college? */
const { istDate, istMinutes, addDays, weekday, daysBetween, toMin, toHm } = require('./time');

const HORIZON = 21;
const MAX_PER_DAY = 120; // suggested sittings are never longer than two hours
const WINDOWS = { any: [0, 1440], evening: [17 * 60, 23 * 60], daytime: [10 * 60, 17 * 60], weekend: [0, 1440] };
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const duration = (m) => (m < 60 ? `${m} minutes` : m % 60 ? `${Math.floor(m / 60)} hr ${m % 60} min` : `${m / 60} hour${m === 60 ? '' : 's'}`);

function freeWindow(av, date) {
    const wd = weekday(date);
    if (wd === 0 || wd === 6) return av.weekend ? [toMin(av.weekend_start), toMin(av.weekend_end)] : null;
    if (!av.days.includes(wd)) return null;
    let start = toMin(av.free_start);
    const end = toMin(av.free_end);
    // Never plan over college hours, even if the student's windows overlap.
    if (start < toMin(av.college_end) && end > toMin(av.college_start)) start = toMin(av.college_end);
    return end > start ? [start, end] : null;
}

function planSchedule({ availability: av, exams = [], committedMinutes = 0 }, gig, now = new Date()) {
    const needed = Math.ceil((gig.minutes || 120) / Math.max(1, gig.team_size || 1));
    const today = istDate(now);
    const last = gig.deadline ? Math.min(HORIZON, daysBetween(today, gig.deadline)) : HORIZON;
    const weekCap = av.max_hours_week * 60;
    const usedByWeek = { 0: committedMinutes };
    const [winStart, winEnd] = WINDOWS[gig.time_window] || WINDOWS.any;
    let free = 0;
    let examDays = 0;
    let remaining = needed;
    const slots = [];

    for (let i = 0; i <= last; i++) {
        const date = addDays(today, i);
        if (exams.some((e) => date >= e.start_date && date <= e.end_date)) { examDays++; continue; }
        const wd = weekday(date);
        const isWeekend = wd === 0 || wd === 6;
        if ((gig.time_window === 'weekend' && !isWeekend) || (gig.time_window === 'daytime' && isWeekend)) continue;
        const win = freeWindow(av, date);
        if (!win) continue;
        let start = Math.max(win[0], winStart);
        const end = Math.min(win[1], winEnd);
        if (i === 0) start = Math.max(start, Math.ceil(istMinutes(now) / 30) * 30);
        const week = Math.floor(i / 7);
        const usable = Math.min(end - start, weekCap - (usedByWeek[week] || 0));
        if (usable < 30) continue;
        usedByWeek[week] = (usedByWeek[week] || 0) + usable;
        free += usable;
        if (remaining > 0) {
            const take = Math.min(remaining, usable, MAX_PER_DAY);
            slots.push({ date, day: DAY_NAMES[wd], start: toHm(start), end: toHm(start + take), minutes: take });
            remaining -= take;
        }
    }

    const ratio = free / needed;
    const notes = [];
    let score = 0;
    if (ratio >= 1.5) score = 1;
    else if (ratio >= 1) score = 0.8;
    else if (ratio >= 0.5) score = 0.3;
    if (needed > weekCap) {
        score = Math.min(score, 0.3);
        notes.push(`Needs ${duration(needed)}, more than your ${av.max_hours_week}-hour weekly limit.`);
    }
    const fits = score >= 0.8;
    if (fits) {
        const evening = slots[0] && toMin(slots[0].start) >= toMin(av.college_end);
        notes.push(evening ? 'Fits in your free time after college.' : 'Fits in the free time you shared.');
        if (gig.flexible) notes.push('Flexible hours, so you choose when to work.');
    } else if (!notes.length) {
        notes.push(free > 0
            ? `You have about ${duration(free)} free before the deadline and this needs ${duration(needed)}.`
            : 'No free time in your schedule matches this gig before its deadline.');
    }
    if (examDays) notes.push(`${examDays} exam day${examDays > 1 ? 's were' : ' was'} kept free.`);
    if (!gig.deadline) notes.push('No deadline is listed, so ask for one before you commit.');
    return { fits, score, neededMinutes: needed, freeMinutes: free, examDays, slots: remaining > 0 ? [] : slots, notes };
}
module.exports = { planSchedule, duration };

/* The application lifecycle: who may move an application, from where, to where. */
const STATUS = {
    applied: { label: 'Applied', student: 'Your application has been sent.', next: 'The employer will look at your skill evidence.' },
    under_review: { label: 'Under review', student: 'The employer has opened your application.', next: 'Wait for their decision, or strengthen your passport meanwhile.' },
    shortlisted: { label: 'Shortlisted', student: 'You are on the shortlist.', next: 'You can now message the employer.' },
    selected: { label: 'Selected', student: 'You got the gig.', next: 'Start work when you are ready.' },
    rejected: { label: 'Not selected', student: 'The employer chose someone else this time.', next: 'Use Skill Bridge to see what would help next time.' },
    withdrawn: { label: 'Withdrawn', student: 'You withdrew this application.', next: '' },
    in_progress: { label: 'In progress', student: 'You are working on this gig.', next: 'Submit your work before the deadline.' },
    submitted: { label: 'Work submitted', student: 'Your work is with the employer.', next: 'They will approve it or ask for changes.' },
    revision_requested: { label: 'Revision requested', student: 'The employer asked for changes.', next: 'Read the feedback and submit a new version.' },
    approved: { label: 'Approved', student: 'Your work was approved.', next: 'A simulated payment is being recorded.' },
    payment_pending: { label: 'Payment pending', student: 'Your simulated payment is due.', next: 'It counts towards your ₹500 once it is recorded as received.' },
    payment_received: { label: 'Payment received (simulation)', student: 'Your simulated payment was recorded.', next: 'It now counts towards your First ₹500.' },
};
const FLOW = {
    employer: {
        applied: ['under_review', 'shortlisted', 'selected', 'rejected'],
        under_review: ['shortlisted', 'selected', 'rejected'],
        shortlisted: ['selected', 'rejected'],
        submitted: ['revision_requested', 'approved'],
        payment_pending: ['payment_received'],
    },
    student: {
        applied: ['withdrawn'], under_review: ['withdrawn'], shortlisted: ['withdrawn'], selected: ['in_progress', 'withdrawn'],
        in_progress: ['submitted'], revision_requested: ['submitted'],
    },
    system: { approved: ['payment_pending'] },
};
const canMove = (role, from, to) => (FLOW[role]?.[from] || []).includes(to);
const CLOSED = ['rejected', 'withdrawn', 'payment_received'];
const WORKING = ['selected', 'in_progress', 'submitted', 'revision_requested'];
const HIRED = [...WORKING, 'approved', 'payment_pending', 'payment_received'];
module.exports = { STATUS, FLOW, canMove, CLOSED, WORKING, HIRED };

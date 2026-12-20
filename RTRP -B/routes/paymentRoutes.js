/* Work review, simulated payments and earnings. All changes go through the same
 * lifecycle rules as the application status, so nothing can be approved or paid twice. */
const express = require('express');
const db = require('../db');
const { auth, role } = require('../middleware/auth');
const { ApiError, notFound, v } = require('../services/http');
const { move } = require('../services/applications');
const { earningsSummary } = require('../services/mission');

const router = express.Router();

const review = (to) => async (req, res) => {
    const work = await db.get('SELECT w.application_id, w.status FROM work_submissions w JOIN applications a ON a.id = w.application_id JOIN gigs g ON g.id = a.gig_id WHERE w.id = ? AND g.employer_id = ?', [v.id(req.params.id), req.user.id]);
    if (!work) throw notFound('Work');
    if (work.status !== 'submitted') throw new ApiError(409, 'This version has already been reviewed.');
    res.json(await move(work.application_id, req.user, { to, note: req.body.note ?? req.body.feedback, rating: req.body.rating }));
};
router.patch('/work/:id/approve', role('employer'), review('approved'));
router.patch('/work/:id/request-revision', role('employer'), review('revision_requested'));

/* A student sees what they earned. An employer sees what they owe and have recorded. */
router.get('/payments/my', role('student', 'employer'), async (req, res) => {
    const mine = req.user.account_type === 'student' ? 'p.student_id = ?' : 'g.employer_id = ?';
    res.json(await db.all(`SELECT p.id, p.application_id, p.amount, p.status, p.expected_date, p.created_at, p.received_at, g.title, e.org_name FROM simulated_payments p JOIN applications a ON a.id = p.application_id JOIN gigs g ON g.id = a.gig_id JOIN employer_profiles e ON e.user_id = g.employer_id WHERE ${mine} ORDER BY p.id DESC`, [req.user.id]));
});
/* A team is paid together, so recording one share records them all. */
router.patch('/payments/:id/status', role('employer'), async (req, res) => {
    v.oneOf(req.body.status, 'Status', ['received']);
    const p = await db.get('SELECT p.application_id FROM simulated_payments p JOIN applications a ON a.id = p.application_id JOIN gigs g ON g.id = a.gig_id WHERE p.id = ? AND g.employer_id = ?', [v.id(req.params.id), req.user.id]);
    if (!p) throw notFound('Payment');
    res.json(await move(p.application_id, req.user, { to: 'payment_received' }));
});
router.get('/earnings/summary', auth, role('student')[1], async (req, res) => res.json(await earningsSummary(req.user.id)));
module.exports = router;

const express = require('express');
const { auth, role } = require('../middleware/auth');
const { v } = require('../services/http');
const { myApplications, detail, apply, move, submitWork } = require('../services/applications');

const router = express.Router();
router.get('/', role('student'), async (req, res) => res.json(await myApplications(req.user.id)));
router.post('/', role('student'), async (req, res) => {
    const id = await apply(req.user, req.body);
    res.status(201).json(await detail(id, req.user));
});
router.get('/:id', auth, async (req, res) => res.json(await detail(v.id(req.params.id), req.user)));
const setStatus = async (req, res) => res.json(await move(v.id(req.params.id), req.user, { ...req.body, to: req.body.to ?? req.body.status }));
router.post('/:id/status', role('student', 'employer'), setStatus);
router.patch('/:id/status', role('student', 'employer'), setStatus);
router.post('/:id/submissions', role('student'), async (req, res) => res.status(201).json(await submitWork(v.id(req.params.id), req.user, req.body)));
module.exports = router;

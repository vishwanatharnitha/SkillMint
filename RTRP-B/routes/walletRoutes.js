/* Simulated wallet. Every query is limited to the student who is logged in. */
const express = require('express');
const db = require('../db');
const { role } = require('../middleware/auth');
const { notFound, v } = require('../services/http');
const wallet = require('../services/wallet');

const router = express.Router();
router.use(role('student'));

router.get('/', async (req, res) => {
    await wallet.advance(req.user.id);
    res.json(await wallet.balance(req.user.id));
});
router.get('/transactions', async (req, res) => {
    await wallet.advance(req.user.id);
    res.json(await wallet.transactions(req.user.id));
});
router.get('/methods', async (req, res) => res.json(await wallet.methods(req.user.id)));
router.post('/methods', async (req, res) => {
    await wallet.addMethod(req.user.id, req.body);
    res.status(201).json(await wallet.methods(req.user.id));
});
router.delete('/methods/:id', async (req, res) => {
    const { changes } = await db.run('DELETE FROM payout_methods WHERE id = ? AND user_id = ?', [v.id(req.params.id), req.user.id]);
    if (!changes) throw notFound('Payment method');
    res.json(await wallet.methods(req.user.id));
});
router.post('/withdrawals', async (req, res) => res.status(201).json(await wallet.withdraw(req.user.id, req.body)));
router.get('/withdrawals/:id', async (req, res) => {
    await wallet.advance(req.user.id);
    res.json(await wallet.withdrawal(req.user.id, v.id(req.params.id)));
});
module.exports = router;

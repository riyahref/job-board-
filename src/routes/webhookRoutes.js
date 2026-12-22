const express = require('express');
const router = express.Router();
const webhookController = require('../controllers/webhookController');

router.post('/brevo', express.json({ limit: '100kb' }), webhookController.brevo);

module.exports = router;

const express = require('express');
const router = express.Router();
const webhookController = require('../controllers/webhookController');

// The signature covers the exact bytes, so the body must not be parsed first.
router.post('/resend', express.raw({ type: '*/*', limit: '100kb' }), webhookController.resend);

module.exports = router;

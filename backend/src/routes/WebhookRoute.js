const express = require('express');
const { handleLocationWebhook } = require('../controllers/WebhookController');

const router = express.Router();

router.get('/webhook', handleLocationWebhook);
router.post('/webhook', handleLocationWebhook);

module.exports = router;

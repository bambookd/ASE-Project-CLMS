const express = require('express');
const authMiddleware = require('../middleware/AuthMiddleware');
const { getAlerts, acknowledgeAlert } = require('../controllers/AlertController');

const router = express.Router();

router.use(authMiddleware);

router.get('/', getAlerts);
router.put('/:id/acknowledge', acknowledgeAlert);

module.exports = router;

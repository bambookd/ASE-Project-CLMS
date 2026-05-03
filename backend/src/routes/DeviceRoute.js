const express = require('express');
const authMiddleware = require('../middleware/AuthMiddleware');
const { getDevices, createDevice, toggleProtection } = require('../controllers/DeviceController');

const router = express.Router();

router.use(authMiddleware);

router.get('/', getDevices);
router.post('/', createDevice);
router.put('/:id/protection', toggleProtection);

module.exports = router;

const express = require('express');
const {
	register,
	login,
	googleLogin,
	googleCallback,
} = require('../controllers/AuthController');

const router = express.Router();

router.post('/register', register);
router.post('/login', login);
router.get('/google', googleLogin);
router.get('/google/callback', googleCallback);

module.exports = router;

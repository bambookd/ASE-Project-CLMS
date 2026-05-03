const { registerUser, loginUser } = require('../services/AuthService');
const { getAuthUrl, handleCallback } = require('../services/GoogleAuthService');
const { generateRedirectHtml } = require('../templates/authCallbackRedirect');

const register = async (req, res) => {
  try {
    const { email, password, role } = req.body;
    const result = await registerUser(email, password, role || 'parent');

    return res.status(201).json({
      message: 'User registered successfully.',
      token: result.token,
      user: result.user,
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      message: error.message || 'Internal server error.',
    });
  }
};

const login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const result = await loginUser(email, password);

    return res.status(200).json({
      message: 'Login successful.',
      token: result.token,
      user: result.user,
    });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      message: error.message || 'Internal server error.',
    });
  }
};

const googleLogin = (_req, res) => {
  try {
    const authUrl = getAuthUrl();
    return res.redirect(authUrl);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      message: error.message || 'Internal server error.',
    });
  }
};

const googleCallback = async (req, res) => {
  try {
    const { code } = req.query;
    const result = await handleCallback(code);
    const html = generateRedirectHtml(result.token);

    return res.status(200).type('html').send(html);
  } catch (error) {
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      message: error.message || 'Internal server error.',
    });
  }
};

module.exports = {
  register,
  login,
  googleLogin,
  googleCallback,
};

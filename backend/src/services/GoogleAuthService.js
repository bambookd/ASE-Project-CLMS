const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const pool = require('../config/db');

const SALT_ROUNDS = 10;

const buildError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const getGoogleClient = () => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw buildError('Google OAuth configuration is missing on the server.', 500);
  }

  return new OAuth2Client(clientId, clientSecret, redirectUri);
};

const getJwtConfig = () => {
  const secret = process.env.JWT_SECRET;
  const expiresIn = process.env.JWT_EXPIRES_IN || '1d';

  if (!secret) {
    throw buildError('JWT configuration is missing on the server.', 500);
  }

  return { secret, expiresIn };
};

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const createRandomPasswordHash = async () => {
  const randomPassword = crypto.randomBytes(48).toString('hex');
  return bcrypt.hash(randomPassword, SALT_ROUNDS);
};

const getAuthUrl = () => {
  const client = getGoogleClient();

  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: ['openid', 'email', 'profile'],
  });
};

const handleCallback = async (code) => {
  if (!code) {
    throw buildError('Google authorization code is required.', 400);
  }

  const client = getGoogleClient();
  const { tokens } = await client.getToken(code);

  if (!tokens || !tokens.id_token) {
    throw buildError('Unable to retrieve Google identity token.', 401);
  }

  const ticket = await client.verifyIdToken({
    idToken: tokens.id_token,
    audience: process.env.GOOGLE_CLIENT_ID,
  });

  const payload = ticket.getPayload();
  const email = normalizeEmail(payload && payload.email);
  const name = String(
    (payload && payload.name) ||
      [payload && payload.given_name, payload && payload.family_name]
        .filter(Boolean)
        .join(' ')
  ).trim();

  if (!email) {
    throw buildError('Google account email is unavailable.', 400);
  }

  const existingUserResult = await pool.query(
    `
      SELECT id, email, role, mfa_enabled
      FROM users
      WHERE email = $1
      LIMIT 1;
    `,
    [email]
  );

  let user;

  if (existingUserResult.rowCount > 0) {
    user = existingUserResult.rows[0];
  } else {
    const passwordHash = await createRandomPasswordHash();
    const insertResult = await pool.query(
      `
        INSERT INTO users (email, password_hash, role, mfa_enabled)
        VALUES ($1, $2, 'parent', FALSE)
        RETURNING id, email, role, mfa_enabled;
      `,
      [email, passwordHash]
    );

    user = insertResult.rows[0];
  }

  const { secret, expiresIn } = getJwtConfig();
  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      name: name || user.email,
    },
    secret,
    { expiresIn }
  );

  return {
    token,
    user,
  };
};

module.exports = {
  getAuthUrl,
  handleCallback,
};

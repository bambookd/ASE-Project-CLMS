const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const SALT_ROUNDS = 10;

const buildError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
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

const registerUser = async (email, password, role = 'parent') => {
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail || !password) {
    throw buildError('Email and password are required.', 400);
  }

  if (!['parent', 'admin'].includes(role)) {
    throw buildError('Role must be either parent or admin.', 400);
  }

  const existingUserResult = await pool.query(
    'SELECT id FROM users WHERE email = $1 LIMIT 1;',
    [normalizedEmail]
  );

  if (existingUserResult.rowCount > 0) {
    throw buildError('Email is already registered.', 409);
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const insertResult = await pool.query(
    `
      INSERT INTO users (email, password_hash, role, mfa_enabled)
      VALUES ($1, $2, $3, FALSE)
      RETURNING id, email, role, mfa_enabled;
    `,
    [normalizedEmail, passwordHash, role]
  );

  const user = insertResult.rows[0];
  const { secret, expiresIn } = getJwtConfig();
  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
    },
    secret,
    { expiresIn }
  );

  return { user, token };
};

const loginUser = async (email, password) => {
  const normalizedEmail = normalizeEmail(email);

  if (!normalizedEmail || !password) {
    throw buildError('Email and password are required.', 400);
  }

  const userResult = await pool.query(
    `
      SELECT id, email, password_hash, role, mfa_enabled
      FROM users
      WHERE email = $1
      LIMIT 1;
    `,
    [normalizedEmail]
  );

  if (userResult.rowCount === 0) {
    throw buildError('Invalid email or password.', 401);
  }

  const userRecord = userResult.rows[0];
  const passwordMatches = await bcrypt.compare(password, userRecord.password_hash || '');

  if (!passwordMatches) {
    throw buildError('Invalid email or password.', 401);
  }

  const { secret, expiresIn } = getJwtConfig();
  const token = jwt.sign(
    {
      id: userRecord.id,
      email: userRecord.email,
      role: userRecord.role,
    },
    secret,
    { expiresIn }
  );

  return {
    user: {
      id: userRecord.id,
      email: userRecord.email,
      role: userRecord.role,
      mfa_enabled: userRecord.mfa_enabled,
    },
    token,
  };
};

module.exports = {
  registerUser,
  loginUser,
};

const fs = require('fs/promises');
const path = require('path');
const { Client } = require('pg');
require('dotenv').config();

const requiredEnv = ['DB_HOST', 'DB_PORT', 'DB_USER', 'DB_PASSWORD', 'DB_NAME'];

const validateEnv = () => {
  const missing = requiredEnv.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
};

const ensureAlertsContractColumns = async (client) => {
  await client.query(`
    ALTER TABLE alerts
      ADD COLUMN IF NOT EXISTS acknowledged BOOLEAN DEFAULT FALSE;
  `);

  await client.query(`
    ALTER TABLE alerts
      ADD COLUMN IF NOT EXISTS location JSONB;
  `);

  await client.query(`
    UPDATE alerts
    SET acknowledged = COALESCE(acknowledged, is_acknowledged, FALSE)
    WHERE acknowledged IS DISTINCT FROM COALESCE(is_acknowledged, FALSE);
  `);

  await client.query(`
    ALTER TABLE children
      ADD COLUMN IF NOT EXISTS is_protected BOOLEAN DEFAULT FALSE;
  `);
};

const run = async () => {
  validateEnv();

  const client = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
  });

  const projectRoot = path.join(__dirname, '..', '..');
  const schemaPath = path.join(projectRoot, 'db', 'schema.sql');
  const seedPath = path.join(projectRoot, 'db', 'seed.sql');

  const [schemaSql, seedSql] = await Promise.all([
    fs.readFile(schemaPath, 'utf8'),
    fs.readFile(seedPath, 'utf8'),
  ]);

  await client.connect();

  try {
    console.log('Applying schema...');
    await client.query(schemaSql);

    console.log('Ensuring alerts contract columns...');
    await ensureAlertsContractColumns(client);

    console.log('Resetting and seeding data...');
    await client.query('BEGIN');
    await client.query(seedSql);
    await client.query('COMMIT');

    console.log('Database reset and seed completed successfully.');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Rollback failed:', rollbackError.message);
    }

    throw error;
  } finally {
    await client.end();
  }
};

if (require.main === module) {
  run().catch((error) => {
    console.error('Database reset/seed failed:', error.message);
    process.exit(1);
  });
}

module.exports = { run };

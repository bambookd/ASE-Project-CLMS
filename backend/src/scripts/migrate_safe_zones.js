const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });
const pool = require('../config/db');

async function migrate() {
  const client = await pool.connect();
  try {
    console.log('Ensuring PostGIS extension is enabled...');
    await client.query('CREATE EXTENSION IF NOT EXISTS postgis;');
    console.log('Adding name and active columns to safe_zones table...');
    await client.query(`
      ALTER TABLE safe_zones 
      ADD COLUMN IF NOT EXISTS name VARCHAR(100),
      ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT TRUE;
    `);
    console.log('Migration successful!');
  } catch (err) {
    console.error('Migration failed:', err);
  } finally {
    client.release();
    process.exit();
  }
}

migrate();

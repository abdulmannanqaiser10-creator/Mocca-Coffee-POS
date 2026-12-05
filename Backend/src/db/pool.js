const path = require('path');
const { Pool } = require('pg');

// Always load Backend/.env regardless of process cwd (root vs Backend/)
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required');
}

// Neon requires TLS. Prefer verified certificates; fall back only if explicitly disabled.
const rejectUnauthorized = process.env.PG_SSL_REJECT_UNAUTHORIZED !== 'false';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error', err);
});

module.exports = pool;

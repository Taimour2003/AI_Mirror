import { Pool } from 'pg';

// Ensure environment variables are loaded
if (!process.env.DATABASE_URL) {
  console.warn('DATABASE_URL not found in environment variables');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

// Test connection on startup
pool.on('error', (err) => {
  console.error('PostgreSQL pool error:', err);
});

export { pool };
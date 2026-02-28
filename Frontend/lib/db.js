import { Pool } from 'pg';

// Ensure environment variables are loaded
if (!process.env.DB_PASSWORD) {
  console.warn('DB_PASSWORD not found in environment variables');
}

const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  host: process.env.DB_HOST || 'localhost',
  database: process.env.DB_NAME || 'AiMirror_Db',
  password: process.env.DB_PASSWORD || '38742118',
  port: parseInt(process.env.DB_PORT) || 5433,
});

// Test connection on startup
pool.on('error', (err) => {
  console.error('PostgreSQL pool error:', err);
});

export { pool };
const { Pool } = require('pg');

async function addAvatarIdColumn() {
    const pool = new Pool({
        user: 'postgres',
        host: 'localhost',
        database: 'AiMirror_Db',
        password: '38742118',
        port: 5433,
    });

    try {
        console.log('Adding avatar_id column to auth_users table...\n');

        await pool.query(`
      ALTER TABLE auth_users 
      ADD COLUMN IF NOT EXISTS avatar_id VARCHAR(255)
    `);

        console.log('✅ avatar_id column added successfully!');

        // Verify the change
        const result = await pool.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'auth_users' AND column_name = 'avatar_id'
    `);

        if (result.rows.length > 0) {
            console.log(`✅ Verified: avatar_id column exists (${result.rows[0].data_type})`);
        }

    } catch (err) {
        console.error('❌ Error:', err.message);
    } finally {
        await pool.end();
    }
}

addAvatarIdColumn();

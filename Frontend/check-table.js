const { Pool } = require('pg');

async function checkTableStructure() {
    const pool = new Pool({
        user: 'postgres',
        host: 'localhost',
        database: 'AiMirror_Db',
        password: '38742118',
        port: 5433,
    });

    try {
        console.log('Checking auth_users table structure...\n');

        const result = await pool.query(`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns 
      WHERE table_name = 'auth_users' 
      ORDER BY ordinal_position
    `);

        console.log('Columns in auth_users table:');
        result.rows.forEach(col => {
            console.log(`  ${col.column_name.padEnd(25)} ${col.data_type.padEnd(20)} Nullable: ${col.is_nullable}`);
        });

        // Check if avatar_id exists
        const hasAvatarId = result.rows.some(col => col.column_name === 'avatar_id');

        if (!hasAvatarId) {
            console.log('\n❌ avatar_id column is MISSING!');
            console.log('\nTo fix this, run:');
            console.log('ALTER TABLE auth_users ADD COLUMN avatar_id VARCHAR(255);');
        } else {
            console.log('\n✅ avatar_id column exists');
        }

    } catch (err) {
        console.error('Error:', err.message);
    } finally {
        await pool.end();
    }
}

checkTableStructure();

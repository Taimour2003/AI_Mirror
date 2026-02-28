const { Pool } = require('pg');

const testConnection = async () => {
    const pool = new Pool({
        user: 'postgres',
        host: 'localhost',
        database: 'ai_mirror',
        password: '38742118',  // Password from Django backend
        port: 5432,
    });

    try {
        console.log('Testing with password: 38742118');
        const client = await pool.connect();
        console.log('✓ SUCCESS! Password 38742118 works!');

        const result = await client.query('SELECT current_database(), current_user');
        console.log('✓ Connected to database:', result.rows[0].current_database);

        client.release();
        await pool.end();

        console.log('\n✅ Update your .env.local file with: DB_PASSWORD=38742118');
    } catch (error) {
        console.error('✗ Failed with password 38742118');
        console.error('Error:', error.message);
        await pool.end();
    }
};

testConnection();

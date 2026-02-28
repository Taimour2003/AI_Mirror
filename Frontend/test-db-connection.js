const { Pool } = require('pg');

const testConnection = async () => {
    const pool = new Pool({
        user: 'postgres',
        host: 'localhost',
        database: 'AiMirror_Db',
        password: '38742118',
        port: 5433,
    });

    try {
        console.log('Attempting to connect to PostgreSQL...');
        const client = await pool.connect();
        console.log('✓ Successfully connected to PostgreSQL!');

        // Try to query the database
        const result = await client.query('SELECT current_database(), current_user');
        console.log('✓ Database:', result.rows[0].current_database);
        console.log('✓ User:', result.rows[0].current_user);

        // Check if auth_users table exists
        const tableCheck = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'auth_users'
      );
    `);

        if (tableCheck.rows[0].exists) {
            console.log('✓ auth_users table exists');

            // Count users
            const userCount = await client.query('SELECT COUNT(*) FROM auth_users');
            console.log('✓ Number of users:', userCount.rows[0].count);
        } else {
            console.log('✗ auth_users table does NOT exist - needs to be created');
        }

        client.release();
        await pool.end();
        console.log('\n✓ Connection test completed successfully!');
    } catch (error) {
        console.error('\n✗ Connection failed!');
        console.error('Error:', error.message);
        console.error('Error code:', error.code);

        if (error.code === '28P01') {
            console.log('\n❌ Authentication failed. Possible solutions:');
            console.log('   1. Check if password "kizilelma" is correct for user "postgres"');
            console.log('   2. Update password in PostgreSQL: ALTER USER postgres PASSWORD \'kizilelma\';');
            console.log('   3. Check pg_hba.conf authentication method');
        } else if (error.code === '3D000') {
            console.log('\n❌ Database "ai_mirror" does not exist.');
            console.log('   Create it with: CREATE DATABASE ai_mirror;');
        }

        await pool.end();
        process.exit(1);
    }
};

testConnection();

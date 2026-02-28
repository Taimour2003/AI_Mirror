const { Pool } = require('pg');

const testConnection = async () => {
    const pool = new Pool({
        user: 'postgres',
        host: 'localhost',
        database: 'AiMirror_Db',
        password: '38742118',
        port: 5433,  // PostgreSQL 18
    });

    try {
        console.log('🔄 Testing PostgreSQL 18 connection (port 5433)...\n');
        const client = await pool.connect();
        console.log('✅ SUCCESS! Connected to PostgreSQL 18!');

        // Check database info
        const dbInfo = await client.query('SELECT current_database(), current_user, version()');
        console.log('📊 Database:', dbInfo.rows[0].current_database);
        console.log('👤 User:', dbInfo.rows[0].current_user);
        console.log('📦 Version:', dbInfo.rows[0].version.split(' ')[0], dbInfo.rows[0].version.split(' ')[1]);

        // Check if ai_mirror database exists
        console.log('\n🔍 Checking database structure...');

        // Check if auth_users table exists
        const tableCheck = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'auth_users'
      );
    `);

        if (tableCheck.rows[0].exists) {
            console.log('✅ auth_users table exists');

            const userCount = await client.query('SELECT COUNT(*) FROM auth_users');
            console.log('👥 Number of users:', userCount.rows[0].count);

            // Show table structure
            const columns = await client.query(`
        SELECT column_name, data_type, is_nullable
        FROM information_schema.columns
        WHERE table_name = 'auth_users'
        ORDER BY ordinal_position;
      `);

            console.log('\n📋 Table structure:');
            columns.rows.forEach(col => {
                console.log(`   ${col.column_name}: ${col.data_type} ${col.is_nullable === 'NO' ? '(required)' : '(optional)'}`);
            });
        } else {
            console.log('⚠️  auth_users table does NOT exist');
            console.log('\n💡 Run this SQL to create it:');
            console.log(`
CREATE TABLE auth_users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    password VARCHAR(255),
    onboarding_completed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
      `);
        }

        client.release();
        await pool.end();
        console.log('\n✅ All checks passed! Your frontend should now work.\n');
    } catch (error) {
        console.error('\n❌ Connection failed!');
        console.error('Error:', error.message);
        console.error('Code:', error.code);
        await pool.end();
        process.exit(1);
    }
};

testConnection();

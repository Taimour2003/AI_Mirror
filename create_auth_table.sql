-- =====================================================
-- Setup Script for ai_mirror Database
-- Run this in pgAdmin Query Tool for ai_mirror database
-- =====================================================

-- 1. Create the auth_users table
CREATE TABLE IF NOT EXISTS auth_users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    password VARCHAR(255),
    onboarding_completed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_auth_users_email ON auth_users(email);

-- 3. Verify table was created
SELECT 'auth_users table created successfully!' AS status;

-- 4. Show table structure
SELECT 
    column_name, 
    data_type, 
    character_maximum_length,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'auth_users'
ORDER BY ordinal_position;

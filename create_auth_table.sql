-- =====================================================
-- Setup Script for ai_mirror Database
-- Run this in pgAdmin Query Tool for ai_mirror database
-- =====================================================

-- 1. Create the auth_user table
CREATE TABLE IF NOT EXISTS auth_user (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    password VARCHAR(255),
    onboarding_completed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_auth_user_email ON auth_user(email);

-- 3. Verify table was created
SELECT 'auth_user table created successfully!' AS status;

-- 4. Show table structure
SELECT 
    column_name, 
    data_type, 
    character_maximum_length,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_name = 'auth_user'
ORDER BY ordinal_position;

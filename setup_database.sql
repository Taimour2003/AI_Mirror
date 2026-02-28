-- Run this to set the postgres user password to 'kizilelma'
ALTER USER postgres PASSWORD 'kizilelma';

-- Verify the user exists
SELECT usename FROM pg_user WHERE usename = 'postgres';

-- Create the database if it doesn't exist
CREATE DATABASE ai_mirror;

-- Create the auth_users table
CREATE TABLE IF NOT EXISTS auth_users (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255),
    password VARCHAR(255),
    onboarding_completed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Grant privileges
GRANT ALL PRIVILEGES ON DATABASE ai_mirror TO postgres;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO postgres;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO postgres;

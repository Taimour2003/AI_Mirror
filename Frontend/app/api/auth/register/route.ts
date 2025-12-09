// app/api/auth/register/route.ts

import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Pool } from "pg";

export async function POST(req: Request) {
  let tempPool: Pool | null = null;
  
  try {
    const body = await req.json();
    const { name, email, password } = body;

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "All fields are required" },
        { status: 400 }
      );
    }

    // Create direct database connection
    tempPool = new Pool({
      user: 'postgres',
      host: 'localhost',
      database: 'ai_mirror',
      password: 'kizilelma',
      port: 5432,
    });

    // ✅ Ensure auth_users table exists with onboarding_completed field
    await tempPool.query(`
      CREATE TABLE IF NOT EXISTS auth_users (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        onboarding_completed BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    // 🔎 Email already exist?
    const existingUser = await tempPool.query(
      "SELECT id FROM auth_users WHERE email = $1",
      [email]
    );

    if (existingUser.rows.length > 0) {
      return NextResponse.json(
        { error: "User already exists" },
        { status: 400 }
      );
    }

    // ✅ Check if OTP is verified
    const otpCheck = await tempPool.query(
      `SELECT * FROM otp_verifications 
       WHERE email = $1 
       AND verified = TRUE 
       ORDER BY created_at DESC 
       LIMIT 1`,
      [email]
    );

    if (otpCheck.rows.length === 0) {
      return NextResponse.json(
        { error: "Email not verified. Please verify your email first." },
        { status: 400 }
      );
    }

    // 🔐 Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // 📝 Insert new user (NEW TABLE: auth_users)
    const result = await tempPool.query(
      `
        INSERT INTO auth_users (name, email, password, onboarding_completed)
        VALUES ($1, $2, $3, $4)
        RETURNING id, name, email
      `,
      [name, email, hashedPassword, false]
    );

    // 🗑️ Delete used OTP records
    await tempPool.query(
      `DELETE FROM otp_verifications WHERE email = $1`,
      [email]
    );

    return NextResponse.json(
      {
        success: true,
        message: "User registered successfully",
        user: result.rows[0],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Signup Error:", err);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  } finally {
    // Clean up the database connection
    if (tempPool) {
      await tempPool.end();
    }
  }
}

// app/api/auth/register/route.ts

import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { pool } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 }
      );
    }

    // ✅ Use Django's standard auth_user table

    // 🔎 Email already exist?
    const existingUser = await pool.query(
      "SELECT id FROM auth_user WHERE email = $1",
      [email]
    );

    if (existingUser.rows.length > 0) {
      return NextResponse.json(
        { error: "User already exists" },
        { status: 400 }
      );
    }

    // ✅ Check if OTP is verified
    const otpCheck = await pool.query(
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

    // ✅ Insert into Django's standard auth_user table
    const result = await pool.query(
      `
        INSERT INTO auth_user (username, email, password, is_active, is_staff, is_superuser, first_name, last_name, date_joined, last_login)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NULL)
        RETURNING id, email
      `,
      [email, email, hashedPassword, true, false, false, '', '', ]
    );

    // 🗑️ Delete used OTP records
    await pool.query(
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
  }
}

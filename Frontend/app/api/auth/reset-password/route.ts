import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { Pool } from "pg";

export async function POST(req: Request) {
  let tempPool: Pool | null = null;
  
  try {
    const body = await req.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters" },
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

    // Check if user exists
    const userCheck = await tempPool.query(
      "SELECT id FROM auth_users WHERE email = $1",
      [email]
    );

    if (userCheck.rows.length === 0) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    // Check if OTP was verified (security check)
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

    // Hash new password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Update password
    await tempPool.query(
      "UPDATE auth_users SET password = $1 WHERE email = $2",
      [hashedPassword, email]
    );

    // Delete used OTP records for this email
    await tempPool.query(
      "DELETE FROM otp_verifications WHERE email = $1",
      [email]
    );

    console.log(`✅ Password reset successful for ${email}`);

    return NextResponse.json(
      {
        success: true,
        message: "Password reset successful",
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Reset password error:", err);
    return NextResponse.json(
      { error: "Failed to reset password" },
      { status: 500 }
    );
  } finally {
    if (tempPool) {
      await tempPool.end();
    }
  }
}

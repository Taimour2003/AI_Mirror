import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

const DJANGO_BACKEND_URL =
  process.env.NEXT_PUBLIC_DJANGO_BACKEND_URL || "http://localhost:8000";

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

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      );
    }

    // Check if OTP was verified (security check)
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

    // Delegate hashing/storage to Django so password format matches Django auth.
    const djangoResponse = await fetch(`${DJANGO_BACKEND_URL}/api/reset-password/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
    });

    const djangoData = await djangoResponse.json().catch(() => ({}));

    if (!djangoResponse.ok) {
      return NextResponse.json(
        { error: djangoData?.error || "Failed to reset password" },
        { status: djangoResponse.status }
      );
    }

    // Delete used OTP records for this email
    await pool.query(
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

  }
}

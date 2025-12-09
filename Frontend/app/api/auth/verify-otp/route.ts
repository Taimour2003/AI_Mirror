import { NextResponse } from "next/server";
import { Pool } from "pg";

export async function POST(req: Request) {
  let tempPool: Pool | null = null;
  
  try {
    const body = await req.json();
    const { email, otp } = body;

    if (!email || !otp) {
      return NextResponse.json(
        { error: "Email and OTP are required" },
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

    // Verify OTP
    const result = await tempPool.query(
      `SELECT * FROM otp_verifications 
       WHERE email = $1 
       AND otp = $2 
       AND expires_at > NOW() 
       AND verified = FALSE 
       ORDER BY created_at DESC 
       LIMIT 1`,
      [email, otp]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: "Invalid or expired OTP" },
        { status: 400 }
      );
    }

    // Mark OTP as verified
    await tempPool.query(
      `UPDATE otp_verifications 
       SET verified = TRUE 
       WHERE id = $1`,
      [result.rows[0].id]
    );

    return NextResponse.json(
      {
        success: true,
        message: "OTP verified successfully",
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Verify OTP Error:", err);
    return NextResponse.json(
      { error: "Failed to verify OTP" },
      { status: 500 }
    );
  } finally {
    if (tempPool) {
      await tempPool.end();
    }
  }
}

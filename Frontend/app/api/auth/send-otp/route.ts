import { NextResponse } from "next/server";
import { Pool } from "pg";
import nodemailer from "nodemailer";

// Generate 6-digit OTP
function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function POST(req: Request) {
  let tempPool: Pool | null = null;
  
  try {
    const body = await req.json();
    const { email, name } = body;

    if (!email) {
      return NextResponse.json(
        { error: "Email is required" },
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

    // Create OTP table if it doesn't exist
    await tempPool.query(`
      CREATE TABLE IF NOT EXISTS otp_verifications (
        id SERIAL PRIMARY KEY,
        email TEXT NOT NULL,
        otp TEXT NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        verified BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    // Delete any existing unverified OTPs for this email
    const deleteResult = await tempPool.query(
      `DELETE FROM otp_verifications 
       WHERE email = $1 AND verified = FALSE`,
      [email]
    );
    console.log(`🗑️ Deleted ${deleteResult.rowCount} old OTPs for ${email}`);

    // Generate OTP
    const otp = generateOTP();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    console.log(`📧 Generated OTP ${otp} for ${email}, expires at ${expiresAt}`);

    // Store OTP in database
    const insertResult = await tempPool.query(
      `INSERT INTO otp_verifications (email, otp, expires_at) 
       VALUES ($1, $2, $3)
       RETURNING id, email, otp, expires_at`,
      [email, otp, expiresAt]
    );
    console.log(`✅ OTP inserted into database:`, insertResult.rows[0]);

    // Send email using nodemailer
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD,
      },
    });

    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: email,
      subject: 'AI Mirror - Email Verification Code',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #1b1048;">Welcome to AI Mirror!</h2>
          <p>Hi ${name || 'there'},</p>
          <p>Thank you for signing up. Please use the following verification code to complete your registration:</p>
          <div style="background-color: #f5f5f5; padding: 20px; text-align: center; margin: 20px 0;">
            <h1 style="color: #1b1048; font-size: 32px; letter-spacing: 8px; margin: 0;">${otp}</h1>
          </div>
          <p>This code will expire in 10 minutes.</p>
          <p>If you didn't request this code, please ignore this email.</p>
          <br>
          <p>Best regards,<br>AI Mirror Team</p>
        </div>
      `,
    };

    await transporter.sendMail(mailOptions);

    return NextResponse.json(
      {
        success: true,
        message: "OTP sent successfully",
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Send OTP Error:", err);
    return NextResponse.json(
      { error: "Failed to send OTP" },
      { status: 500 }
    );
  } finally {
    if (tempPool) {
      await tempPool.end();
    }
  }
}

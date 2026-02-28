import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { pool } from "@/lib/db";

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { name, avatar } = body;

    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    // Add avatar_id column if it doesn't exist
    await pool.query(`
      ALTER TABLE auth_users 
      ADD COLUMN IF NOT EXISTS avatar_id TEXT;
    `).catch(() => {
      // Column already exists, ignore error
    });

    // Update user's name, avatar, and mark onboarding as completed
    await pool.query(
      `UPDATE auth_users 
       SET name = $1, avatar_id = $2, onboarding_completed = TRUE 
       WHERE email = $3`,
      [name, avatar, session.user.email]
    );
    
    console.log(`✅ Onboarding completed for user: ${session.user.email}, name: ${name}, avatar: ${avatar}`);
    
    return NextResponse.json({ 
      success: true,
      user: { email: session.user.email, name, avatar }
    });
  } catch (error) {
    console.error("❌ Error completing onboarding:", error);
    return NextResponse.json(
      { error: "Failed to complete onboarding" },
      { status: 500 }
    );
  }
}

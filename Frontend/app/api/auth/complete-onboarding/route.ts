import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { pool } from "@/lib/db";

const AVATAR_ID_MAP: Record<string, number> = {
  adam: 1,
  marcus: 2,
  omar: 3,
  david: 4,
};

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { name, avatar, profilePictureUrl } = body;

    if (!name) {
      return NextResponse.json({ error: "Name is required" }, { status: 400 });
    }

    const normalizedName = String(name).trim();
    const avatarId =
      typeof avatar === "number"
        ? avatar
        : typeof avatar === "string"
          ? AVATAR_ID_MAP[avatar.toLowerCase()] ?? null
          : null;
    const normalizedProfilePictureUrl =
      typeof profilePictureUrl === "string" && profilePictureUrl.trim().length > 0
        ? profilePictureUrl.trim()
        : null;

    console.log("🔍 Looking for user with email:", session.user.email);

    // Get user_id from Django's auth_user table
    const userResult = await pool.query(
      `SELECT id FROM auth_user WHERE email = $1`,
      [session.user.email]
    );

    console.log("📊 Query result:", userResult.rows);

    if (userResult.rows.length === 0) {
      console.error("❌ User not found in auth_user table");
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const user_id = userResult.rows[0].id;
    console.log("✅ Found user_id:", user_id);

    // Insert or update user profile in the profiles table
    const insertResult = await pool.query(
      `INSERT INTO public.profiles (user_id, display_name, avatar_id, profile_picture_url, onboarding_completed, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (user_id) DO UPDATE
       SET display_name = $2, avatar_id = $3, profile_picture_url = $4, onboarding_completed = $5`,
      [user_id, normalizedName, avatarId, normalizedProfilePictureUrl, true]
    );
    
    console.log(`✅ Onboarding completed for user: ${session.user.email}, name: ${normalizedName}, avatar_id: ${avatarId}, profile_picture_url: ${normalizedProfilePictureUrl}`);
    console.log("📝 Insert result:", insertResult.rowCount);
    
    return NextResponse.json({ 
      success: true,
      user: { email: session.user.email, name: normalizedName, avatar_id: avatarId, profile_picture_url: normalizedProfilePictureUrl }
    });
  } catch (error) {
    console.error("❌ Error completing onboarding:", error);
    console.error("Error details:", {
      message: error instanceof Error ? error.message : String(error),
      code: (error as any)?.code,
    });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to complete onboarding" },
      { status: 500 }
    );
  }
}

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { pool } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { name, profilePictureUrl } = body;

    if (!name || name.trim().length === 0) {
      return NextResponse.json(
        { error: "Name is required" },
        { status: 400 }
      );
    }

    // Get user_id from auth_user table
    const userResult = await pool.query(
      "SELECT id FROM public.auth_user WHERE email = $1",
      [session.user.email]
    );

    if (userResult.rows.length === 0) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    const userId = userResult.rows[0].id;
    const normalizedProfilePictureUrl =
      typeof profilePictureUrl === "string" && profilePictureUrl.trim().length > 0
        ? profilePictureUrl.trim()
        : null;

    // Update display_name in profiles table
    await pool.query(
      `INSERT INTO public.profiles (user_id, display_name, profile_picture_url, onboarding_completed)
       VALUES ($1, $2, $3, true)
       ON CONFLICT (user_id) DO UPDATE
       SET display_name = $2, profile_picture_url = $3`,
      [userId, name.trim(), normalizedProfilePictureUrl]
    );

    console.log(`✅ Profile updated for ${session.user.email}`);

    return NextResponse.json({
      success: true,
      message: "Profile updated successfully",
      name: name.trim(),
    });
  } catch (err) {
    console.error("Update profile error:", err);
    return NextResponse.json(
      { error: "Failed to update profile", details: String(err) },
      { status: 500 }
    );
  }
}

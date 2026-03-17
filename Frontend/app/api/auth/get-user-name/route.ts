import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { email } = body;

    if (!email) {
      return NextResponse.json(
        { error: "Email is required" },
        { status: 400 }
      );
    }

    // Get user_id from auth_user table
    const userResult = await pool.query(
      "SELECT id FROM public.auth_user WHERE email = $1",
      [email]
    );

    if (userResult.rows.length === 0) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    const userId = userResult.rows[0].id;

    // Get display_name, avatar_id and profile picture from profiles table
    const profileResult = await pool.query(
      "SELECT display_name, avatar_id, profile_picture_url FROM public.profiles WHERE user_id = $1",
      [userId]
    );

    if (profileResult.rows.length === 0 || !profileResult.rows[0].display_name) {
      return NextResponse.json(
        { name: email.split("@")[0], avatarId: null, profilePictureUrl: null }, // Fallback to email prefix
        { status: 200 }
      );
    }

    return NextResponse.json(
      { 
        name: profileResult.rows[0].display_name,
        avatarId: profileResult.rows[0].avatar_id,
        profilePictureUrl: profileResult.rows[0].profile_picture_url || null,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Get user name error:", err);
    return NextResponse.json(
      { error: "Failed to fetch user name" },
      { status: 500 }
    );
  }
}

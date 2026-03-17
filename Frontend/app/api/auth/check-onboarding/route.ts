import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { pool } from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Resolve user id from Django auth_user table
    const userResult = await pool.query(
      "SELECT id FROM public.auth_user WHERE email = $1",
      [session.user.email]
    );

    if (userResult.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const userId = userResult.rows[0].id;

    // Check onboarding status from profiles table
    const profileResult = await pool.query(
      "SELECT onboarding_completed, display_name FROM public.profiles WHERE user_id = $1",
      [userId]
    );

    const onboardingCompleted =
      profileResult.rows.length > 0 &&
      !!profileResult.rows[0].onboarding_completed &&
      !!profileResult.rows[0].display_name;

    return NextResponse.json({ 
      onboardingCompleted,
    });
  } catch (error) {
    console.error("Error checking onboarding status:", error);
    return NextResponse.json(
      { error: "Failed to check onboarding status" },
      { status: 500 }
    );
  }
}

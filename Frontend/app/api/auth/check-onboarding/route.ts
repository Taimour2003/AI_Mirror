import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { Pool } from "pg";

export async function GET(request: NextRequest) {
  let tempPool: Pool | null = null;
  
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Create direct database connection
    tempPool = new Pool({
      user: 'postgres',
      host: 'localhost',
      database: 'ai_mirror',
      password: 'kizilelma',
      port: 5432,
    });

    // Check onboarding status
    const result = await tempPool.query(
      "SELECT onboarding_completed FROM auth_users WHERE email = $1",
      [session.user.email]
    );

    if (result.rows.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({ 
      onboardingCompleted: result.rows[0].onboarding_completed 
    });
  } catch (error) {
    console.error("Error checking onboarding status:", error);
    return NextResponse.json(
      { error: "Failed to check onboarding status" },
      { status: 500 }
    );
  } finally {
    if (tempPool) {
      await tempPool.end();
    }
  }
}
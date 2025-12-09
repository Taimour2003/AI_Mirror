import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Onboarding state is managed client-side with localStorage
    // No database update needed since backend uses SQLite for WebSocket data only
    // NextAuth handles authentication separately
    
    console.log(`✅ Onboarding completed for user: ${session.user.email}`);
    
    return NextResponse.json({ 
      success: true,
      user: session.user.email
    });
  } catch (error) {
    console.error("❌ Error completing onboarding:", error);
    return NextResponse.json(
      { error: "Failed to complete onboarding" },
      { status: 500 }
    );
  }
}
import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";
import { Pool } from "pg";

export async function POST(req: Request) {
  let tempPool: Pool | null = null;
  
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.email) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const { name } = body;

    if (!name || name.trim().length === 0) {
      return NextResponse.json(
        { error: "Name is required" },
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

    // Update user name
    await tempPool.query(
      "UPDATE auth_users SET name = $1 WHERE email = $2",
      [name.trim(), session.user.email]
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
      { error: "Failed to update profile" },
      { status: 500 }
    );
  } finally {
    if (tempPool) {
      await tempPool.end();
    }
  }
}

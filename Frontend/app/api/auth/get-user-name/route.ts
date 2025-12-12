import { NextResponse } from "next/server";
import { Pool } from "pg";

export async function POST(req: Request) {
  let tempPool: Pool | null = null;
  
  try {
    const body = await req.json();
    const { email } = body;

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

    // Get user name from database
    const result = await tempPool.query(
      "SELECT name, avatar_id FROM auth_users WHERE email = $1",
      [email]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      name: result.rows[0].name,
      avatarId: result.rows[0].avatar_id,
    });
  } catch (err) {
    console.error("Get user name error:", err);
    return NextResponse.json(
      { error: "Failed to get user name" },
      { status: 500 }
    );
  } finally {
    if (tempPool) {
      await tempPool.end();
    }
  }
}

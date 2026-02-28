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

    // Get user name from database using the shared pool
    const result = await pool.query(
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
  }
}

import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";

const DJANGO_BACKEND_URL =
  process.env.NEXT_PUBLIC_DJANGO_BACKEND_URL || "http://localhost:8000";
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY || "dev-internal-api-key";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    const email = session?.user?.email;

    if (!email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await context.params;

    const djangoResponse = await fetch(`${DJANGO_BACKEND_URL}/api/sessions/${id}/`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Internal-API-Key": INTERNAL_API_KEY,
        "X-User-Email": email,
      },
      cache: "no-store",
    });

    const raw = await djangoResponse.text();
    let data: any = {};

    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      data = { error: raw || "Unexpected response from backend" };
    }

    return NextResponse.json(data, { status: djangoResponse.status });
  } catch (error) {
    console.error("Session detail proxy error:", error);
    return NextResponse.json(
      { error: "Failed to fetch session detail" },
      { status: 500 }
    );
  }
}

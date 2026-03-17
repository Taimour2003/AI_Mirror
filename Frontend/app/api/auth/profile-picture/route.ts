import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/auth";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.email) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const sourceUrl = searchParams.get("url");

    if (!sourceUrl) {
      return new NextResponse("Missing image url", { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return new NextResponse("Supabase env missing", { status: 500 });
    }

    const parsed = new URL(sourceUrl);
    const marker = "/storage/v1/object/";
    const markerIndex = parsed.pathname.indexOf(marker);

    if (markerIndex === -1) {
      return new NextResponse("Invalid storage url", { status: 400 });
    }

    let objectPath = parsed.pathname.slice(markerIndex + marker.length);
    if (objectPath.startsWith("public/")) {
      objectPath = objectPath.slice("public/".length);
    }

    const storageFetchUrl = `${supabaseUrl}/storage/v1/object/${objectPath}`;

    const storageResponse = await fetch(storageFetchUrl, {
      method: "GET",
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
      cache: "no-store",
    });

    if (!storageResponse.ok) {
      const errorText = await storageResponse.text();
      return new NextResponse(`Storage fetch failed: ${errorText}`, { status: 502 });
    }

    const contentType = storageResponse.headers.get("content-type") || "image/jpeg";
    const bytes = await storageResponse.arrayBuffer();

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (error) {
    console.error("Profile picture proxy error:", error);
    return new NextResponse("Failed to fetch profile picture", { status: 500 });
  }
}

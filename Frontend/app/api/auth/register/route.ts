// app/api/auth/register/route.ts

import { NextResponse } from "next/server";

const DJANGO_BACKEND_URL = process.env.NEXT_PUBLIC_DJANGO_BACKEND_URL || "http://localhost:8000";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required" },
        { status: 400 }
      );
    }

    // ✅ Call Django RegisterView endpoint
    const djangoResponse = await fetch(
      `${DJANGO_BACKEND_URL}/api/register/`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
        }),
      }
    );

    if (!djangoResponse.ok) {
      const errorData = await djangoResponse.json();
      const firstError =
        errorData?.error ||
        errorData?.detail ||
        (errorData?.errors && typeof errorData.errors === "object"
          ? Object.values(errorData.errors).flat()[0]
          : null) ||
        "Registration failed";
      return NextResponse.json(
        {
          ...errorData,
          error: String(firstError),
        },
        { status: djangoResponse.status }
      );
    }

    const data = await djangoResponse.json();

    // ✅ User created successfully with JWT tokens
    return NextResponse.json(
      {
        message: "User registered successfully",
        user: data.user,
        tokens: data.tokens,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("❌ Registration error:", error);
    return NextResponse.json(
      { error: "Registration failed. Please try again." },
      { status: 500 }
    );
  }
}

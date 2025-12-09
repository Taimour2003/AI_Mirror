// proxy.ts
import { NextRequest, NextResponse } from "next/server";

// Ab koi Clerk nahi, simple middleware jo sirf request aage bhejta hai
export default function middleware(_req: NextRequest) {
  return NextResponse.next();
}

// Matcher: kin routes par yeh middleware chale
export const config = {
  matcher: [
    // Next.js internals/static ko skip karo, baqi sab par chale
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // API routes
    "/(api|trpc)(.*)",
  ],
};

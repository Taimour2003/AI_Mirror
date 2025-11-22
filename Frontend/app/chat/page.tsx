"use client";

import { useUser, UserButton } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function ChatPage() {
  const { user, isLoaded, isSignedIn } = useUser();
  const router = useRouter();

  // Redirect unauthenticated users
  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      router.push("/sign-in");
    }
  }, [isLoaded, isSignedIn, router]);

  if (!isLoaded) {
    return (
      <main className="flex items-center justify-center min-h-screen bg-gray-50">
        <p className="text-gray-500">Verifying session...</p>
      </main>
    );
  }

  if (!isSignedIn) {
    return null; // Redirecting...
  }

  return (
    <main className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-br from-indigo-50 to-purple-100 p-6">
      <div className="max-w-2xl w-full bg-white rounded-2xl shadow-lg p-8 text-center">
        <h1 className="text-3xl font-bold mb-4 text-indigo-700">
          Hello, {user.firstName || user.username || "User"} 👋
        </h1>

        <p className="text-gray-600 mb-6">
          You’re now authenticated through Clerk. Choose how you want to talk to your AI Mirror.
        </p>

        {/* --- New Buttons Section --- */}
        <div className="flex flex-col gap-4 mt-4">
          <button
            onClick={() => router.push("/video-call")}
            className="w-full py-4 bg-indigo-600 text-white rounded-xl font-semibold shadow-md hover:bg-indigo-700 transition"
          >
            📹 Start Video Call
          </button>

          <button
            onClick={() => router.push("/voice-call")}
            className="w-full py-4 bg-purple-600 text-white rounded-xl font-semibold shadow-md hover:bg-purple-700 transition"
          >
            🎤 Start Voice Call
          </button>
        </div>

        <div className="mt-6 flex justify-center">
          <UserButton afterSignOutUrl="/" />
        </div>
      </div>
    </main>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { motion } from "framer-motion";
import { Mic, MicOff, Phone, ArrowLeft, Brain, Video } from "lucide-react";
import VoiceCallDisplay from "./VoiceCallDisplay";

export default function VoiceCallPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [showCallDisplay, setShowCallDisplay] = useState(false);

  // 🔐 Auth guard
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/sign-in");
    }
  }, [status, router]);

  const handleLogout = async () => {
    await signOut({ callbackUrl: "/sign-in" });
  };

  // ⏳ While checking auth
  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-[#1b1048] animate-pulse">Loading...</div>
      </div>
    );
  }

  const userName =
    (session?.user?.name as string | undefined) ||
    session?.user?.email?.split("@")[0] ||
    "You";

  // Define a default avatar for voice call
  const avatar = {
    id: "voice-ai",
    name: "AI Voice Assistant",
    image: "/avatars/image2.avif"
  };

  // If call started, show VoiceCallDisplay
  if (showCallDisplay) {
    return (
      <VoiceCallDisplay
        userName={userName}
        avatar={avatar}
        onEndCall={() => setShowCallDisplay(false)}
      />
    );
  }

  const SubtleGradient = () => (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
      <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-neutral-50 to-sage-50 opacity-40"></div>
      <div className="absolute -top-1/3 left-1/2 w-[800px] h-[800px] bg-gradient-radial from-primary-200/20 to-transparent rounded-full blur-3xl"></div>
    </div>
  );

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <SubtleGradient />

      {/* Header */}
      <header className="relative z-50 w-full bg-white/70 backdrop-blur-xl border-b border-neutral-200/80 shadow-sm">
        <div className="max-w-7xl mx-auto px-8 py-5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push("/dashboard")}
              className="p-2.5 hover:bg-neutral-100 rounded-xl transition-all hover:scale-105"
            >
              <ArrowLeft className="w-5 h-5 text-neutral-700" />
            </button>
            <div>
              <h1 className="text-lg font-semibold text-neutral-900">
                Voice Reflection
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Logout button */}
            <button
              onClick={handleLogout}
              className="px-4 py-2 bg-neutral-100 border border-neutral-300 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-200 transition-colors"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center gap-8 max-w-7xl w-full mx-auto px-8 py-10">
        {/* AI Avatar */}
        <motion.div
          className="relative w-56 h-56 rounded-full bg-gradient-to-br from-primary-900 via-primary-700 to-primary-600 flex items-center justify-center mb-10 shadow-2xl"
          animate={{ scale: [1, 1.05, 1] }}
          transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        >
          <div className="absolute inset-0 rounded-full bg-gradient-to-br from-white/10 to-transparent"></div>
          <Brain className="w-28 h-28 text-white relative z-10" />
          <div className="absolute inset-0 rounded-full border-4 border-white/20"></div>
        </motion.div>

        {/* Title */}
        <div className="text-center mb-8">
          <h2 className="text-4xl font-bold text-neutral-900 mb-3">
            Ready for Voice Call?
          </h2>
          <p className="text-lg text-neutral-600">
            Start a voice conversation with AI Mirror
          </p>
        </div>

        {/* Start Call Button */}
        <button
          onClick={() => setShowCallDisplay(true)}
          className="group relative px-12 py-6 rounded-2xl bg-gradient-to-br from-primary-900 to-primary-700 text-white hover:shadow-2xl hover:scale-110 transition-all duration-300 flex items-center gap-3"
        >
          <div className="absolute inset-0 bg-white/0 group-hover:bg-white/10 rounded-2xl transition-colors"></div>
          <Phone className="w-7 h-7 relative z-10" />
          <span className="text-xl font-semibold relative z-10">Start Voice Call</span>
        </button>

        {/* Info Text */}
        <div className="flex items-center gap-3 px-6 py-3 bg-gradient-to-r from-sage-50 to-primary-50 border border-sage-200 rounded-2xl shadow-sm">
          <p className="text-sm text-neutral-700">
            AI Mirror will listen and respond to your voice
          </p>
        </div>
      </main>
    </div>
  );
}

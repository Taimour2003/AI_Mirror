"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { motion } from "framer-motion";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Phone,
  ArrowLeft,
  Brain,
} from "lucide-react";

export default function VideoCallPage() {
  const router = useRouter();
  const { data: session, status } = useSession();

  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOn, setIsVideoOn] = useState(true);
  const [callDuration, setCallDuration] = useState(0);
  const [currentEmotion, setCurrentEmotion] = useState("Calm");

  // 🔐 Auth guard
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/sign-in");
    }
  }, [status, router]);

  // ⏱ Call duration timer
  useEffect(() => {
    const timer = setInterval(() => setCallDuration((prev) => prev + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs
      .toString()
      .padStart(2, "0")}`;
  };

  // ⏳ Loading state
  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-[#1b1048] animate-pulse">Loading...</div>
      </div>
    );
  }

  const fullName =
    (session?.user?.name as string | undefined) ||
    session?.user?.email?.split("@")[0] ||
    "You";

  const initial = fullName.charAt(0).toUpperCase();

  const handleEndCall = () => {
    router.push("/dashboard");
  };

  const handleLogout = async () => {
    await signOut({ callbackUrl: "/sign-in" });
  };

  const SubtleGradient = () => (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
      <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-neutral-50 to-sage-50 opacity-40"></div>
      <div className="absolute -top-1/3 -right-1/3 w-[800px] h-[800px] bg-gradient-radial from-accent-200/20 to-transparent rounded-full blur-3xl"></div>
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
                Video Reflection
              </h1>
              <div className="flex items-center gap-2 text-xs text-neutral-600">
                <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></div>
                <span className="font-semibold">
                  {formatDuration(callDuration)}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="px-4 py-2 bg-sage-50 border border-sage-200 rounded-xl">
              <span className="text-sm font-semibold text-sage-800">
                Active Session
              </span>
            </div>

            {/* Small user chip + logout */}
            <div className="hidden md:flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary-900 to-primary-700 flex items-center justify-center text-white text-sm font-semibold">
                {initial}
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-neutral-900 leading-tight">
                  {fullName}
                </span>
                <button
                  onClick={handleLogout}
                  className="text-[11px] text-red-600 hover:text-red-700 font-semibold"
                >
                  Logout
                </button>
              </div>
            </div>

            {/* Mobile Logout */}
            <button
              onClick={handleLogout}
              className="md:hidden px-3 py-1.5 bg-neutral-100 border border-neutral-300 rounded-lg text-[11px] font-semibold text-neutral-800 hover:bg-neutral-200 transition-colors"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex gap-6 max-w-7xl w-full mx-auto px-8 py-8">
        {/* User Camera / Avatar Area */}
        <div className="flex-1 bg-gradient-to-br from-neutral-50 to-neutral-100 rounded-3xl border border-neutral-200 overflow-hidden flex items-center justify-center shadow-xl relative">
          {isVideoOn ? (
            <div className="text-center">
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.5 }}
                className="w-48 h-48 rounded-full bg-gradient-to-br from-white to-neutral-100 border-4 border-neutral-200 flex items-center justify-center mx-auto mb-5 shadow-2xl"
              >
                <span className="text-7xl font-bold bg-gradient-to-br from-primary-900 to-primary-700 bg-clip-text text-transparent">
                  {initial}
                </span>
              </motion.div>
              <p className="text-neutral-900 font-semibold text-xl mb-1">
                {fullName}
              </p>
              <p className="text-neutral-600 text-sm">Your Reflection Space</p>
            </div>
          ) : (
            <div className="text-center">
              <div className="w-24 h-24 bg-neutral-200 rounded-3xl flex items-center justify-center mx-auto mb-5 shadow-lg">
                <VideoOff className="w-12 h-12 text-neutral-500" />
              </div>
              <p className="text-neutral-700 font-semibold text-lg">
                Camera Off
              </p>
              <p className="text-neutral-500 text-sm mt-1">
                Enable video to continue
              </p>
            </div>
          )}
        </div>

        {/* AI Avatar Side */}
        <div className="flex-1 bg-gradient-to-br from-primary-50 via-primary-100/50 to-sage-50 rounded-3xl border border-primary-200/50 overflow-hidden flex flex-col items-center justify-center relative shadow-xl">
          <motion.div
            className="relative w-56 h-56 rounded-full bg-gradient-to-br from-primary-900 via-primary-700 to-primary-600 flex items-center justify-center shadow-2xl mb-6"
            animate={{ scale: [1, 1.05, 1] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          >
            <div className="absolute inset-0 rounded-full bg-gradient-to-br from-white/10 to-transparent"></div>
            <Brain className="w-28 h-28 text-white relative z-10" />
            <div className="absolute inset-0 rounded-full border-4 border-white/20"></div>
          </motion.div>

          <p className="text-neutral-900 font-semibold text-xl mb-1">
            AI Mirror
          </p>
          <p className="text-neutral-600 text-sm">Your Empathetic Companion</p>

          {/* Emotion Detection */}
          <div className="absolute bottom-8 left-8 right-8">
            <div className="bg-white/95 backdrop-blur-xl border-2 border-primary-200 rounded-2xl p-6 shadow-2xl">
              <p className="text-xs font-bold text-neutral-600 mb-3 uppercase tracking-wider">
                Detected Emotion
              </p>
              <div className="flex items-center gap-3 mb-3">
                <div className="w-3 h-3 bg-sage-500 rounded-full animate-pulse shadow-lg"></div>
                <p className="text-2xl font-bold text-neutral-900">
                  {currentEmotion}
                </p>
              </div>
              <div className="w-full bg-neutral-100 rounded-full h-2 overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: "75%" }}
                  transition={{ duration: 1, ease: "easeOut" }}
                  className="h-full bg-gradient-to-r from-sage-400 to-sage-600 rounded-full"
                ></motion.div>
              </div>
              <p className="text-xs text-neutral-500 mt-2">Confidence: 75%</p>
            </div>
          </div>
        </div>
      </main>

      {/* Controls */}
      <div className="relative z-50 pb-10">
        <div className="max-w-7xl mx-auto px-8">
          <motion.div
            initial={{ y: 20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.5 }}
            className="bg-white/90 backdrop-blur-xl border border-neutral-200 rounded-3xl p-7 shadow-2xl flex items-center justify-center gap-6 mx-auto w-fit"
          >
            <button
              onClick={() => setIsMuted((prev) => !prev)}
              className={`group relative p-6 rounded-2xl ${
                isMuted
                  ? "bg-red-500"
                  : "bg-gradient-to-br from-primary-900 to-primary-700"
              } text-white hover:shadow-2xl hover:scale-110 transition-all duration-300`}
            >
              <div className="absolute inset-0 bg-white/0 group-hover:bg-white/10 rounded-2xl transition-colors"></div>
              {isMuted ? (
                <MicOff className="w-7 h-7 relative z-10" />
              ) : (
                <Mic className="w-7 h-7 relative z-10" />
              )}
            </button>

            <button
              onClick={() => setIsVideoOn((prev) => !prev)}
              className={`group relative p-6 rounded-2xl ${
                !isVideoOn
                  ? "bg-red-500"
                  : "bg-gradient-to-br from-primary-900 to-primary-700"
              } text-white hover:shadow-2xl hover:scale-110 transition-all duration-300`}
            >
              <div className="absolute inset-0 bg-white/0 group-hover:bg-white/10 rounded-2xl transition-colors"></div>
              {isVideoOn ? (
                <Video className="w-7 h-7 relative z-10" />
              ) : (
                <VideoOff className="w-7 h-7 relative z-10" />
              )}
            </button>

            <button
              onClick={handleEndCall}
              className="group relative p-6 rounded-2xl bg-gradient-to-br from-red-500 to-red-600 text-white hover:shadow-2xl hover:scale-110 transition-all duration-300"
            >
              <div className="absolute inset-0 bg-white/0 group-hover:bg-white/10 rounded-2xl transition-colors"></div>
              <Phone className="w-7 h-7 rotate-135 relative z-10" />
            </button>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

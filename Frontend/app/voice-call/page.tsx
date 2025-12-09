"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { motion } from "framer-motion";
import { Mic, MicOff, Phone, ArrowLeft, Brain, Video } from "lucide-react";

interface TranscriptMessage {
  id: string;
  speaker: "user" | "ai";
  text: string;
  emotion?: string;
}

export default function VoiceCallPage() {
  const router = useRouter();
  const { data: session, status } = useSession();

  const [isMuted, setIsMuted] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptMessage[]>([
    {
      id: "1",
      speaker: "ai",
      text: "I'm listening. Share what's on your mind.",
      emotion: "calm",
    },
  ]);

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

  // 🎚 Fake audio visualizer animation
  useEffect(() => {
    const interval = setInterval(
      () => setAudioLevel(Math.random() * 100),
      100
    );
    return () => clearInterval(interval);
  }, []);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs
      .toString()
      .padStart(2, "0")}`;
  };

  const handleEndCall = () => {
    router.push("/dashboard");
  };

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
      <main className="relative z-10 flex-1 flex gap-8 max-w-7xl w-full mx-auto px-8 py-10">
        {/* Center - Audio Visualization */}
        <div className="flex-1 flex flex-col items-center justify-center">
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

          {/* Audio Visualizer */}
          <div className="relative bg-white/80 backdrop-blur-sm border border-neutral-200 rounded-3xl px-12 py-8 shadow-xl mb-10">
            <div className="flex items-end justify-center gap-2 h-24">
              {[...Array(32)].map((_, i) => {
                const baseHeight = 12 + (i % 7) * 4;
                const variation =
                  Math.sin((audioLevel + i * 10) / 15) * 16;
                const height = Math.max(8, baseHeight + variation);
                const delay = i * 0.02;
                return (
                  <motion.div
                    key={i}
                    className="w-1.5 bg-gradient-to-t from-sage-400 via-sage-600 to-primary-600 rounded-full shadow-sm"
                    animate={{ height: `${height}px` }}
                    transition={{
                      duration: 0.3,
                      ease: "easeOut",
                      delay,
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Status Text */}
          <div className="flex items-center gap-3 px-6 py-3 bg-gradient-to-r from-sage-50 to-primary-50 border border-sage-200 rounded-2xl mb-10 shadow-sm">
            <div className="w-3 h-3 bg-sage-500 rounded-full animate-pulse shadow-lg"></div>
            <p className="text-base font-semibold text-neutral-800">
              AI Mirror is listening… speak freely
            </p>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-6">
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
              onClick={() => router.push("/video-call")}
              className="group relative p-6 rounded-2xl bg-gradient-to-br from-accent-500 to-accent-600 text-white hover:shadow-2xl hover:scale-110 transition-all duration-300"
              title="Switch to Video Call"
            >
              <div className="absolute inset-0 bg-white/0 group-hover:bg-white/10 rounded-2xl transition-colors"></div>
              <Video className="w-7 h-7 relative z-10" />
            </button>

            <button
              onClick={handleEndCall}
              className="group relative p-6 rounded-2xl bg-gradient-to-br from-red-500 to-red-600 text-white hover:shadow-2xl hover:scale-110 transition-all duration-300"
            >
              <div className="absolute inset-0 bg-white/0 group-hover:bg-white/10 rounded-2xl transition-colors"></div>
              <Phone className="w-7 h-7 rotate-135 relative z-10" />
            </button>
          </div>
        </div>

        {/* Right Sidebar - Live Transcript */}
        <div className="w-[420px]">
          <div className="bg-white/90 backdrop-blur-xl border border-neutral-200 rounded-3xl p-8 h-full shadow-2xl">
            <div className="flex items-center justify-between mb-8">
              <h3 className="text-2xl font-semibold text-neutral-900 tracking-tight">
                Live Transcript
              </h3>
              <div className="px-3 py-1 bg-sage-100 rounded-full">
                <span className="text-xs font-bold text-sage-800">
                  {transcript.length}
                </span>
              </div>
            </div>

            <div className="space-y-5 overflow-y-auto max-h-[calc(100vh-280px)] pr-2 custom-scrollbar">
              {transcript.map((msg, i) => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.1, duration: 0.3 }}
                  className={
                    msg.speaker === "ai" ? "text-left" : "text-right"
                  }
                >
                  <div
                    className={`inline-block max-w-[85%] p-5 rounded-3xl shadow-md ${
                      msg.speaker === "ai"
                        ? "bg-gradient-to-br from-primary-50 to-sage-50 border border-primary-200"
                        : "bg-gradient-to-br from-neutral-100 to-neutral-50 border border-neutral-200"
                    }`}
                  >
                    <p className="text-xs font-bold text-neutral-600 mb-2 uppercase tracking-wider">
                      {msg.speaker === "ai"
                        ? "🧠 AI Mirror"
                        : `👤 ${userName}`}
                    </p>
                    <p className="text-sm text-neutral-800 leading-relaxed">
                      {msg.text}
                    </p>
                    {msg.emotion && (
                      <div className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 bg-white/80 backdrop-blur-sm border border-sage-200 rounded-full">
                        <div className="w-1.5 h-1.5 bg-sage-500 rounded-full"></div>
                        <span className="text-xs font-semibold text-sage-800">
                          {msg.emotion}
                        </span>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

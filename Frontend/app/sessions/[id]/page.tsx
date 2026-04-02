"use client";

import { useRouter, useParams } from "next/navigation";
import { useState, useEffect } from "react";
import { useSession, signOut } from "next-auth/react";
import { motion } from "framer-motion";
import {
  Mic,
  MessageSquare,
  Video,
  ArrowLeft,
  Clock,
  Calendar,
  Heart,
  Brain,
  TrendingUp,
  FileText,
  Sparkles,
} from "lucide-react";
import { BackendSession, SessionDetailView, mapToSessionDetail } from "@/app/utils/sessionDisplay";

export default function SessionDetailPage() {
  const router = useRouter();
  const params = useParams();
  const { data: session, status } = useSession();
  const [displayName, setDisplayName] = useState<string>("Friend");
  const [sessionData, setSessionData] = useState<SessionDetailView | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState(true);

  // 🔐 AUTH GUARD
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/sign-in");
    }
  }, [status, router]);

  // 🧑‍💼 Set user name from session/localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const localName = localStorage.getItem("userName");
      const fallbackName =
        (session?.user?.name as string) ||
        session?.user?.email?.split("@")[0] ||
        "Friend";
      setDisplayName(localName || fallbackName);
    }
  }, [session]);

  const sessionId = String(params?.id || "");

  useEffect(() => {
    const loadSessionDetail = async () => {
      if (status !== "authenticated" || !sessionId) return;

      setIsLoadingSession(true);
      try {
        const response = await fetch(`/api/sessions/${sessionId}`, {
          method: "GET",
          cache: "no-store",
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || "Failed to load session detail");
        }

        setSessionData(mapToSessionDetail(data as BackendSession));
      } catch (error) {
        console.error("Error loading session detail:", error);
        setSessionData(null);
      } finally {
        setIsLoadingSession(false);
      }
    };

    loadSessionDetail();
  }, [status, sessionId]);

  // ⏳ Page loading while checking session
  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="text-primary-900 animate-pulse font-semibold">
          Loading session details...
        </div>
      </div>
    );
  }

  if (isLoadingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="text-primary-900 animate-pulse font-semibold">
          Loading session details...
        </div>
      </div>
    );
  }

  // 🚪 Logout
  const handleLogout = async () => {
    await signOut({ callbackUrl: "/" });
  };

  const userEmail = session?.user?.email || "";

  if (!sessionData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="text-center">
          <h2 className="text-2xl font-semibold text-neutral-900">Session not found</h2>
          <button
            onClick={() => router.push("/sessions")}
            className="mt-4 px-4 py-2 bg-neutral-100 border border-neutral-300 rounded-xl text-sm font-semibold text-neutral-800 hover:bg-neutral-200 transition-colors"
          >
            Back to Sessions
          </button>
        </div>
      </div>
    );
  }

  const SubtleGradient = () => (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
      <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-neutral-50 to-sage-50 opacity-40"></div>
      <div className="absolute -top-1/4 -right-1/4 w-[600px] h-[600px] bg-gradient-to-br from-primary-200/20 to-accent-200/20 rounded-full blur-3xl"></div>
      <div className="absolute -bottom-1/4 -left-1/4 w-[600px] h-[600px] bg-gradient-to-br from-sage-200/20 to-primary-200/20 rounded-full blur-3xl"></div>
    </div>
  );

  return (
    <div className="min-h-screen bg-neutral-50">
      <SubtleGradient />

      {/* HEADER */}
      <header className="relative z-50 w-full border-b border-neutral-200/80 bg-white/70 backdrop-blur-xl sticky top-0 shadow-sm">
        <div className="max-w-7xl mx-auto px-8 py-5 flex items-center justify-between">
          <div
            className="flex items-center gap-2 cursor-pointer"
            onClick={() => router.push("/dashboard")}
          >
            <div className="flex items-end justify-center flex-shrink-0 pb-0.5 ml-1 mt-1">
              <img
                src="/logo2.svg"
                alt="AI Mirror"
                className="w-12 h-12 object-contain"
              />
            </div>
            <div className="flex flex-col justify-center">
              <h1 className="text-lg font-semibold text-neutral-900 tracking-tight leading-tight">
                AI Mirror
              </h1>
              <p className="text-xs text-neutral-600 font-medium leading-tight">
                Session Details
              </p>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="hidden md:block text-right">
              <p className="text-sm font-semibold text-neutral-900">
                {displayName}
              </p>
              <p className="text-xs text-neutral-600">{userEmail}</p>
            </div>

            <button
              onClick={handleLogout}
              className="px-4 py-2 bg-neutral-100 border border-neutral-300 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-200 transition-colors"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-8 py-10">
        {/* Back Button */}
        <button
          onClick={() => router.push("/sessions")}
          className="flex items-center gap-2 text-sm font-semibold text-neutral-700 hover:text-primary-900 mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Sessions
        </button>

        {/* Session Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="bg-gradient-to-br from-white via-white to-primary-50/30 border border-neutral-200 rounded-3xl p-8 shadow-xl mb-8"
        >
          <div className="flex items-start gap-6">
            {/* Icon */}
            <div
              className={`w-20 h-20 rounded-3xl flex items-center justify-center shadow-lg ${
                sessionData.type === "voice"
                  ? "bg-primary-600"
                  : sessionData.type === "video"
                  ? "bg-accent-600"
                  : "bg-sage-600"
              }`}
            >
              {sessionData.type === "voice" && (
                <Mic className="w-10 h-10 text-white" />
              )}
              {sessionData.type === "video" && (
                <Video className="w-10 h-10 text-white" />
              )}
              {sessionData.type === "text" && (
                <MessageSquare className="w-10 h-10 text-white" />
              )}
            </div>

            {/* Info */}
            <div className="flex-1">
              <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/80 border border-neutral-200 rounded-full text-xs font-semibold text-neutral-700 mb-3">
                {sessionData.type === "voice" && <Mic className="w-3 h-3" />}
                {sessionData.type === "video" && <Video className="w-3 h-3" />}
                {sessionData.type === "text" && <MessageSquare className="w-3 h-3" />}
                {sessionData.type.charAt(0).toUpperCase() + sessionData.type.slice(1)} Session
              </div>
              <h1 className="text-3xl font-bold text-neutral-900 mb-2">
                {sessionData.emotion}
              </h1>
              <div className="flex items-center gap-6 text-sm text-neutral-600">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  {sessionData.date}
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  {sessionData.time}
                </div>
                <span className="font-semibold">{sessionData.duration}</span>
              </div>
            </div>

            {/* Sentiment Score */}
            <div className="text-center">
              <div
                className={`inline-flex items-center justify-center w-24 h-24 rounded-2xl text-3xl font-bold ${
                  sessionData.sentiment >= 0.7
                    ? "bg-sage-100 text-sage-800"
                    : sessionData.sentiment >= 0.5
                    ? "bg-accent-100 text-accent-800"
                    : "bg-primary-100 text-primary-800"
                }`}
              >
                {Math.round(sessionData.sentiment * 100)}%
              </div>
              <p className="text-xs text-neutral-600 mt-2 font-semibold">Positive</p>
            </div>
          </div>
        </motion.div>

        {/* Content Grid */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Left Column - Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Summary */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1, duration: 0.6 }}
              className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-lg"
            >
              <div className="flex items-center gap-3 mb-4">
                <FileText className="w-5 h-5 text-primary-700" />
                <h2 className="text-xl font-semibold text-neutral-900">Session Summary</h2>
              </div>
              <p className="text-neutral-700 bg-neutral-50 rounded-xl p-4 border border-neutral-200">
                {sessionData.notes}
              </p>
            </motion.div>

            {/* Transcript */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.6 }}
              className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-lg"
            >
              <div className="flex items-center gap-3 mb-4">
                <MessageSquare className="w-5 h-5 text-accent-600" />
                <h2 className="text-xl font-semibold text-neutral-900">Session Transcript</h2>
              </div>
              {sessionData.messages.length > 0 ? (
                <div className="space-y-3 max-h-[28rem] overflow-y-auto pr-1">
                  {sessionData.messages.map((entry, index) => {
                    const isAssistant = entry.role === "assistant";
                    return (
                      <div
                        key={`${entry.created_at || "msg"}-${index}`}
                        className={`flex ${isAssistant ? "justify-start" : "justify-end"}`}
                      >
                        <div
                          className={`max-w-[88%] rounded-2xl px-4 py-3 border ${
                            isAssistant
                              ? "bg-primary-50 border-primary-200"
                              : "bg-sage-50 border-sage-200"
                          }`}
                        >
                          <p
                            className={`text-xs font-semibold mb-1 ${
                              isAssistant ? "text-primary-800" : "text-sage-800"
                            }`}
                          >
                            {isAssistant ? "AI Mirror" : "You"}
                          </p>
                          <p className="text-sm text-neutral-800 leading-relaxed whitespace-pre-wrap">
                            {entry.content}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-neutral-700 leading-relaxed whitespace-pre-wrap">
                  {sessionData.transcript}
                </p>
              )}
            </motion.div>

            {/* Key Insights */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.6 }}
              className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-lg"
            >
              <div className="flex items-center gap-3 mb-4">
                <Brain className="w-5 h-5 text-sage-600" />
                <h2 className="text-xl font-semibold text-neutral-900">Key Insights</h2>
              </div>
              <ul className="space-y-3">
                {sessionData.insights.map((insight, index) => (
                  <li key={index} className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-sage-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Sparkles className="w-3 h-3 text-sage-700" />
                    </div>
                    <span className="text-neutral-700">{insight}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          </div>

          {/* Right Column - Stats & Recommendations */}
          <div className="space-y-6">
            {/* Emotion Breakdown */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.6 }}
              className="bg-white border border-neutral-200 rounded-2xl p-6 shadow-lg"
            >
              <div className="flex items-center gap-3 mb-6">
                <Heart className="w-5 h-5 text-primary-700" />
                <h2 className="text-lg font-semibold text-neutral-900">Emotion Analysis</h2>
              </div>
              <div className="space-y-4">
                {Object.entries(sessionData.emotions).map(([emotion, value]) => (
                  <div key={emotion}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-semibold text-neutral-700 capitalize">
                        {emotion}
                      </span>
                      <span className="text-sm font-bold text-neutral-900">
                        {Math.round((value as number) * 100)}%
                      </span>
                    </div>
                    <div className="h-2 bg-neutral-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-primary-500 to-sage-500 rounded-full transition-all"
                        style={{ width: `${(value as number) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>

            {/* Recommendations */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.6 }}
              className="bg-gradient-to-br from-primary-50 to-sage-50 border border-primary-200 rounded-2xl p-6 shadow-lg"
            >
              <div className="flex items-center gap-3 mb-4">
                <TrendingUp className="w-5 h-5 text-primary-700" />
                <h2 className="text-lg font-semibold text-neutral-900">Recommendations</h2>
              </div>
              <ul className="space-y-3">
                {sessionData.recommendations.map((rec, index) => (
                  <li key={index} className="flex items-start gap-3">
                    <div className="w-6 h-6 rounded-full bg-primary-600 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="text-white text-xs font-bold">{index + 1}</span>
                    </div>
                    <span className="text-neutral-800 text-sm">{rec}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          </div>
        </div>
      </main>
    </div>
  );
}

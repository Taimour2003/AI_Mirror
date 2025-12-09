"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { useSession, signOut } from "next-auth/react";
import { motion } from "framer-motion";
import {
  Mic,
  MessageSquare,
  Video,
  Search,
  Calendar,
  Filter,
  ArrowLeft,
  Clock,
} from "lucide-react";

export default function SessionsPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [displayName, setDisplayName] = useState<string>("Friend");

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

  // ⏳ Page loading while checking session
  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="text-primary-900 animate-pulse font-semibold">
          Loading your sessions...
        </div>
      </div>
    );
  }

  // 🚪 Logout
  const handleLogout = async () => {
    await signOut({ callbackUrl: "/" });
  };

  const userEmail = session?.user?.email || "";

  // Extended session data
  const allSessions = [
    {
      id: 1,
      date: "Dec 2, 2025",
      time: "2:30 PM",
      emotion: "Calm & reflective",
      sentiment: 0.75,
      type: "voice",
      duration: "12 min",
      notes: "Discussed work stress and coping mechanisms",
    },
    {
      id: 2,
      date: "Dec 1, 2025",
      time: "10:15 AM",
      emotion: "Happy & energized",
      sentiment: 0.88,
      type: "text",
      duration: "8 min",
      notes: "Morning motivation and goal setting",
    },
    {
      id: 3,
      date: "Nov 30, 2025",
      time: "6:45 PM",
      emotion: "Anxious but hopeful",
      sentiment: 0.45,
      type: "video",
      duration: "15 min",
      notes: "Explored anxiety triggers and relaxation techniques",
    },
    {
      id: 4,
      date: "Nov 29, 2025",
      time: "3:20 PM",
      emotion: "Neutral & contemplative",
      sentiment: 0.62,
      type: "text",
      duration: "10 min",
      notes: "Daily check-in and reflection",
    },
    {
      id: 5,
      date: "Nov 28, 2025",
      time: "9:00 AM",
      emotion: "Excited & motivated",
      sentiment: 0.92,
      type: "voice",
      duration: "14 min",
      notes: "Planning new projects and opportunities",
    },
    {
      id: 6,
      date: "Nov 27, 2025",
      time: "7:30 PM",
      emotion: "Tired but satisfied",
      sentiment: 0.68,
      type: "video",
      duration: "11 min",
      notes: "End of day wind-down session",
    },
    {
      id: 7,
      date: "Nov 26, 2025",
      time: "1:15 PM",
      emotion: "Frustrated & overwhelmed",
      sentiment: 0.38,
      type: "text",
      duration: "9 min",
      notes: "Dealing with unexpected challenges",
    },
    {
      id: 8,
      date: "Nov 25, 2025",
      time: "11:45 AM",
      emotion: "Peaceful & content",
      sentiment: 0.85,
      type: "voice",
      duration: "13 min",
      notes: "Gratitude practice and appreciation",
    },
  ];

  // Filter sessions
  const filteredSessions = allSessions.filter((session) => {
    const matchesSearch =
      session.emotion.toLowerCase().includes(searchQuery.toLowerCase()) ||
      session.notes.toLowerCase().includes(searchQuery.toLowerCase()) ||
      session.date.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter =
      filterType === "all" || session.type === filterType;
    return matchesSearch && matchesFilter;
  });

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
                Session History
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
          onClick={() => router.push("/dashboard")}
          className="flex items-center gap-2 text-sm font-semibold text-neutral-700 hover:text-primary-900 mb-6 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </button>

        {/* Page Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-8"
        >
          <h1 className="text-4xl font-bold text-neutral-900 mb-2">
            Session History
          </h1>
          <p className="text-neutral-600">
            Review all your AI Mirror sessions and track your emotional journey
          </p>
        </motion.div>

        {/* Search and Filter Bar */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.6 }}
          className="bg-white/80 backdrop-blur-xl border border-neutral-200 rounded-2xl p-6 shadow-lg mb-8"
        >
          <div className="flex flex-col md:flex-row gap-4">
            {/* Search Input */}
            <div className="flex-1 relative">
              <Search className="w-5 h-5 text-neutral-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by emotion, notes, or date..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-3 border border-neutral-300 rounded-xl focus:border-primary-500 focus:ring-2 focus:ring-primary-100 outline-none transition-all"
              />
            </div>

            {/* Filter Buttons */}
            <div className="flex items-center gap-2">
              <Filter className="w-5 h-5 text-neutral-600" />
              <button
                onClick={() => setFilterType("all")}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                  filterType === "all"
                    ? "bg-primary-900 text-white"
                    : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                }`}
              >
                All
              </button>
              <button
                onClick={() => setFilterType("voice")}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                  filterType === "voice"
                    ? "bg-primary-600 text-white"
                    : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                }`}
              >
                Voice
              </button>
              <button
                onClick={() => setFilterType("video")}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                  filterType === "video"
                    ? "bg-accent-600 text-white"
                    : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                }`}
              >
                Video
              </button>
              <button
                onClick={() => setFilterType("text")}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                  filterType === "text"
                    ? "bg-sage-600 text-white"
                    : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200"
                }`}
              >
                Text
              </button>
            </div>
          </div>

          {/* Results Count */}
          <div className="mt-4 text-sm text-neutral-600">
            Showing{" "}
            <span className="font-semibold text-neutral-900">
              {filteredSessions.length}
            </span>{" "}
            {filteredSessions.length === 1 ? "session" : "sessions"}
          </div>
        </motion.div>

        {/* Sessions List */}
        <div className="space-y-4">
          {filteredSessions.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3, duration: 0.6 }}
              className="bg-white/80 backdrop-blur-xl border border-neutral-200 rounded-2xl p-12 shadow-lg text-center"
            >
              <MessageSquare className="w-16 h-16 text-neutral-300 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-neutral-900 mb-2">
                No sessions found
              </h3>
              <p className="text-neutral-600">
                Try adjusting your search or filter criteria
              </p>
            </motion.div>
          ) : (
            filteredSessions.map((s, index) => (
              <motion.div
                key={s.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  delay: 0.3 + index * 0.05,
                  duration: 0.5,
                }}
                onClick={() => router.push(`/sessions/${s.id}`)}
                className="bg-white border border-neutral-200 rounded-2xl p-6 shadow hover:shadow-xl transition-all cursor-pointer group"
              >
                <div className="flex items-start gap-6">
                  {/* ICON */}
                  <div
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-md flex-shrink-0 group-hover:scale-110 transition-transform ${
                      s.type === "voice"
                        ? "bg-primary-600"
                        : s.type === "video"
                        ? "bg-accent-600"
                        : "bg-sage-600"
                    }`}
                  >
                    {s.type === "voice" && (
                      <Mic className="w-7 h-7 text-white" />
                    )}
                    {s.type === "video" && (
                      <Video className="w-7 h-7 text-white" />
                    )}
                    {s.type === "text" && (
                      <MessageSquare className="w-7 h-7 text-white" />
                    )}
                  </div>

                  {/* CONTENT */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div className="flex-1">
                        <h3 className="text-lg font-semibold text-neutral-900 mb-1">
                          {s.emotion}
                        </h3>
                        <div className="flex items-center gap-4 text-sm text-neutral-600">
                          <div className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" />
                            {s.date}
                          </div>
                          <div className="flex items-center gap-1">
                            <Clock className="w-4 h-4" />
                            {s.time}
                          </div>
                          <span className="font-semibold">{s.duration}</span>
                        </div>
                      </div>

                      {/* Sentiment Badge */}
                      <div
                        className={`px-4 py-2 rounded-xl text-xs font-bold ${
                          s.sentiment >= 0.7
                            ? "bg-sage-100 text-sage-800"
                            : s.sentiment >= 0.5
                            ? "bg-accent-100 text-accent-800"
                            : "bg-primary-100 text-primary-800"
                        }`}
                      >
                        {Math.round(s.sentiment * 100)}% Positive
                      </div>
                    </div>

                    {/* Notes */}
                    <p className="text-sm text-neutral-700 bg-neutral-50 rounded-xl p-4 border border-neutral-200">
                      {s.notes}
                    </p>

                    {/* Type Badge */}
                    <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 bg-white border border-neutral-200 rounded-full text-xs font-semibold text-neutral-700">
                      {s.type === "voice" && <Mic className="w-3 h-3" />}
                      {s.type === "video" && <Video className="w-3 h-3" />}
                      {s.type === "text" && (
                        <MessageSquare className="w-3 h-3" />
                      )}
                      {s.type.charAt(0).toUpperCase() + s.type.slice(1)} Session
                    </div>
                  </div>
                </div>
              </motion.div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}

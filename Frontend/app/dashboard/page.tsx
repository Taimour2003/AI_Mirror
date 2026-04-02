"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { motion } from "framer-motion";
import {
  Mic,
  MessageSquare,
  Video,
  BarChart3,
  Clock,
  Brain,
  TrendingUp,
  Calendar,
  Heart,
  Sparkles,
} from "lucide-react";
import { BackendSession, SessionCardView, mapToSessionCard } from "@/app/utils/sessionDisplay";

interface WeeklyMoodPoint {
  day: string;
  label: string;
  value: number;
  topEmotion: string;
}

const WEEK_ORDER = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function getLast7DaysTemplate(): WeeklyMoodPoint[] {
  const now = new Date();
  const points: WeeklyMoodPoint[] = [];

  for (let i = 6; i >= 0; i--) {
    const date = new Date(now);
    date.setDate(now.getDate() - i);
    const day = WEEK_ORDER[date.getDay()];
    points.push({
      day,
      label: day.charAt(0),
      value: 0,
      topEmotion: "No data",
    });
  }

  return points;
}

function formatEmotionLabel(value?: string): string {
  const raw = (value || "").replace(/_/g, " ").trim();
  if (!raw) return "No data";
  return raw
    .split(" ")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function buildWeeklyMoodFromSessions(items: BackendSession[]): WeeklyMoodPoint[] {
  const template = getLast7DaysTemplate();
  const bucket = new Map<string, number[]>();
  const emotionBucket = new Map<string, Record<string, number>>();

  for (const point of template) {
    bucket.set(point.day, []);
    emotionBucket.set(point.day, {});
  }

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
  sevenDaysAgo.setHours(0, 0, 0, 0);

  for (const session of items) {
    if (!session.ended_at) continue;
    const endedDate = new Date(session.ended_at);
    if (Number.isNaN(endedDate.getTime())) continue;
    if (endedDate < sevenDaysAgo) continue;

    const day = WEEK_ORDER[endedDate.getDay()];
    const score = typeof session.sentiment === "number" ? session.sentiment : 0.5;
    const normalized = Math.max(0, Math.min(1, score));
    const values = bucket.get(day);
    if (values) {
      values.push(normalized);
    }

    const emotionCounts = emotionBucket.get(day);
    if (emotionCounts) {
      const key = String(session.dominant_emotion || "neutral").toLowerCase();
      emotionCounts[key] = (emotionCounts[key] || 0) + 1;
    }
  }

  return template.map((point) => {
    const values = bucket.get(point.day) || [];
    const emotionCounts = emotionBucket.get(point.day) || {};

    let topEmotion = "No data";
    let topCount = 0;
    for (const [emotion, count] of Object.entries(emotionCounts)) {
      if (count > topCount) {
        topCount = count;
        topEmotion = formatEmotionLabel(emotion);
      }
    }

    if (values.length === 0) {
      return {
        ...point,
        topEmotion,
      };
    }

    const average = values.reduce((acc, val) => acc + val, 0) / values.length;
    return {
      ...point,
      value: Math.round(average * 100),
      topEmotion,
    };
  });
}

export default function DashboardPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [selectedPeriod, setSelectedPeriod] = useState("week");
  const [displayName, setDisplayName] = useState<string>("Friend");
  const [userAvatar, setUserAvatar] = useState<string | null>(null);
  const [streakCount, setStreakCount] = useState<number>(1);
  const [profilePictureUrl, setProfilePictureUrl] = useState<string>("");
  const [recentSessions, setRecentSessions] = useState<SessionCardView[]>([]);
  const [isLoadingRecentSessions, setIsLoadingRecentSessions] = useState(true);
  const [weeklyMood, setWeeklyMood] = useState<WeeklyMoodPoint[]>(getLast7DaysTemplate());
  const [isLoadingWeeklyMood, setIsLoadingWeeklyMood] = useState(true);

  // 🔐 AUTH GUARD
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/sign-in");
    }
  }, [status, router]);

  // 🧑‍💼 Set user name and avatar from session/localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const localName = localStorage.getItem("userName");
      const fallbackName =
        (session?.user?.name as string) ||
        session?.user?.email?.split("@")[0] ||
        "Friend";

      setDisplayName(localName || fallbackName);
      setUserAvatar(null);

      const sessionStreak = (session as any)?.streakCount;
      if (typeof sessionStreak === "number" && !Number.isNaN(sessionStreak)) {
        setStreakCount(Math.max(1, sessionStreak));
      } else {
        setStreakCount(1);
      }
    }
  }, [session]);

  useEffect(() => {
    const loadWeeklyMood = async () => {
      if (status !== "authenticated") return;

      setIsLoadingWeeklyMood(true);
      try {
        const response = await fetch("/api/sessions/list", {
          method: "GET",
          cache: "no-store",
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || "Failed to load weekly mood");
        }

        const items: BackendSession[] = Array.isArray(data.sessions) ? data.sessions : [];
        setWeeklyMood(buildWeeklyMoodFromSessions(items));
      } catch (error) {
        console.error("Error loading weekly mood:", error);
        setWeeklyMood(getLast7DaysTemplate());
      } finally {
        setIsLoadingWeeklyMood(false);
      }
    };

    loadWeeklyMood();
  }, [status]);

  // 📸 Load profile picture from database
  useEffect(() => {
    const loadProfilePicture = async () => {
      if (session?.user?.email) {
        try {
          const response = await fetch("/api/auth/get-user-name", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: session.user.email }),
          });
          
          if (response.ok) {
            const data = await response.json();
            if (data.profilePictureUrl) {
              setProfilePictureUrl(data.profilePictureUrl);
            }
          }
        } catch (error) {
          console.error("Error loading profile picture:", error);
        }
      }
    };

    if (status === "authenticated") {
      loadProfilePicture();
    }
  }, [session, status]);

  useEffect(() => {
    const loadRecentSessions = async () => {
      if (status !== "authenticated") return;

      setIsLoadingRecentSessions(true);
      try {
        const response = await fetch("/api/sessions/recent?limit=3", {
          method: "GET",
          cache: "no-store",
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(data.error || "Failed to load recent sessions");
        }

        const items: BackendSession[] = Array.isArray(data.sessions) ? data.sessions : [];
        setRecentSessions(items.map(mapToSessionCard));
      } catch (error) {
        console.error("Error loading recent sessions:", error);
        setRecentSessions([]);
      } finally {
        setIsLoadingRecentSessions(false);
      }
    };

    loadRecentSessions();
  }, [status]);

  // 🖼️ Helper to display profile picture through authenticated proxy
  const getDisplayProfileImageUrl = () => {
    if (!profilePictureUrl) return "";
    if (profilePictureUrl.startsWith("blob:")) return profilePictureUrl;
    return `/api/auth/profile-picture?url=${encodeURIComponent(profilePictureUrl)}`;
  };

  // ⏳ Page loading while checking session
  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="text-primary-900 animate-pulse font-semibold">
          Loading your space...
        </div>
      </div>
    );
  }

  // 🚪 Logout
  const handleLogout = async () => {
    await signOut({ callbackUrl: "/" });
  };

  const userEmail = session?.user?.email || "";
  const weeklyTopEmotion = weeklyMood
    .filter((day) => day.topEmotion !== "No data")
    .reduce<Record<string, number>>((acc, day) => {
      acc[day.topEmotion] = (acc[day.topEmotion] || 0) + 1;
      return acc;
    }, {});
  const weeklyTopEmotionLabel = Object.entries(weeklyTopEmotion).sort((a, b) => b[1] - a[1])[0]?.[0] || "No data";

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
            onClick={() => router.push("/")}
          >
            <div className="flex items-end justify-center flex-shrink-0 pb-0.5 ml-1 mt-1">
              <img src="/logo2.svg" alt="AI Mirror" className="w-12 h-12 object-contain" />
            </div>
            <div className="flex flex-col justify-center">
              <h1 className="text-lg font-semibold text-neutral-900 tracking-tight leading-tight">
                AI Mirror
              </h1>
              <p className="text-xs text-neutral-600 font-medium leading-tight">
                Dashboard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <div className="hidden md:flex items-center gap-2 px-4 py-2 bg-sage-50 border border-sage-200/50 rounded-xl">
              <div className="w-2 h-2 bg-sage-500 rounded-full animate-pulse"></div>
              <span className="text-sm font-semibold text-sage-800">
                Streak: {streakCount} day{streakCount !== 1 ? 's' : ''}
                {streakCount >= 7 && <span className="ml-1 text-lg">🔥</span>}
              </span>
            </div>

            <div className="hidden md:flex items-center gap-3">
              <div className="text-right">
                <p className="text-sm font-semibold text-neutral-900">
                  {displayName}
                </p>
                <p className="text-xs text-neutral-600">{userEmail}</p>
              </div>
              {getDisplayProfileImageUrl() ? (
                <img
                  src={getDisplayProfileImageUrl()}
                  alt={displayName}
                  className="w-10 h-10 rounded-full object-cover border border-neutral-200 shadow-sm"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center text-white font-semibold text-sm shadow-sm">
                  {displayName.charAt(0).toUpperCase()}
                </div>
              )}
            </div>

            {/* SETTINGS BUTTON */}
            <button
              onClick={() => router.push("/settings")}
              className="px-4 py-2 bg-neutral-100 border border-neutral-300 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-200 transition-colors"
            >
              Settings
            </button>

            {/* LOGOUT BUTTON */}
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
        {/* WELCOME / HERO */}
        <motion.section
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-10"
        >
          <div className="bg-gradient-to-br from-white via-white to-primary-50/30 border border-neutral-200 rounded-3xl p-10 shadow-xl relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-to-br from-primary-900/5 to-sage-900/5 opacity-50"></div>
            <div className="relative z-10 flex items-center justify-between">
              <div className="flex-1">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-white/80 backdrop-blur-sm border border-neutral-200 rounded-full mb-4 shadow-sm">
                  <Calendar className="w-4 h-4 text-neutral-700" />
                  <span className="text-sm font-semibold text-neutral-800">
                    {new Date().toLocaleDateString("en-US", {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    })}
                  </span>
                </div>
                <h2 className="text-4xl font-semibold text-neutral-900 mb-3 tracking-tight">
                  Welcome back, {displayName}
                </h2>
                <p className="text-lg text-neutral-600 mb-6">
                  How are you feeling today? Let's continue your journey.
                </p>
              </div>

              {false ? (
                <motion.div />
              ) : (
                <motion.div
                  animate={{ rotate: [0, 5, 0, -5, 0] }}
                  transition={{
                    duration: 4,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="hidden lg:flex w-32 h-32 bg-gradient-to-br from-primary-900 to-primary-700 rounded-3xl items-center justify-center shadow-2xl"
                >
                  <Brain className="w-16 h-16 text-white" />
                </motion.div>
              )}
            </div>
          </div>
        </motion.section>

        {/* ACTIONS SECTION */}
        <div className="grid lg:grid-cols-3 gap-8 mb-10">
          <motion.section
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2, duration: 0.6 }}
            className="lg:col-span-2"
          >
            <h3 className="text-2xl font-semibold text-neutral-900 mb-6 tracking-tight">
              Start a Session
            </h3>

            <div className="grid md:grid-cols-2 gap-5">
              {[
                {
                  icon: Mic,
                  title: "Voice Reflection",
                  desc: "Speak freely, reflect deeply",
                  path: "/voice-call",
                  gradient: "from-primary-600 to-primary-800",
                },
                {
                  icon: Video,
                  title: "Video Reflection",
                  desc: "Face-to-face AI support",
                  path: "/video-call",
                  gradient: "from-accent-500 to-accent-700",
                },
                {
                  icon: MessageSquare,
                  title: "Text Reflection",
                  desc: "Write and process emotions",
                  path: "/chat",
                  gradient: "from-sage-500 to-sage-700",
                },
                {
                  icon: BarChart3,
                  title: "View Insights",
                  desc: "Track your progress",
                  path: "/insights",
                  gradient: "from-neutral-600 to-neutral-800",
                },
              ].map((item, index) => (
                <motion.button
                  key={index}
                  onClick={() => router.push(item.path)}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{
                    delay: 0.3 + index * 0.1,
                    duration: 0.4,
                  }}
                  className={`group p-8 text-left text-white rounded-2xl bg-gradient-to-br ${item.gradient} hover:shadow-2xl hover:scale-105 transition-all duration-300 relative`}
                >
                  <div className="absolute inset-0 bg-white/0 group-hover:bg-white/10 rounded-2xl transition-colors" />

                  <div className="relative z-10">
                    <div className="w-14 h-14 bg-white/20 rounded-xl flex items-center justify-center mb-4">
                      <item.icon className="w-7 h-7" />
                    </div>
                    <h4 className="text-xl font-semibold">{item.title}</h4>
                    <p className="text-white/80 text-sm mb-3">{item.desc}</p>

                    <div className="flex items-center gap-2 text-sm font-semibold group-hover:gap-3 transition-all">
                      Begin →
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>
          </motion.section>

          {/* WEEKLY MOOD BAR */}
          <motion.section
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            className="lg:col-span-1"
          >
            <div className="bg-gradient-to-br from-white to-sage-50/30 border border-neutral-200 rounded-2xl p-7 shadow-lg h-full relative overflow-hidden">
              {/* Background decoration */}
              <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-sage-200/20 to-transparent rounded-full blur-3xl"></div>
              
              <div className="relative z-10">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h3 className="text-xl font-semibold text-neutral-900 mb-1">
                      Weekly Mood
                    </h3>
                    <p className="text-xs text-neutral-500">Track your emotional journey</p>
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sage-400 to-sage-600 flex items-center justify-center shadow-md">
                    <Heart className="w-5 h-5 text-white" />
                  </div>
                </div>

                <div className="flex items-end justify-between h-48 gap-3 mb-4 px-2">
                  {weeklyMood.map((day, i) => {
                    const colors = [
                      'from-primary-400 to-primary-600',
                      'from-sage-400 to-sage-600',
                      'from-primary-500 to-sage-500',
                      'from-sage-500 to-primary-500',
                      'from-primary-400 to-primary-600',
                      'from-sage-400 to-sage-600',
                      'from-primary-500 to-sage-500'
                    ];
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center gap-2 group">
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: `${day.value}%`, opacity: 1 }}
                          transition={{
                            delay: 0.5 + i * 0.08,
                            duration: 0.7,
                            ease: "easeOut",
                          }}
                          className={`relative w-full bg-gradient-to-t ${colors[i]} rounded-lg shadow-md group-hover:shadow-lg transition-shadow cursor-pointer`}
                          style={{ minHeight: "8px" }}
                        >
                          {/* Shine effect */}
                          <div className="absolute inset-0 bg-gradient-to-t from-transparent to-white/20 rounded-lg"></div>
                          
                          {/* Value tooltip on hover */}
                          <div className="absolute -top-10 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-neutral-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
                            {isLoadingWeeklyMood ? "..." : `${day.topEmotion} (${day.value}%)`}
                          </div>
                        </motion.div>
                        <span className="text-xs font-semibold text-neutral-600 group-hover:text-neutral-900 transition-colors">
                          {day.label}
                        </span>
                        <span className="text-[10px] text-neutral-500 text-center leading-tight min-h-[20px]">
                          {isLoadingWeeklyMood ? "..." : day.topEmotion}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Average mood indicator */}
                <div className="mt-4 pt-4 border-t border-neutral-200">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-neutral-600">Most Common Emotion</span>
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 bg-neutral-200 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${weeklyMood.reduce((acc, day) => acc + day.value, 0) / Math.max(weeklyMood.length, 1)}%` }}
                          transition={{ delay: 1.2, duration: 0.8 }}
                          className="h-full bg-gradient-to-r from-sage-500 to-primary-500"
                        />
                      </div>
                      <span className="font-semibold text-sage-700">
                        {isLoadingWeeklyMood
                          ? "..."
                          : weeklyTopEmotionLabel}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.section>
        </div>

        {/* RECENT SESSIONS */}
        <motion.section
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.6 }}
        >
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-2xl font-semibold text-neutral-900 tracking-tight">
              Recent Sessions
            </h3>
            <button 
              onClick={() => router.push("/sessions")}
              className="text-sm font-semibold text-primary-900 hover:text-primary-700 transition"
            >
              View All →
            </button>
          </div>

          <div className="space-y-4">
            {isLoadingRecentSessions && (
              <div className="bg-white border border-neutral-200 rounded-2xl p-6 shadow">
                <p className="text-neutral-600 text-sm">Loading recent sessions...</p>
              </div>
            )}

            {!isLoadingRecentSessions && recentSessions.length === 0 && (
              <div className="bg-white border border-neutral-200 rounded-2xl p-6 shadow">
                <h4 className="text-lg font-semibold text-neutral-900">No sessions yet</h4>
                <p className="text-neutral-600 text-sm mt-1">
                  Start and end your first session to see it here.
                </p>
              </div>
            )}

            {!isLoadingRecentSessions && recentSessions.map((s, index) => (
              <motion.div
                key={s.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  delay: 0.5 + index * 0.1,
                  duration: 0.5,
                }}
                onClick={() => router.push(`/sessions/${s.id}`)}
                className="bg-white border border-neutral-200 rounded-2xl p-6 shadow hover:shadow-xl transition-all cursor-pointer"
              >
                <div className="flex items-center gap-6">
                  {/* ICON */}
                  <div
                    className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-md ${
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

                  {/* TEXT */}
                  <div className="flex-1">
                    <h4 className="text-lg font-semibold text-neutral-900 capitalize">
                      {s.type} Session
                    </h4>
                    <p className="text-neutral-600 text-sm mb-1">{s.emotion}</p>

                    <div className="flex gap-4 text-sm text-neutral-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {s.date}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {s.time}
                      </span>
                    </div>
                  </div>

                  {/* SENTIMENT */}
                  <div className="hidden md:block w-24">
                    <div className="text-sm font-semibold text-neutral-700">
                      Sentiment
                    </div>
                    <div className="w-full bg-neutral-100 h-2 rounded-full mt-1 overflow-hidden">
                      <div
                        className="h-full bg-sage-600 rounded-full"
                        style={{ width: `${s.sentiment * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.section>
      </main>
    </div>
  );
}

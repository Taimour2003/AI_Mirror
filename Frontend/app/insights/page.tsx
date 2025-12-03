"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  TrendingUp,
  Target,
  Zap,
  Calendar,
  Clock,
  Flame,
  Heart,
} from "lucide-react";

export default function InsightsPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [selectedPeriod, setSelectedPeriod] = useState<"7d" | "30d" | "90d">(
    "30d"
  );

  // 🔐 Auth guard
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/sign-in");
    }
  }, [status, router]);

  // ⏳ Loading state
  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="text-primary-900 animate-pulse font-semibold">
          Loading...
        </div>
      </div>
    );
  }

  // Optional: user name/email if needed later
  const userName =
    (session?.user?.name as string | undefined) ||
    session?.user?.email?.split("@")[0] ||
    "Friend";

  const progressData = {
    totalSessions: 47,
    currentStreak: 12,
    longestStreak: 18,
    totalMinutes: 892,
    averageSessionLength: 19,
  };

  const emotionTrends = [
    { day: "Mon", calm: 65, anxious: 25, happy: 75, stressed: 35 },
    { day: "Tue", calm: 70, anxious: 30, happy: 80, stressed: 28 },
    { day: "Wed", calm: 55, anxious: 45, happy: 60, stressed: 50 },
    { day: "Thu", calm: 75, anxious: 20, happy: 85, stressed: 22 },
    { day: "Fri", calm: 80, anxious: 15, happy: 90, stressed: 18 },
    { day: "Sat", calm: 85, anxious: 12, happy: 88, stressed: 15 },
    { day: "Sun", calm: 78, anxious: 18, happy: 82, stressed: 20 },
  ];

  const triggers = [
    { name: "Work Deadlines", frequency: 28, sentiment: "negative", icon: Target },
    { name: "Social Events", frequency: 15, sentiment: "mixed", icon: Heart },
    { name: "Exercise & Movement", frequency: 22, sentiment: "positive", icon: Zap },
    { name: "Family Time", frequency: 19, sentiment: "positive", icon: Heart },
    { name: "Sleep Quality", frequency: 31, sentiment: "mixed", icon: Calendar },
    { name: "Financial Stress", frequency: 12, sentiment: "negative", icon: TrendingUp },
  ];

  const maxHeight = Math.max(
    ...emotionTrends.flatMap((d) => [d.calm, d.anxious, d.happy, d.stressed])
  );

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
                Your Insights
              </h1>
              <p className="text-xs text-neutral-600">
                Track your emotional wellness journey
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Period Selector */}
            <div className="flex bg-white border border-neutral-200 rounded-xl p-1 shadow-sm">
              {(["7d", "30d", "90d"] as const).map((period) => (
                <button
                  key={period}
                  onClick={() => setSelectedPeriod(period)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                    selectedPeriod === period
                      ? "bg-gradient-to-br from-primary-900 to-primary-700 text-white shadow-md"
                      : "text-neutral-600 hover:text-neutral-900"
                  }`}
                >
                  {period === "7d"
                    ? "7 Days"
                    : period === "30d"
                    ? "30 Days"
                    : "90 Days"}
                </button>
              ))}
            </div>

            {/* Logout */}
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
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-8 py-8">
        <div className="space-y-8">
          {/* A. Progress Insights */}
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="mb-6">
              <h2 className="text-2xl font-semibold text-neutral-900 mb-2">
                Progress Insights
              </h2>
              <p className="text-neutral-600">
                Your consistency and dedication metrics
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5">
              {/* Total Sessions */}
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.1 }}
                className="bg-gradient-to-br from-primary-50 to-primary-100 border border-primary-200 rounded-3xl p-6 shadow-xl hover:shadow-2xl transition-shadow"
              >
                <div className="w-12 h-12 bg-gradient-to-br from-primary-900 to-primary-700 rounded-2xl flex items-center justify-center mb-4 shadow-lg">
                  <Calendar className="w-6 h-6 text-white" />
                </div>
                <p className="text-sm font-semibold text-neutral-600 mb-1">
                  Total Sessions
                </p>
                <p className="text-4xl font-bold text-neutral-900">
                  {progressData.totalSessions}
                </p>
              </motion.div>

              {/* Current Streak */}
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.15 }}
                className="bg-gradient-to-br from-accent-50 to-accent-100 border border-accent-200 rounded-3xl p-6 shadow-xl hover:shadow-2xl transition-shadow"
              >
                <div className="w-12 h-12 bg-gradient-to-br from-accent-600 to-accent-500 rounded-2xl flex items-center justify-center mb-4 shadow-lg">
                  <Flame className="w-6 h-6 text-white" />
                </div>
                <p className="text-sm font-semibold text-neutral-600 mb-1">
                  Current Streak
                </p>
                <p className="text-4xl font-bold text-neutral-900">
                  {progressData.currentStreak}
                  <span className="text-lg text-neutral-600 ml-1">days</span>
                </p>
              </motion.div>

              {/* Longest Streak */}
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="bg-gradient-to-br from-sage-50 to-sage-100 border border-sage-200 rounded-3xl p-6 shadow-xl hover:shadow-2xl transition-shadow"
              >
                <div className="w-12 h-12 bg-gradient-to-br from-sage-600 to-sage-500 rounded-2xl flex items-center justify-center mb-4 shadow-lg">
                  <TrendingUp className="w-6 h-6 text-white" />
                </div>
                <p className="text-sm font-semibold text-neutral-600 mb-1">
                  Longest Streak
                </p>
                <p className="text-4xl font-bold text-neutral-900">
                  {progressData.longestStreak}
                  <span className="text-lg text-neutral-600 ml-1">days</span>
                </p>
              </motion.div>

              {/* Total Time */}
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.25 }}
                className="bg-gradient-to-br from-neutral-50 to-neutral-100 border border-neutral-200 rounded-3xl p-6 shadow-xl hover:shadow-2xl transition-shadow"
              >
                <div className="w-12 h-12 bg-gradient-to-br from-neutral-700 to-neutral-600 rounded-2xl flex items-center justify-center mb-4 shadow-lg">
                  <Clock className="w-6 h-6 text-white" />
                </div>
                <p className="text-sm font-semibold text-neutral-600 mb-1">
                  Total Time
                </p>
                <p className="text-4xl font-bold text-neutral-900">
                  {Math.floor(progressData.totalMinutes / 60)}
                  <span className="text-lg text-neutral-600 ml-1">hrs</span>
                </p>
              </motion.div>

              {/* Average Length */}
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.3 }}
                className="bg-gradient-to-br from-primary-50 to-accent-50 border border-primary-200 rounded-3xl p-6 shadow-xl hover:shadow-2xl transition-shadow"
              >
                <div className="w-12 h-12 bg-gradient-to-br from-primary-700 to-accent-600 rounded-2xl flex items-center justify-center mb-4 shadow-lg">
                  <Target className="w-6 h-6 text-white" />
                </div>
                <p className="text-sm font-semibold text-neutral-600 mb-1">
                  Avg Session
                </p>
                <p className="text-4xl font-bold text-neutral-900">
                  {progressData.averageSessionLength}
                  <span className="text-lg text-neutral-600 ml-1">min</span>
                </p>
              </motion.div>
            </div>
          </motion.section>

          {/* B. Emotion Trends */}
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            <div className="mb-6">
              <h2 className="text-2xl font-semibold text-neutral-900 mb-2">
                Emotion Trends
              </h2>
              <p className="text-neutral-600">
                How your emotions evolved over the past week
              </p>
            </div>

            <div className="bg-white/90 backdrop-blur-sm border border-neutral-200 rounded-3xl p-8 shadow-xl">
              {/* Legend */}
              <div className="flex gap-6 mb-8 flex-wrap">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-sage-500 rounded-full shadow-sm"></div>
                  <span className="text-sm font-semibold text-neutral-700">
                    Calm
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-accent-500 rounded-full shadow-sm"></div>
                  <span className="text-sm font-semibold text-neutral-700">
                    Happy
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-red-500 rounded-full shadow-sm"></div>
                  <span className="text-sm font-semibold text-neutral-700">
                    Stressed
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-amber-500 rounded-full shadow-sm"></div>
                  <span className="text-sm font-semibold text-neutral-700">
                    Anxious
                  </span>
                </div>
              </div>

              {/* Chart */}
              <div className="relative h-80 flex items-end justify-between gap-4">
                {/* Y-axis labels */}
                <div className="absolute left-0 top-0 bottom-0 w-12 flex flex-col justify-between text-xs text-neutral-500 font-semibold">
                  <span>100</span>
                  <span>75</span>
                  <span>50</span>
                  <span>25</span>
                  <span>0</span>
                </div>

                {/* Grid lines */}
                <div className="absolute left-14 right-0 top-0 bottom-0 flex flex-col justify-between">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div key={i} className="w-full border-t border-neutral-200"></div>
                  ))}
                </div>

                {/* Bars */}
                <div className="relative flex-1 flex items-end justify-between gap-3 ml-16">
                  {emotionTrends.map((data, index) => (
                    <motion.div
                      key={data.day}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.4 + index * 0.05 }}
                      className="flex-1 flex flex-col items-center gap-2"
                    >
                      <div
                        className="w-full flex justify-center gap-1"
                        style={{ height: "280px", alignItems: "flex-end" }}
                      >
                        {/* Calm */}
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{
                            height: `${(data.calm / maxHeight) * 100}%`,
                          }}
                          transition={{
                            delay: 0.5 + index * 0.05,
                            duration: 0.6,
                          }}
                          className="flex-1 bg-gradient-to-t from-sage-600 to-sage-400 rounded-t-lg shadow-md hover:shadow-lg transition-shadow cursor-pointer group relative"
                        >
                          <div className="absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-neutral-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
                            {data.calm}%
                          </div>
                        </motion.div>

                        {/* Happy */}
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{
                            height: `${(data.happy / maxHeight) * 100}%`,
                          }}
                          transition={{
                            delay: 0.5 + index * 0.05,
                            duration: 0.6,
                          }}
                          className="flex-1 bg-gradient-to-t from-accent-600 to-accent-400 rounded-t-lg shadow-md hover:shadow-lg transition-shadow cursor-pointer group relative"
                        >
                          <div className="absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-neutral-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
                            {data.happy}%
                          </div>
                        </motion.div>

                        {/* Stressed */}
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{
                            height: `${(data.stressed / maxHeight) * 100}%`,
                          }}
                          transition={{
                            delay: 0.5 + index * 0.05,
                            duration: 0.6,
                          }}
                          className="flex-1 bg-gradient-to-t from-red-600 to-red-400 rounded-t-lg shadow-md hover:shadow-lg transition-shadow cursor-pointer group relative"
                        >
                          <div className="absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-neutral-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
                            {data.stressed}%
                          </div>
                        </motion.div>

                        {/* Anxious */}
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{
                            height: `${(data.anxious / maxHeight) * 100}%`,
                          }}
                          transition={{
                            delay: 0.5 + index * 0.05,
                            duration: 0.6,
                          }}
                          className="flex-1 bg-gradient-to-t from-amber-600 to-amber-400 rounded-t-lg shadow-md hover:shadow-lg transition-shadow cursor-pointer group relative"
                        >
                          <div className="absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-neutral-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
                            {data.anxious}%
                          </div>
                        </motion.div>
                      </div>
                      <span className="text-sm font-semibold text-neutral-700">
                        {data.day}
                      </span>
                    </motion.div>
                  ))}
                </div>
              </div>
            </div>
          </motion.section>

          {/* C. Emotional Triggers */}
          <motion.section
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="pb-8"
          >
            <div className="mb-6">
              <h2 className="text-2xl font-semibold text-neutral-900 mb-2">
                Emotional Triggers
              </h2>
              <p className="text-neutral-600">
                Common themes detected from your reflection sessions
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {triggers.map((trigger, index) => (
                <motion.div
                  key={trigger.name}
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.5 + index * 0.05 }}
                  className={`bg-white/90 backdrop-blur-sm border rounded-3xl p-6 shadow-xl hover:shadow-2xl transition-all hover:scale-105 cursor-pointer ${
                    trigger.sentiment === "positive"
                      ? "border-sage-200 hover:border-sage-300"
                      : trigger.sentiment === "negative"
                      ? "border-red-200 hover:border-red-300"
                      : "border-neutral-200 hover:border-neutral-300"
                  }`}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div
                      className={`w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg ${
                        trigger.sentiment === "positive"
                          ? "bg-gradient-to-br from-sage-600 to-sage-500"
                          : trigger.sentiment === "negative"
                          ? "bg-gradient-to-br from-red-600 to-red-500"
                          : "bg-gradient-to-br from-neutral-600 to-neutral-500"
                      }`}
                    >
                      <trigger.icon className="w-7 h-7 text-white" />
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="text-2xl font-bold text-neutral-900">
                        {trigger.frequency}
                      </span>
                      <span className="text-xs text-neutral-500 font-semibold">
                        mentions
                      </span>
                    </div>
                  </div>
                  <h3 className="text-lg font-semibold text-neutral-900 mb-2">
                    {trigger.name}
                  </h3>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-3 py-1 rounded-xl text-xs font-semibold ${
                        trigger.sentiment === "positive"
                          ? "bg-sage-100 text-sage-800"
                          : trigger.sentiment === "negative"
                          ? "bg-red-100 text-red-800"
                          : "bg-neutral-100 text-neutral-800"
                      }`}
                    >
                      {trigger.sentiment === "positive"
                        ? "Positive"
                        : trigger.sentiment === "negative"
                        ? "Negative"
                        : "Mixed"}
                    </span>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.section>
        </div>
      </main>
    </div>
  );
}

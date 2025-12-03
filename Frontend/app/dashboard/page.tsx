"use client"

import { useRouter } from "next/navigation"
import { useUser, UserButton } from "@clerk/nextjs"
import { motion, AnimatePresence } from "framer-motion"
import { Mic, MessageSquare, Video, BarChart3, Clock, Brain, TrendingUp, Calendar, Heart, Sparkles } from "lucide-react"
import { useEffect, useState } from "react"

export default function DashboardPage() {
  const router = useRouter()
  const { user, isLoaded, isSignedIn } = useUser()
  const [selectedPeriod, setSelectedPeriod] = useState("week")

  useEffect(() => {
    if (isLoaded) {
      if (!isSignedIn) {
        router.push("/sign-in")
      } else {
        const onboardingComplete = localStorage.getItem("onboardingComplete")
        if (!onboardingComplete) {
          router.push("/onboarding")
        }
      }
    }
  }, [isLoaded, isSignedIn, router])

  if (!isLoaded || !isSignedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="text-primary-900 animate-pulse font-semibold">Loading your space...</div>
      </div>
    )
  }

  const userName = localStorage.getItem("userName") || user.firstName || user.username

  const recentSessions = [
    { id: 1, date: "Dec 2, 2025", time: "2:30 PM", emotion: "Calm & reflective", sentiment: 0.75, type: "voice", duration: "12 min" },
    { id: 2, date: "Dec 1, 2025", time: "10:15 AM", emotion: "Happy & energized", sentiment: 0.88, type: "text", duration: "8 min" },
    { id: 3, date: "Nov 30, 2025", time: "6:45 PM", emotion: "Anxious but hopeful", sentiment: 0.45, type: "video", duration: "15 min" },
  ]

  const weeklyMood = [
    { day: "Mon", value: 65, label: "M" },
    { day: "Tue", value: 78, label: "T" },
    { day: "Wed", value: 72, label: "W" },
    { day: "Thu", value: 85, label: "T" },
    { day: "Fri", value: 90, label: "F" },
    { day: "Sat", value: 82, label: "S" },
    { day: "Sun", value: 88, label: "S" },
  ]

  const SubtleGradient = () => (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
      <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-neutral-50 to-sage-50 opacity-40"></div>
      <div className="absolute -top-1/4 -right-1/4 w-[600px] h-[600px] bg-gradient-to-br from-primary-200/20 to-accent-200/20 rounded-full blur-3xl"></div>
      <div className="absolute -bottom-1/4 -left-1/4 w-[600px] h-[600px] bg-gradient-to-br from-sage-200/20 to-primary-200/20 rounded-full blur-3xl"></div>
    </div>
  )

  return (
    <div className="min-h-screen bg-neutral-50">
      <SubtleGradient />

      {/* Header */}
      <header className="relative z-50 w-full border-b border-neutral-200/80 bg-white/70 backdrop-blur-xl sticky top-0 shadow-sm">
        <div className="max-w-7xl mx-auto px-8 py-5 flex items-center justify-between">
          <div className="flex items-center gap-4 cursor-pointer" onClick={() => router.push("/")}>
            <div className="w-11 h-11 bg-gradient-to-br from-primary-900 to-primary-700 rounded-xl flex items-center justify-center shadow-md">
              <img src="/logo.svg" alt="AI Mirror" className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-neutral-900">AI Mirror</h1>
              <p className="text-xs text-neutral-600">Dashboard</p>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <button
              onClick={() => {
                localStorage.removeItem("onboardingComplete")
                localStorage.removeItem("userName")
                router.push("/onboarding")
              }}
              className="px-4 py-2 bg-red-50 border border-red-200 rounded-xl text-sm font-semibold text-red-700 hover:bg-red-100 transition-colors"
              title="Reset onboarding (dev only)"
            >
              Reset
            </button>
            <div className="hidden md:flex items-center gap-2 px-4 py-2 bg-sage-50 border border-sage-200/50 rounded-xl">
              <div className="w-2 h-2 bg-sage-500 rounded-full animate-pulse"></div>
              <span className="text-sm font-semibold text-sage-800">Streak: 7 days</span>
            </div>
            <div className="text-right hidden md:block">
              <p className="text-sm font-semibold text-neutral-900">{user.firstName || user.username}</p>
              <p className="text-xs text-neutral-600">{user.emailAddresses[0]?.emailAddress}</p>
            </div>
            <UserButton afterSignOutUrl="/" />
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-8 py-10">
        {/* Welcome Hero */}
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
                  <span className="text-sm font-semibold text-neutral-800">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</span>
                </div>
                <h2 className="text-4xl font-semibold text-neutral-900 mb-3 tracking-tight">
                  Welcome back, {userName}
                </h2>
                <p className="text-lg text-neutral-600 mb-6">How are you feeling today? Let's continue your journey.</p>
                
                {/* Quick Stats */}
                <div className="flex gap-6">
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 bg-primary-100 rounded-lg flex items-center justify-center">
                      <Sparkles className="w-5 h-5 text-primary-700" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-neutral-900">12</p>
                      <p className="text-xs text-neutral-600 font-medium">Sessions</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 bg-sage-100 rounded-lg flex items-center justify-center">
                      <TrendingUp className="w-5 h-5 text-sage-700" />
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-neutral-900">82%</p>
                      <p className="text-xs text-neutral-600 font-medium">Mood Score</p>
                    </div>
                  </div>
                </div>
              </div>
              
              <motion.div
                animate={{ rotate: [0, 5, 0, -5, 0] }}
                transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                className="hidden lg:flex w-32 h-32 bg-gradient-to-br from-primary-900 to-primary-700 rounded-3xl items-center justify-center shadow-2xl"
              >
                <Brain className="w-16 h-16 text-white" />
              </motion.div>
            </div>
          </div>
        </motion.section>

        <div className="grid lg:grid-cols-3 gap-8 mb-10">
          {/* Main Actions */}
          <motion.section
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2, duration: 0.6 }}
            className="lg:col-span-2"
          >
            <h3 className="text-2xl font-semibold text-neutral-900 mb-6 tracking-tight">Start a Session</h3>
            <div className="grid md:grid-cols-2 gap-5">
              {[
                { icon: Mic, title: "Voice Reflection", desc: "Speak freely, reflect deeply", path: "/voice-call", gradient: "from-primary-600 to-primary-800" },
                { icon: Video, title: "Video Reflection", desc: "Face-to-face AI support", path: "/video-call", gradient: "from-accent-500 to-accent-700" },
                { icon: MessageSquare, title: "Text Reflection", desc: "Write and process emotions", path: "/chat", gradient: "from-sage-500 to-sage-700" },
                { icon: BarChart3, title: "View Insights", desc: "Track your progress", path: "/insights", gradient: "from-neutral-600 to-neutral-800" },
              ].map((action, i) => (
                <motion.button
                  key={i}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.3 + i * 0.1, duration: 0.4 }}
                  onClick={() => router.push(action.path)}
                  className={`group relative p-8 bg-gradient-to-br ${action.gradient} text-white rounded-2xl hover:shadow-2xl hover:scale-105 transition-all duration-300 text-left overflow-hidden`}
                >
                  <div className="absolute inset-0 bg-white/0 group-hover:bg-white/10 transition-colors duration-300"></div>
                  <div className="relative z-10">
                    <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                      <action.icon className="w-7 h-7" />
                    </div>
                    <h3 className="font-semibold text-xl mb-1">{action.title}</h3>
                    <p className="text-white/80 text-sm mb-4">{action.desc}</p>
                    <div className="flex items-center gap-2 text-sm font-semibold group-hover:gap-3 transition-all">
                      <span>Begin</span>
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                      </svg>
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>
          </motion.section>

          {/* Mood Tracker Widget */}
          <motion.section
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            className="lg:col-span-1"
          >
            <div className="bg-white border border-neutral-200 rounded-2xl p-7 shadow-lg h-full">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-semibold text-neutral-900">Weekly Mood</h3>
                <Heart className="w-5 h-5 text-sage-600" />
              </div>
              
              <div className="flex items-end justify-between gap-2 h-40 mb-4">
                {weeklyMood.map((day, i) => (
                  <motion.div
                    key={i}
                    initial={{ height: 0 }}
                    animate={{ height: `${day.value}%` }}
                    transition={{ delay: 0.5 + i * 0.05, duration: 0.5, ease: "easeOut" }}
                    className="flex-1 bg-gradient-to-t from-sage-400 to-sage-600 rounded-t-lg hover:from-sage-500 hover:to-sage-700 transition-all cursor-pointer relative group"
                  >
                    <div className="absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-neutral-900 text-white text-xs px-2 py-1 rounded whitespace-nowrap">
                      {day.value}% {day.day}
                    </div>
                  </motion.div>
                ))}
              </div>
              
              <div className="flex justify-between text-xs font-semibold text-neutral-500 mb-6">
                {weeklyMood.map((day, i) => (
                  <span key={i}>{day.label}</span>
                ))}
              </div>

              <div className="pt-5 border-t border-neutral-200">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-neutral-600">Average this week</span>
                  <span className="text-2xl font-bold text-sage-700">80%</span>
                </div>
                <div className="w-full bg-neutral-100 rounded-full h-2">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: "80%" }}
                    transition={{ delay: 1, duration: 1, ease: "easeOut" }}
                    className="bg-gradient-to-r from-sage-400 to-sage-600 h-2 rounded-full"
                  ></motion.div>
                </div>
              </div>
            </div>
          </motion.section>
        </div>

        {/* Recent Sessions with Timeline */}
        <motion.section
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.6 }}
        >
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-2xl font-semibold text-neutral-900 tracking-tight">Recent Sessions</h3>
            <button className="text-sm font-semibold text-primary-900 hover:text-primary-700 transition-colors">
              View All →
            </button>
          </div>
          
          <div className="space-y-4">
            {recentSessions.map((session, i) => (
              <motion.div
                key={session.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.5 + i * 0.1, duration: 0.5 }}
                className="group relative bg-white/80 backdrop-blur-sm border border-neutral-200 rounded-2xl p-6 hover:shadow-xl hover:border-neutral-300 transition-all duration-300 cursor-pointer"
              >
                <div className="flex items-center gap-6">
                  {/* Icon */}
                  <div className={`flex-shrink-0 w-14 h-14 rounded-2xl flex items-center justify-center shadow-md ${
                    session.type === "voice" ? "bg-gradient-to-br from-primary-500 to-primary-700" :
                    session.type === "video" ? "bg-gradient-to-br from-accent-500 to-accent-700" :
                    "bg-gradient-to-br from-sage-500 to-sage-700"
                  }`}>
                    {session.type === "voice" && <Mic className="w-7 h-7 text-white" />}
                    {session.type === "video" && <Video className="w-7 h-7 text-white" />}
                    {session.type === "text" && <MessageSquare className="w-7 h-7 text-white" />}
                  </div>
                  
                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-1">
                      <h4 className="font-semibold text-neutral-900 text-lg capitalize">{session.type} Session</h4>
                      <span className="px-3 py-1 bg-neutral-100 text-neutral-700 text-xs font-semibold rounded-full">
                        {session.duration}
                      </span>
                    </div>
                    <p className="text-neutral-600 mb-2">{session.emotion}</p>
                    <div className="flex items-center gap-4 text-sm text-neutral-500">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {session.date}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {session.time}
                      </span>
                    </div>
                  </div>

                  {/* Sentiment Bar */}
                  <div className="hidden md:flex flex-col items-end gap-2">
                    <span className="text-sm font-semibold text-neutral-700">Sentiment</span>
                    <div className="w-24 bg-neutral-100 rounded-full h-2 overflow-hidden">
                      <div 
                        className={`h-full rounded-full ${
                          session.sentiment > 0.7 ? "bg-gradient-to-r from-sage-400 to-sage-600" :
                          session.sentiment > 0.5 ? "bg-gradient-to-r from-accent-400 to-accent-600" :
                          "bg-gradient-to-r from-primary-400 to-primary-600"
                        }`}
                        style={{ width: `${session.sentiment * 100}%` }}
                      ></div>
                    </div>
                    <span className="text-xs text-neutral-600">{Math.round(session.sentiment * 100)}%</span>
                  </div>

                  {/* Arrow */}
                  <svg className="w-5 h-5 text-neutral-400 group-hover:text-neutral-600 group-hover:translate-x-1 transition-all" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Empty State Hint */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 1 }}
            className="mt-8 text-center p-8 bg-gradient-to-br from-neutral-50 to-sage-50 rounded-2xl border border-neutral-200"
          >
            <Sparkles className="w-8 h-8 text-sage-600 mx-auto mb-3" />
            <h4 className="text-lg font-semibold text-neutral-900 mb-2">Keep going!</h4>
            <p className="text-neutral-600 text-sm max-w-md mx-auto">
              Consistency is key to emotional growth. Try to reflect daily for best results.
            </p>
          </motion.div>
        </motion.section>
      </main>
    </div>
  )
}

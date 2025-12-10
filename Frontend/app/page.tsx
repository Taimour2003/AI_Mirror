"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession, signOut } from "next-auth/react";
import { motion } from "framer-motion";
import { ArrowRight, Mic, Brain, BarChart3 } from "lucide-react";

export default function Home() {
  const router = useRouter();
  const { data: session, status } = useSession();

  // 🔐 If already logged in → go to dashboard
  useEffect(() => {
    if (status === "authenticated") {
      router.push("/dashboard");
    }
  }, [status, router]);

  if (status === "authenticated") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-[#1b1048] animate-pulse font-semibold">
          Redirecting to your dashboard...
        </div>
      </div>
    );
  }

  const handleStart = () => {
    router.push("/sign-up");
  };

  const handleSignIn = () => {
    router.push("/sign-in");
  };

  const SubtleGradient = () => (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
      <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-neutral-50 to-sage-50 opacity-60" />
      <div className="absolute -top-1/2 -left-1/4 w-[800px] h-[800px] bg-primary-100/20 rounded-full blur-3xl" />
      <div className="absolute -bottom-1/2 -right-1/4 w-[800px] h-[800px] bg-accent-100/20 rounded-full blur-3xl" />
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-neutral-50">
      <SubtleGradient />

      {/* Header */}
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
                Emotional Wellness Platform
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-3">
            {/* Unauthenticated header buttons */}
            <button
              onClick={handleSignIn}
              className="px-5 py-2.5 text-sm font-semibold text-neutral-700 hover:text-primary-900 hover:bg-neutral-100 rounded-lg transition-all"
            >
              Sign in
            </button>
            <button
              onClick={handleStart}
              className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-primary-900 text-white hover:bg-primary-800 shadow-lg hover:shadow-xl hover:scale-105 transition-all"
            >
              Get Started Free
            </button>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 relative z-10">
        {/* Hero */}
        <section className="max-w-7xl mx-auto px-8 pt-24 pb-16 text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="space-y-10"
          >
            {/* Trust Badge */}


            {/* Headline */}
            <div className="space-y-6">
              <h2 className="text-6xl md:text-7xl font-bold text-neutral-900 leading-[1.1] tracking-tight">
                Your Safe Space for
                <br />
                <span className="bg-gradient-to-r from-primary-900 via-primary-700 to-accent-600 bg-clip-text text-transparent">
                  Emotional Growth
                </span>
              </h2>

              <p className="text-xl md:text-2xl text-neutral-600 max-w-3xl mx-auto leading-relaxed font-normal">
                AI-powered reflection platform designed by wellness experts.
                <span className="block mt-2 text-lg text-neutral-500">
                  Voice journaling • Emotion insights • Guided reflection
                </span>
              </p>
            </div>

            {/* CTA */}
            <div className="flex items-center justify-center">
              <button
                onClick={handleStart}
                className="group relative inline-flex items-center gap-3 px-8 py-4 bg-primary-900 text-white rounded-xl font-semibold text-lg shadow-xl hover:shadow-2xl hover:scale-105 transition-all duration-300 overflow-hidden"
              >
                <span className="relative z-10">Start Your Journey</span>
                <ArrowRight className="w-5 h-5 relative z-10 group-hover:translate-x-1 transition-transform" />
                <div className="absolute inset-0 bg-gradient-to-r from-primary-800 to-accent-600 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              </button>
            </div>

            {/* Social Proof */}

          </motion.div>
        </section>

        {/* Features */}
        <section className="max-w-7xl mx-auto px-8 py-20">
          <div className="text-center mb-16">
            <motion.h3
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="text-3xl md:text-4xl font-semibold text-neutral-900 mb-4"
            >
              Everything you need for emotional wellness
            </motion.h3>
            <p className="text-lg text-neutral-600 max-w-2xl mx-auto">
              A comprehensive platform built with clinical expertise and AI
              innovation
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                icon: Mic,
                title: "Voice Journaling",
                desc: "Express yourself naturally through voice. Our AI listens without judgment, helping you process emotions in real-time.",
                color: "from-primary-500 to-primary-700",
              },
              {
                icon: Brain,
                title: "Emotion Intelligence",
                desc: "Advanced AI analyzes patterns in your reflections, providing personalized insights into your emotional landscape.",
                color: "from-sage-500 to-sage-700",
              },
              {
                icon: BarChart3,
                title: "Progress Tracking",
                desc: "Visualize your emotional journey with beautiful charts and meaningful milestones that celebrate your growth.",
                color: "from-accent-500 to-accent-700",
              },
            ].map((feature, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: i * 0.15 }}
                className="group relative bg-white/80 backdrop-blur-sm border border-neutral-200 rounded-3xl p-8 hover:shadow-2xl hover:-translate-y-2 transition-all duration-500"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-primary-50/50 to-sage-50/50 opacity-0 group-hover:opacity-100 rounded-3xl transition-opacity duration-500" />
                <div className="relative z-10">
                  <div
                    className={`w-16 h-16 bg-gradient-to-br ${feature.color} rounded-2xl flex items-center justify-center mb-6 shadow-lg group-hover:scale-110 transition-transform duration-300`}
                  >
                    <feature.icon className="w-8 h-8 text-white" />
                  </div>
                  <h3 className="text-2xl font-semibold text-neutral-900 mb-3 tracking-tight">
                    {feature.title}
                  </h3>
                  <p className="text-neutral-600 leading-relaxed">
                    {feature.desc}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>

        </section>

        {/* How to Use Section */}
        <section className="max-w-7xl mx-auto px-8 py-20">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="text-center mb-16"
          >
            <h3 className="text-4xl font-bold text-neutral-900 mb-4">
              How to Get Started
            </h3>
            <p className="text-lg text-neutral-600 max-w-2xl mx-auto">
              Begin your journey with AI Mirror in three simple steps
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                step: "01",
                title: "Create Your Account",
                description: "Sign up with your email or Google account to get instant access to your personalized AI companion.",
                color: "from-primary-600 via-primary-500 to-primary-700",
                icon: (
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                  </svg>
                )
              },
              {
                step: "02",
                title: "Choose Your Interaction",
                description: "Select from voice calls, video sessions, or text chat based on your comfort level and preferences.",
                color: "from-sage-600 via-sage-500 to-primary-600",
                icon: (
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                )
              },
              {
                step: "03",
                title: "Start Your Session",
                description: "Begin talking with your AI companion and receive personalized insights and support whenever you need it.",
                color: "from-accent-600 via-accent-500 to-primary-600",
                icon: (
                  <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                )
              }
            ].map((item, index) => (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: index * 0.2 }}
                className="relative text-center group"
              >
                <div className="relative mb-6">
                  <div className="relative w-20 h-20 mx-auto">
                    <div className={`absolute inset-0 bg-gradient-to-br ${item.color} rounded-2xl blur-xl opacity-30 group-hover:opacity-50 transition-opacity duration-300`}></div>
                    <div className={`relative w-20 h-20 bg-gradient-to-br ${item.color} rounded-2xl flex items-center justify-center text-white shadow-xl group-hover:scale-110 group-hover:rotate-6 transition-all duration-300`}>
                      {item.icon}
                    </div>
                  </div>
                  <div className={`absolute -top-1 -right-1 w-10 h-10 bg-gradient-to-br ${item.color} text-white rounded-full flex items-center justify-center text-sm font-bold shadow-lg border-3 border-white`}>
                    {item.step}
                  </div>
                </div>
                <h4 className="text-xl font-semibold text-neutral-900 mb-3">
                  {item.title}
                </h4>
                <p className="text-neutral-600 leading-relaxed">
                  {item.description}
                </p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Trust Section */}
        <section className="max-w-7xl mx-auto px-8 py-20">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="bg-gradient-to-br from-primary-900 to-primary-700 rounded-3xl p-12 text-center text-white shadow-2xl"
          >
            <h3 className="text-3xl font-semibold mb-4">
              Powered by Advanced AI Technology
            </h3>
            <p className="text-primary-100 text-lg max-w-2xl mx-auto mb-8">
              Experience lightning-fast responses and personalized insights with our state-of-the-art artificial intelligence platform.
            </p>
            <div className="flex justify-center">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" />
                </svg>
                <span>99.9% Uptime</span>
              </div>
            </div>
          </motion.div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-neutral-200 bg-white">
        <div className="max-w-7xl mx-auto px-8 py-12">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-2">
              <div className="flex items-end justify-center flex-shrink-0 pb-0.5 ml-1 mt-1">
                <img src="/logo2.svg" alt="AI Mirror" className="w-11 h-11 object-contain" />
              </div>
              <div className="flex flex-col justify-center">
                <p className="font-semibold text-neutral-900 leading-tight">AI Mirror</p>
                <p className="text-sm text-neutral-600 leading-tight">
                  © {new Date().getFullYear()} All rights reserved
                </p>
              </div>
            </div>

            <div className="flex gap-8 text-sm font-medium text-neutral-600">
              <a href="/privacy" className="hover:text-primary-900 transition-colors">
                Privacy Policy
              </a>
              <a href="/terms" className="hover:text-primary-900 transition-colors">
                Terms of Service
              </a>
              <a href="/support" className="hover:text-primary-900 transition-colors">
                Support
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

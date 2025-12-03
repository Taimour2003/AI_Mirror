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
            className="flex items-center gap-4 cursor-pointer"
            onClick={() => router.push("/")}
          >
            <div className="w-11 h-11 bg-gradient-to-br from-primary-900 to-primary-700 rounded-xl flex items-center justify-center shadow-md">
              <img src="/logo.svg" alt="AI Mirror" className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-neutral-900 tracking-tight">
                AI Mirror
              </h1>
              <p className="text-xs text-neutral-600 font-medium">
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
        <section className="max-w-7xl mx-auto px-8 pt-24 pb-32 text-center">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="space-y-10"
          >
            {/* Trust Badge */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2, duration: 0.5 }}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 bg-gradient-to-r from-sage-50 to-primary-50 border border-sage-200/50 rounded-full shadow-sm"
            >
              <div className="w-2 h-2 bg-sage-500 rounded-full animate-pulse" />
              <span className="text-sm font-semibold text-neutral-800 tracking-wide">
                Trusted by 10,000+ Users
              </span>
            </motion.div>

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
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <button
                onClick={handleStart}
                className="group relative inline-flex items-center gap-3 px-8 py-4 bg-primary-900 text-white rounded-xl font-semibold text-lg shadow-xl hover:shadow-2xl hover:scale-105 transition-all duration-300 overflow-hidden"
              >
                <span className="relative z-10">Start Your Journey</span>
                <ArrowRight className="w-5 h-5 relative z-10 group-hover:translate-x-1 transition-transform" />
                <div className="absolute inset-0 bg-gradient-to-r from-primary-800 to-accent-600 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              </button>

              <button className="inline-flex items-center gap-2 px-8 py-4 bg-white border-2 border-neutral-200 text-neutral-700 rounded-xl font-semibold text-lg hover:border-neutral-300 hover:shadow-lg transition-all">
                Watch Demo
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                </svg>
              </button>
            </div>

            {/* Social Proof */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.6 }}
              className="flex items-center justify-center gap-8 pt-8"
            >
              <div className="flex -space-x-2">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-400 to-accent-400 border-2 border-white shadow-md"
                  />
                ))}
              </div>
              <div className="text-left">
                <div className="flex items-center gap-1 text-sage-600 mb-1">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <svg
                      key={i}
                      className="w-4 h-4 fill-current"
                      viewBox="0 0 20 20"
                    >
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                    </svg>
                  ))}
                </div>
                <p className="text-sm text-neutral-600 font-medium">
                  Rated 4.9/5 by users
                </p>
              </div>
            </motion.div>
          </motion.div>
        </section>

        {/* Features */}
        <section className="max-w-7xl mx-auto px-8 py-24">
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

                  <div className="mt-6 inline-flex items-center gap-2 text-primary-900 font-semibold group-hover:gap-3 transition-all">
                    <span>Learn more</span>
                    <ArrowRight className="w-4 h-4" />
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Trust Section */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, delay: 0.3 }}
            className="mt-24 bg-gradient-to-br from-primary-900 to-primary-700 rounded-3xl p-12 text-center text-white shadow-2xl"
          >
            <h3 className="text-3xl font-semibold mb-4">
              Built with Privacy &amp; Security First
            </h3>
            <p className="text-primary-100 text-lg max-w-2xl mx-auto mb-8">
              Your emotional well-being data is encrypted end-to-end. We never
              share your information with third parties.
            </p>
            <div className="flex flex-wrap justify-center gap-8 text-sm font-semibold">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                  />
                </svg>
                <span>HIPAA Compliant</span>
              </div>
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
                  />
                </svg>
                <span>End-to-End Encrypted</span>
              </div>
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zM10 18a3 3 0 01-3-3h6a3 3 0 01-3 3z" />
                </svg>
                <span>SOC 2 Certified</span>
              </div>
            </div>
          </motion.div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-neutral-200 bg-white">
        <div className="max-w-7xl mx-auto px-8 py-12">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 bg-gradient-to-br from-primary-900 to-primary-700 rounded-xl flex items-center justify-center">
                <img src="/logo.svg" alt="AI Mirror" className="w-6 h-6" />
              </div>
              <div>
                <p className="font-semibold text-neutral-900">AI Mirror</p>
                <p className="text-sm text-neutral-600">
                  © {new Date().getFullYear()} All rights reserved
                </p>
              </div>
            </div>

            <div className="flex gap-8 text-sm font-medium text-neutral-600">
              <a href="#" className="hover:text-primary-900 transition-colors">
                Privacy Policy
              </a>
              <a href="#" className="hover:text-primary-900 transition-colors">
                Terms of Service
              </a>
              <a href="#" className="hover:text-primary-900 transition-colors">
                Support
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

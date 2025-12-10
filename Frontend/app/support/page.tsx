"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, Mail, Bug, Lock, Trash2, AlertCircle } from "lucide-react";
import { motion } from "framer-motion";

export default function SupportPage() {
  const router = useRouter();

  const SubtleGradient = () => (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
      <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-neutral-50 to-sage-50 opacity-40"></div>
      <div className="absolute -top-1/3 left-1/2 w-[800px] h-[800px] bg-gradient-radial from-primary-200/20 to-transparent rounded-full blur-3xl"></div>
    </div>
  );

  const supportTopics = [
    {
      icon: Lock,
      title: "Password or login issues",
      description: "If you cannot log in or reset your password, contact support.",
      color: "from-primary-400 to-primary-600"
    },
    {
      icon: Trash2,
      title: "Data deletion or account removal",
      description: "You may request a full wipe of your data.",
      color: "from-red-400 to-red-600"
    },
    {
      icon: Bug,
      title: "Reporting bugs",
      description: "If something breaks, please provide browser and device details.",
      color: "from-sage-400 to-sage-600"
    },
    {
      icon: AlertCircle,
      title: "AI response concerns",
      description: "Remember: AI Mirror is not a therapist, and responses may not always perfectly match your emotional expectations.",
      color: "from-yellow-400 to-yellow-600"
    }
  ];

  return (
    <div className="min-h-screen bg-neutral-50">
      <SubtleGradient />

      {/* Header */}
      <header className="relative z-50 w-full bg-white/70 backdrop-blur-xl border-b border-neutral-200/80 shadow-sm">
        <div className="max-w-7xl mx-auto px-8 py-5 flex items-center gap-4">
          <button
            onClick={() => router.back()}
            className="p-2.5 hover:bg-neutral-100 rounded-xl transition-all hover:scale-105"
          >
            <ArrowLeft className="w-5 h-5 text-neutral-700" />
          </button>
          <div>
            <h1 className="text-lg font-semibold text-neutral-900">Support</h1>
            <p className="text-xs text-neutral-500">We're here to help</p>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="relative z-10 max-w-4xl mx-auto px-8 py-16">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="space-y-8"
        >
          {/* Hero Section */}
          <div className="bg-gradient-to-br from-white to-primary-50/30 border border-neutral-200 rounded-2xl p-10 shadow-lg text-center">
            <h2 className="text-3xl font-bold text-neutral-900 mb-4">Need help?</h2>
            <p className="text-lg text-neutral-600">We're here to assist.</p>
          </div>

          {/* Common Topics */}
          <div className="bg-white border border-neutral-200 rounded-2xl p-8 shadow-lg">
            <h3 className="text-2xl font-semibold text-neutral-900 mb-6">Common Topics</h3>
            <div className="space-y-4">
              {supportTopics.map((topic, index) => (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 * index, duration: 0.5 }}
                  className="flex gap-4 p-5 bg-neutral-50 border border-neutral-200 rounded-xl hover:shadow-md transition-shadow"
                >
                  <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${topic.color} flex items-center justify-center flex-shrink-0 shadow-md`}>
                    <topic.icon className="w-6 h-6 text-white" />
                  </div>
                  <div className="flex-1">
                    <h4 className="text-lg font-semibold text-neutral-900 mb-1">
                      {topic.title}
                    </h4>
                    <p className="text-sm text-neutral-600 leading-relaxed">
                      {topic.description}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          {/* Contact Section */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.6 }}
            className="bg-gradient-to-br from-primary-50 to-sage-50 border border-primary-200 rounded-2xl p-8 shadow-lg"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-md">
                <Mail className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-2xl font-semibold text-neutral-900">Contact Us</h3>
            </div>
            <p className="text-neutral-700 mb-4 leading-relaxed">
              📩 <span className="text-primary-600 font-semibold">Contact Team</span>
            </p>
            <p className="text-sm text-neutral-600">
              We usually respond within <span className="font-semibold text-neutral-700">24–48 hours</span>.
            </p>
          </motion.div>

          {/* Disclaimer */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6, duration: 0.6 }}
            className="bg-white border border-neutral-200 rounded-2xl p-8 shadow-lg"
          >
            <h3 className="text-xl font-semibold text-neutral-900 mb-4">Project Disclaimer</h3>
            <p className="text-neutral-700 leading-relaxed mb-3">
              AI Mirror is a student-built <span className="font-semibold">Final Year Project</span>.
            </p>
            <p className="text-neutral-600 text-sm leading-relaxed">
              All processing is intended for learning and research purposes only.
            </p>
          </motion.div>
        </motion.div>
      </main>
    </div>
  );
}

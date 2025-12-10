"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { motion } from "framer-motion";

export default function PrivacyPolicyPage() {
  const router = useRouter();

  const SubtleGradient = () => (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
      <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-neutral-50 to-sage-50 opacity-40"></div>
      <div className="absolute -top-1/3 left-1/2 w-[800px] h-[800px] bg-gradient-radial from-primary-200/20 to-transparent rounded-full blur-3xl"></div>
    </div>
  );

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
            <h1 className="text-lg font-semibold text-neutral-900">Privacy Policy</h1>
            <p className="text-xs text-neutral-500">Last Updated: December 10, 2025</p>
          </div>
        </div>
      </header>

      {/* Content */}
      <main className="relative z-10 max-w-4xl mx-auto px-8 py-16">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="bg-white border border-neutral-200 rounded-2xl p-10 shadow-lg"
        >
          <h2 className="text-3xl font-bold text-neutral-900 mb-6">Privacy Policy — AI Mirror</h2>
          
          <div className="prose prose-neutral max-w-none">
            <p className="text-neutral-700 leading-relaxed mb-6">
              AI Mirror ("we", "our", "the system") is an academic Final Year Project designed to help users reflect on their emotions through AI-assisted journaling and conversations. This Privacy Policy explains what we collect, how we use it, and how we protect it.
            </p>

            <h3 className="text-2xl font-semibold text-neutral-900 mt-8 mb-4">Information We Collect</h3>
            
            <h4 className="text-xl font-semibold text-neutral-900 mt-6 mb-3">1. Account Information</h4>
            <p className="text-neutral-700 leading-relaxed mb-4">
              When you create an account using our custom authentication system, we collect:
            </p>
            <ul className="list-disc list-inside text-neutral-700 space-y-2 mb-4">
              <li>Name (or nickname)</li>
              <li>Email address</li>
              <li>Password (hashed, never stored in plain text)</li>
            </ul>
            <p className="text-neutral-700 leading-relaxed mb-4">We use:</p>
            <ul className="list-disc list-inside text-neutral-700 space-y-2 mb-6">
              <li>Secure hashing (bcrypt/argon2) for passwords</li>
              <li>JWT tokens for session authentication</li>
            </ul>

            <h4 className="text-xl font-semibold text-neutral-900 mt-6 mb-3">2. User Input Data</h4>
            <p className="text-neutral-700 leading-relaxed mb-4">
              AI Mirror stores data you choose to create:
            </p>
            <ul className="list-disc list-inside text-neutral-700 space-y-2 mb-6">
              <li>Journal entries</li>
              <li>Chat transcripts</li>
              <li>Voice call transcripts (generated using Whisper STT)</li>
              <li>Detected emotions from text or audio</li>
              <li>Avatar selection</li>
              <li>Interaction logs (for insights and analytics)</li>
            </ul>

            <h4 className="text-xl font-semibold text-neutral-900 mt-6 mb-3">3. Technical Information</h4>
            <p className="text-neutral-700 leading-relaxed mb-4">
              We automatically collect:
            </p>
            <ul className="list-disc list-inside text-neutral-700 space-y-2 mb-4">
              <li>Browser & device type</li>
              <li>IP address (for security)</li>
              <li>Timestamped logs</li>
            </ul>
            <p className="text-neutral-700 leading-relaxed mb-6">
              This is standard and used only for platform safety.
            </p>

            <h3 className="text-2xl font-semibold text-neutral-900 mt-8 mb-4">How We Use Your Data</h3>
            <p className="text-neutral-700 leading-relaxed mb-4">
              Your data enables AI Mirror to:
            </p>
            <ul className="list-disc list-inside text-neutral-700 space-y-2 mb-4">
              <li>Generate personalized AI responses</li>
              <li>Provide emotion trend graphs</li>
              <li>Offer wellness insights & behavior patterns</li>
              <li>Improve the accuracy of emotion detection</li>
              <li>Maintain your interaction history</li>
            </ul>
            <p className="text-neutral-700 leading-relaxed font-semibold mb-6">
              We never use your data for advertising or profiling.
            </p>

            <h3 className="text-2xl font-semibold text-neutral-900 mt-8 mb-4">AI Processing Details</h3>
            <p className="text-neutral-700 leading-relaxed mb-4">
              AI Mirror uses:
            </p>
            <ul className="list-disc list-inside text-neutral-700 space-y-2 mb-4">
              <li>LLM APIs (OpenAI or alternatives) for generating responses</li>
              <li>Local / server-hosted ML models for emotion classification</li>
              <li>FAISS for semantic memory retrieval</li>
              <li>Whisper / similar STT for converting voice to text</li>
            </ul>
            <p className="text-neutral-700 leading-relaxed mb-6">
              Your content is processed only to generate insights and responses. We do not fine-tune external models using user data.
            </p>

            <h3 className="text-2xl font-semibold text-neutral-900 mt-8 mb-4">Data Security & Storage</h3>
            <p className="text-neutral-700 leading-relaxed mb-4">
              Your data is stored in PostgreSQL with:
            </p>
            <ul className="list-disc list-inside text-neutral-700 space-y-2 mb-4">
              <li>JWT-protected API routes</li>
              <li>HTTPS/TLS for all communication</li>
              <li>Role-based access control inside backend services</li>
            </ul>
            <p className="text-neutral-700 leading-relaxed mb-6">
              Passwords are hashed using Argon2 or bcrypt.
            </p>

            <h3 className="text-2xl font-semibold text-neutral-900 mt-8 mb-4">Data Retention</h3>
            <p className="text-neutral-700 leading-relaxed mb-4">
              Data is kept as long as your account remains active. You can request:
            </p>
            <ul className="list-disc list-inside text-neutral-700 space-y-2 mb-6">
              <li>Account deletion</li>
              <li>Data removal</li>
              <li>Export of your data</li>
            </ul>

            <h3 className="text-2xl font-semibold text-neutral-900 mt-8 mb-4">Your Rights</h3>
            <p className="text-neutral-700 leading-relaxed mb-4">
              You may:
            </p>
            <ul className="list-disc list-inside text-neutral-700 space-y-2 mb-6">
              <li>Access your journal and chat history</li>
              <li>Request deletion of all stored content</li>
              <li>Correct personal details</li>
              <li>Withdraw from the system entirely</li>
            </ul>

            <h3 className="text-2xl font-semibold text-neutral-900 mt-8 mb-4">Contact</h3>
            <p className="text-neutral-700 leading-relaxed">
              For data-related inquiries:<br />
              📩 <span className="text-primary-600 font-semibold">Contact Team</span>
            </p>
          </div>
        </motion.div>
      </main>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { motion } from "framer-motion";

export default function Home() {
  const router = useRouter();
  const { isSignedIn, isLoaded } = useUser();

  const handleStart = () => {
    if (!isLoaded) return; // wait until Clerk finishes loading

    if (isSignedIn) {
      router.push("/chat"); // ✅ user already logged in
    } else {
      router.push("/sign-in"); // ❌ not logged in
    }
  };

  return (
    <main className="flex flex-col items-center justify-center min-h-screen bg-gradient-to-br from-indigo-50 via-white to-purple-100 p-6 text-center">
      {/* Background Glow */}
      <div className="absolute inset-0 overflow-hidden -z-10">
        <div className="absolute top-1/2 left-1/2 w-[600px] h-[600px] bg-indigo-200/30 rounded-full blur-3xl transform -translate-x-1/2 -translate-y-1/2 animate-pulse" />
      </div>

      {/* Title */}
      <motion.h1
        className="text-5xl sm:text-6xl font-extrabold text-indigo-700 mb-4 tracking-tight"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8 }}
      >
        Welcome to <span className="text-purple-600">AI Mirror</span>
      </motion.h1>

      {/* Subtitle */}
      <motion.p
        className="text-gray-600 max-w-lg mb-10 text-lg"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.8 }}
      >
        Your personal reflection powered by Artificial Intelligence.
        <span className="block mt-1 text-sm text-gray-400">
          {isLoaded ? "Ready to connect." : "Connecting to Clerk..."}
        </span>
      </motion.p>

      {/* Button */}
      <motion.button
        onClick={handleStart}
        className="relative bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-8 rounded-full shadow-md transition-all duration-300 hover:shadow-lg hover:scale-105"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.97 }}
      >
        {isSignedIn ? "Go to Chat 💬" : "Start Conversation"}
      </motion.button>

      {/* Footer */}
      <motion.p
        className="mt-12 text-sm text-gray-400"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.2 }}
      >
        Designed for self-reflection and growth 🌱
      </motion.p>
    </main>
  );
}

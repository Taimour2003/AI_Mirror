"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Mail, Lock, ArrowRight, ShieldAlert, Sparkles } from "lucide-react";

export default function SignInPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim() || !password.trim()) {
      setError("Please enter your email and password.");
      return;
    }

    try {
      setLoading(true);

      const res = await signIn("credentials", {
        redirect: false,
        email,
        password,
      });

      console.log("SIGN-IN RESPONSE:", res);

      if (res?.error) {
        setError("Invalid email or password.");
        return;
      }

      // Success
      router.push("/dashboard");
    } catch (err) {
      console.error("Login error:", err);
      setError("Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const goToSignUp = () => {
    router.push("/sign-up");
  };

  const SubtleBackground = () => (
    <div className="fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-neutral-50 to-sage-50" />
      <div className="absolute -top-40 -left-32 w-96 h-96 bg-primary-200/40 rounded-full blur-3xl" />
      <div className="absolute -bottom-40 -right-32 w-[420px] h-[420px] bg-accent-200/40 rounded-full blur-3xl" />
    </div>
  );

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-10">
      <SubtleBackground />

      <motion.div
        initial={{ opacity: 0, y: 25 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: "easeOut" }}
        className="w-full max-w-4xl grid lg:grid-cols-[1.1fr,1fr] gap-8"
      >
        {/* LEFT SECTION (Branding) */}
        <div className="relative bg-gradient-to-br from-primary-900 via-primary-700 to-sage-600 text-white p-10 rounded-3xl shadow-2xl overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.2),_transparent_60%)]" />

          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 border border-white/20 mb-6">
              <Sparkles className="w-4 h-4" />
              <span className="text-xs font-semibold tracking-wide">
                Welcome back
              </span>
            </div>

            <h1 className="text-4xl lg:text-5xl font-semibold leading-tight mb-4">
              Continue your{" "}
              <span className="bg-gradient-to-r from-sage-200 to-accent-200 bg-clip-text text-transparent">
                emotional journey
              </span>
              .
            </h1>

            <p className="text-sm lg:text-base text-white/80 mb-6 max-w-md">
              Log in to your AI-assisted reflection space and reconnect with your progress.
            </p>

            <div className="grid grid-cols-2 gap-4 text-xs lg:text-sm mt-6">
              <div className="bg-white/10 rounded-2xl p-3">
                <p className="text-white/70 mb-1">Total Sessions</p>
                <p className="text-lg font-semibold">240+</p>
              </div>
              <div className="bg-white/10 rounded-2xl p-3">
                <p className="text-white/70 mb-1">Avg Mood Lift</p>
                <p className="text-lg font-semibold">+18%</p>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SECTION (Login Form) */}
        <div className="bg-white/80 backdrop-blur-xl border border-neutral-200 rounded-3xl shadow-2xl p-8">
          <h2 className="text-2xl font-semibold text-neutral-900 mb-2">
            Sign in
          </h2>
          <p className="text-sm text-neutral-500 mb-6">
            Welcome back — enter your credentials to continue.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Email */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1">
                <Mail className="w-3.5 h-3.5" />
                Email address
              </label>

              <div className="relative">
                <input
                  type="email"
                  className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 pl-10 text-sm outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition-all"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />

                <Mail className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" />
                Password
              </label>

              <div className="relative">
                <input
                  type="password"
                  className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 pl-10 text-sm outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition-all"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />

                <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* Error Box */}
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4" />
                {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-900 to-primary-700 px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:shadow-xl hover:translate-y-[1px] transition-all disabled:opacity-60 disabled:hover:translate-y-0"
            >
              {loading ? "Signing in..." : "Sign in"}
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Footer */}
          <div className="mt-5 flex items-center justify-between text-xs text-neutral-500">
            <span>Don't have an account?</span>
            <button
              onClick={goToSignUp}
              className="font-semibold text-primary-800 hover:text-primary-900"
            >
              Create an account
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

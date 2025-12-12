"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, ArrowLeft, Mail, Lock, ShieldAlert, KeyRound } from "lucide-react";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "verify" | "reset">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const goToSignIn = () => {
    router.push("/sign-in");
  };

  const handleSendOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to send OTP");
        setLoading(false);
        return;
      }

      setSuccess("OTP sent to your email!");
      setStep("verify");
      setResendCooldown(60);
      
      const interval = setInterval(() => {
        setResendCooldown((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      
      setLoading(false);
    } catch (err) {
      console.error(err);
      setError("Failed to send OTP. Please try again.");
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      const verifyRes = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, otp }),
      });

      const verifyData = await verifyRes.json();

      if (!verifyRes.ok) {
        setError(verifyData.error || "Invalid OTP");
        setLoading(false);
        return;
      }

      setSuccess("OTP verified! Now set your new password.");
      setStep("reset");
      setLoading(false);
    } catch (err) {
      console.error(err);
      setError("Verification failed. Please try again.");
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword.length < 6) {
      setError("Password must be at least 6 characters long");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password: newPassword }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to reset password");
        setLoading(false);
        return;
      }

      setSuccess("Password reset successful! Redirecting to sign in...");
      setTimeout(() => {
        router.push("/sign-in");
      }, 2000);
    } catch (err) {
      console.error(err);
      setError("Failed to reset password. Please try again.");
      setLoading(false);
    }
  };

  const handleResendOTP = async () => {
    if (resendCooldown > 0) return;
    
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to resend OTP");
        setLoading(false);
        return;
      }

      setSuccess("New OTP sent to your email!");
      setResendCooldown(60);
      
      const interval = setInterval(() => {
        setResendCooldown((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      
      setLoading(false);
    } catch (err) {
      console.error(err);
      setError("Failed to resend OTP. Please try again.");
      setLoading(false);
    }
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
      
      <button
        onClick={goToSignIn}
        className="fixed top-6 left-6 z-50 flex items-center gap-2 px-4 py-2 rounded-xl bg-white/90 backdrop-blur-sm border border-neutral-200 text-neutral-700 text-sm font-semibold hover:bg-white hover:shadow-lg transition-all"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Sign In
      </button>

      <motion.div
        initial={{ opacity: 0, y: 25 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: "easeOut" }}
        className="w-full max-w-md"
      >
        <div className="bg-white/80 backdrop-blur-xl border border-neutral-200 rounded-3xl shadow-2xl p-8">
          <div className="flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-primary-900 to-primary-700 mb-6 mx-auto">
            <KeyRound className="w-7 h-7 text-white" />
          </div>

          <h2 className="text-2xl font-semibold text-neutral-900 mb-2 text-center">
            Reset Password
          </h2>
          <p className="text-sm text-neutral-500 mb-6 text-center">
            {step === "email" && "Enter your email to receive a verification code"}
            {step === "verify" && "Enter the 6-digit code sent to your email"}
            {step === "reset" && "Create a new password for your account"}
          </p>

          {/* Email Step */}
          {step === "email" && (
            <form onSubmit={handleSendOTP} className="space-y-4">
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
                    required
                  />
                  <Mail className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4" />
                  {error}
                </div>
              )}

              {success && (
                <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-700">
                  {success}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-900 to-primary-700 px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:shadow-xl hover:translate-y-[1px] transition-all disabled:opacity-60"
              >
                {loading ? "Sending..." : "Send Verification Code"}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          )}

          {/* OTP Verification Step */}
          {step === "verify" && (
            <form onSubmit={handleVerifyOTP} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-700">
                  Verification Code
                </label>
                <input
                  type="text"
                  maxLength={6}
                  className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-center text-2xl tracking-widest font-semibold outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition-all"
                  placeholder="000000"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  required
                />
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4" />
                  {error}
                </div>
              )}

              {success && (
                <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-700">
                  {success}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || otp.length !== 6}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-900 to-primary-700 px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:shadow-xl hover:translate-y-[1px] transition-all disabled:opacity-60"
              >
                {loading ? "Verifying..." : "Verify Code"}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={handleResendOTP}
                disabled={resendCooldown > 0}
                className="w-full text-xs text-neutral-600 hover:text-primary-700 font-medium transition-colors disabled:opacity-50"
              >
                {resendCooldown > 0
                  ? `Resend code in ${resendCooldown}s`
                  : "Resend verification code"}
              </button>
            </form>
          )}

          {/* Reset Password Step */}
          {step === "reset" && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" />
                  New Password
                </label>
                <div className="relative">
                  <input
                    type="password"
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 pl-10 text-sm outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition-all"
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" />
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    type="password"
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 pl-10 text-sm outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition-all"
                    placeholder="Confirm new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4" />
                  {error}
                </div>
              )}

              {success && (
                <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-700">
                  {success}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-900 to-primary-700 px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:shadow-xl hover:translate-y-[1px] transition-all disabled:opacity-60"
              >
                {loading ? "Resetting..." : "Reset Password"}
                {!loading && <ArrowRight className="w-4 h-4" />}
              </button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}

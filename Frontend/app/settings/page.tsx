"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { motion } from "framer-motion";
import { 
  ArrowLeft, 
  User, 
  Mail, 
  Lock, 
  Save, 
  ShieldAlert, 
  CheckCircle,
  KeyRound,
  LogOut
} from "lucide-react";

export default function SettingsPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // User info
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [profilePictureFile, setProfilePictureFile] = useState<File | null>(null);
  const [profilePicturePreview, setProfilePicturePreview] = useState<string | null>(null);
  const [currentProfilePictureUrl, setCurrentProfilePictureUrl] = useState<string | null>(null);
  const [showPicturePicker, setShowPicturePicker] = useState(false);

  // Password change
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Auth guard
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/sign-in");
    }
  }, [status, router]);

  // Load user data
  useEffect(() => {
    if (session?.user) {
      setEmail(session.user.email || "");
      setName(session.user.name || localStorage.getItem("userName") || "");
      setCurrentProfilePictureUrl(localStorage.getItem("profilePictureUrl"));

      const loadProfilePicture = async () => {
        try {
          const response = await fetch("/api/auth/get-user-name", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: session.user?.email }),
          });

          if (!response.ok) {
            return;
          }

          const data = await response.json();
          if (data?.profilePictureUrl) {
            setCurrentProfilePictureUrl(data.profilePictureUrl);
            localStorage.setItem("profilePictureUrl", data.profilePictureUrl);
          }
        } catch (fetchError) {
          console.error("Failed to load profile picture:", fetchError);
        }
      };

      loadProfilePicture();
    }
  }, [session]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);

    try {
      let profilePictureUrl = currentProfilePictureUrl;

      if (profilePictureFile) {
        const formData = new FormData();
        formData.append("file", profilePictureFile);

        const uploadResponse = await fetch("/api/auth/upload-profile-picture", {
          method: "POST",
          body: formData,
        });

        const uploadData = await uploadResponse.json();

        if (!uploadResponse.ok) {
          setError(uploadData.error || "Failed to upload profile picture");
          setLoading(false);
          return;
        }

        profilePictureUrl = uploadData.url || null;
      }

      const response = await fetch("/api/auth/update-profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, profilePictureUrl }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to update profile");
        setLoading(false);
        return;
      }

      localStorage.setItem("userName", name);
      if (profilePictureUrl) {
        localStorage.setItem("profilePictureUrl", profilePictureUrl);
        setCurrentProfilePictureUrl(profilePictureUrl);
      }
      setProfilePictureFile(null);
      setProfilePicturePreview(null);
      setShowPicturePicker(false);
      setSuccess("Profile updated successfully!");
      setTimeout(() => {
        setSuccess(null);
      }, 3000);
      setLoading(false);
    } catch (err) {
      console.error(err);
      setError("Failed to update profile");
      setLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (newPassword.length < 6) {
      setError("New password must be at least 6 characters");
      return;
    }

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          currentPassword, 
          newPassword 
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Failed to change password");
        setLoading(false);
        return;
      }

      setSuccess("Password changed successfully!");
      setTimeout(() => {
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        setSuccess(null);
      }, 2000);
      setLoading(false);
    } catch (err) {
      console.error(err);
      setError("Failed to change password");
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut({ callbackUrl: "/" });
  };

  const getDisplayProfileImageUrl = () => {
    const rawUrl = profilePicturePreview || currentProfilePictureUrl;
    if (!rawUrl) {
      return "";
    }

    if (rawUrl.startsWith("blob:")) {
      return rawUrl;
    }

    return `/api/auth/profile-picture?url=${encodeURIComponent(rawUrl)}`;
  };

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-neutral-600">Loading...</div>
      </div>
    );
  }

  const SubtleBackground = () => (
    <div className="fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-neutral-50 to-sage-50" />
      <div className="absolute -top-40 -left-32 w-96 h-96 bg-primary-200/40 rounded-full blur-3xl" />
      <div className="absolute -bottom-40 -right-32 w-[420px] h-[420px] bg-accent-200/40 rounded-full blur-3xl" />
    </div>
  );

  return (
    <div className="min-h-screen px-4 py-10">
      <SubtleBackground />

      <button
        onClick={() => router.push("/dashboard")}
        className="fixed top-6 left-6 z-50 flex items-center gap-2 px-4 py-2 rounded-xl bg-white/90 backdrop-blur-sm border border-neutral-200 text-neutral-700 text-sm font-semibold hover:bg-white hover:shadow-lg transition-all"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Dashboard
      </button>

      <div className="max-w-3xl mx-auto pt-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-3xl font-bold text-neutral-900 mb-2">Settings</h1>
              <p className="text-neutral-600">Manage your account and preferences</p>
            </div>
            <button
              onClick={handleSignOut}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold hover:bg-red-100 transition-all"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>

          {/* Profile Section */}
          <div className="bg-white/80 backdrop-blur-xl border border-neutral-200 rounded-3xl shadow-xl p-8 mb-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-900 to-primary-700 flex items-center justify-center">
                <User className="w-5 h-5 text-white" />
              </div>
              <h2 className="text-xl font-semibold text-neutral-900">Profile Information</h2>
            </div>

            <form onSubmit={handleUpdateProfile} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1">
                  <User className="w-3.5 h-3.5" />
                  Profile Picture
                </label>
                <div className="flex items-center gap-4">
                  {(profilePicturePreview || currentProfilePictureUrl) ? (
                    <img
                      src={getDisplayProfileImageUrl()}
                      alt="Profile"
                      className="w-14 h-14 rounded-full object-cover border border-neutral-200"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-neutral-100 border border-neutral-200 flex items-center justify-center text-neutral-400 text-xs">
                      No Photo
                    </div>
                  )}

                  {!showPicturePicker ? (
                    <button
                      type="button"
                      onClick={() => setShowPicturePicker(true)}
                      className="px-4 py-2 rounded-xl border border-neutral-200 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 transition-all"
                    >
                      {currentProfilePictureUrl || profilePicturePreview ? "Change Picture" : "Upload Picture"}
                    </button>
                  ) : (
                    <input
                      type="file"
                      accept="image/*"
                      className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition-all"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setProfilePictureFile(file);
                        if (file) {
                          setProfilePicturePreview(URL.createObjectURL(file));
                        } else {
                          setProfilePicturePreview(null);
                        }
                      }}
                    />
                  )}
                </div>
                <p className="text-xs text-neutral-500 mt-1">Current picture is shown first. Use Change Picture to replace it.</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1">
                  <User className="w-3.5 h-3.5" />
                  Display Name
                </label>
                <div className="relative">
                  <input
                    type="text"
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 pl-10 text-sm outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition-all"
                    placeholder="Your name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <User className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1">
                  <Mail className="w-3.5 h-3.5" />
                  Email Address
                </label>
                <div className="relative">
                  <input
                    type="email"
                    className="w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 pl-10 text-sm outline-none text-neutral-500 cursor-not-allowed"
                    value={email}
                    disabled
                  />
                  <Mail className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
                <p className="text-xs text-neutral-500 mt-1">Email cannot be changed</p>
              </div>

              {success && (
                <div className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-700 flex items-center gap-2">
                  <CheckCircle className="w-4 h-4" />
                  {success}
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4" />
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-900 to-primary-700 px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:shadow-xl hover:translate-y-[1px] transition-all disabled:opacity-60"
              >
                {loading ? "Saving..." : "Save Changes"}
                <Save className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Password Section */}
          <div className="bg-white/80 backdrop-blur-xl border border-neutral-200 rounded-3xl shadow-xl p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-900 to-primary-700 flex items-center justify-center">
                <KeyRound className="w-5 h-5 text-white" />
              </div>
              <h2 className="text-xl font-semibold text-neutral-900">Change Password</h2>
            </div>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" />
                  Current Password
                </label>
                <div className="relative">
                  <input
                    type="password"
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 pl-10 text-sm outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition-all"
                    placeholder="Enter current password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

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
                  />
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-700 flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" />
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    type="password"
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3.5 py-2.5 pl-10 text-sm outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition-all"
                    placeholder="Confirm new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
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

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-primary-900 to-primary-700 px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:shadow-xl hover:translate-y-[1px] transition-all disabled:opacity-60"
              >
                {loading ? "Changing..." : "Change Password"}
                <KeyRound className="w-4 h-4" />
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

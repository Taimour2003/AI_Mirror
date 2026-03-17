"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import Image from "next/image";

export default function OnboardingPage() {
  const router = useRouter();
  const { data: session, status } = useSession();

  const [step, setStep] = useState(1);
  const [preferredName, setPreferredName] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState<string | null>(null);
  const [profilePictureFile, setProfilePictureFile] = useState<File | null>(null);
  const [profilePicturePreview, setProfilePicturePreview] = useState<string | null>(null);
  const [isUploadingPicture, setIsUploadingPicture] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const avatars = [
    { id: "adam", name: "Adam", description: "Calm & Supportive", image: "/avatars/image1.jpeg" },
    { id: "marcus", name: "Marcus", description: "Energetic & Positive", image: "/avatars/image2.avif" },
    { id: "omar", name: "Omar", description: "Thoughtful & Wise", image: "/avatars/image3.png" },
    { id: "david", name: "David", description: "Peaceful & Patient", image: "/avatars/image4.jpeg" },
  ];

  // 🔐 Redirect if not logged in
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/sign-in");
    }
  }, [status, router]);

  // 🔍 Check if onboarding already completed from database
  useEffect(() => {
    const checkOnboarding = async () => {
      if (status === "authenticated" && session?.user?.email) {
        try {
          const response = await fetch("/api/auth/check-onboarding");
          const data = await response.json();
          
          if (data.onboardingCompleted) {
            console.log("✅ Onboarding already complete, redirecting to dashboard");
            router.push("/dashboard");
          }
        } catch (error) {
          console.error("Error checking onboarding status:", error);
        }
      }
    };
    
    checkOnboarding();
  }, [status, session, router]);

  // 🔤 Don't prefill name - let user enter it themselves
  // useEffect(() => {
  //   if (session?.user?.email && !preferredName) {
  //     const emailUsername = session.user.email.split("@")[0];
  //     setPreferredName(emailUsername);
  //   }
  // }, [session, preferredName]);

  const handleComplete = async () => {
    try {
      console.log("🚀 Completing onboarding...");

      let profilePictureUrl: string | null = null;

      if (profilePictureFile) {
        setIsUploadingPicture(true);
        setUploadError(null);

        const formData = new FormData();
        formData.append("file", profilePictureFile);

        const uploadResponse = await fetch("/api/auth/upload-profile-picture", {
          method: "POST",
          body: formData,
        });

        const uploadData = await uploadResponse.json();

        if (!uploadResponse.ok) {
          setUploadError(uploadData.error || "Failed to upload profile picture");
          setIsUploadingPicture(false);
          return;
        }

        profilePictureUrl = uploadData.url || null;
        setIsUploadingPicture(false);
      }
      
      // Mark onboarding as completed and save name via API
      const response = await fetch("/api/auth/complete-onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          name: preferredName,
          avatar: selectedAvatar,
          profilePictureUrl,
        }),
      });

      const data = await response.json();
      
      if (response.ok) {
        console.log("✅ Onboarding API call successful:", data);
        
        // Store preferences locally
        if (typeof window !== "undefined") {
          localStorage.setItem("onboardingComplete", "true");
          localStorage.setItem("userName", preferredName);
          localStorage.setItem("selectedAvatar", selectedAvatar || "");
          if (profilePictureUrl) {
            localStorage.setItem("profilePictureUrl", profilePictureUrl);
          }
          
          console.log("💾 Saved to localStorage:", {
            userName: preferredName,
            avatar: selectedAvatar,
            profilePictureUrl,
          });
        }
        
        console.log("🎉 Redirecting to dashboard...");
        router.push("/dashboard");
      } else {
        console.error("❌ Failed to complete onboarding:", data);
        
        // Still save locally and redirect (graceful degradation)
        if (typeof window !== "undefined") {
          localStorage.setItem("onboardingComplete", "true");
          localStorage.setItem("userName", preferredName);
          localStorage.setItem("selectedAvatar", selectedAvatar || "");
          if (profilePictureUrl) {
            localStorage.setItem("profilePictureUrl", profilePictureUrl);
          }
        }
        
        router.push("/dashboard");
      }
    } catch (error) {
      console.error("❌ Error completing onboarding:", error);
      
      // Graceful fallback - save locally and continue
      if (typeof window !== "undefined") {
        localStorage.setItem("onboardingComplete", "true");
        localStorage.setItem("userName", preferredName);
        localStorage.setItem("selectedAvatar", selectedAvatar || "");
      }
      
      router.push("/dashboard");
    }
  };

  const SubtleGradient = () => (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
      <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-neutral-50 to-sage-50 opacity-60"></div>
      <div className="absolute -top-1/2 -left-1/4 w-[600px] h-[600px] bg-primary-100/20 rounded-full blur-3xl"></div>
      <div className="absolute -bottom-1/2 -right-1/4 w-[600px] h-[600px] bg-accent-100/20 rounded-full blur-3xl"></div>
    </div>
  );

  // ⏳ Loading state
  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="text-primary-900 animate-pulse font-semibold">
          Loading your journey...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 flex items-center justify-center p-8">
      <SubtleGradient />

      <motion.div
        className="relative z-10 max-w-2xl w-full"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
      >
        <div className="bg-white/90 backdrop-blur-xl border border-neutral-200 rounded-3xl p-10 md:p-14 shadow-2xl">
          {/* Progress Bar */}
          <div className="mb-10">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-neutral-700">
                Step {step} of 3
              </span>
            </div>
            <div className="relative h-3 bg-neutral-100 rounded-full overflow-hidden shadow-inner">
              <motion.div
                className="absolute inset-y-0 left-0 bg-gradient-to-r from-primary-600 to-primary-800 rounded-full shadow-sm"
                initial={{ width: 0 }}
                animate={{ width: `${(step / 3) * 100}%` }}
                transition={{ duration: 0.6, ease: "easeOut" }}
              />
              <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 animate-pulse"></div>
            </div>
          </div>

          {/* STEP 1: Name */}
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ duration: 0.4 }}
              className="space-y-8"
            >
              <div className="text-center mb-8">
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.2, duration: 0.5 }}
                  className="w-24 h-24 bg-gradient-to-br from-primary-900 to-primary-700 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-2xl"
                >
                  <img src="/logo.svg" alt="AI Mirror" className="w-14 h-14" />
                </motion.div>
                <h2 className="text-4xl font-semibold text-neutral-900 mb-3 tracking-tight">
                  Welcome to AI Mirror
                </h2>
                <p className="text-lg text-neutral-600">
                  What should we call you?
                </p>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-semibold text-neutral-700">
                  Your Name
                </label>
                <input
                  type="text"
                  value={preferredName}
                  onChange={(e) => setPreferredName(e.target.value)}
                  placeholder="Enter your first name"
                  className="w-full px-6 py-4 border-2 border-neutral-200 rounded-xl focus:border-primary-900 focus:ring-4 focus:ring-primary-100 outline-none transition-all text-neutral-900 text-lg bg-white shadow-sm"
                  autoFocus
                />
              </div>

              <button
                onClick={() => setStep(2)}
                disabled={!preferredName.trim()}
                className="w-full py-4 bg-gradient-to-r from-primary-900 to-primary-700 text-white rounded-xl font-semibold hover:shadow-xl hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 transition-all duration-300 flex items-center justify-center gap-2"
              >
                Continue
                <ArrowRight className="w-5 h-5" />
              </button>
            </motion.div>
          )}

          {/* STEP 2: Avatar Selection */}
          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ duration: 0.4 }}
              className="space-y-8"
            >
              <div className="text-center mb-8">
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.2, duration: 0.5 }}
                  className="w-24 h-24 bg-gradient-to-br from-primary-900 to-primary-700 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-2xl"
                >
                  <img src="/logo.svg" alt="AI Mirror" className="w-14 h-14" />
                </motion.div>
                <h2 className="text-4xl font-semibold text-neutral-900 mb-3 tracking-tight">
                  Choose Your AI Companion
                </h2>
                <p className="text-lg text-neutral-600">
                  Select a voice that resonates with you
                </p>
              </div>

              <div className="grid grid-cols-2 gap-5">
                {avatars.map((avatar, i) => (
                  <motion.button
                    key={avatar.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.3 + i * 0.1, duration: 0.4 }}
                    onClick={() => setSelectedAvatar(avatar.id)}
                    className={`relative p-10 rounded-3xl border-2 transition-all duration-300 ${
                      selectedAvatar === avatar.id
                        ? "border-primary-900 bg-gradient-to-br from-primary-50 to-sage-50 shadow-xl scale-105"
                        : "border-neutral-200 bg-white hover:border-sage-400 hover:shadow-lg"
                    }`}
                  >
                    {selectedAvatar === avatar.id && (
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="absolute -top-2 -right-2 w-8 h-8 bg-gradient-to-br from-sage-500 to-sage-700 rounded-full flex items-center justify-center shadow-lg"
                      >
                        <svg
                          className="w-5 h-5 text-white"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={3}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M5 13l4 4L19 7"
                          />
                        </svg>
                      </motion.div>
                    )}
                    <div className="w-20 h-20 mx-auto mb-4 rounded-full overflow-hidden bg-neutral-100 relative">
                      <Image
                        src={avatar.image}
                        alt={avatar.name}
                        width={80}
                        height={80}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="text-base font-bold text-neutral-900">
                      {avatar.name}
                    </div>
                    <div className="text-xs text-neutral-600 mt-1">
                      {avatar.description}
                    </div>
                  </motion.button>
                ))}
              </div>

              <div className="flex gap-4">
                <button
                  onClick={() => setStep(1)}
                  className="px-8 py-4 border-2 border-neutral-200 text-neutral-700 rounded-xl font-semibold hover:border-neutral-300 hover:bg-neutral-50 transition-all"
                >
                  Back
                </button>
                <button
                  onClick={() => setStep(3)}
                  disabled={!selectedAvatar}
                  className="flex-1 py-4 bg-gradient-to-r from-primary-900 to-primary-700 text-white rounded-xl font-semibold hover:shadow-xl hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 transition-all duration-300 flex items-center justify-center gap-2"
                >
                  Continue
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              transition={{ duration: 0.4 }}
              className="space-y-8"
            >
              <div className="text-center mb-8">
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.2, duration: 0.5 }}
                  className="w-24 h-24 bg-gradient-to-br from-primary-900 to-primary-700 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-2xl"
                >
                  <img src="/logo.svg" alt="AI Mirror" className="w-14 h-14" />
                </motion.div>
                <h2 className="text-4xl font-semibold text-neutral-900 mb-3 tracking-tight">
                  Add a Profile Picture
                </h2>
                <p className="text-lg text-neutral-600">
                  Optional: upload your own photo or continue without one
                </p>
              </div>

              <div className="space-y-4">
                <label className="block text-sm font-semibold text-neutral-700">
                  Profile Picture (Optional)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setProfilePictureFile(file);
                    setUploadError(null);

                    if (file) {
                      const previewUrl = URL.createObjectURL(file);
                      setProfilePicturePreview(previewUrl);
                    } else {
                      setProfilePicturePreview(null);
                    }
                  }}
                  className="w-full px-4 py-3 border-2 border-neutral-200 rounded-xl focus:border-primary-900 focus:ring-4 focus:ring-primary-100 outline-none transition-all text-neutral-900 bg-white shadow-sm"
                />

                {profilePicturePreview && (
                  <div className="w-24 h-24 rounded-full overflow-hidden border-2 border-neutral-200">
                    <img
                      src={profilePicturePreview}
                      alt="Profile preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                {uploadError && (
                  <p className="text-sm text-red-600">{uploadError}</p>
                )}
              </div>

              <div className="flex gap-4">
                <button
                  onClick={() => setStep(2)}
                  className="px-8 py-4 border-2 border-neutral-200 text-neutral-700 rounded-xl font-semibold hover:border-neutral-300 hover:bg-neutral-50 transition-all"
                >
                  Back
                </button>
                <button
                  onClick={handleComplete}
                  disabled={isUploadingPicture}
                  className="flex-1 py-4 bg-gradient-to-r from-primary-900 to-primary-700 text-white rounded-xl font-semibold hover:shadow-xl hover:scale-105 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 transition-all duration-300 flex items-center justify-center gap-2"
                >
                  {isUploadingPicture ? "Uploading..." : "Complete Setup"}
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  );
}

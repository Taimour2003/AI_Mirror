"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { motion } from "framer-motion";
import { Video, ArrowLeft, Brain } from "lucide-react";
import dynamic from "next/dynamic";

const VideoDisplay = dynamic(() => import("./VideoDisplay"), { ssr: false });

export default function VideoCallPage() {
  const router = useRouter();
  const { data: session, status } = useSession();
  const [showCallDisplay, setShowCallDisplay] = useState(false);
  const [userName, setUserName] = useState("User");
  const [profilePictureUrl, setProfilePictureUrl] = useState<string>("");
  const [avatar, setAvatar] = useState({
    id: "video-ai",
    name: "AI Video Assistant",
    image: "/avatars/image2.avif",
  });

  // 🔐 Auth guard
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/sign-in");
    }
  }, [status, router]);

  // Load user name and avatar from database
  useEffect(() => {
    const loadUserData = async () => {
      if (session?.user?.email) {
        try {
          // Fetch user name and avatar from database
          const response = await fetch("/api/auth/get-user-name", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: session.user.email }),
          });

          if (response.ok) {
            const data = await response.json();
            setUserName(
              data.name || session.user.email?.split("@")[0] || "User",
            );

            // Load profile picture
            if (data.profilePictureUrl) {
              setProfilePictureUrl(data.profilePictureUrl);
            }

            // Set avatar from database (convert integer ID to string key)
            const avatarMap: {
              [key: string]: { name: string; image: string };
            } = {
              "1": { name: "Adam", image: "/avatars/image1.jpeg" },
              "2": { name: "Marcus", image: "/avatars/image2.avif" },
              "3": { name: "Omar", image: "/avatars/image3.png" },
              "4": { name: "David", image: "/avatars/image4.jpeg" },
            };

            const avatarId = data.avatarId ? String(data.avatarId) : "2"; // Default to marcus (ID 2)
            if (avatarMap[avatarId]) {
              setAvatar({
                id: avatarId,
                name: avatarMap[avatarId].name,
                image: avatarMap[avatarId].image,
              });
            }
          }
        } catch (error) {
          console.error("Error fetching user data:", error);
          setUserName(session.user.email?.split("@")[0] || "User");
        }
      }
    };

    loadUserData();
  }, [session]);

  // 🎨 Helper to display profile picture through authenticated proxy
  const getDisplayProfileImageUrl = () => {
    if (!profilePictureUrl) return "";
    if (profilePictureUrl.startsWith("blob:")) return profilePictureUrl;
    return `/api/auth/profile-picture?url=${encodeURIComponent(profilePictureUrl)}`;
  };

  const handleLogout = async () => {
    await signOut({ callbackUrl: "/sign-in" });
  };

  // ⏳ Loading state
  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-[#1b1048] animate-pulse">Loading...</div>
      </div>
    );
  }

  // If call started, show VideoDisplay
  if (showCallDisplay) {
    return (
      <VideoDisplay
        userName={userName}
        avatar={avatar}
        userProfilePictureUrl={profilePictureUrl}
        onEndCall={() => setShowCallDisplay(false)}
      />
    );
  }

  const SubtleGradient = () => (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
      <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-neutral-50 to-sage-50 opacity-40"></div>
      <div className="absolute -top-1/3 left-1/2 w-[800px] h-[800px] bg-gradient-radial from-primary-200/20 to-transparent rounded-full blur-3xl"></div>
    </div>
  );

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <SubtleGradient />

      {/* Header */}
      <header className="relative z-50 w-full bg-white/70 backdrop-blur-xl border-b border-neutral-200/80 shadow-sm">
        <div className="max-w-7xl mx-auto px-8 py-5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push("/dashboard")}
              className="p-2.5 hover:bg-neutral-100 rounded-xl transition-all hover:scale-105"
            >
              <ArrowLeft className="w-5 h-5 text-neutral-700" />
            </button>
            <div>
              <h1 className="text-lg font-semibold text-neutral-900">
                Video Reflection
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden md:flex items-center gap-3">
              <div className="text-right">
                <p className="text-sm font-semibold text-neutral-900">
                  {userName}
                </p>
              </div>
              {getDisplayProfileImageUrl() ? (
                <img
                  src={getDisplayProfileImageUrl()}
                  alt={userName}
                  className="w-9 h-9 rounded-full object-cover border border-neutral-200 shadow-md"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary-600 to-primary-500 flex items-center justify-center text-white font-bold text-sm shadow-md">
                  {userName.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            {/* Logout button */}
            <button
              onClick={handleLogout}
              className="px-4 py-2 bg-neutral-100 border border-neutral-300 rounded-xl text-xs font-semibold text-neutral-800 hover:bg-neutral-200 transition-colors"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center gap-8 max-w-7xl w-full mx-auto px-8 py-10">
        {/* AI Avatar */}
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="relative"
        >
          <div className="relative w-40 h-40 rounded-full bg-gradient-to-br from-primary-900 via-primary-700 to-primary-500 flex items-center justify-center shadow-2xl">
            <Brain className="w-20 h-20 text-white" />
            <div className="absolute inset-0 rounded-full bg-gradient-to-t from-primary-900/40 to-transparent"></div>
          </div>

          {/* Pulse animation ring */}
          <motion.div
            animate={{ scale: [1, 1.2, 1], opacity: [0.5, 0, 0.5] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="absolute inset-0 rounded-full border-4 border-primary-500"
          />
        </motion.div>

        {/* Title */}
        <div className="text-center space-y-2">
          <h2 className="text-4xl font-bold text-neutral-900">
            Video Call with AI
          </h2>
          <p className="text-neutral-600 text-lg">
            Start your video reflection session
          </p>
        </div>

        {/* Start Call Button */}
        <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
          <button
            onClick={() => setShowCallDisplay(true)}
            className="group relative px-12 py-6 rounded-2xl bg-gradient-to-br from-primary-900 to-primary-700 text-white font-semibold text-lg shadow-2xl hover:shadow-primary-500/50 transition-all overflow-hidden"
          >
            {/* Animated background gradient */}
            <div className="absolute inset-0 bg-gradient-to-br from-primary-700 to-primary-900 opacity-0 group-hover:opacity-100 transition-opacity"></div>

            {/* Content */}
            <div className="relative z-10 flex items-center gap-4">
              <Video className="w-7 h-7" />
              <span>Start Video Call</span>
            </div>
          </button>
        </motion.div>

        {/* Info text */}
        <p className="text-sm text-neutral-500 max-w-md text-center">
          Your camera and microphone will be used for facial expression
          detection and voice interaction with the AI assistant.
        </p>
      </main>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession, signOut } from "next-auth/react";
import { motion, AnimatePresence } from "framer-motion";
import { Send, ArrowLeft, Brain } from "lucide-react";

interface Message {
  id: string;
  type: "user" | "ai";
  content: string;
  timestamp: Date;
  emotion?: string;
  emotions?: Array<{ label: string; score: number }>;
  ai_response?: string;
}

interface EmotionData {
  label: string;
  score: number;
}

export default function ChatPage() {
  const router = useRouter();
  const { data: session, status } = useSession();

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      type: "ai",
      content: "Hello. I'm here to listen and understand. What's on your mind?",
      timestamp: new Date(),
      emotion: "calm",
    },
  ]);
  const [inputMessage, setInputMessage] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [currentEmotion, setCurrentEmotion] = useState<string>("Calm & Reflective");
  const [emotionScore, setEmotionScore] = useState<number>(85);
  const [sessionDuration, setSessionDuration] = useState(0);
  const [userName, setUserName] = useState("You");
  const [profilePictureUrl, setProfilePictureUrl] = useState<string>("");
  const [backendSessionId, setBackendSessionId] = useState<string | null>(null);
  const [isEndingSession, setIsEndingSession] = useState(false);
  const [isRetrievingMemories, setIsRetrievingMemories] = useState(false);

  // 🔐 Auth guard
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/sign-in");
    }
  }, [status, router]);

  // ⏱️ Session timer
  useEffect(() => {
    const timer = setInterval(() => {
      setSessionDuration((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // 📝 Load user name from database
  useEffect(() => {
    const loadUserName = async () => {
      if (session?.user?.email) {
        try {
          const response = await fetch("/api/auth/get-user-name", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: session.user.email }),
          });
          
          if (response.ok) {
            const data = await response.json();
            setUserName(data.name || session.user.email?.split("@")[0] || "You");
            if (data.profilePictureUrl) {
              setProfilePictureUrl(data.profilePictureUrl);
            }
          }
        } catch (error) {
          console.error("Error fetching user name:", error);
          setUserName(session.user.email?.split("@")[0] || "You");
        }
      }
    };

    if (status === "authenticated") {
      loadUserName();
    }
  }, [session, status]);

  // 🎨 Helper to display profile picture through authenticated proxy
  const getDisplayProfileImageUrl = () => {
    if (!profilePictureUrl) return "";
    if (profilePictureUrl.startsWith("blob:")) return profilePictureUrl;
    return `/api/auth/profile-picture?url=${encodeURIComponent(profilePictureUrl)}`;
  };

  const analyzeEmotion = async (text: string) => {
    try {
      const response = await fetch(`/api/chat/emotion-analysis`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content: text,
          input_type: "text",
          ...(backendSessionId ? { session_id: backendSessionId } : {}),
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.error || 'Emotion analysis failed');
      }

      const data = await response.json();
      if (data.session_id) {
        setBackendSessionId(data.session_id);
      }
      return data;
    } catch (error) {
      console.error('Error analyzing emotion:', error);
      return null;
    }
  };

  const handleSend = async () => {
    if (!inputMessage.trim()) return;

    const userMessageContent = inputMessage;
    setInputMessage("");
    setIsAnalyzing(true);

    // Add user message
    const newMessage: Message = {
      id: Date.now().toString(),
      type: "user",
      content: userMessageContent,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, newMessage]);

    // Analyze emotion
    const emotionData = await analyzeEmotion(userMessageContent);

    if (emotionData && emotionData.emotions) {
      // Update message with emotion data
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === newMessage.id
            ? { ...msg, emotions: emotionData.emotions, emotion: emotionData.top_emotion }
            : msg
        )
      );

      // Update current emotion state
      setCurrentEmotion(emotionData.top_emotion || "Neutral");
      setEmotionScore(emotionData.emotions[0]?.score || 0);

      // Use AI response from backend
      const aiResponseText = emotionData.ai_response || `I understand you're feeling ${emotionData.top_emotion.toLowerCase()}. Tell me more about what's on your mind.`;

      if (emotionData.rag_used) {
        setIsRetrievingMemories(true);
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      
      const aiResponse: Message = {
        id: (Date.now() + 1).toString(),
        type: "ai",
        content: aiResponseText,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, aiResponse]);
      
      setIsRetrievingMemories(false);
      setIsAnalyzing(false);
    } else {
      setIsRetrievingMemories(false);
      setIsAnalyzing(false);
    }
  };

  const handleLogout = async () => {
    await signOut({ callbackUrl: "/sign-in" });
  };

  const handleEndSession = async () => {
    if (!backendSessionId || isEndingSession) return;

    setIsEndingSession(true);
    try {
      const response = await fetch("/api/chat/end-session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ session_id: backendSessionId }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || "Failed to end session");
      }

      setBackendSessionId(null);
      setSessionDuration(0);

      const endMessage: Message = {
        id: `${Date.now()}-end`,
        type: "ai",
        content: data.vector_saved
          ? "Session ended. Summary was saved and memory vector stored successfully."
          : "Session ended. Summary was saved, but vector memory was not stored yet (FAISS unavailable).",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, endMessage]);
    } catch (error) {
      console.error("Error ending session:", error);
    } finally {
      setIsEndingSession(false);
    }
  };

  // ⏳ while session loading
  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <div className="text-primary-900 animate-pulse font-semibold">
          Loading...
        </div>
      </div>
    );
  }

  const userInitial = userName.charAt(0).toUpperCase();

  const SubtleGradient = () => (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
      <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-neutral-50 to-sage-50 opacity-40" />
      <div className="absolute -top-1/3 -left-1/3 w-[800px] h-[800px] bg-gradient-radial from-sage-200/20 to-transparent rounded-full blur-3xl" />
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
                Text Reflection
              </h1>
              <p className="text-xs text-neutral-600">
                Reflective conversation space
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden md:flex flex-col items-end mr-2">
              <span className="text-sm font-semibold text-neutral-900">
                {userName}
              </span>
              {session?.user?.email && (
                <span className="text-xs text-neutral-500">
                  {session.user.email}
                </span>
              )}
            </div>
            {getDisplayProfileImageUrl() ? (
              <img
                src={getDisplayProfileImageUrl()}
                alt={userName}
                className="w-9 h-9 rounded-full object-cover border border-neutral-200 shadow-md"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-sage-600 to-sage-500 flex items-center justify-center text-white font-bold text-sm shadow-md">
                {userName.charAt(0).toUpperCase()}
              </div>
            )}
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
      <main className="relative z-10 flex-1 flex gap-6 max-w-7xl w-full mx-auto px-8 py-8">
        {/* Chat Area */}
        <div className="flex-1 flex flex-col bg-white/90 backdrop-blur-sm border border-neutral-200 rounded-3xl overflow-hidden shadow-xl">
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-8 space-y-6">
            <AnimatePresence>
              {messages.map((message, index) => (
                <motion.div
                  key={message.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  className={`flex ${
                    message.type === "user"
                      ? "justify-end"
                      : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[75%] ${
                      message.type === "user" ? "order-2" : "order-1"
                    }`}
                  >
                    <div
                      className={`flex items-start gap-4 ${
                        message.type === "user"
                          ? "flex-row-reverse"
                          : "flex-row"
                      }`}
                    >
                      {/* Avatar */}
                      <div
                        className={`flex-shrink-0 w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg transition-transform hover:scale-105 ${
                          message.type === "ai"
                            ? "bg-gradient-to-br from-primary-900 to-primary-700"
                            : "bg-gradient-to-br from-sage-600 to-sage-500"
                        }`}
                      >
                        {message.type === "ai" ? (
                          <Brain className="w-7 h-7 text-white" />
                        ) : (
                          <span className="text-white font-bold text-lg">
                            {userInitial}
                          </span>
                        )}
                      </div>

                      {/* Message Bubble */}
                      <div className="flex flex-col gap-2">
                        <div
                          className={`px-6 py-4 rounded-3xl shadow-md transition-all hover:shadow-lg ${
                            message.type === "ai"
                              ? "bg-gradient-to-br from-primary-50 to-primary-100 border border-primary-200"
                              : "bg-gradient-to-br from-sage-600 to-sage-500 text-white"
                          }`}
                        >
                          <p className="text-sm leading-relaxed">
                            {message.content}
                          </p>
                          {message.emotions && message.emotions.length > 0 && (
                            <div className="mt-4 p-3 bg-white/95 backdrop-blur-sm border border-neutral-200 rounded-xl">
                              <p className="text-xs font-bold text-neutral-600 mb-2 uppercase tracking-wider">
                                Detected Emotions
                              </p>
                              <div className="space-y-2">
                                {message.emotions.map((emotion, idx) => (
                                  <div key={idx} className="flex items-center gap-2">
                                    <span className="text-xs font-semibold text-neutral-700 w-20 capitalize">
                                      {emotion.label}
                                    </span>
                                    <div className="flex-1 bg-neutral-200 rounded-full h-2 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full transition-all duration-500 ${
                                          idx === 0
                                            ? "bg-gradient-to-r from-primary-500 to-primary-700"
                                            : idx === 1
                                            ? "bg-gradient-to-r from-sage-400 to-sage-600"
                                            : "bg-gradient-to-r from-neutral-400 to-neutral-600"
                                        }`}
                                        style={{ width: `${emotion.score}%` }}
                                      />
                                    </div>
                                    <span className="text-xs font-bold text-neutral-900 w-12 text-right">
                                      {emotion.score}%
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                        <span
                          className={`text-xs text-neutral-500 px-2 ${
                            message.type === "user"
                              ? "text-right"
                              : "text-left"
                          }`}
                        >
                          {message.timestamp.toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
              {isRetrievingMemories && (
                <motion.div
                  key="retrieving-memories"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="flex justify-start"
                >
                  <div className="max-w-[75%]">
                    <div className="flex items-start gap-4">
                      <div className="flex-shrink-0 w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg bg-gradient-to-br from-primary-900 to-primary-700">
                        <Brain className="w-7 h-7 text-white" />
                      </div>
                      <div className="px-6 py-4 rounded-3xl shadow-md bg-gradient-to-br from-primary-50 to-primary-100 border border-primary-200">
                        <p className="text-sm leading-relaxed">Retrieving memories...</p>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Input */}
          <div className="border-t border-neutral-200 p-8 bg-neutral-50/50 backdrop-blur-sm">
            <div className="flex gap-4">
              <button
                onClick={handleEndSession}
                disabled={!backendSessionId || isEndingSession || isAnalyzing}
                className="px-5 py-5 bg-white border border-red-200 rounded-2xl text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                {isEndingSession ? "Ending..." : "End Session"}
              </button>
              <input
                type="text"
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSend()}
                placeholder="Share your thoughts..."
                className="flex-1 px-6 py-5 border-2 border-neutral-300 rounded-2xl focus:border-primary-500 focus:ring-4 focus:ring-primary-100 outline-none transition-all text-neutral-900 bg-white shadow-sm placeholder:text-neutral-400"
              />
              <button
                onClick={handleSend}
                disabled={!inputMessage.trim() || isAnalyzing}
                className="px-7 py-5 bg-gradient-to-br from-primary-900 to-primary-700 text-white rounded-2xl hover:shadow-2xl disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-300 flex items-center gap-2 hover:scale-105 disabled:hover:scale-100"
              >
                {isAnalyzing ? (
                  <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Send className="w-6 h-6" />
                )}
              </button>
            </div>
            <p className="text-xs text-neutral-500 mt-3 px-2">
              Press Enter to send • Your conversations are private and secure
            </p>
          </div>
        </div>

        {/* Right Sidebar - Emotion Summary */}
        <div className="w-96">
          <motion.div
            initial={{ x: 20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="bg-white/90 backdrop-blur-sm border border-neutral-200 rounded-3xl p-8 shadow-xl"
          >
            <h3 className="text-xl font-semibold text-neutral-900 mb-8">
              Session Insights
            </h3>
            <div className="space-y-5">
              <div className="p-6 bg-gradient-to-br from-primary-50 to-primary-100 border border-primary-200 rounded-2xl shadow-md">
                <p className="text-xs font-bold text-neutral-600 mb-3 uppercase tracking-wider">
                  Current Mood
                </p>
                <div className="flex items-center gap-3 mb-3">
                  <div className={`w-3 h-3 rounded-full shadow-lg ${
                    isAnalyzing ? "animate-pulse bg-yellow-500" : "bg-sage-500"
                  }`} />
                  <p className="text-xl font-bold text-neutral-900 capitalize">
                    {isAnalyzing ? "Analyzing..." : currentEmotion}
                  </p>
                </div>
                <div className="w-full bg-neutral-100 rounded-full h-2 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${emotionScore}%` }}
                    transition={{ duration: 1, ease: "easeOut" }}
                    className="h-full bg-gradient-to-r from-sage-400 to-sage-600 rounded-full"
                  />
                </div>
              </div>
              <div className="p-6 bg-gradient-to-br from-accent-50 to-accent-100 border border-accent-200 rounded-2xl shadow-md">
                <p className="text-xs font-bold text-neutral-600 mb-3 uppercase tracking-wider">
                  Messages Exchanged
                </p>
                <p className="text-4xl font-bold text-neutral-900 mb-2">
                  {messages.length}
                </p>
                <p className="text-xs text-neutral-600">
                  Keep the conversation flowing
                </p>
              </div>
              <div className="p-6 bg-gradient-to-br from-sage-50 to-sage-100 border border-sage-200 rounded-2xl shadow-md">
                <p className="text-xs font-bold text-neutral-600 mb-3 uppercase tracking-wider">
                  Session Duration
                </p>
                <p className="text-2xl font-bold text-neutral-900">
                  {Math.floor(sessionDuration / 60)}m {sessionDuration % 60}s
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { Mic, MicOff, PhoneOff, Video } from "lucide-react";
import { useRouter } from "next/navigation";
import Image from "next/image";

interface Avatar {
  id: string;
  name: string;
  image: string;
}

interface VoiceCallDisplayProps {
  userName: string;
  avatar: Avatar;
  userProfilePictureUrl: string;
  userEmail?: string;
  onEndCall: () => void;
}

export default function VoiceCallDisplay({
  userName,
  avatar,
  userProfilePictureUrl,
  userEmail,
  onEndCall,
}: VoiceCallDisplayProps) {
  const router = useRouter();
  const { data: session } = useSession();
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [transcript, setTranscript] = useState<string>("");
  const [partialTranscript, setPartialTranscript] = useState<string>(""); // For accumulating real-time words
  const [sentiment, setSentiment] = useState<{
    emotion: string;
    confidence: number;
  } | null>(null);
  const [isFusedEmotion, setIsFusedEmotion] = useState<boolean>(false);
  const [voiceEmotion, setVoiceEmotion] = useState<{
    emotion: string;
    confidence: number;
    features?: {
      pitch_mean: number;
      energy_mean: number;
    };
  } | null>(null);
  const [aiResponse, setAiResponse] = useState<string>("");
  const [isRetrievingMemories, setIsRetrievingMemories] = useState(false);
  const [isAISpeaking, setIsAISpeaking] = useState(false);
  const [isPushToTalkEnabled, setIsPushToTalkEnabled] = useState(false);
  const [isHoldingToTalk, setIsHoldingToTalk] = useState(false);
  const [connectionStatus, setConnectionStatus] =
    useState<string>("Connecting...");
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const transcriptTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef<number>(0);
  const isEndingCallRef = useRef<boolean>(false);
  const activeTtsAudioRef = useRef<HTMLAudioElement | null>(null);
  const lastCommittedTranscriptRef = useRef<string>("");
  const isPushToTalkEnabledRef = useRef<boolean>(false);
  const resolvedUserEmailRef = useRef<string>("");
  const maxReconnectAttempts = 5;
  const resolvedUserEmail = (userEmail || session?.user?.email || "").trim();

  useEffect(() => {
    isPushToTalkEnabledRef.current = isPushToTalkEnabled;
  }, [isPushToTalkEnabled]);

  useEffect(() => {
    resolvedUserEmailRef.current = resolvedUserEmail;
  }, [resolvedUserEmail]);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const signallingWsRef = useRef<WebSocket | null>(null);
  const iceCandidateQueue = useRef<RTCIceCandidateInit[]>([]);

  const stopAllCallOutputs = () => {
    // Stop browser speech synthesis immediately.
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }

    // Stop any backend TTS audio element currently playing.
    if (activeTtsAudioRef.current) {
      try {
        activeTtsAudioRef.current.pause();
        activeTtsAudioRef.current.src = "";
      } catch {
        // Ignore pause errors during teardown.
      }
      activeTtsAudioRef.current = null;
    }

    setIsAISpeaking(false);
    setIsProcessing(false);
  };

  const setLocalAudioEnabled = (enabled: boolean) => {
    if (!mediaStreamRef.current) return;
    mediaStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = enabled && !isMuted;
    });
  };

  const handleForceProcess = () => {
    if (signallingWsRef.current?.readyState === WebSocket.OPEN) {
      signallingWsRef.current.send(JSON.stringify({ type: "force_process" }));
      setIsProcessing(true);
    }
  };

  const enablePushToTalk = (enabled: boolean) => {
    setIsPushToTalkEnabled(enabled);
    setIsHoldingToTalk(false);

    if (signallingWsRef.current?.readyState === WebSocket.OPEN) {
      signallingWsRef.current.send(
        JSON.stringify({ type: "turn_mode", manual: enabled }),
      );
    }

    if (enabled) {
      setLocalAudioEnabled(false);
    } else {
      setLocalAudioEnabled(true);
    }
  };

  const startHoldingToTalk = () => {
    if (!isPushToTalkEnabled) return;
    setIsHoldingToTalk(true);
    setLocalAudioEnabled(true);
  };

  const stopHoldingToTalk = () => {
    if (!isPushToTalkEnabled) return;
    setIsHoldingToTalk(false);
    setLocalAudioEnabled(false);
  };

  const handleEndCallClick = () => {
    isEndingCallRef.current = true;
    stopAllCallOutputs();

    if (heartbeatIntervalRef.current) {
      clearInterval(heartbeatIntervalRef.current);
      heartbeatIntervalRef.current = null;
    }

    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }

    if (signallingWsRef.current) {
      signallingWsRef.current.close();
      signallingWsRef.current = null;
    }

    const stream = mediaStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    onEndCall();
  };

  // Pre-compute random values for audio wave animation (stable across re-renders)
  const [audioWaveConfig] = useState(() =>
    Array.from({ length: 20 }, (_, i) => ({
      heightMultiplier: Math.random() * 2,
      duration: 0.5 + Math.random(),
      delay: i * 0.05,
    })),
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let isMounted = true;
    let waitForEmailTimer: NodeJS.Timeout | null = null;

    const clearWaitForEmailTimer = () => {
      if (waitForEmailTimer) {
        clearTimeout(waitForEmailTimer);
        waitForEmailTimer = null;
      }
    };

    const waitForResolvedEmail = async (): Promise<string | null> => {
      const email = resolvedUserEmailRef.current;
      if (email) return email;

      setConnectionStatus("Waiting for sign-in...");
      await new Promise<void>((resolve) => {
        waitForEmailTimer = setTimeout(() => resolve(), 300);
      });

      if (!isMounted) return null;
      return waitForResolvedEmail();
    };

    const startAudioWithWebRTC = async () => {
      const email = await waitForResolvedEmail();
      if (!email || !isMounted) return;

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            sampleRate: 48000, // High quality sample rate
            channelCount: 1, // Mono for better voice clarity
          },
          video: false,
        });
        if (isMounted) {
          console.log("🎤 Audio stream started successfully.", stream);
          mediaStreamRef.current = stream;
          setMicActive(true);

          // Setup WebRTC connection
          await setupWebRTCConnection(stream);
        } else {
          stream.getTracks().forEach((track) => track.stop());
        }
      } catch (err) {
        console.error("❌ Microphone access failed:", err);
        if (isMounted) {
          alert("Microphone access failed. Please check browser permissions.");
        }
      }
    };

    const setupWebRTCConnection = async (stream: MediaStream) => {
      // Create RTCPeerConnection
      pcRef.current = new RTCPeerConnection({
        iceServers: [], // Localhost mode
        iceTransportPolicy: "all",
        iceCandidatePoolSize: 10,
      });

      console.log("🔗 Creating RTCPeerConnection for voice call");

      // Add audio track
      stream.getTracks().forEach((track) => {
        pcRef.current!.addTrack(track, stream);
        console.log(`➕ Added ${track.kind} track`);
      });

      // Monitor local audio levels
      const audioContext = new AudioContext();
      const analyser = audioContext.createAnalyser();
      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);
      analyser.fftSize = 256;
      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateAudioLevel = () => {
        analyser.getByteFrequencyData(dataArray);
        const avg =
          dataArray.reduce((sum, val) => sum + val, 0) / dataArray.length;
        setAudioLevel(Math.round(avg));
        requestAnimationFrame(updateAudioLevel);
      };
      updateAudioLevel();

      // Handle ICE candidates
      pcRef.current.onicecandidate = (event) => {
        if (event.candidate) {
          console.log("🧊 ICE Candidate:", event.candidate.type);
          if (signallingWsRef.current?.readyState === WebSocket.OPEN) {
            signallingWsRef.current.send(
              JSON.stringify({
                type: "candidate",
                candidate: event.candidate.toJSON(),
              }),
            );
          } else {
            iceCandidateQueue.current.push(event.candidate.toJSON());
          }
        }
      };

      // Connection state monitoring
      pcRef.current.onconnectionstatechange = () => {
        const state = pcRef.current?.connectionState;
        console.log("🔄 Connection state:", state);
        setConnectionStatus(
          state === "connected"
            ? "Connected"
            : state === "failed"
              ? "Reconnecting..."
              : state || "Connecting...",
        );

        // Auto-reconnect ONLY on permanent ICE failure
        // "disconnected" is transient and can self-recover — do NOT reconnect on it
        if (state === "failed") {
          console.log(
            "🔄 ICE connection permanently failed, closing WS to trigger reconnect",
          );
          if (signallingWsRef.current?.readyState === WebSocket.OPEN) {
            signallingWsRef.current.close();
          }
        }
      };

      // Setup signalling WebSocket
      const wsProtocol = window.location.protocol === "https:" ? "wss" : "ws";
      const wsHost = window.location.hostname;
      const wsEmail = encodeURIComponent(resolvedUserEmailRef.current);
      const ws = new WebSocket(
        `${wsProtocol}://${wsHost}:8000/ws/signalling/?call_type=voice&user_email=${wsEmail}`,
      );
      signallingWsRef.current = ws;

      ws.onopen = async () => {
        console.log("✅ Signalling WebSocket opened");
        reconnectAttemptsRef.current = 0; // Reset reconnection counter
        setConnectionStatus("Connecting...");

        // Keep backend turn mode in sync after reconnects.
        ws.send(
          JSON.stringify({
            type: "turn_mode",
            manual: isPushToTalkEnabledRef.current,
          }),
        );

        // Start heartbeat to keep connection alive
        if (heartbeatIntervalRef.current) {
          clearInterval(heartbeatIntervalRef.current);
        }
        heartbeatIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping" }));
            console.log("💓 Heartbeat sent");
          }
        }, 15000); // Send heartbeat every 15 seconds

        // Create and send offer
        const offer = await pcRef.current!.createOffer();
        await pcRef.current!.setLocalDescription(offer);

        ws.send(
          JSON.stringify({
            type: "offer",
            offer: {
              sdp: offer.sdp,
              type: offer.type,
            },
          }),
        );
        console.log("📤 Sent offer");
      };

      ws.onmessage = async (evt) => {
        const msg = JSON.parse(evt.data);
        console.log("Message=", msg);

        try {
          if (msg.type === "answer") {
            console.log("📥 Received answer");
            await pcRef.current!.setRemoteDescription(
              new RTCSessionDescription(msg.answer),
            );

            // Send queued ICE candidates
            while (iceCandidateQueue.current.length > 0) {
              const candidate = iceCandidateQueue.current.shift();
              if (candidate) {
                ws.send(JSON.stringify({ type: "candidate", candidate }));
              }
            }
          } else if (msg.type === "processing_start") {
            console.log("⚡ Processing audio in real-time...");

            // Stop any ongoing AI speech when user starts speaking
            if (isAISpeaking && window.speechSynthesis.speaking) {
              window.speechSynthesis.cancel();
              setIsAISpeaking(false);
            }

            // Clear previous partial transcript when new speech starts
            setPartialTranscript("");
            setIsRetrievingMemories(false);
            setIsProcessing(true);
          } else if (msg.type === "transcript") {
            console.log("📝 Real-time transcript received:", msg.text);
            console.log("🎭 Sentiment:", msg.sentiment);
            console.log("🤖 AI Response:", msg.ai_response);

            // Stop any ongoing AI speech when new transcript arrives
            if (isAISpeaking && window.speechSynthesis.speaking) {
              window.speechSynthesis.cancel();
              setIsAISpeaking(false);
            }

            setIsProcessing(false);

            const cleaned = String(msg.text || "").trim();
            const normalized = cleaned.toLowerCase().replace(/\s+/g, " ");

            // Transcript integrity: avoid duplicate turn commits.
            if (
              cleaned &&
              normalized &&
              normalized !== lastCommittedTranscriptRef.current
            ) {
              lastCommittedTranscriptRef.current = normalized;
              setPartialTranscript(cleaned);
              setTranscript(cleaned);
            }

            // Update sentiment if available (text-only fallback)
            if (msg.sentiment && !msg.sentiment.error) {
              setSentiment({
                emotion: msg.sentiment.emotion,
                confidence: msg.sentiment.confidence,
              });
              setIsFusedEmotion(false);
            }

            // Handle AI response with text-to-speech
            if (msg.ai_response) {
              const speakAiResponse = () => {
                setAiResponse(msg.ai_response);
                setIsAISpeaking(true);

                // Use browser's Web Speech API for text-to-speech
                // Cancel any in-flight utterance to avoid overlap/interrupted errors.
                if (
                  window.speechSynthesis.speaking ||
                  window.speechSynthesis.pending
                ) {
                  window.speechSynthesis.cancel();
                }

                const utterance = new SpeechSynthesisUtterance(msg.ai_response);
                utterance.rate = 0.9;
                utterance.pitch = 1.0;
                utterance.volume = 1.0;

                utterance.onend = () => {
                  setIsAISpeaking(false);
                };

                utterance.onerror = (event) => {
                  const ttsError = (event as SpeechSynthesisErrorEvent)?.error;
                  if (
                    !ttsError ||
                    ttsError === "canceled" ||
                    ttsError === "interrupted"
                  ) {
                    console.warn("ℹ️ Text-to-speech interrupted/canceled");
                    setIsAISpeaking(false);
                    return;
                  }

                  console.error("❌ Text-to-speech error:", ttsError, event);
                  setIsAISpeaking(false);
                };

                window.speechSynthesis.speak(utterance);
              };

              if (msg.rag_used) {
                setIsRetrievingMemories(true);
                window.setTimeout(() => {
                  setIsRetrievingMemories(false);
                  speakAiResponse();
                }, 500);
              } else {
                setIsRetrievingMemories(false);
                speakAiResponse();
              }
            }

            // Auto-clear transcript after 30 seconds to keep display fresh
            // Keep aiResponse and voiceEmotion visible longer
            if (transcriptTimeoutRef.current) {
              clearTimeout(transcriptTimeoutRef.current);
            }
            transcriptTimeoutRef.current = setTimeout(() => {
              setTranscript("");
              setPartialTranscript("");
              setSentiment(null);
              // Don't clear aiResponse - let it persist until next response
            }, 30000);
          } else if (msg.type === "voice_emotion") {
            console.log(
              "🎤 Voice emotion detected:",
              msg.emotion,
              `(${(msg.confidence * 100).toFixed(1)}%)`,
            );

            // Update voice emotion state
            setVoiceEmotion({
              emotion: msg.emotion,
              confidence: msg.confidence,
              features: msg.features,
            });
          } else if (msg.type === "ai_response") {
            // Backend sends AI response as a separate message with "message" field
            const aiText = msg.message?.startsWith("AI: ")
              ? msg.message.slice(4)
              : msg.message;
            console.log("🤖 AI Response (separate message):", aiText);
            if (
              aiText &&
              aiText !== "AI Status: Connected. Please speak to me!"
            ) {
              setIsRetrievingMemories(false);
              setAiResponse(aiText);
              setIsAISpeaking(true);

              if (
                window.speechSynthesis.speaking ||
                window.speechSynthesis.pending
              ) {
                window.speechSynthesis.cancel();
              }

              const utterance = new SpeechSynthesisUtterance(aiText);
              utterance.rate = 0.9;
              utterance.pitch = 1.0;
              utterance.volume = 1.0;
              utterance.onend = () => setIsAISpeaking(false);
              utterance.onerror = (event) => {
                const ttsError = (event as SpeechSynthesisErrorEvent)?.error;
                if (
                  !ttsError ||
                  ttsError === "canceled" ||
                  ttsError === "interrupted"
                ) {
                  setIsAISpeaking(false);
                  return;
                }
                console.error("❌ Text-to-speech error:", ttsError, event);
                setIsAISpeaking(false);
              };
              window.speechSynthesis.speak(utterance);
            }
          } else if (msg.type === "tts_audio") {
            // Backend TTS audio — play it directly instead of browser TTS
            console.log("🔊 TTS audio received from backend, playing...");
            try {
              const audioData = atob(msg.audio);
              const audioArray = new Uint8Array(audioData.length);
              for (let i = 0; i < audioData.length; i++) {
                audioArray[i] = audioData.charCodeAt(i);
              }
              const blob = new Blob([audioArray], { type: "audio/mp3" });
              const url = URL.createObjectURL(blob);
              const audio = new Audio(url);
              if (activeTtsAudioRef.current) {
                try {
                  activeTtsAudioRef.current.pause();
                  activeTtsAudioRef.current.src = "";
                } catch {
                  // Ignore audio teardown errors.
                }
              }
              activeTtsAudioRef.current = audio;
              setIsAISpeaking(true);
              audio.onended = () => {
                setIsAISpeaking(false);
                URL.revokeObjectURL(url);
                if (activeTtsAudioRef.current === audio) {
                  activeTtsAudioRef.current = null;
                }
              };
              audio.onerror = () => {
                setIsAISpeaking(false);
                URL.revokeObjectURL(url);
                if (activeTtsAudioRef.current === audio) {
                  activeTtsAudioRef.current = null;
                }
              };
              audio.play();
            } catch (e) {
              console.error("❌ Failed to play TTS audio:", e);
            }
          } else if (msg.type === "fused_emotion") {
            console.log(
              "🔀 Fused emotion:",
              msg.emotion,
              `(${(msg.confidence * 100).toFixed(1)}%)`,
              "from",
              msg.modalities_used,
            );
            // Update sentiment display with fused emotion (face + voice + text)
            setSentiment({
              emotion: msg.emotion,
              confidence: msg.confidence,
            });
            setIsFusedEmotion(true);
          } else if (msg.type === "track_ended") {
            console.log("🎤 Audio track ended on server, reconnecting...");
            // Close WebSocket to trigger reconnection with fresh peer connection
            if (ws.readyState === WebSocket.OPEN) {
              ws.close();
            }
          } else if (msg.type === "error") {
            console.error("❌ Error from backend:", msg.message);
            setIsProcessing(false);
            setIsRetrievingMemories(false);
          }
        } catch (err) {
          console.error("❌ Error handling signalling message:", err);
        }
      };

      ws.onerror = (err) => {
        console.error("❌ WebSocket error:", {
          error: err,
          readyState: ws.readyState,
          url: ws.url,
        });
        setConnectionStatus("Error");
      };

      ws.onclose = (event) => {
        console.log("🔌 Signalling WebSocket closed", event.code, event.reason);

        if (event.code === 4001) {
          setConnectionStatus("Auth required");
          return;
        }

        setConnectionStatus("Disconnected");

        // Clear heartbeat
        if (heartbeatIntervalRef.current) {
          clearInterval(heartbeatIntervalRef.current);
          heartbeatIntervalRef.current = null;
        }

        // Attempt reconnection if not intentional disconnect
        if (
          isMounted &&
          !isEndingCallRef.current &&
          reconnectAttemptsRef.current < maxReconnectAttempts
        ) {
          reconnectAttemptsRef.current++;
          const delay = Math.min(1000 * reconnectAttemptsRef.current, 5000);
          console.log(
            `🔄 Reconnecting in ${delay}ms (attempt ${reconnectAttemptsRef.current}/${maxReconnectAttempts})`,
          );

          reconnectTimeoutRef.current = setTimeout(() => {
            if (isMounted && mediaStreamRef.current) {
              console.log("🔄 Attempting to reconnect...");
              // Clean up old peer connection before reconnect
              if (pcRef.current) {
                pcRef.current.close();
                pcRef.current = null;
              }
              setupWebRTCConnection(mediaStreamRef.current);
            }
          }, delay);
        } else if (reconnectAttemptsRef.current >= maxReconnectAttempts) {
          console.error("❌ Max reconnection attempts reached");
          setConnectionStatus("Failed");
          alert("Connection lost. Please refresh the page to reconnect.");
        }
      };
    };

    startAudioWithWebRTC();

    return () => {
      isMounted = false;
      clearWaitForEmailTimer();
      const stream = mediaStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => {
          track.stop();
        });
        mediaStreamRef.current = null;
      }

      // Cleanup WebRTC
      isEndingCallRef.current = true;
      stopAllCallOutputs();

      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }

      if (signallingWsRef.current) {
        signallingWsRef.current.close();
        signallingWsRef.current = null;
      }

      // Clear transcript timeout
      if (transcriptTimeoutRef.current) {
        clearTimeout(transcriptTimeoutRef.current);
      }

      // Clear heartbeat
      if (heartbeatIntervalRef.current) {
        clearInterval(heartbeatIntervalRef.current);
      }

      // Clear reconnect timeout
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMute = () => {
    const stream = mediaStreamRef.current;
    if (stream) {
      const nextMuted = !isMuted;
      const shouldEnableAudio =
        !nextMuted && (!isPushToTalkEnabled || isHoldingToTalk);

      stream.getAudioTracks().forEach((track) => {
        track.enabled = shouldEnableAudio;
      });

      console.log(`🎤 Microphone ${nextMuted ? "muted" : "enabled"}`);
      setIsMuted(nextMuted);
    }
  };

  const switchToVideoCall = () => {
    isEndingCallRef.current = true;
    stopAllCallOutputs();

    // Clean up voice call resources before switching
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (signallingWsRef.current) {
      signallingWsRef.current.close();
      signallingWsRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    router.push("/video-call");
  };

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const getDisplayProfileImageUrl = () => {
    if (!userProfilePictureUrl) return "";
    if (userProfilePictureUrl.startsWith("blob:")) return userProfilePictureUrl;
    return `/api/auth/profile-picture?url=${encodeURIComponent(userProfilePictureUrl)}`;
  };

  return (
    <div className="relative w-full h-screen bg-neutral-50 overflow-hidden">
      {/* Subtle background gradient */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-neutral-50 to-sage-50 opacity-60"></div>
        <div className="absolute -top-1/3 left-1/2 w-[800px] h-[800px] bg-gradient-radial from-primary-300/30 to-transparent rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute -bottom-1/3 right-1/4 w-[600px] h-[600px] bg-gradient-radial from-sage-300/20 to-transparent rounded-full blur-3xl"></div>
      </div>

      {/* Header with connection status */}
      <div className="absolute top-0 left-0 right-0 z-20 bg-white/70 backdrop-blur-xl border-b border-neutral-200/80 shadow-sm p-6">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div
              className={`w-3 h-3 rounded-full ${
                connectionStatus === "Connected"
                  ? "bg-green-500 animate-pulse"
                  : "bg-yellow-500"
              }`}
            />
            <span className="text-sm font-medium text-neutral-700">
              {connectionStatus}
            </span>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-sm font-mono text-neutral-600">
              {formatDuration(callDuration)}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-neutral-900 hidden sm:inline">
                {userName}
              </span>
              {getDisplayProfileImageUrl() ? (
                <Image
                  src={getDisplayProfileImageUrl()}
                  alt={userName}
                  width={32}
                  height={32}
                  unoptimized
                  className="w-8 h-8 rounded-full object-cover border border-neutral-200 shadow-sm"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary-600 to-primary-500 flex items-center justify-center text-white font-bold text-xs">
                  {userName.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Split-screen layout */}
      <div className="flex h-full">
        {/* Left side - User */}
        <div className="flex-1 relative flex items-center justify-center bg-gradient-to-br from-white/60 to-primary-50/40 backdrop-blur-sm">
          <div className="absolute inset-0 bg-gradient-to-br from-primary-100/40 via-transparent to-primary-50/20" />

          <div className="relative z-10 flex flex-col items-center">
            {/* User avatar with glow */}
            <div className="relative mb-6">
              <div className="absolute inset-0 bg-gradient-to-br from-primary-400 to-primary-600 rounded-full blur-2xl opacity-40 animate-pulse" />
              <Image
                src={avatar?.image || "/placeholder.svg"}
                alt={userName}
                width={160}
                height={160}
                className="relative w-40 h-40 rounded-full object-cover border-4 border-white shadow-2xl ring-4 ring-primary-100"
              />
            </div>

            {/* User name */}
            <h2 className="text-2xl font-bold text-neutral-900 mb-2">
              {userName}
            </h2>
            <p className="text-sm text-neutral-500 mb-8">You</p>

            {/* Audio wave visualization for user */}
            {micActive && !isMuted && (
              <div className="flex items-center justify-center gap-1 h-16 mb-4">
                {audioWaveConfig.map((config, i) => (
                  <div
                    key={i}
                    className="w-1 bg-gradient-to-t from-primary-500 to-primary-700 rounded-full"
                    style={{
                      height: `${20 + (audioLevel / 255) * 40 * config.heightMultiplier}px`,
                      animation: `pulse ${config.duration}s ease-in-out infinite`,
                      animationDelay: `${config.delay}s`,
                    }}
                  />
                ))}
              </div>
            )}

            {/* Mute indicator */}
            {isMuted && (
              <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-red-50 border border-red-200">
                <MicOff size={16} className="text-red-500" />
                <span className="text-sm text-red-600 font-medium">Muted</span>
              </div>
            )}

            {/* Audio level indicator */}
            {!isMuted && micActive && (
              <div className="w-48 mt-4">
                <div className="w-full bg-neutral-200 rounded-full h-2 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-primary-500 to-primary-700 transition-all duration-150"
                    style={{ width: `${(audioLevel / 255) * 100}%` }}
                  />
                </div>
              </div>
            )}

            {/* User Transcript and Emotions Display */}
            {(partialTranscript ||
              transcript ||
              isProcessing ||
              voiceEmotion) && (
              <div className="max-w-md px-6 py-4 bg-white/80 backdrop-blur-sm border border-neutral-200 rounded-xl shadow-sm mt-8 w-full relative z-20">
                <div className="flex items-center gap-2 mb-2">
                  {isProcessing && !partialTranscript ? (
                    <>
                      <div className="flex gap-0.5">
                        <span
                          className="inline-block w-1 h-3 bg-blue-500 rounded animate-pulse"
                          style={{ animationDelay: "0ms" }}
                        ></span>
                        <span
                          className="inline-block w-1 h-3 bg-blue-500 rounded animate-pulse"
                          style={{ animationDelay: "150ms" }}
                        ></span>
                        <span
                          className="inline-block w-1 h-3 bg-blue-500 rounded animate-pulse"
                          style={{ animationDelay: "300ms" }}
                        ></span>
                      </div>
                      <p className="text-xs text-blue-600 font-semibold animate-pulse">
                        🎤 Listening...
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                      <p className="text-xs text-neutral-500">
                        {isProcessing
                          ? "Speaking (live)"
                          : "Real-Time Transcript"}
                      </p>
                    </>
                  )}
                </div>
                {isProcessing && !partialTranscript ? (
                  <p className="text-sm text-neutral-500 italic">
                    Capturing your voice...
                  </p>
                ) : (
                  <p className="text-sm text-neutral-700 leading-relaxed">
                    {partialTranscript || transcript}
                  </p>
                )}

                {/* Sentiment Analysis Display */}
                {sentiment && (
                  <div className="mt-3 pt-3 border-t border-neutral-200">
                    <p className="text-xs text-neutral-500 mb-2">
                      {isFusedEmotion
                        ? "🔀 Fused Emotion (Face + Voice + Text)"
                        : "🎭 Sentiment Analysis (RoBERTa)"}
                    </p>
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-xl font-bold capitalize ${
                          [
                            "joy",
                            "amusement",
                            "excitement",
                            "gratitude",
                            "love",
                            "optimism",
                            "approval",
                            "admiration",
                            "caring",
                            "pride",
                            "relief",
                          ].includes(sentiment.emotion)
                            ? "text-green-600"
                            : [
                                  "anger",
                                  "annoyance",
                                  "disappointment",
                                  "disapproval",
                                  "disgust",
                                  "embarrassment",
                                  "fear",
                                  "grief",
                                  "nervousness",
                                  "remorse",
                                  "sadness",
                                ].includes(sentiment.emotion)
                              ? "text-red-600"
                              : "text-yellow-600"
                        }`}
                      >
                        {["joy", "amusement", "excitement"].includes(
                          sentiment.emotion,
                        )
                          ? "😄"
                          : ["anger", "annoyance"].includes(sentiment.emotion)
                            ? "😠"
                            : ["sadness", "grief", "disappointment"].includes(
                                  sentiment.emotion,
                                )
                              ? "😞"
                              : ["fear", "nervousness"].includes(
                                    sentiment.emotion,
                                  )
                                ? "😰"
                                : ["love", "caring"].includes(sentiment.emotion)
                                  ? "🥰"
                                  : ["surprise"].includes(sentiment.emotion)
                                    ? "😲"
                                    : ["confusion", "curiosity"].includes(
                                          sentiment.emotion,
                                        )
                                      ? "🤔"
                                      : "😐"}{" "}
                        {sentiment.emotion}
                      </span>
                      <div className="flex-1">
                        <div className="flex justify-between text-xs text-neutral-500 mb-1">
                          <span>Confidence</span>
                          <span>{sentiment.confidence}%</span>
                        </div>
                        <div className="w-full bg-neutral-200 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              [
                                "joy",
                                "amusement",
                                "excitement",
                                "gratitude",
                                "love",
                                "optimism",
                                "approval",
                                "admiration",
                                "caring",
                                "pride",
                                "relief",
                              ].includes(sentiment.emotion)
                                ? "bg-green-500"
                                : [
                                      "anger",
                                      "annoyance",
                                      "disappointment",
                                      "disapproval",
                                      "disgust",
                                      "embarrassment",
                                      "fear",
                                      "grief",
                                      "nervousness",
                                      "remorse",
                                      "sadness",
                                    ].includes(sentiment.emotion)
                                  ? "bg-red-500"
                                  : "bg-yellow-500"
                            }`}
                            style={{ width: `${sentiment.confidence}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Voice Emotion Detection Display (NEW!) */}
                {voiceEmotion && (
                  <div className="mt-3 pt-3 border-t border-neutral-200">
                    <p className="text-xs text-neutral-500 mb-2">
                      🎤 Voice Tone Analysis (Acoustic Features)
                    </p>
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-xl font-bold capitalize ${
                          ["happy"].includes(voiceEmotion.emotion)
                            ? "text-green-600"
                            : ["angry", "fear"].includes(voiceEmotion.emotion)
                              ? "text-red-600"
                              : ["sad"].includes(voiceEmotion.emotion)
                                ? "text-blue-600"
                                : ["surprise"].includes(voiceEmotion.emotion)
                                  ? "text-purple-600"
                                  : "text-gray-600"
                        }`}
                      >
                        {voiceEmotion.emotion === "happy"
                          ? "😊"
                          : voiceEmotion.emotion === "angry"
                            ? "😡"
                            : voiceEmotion.emotion === "sad"
                              ? "😢"
                              : voiceEmotion.emotion === "fear"
                                ? "😨"
                                : voiceEmotion.emotion === "surprise"
                                  ? "😲"
                                  : "😐"}{" "}
                        {voiceEmotion.emotion}
                      </span>
                      <div className="flex-1">
                        <div className="flex justify-between text-xs text-neutral-500 mb-1">
                          <span>Voice Confidence</span>
                          <span>
                            {(voiceEmotion.confidence * 100).toFixed(0)}%
                          </span>
                        </div>
                        <div className="w-full bg-neutral-200 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              ["happy"].includes(voiceEmotion.emotion)
                                ? "bg-green-500"
                                : ["angry", "fear"].includes(
                                      voiceEmotion.emotion,
                                    )
                                  ? "bg-red-500"
                                  : ["sad"].includes(voiceEmotion.emotion)
                                    ? "bg-blue-500"
                                    : ["surprise"].includes(
                                          voiceEmotion.emotion,
                                        )
                                      ? "bg-purple-500"
                                      : "bg-gray-500"
                            }`}
                            style={{
                              width: `${voiceEmotion.confidence * 100}%`,
                            }}
                          />
                        </div>
                        {voiceEmotion.features && (
                          <div className="mt-2 text-xs text-neutral-400 space-y-1">
                            <div className="flex justify-between">
                              <span>Pitch:</span>
                              <span>
                                {voiceEmotion.features.pitch_mean?.toFixed(0) ??
                                  "0"}{" "}
                                Hz
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>Energy:</span>
                              <span>
                                {voiceEmotion.features.energy_mean !== undefined
                                  ? (
                                      voiceEmotion.features.energy_mean * 100
                                    ).toFixed(1)
                                  : "0.0"}
                                %
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Divider */}
        <div className="w-px bg-gradient-to-b from-transparent via-neutral-300 to-transparent" />

        {/* Right side - AI Avatar */}
        <div className="flex-1 relative flex items-center justify-center bg-gradient-to-br from-white/60 to-sage-50/40 backdrop-blur-sm">
          <div className="absolute inset-0 bg-gradient-to-br from-sage-100/40 via-transparent to-sage-50/20" />

          <div className="relative z-10 flex flex-col items-center">
            {/* AI avatar with glow */}
            <div className="relative mb-6">
              <div className="absolute inset-0 bg-gradient-to-br from-sage-400 to-primary-500 rounded-full blur-2xl opacity-40 animate-pulse" />
              <Image
                src={avatar?.image || "/placeholder.svg"}
                alt="AI Mirror"
                width={160}
                height={160}
                className="relative w-40 h-40 rounded-full object-cover border-4 border-white shadow-2xl ring-4 ring-sage-100"
              />
            </div>

            {/* AI name */}
            <h2 className="text-2xl font-bold text-neutral-900 mb-2">
              {avatar?.name || "AI Mirror"}
            </h2>
            <p className="text-sm text-neutral-500 mb-8">AI Assistant</p>

            {/* Real-time processing indicator */}
            {isProcessing && (
              <div className="flex items-center gap-2 mt-4 px-4 py-2 rounded-full bg-gradient-to-r from-primary-50 to-sage-50 border border-primary-300 shadow-md">
                <div className="flex gap-1">
                  <div
                    className="w-1.5 h-1.5 bg-gradient-to-br from-primary-500 to-sage-500 rounded-full animate-bounce"
                    style={{ animationDelay: "0ms" }}
                  />
                  <div
                    className="w-1.5 h-1.5 bg-gradient-to-br from-primary-500 to-sage-500 rounded-full animate-bounce"
                    style={{ animationDelay: "150ms" }}
                  />
                  <div
                    className="w-1.5 h-1.5 bg-gradient-to-br from-primary-500 to-sage-500 rounded-full animate-bounce"
                    style={{ animationDelay: "300ms" }}
                  />
                </div>
                <span className="text-sm text-primary-700 font-medium">
                  ⚡ Processing audio...
                </span>
              </div>
            )}

            {/* Transcript with streaming indicator */}
            {(partialTranscript ||
              transcript ||
              isProcessing ||
              aiResponse ||
              voiceEmotion ||
              isRetrievingMemories) && (
              <div className="max-w-md px-6 py-4 bg-white/80 backdrop-blur-sm border border-neutral-200 rounded-xl shadow-sm mt-4">
                <div className="flex items-center gap-2 mb-2">
                  {isProcessing && !partialTranscript ? (
                    <>
                      <div className="flex gap-0.5">
                        <span
                          className="inline-block w-1 h-3 bg-blue-500 rounded animate-pulse"
                          style={{ animationDelay: "0ms" }}
                        ></span>
                        <span
                          className="inline-block w-1 h-3 bg-blue-500 rounded animate-pulse"
                          style={{ animationDelay: "150ms" }}
                        ></span>
                        <span
                          className="inline-block w-1 h-3 bg-blue-500 rounded animate-pulse"
                          style={{ animationDelay: "300ms" }}
                        ></span>
                      </div>
                      <p className="text-xs text-blue-600 font-semibold animate-pulse">
                        🎤 Listening...
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                      <p className="text-xs text-neutral-500">
                        {isProcessing
                          ? "Speaking (live)"
                          : "Real-Time Transcript"}
                      </p>
                    </>
                  )}
                </div>
                {isProcessing && !partialTranscript ? (
                  <p className="text-sm text-neutral-500 italic">
                    Capturing your voice...
                  </p>
                ) : (
                  <p className="text-sm text-neutral-700 leading-relaxed">
                    {partialTranscript || transcript}
                  </p>
                )}

                {/* Sentiment Analysis Display */}
                {sentiment && (
                  <div className="mt-3 pt-3 border-t border-neutral-200">
                    <p className="text-xs text-neutral-500 mb-2">
                      {isFusedEmotion
                        ? "🔀 Fused Emotion (Face + Voice + Text)"
                        : "🎭 Sentiment Analysis (RoBERTa)"}
                    </p>
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-xl font-bold capitalize ${
                          [
                            "joy",
                            "amusement",
                            "excitement",
                            "gratitude",
                            "love",
                            "optimism",
                            "approval",
                            "admiration",
                            "caring",
                            "pride",
                            "relief",
                          ].includes(sentiment.emotion)
                            ? "text-green-600"
                            : [
                                  "anger",
                                  "annoyance",
                                  "disappointment",
                                  "disapproval",
                                  "disgust",
                                  "embarrassment",
                                  "fear",
                                  "grief",
                                  "nervousness",
                                  "remorse",
                                  "sadness",
                                ].includes(sentiment.emotion)
                              ? "text-red-600"
                              : "text-yellow-600"
                        }`}
                      >
                        {["joy", "amusement", "excitement"].includes(
                          sentiment.emotion,
                        )
                          ? "😄"
                          : ["anger", "annoyance"].includes(sentiment.emotion)
                            ? "😠"
                            : ["sadness", "grief", "disappointment"].includes(
                                  sentiment.emotion,
                                )
                              ? "😞"
                              : ["fear", "nervousness"].includes(
                                    sentiment.emotion,
                                  )
                                ? "😰"
                                : ["love", "caring"].includes(sentiment.emotion)
                                  ? "🥰"
                                  : ["surprise"].includes(sentiment.emotion)
                                    ? "😲"
                                    : ["confusion", "curiosity"].includes(
                                          sentiment.emotion,
                                        )
                                      ? "🤔"
                                      : "😐"}{" "}
                        {sentiment.emotion}
                      </span>
                      <div className="flex-1">
                        <div className="flex justify-between text-xs text-neutral-500 mb-1">
                          <span>Confidence</span>
                          <span>{sentiment.confidence}%</span>
                        </div>
                        <div className="w-full bg-neutral-200 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              [
                                "joy",
                                "amusement",
                                "excitement",
                                "gratitude",
                                "love",
                                "optimism",
                                "approval",
                                "admiration",
                                "caring",
                                "pride",
                                "relief",
                              ].includes(sentiment.emotion)
                                ? "bg-green-500"
                                : [
                                      "anger",
                                      "annoyance",
                                      "disappointment",
                                      "disapproval",
                                      "disgust",
                                      "embarrassment",
                                      "fear",
                                      "grief",
                                      "nervousness",
                                      "remorse",
                                      "sadness",
                                    ].includes(sentiment.emotion)
                                  ? "bg-red-500"
                                  : "bg-yellow-500"
                            }`}
                            style={{ width: `${sentiment.confidence}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Voice Emotion Detection Display (NEW!) */}
                {voiceEmotion && (
                  <div className="mt-3 pt-3 border-t border-neutral-200">
                    <p className="text-xs text-neutral-500 mb-2">
                      🎤 Voice Tone Analysis (Acoustic Features)
                    </p>
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-xl font-bold capitalize ${
                          ["happy"].includes(voiceEmotion.emotion)
                            ? "text-green-600"
                            : ["angry", "fear"].includes(voiceEmotion.emotion)
                              ? "text-red-600"
                              : ["sad"].includes(voiceEmotion.emotion)
                                ? "text-blue-600"
                                : ["surprise"].includes(voiceEmotion.emotion)
                                  ? "text-purple-600"
                                  : "text-gray-600"
                        }`}
                      >
                        {voiceEmotion.emotion === "happy"
                          ? "😊"
                          : voiceEmotion.emotion === "angry"
                            ? "😡"
                            : voiceEmotion.emotion === "sad"
                              ? "😢"
                              : voiceEmotion.emotion === "fear"
                                ? "😨"
                                : voiceEmotion.emotion === "surprise"
                                  ? "😲"
                                  : "😐"}{" "}
                        {voiceEmotion.emotion}
                      </span>
                      <div className="flex-1">
                        <div className="flex justify-between text-xs text-neutral-500 mb-1">
                          <span>Voice Confidence</span>
                          <span>
                            {(voiceEmotion.confidence * 100).toFixed(0)}%
                          </span>
                        </div>
                        <div className="w-full bg-neutral-200 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              ["happy"].includes(voiceEmotion.emotion)
                                ? "bg-green-500"
                                : ["angry", "fear"].includes(
                                      voiceEmotion.emotion,
                                    )
                                  ? "bg-red-500"
                                  : ["sad"].includes(voiceEmotion.emotion)
                                    ? "bg-blue-500"
                                    : ["surprise"].includes(
                                          voiceEmotion.emotion,
                                        )
                                      ? "bg-purple-500"
                                      : "bg-gray-500"
                            }`}
                            style={{
                              width: `${voiceEmotion.confidence * 100}%`,
                            }}
                          />
                        </div>
                        {voiceEmotion.features && (
                          <div className="mt-2 text-xs text-neutral-400 space-y-1">
                            <div className="flex justify-between">
                              <span>Pitch:</span>
                              <span>
                                {voiceEmotion.features.pitch_mean?.toFixed(0) ??
                                  "0"}{" "}
                                Hz
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>Energy:</span>
                              <span>
                                {voiceEmotion.features.energy_mean !== undefined
                                  ? (
                                      voiceEmotion.features.energy_mean * 100
                                    ).toFixed(1)
                                  : "0.0"}
                                %
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {isRetrievingMemories && (
                  <div className="mt-3 pt-3 border-t border-neutral-200">
                    <p className="text-xs text-amber-600 mb-2 flex items-center gap-2 font-semibold">
                      <span className="inline-block w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse"></span>
                      Retrieving memories...
                    </p>
                  </div>
                )}

                {/* AI Response Display */}
                {aiResponse && (
                  <div className="mt-3 pt-3 border-t border-neutral-200">
                    <p className="text-xs text-neutral-500 mb-2 flex items-center gap-2">
                      🤖 AI Response (DeepSeek)
                      {isAISpeaking && (
                        <span className="flex gap-1">
                          <span className="w-1 h-2 bg-blue-500 rounded-full animate-pulse"></span>
                          <span
                            className="w-1 h-2 bg-blue-500 rounded-full animate-pulse"
                            style={{ animationDelay: "0.2s" }}
                          ></span>
                          <span
                            className="w-1 h-2 bg-blue-500 rounded-full animate-pulse"
                            style={{ animationDelay: "0.4s" }}
                          ></span>
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-blue-700 leading-relaxed italic font-medium">
                      &ldquo;{aiResponse}&rdquo;
                    </p>
                    {isAISpeaking && (
                      <p className="text-xs text-blue-500 mt-2 flex items-center gap-2">
                        <span className="inline-block w-1.5 h-1.5 bg-blue-500 rounded-full animate-pulse"></span>
                        AI is speaking...
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom controls */}
      <div className="absolute bottom-0 left-0 right-0 z-20 bg-white/70 backdrop-blur-xl border-t border-neutral-200/80 shadow-lg p-8">
        <div className="flex justify-center items-center gap-4">
          <button
            onClick={handleForceProcess}
            className="px-4 py-2 text-sm font-semibold rounded-lg bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200 transition-colors"
            title="Finish your turn and process now"
          >
            Done Speaking
          </button>

          <button
            onClick={() => enablePushToTalk(!isPushToTalkEnabled)}
            className={`px-4 py-2 text-sm font-semibold rounded-lg border transition-colors ${
              isPushToTalkEnabled
                ? "bg-blue-100 text-blue-800 border-blue-300 hover:bg-blue-200"
                : "bg-neutral-100 text-neutral-700 border-neutral-300 hover:bg-neutral-200"
            }`}
            title="Toggle push-to-talk mode"
          >
            {isPushToTalkEnabled ? "Push-to-Talk: On" : "Push-to-Talk: Off"}
          </button>

          {isPushToTalkEnabled && (
            <button
              onMouseDown={startHoldingToTalk}
              onMouseUp={stopHoldingToTalk}
              onMouseLeave={stopHoldingToTalk}
              onTouchStart={startHoldingToTalk}
              onTouchEnd={stopHoldingToTalk}
              className={`px-4 py-2 text-sm font-semibold rounded-lg border transition-colors ${
                isHoldingToTalk
                  ? "bg-green-100 text-green-800 border-green-300"
                  : "bg-neutral-100 text-neutral-700 border-neutral-300"
              }`}
              title="Hold while speaking"
            >
              {isHoldingToTalk ? "Talking..." : "Hold to Speak"}
            </button>
          )}

          {/* Mute button */}
          <button
            onClick={toggleMute}
            className={`flex items-center justify-center w-16 h-16 rounded-full transition-all duration-300 transform hover:scale-110 active:scale-95 shadow-lg ${
              isMuted
                ? "bg-red-500 hover:bg-red-600"
                : "bg-primary-600 hover:bg-primary-700"
            }`}
            title={isMuted ? "Unmute" : "Mute"}
          >
            {isMuted ? (
              <MicOff size={24} className="text-white" />
            ) : (
              <Mic size={24} className="text-white" />
            )}
          </button>

          {/* Switch to video call */}
          <button
            onClick={switchToVideoCall}
            className="flex items-center justify-center w-16 h-16 rounded-full bg-sage-600 hover:bg-sage-700 transition-all duration-300 transform hover:scale-110 active:scale-95 shadow-lg"
            title="Switch to Video Call"
          >
            <Video size={24} className="text-white" />
          </button>

          {/* End call button */}
          <button
            onClick={handleEndCallClick}
            className="flex items-center justify-center w-16 h-16 rounded-full bg-red-500 hover:bg-red-600 transition-all duration-300 transform hover:scale-110 active:scale-95 shadow-lg"
            title="End Call"
          >
            <PhoneOff size={24} className="text-white" />
          </button>
        </div>

        {/* Help text */}
        <p className="text-center text-xs text-neutral-500 mt-4">
          Press ESC to end call • Click video icon to switch to video call
        </p>
      </div>
    </div>
  );
}

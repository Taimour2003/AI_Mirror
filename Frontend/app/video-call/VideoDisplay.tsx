"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
// import * as faceapi from "face-api.js";
import * as faceapi from "@vladmandic/face-api";

type BrowserSpeechRecognition = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type BrowserSpeechRecognitionCtor = new () => BrowserSpeechRecognition;

interface Avatar {
  id: string;
  name: string;
  image: string;
}

interface VideoDisplayProps {
  userName: string;
  avatar: Avatar;
  userProfilePictureUrl: string;
  onEndCall: () => void;
}

type PendingInputItem = {
  id: string;
  text: string;
  source: "manual" | "silence" | "auto";
  processingId?: number;
  createdAt: number;
};

export default function VideoDisplay({
  userName,
  avatar,
  userProfilePictureUrl,
  onEndCall,
}: VideoDisplayProps) {
  const { data: session } = useSession();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  // State
  const [userEmotion, setUserEmotion] = useState<string>("neutral");
  const [userEmotionConfidence, setUserEmotionConfidence] = useState<number>(0);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [isAISpeaking, setIsAISpeaking] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState<string>("");
  const [lastLiveSnapshot, setLastLiveSnapshot] = useState<string>("");
  const [pendingInputs, setPendingInputs] = useState<PendingInputItem[]>([]);
  const [finalTranscript, setFinalTranscript] = useState<string>("");
  const [sentiment, setSentiment] = useState<{
    emotion: string;
    confidence: number;
  } | null>(null);
  const [isFusedEmotion, setIsFusedEmotion] = useState<boolean>(false);
  const [aiResponse, setAiResponse] = useState<string>("");
  const [isRetrievingMemories, setIsRetrievingMemories] = useState(false);
  const [isPushToTalkEnabled, setIsPushToTalkEnabled] = useState(false);
  const [isHoldingToTalk, setIsHoldingToTalk] = useState(false);
  const [voiceEmotion, setVoiceEmotion] = useState<{
    emotion: string;
    confidence: number;
    features?: {
      pitch_mean: number;
      energy_mean: number;
    };
  } | null>(null);

  // WebSocket and WebRTC refs
  const emotionWsRef = useRef<WebSocket | null>(null);
  const signallingWsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const iceCandidateQueue = useRef<RTCIceCandidate[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const emotionHeartbeatRef = useRef<NodeJS.Timeout | null>(null);
  const signallingHeartbeatRef = useRef<NodeJS.Timeout | null>(null);
  const isEndingCallRef = useRef<boolean>(false);
  const speechRecognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const liveFinalTranscriptRef = useRef<string>("");
  const speechRestartDelayRef = useRef<number>(250);
  const speechWatchdogRef = useRef<NodeJS.Timeout | null>(null);
  const speechRestartTimerRef = useRef<number | null>(null);
  const liveTranscriptRef = useRef<string>("");
  const lastSpeechResultAtRef = useRef<number>(Date.now());

  useEffect(() => {
    liveTranscriptRef.current = liveTranscript;
  }, [liveTranscript]);

  const enqueuePendingInput = (
    rawText: string,
    source: "manual" | "silence" | "auto",
    processingId?: number,
  ) => {
    const text = rawText.trim();
    if (!text) return;

    setPendingInputs((prev) => {
      const now = Date.now();
      const duplicate = prev.find(
        (item) =>
          item.text.toLowerCase() === text.toLowerCase() &&
          now - item.createdAt < 2500,
      );
      if (duplicate) {
        if (
          typeof processingId === "number" &&
          typeof duplicate.processingId !== "number"
        ) {
          return prev.map((item) =>
            item.id === duplicate.id ? { ...item, processingId } : item,
          );
        }
        return prev;
      }

      const next: PendingInputItem = {
        id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
        text,
        source,
        processingId,
        createdAt: now,
      };
      return [...prev, next].slice(-8);
    });
  };

  const stopAllCallOutputs = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsAISpeaking(false);
    setIsProcessing(false);
  };

  const setLocalAudioEnabled = (enabled: boolean) => {
    if (!mediaStreamRef.current) return;
    mediaStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = enabled;
    });
  };

  const handleForceProcess = () => {
    enqueuePendingInput(
      liveTranscriptRef.current || liveFinalTranscriptRef.current,
      "manual",
    );
    if (signallingWsRef.current?.readyState === WebSocket.OPEN) {
      signallingWsRef.current.send(JSON.stringify({ type: "force_process" }));
      setIsProcessing(true);
    }
  };

  const enablePushToTalk = (enabled: boolean) => {
    setIsPushToTalkEnabled(enabled);
    if (enabled) {
      setLocalAudioEnabled(false);
      setIsHoldingToTalk(false);
    } else {
      setLocalAudioEnabled(true);
      setIsHoldingToTalk(false);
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

    if (signallingWsRef.current?.readyState === WebSocket.OPEN) {
      try {
        signallingWsRef.current.send(JSON.stringify({ type: "end_call" }));
      } catch (err) {
        console.warn("⚠️ Failed to send end_call signal:", err);
      }
    }

    // Give the end_call frame time to flush before tearing down sockets.
    window.setTimeout(() => {
      if (emotionHeartbeatRef.current) {
        clearInterval(emotionHeartbeatRef.current);
        emotionHeartbeatRef.current = null;
      }
      if (signallingHeartbeatRef.current) {
        clearInterval(signallingHeartbeatRef.current);
        signallingHeartbeatRef.current = null;
      }

      if (emotionWsRef.current) {
        emotionWsRef.current.close();
        emotionWsRef.current = null;
      }
      if (signallingWsRef.current) {
        signallingWsRef.current.close();
        signallingWsRef.current = null;
      }

      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }

      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }

      onEndCall();
    }, 600);
  };

  // Helper function to process queued ICE candidates
  const processQueuedCandidates = async () => {
    if (pcRef.current && iceCandidateQueue.current.length > 0) {
      console.log(
        `🔄 Processing ${iceCandidateQueue.current.length} queued ICE candidates`,
      );
      for (const candidate of iceCandidateQueue.current) {
        try {
          await pcRef.current.addIceCandidate(candidate);
          console.log("🧊 Added queued ICE candidate");
        } catch (err) {
          console.error("❌ Error adding queued candidate:", err);
        }
      }
      iceCandidateQueue.current = [];
    }
  };

  // WebRTC Peer Connection Setup (must be defined before use)
  const setupPeerConnection = async (
    stream: MediaStream,
    socket: WebSocket,
  ) => {
    // Close existing connection if any
    if (pcRef.current) {
      pcRef.current.close();
    }

    // Clear ICE candidate queue for new connection
    iceCandidateQueue.current = [];

    pcRef.current = new RTCPeerConnection({
      iceServers: [], // Empty for localhost - use host candidates only
      iceTransportPolicy: "all",
      iceCandidatePoolSize: 10,
    });

    console.log("🔗 Creating new RTCPeerConnection (localhost mode)");

    // Add local audio + video tracks
    stream.getTracks().forEach((track) => {
      pcRef.current!.addTrack(track, stream);
      console.log(`➕ Added ${track.kind} track`);
    });

    // Monitor local audio levels with proper cleanup
    try {
      const audioContext = new AudioContext();
      audioContextRef.current = audioContext;
      const audioSource = audioContext.createMediaStreamSource(stream);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 512; // Increased for better frequency resolution
      analyser.smoothingTimeConstant = 0.8; // Smooth out rapid changes
      audioSource.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const checkAudioLevel = () => {
        if (audioContextRef.current?.state === "closed") return;

        analyser.getByteFrequencyData(dataArray);
        const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
        setAudioLevel(Math.round(average));
        animationFrameRef.current = requestAnimationFrame(checkAudioLevel);
      };
      checkAudioLevel();
      console.log("✅ Audio monitoring initialized");
    } catch (err) {
      console.error("❌ Audio monitoring setup failed:", err);
    }

    // Handle remote tracks
    pcRef.current.ontrack = (event) => {
      console.log("📥 Received remote track:", event.track.kind);
      const [remoteStream] = event.streams;
      if (remoteStream.getVideoTracks().length > 0 && remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        remoteVideoRef.current.play();
        console.log("🎥 Remote video playing");
      }
      if (remoteStream.getAudioTracks().length > 0 && remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
        remoteAudioRef.current.play().catch((err) => {
          console.warn("⚠️ Remote audio autoplay prevented:", err);
        });
        console.log("🔊 Remote audio playing");

        // Monitor AI audio with better tracking
        const audioTrack = remoteStream.getAudioTracks()[0];
        audioTrack.onended = () => {
          console.log("🔇 AI audio ended");
          setIsAISpeaking(false);
        };
        audioTrack.onmute = () => {
          console.log("🔇 AI audio muted");
          setIsAISpeaking(false);
        };
        audioTrack.onunmute = () => {
          console.log("🔊 AI audio unmuted");
          setIsAISpeaking(true);
        };

        // Check if track is actually active
        if (audioTrack.enabled && audioTrack.readyState === "live") {
          setIsAISpeaking(true);
        }
      }
    };

    // Connection state changes
    pcRef.current.onconnectionstatechange = () => {
      console.log("🔄 Connection state:", pcRef.current?.connectionState);
    };

    pcRef.current.oniceconnectionstatechange = () => {
      console.log(
        "🧊 ICE connection state:",
        pcRef.current?.iceConnectionState,
      );
    };

    // ICE candidates
    pcRef.current.onicecandidate = (e) => {
      if (e.candidate) {
        socket.send(
          JSON.stringify({ type: "candidate", candidate: e.candidate }),
        );
        console.log("🧊 Sent ICE candidate");
      }
    };

    // Create offer
    try {
      const offer = await pcRef.current.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      await pcRef.current.setLocalDescription(offer);
      socket.send(JSON.stringify({ type: "offer", offer }));
      console.log("📤 Sent offer to remote peer");
    } catch (err) {
      console.error("❌ Error creating offer:", err);
    }
  };

  // Main effect for initialization
  useEffect(() => {
    // 💡 Track if component is still mounted to prevent race conditions
    let isMounted = true;

    // Setup WebSocket for emotion transmission
    const setupEmotionWebSocket = () => {
      if (!isMounted) return;

      try {
        const userEmail = session?.user?.email ? encodeURIComponent(session.user.email) : "";
        const WS_URL = `ws://127.0.0.1:8000/ws/emotion/?user_email=${userEmail}`;
        const socket = new WebSocket(WS_URL);

        socket.onopen = () => {
          if (!isMounted) {
            socket.close();
            return;
          }
          console.log("✅ Emotion WebSocket Connected");

          // Start heartbeat
          if (emotionHeartbeatRef.current) {
            clearInterval(emotionHeartbeatRef.current);
          }
          emotionHeartbeatRef.current = setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: "ping" }));
            }
          }, 15000); // Ping every 15 seconds
        };

        socket.onerror = (err) => {
          console.error("❌ Emotion WebSocket Error:", err);
        };

        socket.onclose = () => {
          console.log("❌ Emotion WebSocket Disconnected");
          emotionWsRef.current = null;

          // Clear heartbeat
          if (emotionHeartbeatRef.current) {
            clearInterval(emotionHeartbeatRef.current);
            emotionHeartbeatRef.current = null;
          }

          if (isMounted && !isEndingCallRef.current) {
            setTimeout(() => setupEmotionWebSocket(), 3000);
          }
        };

        emotionWsRef.current = socket;
      } catch (err) {
        console.error("❌ Emotion WebSocket setup error:", err);
      }
    };

    const startLiveTranscript = () => {
      if (typeof window === "undefined") return;

      const SpeechRecognitionCtor = ((window as any).SpeechRecognition ||
        (window as any).webkitSpeechRecognition) as
        | BrowserSpeechRecognitionCtor
        | undefined;

      if (!SpeechRecognitionCtor) {
        console.warn("⚠️ Browser does not support live SpeechRecognition");
        return;
      }

      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = "en-US";

        const scheduleRecognitionRestart = () => {
          if (!isMounted || isEndingCallRef.current) return;

          if (speechRestartTimerRef.current) {
            window.clearTimeout(speechRestartTimerRef.current);
            speechRestartTimerRef.current = null;
          }

          speechRestartTimerRef.current = window.setTimeout(() => {
            if (!isMounted || isEndingCallRef.current) return;
            try {
              recognition.start();
              speechRestartDelayRef.current = 250;
            } catch {
              speechRestartDelayRef.current = Math.min(
                speechRestartDelayRef.current * 2,
                2000,
              );
              scheduleRecognitionRestart();
            }
          }, speechRestartDelayRef.current);
        };

        recognition.onresult = (event: any) => {
          lastSpeechResultAtRef.current = Date.now();
          let interim = "";

          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const textChunk = event.results[i]?.[0]?.transcript || "";
            if (event.results[i].isFinal) {
              liveFinalTranscriptRef.current =
                `${liveFinalTranscriptRef.current} ${textChunk}`.trim();
            } else {
              interim += textChunk;
            }
          }

          const combined =
            `${liveFinalTranscriptRef.current} ${interim}`.trim();
          if (combined) {
            setLiveTranscript(combined);
            setLastLiveSnapshot(combined);
          }
        };

        recognition.onerror = (event: any) => {
          const errorCode = event?.error;

          // Chrome frequently emits `no-speech` during natural pauses in
          // continuous mode. Treat it as normal (not a real failure).
          if (errorCode === "no-speech") {
            return;
          }

          // `aborted` happens during stop/restart transitions.
          if (errorCode === "aborted") {
            return;
          }

          console.warn("⚠️ Live transcript error:", errorCode || event);
        };

        recognition.onend = () => {
          scheduleRecognitionRestart();
        };

        recognition.start();
        speechRecognitionRef.current = recognition;
        lastSpeechResultAtRef.current = Date.now();

        if (speechWatchdogRef.current) {
          clearInterval(speechWatchdogRef.current);
        }
        speechWatchdogRef.current = setInterval(() => {
          if (!speechRecognitionRef.current || isEndingCallRef.current) return;
          const staleForMs = Date.now() - lastSpeechResultAtRef.current;
          if (staleForMs > 12000) {
            try {
              speechRecognitionRef.current.stop();
            } catch {
              // Ignore browser stop race errors.
            }
          }
        }, 4000);

        console.log("✅ Live transcript started");
      } catch (err) {
        console.warn("⚠️ Could not start live transcript:", err);
      }
    };

    // Setup WebSocket for WebRTC signalling
    const setupSignallingWebSocket = (stream: MediaStream) => {
      if (!isMounted) return;

      try {
        const wsProtocol = window.location.protocol === "https:" ? "wss" : "ws";
        const wsHost = window.location.hostname;
        const userEmail = session?.user?.email ? encodeURIComponent(session.user.email) : "";
        const WS_URL = `${wsProtocol}://${wsHost}:8000/ws/signalling/?call_type=video&user_email=${userEmail}`;
        const socket = new WebSocket(WS_URL);

        socket.onopen = async () => {
          if (!isMounted) {
            socket.close();
            return;
          }
          console.log("✅ Signalling WebSocket Connected");

          // Start heartbeat
          if (signallingHeartbeatRef.current) {
            clearInterval(signallingHeartbeatRef.current);
          }
          signallingHeartbeatRef.current = setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: "ping" }));
            }
          }, 15000); // Ping every 15 seconds

          // Initialize WebRTC after signalling socket is ready
          await setupPeerConnection(stream, socket);
        };

        socket.onmessage = async (evt) => {
          const msg = JSON.parse(evt.data);

          try {
            if (msg.type === "offer") {
              // Received offer from remote peer
              if (pcRef.current?.signalingState !== "stable") {
                console.warn("⚠️ Ignoring offer, not in stable state");
                return;
              }

              await pcRef.current!.setRemoteDescription(
                new RTCSessionDescription(msg.offer),
              );
              const answer = await pcRef.current!.createAnswer();
              await pcRef.current!.setLocalDescription(answer);
              socket.send(JSON.stringify({ type: "answer", answer }));
              console.log("📤 Sent answer to remote peer");

              // Process queued ICE candidates after setting remote description
              await processQueuedCandidates();
            } else if (msg.type === "answer") {
              // Received answer from remote peer
              if (pcRef.current?.signalingState !== "have-local-offer") {
                console.warn(
                  "⚠️ Ignoring answer, not in have-local-offer state",
                );
                return;
              }

              await pcRef.current!.setRemoteDescription(
                new RTCSessionDescription(msg.answer),
              );
              console.log("✅ Remote answer set successfully");

              // Process queued ICE candidates after setting remote description
              await processQueuedCandidates();
            } else if (msg.type === "candidate") {
              // Received ICE candidate
              if (msg.candidate && pcRef.current) {
                const candidate = new RTCIceCandidate(msg.candidate);

                // Only add candidate if remote description is set, otherwise queue it
                if (pcRef.current.remoteDescription) {
                  await pcRef.current.addIceCandidate(candidate);
                  console.log("🧊 Added ICE candidate");
                } else {
                  iceCandidateQueue.current.push(candidate);
                  console.log(
                    "📋 Queued ICE candidate (waiting for remote description)",
                  );
                }
              }
            } else if (msg.type === "processing_start") {
              // Real-time processing indicator
              console.log("⚡ Processing audio in real-time...");
              setIsRetrievingMemories(false);
              setIsProcessing(true);

              const processingId =
                typeof msg.processing_id === "number"
                  ? msg.processing_id
                  : undefined;
              const draft = (
                liveTranscriptRef.current || liveFinalTranscriptRef.current
              ).trim();

              if (draft) {
                enqueuePendingInput(draft, "silence", processingId);
                setLastLiveSnapshot(draft);
              } else if (typeof processingId === "number") {
                setPendingInputs((prev) => {
                  const idx = prev.findIndex(
                    (item) => typeof item.processingId !== "number",
                  );
                  if (idx === -1) return prev;
                  const next = [...prev];
                  next[idx] = { ...next[idx], processingId };
                  return next;
                });
              }

              // Start a fresh buffer for next phrase so old text doesn't append.
              window.setTimeout(() => {
                // Keep live text visible briefly so short turns don't appear to skip live view.
                if (liveTranscriptRef.current.trim() === draft) {
                  setLiveTranscript("");
                }
              }, 1200);
              liveFinalTranscriptRef.current = "";
            } else if (msg.type === "transcript") {
              // Received transcript from backend
              console.log("⚡ Real-time transcript:", msg.text);
              console.log("🎭 Sentiment:", msg.sentiment);
              console.log("🤖 AI Response:", msg.ai_response);
              setIsProcessing(false);
              if (typeof msg.processing_id === "number") {
                setPendingInputs((prev) =>
                  prev.filter((item) => item.processingId !== msg.processing_id),
                );
              } else {
                setPendingInputs((prev) => prev.slice(1));
              }
              // Keep finalized transcript separate from live transcript.
              if (typeof msg.text === "string" && msg.text.trim().length > 0) {
                setFinalTranscript(msg.text.trim());
                setLastLiveSnapshot(msg.text.trim());
              }
              // Prefer fused emotion (face+voice+text) if available, else fall back to text-only sentiment
              if (msg.fused_emotion && msg.sentiment && !msg.sentiment.error) {
                setSentiment({
                  emotion: msg.fused_emotion,
                  confidence: msg.sentiment.confidence,
                });
                setIsFusedEmotion(true);
              } else if (msg.sentiment && !msg.sentiment.error) {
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

                  const utterance = new SpeechSynthesisUtterance(
                    msg.ai_response,
                  );
                  utterance.rate = 0.9; // Slightly slower for clarity
                  utterance.pitch = 1.0;
                  utterance.volume = 1.0;

                  utterance.onend = () => {
                    setIsAISpeaking(false);
                  };

                  utterance.onerror = (event) => {
                    const ttsError = (event as SpeechSynthesisErrorEvent)
                      ?.error;
                    // Some browsers emit empty/canceled/interrupted error events during normal flow.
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
            } else if (
              msg.type === "voice_emotion" ||
              msg.type === "voice_emotion_live"
            ) {
              // Received voice emotion analysis from backend
              console.log(
                "🎤 Voice emotion detected:",
                msg.emotion,
                `(${(msg.confidence * 100).toFixed(1)}%)`,
              );
              setVoiceEmotion({
                emotion: msg.emotion,
                confidence: msg.confidence,
                features: msg.features,
              });
            } else if (msg.type === "fused_emotion") {
              // Received multi-modal fused emotion (face + voice + text)
              console.log(
                "🔀 Fused emotion:",
                msg.emotion,
                `(${(msg.confidence * 100).toFixed(1)}%)`,
                "from",
                msg.modalities_used,
              );
              setSentiment({
                emotion: msg.emotion,
                confidence: msg.confidence,
              });
              setIsFusedEmotion(true);
            } else if (msg.type === "error") {
              // Handle error messages
              console.error("❌ Backend error:", msg.message);
              setIsProcessing(false);
              setIsRetrievingMemories(false);
            }
          } catch (err) {
            console.error("❌ Error handling signalling message:", err);
          }
        };

        socket.onerror = (err) => {
          console.error("❌ Signalling WebSocket Error:", err);
        };

        socket.onclose = () => {
          console.log("❌ Signalling WebSocket Disconnected");
          signallingWsRef.current = null;

          // Clear heartbeat
          if (signallingHeartbeatRef.current) {
            clearInterval(signallingHeartbeatRef.current);
            signallingHeartbeatRef.current = null;
          }

          if (isMounted && !isEndingCallRef.current) {
            setTimeout(() => setupSignallingWebSocket(stream), 3000);
          }
        };

        signallingWsRef.current = socket;
      } catch (err) {
        console.error("❌ Signalling WebSocket setup error:", err);
      }
    };

    const init = async () => {
      try {
        // Load models
        await faceapi.nets.tinyFaceDetector.loadFromUri("/models");
        await faceapi.nets.faceExpressionNet.loadFromUri("/models");
        console.log("✅ Face detection models loaded");

        // Start webcam (video + audio)
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 } },
          audio: {
            echoCancellation: { ideal: true }, // Remove echo feedback
            noiseSuppression: { ideal: true }, // Remove background noise
            autoGainControl: { ideal: true }, // Normalize volume
            sampleRate: { ideal: 48000 }, // High quality sample rate
            channelCount: { ideal: 1 }, // Mono for better voice clarity
            sampleSize: { ideal: 16 }, // 16-bit audio quality
          },
        });
        console.log("✅ Media stream obtained with enhanced audio constraints");

        // 💡 CRITICAL: Check if component is still mounted after async operation
        if (!isMounted) {
          console.log("⚠️ Stream resolved after unmount, stopping immediately");
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;

          // Wait for video metadata to load before marking as ready
          const onLoadedMetadata = () => {
            setIsCameraReady(true);
            console.log(
              "✅ Camera ready with dimensions:",
              videoRef.current?.videoWidth,
              "x",
              videoRef.current?.videoHeight,
            );
            videoRef.current?.removeEventListener(
              "loadedmetadata",
              onLoadedMetadata,
            );
          };

          videoRef.current.addEventListener("loadedmetadata", onLoadedMetadata);

          try {
            await videoRef.current.play();
            console.log("✅ Video playing");
          } catch (playErr) {
            console.warn("⚠️ Video play warning:", playErr);
          }
        }
        mediaStreamRef.current = stream;

        startLiveTranscript();

        // Setup WebSocket connections
        setupEmotionWebSocket();
        setupSignallingWebSocket(stream);

        // Start face detection loop
        const detectionInterval = setInterval(async () => {
          if (!videoRef.current || !canvasRef.current) return;

          try {
            // Ensure video has valid dimensions before detection
            const videoWidth = videoRef.current.videoWidth;
            const videoHeight = videoRef.current.videoHeight;

            if (videoWidth === 0 || videoHeight === 0) {
              return;
            }

            const detections = await faceapi
              .detectAllFaces(
                videoRef.current,
                new faceapi.TinyFaceDetectorOptions(),
              )
              .withFaceExpressions();

            if (detections.length > 0 && canvasRef.current) {
              const displaySize = {
                width: videoWidth,
                height: videoHeight,
              };

              faceapi.matchDimensions(canvasRef.current, displaySize);
              const resizedDetections = faceapi.resizeResults(
                detections,
                displaySize,
              );

              const ctx = canvasRef.current.getContext("2d");
              if (ctx) {
                ctx.clearRect(0, 0, displaySize.width, displaySize.height);
                faceapi.draw.drawDetections(
                  canvasRef.current,
                  resizedDetections,
                );
                faceapi.draw.drawFaceExpressions(
                  canvasRef.current,
                  resizedDetections,
                );
              }
            }

            // Update facial expression state
            if (detections.length > 0) {
              const expressions = detections[0].expressions;
              const dominantEmotion = Object.entries(expressions).reduce(
                (prev, current) =>
                  (prev[1] as number) > (current[1] as number) ? prev : current,
              );
              setUserEmotion(dominantEmotion[0]);
              setUserEmotionConfidence(
                Math.round((dominantEmotion[1] as number) * 100),
              );
              console.log(
                `😊 Detected: ${dominantEmotion[0]} (${Math.round(
                  (dominantEmotion[1] as number) * 100,
                )}%)`,
              );

              // Send emotion to backend via WebSocket
              if (
                emotionWsRef.current &&
                emotionWsRef.current.readyState === WebSocket.OPEN
              ) {
                emotionWsRef.current.send(
                  JSON.stringify({
                    emotion: dominantEmotion[0],
                    confidence: Math.round(
                      (dominantEmotion[1] as number) * 100,
                    ),
                    timestamp: new Date().toISOString(),
                  }),
                );
              }
            }
          } catch (err) {
            console.error("❌ Face detection error:", err);
          }
        }, 500); // Detection every 500ms

        return () => clearInterval(detectionInterval);
      } catch (err) {
        console.error("❌ Failed to initialize:", err);
        if (isMounted) {
          alert("Camera access failed or face detection models could not load");
        }
      }
    };

    init();

    return () => {
      // 🧹 Cleanup - mark component as unmounted
      console.log("🧹 VideoDisplay cleanup running...");
      isMounted = false;
      isEndingCallRef.current = true;
      stopAllCallOutputs();

      // Stop animation frames
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      // Close audio context
      if (
        audioContextRef.current &&
        audioContextRef.current.state !== "closed"
      ) {
        audioContextRef.current.close().catch((err) => {
          console.warn("⚠️ Error closing audio context:", err);
        });
      }

      // Stop all media tracks
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => {
          track.stop();
          console.log(`🛑 Stopped ${track.kind} track`);
        });
      }

      // Close WebSockets
      if (emotionWsRef.current) {
        emotionWsRef.current.close();
      }
      if (signallingWsRef.current) {
        signallingWsRef.current.close();
      }

      // Clear heartbeat intervals
      if (emotionHeartbeatRef.current) {
        clearInterval(emotionHeartbeatRef.current);
      }
      if (signallingHeartbeatRef.current) {
        clearInterval(signallingHeartbeatRef.current);
      }

      if (speechRecognitionRef.current) {
        speechRecognitionRef.current.onend = null;
        speechRecognitionRef.current.stop();
        speechRecognitionRef.current = null;
      }

      if (speechWatchdogRef.current) {
        clearInterval(speechWatchdogRef.current);
        speechWatchdogRef.current = null;
      }
      if (speechRestartTimerRef.current) {
        window.clearTimeout(speechRestartTimerRef.current);
        speechRestartTimerRef.current = null;
      }

      // Close peer connection
      if (pcRef.current) {
        pcRef.current.close();
      }
    };
  }, []);

  const getDisplayProfileImageUrl = () => {
    if (!userProfilePictureUrl) return "";
    if (userProfilePictureUrl.startsWith("blob:")) return userProfilePictureUrl;
    return `/api/auth/profile-picture?url=${encodeURIComponent(userProfilePictureUrl)}`;
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-neutral-50 p-4">
      {/* Subtle background gradient */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute inset-0 bg-gradient-to-br from-primary-50 via-neutral-50 to-sage-50 opacity-60"></div>
        <div className="absolute -top-1/3 left-1/2 w-[800px] h-[800px] bg-gradient-radial from-primary-300/30 to-transparent rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute -bottom-1/3 right-1/4 w-[600px] h-[600px] bg-gradient-radial from-sage-300/20 to-transparent rounded-full blur-3xl"></div>
      </div>

      {/* Header */}
      <div className="relative z-10 flex justify-between items-center p-4 mb-4 bg-white/70 backdrop-blur-xl rounded-lg border border-neutral-200 shadow-sm flex-shrink-0">
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-neutral-900">
            🎙️ Facial Expression Detection
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            Connected with {avatar.name}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-neutral-900 hidden sm:inline">
              {userName}
            </span>
            {getDisplayProfileImageUrl() ? (
              <img
                src={getDisplayProfileImageUrl()}
                alt={userName}
                className="w-10 h-10 rounded-full object-cover border border-neutral-200 shadow-sm"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-600 to-primary-500 flex items-center justify-center text-white font-bold text-sm">
                {userName.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
          <button
            onClick={handleEndCallClick}
            className="px-8 py-3 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-xl font-semibold hover:from-red-600 hover:to-red-700 transition-all transform hover:scale-105 shadow-lg"
          >
            End Call
          </button>
        </div>
      </div>

      {/* Main Content - Two Column Layout */}
      <div className="relative z-10 flex flex-1 gap-4 overflow-hidden min-h-0">
        {/* LEFT SIDE - User Video with Expression Detection */}
        <div className="flex-1 flex flex-col gap-4 min-h-0">
          {/* User Video Feed */}
          <div className="flex-1 rounded-2xl overflow-hidden shadow-2xl relative bg-neutral-100 border-2 border-primary-300 hover:border-primary-400 transition-all">
            <video
              ref={videoRef}
              className="w-full h-full object-cover"
              autoPlay
              muted
              playsInline
              onLoadedMetadata={() => {
                if (videoRef.current) {
                  console.log("✅ Video metadata loaded");
                }
              }}
              onPlay={() => console.log("✅ Video playing")}
              onError={(e) => console.error("❌ Video error:", e)}
            />

            {/* Canvas for face detection overlay */}
            <canvas
              ref={canvasRef}
              className="absolute top-0 left-0 w-full h-full"
            />

            {/* Video overlay gradient */}
            <div className="absolute inset-0 bg-gradient-to-t from-neutral-900/20 to-transparent pointer-events-none"></div>

            {/* User Label */}
            <div className="absolute bottom-4 left-4 text-neutral-900 p-3 bg-white/80 backdrop-blur-sm rounded-lg border border-neutral-200 shadow-lg font-semibold">
              👤 {userName}
            </div>
          </div>

          {/* User Facial Expression Info */}
          <div className="bg-white/80 backdrop-blur-sm p-4 rounded-lg border border-neutral-200 shadow-lg flex-shrink-0">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-neutral-500 font-semibold mb-1">
                  😊 Current Expression
                </p>
                <p className="text-2xl font-bold text-primary-700 capitalize">
                  {userEmotion}
                </p>
              </div>
              <div>
                <p className="text-xs text-neutral-500 font-semibold mb-1">
                  📊 Confidence
                </p>
                <p className="text-2xl font-bold text-green-600">
                  {userEmotionConfidence}%
                </p>
              </div>
            </div>
          </div>

          {/* Camera Status */}
          <div className="bg-gradient-to-r from-sage-50 to-primary-50 p-4 rounded-lg border border-sage-200 backdrop-blur-sm shadow-sm flex-shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div
                  className={`w-3 h-3 rounded-full ${
                    isCameraReady ? "bg-green-500 animate-pulse" : "bg-red-500"
                  }`}
                ></div>
                <p
                  className={`font-semibold ${
                    isCameraReady ? "text-green-600" : "text-red-600"
                  }`}
                >
                  {isCameraReady ? "✓ Camera Ready" : "⏳ Loading..."}
                </p>
              </div>
              <p className="text-xs text-neutral-500">Face Detection Active</p>
            </div>
          </div>
        </div>

        {/* RIGHT SIDE - AI Agent */}
        <div className="flex-1 flex flex-col gap-4 min-h-0 overflow-hidden">
          {/* AI Avatar Display */}
          <div className="flex-1 flex flex-col items-center rounded-2xl shadow-2xl bg-gradient-to-br from-white/60 to-sage-50/40 backdrop-blur-sm border-2 border-sage-300 hover:border-sage-400 transition-all p-8 overflow-y-auto relative">
            {/* Hidden remote video/audio elements */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="hidden"
            />
            <audio ref={remoteAudioRef} autoPlay />

            <div
              className={`relative w-56 h-56 mb-8 rounded-full overflow-hidden border-4 ${
                isAISpeaking
                  ? "border-green-500 animate-pulse"
                  : "border-sage-400"
              } shadow-2xl hover:scale-105 transition-transform flex-shrink-0 ring-4 ring-sage-100`}
            >
              <img
                src={avatar.image}
                alt={avatar.name}
                className="w-full h-full object-cover"
              />
              {isAISpeaking && (
                <div className="absolute bottom-2 right-2 bg-green-500 rounded-full p-2 animate-pulse">
                  <span className="text-white text-xs">🔊</span>
                </div>
              )}
            </div>
            <h2 className="text-4xl font-bold text-neutral-900 text-center mb-2 flex-shrink-0">
              {avatar.name}
            </h2>
            <p className="text-sm text-neutral-500 mb-8 flex-shrink-0">
              AI Assistant
            </p>

            {/* Info Box */}
            <div className="p-5 bg-white/80 backdrop-blur-sm rounded-xl w-full border border-neutral-200 shadow-lg flex-shrink-0">
              <p className="text-xs text-neutral-600 font-semibold mb-3 uppercase tracking-widest">
                ⚡ Real-Time Status
              </p>
              <div className="space-y-2 text-sm text-neutral-700">
                <p>
                  • Video streaming:{" "}
                  <span className="text-green-600 font-semibold">Active</span>
                </p>
                <p>
                  • Audio streaming:{" "}
                  <span
                    className={
                      audioLevel > 10
                        ? "text-green-600 font-semibold"
                        : "text-neutral-400"
                    }
                  >
                    {audioLevel > 10 ? "⚡ Transmitting" : "Silent"}
                  </span>
                </p>
                <p>
                  • Processing:{" "}
                  <span
                    className={
                      isProcessing
                        ? "text-yellow-600 animate-pulse font-semibold"
                        : "text-green-600 font-semibold"
                    }
                  >
                    {isProcessing ? "⚡ Analyzing..." : "✓ Ready"}
                  </span>
                </p>
                <p>
                  • Facial detection:{" "}
                  <span className="text-green-600 font-semibold">Running</span>
                </p>
                <p>
                  • Conversation mode:{" "}
                  <span className="text-primary-600 font-bold">
                    Real-Time ⚡
                  </span>
                </p>

                <div className="pt-2 border-t border-neutral-200/70 mt-3">
                  <p className="text-xs text-neutral-600 font-semibold mb-2 uppercase tracking-widest">
                    🎛️ Voice Controls
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleForceProcess}
                      className="px-3 py-2 text-xs font-semibold rounded-lg bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200 transition-colors"
                    >
                      Done Speaking
                    </button>
                    <button
                      onClick={() => enablePushToTalk(!isPushToTalkEnabled)}
                      className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                        isPushToTalkEnabled
                          ? "bg-blue-100 text-blue-800 border-blue-300 hover:bg-blue-200"
                          : "bg-neutral-100 text-neutral-700 border-neutral-300 hover:bg-neutral-200"
                      }`}
                    >
                      {isPushToTalkEnabled
                        ? "Push-to-Talk: On"
                        : "Push-to-Talk: Off"}
                    </button>
                    {isPushToTalkEnabled && (
                      <button
                        onMouseDown={startHoldingToTalk}
                        onMouseUp={stopHoldingToTalk}
                        onMouseLeave={stopHoldingToTalk}
                        onTouchStart={startHoldingToTalk}
                        onTouchEnd={stopHoldingToTalk}
                        className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                          isHoldingToTalk
                            ? "bg-green-100 text-green-800 border-green-300"
                            : "bg-neutral-100 text-neutral-700 border-neutral-300"
                        }`}
                      >
                        {isHoldingToTalk ? "🎙️ Talking..." : "Hold to Speak"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Expression History */}
            <div className="mt-8 p-5 bg-gradient-to-r from-primary-50 to-sage-50 rounded-xl w-full border border-primary-200 shadow-lg flex-shrink-0">
              <p className="text-xs text-neutral-600 font-semibold mb-3 uppercase tracking-widest">
                📊 Current Facial Expression
              </p>
              <p className="text-lg font-bold text-primary-700 mb-1">
                {userEmotion.toUpperCase()}
              </p>
              <div className="w-full bg-neutral-200 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-primary-500 to-sage-500 h-full transition-all duration-300"
                  style={{ width: `${userEmotionConfidence}%` }}
                />
              </div>
              <p className="text-xs text-neutral-600 mt-2">
                Confidence: {userEmotionConfidence}%
              </p>
            </div>

            {/* Voice Emotion Detection Display */}
            {voiceEmotion && (
              <div className="mt-4 p-5 bg-gradient-to-r from-blue-50 to-purple-50 rounded-xl w-full border border-blue-200 shadow-lg flex-shrink-0">
                <p className="text-xs text-neutral-600 font-semibold mb-3 uppercase tracking-widest">
                  🎤 Voice Tone Analysis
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
                      <span>{(voiceEmotion.confidence * 100).toFixed(0)}%</span>
                    </div>
                    <div className="w-full bg-neutral-200 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          ["happy"].includes(voiceEmotion.emotion)
                            ? "bg-green-500"
                            : ["angry", "fear"].includes(voiceEmotion.emotion)
                              ? "bg-red-500"
                              : ["sad"].includes(voiceEmotion.emotion)
                                ? "bg-blue-500"
                                : ["surprise"].includes(voiceEmotion.emotion)
                                  ? "bg-purple-500"
                                  : "bg-gray-500"
                        }`}
                        style={{ width: `${voiceEmotion.confidence * 100}%` }}
                      />
                    </div>
                    {voiceEmotion.features && (
                      <div className="mt-2 text-xs text-neutral-500 space-y-1">
                        <div className="flex justify-between">
                          <span>Pitch:</span>
                          <span>
                            {typeof voiceEmotion.features.pitch_mean ===
                            "number"
                              ? `${voiceEmotion.features.pitch_mean.toFixed(0)} Hz`
                              : "-"}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>Energy:</span>
                          <span>
                            {typeof voiceEmotion.features.energy_mean ===
                            "number"
                              ? `${(voiceEmotion.features.energy_mean * 100).toFixed(1)}%`
                              : "-"}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Live Transcription + Pending Queue (independent box) */}
            {(liveTranscript || lastLiveSnapshot || pendingInputs.length > 0) && (
              <div className="mt-8 p-5 bg-gradient-to-br from-green-900/40 to-black/60 rounded-xl w-full border-2 border-green-400/50 backdrop-blur-sm shadow-lg flex-shrink-0">
                <p className="text-xs text-green-300 font-semibold mb-3 uppercase tracking-widest flex items-center gap-2">
                  ⚡ Live Transcription (While Speaking)
                </p>
                {liveTranscript ? (
                  <>
                    <p className="text-xl font-bold text-white leading-relaxed">
                      &ldquo;{liveTranscript}&rdquo;
                    </p>
                    <p className="text-xs text-green-300 mt-2 flex items-center gap-2">
                      <span className="inline-block w-2 h-2 bg-green-400 rounded-full animate-pulse"></span>
                      Streaming live from your audio
                    </p>
                  </>
                ) : lastLiveSnapshot ? (
                  <>
                    <p className="text-xl font-bold text-white leading-relaxed">
                      &ldquo;{lastLiveSnapshot}&rdquo;
                    </p>
                    <p className="text-xs text-green-300 mt-2">
                      Last captured live input
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-green-200/90">Listening for your next input...</p>
                )}

                {pendingInputs.length > 0 && (
                  <div className="mt-4 p-3 bg-black/30 rounded-lg border border-green-400/30">
                    <p className="text-xs text-green-300 font-semibold mb-2">
                      📚 Pending Inputs Queue ({pendingInputs.length})
                    </p>
                    <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                      {pendingInputs.map((item) => (
                        <div
                          key={item.id}
                          className="text-xs text-green-100 bg-green-900/30 border border-green-500/30 rounded-md px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="uppercase tracking-wide text-green-300/90">
                              {item.source === "manual"
                                ? "Done Speaking"
                                : item.source === "silence"
                                  ? "Silence Threshold"
                                  : "Auto"}
                            </span>
                            <span className="text-green-200/70">
                              {typeof item.processingId === "number"
                                ? `#${item.processingId}`
                                : "Queued"}
                            </span>
                          </div>
                          <p className="leading-relaxed">&ldquo;{item.text}&rdquo;</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Final Transcript & Response */}
            {(finalTranscript ||
              aiResponse ||
              sentiment ||
              isRetrievingMemories) && (
              <div className="mt-8 p-5 bg-gradient-to-br from-green-900/40 to-black/60 rounded-xl w-full border-2 border-green-400/50 backdrop-blur-sm shadow-lg flex-shrink-0">
                {finalTranscript && (
                  <div className="p-4 bg-gradient-to-br from-emerald-900/40 to-teal-900/40 rounded-lg border border-emerald-400/30">
                    <p className="text-xs text-emerald-300 font-semibold mb-2 flex items-center gap-2">
                      🧾 Final Transcript (Used For Response)
                    </p>
                    <p className="text-base text-white leading-relaxed">
                      &ldquo;{finalTranscript}&rdquo;
                    </p>
                  </div>
                )}

                {/* Sentiment Analysis Display */}
                {sentiment && (
                  <div className="mt-4 p-3 bg-black/30 rounded-lg border border-green-400/30">
                    <p className="text-xs text-green-300 font-semibold mb-2">
                      {isFusedEmotion
                        ? "🔀 Fused Emotion (Face + Voice + Text)"
                        : "🎭 Sentiment Analysis (RoBERTa Model)"}
                    </p>
                    <div className="flex items-center gap-3">
                      <span
                        className={`text-2xl font-bold capitalize ${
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
                            ? "text-green-400"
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
                              ? "text-red-400"
                              : "text-yellow-400"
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
                        <div className="flex justify-between text-xs text-green-300 mb-1">
                          <span>Confidence</span>
                          <span>{sentiment.confidence}%</span>
                        </div>
                        <div className="w-full bg-black/40 rounded-full h-2 overflow-hidden">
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
                                ? "bg-green-400"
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
                                  ? "bg-red-400"
                                  : "bg-yellow-400"
                            }`}
                            style={{ width: `${sentiment.confidence}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* AI Response Display */}
                {aiResponse && (
                  <div className="mt-4 p-4 bg-gradient-to-br from-blue-900/40 to-purple-900/40 rounded-lg border border-blue-400/30">
                    <p className="text-xs text-blue-300 font-semibold mb-2 flex items-center gap-2">
                      🤖 AI Response
                      {isAISpeaking && (
                        <span className="flex gap-1">
                          <span className="w-1 h-3 bg-blue-400 rounded-full animate-pulse"></span>
                          <span
                            className="w-1 h-3 bg-blue-400 rounded-full animate-pulse"
                            style={{ animationDelay: "0.2s" }}
                          ></span>
                          <span
                            className="w-1 h-3 bg-blue-400 rounded-full animate-pulse"
                            style={{ animationDelay: "0.4s" }}
                          ></span>
                        </span>
                      )}
                    </p>
                    <p className="text-base text-white leading-relaxed italic">
                      &ldquo;{aiResponse}&rdquo;
                    </p>
                    {isAISpeaking && (
                      <p className="text-xs text-blue-300 mt-2 flex items-center gap-2">
                        <span className="inline-block w-2 h-2 bg-blue-400 rounded-full animate-pulse"></span>
                        AI is speaking...
                      </p>
                    )}
                  </div>
                )}

                {isRetrievingMemories && (
                  <div className="mt-4 p-3 bg-gradient-to-br from-amber-900/30 to-yellow-900/30 rounded-lg border border-amber-400/30">
                    <p className="text-xs text-amber-200 font-semibold flex items-center gap-2">
                      <span className="inline-block w-2 h-2 bg-amber-300 rounded-full animate-pulse"></span>
                      Retrieving memories...
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

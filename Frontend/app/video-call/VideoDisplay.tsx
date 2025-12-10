"use client";

import { useEffect, useRef, useState } from "react";
import * as faceapi from "face-api.js";

interface Avatar {
  id: string;
  name: string;
  image: string;
}

interface VideoDisplayProps {
  userName: string;
  avatar: Avatar;
  onEndCall: () => void;
}

export default function VideoDisplay({
  userName,
  avatar,
  onEndCall,
}: VideoDisplayProps) {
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
  const [transcript, setTranscript] = useState<string>("");
  const [sentiment, setSentiment] = useState<{
    sentiment: string;
    confidence: number;
  } | null>(null);

  // WebSocket and WebRTC refs
  const emotionWsRef = useRef<WebSocket | null>(null);
  const signallingWsRef = useRef<WebSocket | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const iceCandidateQueue = useRef<RTCIceCandidate[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  // Helper function to process queued ICE candidates
  const processQueuedCandidates = async () => {
    if (pcRef.current && iceCandidateQueue.current.length > 0) {
      console.log(`🔄 Processing ${iceCandidateQueue.current.length} queued ICE candidates`);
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

  // WebRTC Peer Connection Setup
  const setupPeerConnection = async (stream: MediaStream, socket: WebSocket) => {
    // Close existing connection if any
    if (pcRef.current) {
      pcRef.current.close();
    }

    // Clear ICE candidate queue for new connection
    iceCandidateQueue.current = [];

    pcRef.current = new RTCPeerConnection({
      iceServers: [],  // Empty for localhost - use host candidates only
      iceTransportPolicy: "all",
      iceCandidatePoolSize: 10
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
      analyser.fftSize = 512;  // Increased for better frequency resolution
      analyser.smoothingTimeConstant = 0.8;  // Smooth out rapid changes
      audioSource.connect(analyser);
      
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const checkAudioLevel = () => {
        if (audioContextRef.current?.state === 'closed') return;
        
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
        remoteAudioRef.current.play().catch(err => {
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
        if (audioTrack.enabled && audioTrack.readyState === 'live') {
          setIsAISpeaking(true);
        }
      }
    };

    // Connection state changes
    pcRef.current.onconnectionstatechange = () => {
      console.log("🔄 Connection state:", pcRef.current?.connectionState);
    };

    pcRef.current.oniceconnectionstatechange = () => {
      console.log("🧊 ICE connection state:", pcRef.current?.iceConnectionState);
    };

    // ICE candidates
    pcRef.current.onicecandidate = (e) => {
      if (e.candidate) {
        socket.send(
          JSON.stringify({ type: "candidate", candidate: e.candidate })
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
        const WS_URL = `ws://127.0.0.1:8000/ws/emotion/`;
        const socket = new WebSocket(WS_URL);

        socket.onopen = () => {
          if (!isMounted) {
            socket.close();
            return;
          }
          console.log("✅ Emotion WebSocket Connected");
        };

        socket.onerror = (err) => {
          console.error("❌ Emotion WebSocket Error:", err);
        };

        socket.onclose = () => {
          console.log("❌ Emotion WebSocket Disconnected");
          emotionWsRef.current = null;
          if (isMounted) {
            setTimeout(() => setupEmotionWebSocket(), 3000);
          }
        };

        emotionWsRef.current = socket;
      } catch (err) {
        console.error("❌ Emotion WebSocket setup error:", err);
      }
    };

    // Setup WebSocket for WebRTC signalling
    const setupSignallingWebSocket = (stream: MediaStream) => {
      if (!isMounted) return;
      
      try {
        const WS_URL = `ws://127.0.0.1:8000/ws/signalling/`;
        const socket = new WebSocket(WS_URL);

        socket.onopen = async () => {
          if (!isMounted) {
            socket.close();
            return;
          }
          console.log("✅ Signalling WebSocket Connected");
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
              
              await pcRef.current!.setRemoteDescription(new RTCSessionDescription(msg.offer));
              const answer = await pcRef.current!.createAnswer();
              await pcRef.current!.setLocalDescription(answer);
              socket.send(JSON.stringify({ type: "answer", answer }));
              console.log("📤 Sent answer to remote peer");
              
              // Process queued ICE candidates after setting remote description
              await processQueuedCandidates();
              
            } else if (msg.type === "answer") {
              // Received answer from remote peer
              if (pcRef.current?.signalingState !== "have-local-offer") {
                console.warn("⚠️ Ignoring answer, not in have-local-offer state");
                return;
              }
              
              await pcRef.current!.setRemoteDescription(new RTCSessionDescription(msg.answer));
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
                  console.log("📋 Queued ICE candidate (waiting for remote description)");
                }
              }
            } else if (msg.type === "processing_start") {
              // Real-time processing indicator
              console.log("⚡ Processing audio in real-time...");
              setIsProcessing(true);
            } else if (msg.type === "transcript") {
              // Received transcript from backend
              console.log("⚡ Real-time transcript:", msg.text);
              console.log("🎭 Sentiment:", msg.sentiment);
              setIsProcessing(false);
              setTranscript(msg.text);
              if (msg.sentiment && !msg.sentiment.error) {
                setSentiment({
                  sentiment: msg.sentiment.sentiment,
                  confidence: msg.sentiment.confidence
                });
              }
            } else if (msg.type === "error") {
              // Handle error messages
              console.error("❌ Backend error:", msg.message);
              setIsProcessing(false);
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
          if (isMounted) {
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
            echoCancellation: { ideal: true },  // Remove echo feedback
            noiseSuppression: { ideal: true },   // Remove background noise
            autoGainControl: { ideal: true },    // Normalize volume
            sampleRate: { ideal: 48000 },        // High quality sample rate
            channelCount: { ideal: 1 },          // Mono for better voice clarity
            sampleSize: { ideal: 16 }            // 16-bit audio quality
          },
        });
        console.log("✅ Media stream obtained with enhanced audio constraints");

        // 💡 CRITICAL: Check if component is still mounted after async operation
        if (!isMounted) {
          console.log("⚠️ Stream resolved after unmount, stopping immediately");
          stream.getTracks().forEach(track => track.stop());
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
              videoRef.current?.videoHeight
            );
            videoRef.current?.removeEventListener(
              "loadedmetadata",
              onLoadedMetadata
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
                new faceapi.TinyFaceDetectorOptions()
              )
              .withFaceExpressions();

            if (detections.length > 0) {
              const displaySize = {
                width: videoWidth,
                height: videoHeight,
              };

              faceapi.matchDimensions(canvasRef.current, displaySize);
              const resizedDetections = faceapi.resizeResults(
                detections,
                displaySize
              );

              const ctx = canvasRef.current.getContext("2d");
              if (ctx) {
                ctx.clearRect(0, 0, displaySize.width, displaySize.height);
                faceapi.draw.drawDetections(
                  canvasRef.current,
                  resizedDetections
                );
                faceapi.draw.drawFaceExpressions(
                  canvasRef.current,
                  resizedDetections
                );
              }
            }

            // Update facial expression state
            if (detections.length > 0) {
              const expressions = detections[0].expressions;
              const dominantEmotion = Object.entries(expressions).reduce(
                (prev, current) => ((prev[1] as number) > (current[1] as number) ? prev : current)
              );
              setUserEmotion(dominantEmotion[0]);
              setUserEmotionConfidence(Math.round((dominantEmotion[1] as number) * 100));
              console.log(
                `😊 Detected: ${dominantEmotion[0]} (${Math.round(
                  (dominantEmotion[1] as number) * 100
                )}%)`
              );

              // Send emotion to backend via WebSocket
              if (
                emotionWsRef.current &&
                emotionWsRef.current.readyState === WebSocket.OPEN
              ) {
                emotionWsRef.current.send(
                  JSON.stringify({
                    emotion: dominantEmotion[0],
                    confidence: Math.round((dominantEmotion[1] as number) * 100),
                    timestamp: new Date().toISOString(),
                  })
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
      
      // Stop animation frames
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      
      // Close audio context
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(err => {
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
      
      // Close peer connection
      if (pcRef.current) {
        pcRef.current.close();
      }
    };
  }, []);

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
        <div>
          <h1 className="text-2xl font-bold text-neutral-900">
            🎙️ Facial Expression Detection
          </h1>
          <p className="text-xs text-neutral-500 mt-1">
            Connected with {avatar.name}
          </p>
        </div>
        <button
          onClick={onEndCall}
          className="px-8 py-3 bg-gradient-to-r from-red-500 to-red-600 text-white rounded-xl font-semibold hover:from-red-600 hover:to-red-700 transition-all transform hover:scale-105 shadow-lg"
        >
          End Call
        </button>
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
            <video ref={remoteVideoRef} autoPlay playsInline className="hidden" />
            <audio ref={remoteAudioRef} autoPlay />
            
            <div className={`relative w-56 h-56 mb-8 rounded-full overflow-hidden border-4 ${
              isAISpeaking ? 'border-green-500 animate-pulse' : 'border-sage-400'
            } bg-gradient-to-br from-sage-400 via-primary-500 to-sage-500 flex items-center justify-center shadow-2xl hover:scale-105 transition-transform flex-shrink-0 ring-4 ring-sage-100`}>
              <span className="text-8xl drop-shadow-lg">🤖</span>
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
                  <span className={audioLevel > 10 ? "text-green-600 font-semibold" : "text-neutral-400"}>
                    {audioLevel > 10 ? "⚡ Transmitting" : "Silent"}
                  </span>
                </p>
                <p>
                  • Processing:{" "}
                  <span className={isProcessing ? "text-yellow-600 animate-pulse font-semibold" : "text-green-600 font-semibold"}>
                    {isProcessing ? "⚡ Analyzing..." : "✓ Ready"}
                  </span>
                </p>
                <p>
                  • Facial detection:{" "}
                  <span className="text-green-600 font-semibold">Running</span>
                </p>
                <p>
                  • Conversation mode:{" "}
                  <span className="text-primary-600 font-bold">Real-Time ⚡</span>
                </p>
              </div>
            </div>

            {/* Expression History */}
            <div className="mt-8 p-5 bg-gradient-to-r from-primary-50 to-sage-50 rounded-xl w-full border border-primary-200 shadow-lg flex-shrink-0">
              <p className="text-xs text-neutral-600 font-semibold mb-3 uppercase tracking-widest">
                📊 Current Expression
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

            {/* Live Transcript Display */}
            {transcript && (
              <div className="mt-8 p-5 bg-gradient-to-br from-green-900/40 to-black/60 rounded-xl w-full border-2 border-green-400/50 backdrop-blur-sm shadow-lg flex-shrink-0">
                <p className="text-xs text-green-300 font-semibold mb-3 uppercase tracking-widest flex items-center gap-2">
                  ⚡ Real-Time Transcript
                </p>
                <p className="text-xl font-bold text-white leading-relaxed">
                  &ldquo;{transcript}&rdquo;
                </p>
                <p className="text-xs text-green-300 mt-2 flex items-center gap-2">
                  <span className="inline-block w-2 h-2 bg-green-400 rounded-full animate-pulse"></span>
                  Streaming live from your audio
                </p>
                
                {/* Sentiment Analysis Display */}
                {sentiment && (
                  <div className="mt-4 p-3 bg-black/30 rounded-lg border border-green-400/30">
                    <p className="text-xs text-green-300 font-semibold mb-2">
                      🎭 Sentiment Analysis (RoBERTa Model)
                    </p>
                    <div className="flex items-center gap-3">
                      <span className={`text-2xl font-bold capitalize ${
                        sentiment.sentiment === 'positive' ? 'text-green-400' :
                        sentiment.sentiment === 'negative' ? 'text-red-400' :
                        'text-yellow-400'
                      }`}>
                        {sentiment.sentiment === 'positive' ? '😄' :
                         sentiment.sentiment === 'negative' ? '😞' : '😐'}
                        {' '}{sentiment.sentiment}
                      </span>
                      <div className="flex-1">
                        <div className="flex justify-between text-xs text-green-300 mb-1">
                          <span>Confidence</span>
                          <span>{sentiment.confidence}%</span>
                        </div>
                        <div className="w-full bg-black/40 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              sentiment.sentiment === 'positive' ? 'bg-green-400' :
                              sentiment.sentiment === 'negative' ? 'bg-red-400' :
                              'bg-yellow-400'
                            }`}
                            style={{ width: `${sentiment.confidence}%` }}
                          />
                        </div>
                      </div>
                    </div>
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






//app/video-call/VideoDisplay.tsx
// import { useEffect, useRef, useState } from "react";
// import { UserResource } from "@clerk/types";
// import * as faceapi from "face-api.js";

// interface Avatar {
//   id: string;
//   name: string;
//   image: string;
// }

// interface VideoDisplayProps {
//   user: UserResource;
//   avatar: Avatar;
//   onEndCall: () => void;
// }

// export default function VideoDisplay({
//   user,
//   avatar,
//   onEndCall,
// }: VideoDisplayProps) {
//   const videoRef = useRef<HTMLVideoElement | null>(null);
//   const canvasRef = useRef<HTMLCanvasElement | null>(null);
//   const mediaStreamRef = useRef<MediaStream | null>(null);

//   const remoteVideoRef = useRef<HTMLVideoElement>(null);
//   const remoteAudioRef = useRef<HTMLAudioElement>(null);
//   // Facial expression state
//   const [userEmotion, setUserEmotion] = useState<string>("neutral");
//   const [userEmotionConfidence, setUserEmotionConfidence] = useState<number>(0);
//   const [isCameraReady, setIsCameraReady] = useState(false);
//   const [audioLevel, setAudioLevel] = useState<number>(0);
//   const [isAISpeaking, setIsAISpeaking] = useState(false);
//   const [transcript, setTranscript] = useState<string>("");
//   const emotionWsRef = useRef<WebSocket | null>(null);
//   const signallingWsRef = useRef<WebSocket | null>(null);
//   const pcRef = useRef<RTCPeerConnection | null>(null);
//   const iceCandidateQueue = useRef<RTCIceCandidate[]>([]);

//   // Helper function to process queued ICE candidates
//   const processQueuedCandidates = async () => {
//     if (pcRef.current && iceCandidateQueue.current.length > 0) {
//       console.log(`🔄 Processing ${iceCandidateQueue.current.length} queued ICE candidates`);
//       for (const candidate of iceCandidateQueue.current) {
//         try {
//           await pcRef.current.addIceCandidate(candidate);
//           console.log("🧊 Added queued ICE candidate");
//         } catch (err) {
//           console.error("❌ Error adding queued candidate:", err);
//         }
//       }
//       iceCandidateQueue.current = [];
//     }
//   };

//   // WebRTC Peer Connection Setup (must be defined before use)
//   const setupPeerConnection = async (stream: MediaStream, socket: WebSocket) => {
//     // Close existing connection if any
//     if (pcRef.current) {
//       pcRef.current.close();
//     }

//     // Clear ICE candidate queue for new connection
//     iceCandidateQueue.current = [];

//     pcRef.current = new RTCPeerConnection({
//       iceServers: [],  // Empty for localhost - use host candidates only
//       iceTransportPolicy: "all",
//       iceCandidatePoolSize: 10
//     });

//     console.log("🔗 Creating new RTCPeerConnection (localhost mode)");

//     // Add local audio + video tracks
//     stream.getTracks().forEach((track) => {
//       pcRef.current!.addTrack(track, stream);
//       console.log(`➕ Added ${track.kind} track`);
//     });

//     // Monitor local audio levels
//     const audioContext = new AudioContext();
//     const audioSource = audioContext.createMediaStreamSource(stream);
//     const analyser = audioContext.createAnalyser();
//     analyser.fftSize = 256;
//     audioSource.connect(analyser);
    
//     const dataArray = new Uint8Array(analyser.frequencyBinCount);
//     const checkAudioLevel = () => {
//       analyser.getByteFrequencyData(dataArray);
//       const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
//       setAudioLevel(Math.round(average));
//       requestAnimationFrame(checkAudioLevel);
//     };
//     checkAudioLevel();

//     // Handle remote tracks
//     pcRef.current.ontrack = (event) => {
//       console.log("📥 Received remote track:", event.track.kind);
//       const [remoteStream] = event.streams;
//       if (remoteStream.getVideoTracks().length > 0 && remoteVideoRef.current) {
//         remoteVideoRef.current.srcObject = remoteStream;
//         remoteVideoRef.current.play();
//         console.log("🎥 Remote video playing");
//       }
//       if (remoteStream.getAudioTracks().length > 0 && remoteAudioRef.current) {
//         remoteAudioRef.current.srcObject = remoteStream;
//         remoteAudioRef.current.play();
//         console.log("🔊 Remote audio playing");
        
//         // Monitor AI audio
//         const audioTrack = remoteStream.getAudioTracks()[0];
//         audioTrack.onended = () => setIsAISpeaking(false);
//         audioTrack.onmute = () => setIsAISpeaking(false);
//         audioTrack.onunmute = () => setIsAISpeaking(true);
//         setIsAISpeaking(true);
//       }
//     };

//     // Connection state changes
//     pcRef.current.onconnectionstatechange = () => {
//       console.log("🔄 Connection state:", pcRef.current?.connectionState);
//     };

//     pcRef.current.oniceconnectionstatechange = () => {
//       console.log("🧊 ICE connection state:", pcRef.current?.iceConnectionState);
//     };

//     // ICE candidates
//     pcRef.current.onicecandidate = (e) => {
//       if (e.candidate) {
//         socket.send(
//           JSON.stringify({ type: "candidate", candidate: e.candidate })
//         );
//         console.log("🧊 Sent ICE candidate");
//       }
//     };

//     // Create offer
//     try {
//       const offer = await pcRef.current.createOffer({
//         offerToReceiveAudio: true,
//         offerToReceiveVideo: true,
//       });
//       await pcRef.current.setLocalDescription(offer);
//       socket.send(JSON.stringify({ type: "offer", offer }));
//       console.log("📤 Sent offer to remote peer");
//     } catch (err) {
//       console.error("❌ Error creating offer:", err);
//     }
//   };

//   // === Load face detection models and start camera ===
//   useEffect(() => {
//     // Setup WebSocket for emotion transmission
//     const setupEmotionWebSocket = () => {
//       try {
//         const WS_URL = `ws://127.0.0.1:8000/ws/emotion/`;
//         const socket = new WebSocket(WS_URL);

//         socket.onopen = () => {
//           console.log("✅ Emotion WebSocket Connected");
//         };

//         socket.onerror = (err) => {
//           console.error("❌ Emotion WebSocket Error:", err);
//         };

//         socket.onclose = () => {
//           console.log("❌ Emotion WebSocket Disconnected");
//           emotionWsRef.current = null;
//           setTimeout(() => setupEmotionWebSocket(), 3000);
//         };

//         emotionWsRef.current = socket;
//       } catch (err) {
//         console.error("❌ Emotion WebSocket setup error:", err);
//       }
//     };

//     // Setup WebSocket for WebRTC signalling
//     const setupSignallingWebSocket = (stream: MediaStream) => {
//       try {
//         const WS_URL = `ws://127.0.0.1:8000/ws/signalling/`;
//         const socket = new WebSocket(WS_URL);

//         socket.onopen = async () => {
//           console.log("✅ Signalling WebSocket Connected");
//           // Initialize WebRTC after signalling socket is ready
//           await setupPeerConnection(stream, socket);
//         };

//         socket.onmessage = async (evt) => {
//           const msg = JSON.parse(evt.data);
          
//           try {
//             if (msg.type === "offer") {
//               // Received offer from remote peer
//               if (pcRef.current?.signalingState !== "stable") {
//                 console.warn("⚠️ Ignoring offer, not in stable state");
//                 return;
//               }
              
//               await pcRef.current!.setRemoteDescription(new RTCSessionDescription(msg.offer));
//               const answer = await pcRef.current!.createAnswer();
//               await pcRef.current!.setLocalDescription(answer);
//               socket.send(JSON.stringify({ type: "answer", answer }));
//               console.log("📤 Sent answer to remote peer");
              
//               // Process queued ICE candidates after setting remote description
//               await processQueuedCandidates();
              
//             } else if (msg.type === "answer") {
//               // Received answer from remote peer
//               if (pcRef.current?.signalingState !== "have-local-offer") {
//                 console.warn("⚠️ Ignoring answer, not in have-local-offer state");
//                 return;
//               }
              
//               await pcRef.current!.setRemoteDescription(new RTCSessionDescription(msg.answer));
//               console.log("✅ Remote answer set successfully");
              
//               // Process queued ICE candidates after setting remote description
//               await processQueuedCandidates();
              
//             } else if (msg.type === "candidate") {
//               // Received ICE candidate
//               if (msg.candidate && pcRef.current) {
//                 const candidate = new RTCIceCandidate(msg.candidate);
                
//                 // Only add candidate if remote description is set, otherwise queue it
//                 if (pcRef.current.remoteDescription) {
//                   await pcRef.current.addIceCandidate(candidate);
//                   console.log("🧊 Added ICE candidate");
//                 } else {
//                   iceCandidateQueue.current.push(candidate);
//                   console.log("📋 Queued ICE candidate (waiting for remote description)");
//                 }
//               }
//             } else if (msg.type === "transcript") {
//               // Received transcript from backend
//               console.log("📝 Received transcript:", msg.text);
//               setTranscript(msg.text);
//             }
//           } catch (err) {
//             console.error("❌ Error handling signalling message:", err);
//           }
//         };

//         socket.onerror = (err) => {
//           console.error("❌ Signalling WebSocket Error:", err);
//         };

//         socket.onclose = () => {
//           console.log("❌ Signalling WebSocket Disconnected");
//           signallingWsRef.current = null;
//           setTimeout(() => setupSignallingWebSocket(stream), 3000);
//         };

//         signallingWsRef.current = socket;
//       } catch (err) {
//         console.error("❌ Signalling WebSocket setup error:", err);
//       }
//     };

//     const init = async () => {
//       try {
//         // Load models
//         await faceapi.nets.tinyFaceDetector.loadFromUri("/models");
//         await faceapi.nets.faceExpressionNet.loadFromUri("/models");
//         console.log("✅ Face detection models loaded");

//         // Start webcam (video only)
//         const stream = await navigator.mediaDevices.getUserMedia({
//           video: { width: { ideal: 640 }, height: { ideal: 480 } },
//           audio: {
//             echoCancellation: true,
//             noiseSuppression: true,
//             autoGainControl: true,
//             sampleRate: 48000,  // High quality sample rate
//             channelCount: 1     // Mono for better voice clarity
//           },
//         });

//         if (videoRef.current) {
//           videoRef.current.srcObject = stream;

//           // Wait for video metadata to load before marking as ready
//           const onLoadedMetadata = () => {
//             setIsCameraReady(true);
//             console.log(
//               "✅ Camera ready with dimensions:",
//               videoRef.current?.videoWidth,
//               "x",
//               videoRef.current?.videoHeight
//             );
//             videoRef.current?.removeEventListener(
//               "loadedmetadata",
//               onLoadedMetadata
//             );
//           };

//           videoRef.current.addEventListener("loadedmetadata", onLoadedMetadata);

//           try {
//             await videoRef.current.play();
//             console.log("✅ Video playing");
//           } catch (playErr) {
//             console.warn("⚠️ Video play warning:", playErr);
//           }
//         }
//         mediaStreamRef.current = stream;

//         // Setup WebSocket connections
//         setupEmotionWebSocket();
//         setupSignallingWebSocket(stream);

//         // Start face detection loop
//         const detectionInterval = setInterval(async () => {
//           if (!videoRef.current || !canvasRef.current) return;

//           try {
//             // Ensure video has valid dimensions before detection
//             const videoWidth = videoRef.current.videoWidth;
//             const videoHeight = videoRef.current.videoHeight;

//             if (videoWidth === 0 || videoHeight === 0) {
//               return;
//             }

//             const detections = await faceapi
//               .detectAllFaces(
//                 videoRef.current,
//                 new faceapi.TinyFaceDetectorOptions()
//               )
//               .withFaceExpressions();

//             if (detections.length > 0) {
//               const displaySize = {
//                 width: videoWidth,
//                 height: videoHeight,
//               };

//               faceapi.matchDimensions(canvasRef.current, displaySize);
//               const resizedDetections = faceapi.resizeResults(
//                 detections,
//                 displaySize
//               );

//               const ctx = canvasRef.current.getContext("2d");
//               if (ctx) {
//                 ctx.clearRect(0, 0, displaySize.width, displaySize.height);
//                 faceapi.draw.drawDetections(
//                   canvasRef.current,
//                   resizedDetections
//                 );
//                 faceapi.draw.drawFaceExpressions(
//                   canvasRef.current,
//                   resizedDetections
//                 );
//               }
//             }

//             // Update facial expression state
//             if (detections.length > 0) {
//               const expressions = detections[0].expressions;
//               const dominantEmotion = Object.entries(expressions).reduce(
//                 (prev, current) => (prev[1] > current[1] ? prev : current)
//               );
//               setUserEmotion(dominantEmotion[0]);
//               setUserEmotionConfidence(Math.round(dominantEmotion[1] * 100));
//               console.log(
//                 `😊 Detected: ${dominantEmotion[0]} (${Math.round(
//                   dominantEmotion[1] * 100
//                 )}%)`
//               );

//               // Send emotion to backend via WebSocket
//               if (
//                 emotionWsRef.current &&
//                 emotionWsRef.current.readyState === WebSocket.OPEN
//               ) {
//                 emotionWsRef.current.send(
//                   JSON.stringify({
//                     emotion: dominantEmotion[0],
//                     confidence: Math.round(dominantEmotion[1] * 100),
//                     timestamp: new Date().toISOString(),
//                   })
//                 );
//               }
//             }
//           } catch (err) {
//             console.error("❌ Face detection error:", err);
//           }
//         }, 500); // Detection every 500ms

//         return () => clearInterval(detectionInterval);
//       } catch (err) {
//         console.error("❌ Failed to initialize:", err);
//         alert("Camera access failed or face detection models could not load");
//       }
//     };

//     init();

//     return () => {
//       // Cleanup
//       if (mediaStreamRef.current) {
//         mediaStreamRef.current.getTracks().forEach((track) => track.stop());
//       }
//       if (emotionWsRef.current) {
//         emotionWsRef.current.close();
//       }
//       if (signallingWsRef.current) {
//         signallingWsRef.current.close();
//       }
//       if (pcRef.current) {
//         pcRef.current.close();
//       }
//     };
//   }, []);

//   return (
//     <div className="flex flex-col h-screen overflow-hidden bg-gradient-to-br from-slate-900 via-black to-slate-900 p-4">
//       {/* Header */}
//       <div className="flex justify-between items-center p-4 mb-4 bg-gradient-to-r from-cyan-900/20 to-purple-900/20 rounded-lg border border-cyan-500/30 backdrop-blur-sm flex-shrink-0">
//         <div>
//           <h1 className="text-3xl font-bold bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
//             🎙️ Facial Expression Detection
//           </h1>
//           <p className="text-xs text-gray-400 mt-1">
//             Connected with {avatar.name}
//           </p>
//         </div>
//         <button
//           onClick={onEndCall}
//           className="px-8 py-3 bg-gradient-to-r from-red-600 to-red-700 text-white rounded-full font-semibold hover:from-red-700 hover:to-red-800 transition-all transform hover:scale-105 shadow-lg shadow-red-500/50"
//         >
//           ❌ End Call
//         </button>
//       </div>

//       {/* Main Content - Two Column Layout */}
//       <div className="flex flex-1 gap-4 overflow-hidden min-h-0">
//         {/* LEFT SIDE - User Video with Expression Detection */}
//         <div className="flex-1 flex flex-col gap-4 min-h-0">
//           {/* User Video Feed */}
//           <div className="flex-1 rounded-2xl overflow-hidden shadow-2xl relative bg-gray-900 border-2 border-indigo-500/50 hover:border-indigo-400/80 transition-all">
//             <video
//               ref={videoRef}
//               className="w-full h-full object-cover"
//               autoPlay
//               muted
//               playsInline
//               onLoadedMetadata={() => {
//                 if (videoRef.current) {
//                   console.log("✅ Video metadata loaded");
//                 }
//               }}
//               onPlay={() => console.log("✅ Video playing")}
//               onError={(e) => console.error("❌ Video error:", e)}
//             />

//             {/* Canvas for face detection overlay */}
//             <canvas
//               ref={canvasRef}
//               className="absolute top-0 left-0 w-full h-full"
//             />

//             {/* Video overlay gradient */}
//             <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent pointer-events-none"></div>

//             {/* User Label */}
//             <div className="absolute bottom-4 left-4 text-white p-3 bg-gradient-to-r from-indigo-900/80 to-black/60 rounded-lg border border-indigo-400/50 backdrop-blur-sm font-semibold">
//               {/* 👤 {user.firstName || user.username} */}
//               klkjlkd
//             </div>
//           </div>

//           {/* User Facial Expression Info */}
//           <div className="bg-gradient-to-r from-indigo-900/40 to-black/60 p-4 rounded-lg border-2 border-indigo-500/50 backdrop-blur-sm shadow-lg flex-shrink-0">
//             <div className="grid grid-cols-2 gap-4">
//               <div>
//                 <p className="text-xs text-indigo-300 font-semibold mb-1">
//                   😊 Current Expression
//                 </p>
//                 <p className="text-2xl font-bold text-indigo-300 capitalize">
//                   {userEmotion}
//                 </p>
//               </div>
//               <div>
//                 <p className="text-xs text-indigo-300 font-semibold mb-1">
//                   📊 Confidence
//                 </p>
//                 <p className="text-2xl font-bold text-green-400">
//                   {userEmotionConfidence}%
//                 </p>
//               </div>
//             </div>
//           </div>

//           {/* Camera Status */}
//           <div className="bg-gradient-to-r from-green-900/40 to-emerald-900/40 p-4 rounded-lg border border-green-500/50 backdrop-blur-sm flex-shrink-0">
//             <div className="flex items-center justify-between">
//               <div className="flex items-center gap-2">
//                 <div
//                   className={`w-3 h-3 rounded-full ${
//                     isCameraReady ? "bg-green-400 animate-pulse" : "bg-red-400"
//                   }`}
//                 ></div>
//                 <p
//                   className={`font-semibold ${
//                     isCameraReady ? "text-green-400" : "text-red-400"
//                   }`}
//                 >
//                   {isCameraReady ? "✓ Camera Ready" : "⏳ Loading..."}
//                 </p>
//               </div>
//               <p className="text-xs text-gray-400">Face Detection Active</p>
//             </div>
//           </div>
//         </div>

//         {/* RIGHT SIDE - AI Agent */}
//         <div className="flex-1 flex flex-col gap-4 min-h-0">
//           {/* AI Avatar Display */}
//           <div className="flex-1 flex flex-col items-center justify-center rounded-2xl shadow-2xl bg-gradient-to-br from-purple-900/30 to-black/40 border-2 border-purple-500/50 hover:border-purple-400/80 transition-all p-8 backdrop-blur-sm overflow-y-auto relative">
            
//             {/* Hidden remote video/audio elements */}
//             <video ref={remoteVideoRef} autoPlay playsInline className="hidden" />
//             <audio ref={remoteAudioRef} autoPlay />
            
//             <div className={`relative w-56 h-56 mb-8 rounded-full overflow-hidden border-4 ${
//               isAISpeaking ? 'border-green-400 animate-pulse' : 'border-purple-400'
//             } bg-gradient-to-br from-purple-500 via-pink-500 to-purple-600 flex items-center justify-center shadow-2xl shadow-purple-500/50 hover:scale-105 transition-transform flex-shrink-0`}>
//               <span className="text-8xl drop-shadow-lg">🤖</span>
//               {isAISpeaking && (
//                 <div className="absolute bottom-2 right-2 bg-green-500 rounded-full p-2 animate-pulse">
//                   <span className="text-white text-xs">🔊</span>
//                 </div>
//               )}
//             </div>
//             <h2 className="text-5xl font-bold text-white text-center mb-2 flex-shrink-0">
//               {avatar.name}
//             </h2>
//             <p className="text-sm text-gray-400 mb-8 flex-shrink-0">
//               AI Assistant
//             </p>

//             {/* Info Box */}
//             <div className="p-5 bg-gradient-to-br from-purple-900/40 to-black/60 rounded-xl w-full border-2 border-purple-400/50 backdrop-blur-sm shadow-lg flex-shrink-0">
//               <p className="text-xs text-purple-300 font-semibold mb-3 uppercase tracking-widest">
//                 ℹ️ System Status
//               </p>
//               <div className="space-y-2 text-sm text-gray-200">
//                 <p>
//                   • Video streaming:{" "}
//                   <span className="text-green-400">Active</span>
//                 </p>
//                 <p>
//                   • Audio streaming:{" "}
//                   <span className={audioLevel > 10 ? "text-green-400" : "text-gray-400"}>
//                     {audioLevel > 10 ? "Transmitting" : "Silent"}
//                   </span>
//                 </p>
//                 <p>
//                   • Facial detection:{" "}
//                   <span className="text-green-400">Running</span>
//                 </p>
//                 <p>
//                   • AI Response:{" "}
//                   <span className={isAISpeaking ? "text-green-400 animate-pulse" : "text-gray-400"}>
//                     {isAISpeaking ? "Speaking" : "Listening"}
//                   </span>
//                 </p>
//                 <p>
//                   • Camera access:{" "}
//                   <span
//                     className={
//                       isCameraReady ? "text-green-400" : "text-yellow-400"
//                     }
//                   >
//                     {isCameraReady ? "Granted" : "Requesting"}
//                   </span>
//                 </p>
//               </div>
//             </div>

//             {/* Expression History */}
//             <div className="mt-8 p-5 bg-gradient-to-br from-indigo-900/40 to-black/60 rounded-xl w-full border-2 border-indigo-400/50 backdrop-blur-sm shadow-lg flex-shrink-0">
//               <p className="text-xs text-indigo-300 font-semibold mb-3 uppercase tracking-widest">
//                 📊 Current Expression
//               </p>
//               <p className="text-lg font-bold text-indigo-200 mb-1">
//                 {userEmotion.toUpperCase()}
//               </p>
//               <div className="w-full bg-black/40 rounded-full h-2 overflow-hidden">
//                 <div
//                   className="bg-gradient-to-r from-cyan-400 to-blue-500 h-full transition-all duration-300"
//                   style={{ width: `${userEmotionConfidence}%` }}
//                 />
//               </div>
//               <p className="text-xs text-indigo-300 mt-2">
//                 Confidence: {userEmotionConfidence}%
//               </p>
//             </div>

//             {/* Live Transcript Display */}
//             {transcript && (
//               <div className="mt-8 p-5 bg-gradient-to-br from-green-900/40 to-black/60 rounded-xl w-full border-2 border-green-400/50 backdrop-blur-sm shadow-lg flex-shrink-0 animate-pulse">
//                 <p className="text-xs text-green-300 font-semibold mb-3 uppercase tracking-widest flex items-center gap-2">
//                   🎤 Your Words (Live Transcript)
//                 </p>
//                 <p className="text-xl font-bold text-white leading-relaxed">
//                   {transcript}
//                 </p>
//                 <p className="text-xs text-green-300 mt-2">
//                   ✅ Audio successfully received by AI
//                 </p>
//               </div>
//             )}
//           </div>
//         </div>
//       </div>
//     </div>
//   );
// }
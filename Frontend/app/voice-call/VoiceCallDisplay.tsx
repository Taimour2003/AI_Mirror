"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Video } from 'lucide-react';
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
  onEndCall: () => void;
}

export default function VoiceCallDisplay({
  userName,
  avatar,
  onEndCall,
}: VoiceCallDisplayProps) {
  const router = useRouter();
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [transcript, setTranscript] = useState<string>("");
  const [sentiment, setSentiment] = useState<{
    emotion: string;
    confidence: number;
  } | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<string>("Connecting...");
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const transcriptTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const signallingWsRef = useRef<WebSocket | null>(null);
  const iceCandidateQueue = useRef<RTCIceCandidateInit[]>([]);
  
  // Pre-compute random values for audio wave animation (stable across re-renders)
  const [audioWaveConfig] = useState(() => 
    Array.from({ length: 20 }, (_, i) => ({
      heightMultiplier: Math.random() * 2,
      duration: 0.5 + Math.random(),
      delay: i * 0.05
    }))
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let isMounted = true;
    const startAudioWithWebRTC = async () => {
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            sampleRate: 48000,  // High quality sample rate
            channelCount: 1     // Mono for better voice clarity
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
        iceServers: [],  // Localhost mode
        iceTransportPolicy: "all",
        iceCandidatePoolSize: 10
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
        const avg = dataArray.reduce((sum, val) => sum + val, 0) / dataArray.length;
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
              })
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
        setConnectionStatus(state === "connected" ? "Connected" : state || "Connecting...");
      };

      // Setup signalling WebSocket
      const ws = new WebSocket("ws://127.0.0.1:8000/ws/signalling/");
      signallingWsRef.current = ws;

      ws.onopen = async () => {
        console.log("✅ Signalling WebSocket opened");
        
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
          })
        );
        console.log("📤 Sent offer");
      };

      ws.onmessage = async (evt) => {
        const msg = JSON.parse(evt.data);
        
        try {
          if (msg.type === "answer") {
            console.log("📥 Received answer");
            await pcRef.current!.setRemoteDescription(
              new RTCSessionDescription(msg.answer)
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
            setIsProcessing(true);
          } else if (msg.type === "transcript") {
            console.log("📝 Real-time transcript received:", msg.text);
            console.log("🎭 Sentiment:", msg.sentiment);
            setIsProcessing(false);
            setTranscript(msg.text);
            
            // Update sentiment if available
            if (msg.sentiment && !msg.sentiment.error) {
              setSentiment({
                emotion: msg.sentiment.emotion,
                confidence: msg.sentiment.confidence
              });
            }
            
            // Auto-clear transcript after 5 seconds to keep display fresh
            if (transcriptTimeoutRef.current) {
              clearTimeout(transcriptTimeoutRef.current);
            }
            transcriptTimeoutRef.current = setTimeout(() => {
              setTranscript("");
              setSentiment(null);
            }, 5000);
          } else if (msg.type === "error") {
            console.error("❌ Error from backend:", msg.message);
            setIsProcessing(false);
          }
        } catch (err) {
          console.error("❌ Error handling signalling message:", err);
        }
      };

      ws.onerror = (err) => {
        console.error("❌ WebSocket error:", err);
      };

      ws.onclose = () => {
        console.log("🔌 Signalling WebSocket closed");
      };
    };

    startAudioWithWebRTC();

    return () => {
      isMounted = false;
      const stream = mediaStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => {
          track.stop();
        });
        mediaStreamRef.current = null;
      }
      
      // Cleanup WebRTC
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
    };
  }, []);

  const toggleMute = () => {
    const stream = mediaStreamRef.current;
    if (stream) {
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = isMuted; // CRITICAL FIX: when isMuted is true (currently muted), we enable it
        console.log(`🎤 Microphone ${isMuted ? "enabled" : "muted"}`);
        setIsMuted(!isMuted);
      }
    }
  };

  const switchToVideoCall = () => {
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
            <div className={`w-3 h-3 rounded-full ${
              connectionStatus === "Connected" ? "bg-green-500 animate-pulse" : "bg-yellow-500"
            }`} />
            <span className="text-sm font-medium text-neutral-700">{connectionStatus}</span>
          </div>
          <div className="text-sm font-mono text-neutral-600">{formatDuration(callDuration)}</div>
        </div>
      </div>

      {/* Split-screen layout */}
      <div className="flex h-full">
        {/* Left side - User */}
        <div className="flex-1 relative flex items-center justify-center bg-gradient-to-br from-white/60 to-primary-50/40 backdrop-blur-sm">
          <div className="absolute inset-0 bg-gradient-to-br from-primary-100/40 via-transparent to-primary-50/20" />
          
          <div className="relative z-10 flex flex-col items-center">
            {/* User initial circle (no image) */}
            <div className="relative mb-6">
              <div className="absolute inset-0 bg-gradient-to-br from-primary-400 to-primary-600 rounded-full blur-2xl opacity-40 animate-pulse" />
              <div className="relative w-40 h-40 rounded-full bg-gradient-to-br from-primary-600 to-primary-800 flex items-center justify-center border-4 border-white shadow-2xl ring-4 ring-primary-100">
                <span className="text-6xl font-bold text-white">
                  {userName.charAt(0).toUpperCase()}
                </span>
              </div>
            </div>
            
            {/* User name */}
            <h2 className="text-2xl font-bold text-neutral-900 mb-2">{userName}</h2>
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
          </div>
        </div>

        {/* Divider */}
        <div className="w-px bg-gradient-to-b from-transparent via-neutral-300 to-transparent" />

        {/* Right side - AI Avatar */}
        <div className="flex-1 relative flex items-center justify-center bg-gradient-to-br from-white/60 to-sage-50/40 backdrop-blur-sm pb-32">
          <div className="absolute inset-0 bg-gradient-to-br from-sage-100/40 via-transparent to-sage-50/20" />
          
          <div className="relative z-10 flex flex-col items-center max-h-full overflow-y-auto px-4">
            {/* AI avatar with glow */}
            <div className="relative mb-4 mt-6">
              <div className="absolute inset-0 bg-gradient-to-br from-sage-400 to-primary-500 rounded-full blur-2xl opacity-40 animate-pulse" />
              <Image
                src={avatar?.image || "/placeholder.svg"}
                alt="AI Mirror"
                width={140}
                height={140}
                className="relative w-36 h-36 rounded-full object-cover border-4 border-white shadow-2xl ring-4 ring-sage-100"
              />
            </div>
            
            {/* AI name */}
            <h2 className="text-xl font-bold text-neutral-900 mb-1">{avatar?.name || "AI Mirror"}</h2>
            <p className="text-xs text-neutral-500 mb-4">AI Assistant</p>
            
            {/* Real-time processing indicator */}
            {isProcessing && (
              <div className="flex items-center gap-2 mt-4 px-4 py-2 rounded-full bg-gradient-to-r from-primary-50 to-sage-50 border border-primary-300 shadow-md">
                <div className="flex gap-1">
                  <div className="w-1.5 h-1.5 bg-gradient-to-br from-primary-500 to-sage-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <div className="w-1.5 h-1.5 bg-gradient-to-br from-primary-500 to-sage-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <div className="w-1.5 h-1.5 bg-gradient-to-br from-primary-500 to-sage-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
                <span className="text-sm text-primary-700 font-medium">⚡ Processing audio...</span>
              </div>
            )}
            
            {/* Transcript with streaming indicator */}
            {transcript && (
              <div className="w-full max-w-lg px-6 py-4 bg-white/90 backdrop-blur-sm border border-neutral-200 rounded-xl shadow-lg mt-4 mb-6">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                  <p className="text-xs text-neutral-500 font-semibold">Real-Time Transcript</p>
                </div>
                <p className="text-sm text-neutral-700 leading-relaxed">{transcript}</p>
                
                {/* Sentiment Analysis Display */}
                {sentiment && (
                  <div className="mt-4 pt-4 border-t border-neutral-200">
                    <p className="text-xs text-neutral-500 mb-3 font-semibold">🎭 Emotion Analysis (RoBERTa)</p>
                    <div className="flex items-center gap-3">
                      <span className={`text-2xl font-bold capitalize ${
                        ['joy', 'amusement', 'excitement', 'gratitude', 'love', 'optimism', 'approval', 'admiration', 'caring', 'pride', 'relief'].includes(sentiment.emotion) ? 'text-green-600' :
                        ['anger', 'annoyance', 'disappointment', 'disapproval', 'disgust', 'embarrassment', 'fear', 'grief', 'nervousness', 'remorse', 'sadness'].includes(sentiment.emotion) ? 'text-red-600' :
                        'text-yellow-600'
                      }`}>
                        {['joy', 'amusement', 'excitement'].includes(sentiment.emotion) ? '😄' :
                         ['anger', 'annoyance'].includes(sentiment.emotion) ? '😠' :
                         ['sadness', 'grief', 'disappointment'].includes(sentiment.emotion) ? '😞' :
                         ['fear', 'nervousness'].includes(sentiment.emotion) ? '😰' :
                         ['love', 'caring'].includes(sentiment.emotion) ? '🥰' :
                         ['surprise'].includes(sentiment.emotion) ? '😲' :
                         ['confusion', 'curiosity'].includes(sentiment.emotion) ? '🤔' : '😐'}
                        {' '}{sentiment.emotion}
                      </span>
                      <div className="flex-1">
                        <div className="flex justify-between text-xs text-neutral-600 mb-1.5 font-medium">
                          <span>Confidence</span>
                          <span>{sentiment.confidence}%</span>
                        </div>
                        <div className="w-full bg-neutral-200 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-300 ${
                              ['joy', 'amusement', 'excitement', 'gratitude', 'love', 'optimism', 'approval', 'admiration', 'caring', 'pride', 'relief'].includes(sentiment.emotion) ? 'bg-green-500' :
                              ['anger', 'annoyance', 'disappointment', 'disapproval', 'disgust', 'embarrassment', 'fear', 'grief', 'nervousness', 'remorse', 'sadness'].includes(sentiment.emotion) ? 'bg-red-500' :
                              'bg-yellow-500'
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

      {/* Bottom controls */}
      <div className="absolute bottom-0 left-0 right-0 z-20 bg-white/70 backdrop-blur-xl border-t border-neutral-200/80 shadow-lg p-8">
        <div className="flex justify-center items-center gap-4">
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
            onClick={onEndCall}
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

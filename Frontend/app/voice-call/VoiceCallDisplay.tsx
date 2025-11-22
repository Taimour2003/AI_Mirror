"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Volume2 } from 'lucide-react';

interface Avatar {
  id: string;
  name: string;
  image: string;
}

interface VoiceCallDisplayProps {
  user: any;
  avatar: Avatar;
  onEndCall: () => void;
}

export default function VoiceCallDisplay({
  user,
  avatar,
  onEndCall,
}: VoiceCallDisplayProps) {
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let isMounted = true;
    const startAudio = async () => {
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
        if (isMounted) {
          console.log("Audio stream started successfully.", stream);
          mediaStreamRef.current = stream;
          setMicActive(true);
        } else {
          stream.getTracks().forEach((track) => track.stop());
        }
      } catch (err) {
        console.error("Microphone access failed:", err);
        if (isMounted) {
          alert("Microphone access failed. Please check browser permissions.");
        }
      }
    };

    startAudio();

    return () => {
      isMounted = false;
      const stream = mediaStreamRef.current;
      if (stream) {
        stream.getTracks().forEach((track) => {
          track.stop();
        });
        mediaStreamRef.current = null;
      }
    };
  }, []);

  const toggleMute = () => {
    const stream = mediaStreamRef.current;
    if (stream) {
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !isMuted;
        setIsMuted(!isMuted);
      }
    }
  };

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  return (
    <div className="flex flex-col items-center justify-center w-full min-h-screen bg-gradient-to-b from-slate-950 via-blue-950 to-slate-950 text-white p-6">
      <div className="mb-4 text-center">
        <p className="text-sm font-medium text-blue-300 mb-2">Active Call</p>
        <p className="text-xs font-mono text-slate-400">{formatDuration(callDuration)}</p>
      </div>

      <div className="mb-12 flex flex-col items-center">
        {avatar?.image && (
          <div className="mb-6 relative">
            <div className="absolute inset-0 bg-gradient-to-br from-blue-500 to-cyan-400 rounded-full blur-lg opacity-50 animate-pulse" />
            <img
              src={avatar.image || "/placeholder.svg"}
              alt={avatar.name || "Avatar"}
              className="relative w-24 h-24 rounded-full object-cover border-4 border-slate-700 shadow-2xl"
            />
          </div>
        )}
        <h2 className="text-3xl font-bold tracking-tight text-balance mb-1">
          {avatar?.name || "User"}
        </h2>
        <p className="text-sm text-slate-400">Voice Call in Progress</p>
      </div>

      <div className="mb-12 relative w-40 h-40 flex items-center justify-center">
        {micActive && !isMuted && (
          <>
            <div className="absolute inset-0 rounded-full border-2 border-blue-500/40 animate-[ping_2s_cubic-bezier(0,0,0.2,1)_infinite]" />
            <div
              className="absolute inset-0 rounded-full border-2 border-blue-500/20 animate-[ping_3s_cubic-bezier(0,0,0.2,1)_infinite]"
              style={{ animationDelay: "0.5s" }}
            />
          </>
        )}

        <div
          className={`relative z-10 w-32 h-32 rounded-full flex items-center justify-center transition-all duration-500 shadow-2xl ${
            isMuted
              ? "bg-gradient-to-br from-red-600 to-red-700 border-4 border-red-400"
              : micActive
                ? "bg-gradient-to-br from-blue-500 to-blue-600 border-4 border-blue-300"
                : "bg-gradient-to-br from-slate-700 to-slate-800 border-4 border-slate-600"
          }`}
        >
          <div className="flex flex-col items-center gap-2">
            {micActive ? (
              isMuted ? (
                <MicOff size={48} className="text-white" />
              ) : (
                <>
                  <Mic size={48} className="text-white" />
                  <div className="text-xs font-semibold text-white">Live</div>
                </>
              )
            ) : (
              <Volume2 size={48} className="text-slate-400" />
            )}
          </div>
        </div>
      </div>

      <p className="text-center mb-12">
        <span
          className={`text-lg font-semibold px-4 py-2 rounded-full inline-block ${
            isMuted
              ? "bg-red-500/20 text-red-200"
              : micActive
                ? "bg-blue-500/20 text-blue-200"
                : "bg-slate-700/50 text-slate-300"
          }`}
        >
          {isMuted
            ? "🔴 Microphone Muted"
            : micActive
              ? "🟢 Transmitting Audio"
              : "🟡 Connecting..."}
        </span>
      </p>

      <div className="flex gap-4 mb-8">
        <button
          onClick={toggleMute}
          className={`flex flex-col items-center justify-center px-8 py-6 rounded-2xl transition-all duration-300 transform hover:scale-110 active:scale-95 shadow-lg font-semibold space-y-2 ${
            isMuted
              ? "bg-red-600 hover:bg-red-700 text-white shadow-red-500/50"
              : "bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/50"
          }`}
        >
          {isMuted ? (
            <MicOff size={28} className="text-white" />
          ) : (
            <Mic size={28} className="text-white" />
          )}
          <span className="text-sm font-medium">{isMuted ? "Unmute" : "Mute"}</span>
        </button>

        <button
          onClick={onEndCall}
          className="flex flex-col items-center justify-center px-8 py-6 rounded-2xl bg-red-600/80 hover:bg-red-700 text-white transition-all duration-300 transform hover:scale-110 active:scale-95 shadow-lg shadow-red-500/50 font-semibold space-y-2"
        >
          <PhoneOff size={28} className="text-white" />
          <span className="text-sm font-medium">End Call</span>
        </button>
      </div>

      <div className="mt-auto text-center">
        <p className="text-xs text-slate-500">
          {micActive
            ? `Connected to ${avatar?.name || "user"}`
            : "Initializing connection..."}
        </p>
        <p className="text-xs text-slate-600 mt-1">Press ESC to end call</p>
      </div>
    </div>
  );
}

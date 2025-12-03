"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";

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
  const videoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    let isMounted = true;

    const startCamera = async () => {
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });

        if (isMounted) {
          console.log("Camera stream started = ", stream);
          mediaStreamRef.current = stream;

          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play();
          }
        } else {
          // component unmount ho chuki ho aur stream abhi resolve hui ho
          stream.getTracks().forEach((track) => track.stop());
        }
      } catch (err) {
        console.error("Camera access failed:", err);
        if (isMounted) {
          alert("Camera access failed. Check browser permissions.");
        }
      }
    };

    startCamera();

    return () => {
      console.log("Cleanup running...");
      isMounted = false;

      const stream = mediaStreamRef.current;

      if (stream) {
        stream.getTracks().forEach((track) => {
          track.stop();
        });
        mediaStreamRef.current = null;
        console.log("Camera stream tracks successfully stopped.");
      }
    };
  }, []);

  return (
    <div className="flex flex-col min-h-screen bg-black p-4">
      <div className="flex justify-between items-center p-2 mb-4">
        <h1 className="text-2xl font-bold text-white">AI Mirror Video Call</h1>
        <button
          onClick={onEndCall}
          className="px-6 py-2 bg-red-600 text-white rounded-full font-semibold hover:bg-red-700 transition"
        >
          End Call
        </button>
      </div>

      <div className="flex flex-1 gap-4">
        {/* 1. Your Video (Left Box) */}
        <div className="flex-1 rounded-xl overflow-hidden shadow-2xl relative bg-gray-800 border-2 border-indigo-600">
          <video
            ref={videoRef}
            className="w-full h-full object-cover"
            autoPlay
            muted
            playsInline
          />
          <div className="absolute bottom-4 left-4 text-white p-2 bg-black/50 rounded-lg">
            {userName} (Your Feed)
          </div>
        </div>

        {/* 2. Avatar Display (Right Box) */}
        <div className="flex-1 flex flex-col items-center justify-center rounded-xl shadow-2xl bg-gray-900 border-2 border-purple-600 p-8">
          <div className="relative w-48 h-48 mb-6 rounded-full overflow-hidden border-4 border-purple-400">
            <Image
              src={avatar.image}
              alt={avatar.name}
              fill
              style={{ objectFit: "cover" }}
            />
          </div>
          <h2 className="text-4xl font-bold text-white">{avatar.name}</h2>
          <p className="text-lg text-purple-300 mt-2">
            AI Status: Connected (Waiting for Django/WebSockets)
          </p>

          {/* AI Response Area */}
          <div className="mt-8 p-4 bg-gray-800 rounded-lg max-w-sm text-left">
            <p className="text-gray-200 italic">
              Hello, {userName}! How may I assist you today?
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

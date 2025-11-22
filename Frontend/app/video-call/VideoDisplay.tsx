// /app/video-call/VideoDisplay.tsx
import { useEffect, useRef } from 'react';
import Image from 'next/image';
import { UserResource } from "@clerk/types";

interface Avatar {
  id: string;
  name: string;
  image: string;
}

interface VideoDisplayProps {
  user: UserResource;
  avatar: Avatar;
  onEndCall: () => void;
}



// Part OF code working correctly 

// Inside /app/video-call/VideoDisplay.tsx

// ... (rest of the component definition)

export default function VideoDisplay({ user, avatar, onEndCall }: VideoDisplayProps) {
  // ... (ref declarations)
  const videoRef = useRef<HTMLVideoElement>(null);
  //for the screen 


  // Use a ref to hold the MediaStream object so it's accessible in the cleanup function
  const mediaStreamRef = useRef<MediaStream | null>(null);
  //for the hardware 

  useEffect(() => {
    // 💡 IMPROVEMENT 1: Use a flag to track if the component is active (mounted)
    let isMounted = true; 
    
    // Function to start the camera stream
    const startCamera = async () => {
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true});
        //Navigator ponits to the media devices available on the device
        // The media devices include camera ,Microphone and Screensharing  etc
        // Get user media is a method that prompts the user for permission to use a media input which produces a MediaStream with tracks containing the requested types of media
        
        // Only proceed if the component is still mounted!
        if (isMounted) { 
          console.log("Camera stream started= ", stream);
          mediaStreamRef.current = stream;

          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play();
          }
        } else {
            // 💡 CRITICAL FIX: If not mounted, but the stream just resolved, stop it immediately.
            console.log("Stream resolved after unmount, stopping now.");
            stream.getTracks().forEach(track => track.stop());
        }
      } catch (err) {
        console.error("Camera access failed:", err);
        if (isMounted) { // Only show alert if still mounted
            alert("Camera access failed. Check browser permissions.");
        }
      }
    };

    startCamera();

    // 🧹 CLEANUP FUNCTION
    return () => {
      console.log("Cleanup running...");
      isMounted = false; // Mark the component as unmounted

      const stream = mediaStreamRef.current;
      
      if (stream) {
        // Stop the stream tracks if it was successfully set to the ref
        stream.getTracks().forEach(track => {
          track.stop();
        });
        mediaStreamRef.current = null;
        console.log("Camera stream tracks successfully stopped.");
      }
      // Note: If the stream was NOT set to the ref (due to race), 
      // the 'else' block in startCamera handles the cleanup when the promise resolves.
    };
  }, []);

//... (rest of the component return)
//}

//End of correct code working properly



// export default function VideoDisplay({ user, avatar, onEndCall }: VideoDisplayProps) {
//   const videoRef = useRef<HTMLVideoElement>(null);
//   //for the screen 


//   // Use a ref to hold the MediaStream object so it's accessible in the cleanup function
//   const mediaStreamRef = useRef<MediaStream | null>(null);
//   //for the hardware 

//   useEffect(() => {
//     // Function to start the camera stream
//     const startCamera = async () => {
//       try {
//         // Request the media stream
//         const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
//         //Navigator ponits to the media devices available on the device
//         // The media devices include camera ,Microphone and Screensharing  etc
//         // Get user media is a method that prompts the user for permission to use a media input which produces a MediaStream with tracks containing the requested types of media

//         console.log("Camera stream started= ", stream);
//         // Store the stream in the ref for later cleanup

        
//         mediaStreamRef.current = stream;
//         console.log(`Media stream stored in ref:`, mediaStreamRef.current);

//         // Assign the stream to the video element
//         if (videoRef.current) {
//           videoRef.current.srcObject = stream;
//           videoRef.current.play();
//         }
//       } catch (err) {
//         console.error("Camera access failed:", err);
//         // Handle permission errors as discussed previously
//         alert("Camera access failed. Check browser permissions.");
//       }
//     };

//     startCamera();

//     // 🧹 CLEANUP FUNCTION: This runs when the component unmounts (i.e., when you end the call)
//     return () => {
//       console.log("Cleaning up camera stream...");
//       const stream = mediaStreamRef.current;
//       console.log("Stream to be cleaned up:", stream);
//       if (stream) {
//         // 💡 CRITICAL STEP: Iterate through all tracks (video, audio) and stop them
//         stream.getTracks().forEach(track => {
//           track.stop();
//         });
//         mediaStreamRef.current = null; // Clear the ref
//         console.log("Camera stream tracks stopped.");
//       }
//     };
//   }, []);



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
          {/* The video element displays the user's camera feed */}
          <video 
            ref={videoRef} 
            className="w-full h-full object-cover" 
            autoPlay 
            muted 
            playsInline 
          />
          <div className="absolute bottom-4 left-4 text-white p-2 bg-black/50 rounded-lg">
            {user.firstName || user.username} (Your Feed)
          </div>
        </div>

        {/* 2. Avatar Display (Right Box) */}
        <div className="flex-1 flex flex-col items-center justify-center rounded-xl shadow-2xl bg-gray-900 border-2 border-purple-600 p-8">
          <div className="relative w-48 h-48 mb-6 rounded-full overflow-hidden border-4 border-purple-400">
            <Image 
              src={avatar.image} 
              alt={avatar.name} 
              fill 
              style={{ objectFit: 'cover' }} 
            />
          </div>
          <h2 className="text-4xl font-bold text-white">{avatar.name}</h2>
          <p className="text-lg text-purple-300 mt-2">AI Status: Connected (Waiting for Django/WebSockets)</p>
          
          {/*
            *** AI Response Area ***
            This is where you'll inject real-time responses from your Django backend 
            via WebSockets once the connection is established.
          */}
          <div className="mt-8 p-4 bg-gray-800 rounded-lg max-w-sm text-left">
            <p className="text-gray-200 italic">
              Hello, {user.firstName}! How may I assist you today?
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
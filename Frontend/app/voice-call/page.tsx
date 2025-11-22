// /app/voice-call/page.tsx
"use client";

import { useState } from "react";
import { useUser } from "@clerk/nextjs";
import AvatarSelection from "../video-call/AvatarSelection"; // Reusing the AvatarSelection component
import VoiceCallDisplay from "./VoiceCallDisplay";

// --- Avatar Data (Ensure this is accessible, e.g., in a shared constants file or here) ---
// For now, let's redefine it here for clarity, but ideally, it would be imported.
const AVATARS = [
  {
    id: "1",
    name: "Zoe (Assistant)",
    image: "/avatars/image1.jpeg", // Corrected path
  },
  {
    id: "2",
    name: "Kai (Analyst)",
    image: "/avatars/image2.avif", // Corrected path
  },
  {
    id: "3",
    name: "Anya (Coach)",
    image: "/avatars/image4.jpeg", // Corrected path
  },
  {
    id: "4", // Adding a dedicated voice AI avatar example
    name: "Leo (Voice AI)",
    image: "/avatars/image5.jpeg", // Make sure you have this image in /public/avatars/
  },
];
// -----------------------------------------------------------------------

export default function VoiceCallPage() {
  const { user } = useUser();
  // State to track the selected avatar ID for the voice call
  const [selectedAvatarId, setSelectedAvatarId] = useState<string | null>(null);

  // Find the selected avatar object
  const selectedAvatar = AVATARS.find((a) => a.id === selectedAvatarId);

  if (!user) {
    return (
      <main className="flex items-center justify-center min-h-screen bg-gray-50">
        <p className="text-gray-500">Redirecting...</p>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col items-center justify-center p-4">
      {!selectedAvatar ? (
        // STEP 1: Show Avatar Selection if no avatar is selected
        <AvatarSelection
          avatars={AVATARS}
          onSelectAvatar={setSelectedAvatarId}
        />
      ) : (
        /*
          STEP 2: Show Voice Call Display once an avatar is selected
        */
        <VoiceCallDisplay
          user={user}
          avatar={selectedAvatar} // Pass the selected avatar
          onEndCall={() => setSelectedAvatarId(null)} // Reset selected avatar to go back to selection
        />
      )}
    </div>
  );
}
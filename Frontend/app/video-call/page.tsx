// /app/video-call/page.tsx
"use client";

import { useState } from "react";
import { useUser } from "@clerk/nextjs";
import AvatarSelection from "./AvatarSelection"; // We'll create this next
import VideoDisplay from "./VideoDisplay"; // We'll create this next

// --- Avatar Data (Move to a separate 'constants.ts' file later) ---
const AVATARS = [
  {
    id: "1",
    name: "Zoe (Assistant)",
    image: "/avatars/image1.jpeg",
  },
  {
    id: "2",
    name: "Kai (Analyst)",
    image: "/avatars/image2.avif",
  },
  {
    id: "3",
    name: "Anya (Coach)",
    image: "/avatars/image3.png",
  },
];
// Note: Using placeholder images above. Replace them with your actual avatar assets in /public.
// -----------------------------------------------------------------------

export default function VideoCallPage() {
  const { user } = useUser();
  // State to track the selected avatar ID
  const [selectedAvatarId, setSelectedAvatarId] = useState<string | null>(null);

  // Find the selected avatar object
  const selectedAvatar = AVATARS.find((a) => a.id === selectedAvatarId);

  if (!user) {
    // Basic check: in a real app, use a layout or middleware to protect this route
    return (
      <main className="flex items-center justify-center min-h-screen bg-gray-50">
        <p className="text-gray-500">Redirecting...</p>
      </main>
    );
  }
console.log("Selected Avatar= ",selectedAvatar);
  return (
    <div className="min-h-screen bg-black text-white">
      {/* STEP 1: Show Avatar Selection if no avatar is selected
       */}
      {!selectedAvatar ? (
        <AvatarSelection
          avatars={AVATARS}
          onSelectAvatar={setSelectedAvatarId}
        />
      ) : (
        /*
          STEP 2: Show Video/Avatar Display once an avatar is selected
        */
        <VideoDisplay
          user={user}
          avatar={selectedAvatar}
          onEndCall={() => setSelectedAvatarId(null)}
        />
      )}
    </div>
  );
}

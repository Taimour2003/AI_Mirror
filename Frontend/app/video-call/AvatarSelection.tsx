// /app/video-call/AvatarSelection.tsx
import React from 'react';
import Image from 'next/image';

interface Avatar {
  id: string;
  name: string;
  image: string;
}

interface AvatarSelectionProps {
  avatars: Avatar[];
  onSelectAvatar: (id: string) => void;
}

export default function AvatarSelection({ avatars, onSelectAvatar }: AvatarSelectionProps) {
        { console.log("Avatars= ",avatars)}
  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-8 bg-gray-900">
      <h2 className="text-4xl font-extrabold mb-10 text-transparent bg-clip-text bg-gradient-to-r from-purple-400 to-pink-600">
        Choose Your AI Assistant
      </h2>
      <p className="text-gray-300 mb-12">Select an avatar to start your AI Mirror video call.</p>
      
      <div className="flex flex-wrap justify-center gap-8">
        {avatars.map((avatar) => (
             
          <div
            key={avatar.id}
            onClick={() => onSelectAvatar(avatar.id)}
            className="cursor-pointer p-6 rounded-xl border-4 border-transparent hover:border-pink-500 transition-all duration-300 shadow-2xl backdrop-blur-sm bg-gray-800/50 w-64 text-center"
          >
            <div className="relative w-32 h-32 mx-auto mb-4 rounded-full overflow-hidden border-4 border-indigo-400">
                {/* Note: Using Next.js Image component is best practice 
                  Make sure images are inside the /public folder and properly configured. 
                */}
               
                <Image 
                    src={avatar.image} 
                    alt={avatar.name} 
                    fill 
                    style={{ objectFit: 'cover' }} 
                    className="transition-transform duration-300 hover:scale-105"
                />
               
            </div>
            <h3 className="text-xl font-semibold text-white mt-2">{avatar.name}</h3>
            <p className="text-sm text-indigo-300">Start Video Call</p>
          </div>
        ))}
      </div>
    </div>
  );
}
import React, {useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { rtdb } from '../firebase/firebaseConfig';
import { ref, update, get } from 'firebase/database';
import { ThumbsUp, Heart, Laugh, Flame } from 'lucide-react';

const reactionsMap = {
  '👍': <ThumbsUp size={16} className="text-blue-400" />,
  '❤️': <Heart size={16} className="text-red-500" />,
  '😂': <Laugh size={16} className="text-yellow-400" />,
  '🔥': <Flame size={16} className="text-orange-500" />,
};

const ChatMessage = ({ message, roomId }) => {
  const { user } = useAuth();
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const isCurrentUser = user && user.uid === message.senderUid;

  const handleAddReaction = async (emoji) => {
    if (!user) return;
    const messageReactionRef = ref(rtdb, `rooms/${roomId}/messages/${message.id}/reactions/${emoji}`);
    
    try {
      const snapshot = await get(messageReactionRef);
      const existingReactors = snapshot.val() || [];
      
      let newReactors;
      if (existingReactors.includes(user.uid)) {
        // User is removing their reaction
        newReactors = existingReactors.filter(uid => uid !== user.uid);
      } else {
        // User is adding a reaction
        newReactors = [...existingReactors, user.uid];
      }

      const updates = {};
      updates[`rooms/${roomId}/messages/${message.id}/reactions/${emoji}`] = newReactors.length > 0 ? newReactors : null; // Remove array if empty
      
      await update(ref(rtdb), updates);
      setShowReactionPicker(false);
    } catch (error) {
      console.error("Failed to add reaction:", error);
    }
  };

  return (
    <div className={`flex flex-col mb-3 group ${isCurrentUser ? 'items-end' : 'items-start'}`}>
      <div className={`relative max-w-xs md:max-w-md p-3 rounded-lg ${isCurrentUser ? 'bg-purple-600' : 'bg-gray-700'}`}>
        {!isCurrentUser && (
          <p className="text-xs font-bold text-purple-300 mb-1">{message.senderName || 'Anonymous'}</p>
        )}
        <p className="text-sm text-white break-words">{message.text}</p>
        <p className="text-xs text-gray-400 mt-1 text-right">{new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
        
        {/* Reaction Picker */}
        <div 
          className="absolute top-0 -right-8 opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
          onClick={() => setShowReactionPicker(!showReactionPicker)}
        >
          <Laugh size={18} className="text-gray-400 hover:text-yellow-400" />
        </div>
        
        {showReactionPicker && (
          <div className="absolute z-10 top-[-40px] right-0 bg-gray-800 border border-gray-600 rounded-full p-1 flex space-x-2">
            {Object.keys(reactionsMap).map(emoji => (
              <button key={emoji} onClick={() => handleAddReaction(emoji)} className="hover:scale-125 transition-transform">
                {reactionsMap[emoji]}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Display Reactions */}
      {message.reactions && Object.keys(message.reactions).length > 0 && (
        <div className="flex space-x-1 mt-1">
          {Object.entries(message.reactions).map(([emoji, uids]) => (
            uids && uids.length > 0 && (
              <div key={emoji} className="flex items-center bg-gray-700/50 rounded-full px-2 py-0.5">
                {reactionsMap[emoji]}
                <span className="text-xs text-gray-300 ml-1">{uids.length}</span>
              </div>
            )
          ))}
        </div>
      )}
    </div>
  );
};

export default ChatMessage;
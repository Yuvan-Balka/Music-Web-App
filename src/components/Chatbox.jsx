import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { rtdb } from '../firebase/firebaseConfig';
import { ref, push, set, serverTimestamp } from 'firebase/database';
import ChatMessage from './ChatMessage';
import { Send } from 'lucide-react';
import { motion } from 'framer-motion';

const Chatbox = ({ roomId, messages }) => {
  const { user } = useAuth();
  const [newMessage, setNewMessage] = useState('');
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (newMessage.trim() === '' || !user || !roomId) return;

    const messagesRef = ref(rtdb, `rooms/${roomId}/messages`);
    const newMessageRef = push(messagesRef);

    try {
      await set(newMessageRef, {
        text: newMessage,
        senderUid: user.uid,
        senderName: user.displayName || 'Anonymous',
        timestamp: serverTimestamp(),
      });
      setNewMessage('');
    } catch (error) {
      console.error("Failed to send message:", error);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, x: 50 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5 }}
      className="h-full flex flex-col bg-gray-900/80 backdrop-blur-md rounded-lg shadow-lg border border-gray-700/50"
    >
      <h3 className="text-lg font-semibold text-purple-300 p-4 border-b border-gray-700/50">
        Live Chat
      </h3>
      <div className="flex-grow p-4 overflow-y-auto">
        {messages.length > 0 ? (
          messages.map(msg => <ChatMessage key={msg.id} message={msg} roomId={roomId} />)
        ) : (
          <p className="text-center text-sm text-gray-500">No messages yet. Say hi!</p>
        )}
        <div ref={messagesEndRef} />
      </div>
      <form onSubmit={handleSendMessage} className="p-4 border-t border-gray-700/50 flex items-center">
        <input
          type="text"
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          placeholder="Type your message..."
          className="flex-grow p-2 rounded-l bg-gray-800 text-gray-200 border border-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-500"
          disabled={!user}
        />
        <button type="submit" className="bg-purple-600 text-white p-2 rounded-r hover:bg-purple-700" disabled={!user || newMessage.trim() === ''}>
          <Send size={20} />
        </button>
      </form>
    </motion.div>
  );
};

export default Chatbox;
import React, { useContext, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Waves } from 'lucide-react';
import { AudioContext } from '../context/AudioContext.js';
import { NotificationContext } from '../context/NotificationContext.js';
import { db } from '../firebase/firebaseConfig.js';
import { collection, getDocs, query, where } from 'firebase/firestore';

const AmbientMixer = () => {
  const { 
    ambientVolume, 
    setAmbientVolume, 
    activeAmbientSound, 
    setActiveAmbientSound,
    isMixerCollapsed,
    setIsMixerCollapsed 
  } = useContext(AudioContext);
  
  const { showError } = useContext(NotificationContext);
  
  const [ambientSounds, setAmbientSounds] = useState([]);
  const [filteredSounds, setFilteredSounds] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const fetchAmbientSounds = async () => {
      try {
        const q = query(collection(db, 'songs'), where('type', '==', 'ambient'));
        const querySnapshot = await getDocs(q);
        const sounds = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        setAmbientSounds(sounds);
        setFilteredSounds(sounds);
      } catch (err) {
        showError('Failed to load ambient sounds: ' + err.message);
      }
    };
    fetchAmbientSounds();
  }, [showError]);

  useEffect(() => {
    if (searchQuery) {
      setFilteredSounds(ambientSounds.filter(sound =>
        sound.title.toLowerCase().includes(searchQuery.toLowerCase())
      ));
    } else {
      setFilteredSounds(ambientSounds);
    }
  }, [searchQuery, ambientSounds]);

  // --- UPDATED LOGIC TO AUTO-COLLAPSE ---
  const handleSelectSound = (sound) => {
    if (activeAmbientSound?.id === sound.id) {
      setActiveAmbientSound(null);
    } else {
      setActiveAmbientSound(sound);
      setIsMixerCollapsed(true); // This is the key change
    }
  };

  return (
    <div className="absolute top-20 right-4 font-sans z-50">
      <AnimatePresence mode="wait">
        {isMixerCollapsed ? (
          // --- THE COLLAPSED "HANDLE" VIEW ---
          <motion.div
            key="handle"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.2 }}
            onClick={() => setIsMixerCollapsed(false)}
            className="w-14 h-14 bg-gray-900/80 backdrop-blur-md rounded-full shadow-lg border border-gray-700/50 flex items-center justify-center cursor-pointer hover:bg-purple-500/30 transition-colors"
          >
            <Waves className="text-purple-300" size={28} />
          </motion.div>
        ) : (
          // --- THE FULL MIXER PANEL VIEW ---
          <motion.div
            key="mixer"
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.2 }}
            className="w-72 bg-gray-900/80 backdrop-blur-md rounded-lg shadow-lg border border-gray-700/50 p-4"
          >
            <h2 className="text-lg font-semibold text-purple-300 mb-3">Ambient Mixer</h2>
            <input
              type="text"
              placeholder="Search effects..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-gray-800 text-white rounded p-2 mb-3 text-sm focus:ring-2 focus:ring-purple-400 outline-none"
            />
            <div className="max-h-40 overflow-y-auto mb-4 pr-2">
              {filteredSounds.length > 0 ? (
                filteredSounds.map((sound) => (
                  <button
                    key={sound.id}
                    onClick={() => handleSelectSound(sound)}
                    className={`w-full text-left p-2 rounded text-sm transition-colors ${
                      activeAmbientSound?.id === sound.id ? 'bg-purple-500 text-white' : 'hover:bg-gray-700'
                    }`}
                  >
                    {sound.title}
                  </button>
                ))
              ) : (
                <p className="text-sm text-gray-400">No sounds found.</p>
              )}
            </div>
            <label className="block text-sm font-medium text-gray-300 mb-2">Volume</label>
            <input
              type="range" min="0" max="1" step="0.01" value={ambientVolume}
              onChange={(e) => setAmbientVolume(parseFloat(e.target.value))}
              className="w-full h-1 bg-gray-600 rounded-full cursor-pointer appearance-none
                [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-purple-400 [&::-webkit-slider-thumb]:rounded-full"
              style={{ background: `linear-gradient(to right, #a855f7 ${ambientVolume * 100}%, #4b5563 ${ambientVolume * 100}%)` }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default AmbientMixer;
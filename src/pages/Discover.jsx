import React, { useState, useEffect, useContext } from 'react';
import { db } from '../firebase/firebaseConfig.js';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { NotificationContext } from '../context/NotificationContext.js';
import Fuse from 'fuse.js';
import SongCard from '../components/SongCard.jsx';
import { motion } from 'framer-motion';

const Discover = () => {
  const { showError } = useContext(NotificationContext);
  const [songs, setSongs] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSongs = async () => {
      try {
        // This query now exclusively fetches songs.
        const q = query(collection(db, 'songs'), where('type', '==', 'song'));
        const querySnapshot = await getDocs(q);
        const songsData = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        
        // --- REMOVED --- The fallback logic that fetched all items is now gone.

        setSongs(songsData);
        setSearchResults(songsData);
        setLoading(false);
      } catch (err) {
        showError('Failed to load songs: ' + err.message);
        setLoading(false);
      }
    };
    fetchSongs();
  }, [showError]);

  useEffect(() => {
    if (searchQuery) {
      const fuse = new Fuse(songs, { keys: ['title', 'artist'], threshold: 0.3 });
      const results = fuse.search(searchQuery).map((result) => result.item);
      setSearchResults(results);
    } else {
      setSearchResults(songs);
    }
  }, [searchQuery, songs]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ animation: 'fade-in' }}
      className="container mx-auto p-4 bg-gradient-to-b from-gray-900 to-gray-800 text-white font-sans"
    >
      <h1 className="text-3xl font-bold text-purple-300 mb-6">Discover</h1>
      {loading && <div className="text-gray-400">Loading songs...</div>}
      {!loading && searchResults.length === 0 && (
        <div className="text-gray-400">No songs found.</div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {searchResults.map((song) => (
          <SongCard key={song.id} song={song} />
        ))}
      </div>
    </motion.div>
  );
};

export default Discover;
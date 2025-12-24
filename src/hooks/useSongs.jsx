import { useState, useEffect } from 'react';
import { db } from '../firebase/firebaseConfig.js';
import { collection, getDocs, query, where } from 'firebase/firestore';

const useSongs = (type = 'song') => {
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchSongs = async () => {
      try {
        const q = query(collection(db, 'songs'), where('type', '==', type));
        const querySnapshot = await getDocs(q);
        const songsData = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        setSongs(songsData);
        setLoading(false);
      } catch (err) {
        setError('Failed to load songs: ' + err.message);
        setLoading(false);
      }
    };
    fetchSongs();
  }, [type]);

  return { songs, loading, error };
};

export default useSongs;
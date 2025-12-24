import React, { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import { db } from '../firebase/firebaseConfig.js';
import { collection, addDoc, onSnapshot } from 'firebase/firestore';
import axios from 'axios';
import { motion } from 'framer-motion';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:5000';

const AdminPanel = () => {
  const { user, role, loading: authLoading } = useContext(AuthContext);
  const [songs, setSongs] = useState([]);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [audioFile, setAudioFile] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [editingSong, setEditingSong] = useState(null);

  // --- NEW --- State to manage the type of upload
  const [uploadType, setUploadType] = useState('song');

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'songs'), (snapshot) => {
      const songData = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      setSongs(songData);
    }, (err) => {
      setError('Failed to load songs: ' + err.message);
    });
    return () => unsubscribe();
  }, []);

  const handleFileUpload = async (file, resourceType) => {
    if (!file) return null;
    try {
      const response = await axios.post(`${BACKEND_URL}/upload?resource_type=${resourceType}`, file, {
        headers: { 'Content-Type': 'application/octet-stream' },
      });
      return response.data;
    } catch (err) {
      throw new Error(`Failed to upload ${resourceType}: ${err.message}`);
    }
  };
  
  // --- MODIFIED --- Renamed function to handle both upload types
  const handleUpload = async () => {
    if (!user || role !== 'admin') {
      setError('Unauthorized: Only admins can upload content.');
      return;
    }
    setLoading(true);
    setError(null);
    
    try {
      if (uploadType === 'song') {
        // --- Logic for uploading a SONG ---
        if (!title || !artist || !audioFile || !coverFile) {
          throw new Error('For songs, all fields are required.');
        }
        const audioResult = await handleFileUpload(audioFile, 'video');
        const coverResult = await handleFileUpload(coverFile, 'image');
        await addDoc(collection(db, 'songs'), {
          title,
          artist,
          audioUrl: audioResult.secure_url,
          coverUrl: coverResult.secure_url,
          audioPublicId: audioResult.public_id,
          coverPublicId: coverResult.public_id,
          type: 'song', // Set type to 'song'
          createdAt: Date.now(),
        });

      } else if (uploadType === 'ambient') {
        // --- Logic for uploading an AMBIENT SOUND ---
        if (!title || !audioFile) {
          throw new Error('For ambient sounds, a name and audio file are required.');
        }
        const audioResult = await handleFileUpload(audioFile, 'video');
        await addDoc(collection(db, 'songs'), {
          title, // Using 'title' field for the effect name
          artist: null, // No artist for ambient sounds
          audioUrl: audioResult.secure_url,
          coverUrl: null, // No cover for ambient sounds
          audioPublicId: audioResult.public_id,
          coverPublicId: null,
          type: 'ambient', // Set type to 'ambient'
          createdAt: Date.now(),
        });
      }

      // Reset form
      setTitle('');
      setArtist('');
      setAudioFile(null);
      setCoverFile(null);

    } catch (err) {
      setError(`Failed to upload: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateSong = async () => {
    // ... (Your existing update and delete logic remains unchanged)
    if (!user || role !== 'admin' || !editingSong) return;
    setLoading(true);
    try {
      let audioResult = audioFile ? await handleFileUpload(audioFile, 'video') : null;
      let coverResult = coverFile ? await handleFileUpload(coverFile, 'image') : null;
      
      const updateData = {
        songId: editingSong.id,
        title,
        artist: editingSong.type === 'song' ? artist : null,
        audioUrl: audioResult ? audioResult.secure_url : editingSong.audioUrl,
        coverUrl: coverResult ? coverResult.secure_url : editingSong.coverUrl,
        audioPublicId: audioResult ? audioResult.public_id : editingSong.audioPublicId,
        coverPublicId: coverResult ? coverResult.public_id : editingSong.coverPublicId,
        userUid: user.uid,
      };

      await axios.post(`${BACKEND_URL}/update-song`, updateData);
      
      setTitle('');
      setArtist('');
      setAudioFile(null);
      setCoverFile(null);
      setEditingSong(null);
      setError(null);
    } catch (err) {
      setError('Failed to update: ' + err.message);
    } finally {
      setLoading(false);
    }
  };
  
  const handleDeleteSong = async (songId) => {
    // ... (This function remains unchanged)
    if (!user || role !== 'admin') return;
    setLoading(true);
    try {
      await axios.post(`${BACKEND_URL}/delete-song`, { songId, userUid: user.uid });
      setError(null);
    } catch (err) {
      setError('Failed to delete: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEditSong = (song) => {
    setEditingSong(song);
    setTitle(song.title);
    setArtist(song.artist || '');
    setAudioFile(null);
    setCoverFile(null);
  };

  if (authLoading) return <div className="container mx-auto p-4 text-center">Loading...</div>;
  if (!user || role !== 'admin') return <div className="container mx-auto p-4 text-center text-white">Unauthorized: Admins only.</div>;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="container mx-auto p-4 text-white"
    >
      <h1 className="text-3xl font-bold mb-6">Admin Panel</h1>
      {error && <p className="text-red-500 mb-4">{error}</p>}
      
      {/* --- MODIFIED --- Main Upload/Update Form */}
      <div className="bg-gray-700 rounded-lg p-4 shadow-md mb-6">
        <h2 className="text-xl font-semibold mb-4">
          {editingSong ? `Update ${editingSong.type}` : `Add New Content`}
        </h2>

        {/* --- NEW --- Radio buttons to select upload type (only for new uploads) */}
        {!editingSong && (
          <div className="mb-4">
            <label className="block text-white mb-2">Select Upload Type:</label>
            <div className="flex space-x-4">
              <label className="flex items-center cursor-pointer">
                <input type="radio" value="song" checked={uploadType === 'song'} onChange={() => setUploadType('song')} className="mr-2 accent-purple-500" /> Song
              </label>
              <label className="flex items-center cursor-pointer">
                <input type="radio" value="ambient" checked={uploadType === 'ambient'} onChange={() => setUploadType('ambient')} className="mr-2 accent-purple-500" /> Ambient Sound
              </label>
            </div>
          </div>
        )}
        
        <input type="text" placeholder={uploadType === 'song' ? "Song Title" : "Effect Name"} value={title} onChange={(e) => setTitle(e.target.value)} className="w-full mb-2" />
        
        {/* --- MODIFIED --- Conditionally show Artist and Cover fields */}
        {(uploadType === 'song' || editingSong?.type === 'song') && (
          <>
            <input type="text" placeholder="Artist" value={artist} onChange={(e) => setArtist(e.target.value)} className="w-full mb-2" />
            <label className="text-xs text-gray-400 block mb-1">Cover Image</label>
            <input type="file" accept="image/*" onChange={(e) => setCoverFile(e.target.files[0])} className="w-full mb-2" />
          </>
        )}

        <label className="text-xs text-gray-400 block mb-1">Audio File</label>
        <input type="file" accept="audio/*" onChange={(e) => setAudioFile(e.target.files[0])} className="w-full mb-2" />

        <button onClick={editingSong ? handleUpdateSong : handleUpload} disabled={loading} className="btn-primary w-full mt-2">
          {loading ? 'Processing...' : editingSong ? 'Update' : 'Upload'}
        </button>
        {editingSong && (
          <button onClick={() => { setEditingSong(null); setTitle(''); setArtist(''); }} className="btn-danger w-full mt-2">Cancel Edit</button>
        )}
      </div>

      {/* Song List (remains unchanged) */}
      <div className="bg-gray-700 rounded-lg p-4 shadow-md">
        <h2 className="text-xl font-semibold mb-4">Uploaded Content</h2>
        <ul>
          {songs.map((song) => (
            <li key={song.id} className="flex justify-between items-center p-2 bg-gray-800 rounded mb-2">
              <div>
                <span>{song.title} {song.artist && `by ${song.artist}`}</span>
                <span className="text-xs ml-2 px-2 py-1 rounded-full bg-purple-800">{song.type || 'song'}</span>
              </div>
              <div>
                <button onClick={() => handleEditSong(song)} className="btn-primary mr-2">Edit</button>
                <button onClick={() => handleDeleteSong(song.id)} className="btn-danger">Delete</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  );
};

export default AdminPanel;
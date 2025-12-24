import React, { useContext, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext.js';
import { NotificationContext } from '../context/NotificationContext.js';
import { db } from '../firebase/firebaseConfig.js';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { motion } from 'framer-motion';
import SongCard from '../components/SongCard.jsx';
import { ArrowLeft, Trash2 } from 'lucide-react';
import Spinner from '../components/Spinner.jsx';

const PlaylistDetail = () => {
    const { id } = useParams();
    const { user } = useContext(AuthContext);
    const { showError, showSuccess } = useContext(NotificationContext);
    const navigate = useNavigate();
    const [playlist, setPlaylist] = useState(null);
    const [songs, setSongs] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user) {
            showError("Please log in to view your playlists.");
            navigate('/login');
            return;
        }

        const fetchPlaylist = async () => {
            setLoading(true);
            setPlaylist(null); setSongs([]);
            let playlistRef = null;

            try {
                playlistRef = doc(db, 'users', user.uid, 'playlists', id);
                console.log(`PlaylistDetail: Fetching user path: ${playlistRef.path}`);
                const playlistDoc = await getDoc(playlistRef);

                if (playlistDoc.exists()) {
                    console.log("PlaylistDetail: Found in user subcollection.");
                    const playlistData = { id: playlistDoc.id, ...playlistDoc.data(), ref: playlistRef };
                    console.log("PlaylistDetail: Raw Fetched Data:", JSON.parse(JSON.stringify(playlistData)));

                    // Ensure userId default if missing
                    // Although we simplify the auth check later, having this helps keep state consistent if userId IS present
                    playlistData.userId = playlistData.userId || user.uid;

                    setPlaylist(playlistData);
                    console.log("PlaylistDetail: Set playlist state with userId:", playlistData.userId);

                    // Fetch songs...
                    const songIds = Array.isArray(playlistData.songs) ? playlistData.songs : [];
                    if (songIds.length > 0) {
                         const songPromises = songIds.map(async (songId) => {
                             try {
                                 const songRef = doc(db, 'songs', songId);
                                 const songDoc = await getDoc(songRef);
                                 return songDoc.exists() ? { id: songDoc.id, ...songDoc.data() } : null;
                             } catch (songErr) { console.error(`Error fetching song ${songId}:`, songErr); return null; }
                         });
                         const songData = (await Promise.all(songPromises)).filter(Boolean);
                         setSongs(songData);
                    } else { setSongs([]); }

                } else {
                    console.error('PlaylistDetail: Playlist not found at user path.');
                    showError('Playlist not found.'); navigate('/playlists'); return;
                }
            } catch (err) {
                 console.error('PlaylistDetail: Firestore Error during fetch:', err.code, err.message);
                 showError('Failed to load playlist: ' + err.message); navigate('/playlists');
            } finally { setLoading(false); }
        };
        fetchPlaylist();
    }, [id, navigate, showError, user]);

    // --- UPDATED: Simplified Auth Check ---
    const handleRemoveSong = async (songId) => {
        console.log("handleRemoveSong triggered for songId:", songId);
        console.log("Current user UID:", user?.uid);
        console.log("Current playlist state (before check):", playlist);

        // If user is logged in AND the playlist state exists (meaning it loaded via their user path), allow removal.
        if (!user || !playlist) {
             console.error("Authorization check failed (Simplified):", { user: !!user, playlist: !!playlist });
             return showError('Unauthorized or playlist not loaded.'); // Updated error message
        }

        console.log("Authorization check passed (Simplified). Proceeding with delete for playlist ref:", playlist.ref.path);

        try {
             const currentSongs = Array.isArray(playlist.songs) ? playlist.songs : [];
            const updatedSongs = currentSongs.filter((sId) => sId !== songId);
            await updateDoc(playlist.ref, { songs: updatedSongs });
             setPlaylist(prev => ({ ...prev, songs: updatedSongs }));
            showSuccess('Song removed.');
             setSongs(prevSongs => prevSongs.filter(song => song.id !== songId));
        } catch (err) {
            console.error("Error removing song:", err);
            showError('Failed to remove song: ' + err.message);
        }
    };
    // --- End Update ---

    const isOwner = !!playlist; // Simplified owner check

    if (loading) { return <div className="container mx-auto p-4 text-center"><Spinner /></div>; }
    if (!playlist) { return null; }

    return (
        <motion.div
             initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}
             className="container mx-auto p-4 bg-gradient-to-b from-gray-900 to-gray-800 text-white font-sans min-h-[calc(100vh-theme(space.16))]"
        >
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
                <div className="flex items-center">
                    <motion.button onClick={() => navigate('/playlists')} className="btn-primary mr-4 p-2 !rounded-full" title="Back to Playlists"> <ArrowLeft size={20} /> </motion.button>
                    <h1 className="text-3xl font-bold text-purple-300 truncate">{playlist.name}</h1>
                </div>
            </div>

            {/* Song List */}
            {songs.length === 0 ? ( <p className="text-gray-400 text-center mt-10">No songs in this playlist yet.</p> ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {songs.map((song) => (
                         <div key={song.id}>
                            <SongCard
                                song={song}
                                onRemove={() => handleRemoveSong(song.id)}
                            />
                        </div>
                     ))}
                </div>
            )}
        </motion.div>
    );
};

export default PlaylistDetail;
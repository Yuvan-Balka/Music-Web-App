import React, { useContext, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, X, Heart } from 'lucide-react'; // Kept Heart for like button
import { AuthContext } from '../context/AuthContext.js';
import { AudioContext } from '../context/AudioContext.js';
import { NotificationContext } from '../context/NotificationContext.js';
import { db } from '../firebase/firebaseConfig.js';
import {
    doc, getDoc, collection, query, where, getDocs, updateDoc, addDoc,
    setDoc, // For like
    deleteDoc, // For unlike
    serverTimestamp // For like timestamp
} from 'firebase/firestore';

const SongCard = ({ song, songId, onRemove }) => {
    const { user } = useContext(AuthContext);
    const { playTrack, addToQueue, roomId, isRoomHost } = useContext(AudioContext);
    const { showError, showSuccess, showInfo } = useContext(NotificationContext);
    const [songData, setSongData] = useState(null);
    const [playlists, setPlaylists] = useState([]);
    const [showPlaylistModal, setShowPlaylistModal] = useState(false);
    const [newPlaylistName, setNewPlaylistName] = useState('');
    const [isLiked, setIsLiked] = useState(false);
    const [likeLoading, setLikeLoading] = useState(false);

    // Effect to fetch song data if only ID is provided
    useEffect(() => {
        if (songId && !song) {
            const fetchSong = async () => {
                try {
                    const songRef = doc(db, 'songs', songId);
                    const songDoc = await getDoc(songRef);
                    if (songDoc.exists()) {
                        const data = songDoc.data();
                        setSongData({
                            id: songDoc.id,
                            title: data.title || 'Unknown Title',
                            artist: data.artist || 'Unknown Artist',
                            audioUrl: data.audioUrl,
                            coverUrl: data.coverUrl || data.imageUrl || '/assets/covers/default.jpg', // Prioritize coverUrl
                            audioPublicId: data.audioPublicId,
                            coverPublicId: data.coverPublicId,
                            type: data.type,
                        });
                    } else {
                        showError(`Song with ID ${songId} not found.`);
                        setSongData(null);
                    }
                } catch (err) {
                    showError(`Failed to load song ${songId}: ${err.message}`);
                    setSongData(null);
                }
            };
            fetchSong();
        } else if (song) {
            setSongData({
                ...song,
                coverUrl: song.coverUrl || song.imageUrl || '/assets/covers/default.jpg',
            });
        } else {
            setSongData(null);
        }
    }, [songId, song, showError]);

    // Effect to check if song is liked
    useEffect(() => {
        if (user && songData?.id) {
            const likedSongRef = doc(db, 'users', user.uid, 'likedSongs', songData.id);
            getDoc(likedSongRef).then((docSnap) => {
                setIsLiked(docSnap.exists());
            }).catch(err => {
                console.error("Error checking liked status:", err);
            });
        } else {
            setIsLiked(false);
        }
    }, [user, songData?.id]);

    // Effect to fetch user's playlists for the modal
    useEffect(() => {
        if (user && showPlaylistModal) {
            const fetchPlaylists = async () => {
                try {
                    const q = query(collection(db, 'users', user.uid, 'playlists'));
                    const querySnapshot = await getDocs(q);
                    const playlistData = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
                    setPlaylists(playlistData);
                } catch (err) {
                    showError('Failed to load user playlists: ' + err.message);
                }
            };
            fetchPlaylists();
        }
    }, [user, showPlaylistModal, showError]);

    // Add To Existing Playlist (Reverted: no cover logic)
    const addToPlaylist = async (playlistId) => {
        if (!user || !songData) return;
        try {
            const playlistRef = doc(db, 'users', user.uid, 'playlists', playlistId);
            const playlistDoc = await getDoc(playlistRef);
            if (!playlistDoc.exists()) return showError('Playlist not found.');

            const playlist = playlistDoc.data();
            const currentSongs = Array.isArray(playlist.songs) ? playlist.songs : [];

            if (currentSongs.includes(songData.id)) return showError('Song already in playlist.');

            // Only update songs array
            const updatedSongs = [...currentSongs, songData.id];
            await updateDoc(playlistRef, { songs: updatedSongs });

            showSuccess(`Added "${songData.title}" to "${playlist.name}"`);
            setShowPlaylistModal(false);

        } catch (err) {
            showError('Failed to add song: ' + err.message);
            console.error("Error in addToPlaylist:", err);
        }
    };

    // Create Playlist AND Add Song (Reverted: no cover, no isPublic)
    const createAndAddToPlaylist = async () => {
        if (!user || !songData || !newPlaylistName.trim()) return;
        try {
            const playlistsCollectionRef = collection(db, 'users', user.uid, 'playlists');
            const newPlaylistData = {
                name: newPlaylistName.trim(),
                userId: user.uid,
                songs: [songData.id], // Start with the current song
                createdAt: serverTimestamp(),
                // No cover, no isPublic
            };
            await addDoc(playlistsCollectionRef, newPlaylistData);
            showSuccess(`Created playlist "${newPlaylistData.name}" and added "${songData.title}"`);
            setShowPlaylistModal(false);
            setNewPlaylistName('');
        } catch (err) {
            showError('Failed to create playlist: ' + err.message);
            console.error("Error in createAndAddToPlaylist:", err);
        }
    };

    // handlePlay (unchanged)
    const handlePlay = () => {
        if (roomId && !isRoomHost) {
            showError('Only the room host can play songs.');
            return;
        }
        if (songData && songData.audioUrl) {
            const track = {
                id: songData.id,
                title: songData.title,
                artist: songData.artist,
                url: songData.audioUrl,
                coverUrl: songData.coverUrl || '/assets/covers/default.jpg'
            };
            playTrack(track);
            showSuccess(`Playing "${songData.title}"`);
        } else {
            showError('Song data or audio URL not available.');
        }
    };

    // handleAddToQueue (unchanged)
    const handleAddToQueue = () => {
        if (songData && songData.audioUrl) {
            const track = {
                id: songData.id,
                title: songData.title,
                artist: songData.artist,
                url: songData.audioUrl,
                coverUrl: songData.coverUrl || '/assets/covers/default.jpg'
            };
            addToQueue(track)
                .then(result => {
                    if (result && result.committed) {
                        showSuccess(`Added "${songData.title}" to queue`);
                    } else if (result && result.committed === false) {
                        showInfo(`"${songData.title}" is already in the queue.`);
                    } else {
                        showSuccess(`Added "${songData.title}" to queue`);
                    }
                })
                .catch(err => showError(`Failed to add song: ${err.message}`));
        } else {
            showError('Song data or audio URL not available.');
        }
    };

    // handleLikeToggle (unchanged)
    const handleLikeToggle = async () => {
        if (!user || !songData?.id || likeLoading) return;
        setLikeLoading(true);
        const likedSongRef = doc(db, 'users', user.uid, 'likedSongs', songData.id);
        try {
            if (isLiked) {
                await deleteDoc(likedSongRef);
                setIsLiked(false);
                showSuccess(`Removed "${songData.title}" from liked songs`);
            } else {
                await setDoc(likedSongRef, { likedAt: serverTimestamp() });
                setIsLiked(true);
                showSuccess(`Added "${songData.title}" to liked songs`);
            }
        } catch (err) {
            showError(`Failed to update like status: ${err.message}`);
        } finally {
            setLikeLoading(false);
        }
    };

    // Loading state display
    if (!songData) {
        return (
            <div className="relative bg-gray-900/80 backdrop-blur-md rounded-lg p-4 shadow-lg border border-gray-700/50 transition-all duration-200 font-sans h-[250px] flex items-center justify-center">
                <div className="text-gray-400 font-sans">Loading song...</div>
            </div>
        );
    }

    return (
        <>
             <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    transition={{ duration: 0.3 }}
 className="relative bg-gray-900/70 backdrop-blur-xl rounded-xl p-4 shadow-lg border border-gray-700 hover:shadow-purple-500/30 transition-all duration-300 font-sans w-full min-h-[300px] flex flex-col"

    whileHover={{ y: -5 }}
>
    {/* Like Button */}
    {user && (
        <motion.button
            onClick={handleLikeToggle}
            disabled={likeLoading}
            className={`absolute top-2 right-2 p-2 rounded-full z-10 transition-colors duration-200 
            ${isLiked ? 'bg-pink-500 text-white' : 'bg-black/60 text-gray-300 hover:text-pink-400 hover:bg-gray-700/60'}`}
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9 }}
            title={isLiked ? "Unlike Song" : "Like Song"}
        >
            <Heart size={18} fill={isLiked ? 'currentColor' : 'none'} />
        </motion.button>
    )}

    {/* Song Cover Image */}
    <img
        src={songData.coverUrl}
        alt={songData.title}
        className="w-full h-40 object-cover rounded-lg mb-3 shadow-md"
        onError={(e) => { e.target.onerror = null; e.target.src = '/assets/covers/default.jpg' }}
    />

    {/* Song Info */}
    <h3 className="text-base font-bold text-white truncate">{songData.title}</h3>
    <p className="text-sm text-gray-400 truncate mb-3">{songData.artist || 'Unknown Artist'}</p>

    {/* Action Buttons */}
    <div className="mt-auto flex flex-col space-y-2">
        <button onClick={handlePlay} className="bg-purple-600 hover:bg-purple-700 text-white text-sm py-2 rounded-lg transition">
            Play
        </button>
        <button onClick={handleAddToQueue} className="bg-gray-700 hover:bg-gray-600 text-white text-sm py-2 rounded-lg transition">
            Add to Queue
        </button>
        {user && (
            <button onClick={() => setShowPlaylistModal(true)} className="bg-gray-700 hover:bg-gray-600 text-white text-sm py-2 rounded-lg transition">
                Add to Playlist
            </button>
        )}
    </div>
</motion.div>


            {/* Playlist Modal */}
            <AnimatePresence>
                {showPlaylistModal && (
                    <motion.div
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
                    >
                        <motion.div
                            initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 50, opacity: 0 }}
                            transition={{ duration: 0.3 }}
                            className="bg-gray-800 rounded-lg p-6 max-w-md w-full mx-auto font-sans"
                        >
                            {/* Modal Header */}
                            <div className="flex justify-between items-center mb-4">
                                <h2 className="text-xl font-semibold text-purple-300">Add to Playlist</h2>
                                <button onClick={() => { setShowPlaylistModal(false); setNewPlaylistName(''); }} className="text-gray-400 hover:text-gray-300"> <X size={20} /> </button>
                            </div>
                            {/* Select Existing Playlist */}
                            <div className="mb-4 max-h-48 overflow-y-auto custom-scrollbar pr-2">
                                <h3 className="text-lg font-semibold text-gray-300 mb-2">Select Playlist</h3>
                                {playlists.length > 0 ? (
                                    <ul className="space-y-2">
                                        {playlists.map((playlist) => (
                                            <li key={playlist.id} className="p-2 bg-gray-700/50 hover:bg-gray-600 rounded cursor-pointer transition-colors duration-200" onClick={() => addToPlaylist(playlist.id)}>
                                                {playlist.name}
                                            </li>
                                        ))}
                                    </ul>
                                ) : ( <p className="text-sm text-gray-400">No playlists found.</p> )}
                            </div>
                            {/* Create New Playlist */}
                            <div className="mb-4">
                                <h3 className="text-lg font-semibold text-gray-300 mb-2">Create New Playlist</h3>
                                <input type="text" placeholder="New Playlist Name" value={newPlaylistName} onChange={(e) => setNewPlaylistName(e.target.value)} className="w-full bg-gray-800 text-white rounded p-2 border border-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-500" />
                                <motion.button onClick={createAndAddToPlaylist} className="btn-primary w-full mt-2 px-4 py-2 rounded" whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}> Create and Add </motion.button>
                            </div>
                            {/* Cancel Button */}
                            <motion.button onClick={() => { setShowPlaylistModal(false); setNewPlaylistName(''); }} className="btn-danger w-full mt-2 px-4 py-2 rounded" whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}> Cancel </motion.button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
};

export default SongCard;
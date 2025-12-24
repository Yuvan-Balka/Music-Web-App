import React, { useContext, useEffect, useState } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import { db } from '../firebase/firebaseConfig.js';
import { collection, addDoc, query, onSnapshot, serverTimestamp, orderBy } from 'firebase/firestore';
import { motion } from 'framer-motion';
import PlaylistCard from '../components/PlaylistCard.jsx';
import Spinner from '../components/Spinner.jsx';
import { NotificationContext } from '../context/NotificationContext.js';

const Playlists = () => {
    const { user, loading: authLoading } = useContext(AuthContext);
    const { showError, showSuccess } = useContext(NotificationContext);
    const [playlists, setPlaylists] = useState([]); // Renamed back
    const [newPlaylistName, setNewPlaylistName] = useState('');
    const [error, setError] = useState(null);
    const [loading, setLoading] = useState(true);
    const [createLoading, setCreateLoading] = useState(false);

    // Fetch user's playlists using onSnapshot
    useEffect(() => {
        if (authLoading || !user) {
            setLoading(false);
            setPlaylists([]);
            setError(null);
            return;
        }

        setLoading(true);
        setError(null);

        // Query the user-specific subcollection
        const playlistsCollectionRef = collection(db, 'users', user.uid, 'playlists');
        const q = query(playlistsCollectionRef, orderBy('createdAt', 'desc'));

        const unsubscribe = onSnapshot(q, (querySnapshot) => {
            const playlistData = querySnapshot.docs.map((doc) => ({
                id: doc.id,
                ...doc.data()
            }));
            setPlaylists(playlistData);
            setLoading(false);
        }, (err) => {
            console.error('Fetch playlists error:', err.message);
            setError('Failed to load your playlists: ' + err.message);
            showError('Failed to load your playlists: ' + err.message);
            setLoading(false);
        });

        return () => unsubscribe(); // Cleanup listener

    }, [user, authLoading, showError]);

    // Create a new playlist (without isPublic)
    const createPlaylist = async () => {
        if (!user) return showError('You must be logged in.');
        if (!newPlaylistName.trim()) return showError('Playlist name is required.');

        setCreateLoading(true);
        setError(null);
        try {
            const playlistsCollectionRef = collection(db, 'users', user.uid, 'playlists');
            const newPlaylistData = {
                name: newPlaylistName.trim(),
                userId: user.uid, // Still good practice to include
                songs: [],
                createdAt: serverTimestamp(),
                // No isPublic field needed now
            };
            console.log("Creating playlist with data:", newPlaylistData); // Keep log for verification
            await addDoc(playlistsCollectionRef, newPlaylistData);
            setNewPlaylistName('');
            showSuccess(`Playlist "${newPlaylistData.name}" created!`);
        } catch (err) {
            console.error('Create playlist error:', err.message, err.stack);
            setError('Failed to create playlist: ' + err.message);
            showError('Failed to create playlist: ' + err.message);
        } finally {
            setCreateLoading(false);
        }
    };

    if (authLoading) {
         return <div className="container mx-auto p-4 text-center"><Spinner /><p className="text-gray-400 mt-2">Loading user...</p></div>;
    }
     if (!user && !authLoading) {
         return <div className="container mx-auto p-4 text-center text-gray-400 font-sans">Please log in to view your playlists.</div>;
     }

    return (
        <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}
            className="container mx-auto p-4 bg-gradient-to-b from-gray-900 to-gray-800 text-white font-sans min-h-[calc(100vh-theme(space.16))]"
        >
            <h1 className="text-3xl font-bold text-purple-300 mb-6">Your Playlists</h1>
            {error && <p className="text-red-500 mb-4">{error}</p>}

            {/* Create Playlist Form */}
            <div className="bg-gray-800/50 backdrop-blur-md rounded-lg p-4 shadow-lg border border-gray-700/50 mb-8 max-w-md mx-auto">
                 <h2 className="text-xl font-semibold text-purple-300 mb-4">Create New Playlist</h2>
                 <form onSubmit={(e) => { e.preventDefault(); createPlaylist(); }} className="flex flex-col sm:flex-row gap-2">
                     <input
                         type="text"
                         placeholder="Playlist Name"
                         value={newPlaylistName}
                         onChange={(e) => setNewPlaylistName(e.target.value)}
                         className="border border-gray-600 bg-gray-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all duration-200 flex-grow"
                         aria-label="New playlist name"
                     />
                     <motion.button
                         type="submit"
                         disabled={createLoading}
                         className={`btn-primary px-5 py-2 rounded-lg ${createLoading ? 'opacity-50 cursor-not-allowed' : ''} flex-shrink-0 flex justify-center items-center h-[42px]`}
                         whileHover={{ scale: createLoading ? 1 : 1.05 }}
                         whileTap={{ scale: createLoading ? 1 : 0.95 }}
                     >
                         {createLoading ? <Spinner /> : 'Create'}
                     </motion.button>
                 </form>
            </div>

            {/* Display Playlists */}
            {loading && <div className="text-center"><Spinner /></div>}

            {!loading && playlists.length === 0 && (
                <p className="text-center text-gray-400 mt-10">No playlists found. Create one above!</p>
            )}

            {!loading && playlists.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {playlists.map((playlist) => (
                        <PlaylistCard key={playlist.id} playlist={playlist} />
                    ))}
                </div>
            )}
        </motion.div>
    );
};

export default Playlists;
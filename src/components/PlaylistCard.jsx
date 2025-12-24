import React, { useContext, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, X } from 'lucide-react';
import { AuthContext } from '../context/AuthContext.js';
import { NotificationContext } from '../context/NotificationContext.js';
import { db } from '../firebase/firebaseConfig.js';
import { doc, deleteDoc } from 'firebase/firestore';

const PlaylistCard = ({ playlist }) => {
    const { user } = useContext(AuthContext);
    const { showError, showSuccess } = useContext(NotificationContext);
    const [showConfirm, setShowConfirm] = useState(false);

    const handleDeletePlaylist = async () => {
        if (!user || !playlist?.id) {
            showError('Cannot delete playlist: Missing user or playlist ID.');
            return;
        }
        // Construct path to user's subcollection
        const playlistRef = doc(db, 'users', user.uid, 'playlists', playlist.id);
        try {
            await deleteDoc(playlistRef);
            showSuccess('Playlist deleted successfully!');
            setShowConfirm(false);
        } catch (err) {
            console.error("Firestore Delete Error:", err.code, err.message, err);
            showError('Failed to delete playlist: ' + err.message);
        }
    };

    if (!playlist) return null;

    // Check if the current user owns this playlist (assuming playlist object has userId)
    const isOwner = user && playlist.userId === user.uid;

    return (
        <>
            <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.3 }}
                className="relative bg-gray-900/80 backdrop-blur-md rounded-lg p-4 shadow-lg hover:shadow-xl border border-gray-700/50 transition-all duration-200"
                whileHover={{ y: -5 }}
            >
                <img
                    src={playlist.cover || '/assets/covers/default.jpg'} // Keep using cover field if it exists
                    alt={playlist.name || 'Playlist'}
                    className="w-full h-40 object-cover rounded-md mb-3"
                    onError={(e) => { e.target.onerror = null; e.target.src = '/assets/covers/default.jpg' }}
                />
                <h3 className="text-lg font-bold text-cyan-300 truncate">{playlist.name || 'Untitled Playlist'}</h3>
                <p className="text-sm text-gray-400 mb-3">{playlist.songs?.length || 0} songs</p>
                <div className="flex space-x-2">
                    <Link
                        to={playlist.id ? `/playlists/${playlist.id}` : '#'}
                        className={`flex-1 text-center py-2 px-4 bg-cyan-500 hover:bg-cyan-600 text-white rounded-full transition-colors duration-200 ${!playlist.id ? 'opacity-50 cursor-not-allowed' : ''}`}
                        aria-disabled={!playlist.id}
                        onClick={(e) => !playlist.id && e.preventDefault()}
                    >
                        View Playlist
                    </Link>
                    {/* Show delete button ONLY if the current user is the owner */}
                    {isOwner && (
                        <motion.button
                            onClick={() => setShowConfirm(true)}
                            className="p-2 bg-red-500 hover:bg-red-600 rounded-full transition-colors duration-200"
                            whileHover={{ scale: 1.1 }}
                            whileTap={{ scale: 0.95 }}
                            title="Delete Playlist"
                        >
                            <Trash2 size={16} />
                        </motion.button>
                    )}
                </div>
            </motion.div>

            {/* Confirmation Modal */}
            <AnimatePresence>
                {showConfirm && (
                    <motion.div /* ... modal container ... */ >
                         <motion.div /* ... modal content ... */ >
                             {/* ... modal header ... */}
                             <p className="text-gray-300 mb-6">
                                 Are you sure you want to delete "<span className="font-semibold text-cyan-300">{playlist.name || 'Untitled'}</span>"?
                             </p>
                             <div className="flex space-x-4">
                                 <motion.button onClick={() => setShowConfirm(false)} className="flex-1 py-2 px-4 bg-gray-600 hover:bg-gray-500 text-white rounded-full transition-colors duration-200 font-medium"> Cancel </motion.button>
                                 <motion.button onClick={handleDeletePlaylist} className="flex-1 py-2 px-4 bg-red-600 hover:bg-red-500 text-white rounded-full transition-colors duration-200 font-medium"> Delete </motion.button>
                             </div>
                         </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
};

export default PlaylistCard;
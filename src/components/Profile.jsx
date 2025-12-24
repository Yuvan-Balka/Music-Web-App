import React, { useContext, useState, useEffect } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import { NotificationContext } from '../context/NotificationContext.js';
import { auth, rtdb, db } from '../firebase/firebaseConfig.js'; // Added db
import { updateProfile } from 'firebase/auth';
import { ref, get, set } from 'firebase/database'; // RTDB methods for basic profile data
// --- NEW: Firestore imports for liked songs & history ---
import {
    collection, query, onSnapshot, doc, getDoc, orderBy, limit, deleteDoc, serverTimestamp
} from 'firebase/firestore';
import { motion, AnimatePresence } from 'framer-motion';
// --- NEW: Import icons, SongCard, Spinner ---
import { X, User, Mail, Heart, Clock, Trash2 } from 'lucide-react';
import SongCard from '../components/SongCard.jsx';
import Spinner from '../components/Spinner.jsx';

const HISTORY_PAGE_LIMIT = 50; // Max history items to show

const Profile = () => {
    const { user, loading: authLoading } = useContext(AuthContext);
    const { showError, showSuccess } = useContext(NotificationContext);

    // Profile Edit State
    const [displayName, setDisplayName] = useState('');
    const [email, setEmail] = useState('');
    const [showEditModal, setShowEditModal] = useState(false);
    const [editLoading, setEditLoading] = useState(false); // Renamed from 'loading'
    const [userData, setUserData] = useState(null); // RTDB user data

    // --- NEW: State for tabs, liked songs, history ---
    const [activeTab, setActiveTab] = useState('profile'); // 'profile', 'liked', 'history'
    const [likedSongs, setLikedSongs] = useState([]);
    const [historyItems, setHistoryItems] = useState([]); // Will store { historyDocId, songData }
    const [likedLoading, setLikedLoading] = useState(true);
    const [historyLoading, setHistoryLoading] = useState(true);
    // ---------------------------------------------------

    // Effect to fetch basic profile data from RTDB
    useEffect(() => {
        if (user) {
            setDisplayName(user.displayName || '');
            setEmail(user.email || '');
            const userRefRTDB = ref(rtdb, `users/${user.uid}`);
            get(userRefRTDB).then((snapshot) => {
                if (snapshot.exists()) {
                    setUserData(snapshot.val());
                } else {
                    // Initialize if doesn't exist (optional)
                    set(userRefRTDB, {
                         displayName: user.displayName || 'Anonymous',
                         email: user.email,
                         role: 'user',
                     }).then(() => setUserData({ displayName: user.displayName || 'Anonymous', email: user.email, role: 'user' }));
                }
            }).catch(err => showError('Failed to load user data: ' + err.message));
        }
    }, [user, showError]);

    // --- NEW: Effect to fetch Liked Songs ---
    useEffect(() => {
        if (!user) {
            setLikedLoading(false);
            setLikedSongs([]);
            return;
        }
        setLikedLoading(true);
        const likedSongsRef = collection(db, 'users', user.uid, 'likedSongs');
        const q = query(likedSongsRef, orderBy('likedAt', 'desc'));

        const unsubscribe = onSnapshot(q, async (snapshot) => {
            const likedSongIds = snapshot.docs.map(doc => doc.id);
            const songDetailPromises = likedSongIds.map(async (songId) => {
                try {
                    const songRef = doc(db, 'songs', songId);
                    const songDoc = await getDoc(songRef);
                    return songDoc.exists() ? { id: songDoc.id, ...songDoc.data() } : null;
                } catch (songErr) { console.error(`Error fetching liked song ${songId}:`, songErr); return null; }
            });
            try {
                const songDetails = (await Promise.all(songDetailPromises)).filter(song => song !== null);
                setLikedSongs(songDetails);
            } catch (err) { showError("Error fetching liked song details: " + err.message); }
             finally { setLikedLoading(false); }
        }, (error) => {
            showError("Failed to load liked songs: " + error.message);
            setLikedLoading(false);
        });
        return () => unsubscribe();
    }, [user, showError]);
    // ------------------------------------

    // --- NEW: Effect to fetch History ---
    useEffect(() => {
        if (!user) {
            setHistoryLoading(false);
            setHistoryItems([]);
            return;
        }
        setHistoryLoading(true);
        const historyRef = collection(db, 'users', user.uid, 'history');
        const q = query(historyRef, orderBy('playedAt', 'desc'), limit(HISTORY_PAGE_LIMIT));

        const unsubscribe = onSnapshot(q, async (snapshot) => {
             // Get history docs (contains songId, playedAt, AND the history doc ID)
            const historyDocsData = snapshot.docs.map(doc => ({ historyDocId: doc.id, ...doc.data() }));
            const uniqueSongIds = [...new Set(historyDocsData.map(item => item.songId))];

            const songDetailPromises = uniqueSongIds.map(async (songId) => {
                try {
                    const songRef = doc(db, 'songs', songId);
                    const songDoc = await getDoc(songRef);
                    return songDoc.exists() ? { id: songDoc.id, ...songDoc.data() } : null;
                } catch (songErr) { console.error(`Error fetching history song ${songId}:`, songErr); return null; }
            });
            try {
                const songDetailsArray = (await Promise.all(songDetailPromises)).filter(song => song !== null);
                const songDetailsMap = new Map(songDetailsArray.map(song => [song.id, song]));

                 // Map history docs to include full song data AND the historyDocId
                const populatedHistory = historyDocsData
                    .map(historyItem => {
                        const songData = songDetailsMap.get(historyItem.songId);
                        return songData ? { historyDocId: historyItem.historyDocId, songData } : null;
                    })
                    .filter(item => item !== null); // Filter out items where song data couldn't be found

                setHistoryItems(populatedHistory);
            } catch (err) { showError("Error processing history details: " + err.message); }
             finally { setHistoryLoading(false); }
        }, (error) => {
            showError("Failed to load history: " + error.message);
            setHistoryLoading(false);
        });
        return () => unsubscribe();
    }, [user, showError]);
    // ---------------------------------

    // Handle Profile Update (Modal) - unchanged
    const handleUpdateProfile = async (e) => {
        e.preventDefault();
        if (!user) return showError('You must be logged in.');
        setEditLoading(true);
        try {
            const updatesRTDB = {};
            if (displayName !== user.displayName) {
                await updateProfile(auth.currentUser, { displayName });
                updatesRTDB.displayName = displayName;
            }
            if (Object.keys(updatesRTDB).length > 0) {
                const userRefRTDB = ref(rtdb, `users/${user.uid}`);
                await set(userRefRTDB, { ...userData, ...updatesRTDB }); // Use set or update as appropriate
                setUserData(prev => ({...prev, ...updatesRTDB})); // Update local RTDB state
                showSuccess('Profile updated successfully!');
            } else {
                showSuccess('No changes to update.');
            }
            setShowEditModal(false);
        } catch (err) {
            showError('Failed to update profile: ' + err.message);
        } finally {
            setEditLoading(false);
        }
    };

    // --- NEW: Function to delete history item ---
    const handleDeleteFromHistory = async (historyDocId) => {
        if (!user || !historyDocId) return;
        const historyDocRef = doc(db, 'users', user.uid, 'history', historyDocId);
        try {
            await deleteDoc(historyDocRef);
            showSuccess("Removed item from history");
            // UI will update automatically via onSnapshot listener
        } catch (err) {
            showError("Failed to remove from history: " + err.message);
        }
    };
    // -------------------------------------------

    if (authLoading) {
        return <div className="container mx-auto p-4 text-center"><Spinner /></div>;
    }

    if (!user) {
        return <div className="container mx-auto p-4 text-center text-gray-400 font-sans">Please log in to view your profile.</div>;
    }

    // Function to render content based on active tab
    const renderTabContent = () => {
        switch (activeTab) {
            case 'liked':
                return (
                    <div className="mt-6">
                        {likedLoading && <div className="text-center"><Spinner /></div>}
                        {!likedLoading && likedSongs.length === 0 && <p className="text-gray-400 text-center">No liked songs yet.</p>}
                        {!likedLoading && likedSongs.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                                {likedSongs.map((song) => <SongCard key={song.id} song={song} />)}
                            </div>
                        )}
                    </div>
                );
            case 'history':
                return (
                    <div className="mt-6">
                        {historyLoading && <div className="text-center"><Spinner /></div>}
                        {!historyLoading && historyItems.length === 0 && <p className="text-gray-400 text-center">No listening history yet.</p>}
                        {!historyLoading && historyItems.length > 0 && (
                            <ul className="space-y-3">
                                {historyItems.map((item) => (
                                    <li key={item.historyDocId} className="flex items-center justify-between bg-gray-800/50 p-3 rounded-lg group">
                                        <div className="flex items-center space-x-3 overflow-hidden">
                                             <img
                                                 src={item.songData.coverUrl || '/assets/covers/default.jpg'}
                                                 alt={item.songData.title}
                                                 className="w-12 h-12 rounded object-cover flex-shrink-0"
                                                 onError={(e) => { e.target.onerror = null; e.target.src='/assets/covers/default.jpg' }}
                                             />
                                             <div className="overflow-hidden">
                                                <p className="text-sm font-medium text-purple-300 truncate">{item.songData.title}</p>
                                                <p className="text-xs text-gray-400 truncate">{item.songData.artist || 'Unknown Artist'}</p>
                                             </div>
                                        </div>
                                        <motion.button
                                            onClick={() => handleDeleteFromHistory(item.historyDocId)}
                                            className="ml-4 p-1.5 text-gray-500 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                            whileHover={{ scale: 1.1 }}
                                            whileTap={{ scale: 0.9 }}
                                            title="Remove from history"
                                        >
                                            <Trash2 size={16} />
                                        </motion.button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                );
            case 'profile':
            default:
                return (
                     <div className="mt-6 bg-gray-800/50 backdrop-blur-md rounded-lg p-6 shadow-lg border border-gray-700/50 max-w-md mx-auto">
                        <div className="flex items-center mb-4">
                            <User size={24} className="text-purple-300 mr-2" />
                            <h2 className="text-xl font-semibold text-purple-300">{user.displayName || 'Anonymous'}</h2>
                        </div>
                        <p className="text-gray-300 mb-2 flex items-center">
                            <Mail size={18} className="mr-2" /> {user.email}
                        </p>
                        <p className="text-gray-300 mb-4">
                            Role: <span className="font-semibold capitalize">{userData?.role || 'User'}</span>
                        </p>
                        <motion.button
                            onClick={() => setShowEditModal(true)}
                            className="btn-primary w-full"
                            whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}
                        >
                            Edit Display Name
                        </motion.button>
                    </div>
                );
        }
    };

    return (
        <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}
            className="container mx-auto p-4 bg-gradient-to-b from-gray-900 to-gray-800 text-white font-sans min-h-[calc(100vh-theme(space.16))]"
        >
            <h1 className="text-3xl font-bold text-purple-300 mb-6">Profile</h1>

             {/* --- NEW: Tab Navigation --- */}
            <div className="mb-6 flex space-x-1 border-b border-gray-700">
                <button
                    onClick={() => setActiveTab('profile')}
                    className={`py-2 px-4 text-sm font-medium transition-colors duration-200 ${activeTab === 'profile' ? 'border-b-2 border-purple-400 text-purple-300' : 'text-gray-400 hover:text-gray-200'}`}
                >
                    <User size={16} className="inline mr-1 mb-0.5"/> Profile Info
                </button>
                <button
                    onClick={() => setActiveTab('liked')}
                    className={`py-2 px-4 text-sm font-medium transition-colors duration-200 ${activeTab === 'liked' ? 'border-b-2 border-purple-400 text-purple-300' : 'text-gray-400 hover:text-gray-200'}`}
                >
                    <Heart size={16} className="inline mr-1 mb-0.5"/> Liked Songs ({likedLoading ? '...' : likedSongs.length})
                </button>
                <button
                    onClick={() => setActiveTab('history')}
                    className={`py-2 px-4 text-sm font-medium transition-colors duration-200 ${activeTab === 'history' ? 'border-b-2 border-purple-400 text-purple-300' : 'text-gray-400 hover:text-gray-200'}`}
                >
                   <Clock size={16} className="inline mr-1 mb-0.5"/> History
                </button>
            </div>
            {/* ------------------------- */}

            {/* Render selected tab content */}
            {renderTabContent()}

            {/* Edit Profile Modal (mostly unchanged) */}
            <AnimatePresence>
                {showEditModal && (
                    <motion.div
                        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" // Added backdrop blur
                    >
                        <motion.div
                            initial={{ scale: 0.9, opacity: 0 }} // Changed animation
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            transition={{ duration: 0.2, ease: "easeOut" }} // Faster transition
                            className="bg-gray-800 rounded-lg p-6 max-w-md w-full mx-auto font-sans shadow-xl border border-gray-700/50" // Added border/shadow
                        >
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="text-xl font-semibold text-purple-300">Edit Profile</h3>
                                <button onClick={() => setShowEditModal(false)} className="text-gray-400 hover:text-gray-200 p-1 rounded-full hover:bg-gray-700">
                                    <X size={20} />
                                </button>
                            </div>
                            <form onSubmit={handleUpdateProfile}>
                                <div className="mb-4">
                                    <label className="block text-sm font-medium text-gray-300 mb-1 flex items-center">
                                        <User size={16} className="mr-1" /> Display Name
                                    </label>
                                    <input
                                        type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)}
                                        className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-white focus:ring-purple-500 focus:border-purple-500 focus:outline-none" // Updated input style
                                        placeholder="Enter your display name"
                                    />
                                </div>
                                <div className="mb-6"> {/* Increased bottom margin */}
                                    <label className="block text-sm font-medium text-gray-300 mb-1 flex items-center">
                                        <Mail size={16} className="mr-1" /> Email
                                    </label>
                                    <input
                                        type="email" value={email} readOnly
                                        className="w-full bg-gray-700 border border-gray-600 rounded px-3 py-2 text-gray-400 cursor-not-allowed" // Updated input style
                                        placeholder="Email (read-only)"
                                    />
                                </div>
                                <div className="flex space-x-4">
                                    <motion.button type="submit" disabled={editLoading} className={`btn-primary flex-1 ${editLoading ? 'opacity-50 cursor-not-allowed' : ''}`} whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                                        {editLoading ? 'Updating...' : 'Update Profile'}
                                    </motion.button>
                                    <motion.button type="button" onClick={() => setShowEditModal(false)} className="btn-danger flex-1" whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>
                                        Cancel
                                    </motion.button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
};

export default Profile;
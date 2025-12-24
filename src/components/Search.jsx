import React, { useState, useEffect, useContext } from 'react';
import { db } from '../firebase/firebaseConfig.js';
// --- Removed collectionGroup ---
import { collection, getDocs, query, where } from 'firebase/firestore';
import { NotificationContext } from '../context/NotificationContext.js';
import Fuse from 'fuse.js';
import SongCard from '../components/SongCard.jsx';
// --- Removed PlaylistCard ---
import { motion } from 'framer-motion';
import Spinner from '../components/Spinner.jsx';
import useDebounce from '../hooks/useDebounce.jsx';

const Search = () => {
    const { showError } = useContext(NotificationContext);
    const [songs, setSongs] = useState([]);
    // --- Removed playlists state ---
    const [searchQuery, setSearchQuery] = useState('');
    const [songResults, setSongResults] = useState([]);
    // --- Removed playlistResults state ---
    const [loading, setLoading] = useState(true);
    const debouncedSearchQuery = useDebounce(searchQuery, 300);

    // Fetch initial songs data
    useEffect(() => {
        let isMounted = true;
        const fetchData = async () => {
            setLoading(true);
            try {
                // Fetch songs (type 'song')
                const songsQuery = query(collection(db, 'songs'), where('type', '==', 'song'));
                const songsSnapshot = await getDocs(songsQuery);
                const songsData = songsSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
                if (isMounted) setSongs(songsData);

                // --- REMOVED Playlist Fetch Logic ---

            } catch (err) {
                 console.error("Search fetch error:", err);
                 if(isMounted) showError('Failed to load songs for search: ' + err.message);
            } finally {
                if (isMounted) setLoading(false);
            }
        };
        fetchData();
        return () => { isMounted = false; };
    }, [showError]);

    // Setup Fuse.js instances
    const songFuse = new Fuse(songs, { keys: ['title', 'artist'], threshold: 0.3 });
    // --- Removed playlistFuse ---

    // Perform search when debounced query changes
    useEffect(() => {
        if (debouncedSearchQuery) {
            const songSearch = songFuse.search(debouncedSearchQuery).map(result => result.item);
            setSongResults(songSearch);
            // --- Removed playlistSearch ---
        } else {
            setSongResults([]);
        }
    }, [debouncedSearchQuery, songs]); // --- Removed playlists dependency

    return (
        <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}
            className="container mx-auto p-4 bg-gradient-to-b from-gray-900 to-gray-800 text-white font-sans min-h-[calc(100vh-theme(space.16))]"
        >
            <h1 className="text-3xl font-bold text-purple-300 mb-6">Search</h1>
            <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search songs and artists..." // --- Updated placeholder
                className="w-full mb-6 border border-gray-600 bg-gray-700 text-white rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-purple-500 transition-all duration-200"
            />

            {loading && <div className="text-center"><Spinner /></div>}

            {!loading && debouncedSearchQuery && songResults.length === 0 && (
                <div className="text-gray-400 mt-4 text-center">No results found for "{debouncedSearchQuery}".</div>
            )}

            {!loading && songResults.length > 0 && (
                <div className="space-y-8">
                    {/* Song Results */}
                    {songResults.length > 0 && (
                        <section>
                            <h2 className="text-xl font-semibold text-purple-300 mb-4">Songs</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                {songResults.map((song) => (
                                    <SongCard key={song.id} song={song} />
                                ))}
                            </div>
                        </section>
                    )}

                    {/* --- REMOVED Playlist Results Section --- */}
                </div>
            )}
        </motion.div>
    );
};

export default Search;
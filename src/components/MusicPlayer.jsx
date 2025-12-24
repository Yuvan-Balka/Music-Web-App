import React, { useRef, useEffect, useState, useCallback, useContext } from 'react';
import { useAudio } from '../context/AudioContext';
import { Play, Pause, SkipForward, SkipBack, Trash2, List, X, Volume2, VolumeX, Repeat, ThumbsUp, ThumbsDown } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import FusionVisualizer from './FusionVisualizer';
import { useAuth } from '../context/AuthContext';
// Import RTDB dependencies for host seek sync
import { ref, update } from 'firebase/database';
import { rtdb } from '../firebase/firebaseConfig.js';

const MusicPlayer = () => {
    const {
        currentTrack, isPlaying, togglePlayPause, queue, skipTrack, skipPrevious,
        roomId, isRoomHost, mainVolume, setMainVolume,
        removeFromQueue, setQueue, isLooping, setIsLooping, playbackPosition,
        audioRef, voteOnSong
    } = useAudio();
    const { user } = useAuth();

    const [duration, setDuration] = useState(0);
    const [currentTime, setCurrentTime] = useState(0);
    const [showQueue, setShowQueue] = useState(false);
    const [isFullScreen, setIsFullScreen] = useState(false);
    const [showFullScreenQueue, setShowFullScreenQueue] = useState(false);
    
    // --- FIX 1: State for smooth seeking ---
    const [isSeeking, setIsSeeking] = useState(false);
    // --- FIX 2: State for mobile audio unlock ---
    const [audioUnlocked, setAudioUnlocked] = useState(false);

    const sliderRef = useRef(null);
    const audio = audioRef?.current;

    // --- Effects ---
    useEffect(() => { /* ... time/duration sync ... */
        if (!audio) return;
        const handleLoadedMetadata = () => setDuration(audio.duration);
        
        // --- MODIFIED: Respects isSeeking state ---
        const handleTimeUpdate = () => {
            if ((!roomId || isRoomHost) && !isSeeking) {
                setCurrentTime(audio.currentTime);
            }
        };

        audio.addEventListener('loadedmetadata', handleLoadedMetadata); 
        audio.addEventListener('timeupdate', handleTimeUpdate);
        return () => { 
            audio.removeEventListener('loadedmetadata', handleLoadedMetadata); 
            audio.removeEventListener('timeupdate', handleTimeUpdate); 
        };
    }, [audio, roomId, isRoomHost, isSeeking]); // --- ADDED isSeeking dependency

    useEffect(() => { /* ... guest sync ... */
        // --- MODIFIED: Waits for audio to be unlocked ---
        if (!audio || !roomId || isRoomHost || !audioUnlocked) return;

        const syncPlayback = () => {
            if (isPlaying) { audio.play().catch(console.warn); } else { audio.pause(); }
            setCurrentTime(playbackPosition);
            const diff = Math.abs(audio.currentTime - playbackPosition);
            if (diff > 1.0 || (diff > 0.1 && audio.paused)) { audio.currentTime = playbackPosition; }
        };
        if (currentTrack) { 
            const timeout = setTimeout(syncPlayback, 500); 
            return () => clearTimeout(timeout); 
        }
    }, [audio, roomId, isRoomHost, currentTrack, isPlaying, playbackPosition, audioUnlocked]); // --- ADDED audioUnlocked dependency

    // --- REMOVED old handleSeek function ---

    // --- FIX 1: ADDED New Seek Handlers ---
    // User STOPS dragging (mouse or touch)
    const handleSeekEnd = useCallback((e) => {
        if (!audio || !duration || (roomId && !isRoomHost)) return;

        // Use the value from the state that was updated by onChange
        const newTime = currentTime; 
        audio.currentTime = newTime;
        
        // If you're the host, tell Firebase the new time
        if (roomId && isRoomHost) {
            update(ref(rtdb, `rooms/${roomId}`), { playbackPosition: newTime });
        }
        
        setIsSeeking(false);
    }, [audio, duration, roomId, isRoomHost, currentTime]); // Added currentTime

    // User IS dragging (mouse or touch)
    const handleSeekChange = useCallback((e) => {
        if (roomId && !isRoomHost) return;
        // Just update the visual state, don't seek the audio element
        setCurrentTime(parseFloat(e.target.value));
    }, [roomId, isRoomHost]);

    // User STARTS dragging (mouse or touch)
    const handleSeekStart = useCallback(() => {
        if (roomId && !isRoomHost) return;
        setIsSeeking(true);
    }, [roomId, isRoomHost]);
    // --- End of new seek handlers ---

    // --- Callbacks (unchanged) ---
    const formatTime = (seconds) => { /* ... format time logic ... */
        if (!seconds || isNaN(seconds)) return '0:00'; const minutes = Math.floor(seconds / 60); const secs = Math.floor(seconds % 60); return `${minutes}:${secs < 10 ? '0' : ''}${secs}`;
    };
    const handleTogglePlayPause = () => { /* ... toggle logic ... */
        if (roomId && !isRoomHost) return; togglePlayPause();
    };

    if (!currentTrack && queue.length === 0) return null;

    // --- PlayerControls Component (MODIFIED) ---
    const PlayerControls = ({ isFullScreen = false }) => (
        <div className={`flex flex-col items-center ${isFullScreen ? 'w-full max-w-md' : 'w-full'}`}>
            <div className="flex items-center space-x-4 mb-4">
                <motion.button onClick={() => setIsLooping(!isLooping)} className="p-3 rounded-full bg-gray-700/50 hover:bg-purple-500 transition-transform duration-150 ease-in-out hover:scale-110 active:scale-95" title="Toggle Loop"> <Repeat size={isFullScreen ? 22 : 18} className={isLooping ? 'text-purple-400' : 'text-gray-400'} /> </motion.button>
                <motion.button onClick={skipPrevious} disabled={roomId && !isRoomHost} className="p-3 rounded-full bg-gray-700/50 hover:bg-purple-500 disabled:opacity-50 transition-transform duration-150 ease-in-out hover:scale-110 active:scale-95" title="Skip Previous"> <SkipBack size={isFullScreen ? 24 : 20} /> </motion.button>
                <motion.button onClick={handleTogglePlayPause} disabled={roomId && !isRoomHost} className="p-4 rounded-full bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 shadow-lg disabled:opacity-50 transition-transform duration-150 ease-in-out hover:scale-110 active:scale-95" title={isPlaying ? "Pause" : "Play"}> {isPlaying ? <Pause size={isFullScreen ? 32 : 28} /> : <Play size={isFullScreen ? 32 : 28} />} </motion.button>
                <motion.button onClick={skipTrack} disabled={roomId && !isRoomHost} className="p-3 rounded-full bg-gray-700/50 hover:bg-purple-500 disabled:opacity-50 transition-transform duration-150 ease-in-out hover:scale-110 active:scale-95" title="Skip Forward"> <SkipForward size={isFullScreen ? 24 : 20} /> </motion.button>
            </div>
            <div className="w-full flex items-center gap-4 text-sm text-gray-300">
                <span>{formatTime(currentTime)}</span>
                
                {/* --- MODIFIED: Input uses new handlers --- */}
                <input 
                    ref={sliderRef} 
                    type="range" 
                    min="0" 
                    max={duration || 1} 
                    step="any" 
                    value={currentTime} 
                    readOnly={roomId && !isRoomHost}
                    
                    // --- FIX 1: Use all new handlers ---
                    onChange={handleSeekChange}      // When dragging
                    onMouseDown={handleSeekStart}   // Mouse click down
                    onMouseUp={handleSeekEnd}       // Mouse click release
                    onTouchStart={handleSeekStart}  // Finger press down
                    onTouchEnd={handleSeekEnd}      // Finger press release
                    // ---------------------------------

                    className={`flex-1 h-2 bg-gray-700/50 rounded-full ${roomId && !isRoomHost ? 'cursor-not-allowed' : 'cursor-pointer'} hover:h-3 transition-all [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:bg-purple-400 [&::-webkit-slider-thumb]:rounded-full shadow-md appearance-none`} 
                    style={{ background: `linear-gradient(to right, #a855f7 ${((currentTime / duration) * 100) || 0}%, transparent ${((currentTime / duration) * 100) || 0}%), linear-gradient(to right, #374151, #374151)` }} 
                />
                {/* ------------------------------------------- */}

                <span>{formatTime(duration)}</span>
            </div>
        </div>
    );

    // --- QueueItem Component (Unchanged) ---
    const QueueItem = ({ item, index }) => {
        const track = item.songData; const voteCount = item.voteCount || 0; const userVote = item.votes?.[user?.uid] || 0;
        const handleVote = (voteValue) => { if (!user || !roomId) return; voteOnSong(track.id, voteValue); };
        return (
            <div className="flex items-center justify-between p-2 rounded group transition-all hover:bg-white/10">
                <div className="flex items-center space-x-3 overflow-hidden flex-1 mr-2">
                    <img src={track.coverUrl || '/assets/covers/default.jpg'} alt={track.title} className="w-8 h-8 rounded object-cover flex-shrink-0" />
                    <div className="overflow-hidden"> <span className="text-sm font-medium text-white truncate block">{track.title}</span> <span className="text-xs text-gray-400 truncate block">{track.artist || 'Unknown Artist'}</span> </div>
                </div>
                {roomId && user && (
                    <div className="flex items-center space-x-1.5 flex-shrink-0">
                        <motion.button onClick={() => handleVote(1)} className={`p-1 rounded-full ${userVote === 1 ? 'text-green-400 bg-green-500/20' : 'text-gray-400 hover:text-green-400 hover:bg-gray-700/50'}`} whileTap={{ scale: 0.9 }} title="Upvote"> <ThumbsUp size={14} /> </motion.button>
                        <span className={`text-xs font-semibold w-5 text-center ${voteCount > 0 ? 'text-green-400' : voteCount < 0 ? 'text-red-400' : 'text-gray-400'}`}> {voteCount} </span>
                        <motion.button onClick={() => handleVote(-1)} className={`p-1 rounded-full ${userVote === -1 ? 'text-red-400 bg-red-500/20' : 'text-gray-400 hover:text-red-400 hover:bg-gray-700/50'}`} whileTap={{ scale: 0.9 }} title="Downvote"> <ThumbsDown size={14} /> </motion.button>
                    </div>
                )}
                <button onClick={() => removeFromQueue(track.id)} disabled={roomId && !isRoomHost} className="ml-2 p-1.5 text-gray-500 hover:text-red-400 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-red-500/20 rounded-full transition-all" title="Remove from queue"> <Trash2 size={14} /> </button>
            </div>
        );
     };

    return (
        <>
            <style>{/* ... unchanged styles ... */}</style>

            {/* --- FIX 2: Audio Unlock Overlay for Guests --- */}
            <AnimatePresence>
                {roomId && !isRoomHost && !audioUnlocked && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center"
                    >
                        <motion.button
                            initial={{ scale: 0.8 }}
                            animate={{ scale: 1 }}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => {
                                audioRef.current?.play().catch(console.warn); // Try to play
                                audioRef.current?.pause(); // Immediately pause
                                setAudioUnlocked(true); // Unlock the sync
                            }}
                            className="px-6 py-3 bg-gradient-to-r from-purple-500 to-pink-500 text-white text-lg font-bold rounded-xl shadow-lg"
                        >
                            Tap to Join Audio
                        </motion.button>
                    </motion.div>
                )}
            </AnimatePresence>
            {/* ------------------------------------------- */}

            {/* MINI PLAYER (Unchanged) */}
            <motion.div initial={{ y: 100 }} animate={{ y: 0 }} className="fixed bottom-0 left-0 right-0 z-50">
                 <div className="relative bg-gradient-to-t from-black/80 via-gray-900/90 to-transparent backdrop-blur-xl p-4 shadow-2xl border-t border-white/10">
                    <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-4 md:gap-6">
                        {/* Track Info */}
                        <div className="flex items-center justify-between w-full md:w-1/4 min-w-0">
                            <div onClick={() => currentTrack && setIsFullScreen(true)} className="flex items-center space-x-4 flex-1 cursor-pointer group min-w-0">
                                <motion.img src={currentTrack?.coverUrl || '/assets/covers/default.jpg'} alt={currentTrack?.title} className="w-14 h-14 rounded-xl object-cover shadow-xl ring-2 ring-white/30 group-hover:scale-105 transition-transform" whileHover={{ scale: 1.05 }} />
                                <div className="min-w-0 flex-1"> <p className="font-bold text-white text-lg truncate">{currentTrack?.title}</p> <p className="text-gray-400 text-sm truncate">{currentTrack?.artist}</p> </div>
                            </div>
                            <motion.button onClick={() => setShowQueue(!showQueue)} className="p-3 rounded-xl bg-black/50 hover:bg-purple-500/70 backdrop-blur-sm md:hidden" whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.95 }} title="Toggle Queue"> <List size={20} /> </motion.button>
                        </div>
                        {/* Player Controls */}
                        <div className="w-full md:w-1/2"> <PlayerControls /> </div>
                        {/* Volume & Queue (Desktop) */}
                        <div className="hidden md:flex items-center space-x-3 w-full md:w-1/4 justify-end">
                             <div className="flex items-center space-x-2 p-2 bg-black/50 rounded-xl"> <VolumeX size={16} className="text-gray-400" /> <input type="range" min="0" max="1" step="0.01" value={mainVolume} onChange={(e) => setMainVolume(parseFloat(e.target.value))} className="w-20 h-2 bg-gray-700/50 rounded-full cursor-pointer [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:bg-purple-400 [&::-webkit-slider-thumb]:rounded-full" title={`Volume: ${Math.round(mainVolume * 100)}%`} /> <Volume2 size={16} className="text-gray-400" /> </div>
                            <motion.button onClick={() => setShowQueue(!showQueue)} className="p-3 rounded-xl bg-black/50 hover:bg-purple-500/70 backdrop-blur-sm" whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.95 }} title="Toggle Queue"> <List size={20} /> </motion.button>
                        </div>
                    </div>
                    {/* Mini-player Queue Popup */}
                    <AnimatePresence> {showQueue && (
                         <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="absolute bottom-full right-4 mb-4 w-80 max-w-[calc(100vw-32px)] bg-black/95 backdrop-blur-2xl rounded-2xl p-4 shadow-2xl border border-white/10">
                            <div className="flex justify-between items-center mb-3"> <h4 className="text-lg font-bold text-purple-400">Up Next</h4> <button onClick={() => setShowQueue(false)} className="p-1 text-gray-400 hover:text-white"><X size={18}/></button> </div>
                            <div className="max-h-60 overflow-y-auto space-y-1 custom-scrollbar pr-1"> {queue.length > 0 ? ( queue.map((item, index) => ( <QueueItem key={item.songData.id || index} item={item} index={index} /> )) ) : ( <p className="text-sm text-gray-500 text-center py-4">Queue is empty</p> )} </div>
                         </motion.div>
                    )} </AnimatePresence>
                </div>
            </motion.div>

            {/* FULLSCREEN PLAYER (Unchanged from your version) */}
            <AnimatePresence>
                {isFullScreen && currentTrack && (
                    <motion.div
                        initial={{ opacity: 0, scale: 1.1 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 1.1 }}
                        className="fixed inset-0 z-[100] bg-gradient-to-br from-black via-purple-900/40 to-gray-900 flex flex-col items-center justify-between p-4 sm:p-8 text-white overflow-hidden"
                    >
                        {/* Background Image & Blur */}
                        <div className="absolute inset-0 bg-cover bg-center opacity-30 blur-md" style={{ backgroundImage: `url(${currentTrack.coverUrl})` }} />
                        <div className="absolute inset-0 bg-black/70" />

                        {/* Top Bar: Queue Toggle & Close Button */}
                        <div className="relative z-10 w-full max-w-4xl mx-auto flex justify-between items-center pt-2">
                            <motion.button
                                onClick={() => setShowFullScreenQueue(!showFullScreenQueue)}
                                className={`p-3 rounded-xl backdrop-blur-sm transition-colors ${showFullScreenQueue ? 'bg-purple-500/70 text-white' : 'bg-black/60 hover:bg-white/20'}`}
                                whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.95 }}
                                title="Toggle Queue"
                            >
                                <List size={24} />
                            </motion.button>
                            <motion.button
                                onClick={() => { setIsFullScreen(false); setShowFullScreenQueue(false); }}
                                className="p-3 bg-black/60 hover:bg-white/20 rounded-xl backdrop-blur-sm"
                                whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.95 }}
                                title="Close Fullscreen Player"
                            >
                                <X size={24} />
                            </motion.button>
                        </div>

                        {/* Main Content Area */}
                        <div className="relative z-10 flex flex-col md:flex-row items-center justify-center gap-8 md:gap-12 w-full max-w-4xl mx-auto flex-grow overflow-hidden px-4">

                            {/* Left Side: Cover Art & Info */}
                            <div className="flex flex-col items-center text-center w-full md:w-1/2 flex-shrink-0 pt-4">
                                <div className="relative w-full max-w-[280px] sm:max-w-xs md:max-w-sm aspect-square mb-6 flex items-center justify-center">
                                    <div className="absolute inset-0 w-full h-full rounded-full overflow-hidden"> <FusionVisualizer isPlaying={isPlaying} /> </div>
                                    <div className={`absolute inset-0 rounded-full transition-all duration-700 ${isPlaying ? 'animate-pulse' : ''}`} style={{ boxShadow: isPlaying ? '0 0 30px 10px rgba(168, 85, 247, 0.6), inset 0 0 30px 10px rgba(216, 180, 254, 0.4)' : '0 0 20px 5px rgba(168, 85, 247, 0.3)'}} />
                                    <motion.img animate={{ rotate: isPlaying ? 360 : 0, scale: isPlaying ? 1 : 0.95 }} transition={{ rotate: { duration: 20, repeat: Infinity, ease: "linear" }, scale: { duration: 2, ease: "easeInOut" } }} src={currentTrack.coverUrl} alt={currentTrack.title} className="w-[85%] h-[85%] rounded-full object-cover shadow-2xl ring-4 ring-white/30" />
                                </div>
                                <div className="mb-6">
                                    <h1 className="text-3xl sm:text-4xl font-black bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent mb-2 leading-tight"> {currentTrack.title} </h1>
                                    <p className="text-lg sm:text-xl text-gray-300 font-medium">{currentTrack.artist}</p>
                                </div>
                            </div>

                            {/* Right Side: Queue Display */}
                            <AnimatePresence>
                                {showFullScreenQueue && (
                                    <motion.div
                                        key="fullscreen-queue"
                                        initial={{ opacity: 0, x: 50 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, x: 50 }}
                                        transition={{ duration: 0.3 }}
                                        className="w-full md:w-1/2 h-[70%] md:h-full flex flex-col bg-black/30 backdrop-blur-md rounded-lg border border-white/10 overflow-hidden flex-shrink"
                                    >
                                        <h2 className="text-xl font-semibold text-purple-300 p-4 border-b border-white/10 flex-shrink-0">
                                            Up Next
                                        </h2>
                                        <div className="flex-grow overflow-y-auto p-2 space-y-1 custom-scrollbar">
                                            {queue.length > 0 ? (
                                                queue.map((item, index) => (
                                                    <QueueItem key={item.songData.id || index} item={item} index={index} />
                                                ))
                                            ) : (
                                                <p className="text-sm text-gray-500 text-center py-6">Queue is empty</p>
                                            )}
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>

                        {/* Bottom Area: Player Controls */}
                        <div className="relative z-10 w-full max-w-xl mx-auto pb-4 pt-2">
                            <PlayerControls isFullScreen={true} />
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
};

export default MusicPlayer;
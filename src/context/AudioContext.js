import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { ref, set, update, runTransaction, onValue, off } from 'firebase/database';
import { rtdb, db } from '../firebase/firebaseConfig.js';
import { collection, addDoc, serverTimestamp, query, orderBy, limit, getDocs, writeBatch } from 'firebase/firestore';
import { useAuth } from './AuthContext.js';

export const AudioContext = createContext();
const HISTORY_LIMIT = 50;

export const AudioProvider = ({ children }) => {
    const { user } = useAuth();
    const [queue, setQueue] = useState([]); // Holds { songData, votes, voteCount }
    const [currentTrack, setCurrentTrack] = useState(null); // Holds songData
    // ... other states (isPlaying, roomId, isRoomHost, etc.) ...
    const [isPlaying, setIsPlaying] = useState(false);
    const [playbackPosition, setPlaybackPosition] = useState(0);
    const [roomId, setRoomId] = useState(null);
    const [isRoomHost, setIsRoomHost] = useState(false);
    const [mainVolume, setMainVolume] = useState(1.0);
    const [ambientVolume, setAmbientVolume] = useState(0.5);
    const [isLooping, setIsLooping] = useState(false);
    const [isAmbientMixerOpen, setIsAmbientMixerOpen] = useState(false);
    const [activeAmbientSound, setActiveAmbientSound] = useState(null);
    const [isMixerCollapsed, setIsMixerCollapsed] = useState(false);
    const audioRef = useRef(new Audio());
    const lastLoggedSongId = useRef(null);


    const addSongToHistory = useCallback(async (songId) => { /* ... unchanged ... */
        if (!user || !songId || songId === lastLoggedSongId.current) return;
        lastLoggedSongId.current = songId;
        try {
            const historyRef = collection(db, 'users', user.uid, 'history');
            await addDoc(historyRef, { songId: songId, playedAt: serverTimestamp() });
            const q = query(historyRef, orderBy('playedAt', 'asc'));
            const snapshot = await getDocs(q);
            if (snapshot.size > HISTORY_LIMIT) {
                const batch = writeBatch(db);
                snapshot.docs.slice(0, snapshot.size - HISTORY_LIMIT).forEach(doc => batch.delete(doc.ref));
                await batch.commit();
            }
        } catch (error) {
            console.error("Failed to add song to history or trim:", error);
            lastLoggedSongId.current = null;
        }
    }, [user]);


    // --- Playback Controls ---

    const skipTrack = useCallback(() => {
        // --- MODIFIED: Plays highest-voted song ---

        let nextSongData = null;
        let remainingQueue = [...queue]; // Copy the current queue

        if (remainingQueue.length > 0) {
            // 1. Find the highest vote count
            const maxVotes = Math.max(...remainingQueue.map(item => item.voteCount || 0));

            // 2. Find the index of the *first* item with that vote count
            // (Handles ties by picking the one added earliest)
            const highestVotedIndex = remainingQueue.findIndex(item => (item.voteCount || 0) === maxVotes);

            // 3. Get the song data and remove it from the copied queue
            if (highestVotedIndex !== -1) {
                nextSongData = remainingQueue[highestVotedIndex].songData;
                remainingQueue.splice(highestVotedIndex, 1); // Remove the item
            } else {
                // Fallback if something weird happens (shouldn't if queue has items)
                // Just play the next item like before
                const nextItem = remainingQueue.shift(); // Remove the first item
                nextSongData = nextItem?.songData || null;
            }
        }
        // If remainingQueue was empty, nextSongData remains null

        // Optimistic UI Update
        setCurrentTrack(nextSongData);
        setIsPlaying(!!nextSongData);
        setQueue(remainingQueue); // Update local state with the modified queue
        setPlaybackPosition(0);
        if (audioRef.current) audioRef.current.currentTime = 0;

        // RTDB Update if host
        if (roomId && isRoomHost) {
            update(ref(rtdb, `rooms/${roomId}`), {
                currentTrack: nextSongData,
                isPlaying: !!nextSongData,
                playbackPosition: 0,
                queue: remainingQueue // Update the queue in Firebase
            });
        }

        // Log history
        if (nextSongData) {
            addSongToHistory(nextSongData.id);
        } else {
            lastLoggedSongId.current = null;
        }
    }, [roomId, isRoomHost, queue, addSongToHistory]); // Dependencies: queue is important now!


    const skipPrevious = useCallback(() => { /* ... unchanged ... */
        if (roomId && !isRoomHost) return;
        if (audioRef.current) audioRef.current.currentTime = 0;
        setPlaybackPosition(0);
        if (roomId && isRoomHost) {
            update(ref(rtdb, `rooms/${roomId}`), { playbackPosition: 0 });
        }
    }, [roomId, isRoomHost]);


    const addToQueue = useCallback((track) => { /* ... unchanged ... */
         const sanitizedTrack = {
            id: track.id || Date.now().toString(), title: track.title || 'Unknown Title', artist: track.artist || 'Unknown Artist', url: track.url || track.audioUrl || '', coverUrl: track.coverUrl || '/assets/covers/default.jpg'
        };
        const newQueueItem = { songData: sanitizedTrack, votes: {}, voteCount: 0 };
        if (roomId) {
            const roomQueueRef = ref(rtdb, `rooms/${roomId}/queue`);
            return runTransaction(roomQueueRef, (currentQueue) => {
                const queueArray = Array.isArray(currentQueue) ? currentQueue : [];
                if (queueArray.some(item => item.songData.id === sanitizedTrack.id)) return;
                queueArray.push(newQueueItem); return queueArray;
            });
        } else {
            setQueue((prev) => { if (prev.some(item => item.songData.id === sanitizedTrack.id)) return prev; return [...prev, newQueueItem]; });
            return Promise.resolve({ committed: true });
        }
    }, [roomId]);


    const clearQueue = useCallback(() => { /* ... unchanged ... */
         if (roomId && !isRoomHost) return; setQueue([]); if (roomId && isRoomHost) set(ref(rtdb, `rooms/${roomId}/queue`), []);
    }, [roomId, isRoomHost]);


    const removeFromQueue = useCallback((trackId) => { /* ... unchanged ... */
        if (roomId && !isRoomHost) return;
        const newQueue = queue.filter((item) => item.songData.id !== trackId);
        setQueue(newQueue); if (roomId && isRoomHost) { set(ref(rtdb, `rooms/${roomId}/queue`), newQueue); }
    }, [roomId, isRoomHost, queue]);


    const playTrack = useCallback((track) => { /* ... unchanged ... */
         const sanitizedTrack = {
            id: track.id || Date.now().toString(), title: track.title || 'Unknown Title', artist: track.artist || 'Unknown Artist', url: track.url || track.audioUrl || '', coverUrl: track.coverUrl || '/assets/covers/default.jpg'
        };
        setCurrentTrack(sanitizedTrack); setIsPlaying(true); setPlaybackPosition(0);
        if (roomId && isRoomHost) { update(ref(rtdb, `rooms/${roomId}`), { currentTrack: sanitizedTrack, isPlaying: true, playbackPosition: 0 }); }
    }, [roomId, isRoomHost]);


    const togglePlayPause = useCallback(() => { /* ... unchanged ... */
        if (roomId && !isRoomHost) return; const newIsPlaying = !isPlaying; setIsPlaying(newIsPlaying);
        if (newIsPlaying) { audioRef.current?.play().catch(console.warn); } else { audioRef.current?.pause(); }
        if (roomId && isRoomHost) { update(ref(rtdb, `rooms/${roomId}`), { isPlaying: newIsPlaying, playbackPosition: audioRef.current?.currentTime || 0 }); }
    }, [roomId, isRoomHost, isPlaying]);


    const voteOnSong = useCallback((songId, voteValue) => { /* ... unchanged ... */
        if (!user || !roomId) return; const queueRef = ref(rtdb, `rooms/${roomId}/queue`);
        runTransaction(queueRef, (currentQueue) => {
            if (!Array.isArray(currentQueue)) return []; const songIndex = currentQueue.findIndex(item => item.songData.id === songId); if (songIndex === -1) return currentQueue;
            const item = currentQueue[songIndex]; const currentVote = item.votes?.[user.uid] || 0; if (currentVote === voteValue) return currentQueue;
            if (!item.votes) item.votes = {}; item.votes[user.uid] = voteValue; item.voteCount = (item.voteCount || 0) - currentVote + voteValue;
            currentQueue[songIndex] = item; return currentQueue;
        }).catch(console.error);
    }, [user, roomId]);


    // --- UseEffects (unchanged) ---
    useEffect(() => { /* ... ambient mixer ... */ if (!isAmbientMixerOpen) setIsMixerCollapsed(false); }, [isAmbientMixerOpen]);
    useEffect(() => { /* ... audio event listeners ... */
        const audio = audioRef.current; if (!audio) return;
        const handleLoadedMetadata = () => { }; const handleTimeUpdate = () => { if (!roomId || isRoomHost) setPlaybackPosition(audio.currentTime); };
        const handleEnded = () => { if (isLooping) { audio.currentTime = 0; if (isPlaying) audio.play().catch(console.warn); } else { skipTrack(); } }; const handlePlaying = () => { if (currentTrack?.id) addSongToHistory(currentTrack.id); };
        audio.addEventListener('loadedmetadata', handleLoadedMetadata); audio.addEventListener('timeupdate', handleTimeUpdate); audio.addEventListener('ended', handleEnded); audio.addEventListener('playing', handlePlaying);
        return () => { audio.removeEventListener('loadedmetadata', handleLoadedMetadata); audio.removeEventListener('timeupdate', handleTimeUpdate); audio.removeEventListener('ended', handleEnded); audio.removeEventListener('playing', handlePlaying); };
    }, [isLooping, isPlaying, roomId, isRoomHost, skipTrack, addSongToHistory, currentTrack?.id]);
    useEffect(() => { /* ... host RTDB sync ... */
        if (!roomId || !isRoomHost || !isPlaying || !currentTrack) return; const intervalId = setInterval(() => { const audio = audioRef.current; if (audio && !audio.paused && !audio.ended) update(ref(rtdb, `rooms/${roomId}`), { playbackPosition: audio.currentTime }).catch(console.error); }, 500); return () => clearInterval(intervalId);
    }, [roomId, isRoomHost, isPlaying, currentTrack]);
    useEffect(() => { /* ... track + play/pause sync ... */
        const audio = audioRef.current; if (!audio) return; audio.volume = mainVolume; audio.crossOrigin = 'anonymous';
        if (currentTrack?.url) { if (audio.src !== currentTrack.url) { audio.src = currentTrack.url; audio.load(); lastLoggedSongId.current = null; } if (isPlaying) { if (!roomId || isRoomHost) audio.play().catch(console.warn); } else { audio.pause(); } }
        else { audio.pause(); audio.src = ''; lastLoggedSongId.current = null; }
    }, [currentTrack?.url, isPlaying, mainVolume, roomId, isRoomHost]);
    useEffect(() => { /* ... RTDB Queue listener ... */
        if (!roomId) { setQueue([]); return; } const roomQueueRef = ref(rtdb, `rooms/${roomId}/queue`);
        const listener = onValue(roomQueueRef, (snapshot) => { const queueData = snapshot.val(); setQueue(Array.isArray(queueData) ? queueData : []); });
        return () => off(roomQueueRef, 'value', listener);
    }, [roomId]);


    return ( /* ... Provider JSX unchanged ... */
        <AudioContext.Provider
            value={{
                queue, currentTrack, isPlaying, playbackPosition, roomId, isRoomHost, mainVolume, isLooping,
                isAmbientMixerOpen, activeAmbientSound, isMixerCollapsed,
                ambientVolume, setAmbientVolume,
                setQueue, setCurrentTrack, setIsPlaying, setPlaybackPosition, setRoomId, setIsRoomHost,
                setMainVolume, setIsLooping, setIsAmbientMixerOpen, setActiveAmbientSound, setIsMixerCollapsed,
                addToQueue, clearQueue, removeFromQueue, playTrack, togglePlayPause, skipTrack, skipPrevious,
                voteOnSong, audioRef
            }}
        >
            {children}
        </AudioContext.Provider>
    );
};

export const useAudio = () => { /* ... unchanged ... */
    const context = useContext(AudioContext); if (!context) throw new Error('useAudio must be used within an AudioProvider'); return context;
};
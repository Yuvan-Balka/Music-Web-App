import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.js';
import { useAudio } from '../context/AudioContext.js';
import { useNotification } from '../context/NotificationContext.js';
import { rtdb, db } from '../firebase/firebaseConfig.js';
import { ref, onValue, get } from 'firebase/database';
import { collection, query, where, getDocs } from 'firebase/firestore';
import axios from 'axios';
import { motion, AnimatePresence } from 'framer-motion';
import SongCard from './SongCard.jsx';
import Chatbox from './Chatbox.jsx';
import { UserX } from 'lucide-react'; // Icon for the kick button

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:5000';

const TuneTogether = () => {
  const { user, loading: authLoading } = useAuth();
  const {
    setRoomId,
    setIsRoomHost,
    roomId,
    isRoomHost,
    setCurrentTrack,
    setIsPlaying,
    setPlaybackPosition,
    setQueue,
  } = useAudio();
  const { showError, showSuccess, showInfo } = useNotification();

  // --- NEW STATE FOR KICK CONFIRMATION ---
  const [kickUserConfirm, setKickUserConfirm] = useState(null); // Will hold { uid, name } of user to kick
  const [roomName, setRoomName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [songs, setSongs] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [publicRooms, setPublicRooms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [songsLoading, setSongsLoading] = useState(true);
  const [messages, setMessages] = useState([]);

  useEffect(() => {
    if (user) {
      const storedRoomId = localStorage.getItem('roomId');
      if (storedRoomId) {
        const roomRef = ref(rtdb, `rooms/${storedRoomId}`);
        get(roomRef)
          .then((snapshot) => {
            if (snapshot.exists()) {
              const data = snapshot.val();
              setRoomId(storedRoomId);
              setRoomName(localStorage.getItem('roomName') || data.name || 'Unnamed Room');
              setIsRoomHost(localStorage.getItem('isRoomHost') === 'true');
            } else {
              showError('Stored room no longer exists.');
              localStorage.removeItem('roomId');
              localStorage.removeItem('roomName');
              localStorage.removeItem('isRoomHost');
              setRoomId(null);
            }
          })
          .catch((err) => {
            showError(`Failed to restore room: ${err.message}`);
            localStorage.removeItem('roomId');
            localStorage.removeItem('roomName');
            localStorage.removeItem('isRoomHost');
            setRoomId(null);
          });
      }
    }
  }, [user, setRoomId, setIsRoomHost, showError]);

  useEffect(() => {
    const fetchSongs = async () => {
      setSongsLoading(true);
      try {
        const q = query(collection(db, 'songs'), where('type', '==', 'song'));
        const querySnapshot = await getDocs(q);
        const songsData = querySnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
        setSongs(songsData);
      } catch (err) {
        showError('Failed to load songs: ' + err.message);
      } finally {
        setSongsLoading(false);
      }
    };
    fetchSongs();
  }, [showError]);

  useEffect(() => {
    const roomsRef = ref(rtdb, 'rooms');
    const unsubscribe = onValue(roomsRef, (snapshot) => {
      const roomsData = snapshot.val();
      const publicRoomsList = [];
      if (roomsData) {
        Object.entries(roomsData).forEach(([roomId, room]) => {
          if (room.isPublic) {
            publicRoomsList.push({ roomId, name: room.name || 'Unnamed Room' });
          }
        });
      }
      setPublicRooms(publicRoomsList);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || !roomId) return;

    let roomUnsubscribe;
    let messagesUnsubscribe;

    const roomRef = ref(rtdb, `rooms/${roomId}`);
    roomUnsubscribe = onValue(roomRef, (snapshot) => {
      if (!snapshot.exists()) {
        if (!isRoomHost) showInfo('The host has ended the room.');
        leaveRoom(true); // Cleanly leave the room on the client-side if it's deleted
        return;
      }

      const data = snapshot.val();

      // --- NEW: LOGIC TO HANDLE BEING KICKED ---
      if (data.participants && !data.participants[user.uid]) {
        showError('You have been removed from the room.');
        leaveRoom(true); // Leave without making a server call
        return;
      }

      if (data.participants) {
        const participantUids = Object.keys(data.participants);
        const participantPromises = participantUids.map((uid) =>
          Promise.resolve({ uid, name: data.participants[uid].displayName || 'Anonymous' })
        );
        Promise.all(participantPromises).then(setParticipants);
      } else {
        setParticipants([]);
      }
      setCurrentTrack(data.currentTrack || null);
      setIsPlaying(data.isPlaying || false);
      setPlaybackPosition(data.playbackPosition || 0);
      setQueue(data.queue || []);
    });

    const messagesRef = ref(rtdb, `rooms/${roomId}/messages`);
    messagesUnsubscribe = onValue(messagesRef, (snapshot) => {
      const messagesData = snapshot.val();
      const loadedMessages = [];
      if (messagesData) {
        Object.keys(messagesData).forEach((key) => loadedMessages.push({ id: key, ...messagesData[key] }));
      }
      loadedMessages.sort((a, b) => a.timestamp - b.timestamp);
      setMessages(loadedMessages);
    });

    return () => {
      if (roomUnsubscribe) roomUnsubscribe();
      if (messagesUnsubscribe) messagesUnsubscribe();
    };
  }, [
    roomId,
    user,
    isRoomHost,
    setRoomId,
    setIsRoomHost,
    setCurrentTrack,
    setIsPlaying,
    setPlaybackPosition,
    setQueue,
    showError,
    showInfo,
  ]);

  // --- NEW: Handle Kicking a User ---
  const handleKickUser = (participant) => {
    setKickUserConfirm(participant);
  };

  const confirmKickUser = async () => {
    if (!kickUserConfirm || !isRoomHost || !user) return;
    try {
      await axios.post(`${BACKEND_URL}/kick-user`, {
        roomCode: roomId,
        hostUid: user.uid,
        userToKickUid: kickUserConfirm.uid,
      });
      showSuccess(`Kicked ${kickUserConfirm.name} from the room.`);
    } catch (err) {
      showError(`Failed to kick user: ${err.response?.data?.error || err.message}`);
    } finally {
      setKickUserConfirm(null);
    }
  };

  const createRoom = async () => {
    if (!user || !roomName) {
      showError('You must be logged in and provide a room name.');
      return;
    }
    setLoading(true);
    try {
      const response = await axios.post(`${BACKEND_URL}/create-room`, {
        roomName,
        creatorUid: user.uid,
        creatorName: user.displayName || 'Anonymous',
        isPublic,
      });
      const newRoomId = response.data.roomCode;
      setRoomId(newRoomId);
      setIsRoomHost(true);
      setRoomCode(newRoomId);
      localStorage.setItem('roomId', newRoomId);
      localStorage.setItem('roomName', roomName);
      localStorage.setItem('isRoomHost', 'true');
      showSuccess(`Created room "${roomName}"`);
    } catch (err) {
      showError(`Failed to create room: ${err.response?.data?.error || err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const joinRoom = async (code) => {
    if (!user) {
      showError('You must be logged in to join a room.');
      return;
    }
    const roomCodeToJoin = (code || roomCode).toUpperCase();
    if (!roomCodeToJoin) {
      showError('Room code is required.');
      return;
    }
    setLoading(true);
    try {
      const response = await axios.post(`${BACKEND_URL}/join-room`, {
        roomCode: roomCodeToJoin,
        userUid: user.uid,
        userName: user.displayName || 'Anonymous',
      });
      const data = response.data;
      setRoomName(data.roomName || 'Unnamed Room');
      setRoomId(roomCodeToJoin);
      setIsRoomHost(false);
      localStorage.setItem('roomId', roomCodeToJoin);
      localStorage.setItem('roomName', data.roomName || 'Unnamed Room');
      localStorage.setItem('isRoomHost', 'false');
      showSuccess(`Joined room "${data.roomName || 'Unnamed Room'}"`);
    } catch (err) {
      showError(`Failed to join room: ${err.response?.data?.error || err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const leaveRoom = async (isForced = false) => {
    if (!user || !roomId) return;
    if (!isForced) {
      try {
        await axios.post(`${BACKEND_URL}/leave-room`, {
          roomCode: roomId,
          userUid: user.uid,
          isHost: isRoomHost,
        });
      } catch (err) {
        showError(`Failed to notify server of leaving room: ${err.response?.data?.error || err.message}`);
      }
    }
    setRoomId(null);
    setIsRoomHost(false);
    setMessages([]);
    localStorage.removeItem('roomId');
    localStorage.removeItem('roomName');
    localStorage.removeItem('isRoomHost');
    if (!isForced) showSuccess('Left room successfully');
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="container mx-auto p-4 bg-gradient-to-b from-gray-900 to-gray-800 text-white font-sans"
    >
      <h1 className="text-3xl font-bold text-purple-300 mb-6">TuneTogether</h1>
      {authLoading && <p className="text-gray-400 mb-4">Authenticating...</p>}

      {!roomId ? (
        <div className="bg-gray-900/80 backdrop-blur-md rounded-lg p-6 shadow-lg border border-gray-700/50">
          <h2 className="text-xl font-semibold text-purple-300 mb-4">Create or Join a Room</h2>
          <div className="mb-6">
            <input
              type="text"
              placeholder="Room Name"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              className="w-full mb-2 p-2 rounded bg-gray-800 text-gray-200 border border-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <label className="flex items-center mb-2 text-gray-300">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                className="mr-2 accent-purple-500"
              />
              Public Room
            </label>
            <motion.button
              onClick={createRoom}
              disabled={loading || !user}
              className={`w-full px-5 py-2 rounded bg-purple-600 hover:bg-purple-700 disabled:opacity-50`}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              {loading ? 'Creating...' : 'Create Room'}
            </motion.button>
          </div>
          <div>
            <input
              type="text"
              placeholder="Enter Room Code"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              className="w-full mb-2 p-2 rounded bg-gray-800 text-gray-200 border border-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <motion.button
              onClick={() => joinRoom()}
              disabled={loading || !user}
              className={`w-full px-5 py-2 rounded bg-purple-600 hover:bg-purple-700 disabled:opacity-50`}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
            >
              {loading ? 'Joining...' : 'Join Room'}
            </motion.button>
          </div>
          <div className="mt-6">
            <h3 className="text-lg font-semibold text-purple-300 mb-2">Public Rooms</h3>
            {publicRooms.length > 0 ? (
              <ul className="space-y-2">
                {publicRooms.map((room) => (
                  <li
                    key={room.roomId}
                    className="flex justify-between items-center p-3 bg-gray-800/50 rounded-lg hover:bg-gray-700/50 transition-colors"
                  >
                    <span className="text-gray-300">{room.name}</span>
                    <motion.button
                      onClick={() => joinRoom(room.roomId)}
                      className="px-4 py-2 rounded bg-purple-600 hover:bg-purple-700"
                      disabled={loading || !user}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                    >
                      Join
                    </motion.button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-400">No public rooms available.</p>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-gray-900/80 backdrop-blur-md rounded-lg p-6 shadow-lg border border-gray-700/50">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-semibold text-purple-300">
                Room: {roomName} {isRoomHost && <span className="text-sm text-gray-400">(Code: {roomId})</span>}
              </h2>
              <motion.button
                onClick={() => leaveRoom()}
                className="px-4 py-2 rounded bg-red-600 hover:bg-red-700"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                Leave Room
              </motion.button>
            </div>
            <h3 className="text-lg font-semibold text-gray-300 mb-2">Participants ({participants.length})</h3>
            <ul className="flex flex-wrap gap-2 mb-4">
              {participants.map((p) => (
                <li key={p.uid} className="flex items-center text-sm text-gray-300 p-2 bg-gray-800/50 rounded">
                  <span>{p.name} {p.uid === user?.uid && '(You)'}</span>
                  {isRoomHost && p.uid !== user?.uid && (
                    <motion.button
                      onClick={() => handleKickUser(p)}
                      className="ml-2 text-red-500 hover:text-red-400"
                      title={`Kick ${p.name}`}
                      whileHover={{ scale: 1.2 }}
                      whileTap={{ scale: 0.9 }}
                    >
                      <UserX size={16} />
                    </motion.button>
                  )}
                </li>
              ))}
            </ul>
            <h3 className="text-lg font-semibold text-gray-300 mb-2">Available Songs</h3>
            {songsLoading ? (
              <p className="text-gray-400">Loading songs...</p>
            ) : songs.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {songs.map((song) => (
                  <SongCard key={song.id} song={song} />
                ))}
              </div>
            ) : (
              <p className="text-sm text-gray-400">No songs available.</p>
            )}
          </div>
          <div className="lg:col-span-1 h-[80vh]">
            <Chatbox roomId={roomId} messages={messages} />
          </div>
        </div>
      )}

      {/* --- NEW: Kick User Confirmation Modal --- */}
      <AnimatePresence>
        {kickUserConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4"
          >
            <motion.div
              initial={{ y: -50, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -50, opacity: 0 }}
              className="bg-gray-800 rounded-lg p-6 w-full max-w-sm shadow-xl border border-gray-700"
            >
              <h3 className="text-lg font-bold text-white">Confirm Kick</h3>
              <p className="text-gray-400 my-4">
                Are you sure you want to remove{' '}
                <span className="font-bold text-purple-300">{kickUserConfirm.name}</span> from the room?
              </p>
              <div className="flex justify-end space-x-4">
                <motion.button
                  onClick={() => setKickUserConfirm(null)}
                  className="px-4 py-2 rounded bg-gray-600 hover:bg-gray-500 text-white font-semibold"
                >
                  Cancel
                </motion.button>
                <motion.button
                  onClick={confirmKickUser}
                  className="px-4 py-2 rounded bg-red-600 hover:bg-red-500 text-white font-semibold"
                >
                  Kick User
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default TuneTogether;
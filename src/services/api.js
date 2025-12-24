import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:5000';

const api = axios.create({
  baseURL: BACKEND_URL,
  headers: { 'Content-Type': 'application/json' },
});

export const uploadFile = async (file, resourceType) => {
  try {
    const response = await api.post(`/upload?resource_type=${resourceType}`, file, {
      headers: { 'Content-Type': 'application/octet-stream' },
    });
    return response.data;
  } catch (err) {
    throw new Error(`Failed to upload ${resourceType}: ${err.response?.data?.error || err.message}`);
  }
};

export const deleteSong = async (songId, userUid) => {
  try {
    const response = await api.post('/delete-song', { songId, userUid });
    return response.data;
  } catch (err) {
    throw new Error(`Failed to delete song: ${err.response?.data?.error || err.message}`);
  }
};

export const updateSong = async (data) => {
  try {
    const response = await api.post('/update-song', data);
    return response.data;
  } catch (err) {
    throw new Error(`Failed to update song: ${err.response?.data?.error || err.message}`);
  }
};

export const createRoom = async (roomName, creatorUid, isPublic) => {
  try {
    const response = await api.post('/create-room', { roomName, creatorUid, isPublic });
    return response.data;
  } catch (err) {
    throw new Error(`Failed to create room: ${err.response?.data?.error || err.message}`);
  }
};

export const joinRoom = async (roomCode, userUid) => {
  try {
    const response = await api.post('/join-room', { roomCode, userUid });
    return response.data;
  } catch (err) {
    throw new Error(`Failed to join room: ${err.response?.data?.error || err.message}`);
  }
};

export const leaveRoom = async (roomCode, userUid, isHost) => {
  try {
    const response = await api.post('/leave-room', { roomCode, userUid, isHost });
    return response.data;
  } catch (err) {
    throw new Error(`Failed to leave room: ${err.response?.data?.error || err.message}`);
  }
};

export const setUserRole = async (uid, email, role, adminToken) => {
  try {
    const response = await api.post('/set-role', { uid, email, role, adminToken });
    return response.data;
  } catch (err) {
    throw new Error(`Failed to set role: ${err.response?.data?.error || err.message}`);
  }
};

export const updateQueue = async (roomCode, queue, userUid) => {
  try {
    const response = await api.post('/update-queue', { roomCode, queue, userUid });
    return response.data;
  } catch (err) {
    throw new Error(`Failed to update queue: ${err.response?.data?.error || err.message}`);
  }
};

export default api;
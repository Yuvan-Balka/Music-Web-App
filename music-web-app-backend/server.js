const express = require('express');
const cloudinary = require('cloudinary').v2;
const cors = require('cors');
const admin = require('firebase-admin');
const { customAlphabet } = require('nanoid');
require('dotenv').config();

const app = express();

app.use(
  cors({
    origin: 'http://localhost:3000',
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
    credentials: true,
  })
);
app.use(express.json());
app.use(express.raw({ type: 'application/octet-stream', limit: '10mb' }));

// --- Firebase Admin SDK Initialization ---
if (!process.env.FIREBASE_ADMIN_SDK) {
  console.error('Error: Missing FIREBASE_ADMIN_SDK in .env');
  process.exit(1);
}
try {
  const serviceAccount = JSON.parse(process.env.FIREBASE_ADMIN_SDK);
  if (!serviceAccount.databaseURL) {
    console.error('Error: Missing databaseURL in FIREBASE_ADMIN_SDK');
    process.exit(1);
  }
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount),
    databaseURL: serviceAccount.databaseURL,
  });
  console.log('Firebase Admin SDK initialized with databaseURL:', serviceAccount.databaseURL);
} catch (err) {
  console.error('Firebase Admin SDK initialization failed:', err.message, err.stack);
  process.exit(1);
}

// --- Cloudinary Config ---
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});
console.log('Cloudinary configured with cloud_name:', process.env.CLOUDINARY_CLOUD_NAME);

const nanoid = customAlphabet('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 6);
console.log('nanoid initialized for 6-character room codes');

const getPublicIdFromUrl = (url) => {
  if (!url) return null;
  try {
    const parts = url.split('/');
    const filePart = parts[parts.length - 1];
    const publicId = filePart.split('.')[0];
    return publicId;
  } catch (err) {
    console.error('Error parsing Cloudinary URL:', err.message);
    return null;
  }
};

const deleteCloudinaryFile = async (publicId, resourceType) => {
  if (!publicId) {
    console.log(`No publicId provided for ${resourceType} deletion, skipping`);
    return { result: 'skipped' };
  }
  try {
    const result = await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
    console.log(`Deleted ${resourceType}: ${publicId}`, result);
    if (result.result !== 'ok' && result.result !== 'not found') {
      throw new Error(`Cloudinary deletion failed for ${publicId}: ${result.result}`);
    }
    return result;
  } catch (err) {
    console.error(`Failed to delete ${resourceType} ${publicId}:`, err.message, err.stack);
    throw new Error(`Failed to delete ${resourceType}: ${err.message}`);
  }
};

// --- Upload Endpoint ---
app.post('/upload', async (req, res) => {
  console.log('Upload request received:', { resource_type: req.query.resource_type });
  try {
    const { resource_type } = req.query;
    if (!req.body || req.body.length === 0) {
      console.error('No file data in request body');
      return res.status(400).json({ error: 'No file data provided' });
    }
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream(
        { resource_type, upload_preset: process.env.CLOUDINARY_UPLOAD_PRESET },
        (error, result) => {
          if (error) {
            console.error('Cloudinary upload error:', error.message);
            return reject(error);
          }
          console.log('Upload successful:', { secure_url: result.secure_url, public_id: result.public_id });
          resolve(result);
        }
      ).end(req.body);
    });
    res.json({ secure_url: result.secure_url, public_id: result.public_id });
  } catch (err) {
    console.error('Upload endpoint error:', err.message, err.stack);
    res.status(500).json({ error: `Failed to upload to Cloudinary: ${err.message}` });
  }
});

// --- Delete Endpoint ---
app.post('/delete', async (req, res) => {
  const { publicId, resourceType } = req.body;
  console.log('Delete request:', { publicId, resourceType });
  try {
    if (!publicId || !resourceType) {
      return res.status(400).json({ error: 'publicId and resourceType are required' });
    }
    const result = await deleteCloudinaryFile(publicId, resourceType);
    res.json(result);
  } catch (err) {
    console.error('Delete error:', err.message, err.stack);
    res.status(500).json({ error: `Failed to delete resource: ${err.message}` });
  }
});

// --- Create Room Endpoint ---
app.post('/create-room', async (req, res) => {
  // --- FIX 1: Added 'creatorName' to the request body ---
  const { roomName, creatorUid, creatorName, isPublic } = req.body;
  console.log('Create room request:', { roomName, creatorUid, creatorName, isPublic });
  try {
    if (!roomName || !creatorUid) {
      return res.status(400).json({ error: 'Room name and creator UID are required' });
    }
    const roomCode = nanoid();
    const safeRoomCode = roomCode.toUpperCase();
    const roomRef = admin.database().ref(`rooms/${safeRoomCode}`);
    await roomRef.set({
      name: roomName,
      createdBy: creatorUid,
      isPublic,
      createdAt: admin.database.ServerValue.TIMESTAMP,
      currentTrack: null,
      isPlaying: false,
      playbackPosition: 0,
      // --- FIX 2: Created a consistent participant object for the host ---
      participants: { 
        [creatorUid]: { 
          displayName: creatorName || 'Anonymous' 
        } 
      },
    });
    console.log(`Room created: ${safeRoomCode}`);
    res.json({ roomCode: safeRoomCode });
  } catch (err) {
    console.error('Create room error:', err.message, err.stack, { code: err.code });
    res.status(500).json({ error: `Failed to create room: ${err.message}` });
  }
});

// --- Join Room Endpoint ---
app.post('/join-room', async (req, res) => {
  const { roomCode, userUid, userName } = req.body;
  console.log('Join room request:', { roomCode, userUid });
  try {
    if (!roomCode || !userUid) {
      return res.status(400).json({ error: 'Room code and user UID are required' });
    }
    const normalizedRoomCode = roomCode.toUpperCase();
    const roomRef = admin.database().ref(`rooms/${normalizedRoomCode}`);
    const snapshot = await roomRef.once('value');
    if (!snapshot.exists()) {
      console.log(`Room ${normalizedRoomCode} not found`);
      return res.status(404).json({ error: 'Room not found' });
    }
    const roomData = snapshot.val();
    if (roomData.participants && roomData.participants[userUid]) {
      console.log(`User ${userUid} already in room ${normalizedRoomCode}`);
      return res.json({ roomCode: normalizedRoomCode, roomName: roomData.name });
    }
    await roomRef.child('participants').update({ [userUid]: { displayName: userName || 'Anonymous' } });
    console.log(`User ${userUid} joined room ${normalizedRoomCode}`);
    res.json({ roomCode: normalizedRoomCode, roomName: roomData.name });
  } catch (err) {
    console.error('Join room error:', err.message, err.stack);
    res.status(500).json({ error: `Failed to join room: ${err.message}` });
  }
});

// --- Leave Room Endpoint ---
app.post('/leave-room', async (req, res) => {
  const { roomCode, userUid, isHost } = req.body;
  console.log('Leave room request:', { roomCode, userUid, isHost });
  try {
    if (!roomCode || !userUid) {
      return res.status(400).json({ error: 'Room code and user UID are required' });
    }
    const normalizedRoomCode = roomCode.toUpperCase();
    const roomRef = admin.database().ref(`rooms/${normalizedRoomCode}`);
    const snapshot = await roomRef.once('value');
    if (!snapshot.exists()) {
      console.log(`Room ${normalizedRoomCode} not found`);
      return res.status(404).json({ error: 'Room not found' });
    }
    if (isHost) {
      await roomRef.remove();
      console.log(`Room ${normalizedRoomCode} deleted by host ${userUid}`);
      res.json({ message: 'Room deleted successfully' });
    } else {
      await roomRef.child(`participants/${userUid}`).remove();
      console.log(`User ${userUid} left room ${normalizedRoomCode}`);
      res.json({ message: 'Left room successfully' });
    }
  } catch (err) {
    console.error('Leave room error:', err.message, err.stack);
    res.status(500).json({ error: `Failed to leave room: ${err.message}` });
  }
});

// --- Update Song Endpoint ---
app.post('/update-song', async (req, res) => {
  const { songId, title, artist, audioUrl, coverUrl, audioPublicId, coverPublicId, userUid } = req.body;
  console.log('Update song request:', { songId, title, artist, audioUrl, coverUrl, audioPublicId, coverPublicId, userUid });
  try {
    if (!songId || !userUid) {
      return res.status(400).json({ error: 'Song ID and user UID are required' });
    }
    const userRef = admin.database().ref(`users/${userUid}`);
    const userSnapshot = await userRef.once('value');
    console.log('User data check:', {
      userUid,
      exists: userSnapshot.exists(),
      role: userSnapshot.exists() ? userSnapshot.val().role : null,
    });
    if (!userSnapshot.exists() || userSnapshot.val().role !== 'admin') {
      console.error('Unauthorized: User is not an admin');
      return res.status(403).json({ error: 'Unauthorized: Only admins can update songs' });
    }
    const songRef = admin.firestore().doc(`songs/${songId}`);
    const songDoc = await songRef.get();
    if (!songDoc.exists) {
      console.log(`Song ${songId} not found in Firestore`);
      return res.status(404).json({ error: 'Song not found' });
    }
    const songData = songDoc.data();
    console.log('Existing song data:', songData);
    const deletions = [];
    if (audioPublicId && audioPublicId !== songData.audioPublicId && songData.audioPublicId) {
      deletions.push(
        deleteCloudinaryFile(songData.audioPublicId, 'video')
          .then((result) => console.log(`Deleted old audio: ${songData.audioPublicId}`, result))
          .catch((err) => {
            console.error(`Failed to delete old audio ${songData.audioPublicId}:`, err.message);
            throw err;
          })
      );
    }
    if (coverPublicId && coverPublicId !== songData.coverPublicId && songData.coverPublicId) {
      deletions.push(
        deleteCloudinaryFile(songData.coverPublicId, 'image')
          .then((result) => console.log(`Deleted old cover: ${songData.coverPublicId}`, result))
          .catch((err) => {
            console.error(`Failed to delete old cover ${songData.coverPublicId}:`, err.message);
            throw err;
          })
      );
    }
    await Promise.all(deletions);
    const updateData = {
      title: title || songData.title,
      artist: artist || songData.artist,
      audioUrl: audioUrl || songData.audioUrl,
      coverUrl: coverUrl || songData.coverUrl,
      audioPublicId: audioPublicId || songData.audioPublicId || getPublicIdFromUrl(audioUrl) || null,
      coverPublicId: coverPublicId || songData.coverPublicId || getPublicIdFromUrl(coverUrl) || null,
      type: 'song',
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    await songRef.set(updateData, { merge: true });
    console.log(`Song ${songId} updated successfully`, updateData);
    res.json({ message: 'Song updated successfully', song: updateData });
  } catch (err) {
    console.error('Update song error:', err.message, err.stack);
    res.status(500).json({ error: `Failed to update song: ${err.message}` });
  }
});

// --- Delete Song Endpoint ---
app.post('/delete-song', async (req, res) => {
  const { songId, userUid } = req.body;
  console.log('Delete song request:', { songId, userUid });
  try {
    if (!songId || !userUid) {
      return res.status(400).json({ error: 'Song ID and user UID are required' });
    }
    const userRef = admin.database().ref(`users/${userUid}`);
    const userSnapshot = await userRef.once('value');
    console.log('User data check:', {
      userUid,
      exists: userSnapshot.exists(),
      role: userSnapshot.exists() ? userSnapshot.val().role : null,
    });
    if (!userSnapshot.exists() || userSnapshot.val().role !== 'admin') {
      console.error('Unauthorized: User is not an admin');
      return res.status(403).json({ error: 'Unauthorized: Only admins can delete songs' });
    }
    const songRef = admin.firestore().doc(`songs/${songId}`);
    const songDoc = await songRef.get();
    if (!songDoc.exists) {
      console.log(`Song ${songId} not found in Firestore`);
      return res.status(404).json({ error: 'Song not found' });
    }
    const songData = songDoc.data();
    console.log('Song data:', songData);
    const deletions = [];
    if (songData.audioPublicId) {
      deletions.push(
        deleteCloudinaryFile(songData.audioPublicId, 'video')
          .then((result) => console.log(`Deleted audio: ${songData.audioPublicId}`, result))
          .catch((err) => {
            console.error(`Failed to delete audio ${songData.audioPublicId}:`, err.message);
            throw err;
          })
      );
    }
    if (songData.coverPublicId) {
      deletions.push(
        deleteCloudinaryFile(songData.coverPublicId, 'image')
          .then((result) => console.log(`Deleted cover: ${songData.coverPublicId}`, result))
          .catch((err) => {
            console.error(`Failed to delete cover ${songData.coverPublicId}:`, err.message);
            throw err;
          })
      );
    }
    await Promise.all(deletions);
    await songRef.delete();
    console.log(`Song ${songId} deleted from Firestore`);
    const playlistsRef = admin.firestore().collection('playlists');
    const playlistDocs = await playlistsRef.where('songs', 'array-contains', songId).get();
    console.log(`Found ${playlistDocs.size} playlists containing song ${songId}`);
    const playlistUpdates = playlistDocs.docs.map(async (doc) => {
      const playlist = doc.data();
      const updatedSongs = playlist.songs.filter((id) => id !== songId);
      await doc.ref.update({ songs: updatedSongs });
      console.log(`Removed song ${songId} from playlist ${doc.id}`);
    });
    await Promise.all(playlistUpdates);
    console.log(`Song ${songId} deleted successfully`);
    res.json({ message: 'Song deleted successfully' });
  } catch (err) {
    console.error('Delete song error:', err.message, err.stack);
    res.status(500).json({ error: `Failed to delete song: ${err.message}` });
  }
});

// --- Fix Songs Endpoint ---
app.post('/fix-songs', async (req, res) => {
  const { userUid } = req.body;
  console.log('Fix songs request:', { userUid });
  try {
    if (!userUid) {
      return res.status(400).json({ error: 'User UID is required' });
    }
    const userRef = admin.database().ref(`users/${userUid}`);
    const userSnapshot = await userRef.once('value');
    console.log('User data check:', {
      userUid,
      exists: userSnapshot.exists(),
      role: userSnapshot.exists() ? userSnapshot.val().role : null,
    });
    if (!userSnapshot.exists() || userSnapshot.val().role !== 'admin') {
      console.error('Unauthorized: User is not an admin');
      return res.status(403).json({ error: 'Unauthorized: Only admins can fix songs' });
    }
    const songsRef = admin.firestore().collection('songs');
    const songsSnapshot = await songsRef.get();
    console.log(`Found ${songsSnapshot.size} songs to check for type field`);
    const updates = songsSnapshot.docs.map(async (doc) => {
      const songData = doc.data();
      if (!songData.type) {
        console.log(`Adding type: "song" to song ${doc.id}`);
        await doc.ref.update({ type: 'song', updatedAt: admin.firestore.FieldValue.serverTimestamp() });
      } else {
        console.log(`Song ${doc.id} already has type: ${songData.type}`);
      }
    });
    await Promise.all(updates);
    console.log('Finished fixing songs');
    res.json({ message: 'Songs updated with type: "song"' });
  } catch (err) {
    console.error('Fix songs error:', err.message, err.stack);
    res.status(500).json({ error: `Failed to fix songs: ${err.message}` });
  }
});

// --- NEW: Kick User Endpoint ---
app.post('/kick-user', async (req, res) => {
  const { roomCode, hostUid, userToKickUid } = req.body;
  console.log('Kick user request:', { roomCode, hostUid, userToKickUid });

  try {
    if (!roomCode || !hostUid || !userToKickUid) {
      return res.status(400).json({ error: 'Room code, host UID, and user to kick UID are required' });
    }

    const normalizedRoomCode = roomCode.toUpperCase();
    const roomRef = admin.database().ref(`rooms/${normalizedRoomCode}`);
    const snapshot = await roomRef.once('value');

    if (!snapshot.exists()) {
      return res.status(404).json({ error: 'Room not found' });
    }

    const roomData = snapshot.val();

    // Security Check: Verify that the person making the request is the room creator.
    if (roomData.createdBy !== hostUid) {
      console.error(`Unauthorized kick attempt by ${hostUid} in room created by ${roomData.createdBy}`);
      return res.status(403).json({ error: 'Unauthorized: Only the room host can kick users.' });
    }

    if (hostUid === userToKickUid) {
      return res.status(400).json({ error: 'Host cannot kick themselves.' });
    }

    // Remove the user from the participants list in Firebase
    await roomRef.child(`participants/${userToKickUid}`).remove();
    console.log(`User ${userToKickUid} was kicked from room ${normalizedRoomCode} by host ${hostUid}`);
    
    res.json({ message: 'User kicked successfully.' });
  } catch (err) {
    console.error('Kick user error:', err.message, err.stack);
    res.status(500).json({ error: `Failed to kick user: ${err.message}` });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
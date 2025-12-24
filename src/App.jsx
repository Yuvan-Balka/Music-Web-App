import React, { useContext } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, AuthContext } from './context/AuthContext.js';
import { AudioProvider, AudioContext } from './context/AudioContext.js';
import { NotificationProvider } from './context/NotificationContext.js';
import { ToastContainer, Zoom } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AnimatePresence } from 'framer-motion';
import Profile from './pages/Profile.jsx';
import AdminPanel from './pages/AdminPanel.jsx';
import TuneTogether from './components/TuneTogether.jsx';
import Discover from './pages/Discover.jsx';
import Search from './pages/Search.jsx';
import Playlists from './pages/Playlists.jsx';
import PlaylistDetail from './pages/PlaylistDetail.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
// REMOVED LikedSongs import
// REMOVED History import
import Navbar from './components/Navbar.jsx';
import MusicPlayer from './components/MusicPlayer.jsx';
import AmbientPlayer from './components/AmbientPlayer.jsx';
import AmbientMixer from './components/AmbientMixer.jsx';
import Spinner from './components/Spinner.jsx';

const AppContent = () => {
    const { isAmbientMixerOpen } = useContext(AudioContext);
    const { user, loading: authLoading } = useContext(AuthContext);

    if (authLoading) {
        return (
            <div className="flex justify-center items-center min-h-screen">
                <Spinner />
            </div>
        );
    }

    return (
        <Router>
            <div className="flex flex-col min-h-screen relative overflow-hidden bg-gray-900">
                <Navbar />
                <AnimatePresence>
                    {isAmbientMixerOpen && <AmbientMixer />}
                </AnimatePresence>
                <main className="flex-grow pb-52 md:pb-32 relative z-10">
                    <Routes>
                        {/* Public routes */}
                        <Route path="/" element={<Home />} />
                        <Route path="/discover" element={<Discover />} />
                        <Route path="/search" element={<Search />} />
                        <Route path="/login" element={<Login />} />
                        <Route path="/signup" element={<Signup />} />

                        {/* Logged-in routes */}
                        {user && (
                            <>
                                <Route path="/profile" element={<Profile />} />
                                <Route path="/playlists" element={<Playlists />} />
                                <Route path="/playlists/:id" element={<PlaylistDetail />} />
                                {/* REMOVED /liked-songs route */}
                                {/* REMOVED /history route */}
                                <Route path="/tunetogether" element={<TuneTogether />} />
                                <Route path="/admin" element={<AdminPanel />} />
                            </>
                        )}

                        {/* Redirects */}
                        {!user && (
                            <>
                                <Route path="/profile" element={<Navigate to="/login" replace />} />
                                <Route path="/playlists" element={<Navigate to="/login" replace />} />
                                <Route path="/playlists/:id" element={<Navigate to="/login" replace />} />
                                {/* REMOVED /liked-songs redirect */}
                                {/* REMOVED /history redirect */}
                                <Route path="/tunetogether" element={<Navigate to="/login" replace />} />
                                <Route path="/admin" element={<Navigate to="/login" replace />} />
                            </>
                        )}
                        {/* <Route path="*" element={<NotFoundComponent />} /> */}
                    </Routes>
                </main>
            </div>
            <MusicPlayer />
            <AmbientPlayer />
            <ToastContainer transition={Zoom} position="bottom-center" theme="dark" />
        </Router>
    );
}

const App = () => {
    return (
        <NotificationProvider>
            <AuthProvider>
                <AudioProvider>
                    <AppContent />
                </AudioProvider>
            </AuthProvider>
        </NotificationProvider>
    );
};

export default App;
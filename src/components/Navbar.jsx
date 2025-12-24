import React, { useContext, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext.js';
import { AudioContext } from '../context/AudioContext.js';
import { NotificationContext } from '../context/NotificationContext.js';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase/firebaseConfig.js';
import { motion, AnimatePresence } from 'framer-motion';
// Removed Clock, kept Heart as it might be used elsewhere
import { Menu, X, Waves, Heart } from 'lucide-react';

const Navbar = () => {
    const { user, role } = useContext(AuthContext);
    const { isAmbientMixerOpen, setIsAmbientMixerOpen, setActiveAmbientSound, isMixerCollapsed, setIsMixerCollapsed } = useContext(AudioContext);
    const { showError, showSuccess } = useContext(NotificationContext);
    const navigate = useNavigate();
    const [isMenuOpen, setIsMenuOpen] = useState(false);

    const handleToggleAmbientMixer = () => {
        setIsAmbientMixerOpen(!isAmbientMixerOpen);
        setIsMixerCollapsed(false);
        if (isAmbientMixerOpen) {
            setActiveAmbientSound(null);
        }
    };

    const handleSignOut = async () => {
        try {
            await signOut(auth);
            showSuccess('Signed out successfully');
            setIsMenuOpen(false);
            navigate('/');
        } catch (err) {
            showError('Failed to sign out: ' + err.message);
        }
    };

    // Base links available to everyone
    const baseNavLinks = [
        { title: 'Home', path: '/' },
        { title: 'Discover', path: '/discover' },
        { title: 'Search', path: '/search' },
    ];

    // Links available only when logged in (REMOVED Liked Songs & History)
    const userNavLinks = user ? [
        { title: 'Playlists', path: '/playlists' },
        { title: 'TuneTogether', path: '/tunetogether' },
        { title: 'Profile', path: '/profile' }, // Profile link remains
    ] : [];

    // Admin link
    const adminNavLink = user && role === 'admin' ? [{ title: 'Admin', path: '/admin' }] : [];

    const allNavLinks = [...baseNavLinks, ...userNavLinks, ...adminNavLink];
    const desktopNavLinks = [...baseNavLinks, ...userNavLinks]; // Use this for desktop structure

    return (
        <motion.nav
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}
            className="bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 p-4 sticky top-0 z-[60] shadow-xl font-sans border-b border-gray-700/50"
        >
            <div className="container mx-auto flex justify-between items-center">
                {/* Logo */}
                <Link to="/" className="text-2xl font-bold text-purple-300 hover:text-purple-200 transition-colors duration-200 flex items-center">
                    Music Garage
                </Link>

                {/* Desktop Menu */}
                <ul className="hidden md:flex items-center space-x-1 lg:space-x-2">
                    {desktopNavLinks.map((item) => (
                        <li key={item.title}>
                            <Link
                                to={item.path}
                                className="text-gray-300 hover:text-purple-300 transition-colors duration-200 px-3 py-1.5 rounded-md text-sm font-medium flex items-center"
                            >
                                {item.icon} {item.title}
                            </Link>
                        </li>
                    ))}
                    {role === 'admin' && (
                        <li>
                            <Link to="/admin" className="text-gray-300 hover:text-purple-300 transition-colors duration-200 px-3 py-1.5 rounded-md text-sm font-medium">Admin</Link>
                        </li>
                    )}
                    <li>
                        <button
                            onClick={handleToggleAmbientMixer}
                            className={`p-2 rounded-full transition-all duration-200 ${isAmbientMixerOpen ? 'bg-purple-600 text-white shadow-lg ring-2 ring-purple-400/50' : 'text-gray-400 hover:text-purple-300 hover:bg-gray-700/50'}`}
                            title="Toggle Ambient Effects"
                        >
                            <Waves size={20} />
                        </button>
                    </li>
                    {user ? (
                        <li><motion.button onClick={handleSignOut} className="btn-danger !py-1.5 !px-4 text-sm" whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }}>Sign Out</motion.button></li>
                    ) : (
                        <>
                            <li><Link to="/login" className="btn-primary !py-1.5 !px-4 text-sm">Login</Link></li>
                            <li><Link to="/signup" className="btn-primary !py-1.5 !px-4 text-sm">Sign Up</Link></li>
                        </>
                    )}
                </ul>

                {/* Mobile Menu Button */}
                <div className="md:hidden flex items-center gap-2">
                    <button
                        onClick={handleToggleAmbientMixer}
                        className={`p-2 rounded-full transition-all duration-200 ${isAmbientMixerOpen ? 'bg-purple-600 text-white shadow-lg ring-2 ring-purple-400/50' : 'text-gray-400 hover:text-purple-300 hover:bg-gray-700/50'}`}
                    >
                        <Waves size={24} />
                    </button>
                    <button onClick={() => setIsMenuOpen(!isMenuOpen)} className="text-gray-300 hover:text-white p-1">
                        {isMenuOpen ? <X size={28} /> : <Menu size={28} />}
                    </button>
                </div>
            </div>

            {/* Mobile Menu Dropdown */}
            <AnimatePresence>
                {isMenuOpen && (
                    <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.3, ease: "easeInOut" }}
                        className="md:hidden absolute top-full left-0 w-full bg-gray-800 shadow-lg z-50 overflow-hidden"
                    >
                        <ul className="flex flex-col items-center p-4 space-y-3">
                            {allNavLinks.map((item) => ( // Use allNavLinks which includes admin if applicable
                                <li key={item.title} className="w-full">
                                    <Link
                                        to={item.path}
                                        className="text-gray-300 hover:text-purple-300 text-lg block text-center py-2 w-full rounded hover:bg-gray-700/50 flex items-center justify-center"
                                        onClick={() => setIsMenuOpen(false)}
                                    >
                                        {item.icon} {item.title}
                                    </Link>
                                </li>
                            ))}
                            {user ? (
                                <li className="w-full pt-2 border-t border-gray-700/50"><motion.button onClick={handleSignOut} className="btn-danger w-full">Sign Out</motion.button></li>
                            ) : (
                                <div className="flex flex-col space-y-2 w-full pt-2 border-t border-gray-700/50">
                                    <li><Link to="/login" className="btn-primary w-full text-center block" onClick={() => setIsMenuOpen(false)}>Login</Link></li>
                                    <li><Link to="/signup" className="btn-primary w-full text-center block" onClick={() => setIsMenuOpen(false)}>Sign Up</Link></li>
                                </div>
                            )}
                        </ul>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.nav>
    );
};

export default Navbar;
import React, { useContext } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import { NotificationContext } from '../context/NotificationContext.js';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';

const Home = () => {
  const { user, role } = useContext(AuthContext);
  const { showError } = useContext(NotificationContext);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ animation: 'fade-in' }}
      className="container mx-auto p-4 bg-gradient-to-b from-gray-900 to-gray-800 text-white font-sans"
    >
      <h1 className="text-3xl font-bold text-purple-300 mb-6">Welcome to Music Garage 🎵</h1>
      {user ? (
        <div className="space-y-6">
          <p className="text-lg text-gray-300">Hello, {user.displayName}! Your role is: {role}</p>
          <div className="flex flex-col sm:flex-row gap-4">
            <Link to="/discover" className="btn-primary flex-1 text-center">
              Discover Music
            </Link>
            {role === 'admin' && (
              <Link to="/admin" className="btn-primary flex-1 text-center">
                Admin Panel
              </Link>
            )}
            <Link to="/tunetogether" className="btn-primary flex-1 text-center">
              TuneTogether
            </Link>
          </div>
          {/* 🔥 FIX: REMOVED <AmbientMixer /> - IT IS NOW CORRECTLY PLACED IN App.jsx */}
        </div>
      ) : (
        <div className="text-center bg-gray-900/80 backdrop-blur-md rounded-lg p-6 shadow-lg border border-gray-700/50">
          <p className="text-lg text-gray-300 mb-4">Please log in to discover and enjoy music.</p>
          <div className="flex justify-center gap-4">
            <Link to="/login" className="btn-primary">
              Login
            </Link>
            <Link to="/signup" className="btn-primary">
              Sign Up
            </Link>
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default Home;
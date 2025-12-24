import React, { useContext, useState } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import { auth, googleProvider } from '../firebase/firebaseConfig.js';
import { signInWithPopup } from 'firebase/auth';
import { Navigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';

const Login = () => {
  const { user, loading } = useContext(AuthContext);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const signInWithGoogle = async () => {
    setSubmitting(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setError(null);
    } catch (err) {
      console.error('Sign-in error:', err);
      setError('Failed to sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.5 }}
        className="container mx-auto p-4 text-center"
      >
        <p className="text-lg">Loading...</p>
      </motion.div>
    );
  }

  if (user) {
    return <Navigate to="/" />;
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.5 }}
      className="container mx-auto p-4 max-w-md"
    >
      <h1 className="text-3xl font-bold mb-6 text-center">Login</h1>
      {error && <p className="text-red-500 mb-4 text-center">{error}</p>}
      <div className="bg-gray-700 rounded-lg p-6 shadow-md">
        <p className="text-lg mb-4 text-center">Sign in to access your music</p>
        <button
          onClick={signInWithGoogle}
          disabled={submitting}
          className={`btn btn-primary w-full ${submitting ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          {submitting ? 'Signing In...' : 'Sign In with Google'}
        </button>
        <p className="mt-4 text-center">
          Don't have an account?{' '}
          <Link to="/signup" className="text-blue-400 hover:underline">
            Sign Up
          </Link>
        </p>
      </div>
    </motion.div>
  );
};

export default Login;
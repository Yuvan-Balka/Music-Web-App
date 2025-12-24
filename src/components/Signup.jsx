import React, { useContext, useState } from 'react';
import { AuthContext } from '../context/AuthContext.js';
import { auth, googleProvider, rtdb } from '../firebase/firebaseConfig.js';
import { signInWithPopup, signInWithRedirect } from 'firebase/auth';
import { ref, set } from 'firebase/database';
import { Navigate, Link } from 'react-router-dom';
import axios from 'axios';
import { motion } from 'framer-motion';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:5000';

const Signup = () => {
  const { user, loading } = useContext(AuthContext);
  const [role, setRole] = useState('user');
  const [adminToken, setAdminToken] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const signUpWithGoogle = async () => {
    if (!role) {
      setError('Please select a role.');
      return;
    }
    if (role === 'admin' && !adminToken) {
      setError('Admin token is required.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await signInWithPopup(auth, googleProvider).catch((err) => {
        console.warn('signInWithPopup failed, trying signInWithRedirect:', err);
        return signInWithRedirect(auth, googleProvider); // Fallback to redirect
      });
      if (!result) return; // Redirect will handle the rest
      const newUser = result.user;
      await set(ref(rtdb, `users/${newUser.uid}`), {
        displayName: newUser.displayName || 'User',
        email: newUser.email,
        role: 'user',
        createdAt: Date.now(),
      });
      await axios.post(
        `${BACKEND_URL}/set-role`,
        {
          uid: newUser.uid,
          email: newUser.email,
          role,
          adminToken: role === 'admin' ? adminToken : null,
        },
        { headers: { 'Content-Type': 'application/json' } }
      );
      setError(null);
      setAdminToken('');
      setRole('user');
    } catch (err) {
      console.error('Sign-up or role assignment error:', err);
      setError(err.response?.data?.error || 'Failed to sign up: ' + err.message);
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
      <h1 className="text-3xl font-bold mb-6 text-center">Sign Up</h1>
      {error && <p className="text-red-500 mb-4 text-center">{error}</p>}
      <div className="bg-gray-700 rounded-lg p-6 shadow-md">
        <p className="text-lg mb-4 text-center">Create your account</p>
        <div className="mb-4">
          <label className="block text-white mb-2">Select Role:</label>
          <div className="flex space-x-4">
            <label className="flex items-center">
              <input
                type="radio"
                value="user"
                checked={role === 'user'}
                onChange={() => setRole('user')}
                className="mr-2"
              />
              User
            </label>
            <label className="flex items-center">
              <input
                type="radio"
                value="admin"
                checked={role === 'admin'}
                onChange={() => setRole('admin')}
                className="mr-2"
              />
              Admin
            </label>
          </div>
        </div>
        {role === 'admin' && (
          <input
            type="text"
            placeholder="Admin Token (from Firebase)"
            value={adminToken}
            onChange={(e) => setAdminToken(e.target.value)}
            className="border p-2 rounded-lg bg-gray-800 text-white w-full mb-4"
          />
        )}
        <button
          onClick={signUpWithGoogle}
          disabled={submitting}
          className={`btn btn-primary w-full ${submitting ? 'opacity-50 cursor-not-allowed' : ''}`}
        >
          {submitting ? 'Signing Up...' : 'Sign Up with Google'}
        </button>
        <p className="mt-4 text-center">
          Already have an account?{' '}
          <Link to="/login" className="text-blue-400 hover:underline">
            Login
          </Link>
        </p>
      </div>
    </motion.div>
  );
};

export default Signup;
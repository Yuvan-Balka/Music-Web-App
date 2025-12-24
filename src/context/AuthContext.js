import React, { createContext, useState, useEffect, useContext } from 'react';
import { auth, rtdb } from '../firebase/firebaseConfig.js';
import { onAuthStateChanged } from 'firebase/auth';
import { ref, onValue } from 'firebase/database';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      console.log('Auth state changed:', {
        uid: currentUser?.uid,
        email: currentUser?.email,
        authenticated: !!currentUser,
        token: currentUser ? 'Token exists' : 'No token',
      });
      setUser(currentUser);
      setLoading(true);
      setError(null);

      if (currentUser) {
        try {
          const userRef = ref(rtdb, `users/${currentUser.uid}`);
          const unsubscribeRealtime = onValue(
            userRef,
            (snapshot) => {
              if (snapshot.exists()) {
                const userData = snapshot.val();
                console.log('Realtime Database user data:', {
                  uid: currentUser.uid,
                  role: userData.role,
                  email: userData.email,
                  displayName: userData.displayName,
                });
                setRole(userData.role || 'user');
              } else {
                console.error('Realtime Database user data does not exist for UID:', currentUser.uid);
                setRole('user');
                setError('User data not found in Realtime Database');
              }
              setLoading(false);
            },
            (err) => {
              console.error('Realtime Database role fetch error:', err.message);
              setError('Failed to fetch user role: ' + err.message);
              setRole('user');
              setLoading(false);
            }
          );
          return unsubscribeRealtime;
        } catch (err) {
          console.error('Auth setup error:', err.message);
          setError('Auth error: ' + err.message);
          setRole('user');
          setLoading(false);
        }
      } else {
        setRole(null);
        setLoading(false);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  return (
    <AuthContext.Provider value={{ user, role, loading, error }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
import React, { createContext, useContext } from 'react';
import { toast } from 'react-toastify';
// --- FIX: Import the 'Info' icon ---
import { CheckCircle, AlertTriangle, Info } from 'lucide-react';

export const NotificationContext = createContext();

const toastOptions = {
  position: 'bottom-center',
  autoClose: 3000,
  hideProgressBar: true,
  closeOnClick: true,
  pauseOnHover: true,
  draggable: true,
  theme: 'dark',
};

export const NotificationProvider = ({ children }) => {
  const showSuccess = (message) => {
    toast.success(message, {
      ...toastOptions,
      icon: <CheckCircle className="text-green-400" />,
    });
  };

  const showError = (message) => {
    toast.error(message, {
      ...toastOptions,
      icon: <AlertTriangle className="text-red-400" />,
    });
  };

  // --- FIX: Add the missing showInfo function ---
  const showInfo = (message) => {
    toast.info(message, {
      ...toastOptions,
      icon: <Info className="text-blue-400" />,
    });
  };

  return (
    // --- FIX: Add showInfo to the provider's value ---
    <NotificationContext.Provider value={{ showSuccess, showError, showInfo }}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotification must be used within a NotificationProvider');
  }
  return context;
};
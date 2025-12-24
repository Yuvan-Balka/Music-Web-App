import React from 'react';
import { motion } from 'framer-motion';

const Spinner = () => (
  <motion.div
    className="flex justify-center items-center"
    animate={{ rotate: 360 }}
    transition={{ repeat: Infinity, duration: 1, ease: 'linear' }}
  >
    <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full" />
  </motion.div>
);

export default Spinner;
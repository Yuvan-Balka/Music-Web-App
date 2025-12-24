import React, { useRef, useEffect, useContext } from 'react';
import { AudioContext } from '../context/AudioContext';

const AmbientPlayer = () => {
  const { activeAmbientSound, ambientVolume } = useContext(AudioContext);
  const audioRef = useRef(new Audio());

  useEffect(() => {
    const audio = audioRef.current;
    if (activeAmbientSound && activeAmbientSound.audioUrl) {
      if (audio.src !== activeAmbientSound.audioUrl) {
        audio.src = activeAmbientSound.audioUrl;
        audio.loop = true;
      }
      audio.volume = ambientVolume;
      audio.play().catch(e => console.error("Ambient audio play failed:", e));
    } else {
      audio.pause();
      audio.src = '';
    }
  }, [activeAmbientSound, ambientVolume]);

  return null;
};

export default AmbientPlayer;
import React, { useEffect, useRef, useCallback } from 'react';

const FusionVisualizer = ({ isPlaying }) => {
  const canvasRef = useRef(null);
  const animationFrameId = useRef();

  const animate = useCallback((canvas, ctx, waves) => {
    let frame = 0;
    const draw = () => {
      frame++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // This makes the colors blend and glow where they overlap
      ctx.globalCompositeOperation = 'lighter';

      // Animate each wave
      waves.forEach(wave => {
        ctx.strokeStyle = wave.color;
        ctx.lineWidth = wave.lineWidth;
        ctx.beginPath();
        
        for (let x = 0; x < canvas.width; x++) {
          const time = frame * wave.speed;
          const y = (canvas.height / 2) + wave.amplitude * Math.sin((x * wave.frequency) + time);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      });

      animationFrameId.current = requestAnimationFrame(draw);
    };
    draw();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas.parentElement) return;

    const ctx = canvas.getContext('2d');
    // Use device pixel ratio for sharper lines on high-res displays
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    
    // Define the properties of our "fused" waves for a premium look
    const waves = [
      { color: 'rgba(168, 85, 247, 0.6)', lineWidth: 2, amplitude: 25, frequency: 0.02, speed: 0.015 },
      { color: 'rgba(216, 180, 254, 0.5)', lineWidth: 2, amplitude: 30, frequency: 0.015, speed: -0.01 },
      { color: 'rgba(240, 171, 252, 0.4)', lineWidth: 3, amplitude: 40, frequency: 0.01, speed: 0.008 },
    ];

    if (isPlaying) {
      animate(canvas, ctx, waves);
    } else {
      // Clear the animation when paused
      cancelAnimationFrame(animationFrameId.current);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }

    return () => cancelAnimationFrame(animationFrameId.current);
  }, [isPlaying, animate]);

  return <canvas ref={canvasRef} style={{ width: '100%', height: '100%' }} />;
};

export default FusionVisualizer;
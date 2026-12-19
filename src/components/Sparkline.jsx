import React, { useEffect, useRef } from 'react';
import { getSnapshot, subscribe } from '../data/marketDataSource.js';

// Tiny canvas sparkline used in the Markets list. It subscribes to the
// market engine itself and redraws on every tick.
export default function Sparkline({ symbolId, up, width = 70, height = 28 }) {
  const ref = useRef(null);

  useEffect(() => {
    function draw() {
      const canvas = ref.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const pts = getSnapshot(symbolId).candles.slice(-40).map((c) => c.c);
      if (pts.length < 2) return;
      const min = Math.min(...pts);
      const max = Math.max(...pts);
      const span = max - min || min * 0.001;
      const x = (i) => (i / (pts.length - 1)) * (width - 2) + 1;
      const y = (v) => height - 2 - ((v - min) / span) * (height - 5);

      const color = up ? '#00C875' : '#FF3B5C';
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(x(i), y(p)) : ctx.moveTo(x(i), y(p))));
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, up ? 'rgba(0,200,117,0.20)' : 'rgba(255,59,92,0.20)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.lineTo(x(pts.length - 1), height);
      ctx.lineTo(x(0), height);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
    }
    draw();
    return subscribe(draw);
  }, [symbolId, up, width, height]);

  return (
    <canvas
      ref={ref}
      style={{ width, height }}
      className="shrink-0 rounded"
      aria-hidden="true"
    />
  );
}

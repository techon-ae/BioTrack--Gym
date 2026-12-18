import React, { useEffect, useRef } from "react";

// The app's own colours, not a rainbow: ink, brand blue, a light blue and one gold.
const COLORS = ["#1b1f27", "#2f6bff", "#9db8ff", "#f2b632"];

interface Piece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  spin: number;
  angle: number;
}

const piece = (x: number, y: number, vx: number, vy: number): Piece => ({
  x,
  y,
  vx,
  vy,
  size: 6 + Math.random() * 8,
  color: COLORS[Math.floor(Math.random() * COLORS.length)],
  spin: (Math.random() - 0.5) * 0.4,
  angle: Math.random() * Math.PI * 2,
});

/**
 * A full-screen confetti show drawn on one canvas: two cannons fire from the bottom corners, twice,
 * in the app colours for about 5 seconds. Nothing is installed; it stops by itself and does not catch clicks.
 */
export const Confetti: React.FC<{ seconds?: number }> = ({ seconds = 5 }) => {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dpr = window.devicePixelRatio || 1;
    const resize = () => {
      el.width = window.innerWidth * dpr;
      el.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const W = () => window.innerWidth;
    const H = () => window.innerHeight;
    const pieces: Piece[] = [];
    const cannon = (fromLeft: boolean) => {
      for (let i = 0; i < 45; i++) {
        const power = 14 + Math.random() * 14;
        const aim = -(Math.PI / 2) + (fromLeft ? 1 : -1) * (0.25 + Math.random() * 0.55);
        pieces.push(piece(fromLeft ? 0 : W(), H(), Math.cos(aim) * power, Math.sin(aim) * power));
      }
    };
    cannon(true);
    cannon(false);
    const bursts = [window.setTimeout(() => (cannon(true), cannon(false)), 1100)];

    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      ctx.clearRect(0, 0, W(), H());
      for (let i = pieces.length - 1; i >= 0; i--) {
        const p = pieces[i];
        p.vy += 0.32;
        p.vx *= 0.985;
        p.vy *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        p.angle += p.spin;
        if (p.y > H() + 30) {
          pieces.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.globalAlpha = Math.min(1, Math.max(0, seconds - t));
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
      if (t < seconds) frame = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, W(), H());
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      bursts.forEach(window.clearTimeout);
      window.removeEventListener("resize", resize);
    };
  }, [seconds]);

  return <canvas ref={canvas} aria-hidden className="pointer-events-none fixed inset-0 z-50 h-full w-full" />;
};

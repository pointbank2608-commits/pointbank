import { useEffect, useRef } from 'react';
import { gameClock } from '../lib/gameClock';

const panels = ['#ffcd42', '#f9648e', '#9270db', '#30c699', '#ff9457', '#39bff5'];

// Orthographic projection of the six seams. Only draw the front hemisphere,
// from the visible pole to the rim, with the light fixed in screen space.
function draw(ctx: CanvasRenderingContext2D, angle: number) {
  const radius = ctx.canvas.width / 2;
  const side = Math.cos(angle) >= 0 ? 1 : -1;
  const x = Math.sin(angle) * side;
  const z = Math.max(.0001, Math.abs(Math.cos(angle)));
  ctx.setTransform(radius, 0, 0, radius, radius, radius);
  ctx.save();
  ctx.rotate(-.72);
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.clip();

  function seam(i: number, reverse: boolean) {
    const longitude = i * Math.PI / 3 + angle * .63;
    const u = Math.cos(longitude) * side, v = Math.sin(longitude);
    const end = Math.atan2(z, x * u);
    for (let j = 0; j <= 64; j++) {
      const t = end * (reverse ? 64 - j : j) / 64;
      ctx.lineTo(x * Math.cos(t) + z * u * Math.sin(t), v * Math.sin(t));
    }
    return Math.atan2(v * z, u);
  }

  panels.forEach((color, i) => {
    ctx.beginPath();
    const start = seam(i, false);
    const longitude = (i + 1) * Math.PI / 3 + angle * .63;
    ctx.arc(0, 0, 1, start, Math.atan2(z * Math.sin(longitude), side * Math.cos(longitude)), side < 0);
    seam(i + 1, true);
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineWidth = .004;
    ctx.fill();
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.ellipse(x * .98, 0, .175 * z, .175, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#f9fcff';
  ctx.fill();
  ctx.restore();
}

export default function BeachBall({ phase }: { phase: 'idle' | 'active' | 'revealed' }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const angle = useRef(-.3);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    if (phase === 'idle') return draw(ctx, angle.current);
    const spinning = phase === 'active';
    const start = gameClock.now(), initial = angle.current;
    let frame = 0;
    const paint = () => {
      const elapsed = gameClock.now() - start;
      const t = Math.min(elapsed / 280, 1);
      angle.current = initial + (spinning ? elapsed : 280 * (t - t * t / 2)) * .0026;
      if (!gameClock.paused()) draw(ctx, angle.current);
      if (spinning || t < 1) frame = requestAnimationFrame(paint);
    };
    paint();
    return () => cancelAnimationFrame(frame);
  }, [phase]);
  return <canvas ref={canvas} width="896" height="896" aria-hidden="true" />;
}

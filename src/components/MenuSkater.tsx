import { useEffect, useRef } from 'react';
import { PAPER_THEMES, drawSkater } from '../game/inkDrawing';
import { computePose } from '../game/Pose';
import { PHYSICS } from '../game/physicsConfig';

/** Logical drawing size; the canvas is scaled to its CSS width. */
const W = 320;
const H = 120;
const BOARD = { x: 150, y: 72 };
const GROUND_Y = BOARD.y + PHYSICS.wheel.offsetY + PHYSICS.wheel.radius;
/** Pretend ground speed in px/s; drives the wheels, ground ticks and speed lines. */
const SPEED = 260;

/** Horizontal streaks that blow past the skater. `lane` is a y position, `speed` a multiple of SPEED. */
const STREAKS = [
  { y: 20, len: 46, speed: 1.6, offset: 0 },
  { y: 34, len: 30, speed: 1.2, offset: 140 },
  { y: 50, len: 58, speed: 1.9, offset: 60 },
  { y: 64, len: 26, speed: 1.3, offset: 220 },
  { y: 80, len: 40, speed: 1.7, offset: 100 },
  { y: 98, len: 34, speed: 1.4, offset: 20 },
  { y: 108, len: 22, speed: 1.1, offset: 180 },
];

function frame(ctx: CanvasRenderingContext2D, cssW: number, dpr: number, t: number): void {
  const theme = PAPER_THEMES.lined;
  const scale = (cssW / W) * dpr;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = theme.ink;

  // Speed lines, drawn behind the skater, streaming right to left.
  ctx.lineWidth = 2;
  for (const s of STREAKS) {
    const span = W + s.len * 2;
    const x = W + s.len - ((s.offset + t * SPEED * s.speed) % span);
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(x, s.y);
    ctx.lineTo(x + s.len, s.y);
    ctx.stroke();
  }

  // Ground: a solid ink line with ticks scrolling underneath it.
  ctx.globalAlpha = 1;
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.lineTo(W, GROUND_Y);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  const gap = 46;
  const shift = (t * SPEED) % gap;
  for (let x = W + gap - shift; x > -gap; x -= gap) {
    ctx.moveTo(x, GROUND_Y + 9);
    ctx.lineTo(x - 14, GROUND_Y + 9);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  // The same skater, board and pose the game draws.
  const bob = Math.sin(t * 7) * 0.6;
  const wheelSpin = (t * SPEED) / PHYSICS.wheel.radius;
  const { offsetX, offsetY } = PHYSICS.wheel;
  const board = { x: BOARD.x, y: BOARD.y + bob, angle: 0 };
  const pose = computePose({
    crouch: 0.15 + Math.sin(t * 3) * 0.04,
    extend: 0,
    landing: 0,
    lean: 0.4,
    facing: 1,
  });
  drawSkater(
    ctx,
    {
      board,
      front: { x: board.x + offsetX, y: board.y + offsetY, angle: wheelSpin },
      rear: { x: board.x - offsetX, y: board.y + offsetY, angle: wheelSpin },
    },
    pose,
    { theme },
  );
}

/** The main-menu skater: the in-game drawing, riding at speed with streaming motion lines. */
export function MenuSkater(): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let cssW = 0;
    let dpr = 1;
    const resize = (): void => {
      cssW = canvas.getBoundingClientRect().width || W;
      dpr = Math.min(3, window.devicePixelRatio || 1);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssW * (H / W) * dpr);
    };
    const observer = new ResizeObserver(() => {
      resize();
      if (still) frame(ctx, cssW, dpr, 0.4);
    });
    observer.observe(canvas);
    resize();
    const start = performance.now();
    const loop = (now: number): void => {
      frame(ctx, cssW, dpr, (now - start) / 1000);
      raf = requestAnimationFrame(loop);
    };
    if (still) frame(ctx, cssW, dpr, 0.4);
    else raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return <canvas ref={ref} className="menu-skater" aria-hidden="true" />;
}

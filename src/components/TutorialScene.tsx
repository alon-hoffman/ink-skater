import { useEffect, useRef } from 'react';
import {
  PAPER_THEMES,
  drawFlag,
  drawSkater,
  drawStrokeInk,
  type PaperTheme,
} from '../game/inkDrawing';
import { computePose, type Pose } from '../game/Pose';
import { PHYSICS } from '../game/physicsConfig';
import type { Stroke, Vec2 } from '../levels/levelTypes';

/** Logical drawing size; the canvas is scaled to its CSS width. */
const W = 320;
const H = 150;

export type TutorialSceneName = 'goal' | 'jump' | 'crash' | 'trick' | 'editor';

type Ground = (x: number) => number;

const theme: PaperTheme = PAPER_THEMES.lined;
const REST = PHYSICS.wheel.offsetY + PHYSICS.wheel.radius + PHYSICS.terrain.halfThickness;

let strokeCount = 0;
function terrain(ground: Ground, from: number, to: number): Stroke {
  const points: Vec2[] = [];
  for (let x = from; x <= to; x += 8) points.push({ x, y: ground(x) });
  points.push({ x: to, y: ground(to) });
  strokeCount += 1;
  return { id: `tutorial-${strokeCount}`, points };
}

interface Rider {
  x: number;
  y: number;
  angle: number;
  pose: Pose;
}

const stand = (over: Partial<Parameters<typeof computePose>[0]> = {}): Pose =>
  computePose({ crouch: 0.1, extend: 0, landing: 0, lean: 0, facing: 1, ...over });

/** A skater whose wheels rest on `ground` at board-centre x. */
function riderOn(ground: Ground, x: number, pose: Pose): Rider {
  const slope = (ground(x + 4) - ground(x - 4)) / 8;
  const angle = Math.atan(slope);
  const gy = ground(x);
  // Move the board centre up the surface normal by the wheel-rest height.
  return { x: x + Math.sin(angle) * REST, y: gy - Math.cos(angle) * REST, angle, pose };
}

function drawRider(ctx: CanvasRenderingContext2D, r: Rider, alpha = 1): void {
  const { offsetX, offsetY } = PHYSICS.wheel;
  const cos = Math.cos(r.angle);
  const sin = Math.sin(r.angle);
  const wheel = (ox: number, spin: number): { x: number; y: number; angle: number } => ({
    x: r.x + ox * cos - offsetY * sin,
    y: r.y + ox * sin + offsetY * cos,
    angle: spin,
  });
  drawSkater(
    ctx,
    {
      board: { x: r.x, y: r.y, angle: r.angle },
      front: wheel(offsetX, 0.5),
      rear: wheel(-offsetX, 0.5),
    },
    r.pose,
    { theme, alpha },
  );
}

function drawTrail(ctx: CanvasRenderingContext2D, from: Vec2, ctrl: Vec2, to: Vec2): void {
  ctx.save();
  ctx.strokeStyle = theme.ink;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.setLineDash([2, 8]);
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.quadraticCurveTo(ctrl.x, ctrl.y, to.x, to.y);
  ctx.stroke();
  ctx.restore();
}

function drawNote(
  ctx: CanvasRenderingContext2D,
  text: string,
  at: Vec2,
  font: string,
  color: string,
): void {
  ctx.save();
  ctx.font = `700 22px ${font}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.fillText(text, at.x, at.y);
  ctx.restore();
}

function drawGround(ctx: CanvasRenderingContext2D, ground: Ground, from: number, to: number): void {
  drawStrokeInk(ctx, terrain(ground, from, to), { color: theme.ink });
}

function sceneGoal(ctx: CanvasRenderingContext2D, time: number): void {
  const ground: Ground = (x) => 112 - Math.sin((x - 20) / 55) * 8 + x * 0.04;
  drawGround(ctx, ground, 8, 312);
  const start = riderOn(ground, 66, stand({ crouch: 0.2, lean: 0.4 }));
  drawTrail(ctx, { x: 80, y: 58 }, { x: 150, y: 2 }, { x: 236, y: 52 });
  drawRider(ctx, start);
  drawFlag(ctx, { x: 262, y: ground(262) }, time, theme);
}

function sceneJump(ctx: CanvasRenderingContext2D): void {
  const ground: Ground = () => 118;
  drawGround(ctx, ground, 8, 312);
  // Charging on the left, launched on the right.
  drawRider(ctx, riderOn(ground, 70, stand({ crouch: 0.95 })));
  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(70, 78, 30, -Math.PI * 0.8, Math.PI * 0.35);
  ctx.stroke();
  ctx.restore();
  drawTrail(ctx, { x: 92, y: 84 }, { x: 150, y: 14 }, { x: 214, y: 56 });
  drawRider(ctx, { x: 236, y: 52, angle: -0.18, pose: stand({ crouch: 0.35, extend: 1 }) });
}

function sceneCrash(ctx: CanvasRenderingContext2D, font: string): void {
  const ground: Ground = (x) => 118 - 36 * Math.exp(-(((x - 150) / 34) ** 2));
  drawGround(ctx, ground, 8, 312);
  // Board flipped over the bump, head touching the ink.
  const top = ground(150);
  drawRider(ctx, { x: 152, y: top - 66, angle: Math.PI + 0.1, pose: stand({ crouch: 0.2 }) });
  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const [dx, dy] of [
    [-22, -4],
    [22, -4],
    [-14, -18],
    [14, -18],
  ] as const) {
    ctx.moveTo(152 + dx * 0.55, top - 6 + dy * 0.55);
    ctx.lineTo(152 + dx, top - 6 + dy);
  }
  ctx.stroke();
  ctx.restore();
  drawNote(ctx, '✕', { x: 252, y: 70 }, font, theme.accent);
}

function sceneTrick(ctx: CanvasRenderingContext2D, font: string): void {
  const ground: Ground = () => 126;
  drawGround(ctx, ground, 8, 312);
  drawTrail(ctx, { x: 64, y: 104 }, { x: 160, y: -20 }, { x: 256, y: 104 });
  const pose = stand({ crouch: 0.4, extend: 1 });
  // One flip, shown as the board turning through the air.
  drawRider(ctx, { x: 100, y: 62, angle: -0.9, pose }, 0.4);
  drawRider(ctx, { x: 160, y: 48, angle: -Math.PI, pose }, 0.4);
  drawRider(ctx, { x: 218, y: 62, angle: -Math.PI * 1.6, pose }, 0.4);
  drawRider(ctx, riderOn(ground, 270, stand({ crouch: 0.4 })));
  drawNote(ctx, '+50', { x: 160, y: 98 }, font, theme.accent);
}

function sceneEditor(ctx: CanvasRenderingContext2D, time: number, font: string): void {
  const ground: Ground = (x) => 112 + Math.sin(x / 40) * 10;
  ctx.save();
  ctx.strokeStyle = theme.ink;
  ctx.globalAlpha = 0.45;
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2;
  ctx.strokeRect(6, 6, W - 12, H - 12);
  ctx.restore();
  drawGround(ctx, ground, 18, 300);
  const spawn = riderOn(ground, 62, stand());
  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(62, ground(62) - 10, 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  drawRider(ctx, spawn);
  drawNote(ctx, 'S', { x: 62, y: 28 }, font, theme.accent);
  drawFlag(ctx, { x: 258, y: ground(258) }, time, theme);
}

function frame(
  ctx: CanvasRenderingContext2D,
  scene: TutorialSceneName,
  cssW: number,
  dpr: number,
  time: number,
  font: string,
): void {
  const scale = (cssW / W) * dpr;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (scene) {
    case 'goal':
      return sceneGoal(ctx, time);
    case 'jump':
      return sceneJump(ctx);
    case 'crash':
      return sceneCrash(ctx, font);
    case 'trick':
      return sceneTrick(ctx, font);
    case 'editor':
      return sceneEditor(ctx, time, font);
  }
}

/** Tutorial picture drawn with the same ink, skater, flag and terrain code as the game. */
export function TutorialScene({ scene }: { scene: TutorialSceneName }): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const font = getComputedStyle(canvas).fontFamily || 'sans-serif';
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animated = scene === 'goal' || scene === 'editor';
    let raf = 0;
    let cssW = 0;
    let dpr = 1;
    const start = performance.now();
    const draw = (time: number): void => frame(ctx, scene, cssW, dpr, time, font);
    const resize = (): void => {
      cssW = canvas.getBoundingClientRect().width || W;
      dpr = Math.min(3, window.devicePixelRatio || 1);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssW * (H / W) * dpr);
      draw((performance.now() - start) / 1000);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    if (animated && !still) {
      const loop = (now: number): void => {
        draw((now - start) / 1000);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [scene]);

  return <canvas ref={ref} className="tut-scene" aria-hidden="true" />;
}

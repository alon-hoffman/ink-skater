import { describe, expect, it } from 'vitest';
import { strokeGeometry } from '../src/levels/geometry';
import type { Vec2 } from '../src/levels/levelTypes';
import {
  HEADROOM,
  OBSTACLES,
  OBSTACLE_IDS,
  ObstacleCourse,
  ceilingHeights,
} from '../src/levels/obstacles';

const dense = (pts: Vec2[]): Vec2[] => strokeGeometry({ id: 't', points: pts }).dense;

/** Steepest gradient of a polyline between x = from and x = to (the rounded ridge and hooks are left out). */
function maxGradient(pts: Vec2[], from = -Infinity, to = Infinity): number {
  let g = 0;
  const d = dense(pts);
  for (let i = 1; i < d.length; i++) {
    const a = d[i - 1]!;
    const b = d[i]!;
    const dx = Math.abs(b.x - a.x);
    if (dx > 1 && a.x >= from && b.x <= to) g = Math.max(g, Math.abs(b.y - a.y) / dx);
  }
  return g;
}

const at = { x: 1000, y: 0 };

describe('obstacle library', () => {
  it.each(OBSTACLE_IDS)(
    '%s builds finite, non-degenerate strokes that start at the entry point',
    (id) => {
      const parts = OBSTACLES[id].build(at);
      expect(OBSTACLES[id].info.name.length).toBeGreaterThan(0);
      expect(parts.width).toBeGreaterThan(100);
      expect(parts.floor.length).toBeGreaterThan(0);
      expect(parts.floor[0]![0]!.x).toBeCloseTo(at.x, 5);
      for (const piece of [...parts.floor, ...parts.solid]) {
        expect(piece.length).toBeGreaterThanOrEqual(2);
        for (const p of piece) {
          expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
          expect(p.x).toBeGreaterThanOrEqual(at.x - 1);
        }
      }
    },
  );

  it('equalsGate: two equal bars, room to ride between them but not to jump at full power', () => {
    const p = OBSTACLES.equalsGate.build(at);
    const lower = p.floor[0]!.filter((q) => q.y === -56);
    const upper = p.solid[0]!;
    expect(Math.abs(upper[0]!.x - lower[0]!.x)).toBeLessThan(13);
    expect(Math.abs(upper.at(-1)!.x - lower.at(-1)!.x)).toBeLessThan(1);
    const gap = lower[0]!.y - upper[0]!.y;
    expect(gap).toBeGreaterThanOrEqual(120); // a standing rider (head top about 95) fits with margin
    expect(gap).toBeLessThanOrEqual(150); // but a max-power jump does not
    expect(-lower[0]!.y).toBeLessThanOrEqual(64); // a hop the stairs levels already prove
  });

  it('percentDuck: forces a crouch at the slash foot and the lower circle, nowhere else', () => {
    const p = OBSTACLES.percentDuck.build(at);
    expect(p.duck).toHaveLength(2);
    const heights = ceilingHeights(p.solid, at.y, at.x, at.x + p.width);
    const lowest = Math.min(...heights.map((h) => h.h));
    expect(lowest).toBeGreaterThanOrEqual(HEADROOM.duck - 2);
    for (const { x, h } of heights) {
      const inDuck = p.duck.some(([a, b]) => x >= a && x <= b);
      if (!inDuck) expect(h, `x=${x}`).toBeGreaterThanOrEqual(HEADROOM.needsDuck);
    }
  });

  it('radicalRamp: the climb stays rideable', () => {
    const p = OBSTACLES.radicalRamp.build(at);
    // soft-ended ramps (like Course.ramp in worldGraph) squeeze the climb into the middle 70%: a nominal
    // 0.28 gradient is about 0.4 where it is steepest
    expect(maxGradient(p.floor[0]!, at.x + 80)).toBeLessThanOrEqual(0.4);
    const top = Math.min(...p.floor[0]!.map((q) => q.y));
    expect(top).toBeLessThanOrEqual(-100);
  });

  it('houseRoof: both slopes are rideable and the chimney is a hop, not a wall', () => {
    const p = OBSTACLES.houseRoof.build(at);
    const ridge = at.x + 380;
    expect(maxGradient(p.floor[0]!, -Infinity, ridge - 30)).toBeLessThanOrEqual(0.3);
    expect(maxGradient(p.floor[0]!, ridge + 30)).toBeLessThanOrEqual(0.3);
    const chimney = p.solid[2]!;
    const top = Math.min(...chimney.map((q) => q.y));
    const base = Math.max(...chimney.map((q) => q.y));
    expect(base - top).toBeGreaterThanOrEqual(45);
    expect(base - top).toBeLessThanOrEqual(70);
    expect(OBSTACLES.houseRoof.build(at, { chimney: false }).solid).toHaveLength(2);
  });

  it('trussGap: leaves exactly the requested gap in the deck, with nothing under it', () => {
    const p = OBSTACLES.trussGap.build(at, { gap: 160 });
    const [a, b] = p.floor;
    expect(b![0]!.x - a!.at(-1)!.x).toBeCloseTo(160, 5);
    for (const piece of p.solid) {
      for (const q of piece) {
        expect(q.x < a!.at(-1)!.x + 1 || q.x > b![0]!.x - 1).toBe(true);
      }
    }
  });

  it.each([1, 2, 3, 4, 5, 6])(
    'textCeiling seed %i: tails reach duck height, never lower',
    (seed) => {
      const p = OBSTACLES.textCeiling.build(at, { seed });
      const heights = ceilingHeights(p.solid, at.y, at.x, at.x + p.width);
      expect(Math.min(...heights.map((h) => h.h))).toBeGreaterThanOrEqual(HEADROOM.duck);
      expect(p.duck.length).toBeGreaterThanOrEqual(1);
      for (const { x, h } of heights) {
        const inDuck = p.duck.some(([a, b]) => x >= a && x <= b);
        if (!inDuck) expect(h, `x=${x}`).toBeGreaterThanOrEqual(HEADROOM.needsDuck);
      }
    },
  );

  it('cursiveBumps: humps are gentle enough to roll over', () => {
    const p = OBSTACLES.cursiveBumps.build(at, { count: 8 });
    expect(maxGradient(p.floor[0]!)).toBeLessThanOrEqual(0.32);
    expect(p.floor[0]!.every((q) => q.y <= 0.5)).toBe(true);
  });
});

describe('ObstacleCourse', () => {
  it('fuses touching floor pieces, keeps ids unique and puts the flag past the last obstacle', () => {
    const c = new ObstacleCourse('t-');
    c.flat(800).place('equalsGate').flat(400).place('percentDuck').flat(400).place('radicalRamp');
    const flag = c.finish(600);
    const level = c.toLevel({ id: 'x', name: 'X', difficulty: 'Easy', flag });
    const ids = level.strokes.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    // ground, riser and lower bar are one stroke
    const first = level.strokes[0]!;
    expect(first.points[0]!.x).toBe(-420);
    expect(first.points.some((p) => Math.abs(p.y + 56) < 1)).toBe(true);
    expect(c.placed.map((p) => p.id)).toEqual(['equalsGate', 'percentDuck', 'radicalRamp']);
    expect(flag.x).toBeGreaterThan(c.placed.at(-1)!.x + 600);
    expect(c.duck).toHaveLength(2);
  });

  it('a gap ends the floor and starts a new stroke', () => {
    const c = new ObstacleCourse('g-');
    c.flat(500).gap(90).flat(500);
    c.finish(100);
    expect(c.strokes.filter((s) => s.id.startsWith('g-f'))).toHaveLength(2);
  });
});

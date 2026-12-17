import { arc, builtInLevel, curve, join, line, pt, spawnHeight, stroke } from './levelFactory';
import { strokeGeometry } from './geometry';
import type { Level, PaperStyle, Stroke, Vec2 } from './levelTypes';

/**
 * Themed obstacles: reusable, paper-flavoured pieces of level (an "=" you hop into, a "%" you duck under,
 * a house roof with a chimney, a line of legal text as a ceiling...).
 *
 * Each obstacle is a function that takes the floor point where it starts and returns plain strokes, so
 * it works in any level and can be unit-tested without physics. `ObstacleCourse` lays them out left to
 * right between ordinary flat, slope and gap pieces:
 *
 *   const c = new ObstacleCourse('ob40-');
 *   c.flat(900).place('equalsGate').flat(500).place('percentDuck').flat(400);
 *   const level = c.toLevel({ id: 'builtin-40', name: '...', difficulty: 'Medium', flag: c.finish(600) });
 *
 * Coordinates: y grows downward, the rider travels toward +x, heights are px above the floor line.
 */

/** Clearances proven by the Legal Pad levels (measured from the floor line). */
export const HEADROOM = {
  /** A slab this high only passes a rider who holds the crouch. */
  duck: 88,
  /** A roof this high can be hopped under without ducking. */
  roof: 170,
  /** Anything lower than this above the floor forces a crouch (standing head top is about 95). */
  needsDuck: 100,
} as const;

export interface ObstacleParts {
  /** Surfaces the rider rolls on, in x order. Pieces that touch end to start fuse into one stroke. */
  floor: Vec2[][];
  /** Everything else that is solid: ceilings, glyph strokes, chimneys, decoration. */
  solid: Vec2[][];
  /** Horizontal distance the obstacle uses. */
  width: number;
  /** Change of floor height from entry to exit (positive = exits lower). */
  dy: number;
  /** x ranges (absolute) where the rider has to hold the crouch to pass. */
  duck: [number, number][];
}

export type ObstacleSkill = 'jump' | 'duck' | 'ride' | 'jump+duck';

export interface ObstacleInfo {
  name: string;
  paper: PaperStyle;
  skill: ObstacleSkill;
  summary: string;
}

// ---------------------------------------------------------------------------------------------
// Measuring (used by the obstacles to report duck ranges, and by tests to check clearances)
// ---------------------------------------------------------------------------------------------

/** Height of the lowest solid stroke above `floorY` at each x (Infinity where nothing hangs overhead). */
export function ceilingHeights(
  solid: readonly Vec2[][],
  floorY: number,
  x0: number,
  x1: number,
  step = 4,
): { x: number; h: number }[] {
  const dense = solid.map((pts) => strokeGeometry({ id: 'm', points: pts }).dense);
  const out: { x: number; h: number }[] = [];
  for (let x = x0; x <= x1; x += step) {
    let h = Infinity;
    for (const pts of dense) {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1];
        const b = pts[i];
        if (!a || !b || a.x === b.x) continue;
        if (x < Math.min(a.x, b.x) || x > Math.max(a.x, b.x)) continue;
        const y = a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
        const height = floorY - y;
        if (height > 30) h = Math.min(h, height);
      }
    }
    out.push({ x, h });
  }
  return out;
}

/** Merge the x ranges whose ceiling is under `limit`, widened by `pad` so the crouch starts early. */
export function duckRanges(
  heights: readonly { x: number; h: number }[],
  limit: number = HEADROOM.needsDuck,
  pad = 24,
): [number, number][] {
  const ranges: [number, number][] = [];
  for (const { x, h } of heights) {
    if (h >= limit) continue;
    const last = ranges[ranges.length - 1];
    if (last && x - pad <= last[1]) last[1] = x + pad;
    else ranges.push([x - pad, x + pad]);
  }
  return ranges;
}

const duckOver = (solid: Vec2[][], y0: number, x0: number, x1: number): [number, number][] =>
  duckRanges(ceilingHeights(solid, y0, x0, x1));

// ---------------------------------------------------------------------------------------------
// Math paper
// ---------------------------------------------------------------------------------------------

export interface EqualsGateOptions {
  /** Height of the lower bar above the floor: the step you hop up. */
  rise: number;
  /** Space between the two bars. Hop too hard and the head meets the top bar. */
  gap: number;
  /** Length of both bars. */
  len: number;
}

/**
 * "=": hop up onto the lower bar and ride through the gap between the bars. A full-power jump rises past
 * the top bar, so the charge has to be judged. The lower bar ends in a drop back to the floor.
 */
function equalsGate(at: Vec2, o: Partial<EqualsGateOptions> = {}): ObstacleParts {
  const { rise = 56, gap = 140, len = 380 } = o;
  const barY = at.y - rise;
  return {
    floor: [
      join(line(at.x, at.y, at.x, barY), line(at.x, barY, at.x + len, barY)),
      line(at.x + len - 24, at.y, at.x + len, at.y),
    ],
    solid: [line(at.x, barY - gap, at.x + len, barY - gap)],
    width: len,
    dy: 0,
    duck: [],
  };
}

export interface PercentDuckOptions {
  width: number;
  /** Height of the lowest points (circle and foot of the slash) above the floor. */
  clear: number;
}

/**
 * "%": hangs over flat ground. The foot of the slash and the lower circle come down to duck height; the
 * upper circle and the rest of the slash stay out of the way.
 */
function percentDuck(at: Vec2, o: Partial<PercentDuckOptions> = {}): ObstacleParts {
  const { width = 320, clear = HEADROOM.duck } = o;
  const base = at.y - clear;
  const r = 36;
  const solid = [
    line(at.x + 40, base, at.x + width - 40, base - 190),
    arc(at.x + 95, base - 150, r, 0, Math.PI * 2),
    arc(at.x + width - 95, base - r, r, 0, Math.PI * 2),
  ];
  return {
    floor: [line(at.x, at.y, at.x + width, at.y)],
    solid,
    width,
    dy: 0,
    duck: duckOver(solid, at.y, at.x, at.x + width),
  };
}

export interface RadicalRampOptions {
  /** How far the long stroke climbs above the floor. */
  rise: number;
  /** Depth of the short down-stroke at the start. */
  hook: number;
  /** Horizontal length of the long climbing stroke. */
  run: number;
  /** Length of the overbar you ride across at the top. */
  bar: number;
}

/**
 * "√": a short dip, a long climb (kept under slope 0.28, which a rider can still climb), then the
 * overbar as a long high bridge that ends in a drop to the floor.
 */
function radicalRamp(at: Vec2, o: Partial<RadicalRampOptions> = {}): ObstacleParts {
  const { rise = 150, hook = 24, run = 640, bar = 420 } = o;
  const footX = at.x + 70;
  const topX = footX + run;
  const topY = at.y - rise;
  const climb = curve(
    [footX, at.y + hook],
    [footX + run * 0.15, at.y + hook - (rise + hook) * 0.05],
    [footX + run * 0.85, at.y + hook - (rise + hook) * 0.95],
    [topX, topY],
  );
  const width = 70 + run + bar;
  return {
    floor: [
      join(
        curve([at.x, at.y], [at.x + 30, at.y + hook * 0.7], [footX, at.y + hook]),
        climb,
        line(topX, topY, at.x + width, topY),
      ),
      line(at.x + width - 24, at.y, at.x + width, at.y),
    ],
    solid: [],
    width,
    dy: 0,
    duck: [],
  };
}

// ---------------------------------------------------------------------------------------------
// Blueprint
// ---------------------------------------------------------------------------------------------

export interface HouseRoofOptions {
  /** Half the roof width (horizontal run of each slope). */
  half: number;
  /** Height of the ridge above the floor. Keep rise / half under 0.28. */
  rise: number;
  chimney: boolean;
  /** Where the chimney sits on the climbing slope, 0 (eave) to 1 (ridge). */
  chimneyAt: number;
  chimneyH: number;
  chimneyW: number;
}

/**
 * A house seen from the side: ride up the slanted roof, hop the chimney, crest the ridge and roll down
 * the other side. The door and attic window sit inside the roof, out of the way.
 */
function houseRoof(at: Vec2, o: Partial<HouseRoofOptions> = {}): ObstacleParts {
  const { half = 380, rise = 104, chimney = true, chimneyAt = 0.45, chimneyH = 60, chimneyW = 34 } = o;
  const slope = rise / half;
  const roofY = (x: number): number => at.y - Math.min(x - at.x, 2 * half - (x - at.x)) * slope;
  const cx = at.x + half;
  const solid: Vec2[][] = [
    // door and attic window, inside the roof triangle
    join(line(cx - 16, at.y, cx - 16, at.y - 52), line(cx - 16, at.y - 52, cx + 16, at.y - 52), line(cx + 16, at.y - 52, cx + 16, at.y)),
    arc(cx, at.y - 74, 10, 0, Math.PI * 2),
  ];
  if (chimney) {
    const x1 = at.x + half * chimneyAt;
    const x2 = x1 + chimneyW;
    const top = roofY(x1) - chimneyH;
    solid.push(join(line(x1, roofY(x1), x1, top), line(x1, top, x2, top), line(x2, top, x2, roofY(x2))));
  }
  return {
    floor: [join(line(at.x, at.y, cx, at.y - rise), line(cx, at.y - rise, at.x + 2 * half, at.y))],
    solid,
    width: 2 * half,
    dy: 0,
    duck: [],
  };
}

export interface TrussGapOptions {
  /** Deck length before the gap. */
  lead: number;
  gap: number;
  /** Deck length after the gap. */
  tail: number;
  /** Depth of the truss under the deck. */
  depth: number;
}

/**
 * A bridge deck with a missing span: leap the gap. The truss hangs under each half of the deck as
 * decoration (and stops short of the gap, so a miss falls clean).
 */
function trussGap(at: Vec2, o: Partial<TrussGapOptions> = {}): ObstacleParts {
  const { lead = 420, gap = 170, tail = 420, depth = 70 } = o;
  const truss = (x: number, len: number): Vec2[][] => {
    const n = Math.max(2, Math.round(len / 90));
    const w = len / n;
    const zig: Vec2[] = [pt(x, at.y)];
    for (let i = 0; i < n; i++) zig.push(pt(x + (i + 0.5) * w, at.y + depth), pt(x + (i + 1) * w, at.y));
    return [zig, line(x + w * 0.5, at.y + depth, x + len - w * 0.5, at.y + depth)];
  };
  return {
    floor: [line(at.x, at.y, at.x + lead, at.y), line(at.x + lead + gap, at.y, at.x + lead + gap + tail, at.y)],
    solid: [...truss(at.x + 30, lead - 30), ...truss(at.x + lead + gap, tail - 30)],
    width: lead + gap + tail,
    dy: 0,
    duck: [],
  };
}

// ---------------------------------------------------------------------------------------------
// Legal pad
// ---------------------------------------------------------------------------------------------

export interface TextCeilingOptions {
  len: number;
  /** Mean height of the line of text above the floor. */
  height: number;
  /** Letters with tails ("g", "y", "p") reach down to this height and force a crouch. */
  clear: number;
  /** Minimum distance between two tails. */
  tailGap: number;
  /** Seed for the handwriting. */
  seed: number;
}

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A line of handwriting as the ceiling: it wanders up and down like uneven text, has tall letters
 * (harmless) and descender tails that hang down to duck height. Flat floor underneath.
 */
function textCeiling(at: Vec2, o: Partial<TextCeilingOptions> = {}): ObstacleParts {
  const { len = 900, height = 165, clear = HEADROOM.duck + 4, tailGap = 170, seed = 1 } = o;
  const rand = rng(seed);
  const anchors: [number, number][] = [];
  let x = at.x + 40;
  let lastTail = -Infinity;
  const end = at.x + len - 40;
  const top = (px: number): number => at.y - (height + 9 * Math.sin((px - at.x) / 170 + seed));
  anchors.push([x, top(x)]);
  while (x < end - 60) {
    const r = rand();
    if (r < 0.2 && x - lastTail > tailGap && x > at.x + 160) {
      const y = top(x);
      const bottom = at.y - clear;
      anchors.push(
        [x + 8, y + (bottom - y) * 0.55],
        [x + 17, bottom],
        [x + 26, y + (bottom - y) * 0.55],
        [x + 34, top(x + 34)],
      );
      x += 34;
      lastTail = x;
    } else if (r < 0.45) {
      const step = 16 + rand() * 8;
      anchors.push([x + step * 0.5, top(x + step * 0.5) - 20], [x + step, top(x + step)]);
      x += step;
    } else {
      const step = 18 + rand() * 12;
      x += step;
      anchors.push([x, top(x) + (rand() - 0.5) * 6]);
    }
  }
  anchors.push([end, top(end)]);
  const solid = [curve(...anchors)];
  return {
    floor: [line(at.x, at.y, at.x + len, at.y)],
    solid,
    width: len,
    dy: 0,
    duck: duckOver(solid, at.y, at.x, at.x + len),
  };
}

export interface CursiveBumpsOptions {
  count: number;
  /** Height of an average hump. */
  amp: number;
  /** Width of one hump. */
  wavelength: number;
}

/**
 * Uneven terrain like cursive "n"s: a row of smooth humps, alternately tall and short, wide and narrow.
 * Slopes stay under about 0.3 so the board rolls over them rather than stalling.
 */
function cursiveBumps(at: Vec2, o: Partial<CursiveBumpsOptions> = {}): ObstacleParts {
  const { count = 6, amp = 22, wavelength = 260 } = o;
  const tall = [1, 0.55, 1.15, 0.7, 0.95, 0.6, 1.1];
  const wide = [1, 0.85, 1.1, 0.9, 1.05];
  const pts: Vec2[] = [];
  let x = at.x;
  for (let i = 0; i < count; i++) {
    const w = wavelength * (wide[i % wide.length] ?? 1);
    // a hump of height a and width w has a steepest gradient of a * pi / w: cap it so the board can roll over
    const a = Math.min(amp * (tall[i % tall.length] ?? 1), (0.3 * w) / Math.PI);
    const samples = Math.max(12, Math.round(w / 14));
    for (let s = 0; s < samples; s++) {
      const t = s / samples;
      pts.push(pt(x + t * w, at.y - (a * (1 - Math.cos(2 * Math.PI * t))) / 2));
    }
    x += w;
  }
  pts.push(pt(x, at.y));
  return { floor: [join(pts)], solid: [], width: x - at.x, dy: 0, duck: [] };
}

// ---------------------------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------------------------

export interface ObstacleOptions {
  equalsGate: EqualsGateOptions;
  percentDuck: PercentDuckOptions;
  radicalRamp: RadicalRampOptions;
  houseRoof: HouseRoofOptions;
  trussGap: TrussGapOptions;
  textCeiling: TextCeilingOptions;
  cursiveBumps: CursiveBumpsOptions;
}

export type ObstacleId = keyof ObstacleOptions;

interface ObstacleDef<K extends ObstacleId> {
  info: ObstacleInfo;
  build: (at: Vec2, options?: Partial<ObstacleOptions[K]>) => ObstacleParts;
}

export const OBSTACLES: { [K in ObstacleId]: ObstacleDef<K> } = {
  equalsGate: {
    info: {
      name: 'Equals Gate',
      paper: 'graph',
      skill: 'jump',
      summary: 'Hop up between the two bars of an "=" without bumping the top one.',
    },
    build: equalsGate,
  },
  percentDuck: {
    info: {
      name: 'Percent Duck',
      paper: 'graph',
      skill: 'duck',
      summary: 'Duck under the slash and the lower circle of a "%".',
    },
    build: percentDuck,
  },
  radicalRamp: {
    info: {
      name: 'Radical Ramp',
      paper: 'graph',
      skill: 'ride',
      summary: 'Dip, climb the long stroke of a "√" and ride its overbar.',
    },
    build: radicalRamp,
  },
  houseRoof: {
    info: {
      name: 'House Roof',
      paper: 'blueprint',
      skill: 'jump',
      summary: 'Climb a slanted roof, hop the chimney, crest the ridge.',
    },
    build: houseRoof,
  },
  trussGap: {
    info: {
      name: 'Truss Gap',
      paper: 'blueprint',
      skill: 'jump',
      summary: 'A bridge deck with a missing span.',
    },
    build: trussGap,
  },
  textCeiling: {
    info: {
      name: 'Text Ceiling',
      paper: 'legal',
      skill: 'duck',
      summary: 'A line of handwriting overhead; the tails of g, y and p hang down.',
    },
    build: textCeiling,
  },
  cursiveBumps: {
    info: {
      name: 'Cursive Bumps',
      paper: 'legal',
      skill: 'ride',
      summary: 'Uneven ground shaped like a row of cursive n\'s.',
    },
    build: cursiveBumps,
  },
};

export const OBSTACLE_IDS = Object.keys(OBSTACLES) as ObstacleId[];

// ---------------------------------------------------------------------------------------------
// Course builder
// ---------------------------------------------------------------------------------------------

export interface CourseSpec {
  id: string;
  name: string;
  difficulty: string;
  /** Where the flag stands: use the value `finish()` returned. */
  flag: Vec2;
}

/** Lays a level out left to right: floor pieces, gaps and obstacles. The cursor (x, y) sits on the floor. */
export class ObstacleCourse {
  x: number;
  y: number;
  readonly strokes: Stroke[] = [];
  /** Absolute x ranges where a rider has to crouch (for bots and tests). */
  readonly duck: [number, number][] = [];
  /** Where each obstacle was placed. */
  readonly placed: { id: ObstacleId; x: number; y: number }[] = [];
  private floor: Vec2[][] = [];
  private n = 0;

  constructor(
    private readonly prefix: string,
    x = -420,
    readonly startY = 0,
  ) {
    this.x = x;
    this.y = startY;
  }

  private addStroke(points: Vec2[], tag: string): void {
    this.strokes.push(stroke(`${this.prefix}${tag}${this.n++}`, points));
  }

  private addFloor(piece: Vec2[]): void {
    const last = this.floor[this.floor.length - 1]?.at(-1);
    const first = piece[0];
    if (!last || !first || Math.hypot(last.x - first.x, last.y - first.y) > 2) this.flush();
    this.floor.push(piece);
  }

  private flush(): void {
    if (this.floor.length) this.addStroke(join(...this.floor), 'f');
    this.floor = [];
  }

  /** Straight level ground. */
  flat(len: number): this {
    this.addFloor(line(this.x, this.y, this.x + len, this.y));
    this.x += len;
    return this;
  }

  /** A soft slope (keep |dy| / len under about 0.28). */
  slope(len: number, dy: number): this {
    this.addFloor(
      curve(
        [this.x, this.y],
        [this.x + len * 0.15, this.y + dy * 0.05],
        [this.x + len * 0.85, this.y + dy * 0.95],
        [this.x + len, this.y + dy],
      ),
    );
    this.x += len;
    this.y += dy;
    return this;
  }

  /** End the floor, leave a gap of `width`, and continue `dy` lower. */
  gap(width: number, dy = 0): this {
    this.flush();
    this.x += width;
    this.y += dy;
    return this;
  }

  place<K extends ObstacleId>(id: K, options?: Partial<ObstacleOptions[K]>): this {
    const at = pt(this.x, this.y);
    const parts = OBSTACLES[id].build(at, options);
    for (const piece of parts.floor) this.addFloor(piece);
    for (const piece of parts.solid) this.addStroke(piece, 's');
    this.duck.push(...parts.duck);
    this.placed.push({ id, x: at.x, y: at.y });
    this.x += parts.width;
    this.y += parts.dy;
    return this;
  }

  /** Last open stretch; returns where the flag goes. */
  finish(len = 600): Vec2 {
    this.flat(len);
    this.flush();
    return pt(this.x - 250, this.y);
  }

  toLevel(spec: CourseSpec): Level {
    this.flush();
    return builtInLevel({
      id: spec.id,
      name: spec.name,
      difficulty: spec.difficulty,
      strokes: this.strokes,
      spawn: pt(60, spawnHeight(this.startY)),
      flag: spec.flag,
    });
  }
}

import { describe, expect, it } from 'vitest';
import {
  COMBO,
  TRICK,
  TrickTracker,
  flipPointsFor,
  manualPointsFor,
} from '../src/game/TrickTracker';
import type { TrickInput } from '../src/game/TrickTracker';

const DT = 1 / 60;
const UP = { x: 0, y: -1 };

function air(angle: number): TrickInput {
  return {
    angle,
    frontGrounded: false,
    rearGrounded: false,
    groundNormal: null,
    speed: 400,
    dt: DT,
  };
}
function ground(angle: number, front = true, rear = true, speed = 400): TrickInput {
  return { angle, frontGrounded: front, rearGrounded: rear, groundNormal: UP, speed, dt: DT };
}

/** Feed `ticks` airborne ticks that rotate by `totalAngle` in total, starting at `from`. */
function spinThrough(t: TrickTracker, from: number, totalAngle: number, ticks: number): void {
  for (let i = 1; i <= ticks; i++) t.update(air(from + (totalAngle * i) / ticks));
}

describe('flips', () => {
  it('a full spin that is landed scores flipPoints and reports a Flip', () => {
    const t = new TrickTracker();
    t.update(ground(0));
    spinThrough(t, 0, Math.PI * 2, 40);
    const events = t.update(ground(Math.PI * 2));
    expect(events).toEqual([
      {
        kind: 'flip',
        points: TRICK.flipPoints,
        basePoints: TRICK.flipPoints,
        multiplier: 1,
        label: 'Flip',
      },
    ]);
    expect(t.score).toBe(TRICK.flipPoints);
  });

  it('counts a backwards spin too, and pays more for a double', () => {
    const t = new TrickTracker();
    t.update(ground(0));
    spinThrough(t, 0, -Math.PI * 4, 80);
    t.update(ground(0));
    expect(t.score).toBe(flipPointsFor(2));
    expect(flipPointsFor(2)).toBe(TRICK.flipPoints * 3);
  });

  it('a half spin or a wobble scores nothing', () => {
    const t = new TrickTracker();
    t.update(ground(0));
    spinThrough(t, 0, Math.PI, 30);
    t.update(ground(Math.PI));
    expect(t.score).toBe(0);
  });

  it('a spin that never lands earns nothing', () => {
    const t = new TrickTracker();
    t.update(ground(0));
    spinThrough(t, 0, Math.PI * 2, 40);
    expect(t.score).toBe(0);
  });

  it('spin does not count while a wheel is on the ground', () => {
    const t = new TrickTracker();
    for (let i = 0; i < 100; i++) t.update(ground((i * Math.PI * 2) / 50, true, false));
    expect(t.score).toBe(0);
  });

  it('reset clears the score', () => {
    const t = new TrickTracker();
    t.update(ground(0));
    spinThrough(t, 0, Math.PI * 2, 40);
    t.update(ground(0));
    t.reset();
    expect(t.score).toBe(0);
  });
});

describe('manuals', () => {
  const ride = (t: TrickTracker, seconds: number, angle = 0.3): void => {
    for (let i = 0; i < Math.round(seconds * 60); i++) t.update(ground(angle, false, true));
  };

  it('riding on one wheel for 1 second then landing both banks the points for the time held', () => {
    const t = new TrickTracker();
    ride(t, 1);
    const events: ReturnType<TrickTracker['update']> = [];
    for (let i = 0; i < 10; i++) events.push(...t.update(ground(0)));
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe('manual');
    expect(t.score).toBeGreaterThanOrEqual(manualPointsFor(1) - 5);
    expect(t.score).toBeLessThanOrEqual(manualPointsFor(1) + 5);
  });

  it('under half a second scores nothing', () => {
    const t = new TrickTracker();
    ride(t, TRICK.manualMinSeconds - 0.15);
    for (let i = 0; i < 10; i++) t.update(ground(0));
    expect(t.score).toBe(0);
  });

  it('a brief wheel flicker does not end the manual', () => {
    const t = new TrickTracker();
    ride(t, 0.6);
    t.update(ground(0));
    ride(t, 0.6);
    for (let i = 0; i < 10; i++) t.update(ground(0));
    expect(t.score).toBeGreaterThan(50);
  });

  it('standing nearly still on one wheel is not a manual', () => {
    const t = new TrickTracker();
    for (let i = 0; i < 120; i++) t.update(ground(0.3, false, true, 5));
    for (let i = 0; i < 10; i++) t.update(ground(0));
    expect(t.score).toBe(0);
  });

  it('pending points are visible while riding and flush banks them on finish', () => {
    const t = new TrickTracker();
    ride(t, 1);
    expect(t.pendingManualPoints).toBeGreaterThan(40);
    expect(t.flush()).toHaveLength(1);
    expect(t.score).toBeGreaterThan(40);
  });

  it('a long jump off a manual banks it', () => {
    const t = new TrickTracker();
    ride(t, 1);
    for (let i = 0; i < Math.round((TRICK.manualAirGraceSeconds + 0.2) * 60); i++)
      t.update(air(0.3));
    expect(t.score).toBeGreaterThan(40);
  });

  it('a short hop between one-wheel stretches is one combined manual', () => {
    const t = new TrickTracker();
    ride(t, 1);
    for (let i = 0; i < 30; i++) t.update(air(0.3));
    expect(t.score).toBe(0);
    ride(t, 2);
    for (let i = 0; i < 10; i++) t.update(ground(0));
    expect(t.score).toBeGreaterThanOrEqual(manualPointsFor(3) - 5);
    expect(t.score).toBeLessThanOrEqual(manualPointsFor(3) + 5);
  });
});

describe('combos', () => {
  const FLIP = TRICK.flipPoints;
  /** Land one flip starting from a landed state. */
  const flip = (t: TrickTracker): ReturnType<TrickTracker['update']> => {
    t.update(ground(0));
    spinThrough(t, 0, Math.PI * 2, 30);
    return t.update(ground(Math.PI * 2));
  };
  const wait = (t: TrickTracker, seconds: number): void => {
    for (let i = 0; i < Math.round(seconds * 60); i++) t.update(ground(0));
  };

  it('the first trick is x1 and starts the combo', () => {
    const t = new TrickTracker();
    const [e] = flip(t);
    expect(e).toMatchObject({ multiplier: 1, points: FLIP });
    expect(t.comboCount).toBe(1);
    expect(t.comboTimeLeft01).toBeCloseTo(1, 1);
  });

  it('chained tricks multiply: 2nd is x2, 3rd is x3', () => {
    const t = new TrickTracker();
    flip(t);
    wait(t, 1);
    const [second] = flip(t);
    wait(t, 1);
    const [third] = flip(t);
    expect(second).toMatchObject({ multiplier: 2, points: FLIP * 2 });
    expect(third).toMatchObject({ multiplier: 3, points: FLIP * 3 });
    expect(t.score).toBe(FLIP * 6);
    expect(t.comboCount).toBe(3);
    expect(t.comboTotal).toBe(FLIP * 6);
  });

  it('the countdown drains and the combo ends when it runs out', () => {
    const t = new TrickTracker();
    flip(t);
    wait(t, COMBO.windowSeconds / 2);
    expect(t.comboTimeLeft01).toBeGreaterThan(0.3);
    expect(t.comboTimeLeft01).toBeLessThan(0.7);
    wait(t, COMBO.windowSeconds / 2 + 0.2);
    expect(t.comboCount).toBe(0);
    expect(t.takeEndedCombos()).toEqual([{ tricks: 1, points: FLIP }]);
    expect(t.takeEndedCombos()).toEqual([]);
    const [next] = flip(t);
    expect(next).toMatchObject({ multiplier: 1 });
  });

  it('a trick landed just inside the window keeps the chain alive', () => {
    const t = new TrickTracker();
    flip(t);
    wait(t, COMBO.windowSeconds - 0.6);
    const [e] = flip(t);
    expect(e).toMatchObject({ multiplier: 2 });
  });

  it('the multiplier stops at the cap', () => {
    const t = new TrickTracker();
    let last = 0;
    for (let i = 0; i < COMBO.maxMultiplier + 3; i++) {
      last = flip(t)[0]?.multiplier ?? 0;
      wait(t, 0.3);
    }
    expect(last).toBe(COMBO.maxMultiplier);
    expect(t.nextMultiplier).toBe(COMBO.maxMultiplier);
  });

  it('riding a manual longer than the window holds the countdown, then it banks into the chain', () => {
    const t = new TrickTracker();
    flip(t);
    for (let i = 0; i < Math.round((COMBO.windowSeconds + 2) * 60); i++) {
      t.update(ground(0.3, false, true));
    }
    expect(t.comboCount).toBe(1);
    expect(t.pendingManualPoints).toBe(manualPointsFor(t.manualSeconds) * 2);
    const events: ReturnType<TrickTracker['update']> = [];
    for (let i = 0; i < 10; i++) events.push(...t.update(ground(0)));
    expect(events[0]).toMatchObject({ kind: 'manual', multiplier: 2 });
    expect(t.comboCount).toBe(2);
  });

  it('a flip and a manual chain together', () => {
    const t = new TrickTracker();
    flip(t);
    for (let i = 0; i < 40; i++) t.update(ground(0.3, false, true));
    const events: ReturnType<TrickTracker['update']> = [];
    for (let i = 0; i < 10; i++) events.push(...t.update(ground(0)));
    expect(events[0]).toMatchObject({ kind: 'manual', multiplier: 2 });
  });

  it('reset clears the combo', () => {
    const t = new TrickTracker();
    flip(t);
    t.reset();
    expect(t.comboCount).toBe(0);
    expect(t.comboTimeLeft01).toBe(0);
    expect(t.takeEndedCombos()).toEqual([]);
  });
});

import type { Level } from './levelTypes';
import { ObstacleCourse } from './obstacles';

/**
 * Level 42: the Blueprint world's obstacle course. A neighbourhood of houses first, then bridges with
 * missing spans, then a finale of house, bridge, house, bridge. A bridge deck after a span is itself a
 * 380px+ stretch of flat, so the next house starts with plenty of room.
 */
export function floorPlan(): Level {
  const c = new ObstacleCourse('ob42-');
  c.flat(800);
  // the neighbourhood
  c.place('houseRoof', { half: 330, rise: 84, chimneyAt: 0.4, chimneyH: 52 });
  c.flat(250);
  c.place('houseRoof', { half: 340, rise: 90, chimneyAt: 0.5, chimneyH: 56 });
  // first bridge
  c.flat(500);
  c.place('trussGap', { lead: 380, gap: 140, tail: 380 });
  // finale: house, bridge, house, bridge
  c.place('houseRoof', { half: 330, rise: 80, chimney: false });
  c.flat(500);
  c.place('trussGap', { lead: 380, gap: 160, tail: 380 });
  c.place('houseRoof', { half: 340, rise: 92, chimneyAt: 0.55, chimneyH: 62 });
  c.flat(500);
  c.place('trussGap', { lead: 380, gap: 180, tail: 380 });
  const flag = c.finish(600);
  return c.toLevel({ id: 'builtin-42', name: 'Floor Plan', difficulty: 'Hard', flag });
}

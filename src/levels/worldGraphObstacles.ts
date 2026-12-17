import { ObstacleCourse } from './obstacles';
import type { Level } from './levelTypes';

/**
 * Level 40 (Graph paper): the three math obstacles, easy to hard, ending in a run that chains them.
 */
export function orderOfOperations(): Level {
  const c = new ObstacleCourse('ob40-');
  c.flat(800); // warm-up
  // easy: one of each
  c.place('equalsGate', { rise: 50, gap: 150, len: 340 });
  c.flat(400);
  c.place('percentDuck', { width: 300 });
  c.flat(400);
  c.place('radicalRamp', { rise: 110, hook: 20, run: 500, bar: 240 });
  c.flat(350);
  c.gap(80);
  c.flat(300);
  // finale: gate, duck, ramp with shorter flats
  c.place('equalsGate', { rise: 64, gap: 130, len: 340 });
  c.flat(350);
  c.place('percentDuck', { width: 380 });
  c.flat(350);
  c.place('radicalRamp', { rise: 150, hook: 24, run: 660, bar: 200 });
  const flag = c.finish(600);
  return c.toLevel({ id: 'builtin-40', name: 'Order of Operations', difficulty: 'Medium', flag });
}

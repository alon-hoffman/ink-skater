import { ObstacleCourse } from './obstacles';
import type { Level } from './levelTypes';

/**
 * Level 41: Legal Pad (tight spaces). Rolling cursive bumps and lines of handwriting overhead, with the
 * descender tails getting closer together as the level goes on.
 */
export function finePrint(): Level {
  const c = new ObstacleCourse('ob41-');
  c.flat(800)
    .place('textCeiling', { seed: 3, len: 700, height: 172, tailGap: 230 })
    .flat(300)
    .place('cursiveBumps', { count: 4, amp: 16, wavelength: 230 })
    .flat(300)
    .place('textCeiling', { seed: 7, len: 700, height: 168, tailGap: 200 })
    .flat(300)
    .place('cursiveBumps', { count: 4, amp: 20, wavelength: 230 })
    .flat(300)
    .place('textCeiling', { seed: 12, len: 700, height: 160, tailGap: 175 })
    .flat(300)
    .place('cursiveBumps', { count: 4, amp: 24, wavelength: 230 })
    .flat(300)
    .place('textCeiling', { seed: 21, len: 800, height: 152, tailGap: 150 });
  return c.toLevel({ id: 'builtin-41', name: 'Fine Print', difficulty: 'Hard', flag: c.finish(600) });
}

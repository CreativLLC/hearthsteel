// The clock the minigame kit reads (input times, bot injections, note tracks, scheduled sfx).
// Normally the beat clock itself; during a lesson (kit/lesson.js) a held copy of it that can freeze,
// so the minigame stops while the world, the music and the hands' idle keep running.
//   tb.clock     beat-like object (now, timeOf, nextBeatTime, spb, ...)
//   tb.toReal(t) maps a kit time to the real beat clock (sfx `at`)
import { beat } from '../../core/beat.js';

export const tb = {
  clock: beat,
  toReal: (t) => t,
  reset() { tb.clock = beat; tb.toReal = (t) => t; },
};

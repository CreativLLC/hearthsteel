// Time juice for minigames: slow motion and hit-stop on the game clock (clock.scale). The beat clock
// runs on audio time, so rhythm timing is never bent; only game-time things (sparks, workpiece morph,
// hands springs, fx) slow down. Real-time based; restores the previous scale (photo mode safe).
//   slowmo(scale 0..1, realSec)   e.g. slowmo(0.25, 0.25) for a hero blow
//   hitstop(realSec)              near-freeze (scale 0.04) for a few frames
import { clock } from '../../core/clock.js';
import { engine } from '../../core/engine.js';

const st = { on: false, left: 0, prev: 1 };

export function slowmo(scale = 0.25, realSec = 0.25) {
  if (clock.frozen) return;
  if (!st.on) st.prev = clock.scale;
  st.on = true; st.left = Math.max(st.left, realSec);
  clock.scale = st.prev * scale;
}
export function hitstop(realSec = 0.06) { slowmo(0.04, realSec); }

engine.addSystem('mg-slowmo', (dt, t, c) => {
  if (!st.on) return;
  st.left -= c.realDt;
  if (st.left <= 0) { st.on = false; st.left = 0; clock.scale = st.prev; }
}, 1);

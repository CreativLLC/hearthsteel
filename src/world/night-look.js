// Night look hooks (Phase 8): time of night and snow amount, from 'night:start' { timeOfNight, snow }
// (progression NIGHT_PLAN.look) and from the dev menu ('world:look' { timeOfNight?, snow? }).
// Snow = how much of the snow field draws (draw range, no new geometry). Time of night = the moon and
// its window / door spill: brighter at dusk and dawn, darkest at midnight (x0.75 .. x1.25 of the tuned
// value at 0.25). Only intensities change: no lights are added, no materials recompile. Shots never emit
// these events, so their frames stay as tuned.
import { events } from '../core/events.js';
import { lights } from './lighting.js';
import { state } from '../game/state.js';

export function initNightLook(scene) {
  let base = null;
  const apply = ({ timeOfNight, snow } = {}) => {
    if (timeOfNight != null) state.timeOfNight = timeOfNight;
    if (snow != null) state.snow = snow;
    const s = scene.getObjectByName('snow');
    if (s?.geometry) { const n = s.geometry.attributes.position.count; s.geometry.setDrawRange(0, Math.round(n * Math.max(0.04, Math.min(1, 0.3 + 0.7 * state.snow)))); }
    if (!lights.moon) return;
    base = base || { moon: lights.moon.intensity, door: lights.doorSpill?.intensity, win: lights.winSpill?.intensity };
    const k = moonK(state.timeOfNight) / moonK(0.25);
    lights.moon.intensity = base.moon * k;
    if (lights.doorSpill && base.door != null) lights.doorSpill.intensity = base.door * k;
    if (lights.winSpill && base.win != null) lights.winSpill.intensity = base.win * k;
  };
  events.on('night:start', (p) => apply(p));
  events.on('world:look', (p) => apply(p));
}
// 0 = dusk, 0.5 = midnight, 1 = dawn
const moonK = (t) => 0.75 + 0.5 * Math.abs(Math.max(0, Math.min(1, t)) - 0.5) * 2;

// The Showcase slot's workshop: its state (game/showcase.js) with the weapon rack filled by its
// masterwork and legendary pieces; &table shows the showcase table in the front-right corner instead.
import { state } from '../../game/state.js';
import { showcaseState } from '../../game/showcase.js';
import { events } from '../../core/events.js';
const table = new URLSearchParams(location.search).has('table');
export default {
  id: 'showcase',
  camera: table ? { pos: [1.5, 1.55, 1.9], target: [3.0, 0.75, 3.4], fov: 50 } : { pos: [-1.75, 1.62, 0.35], target: [-4.3, 1.25, -1.6], fov: 50 },
  time: 18.0, seed: 806, hud: { counters: true },
  setup(ctx) {
    const d = showcaseState();
    for (const k of Object.keys(d)) if (k !== 'slotName') state[k] = d[k];
    if (table) { const g = ctx.scene.getObjectByName('showcase-table'); if (g) { g.userData.keep = true; g.userData.show(true); } }
    events.emit('night:change', { night: state.night });
  },
};

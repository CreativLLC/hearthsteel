// A perfect longsword (top) beside a badly made one (bottom): bent, uneven edges, wavy dull bevels,
// gouges, a quench crack and burnt pitting. Same table and light as ?shot=weapons.
import { buildFinishedWeapon } from '../../weapons/finished.js';
import { preset } from '../../weapons/presets.js';
import { showTable } from '../../weapons/showcase.js';

const P = [0.4, 2.0];
export default {
  id: 'weapon-flaws',
  camera: { pos: [P[0] - 0.2, 1.55, P[1] + 0.6], target: [P[0] - 0.2, 0.74, P[1] + 0.0], fov: 50 },
  time: 21.4,
  seed: 78,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const t = showTable(ctx.scene, { pos: P, w: 1.9, d: 1.05 });
    const good = buildFinishedWeapon(preset('longsword', null, { steel: 'fine', seed: 21, quality: 1 }));
    const bad = buildFinishedWeapon(preset('longsword', null, { steel: 'common', seed: 5, quality: 0.1, parts: { guard: 'iron-bar', grip: 'ash', pommel: 'iron-disc' } }));
    t.lay(good, [-0.62, -0.14]);
    t.lay(bad, [-0.62, 0.16]);
    return [good, bad];
  },
};

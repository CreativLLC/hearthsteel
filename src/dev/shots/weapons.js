// Catalogue picture: the four finished weapon types side by side on a dark cloth (different elements
// and steel tiers), warm key + cool rim. &only=longsword|axe|spear|dagger|none (perf checks), &glow=k.
import { buildFinishedWeapon } from '../../weapons/finished.js';
import { preset } from '../../weapons/presets.js';
import { showTable } from '../../weapons/showcase.js';

const P = [0.4, 2.0];
export default {
  id: 'weapons',
  camera: { pos: [P[0] + 0.05, 1.82, P[1] + 0.78], target: [P[0] + 0.05, 0.74, P[1] - 0.02], fov: 46 },
  time: 21.4,
  seed: 77,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const q = new URLSearchParams(location.search);
    const only = q.get('only'), glow = +(q.get('glow') ?? 1);
    const t = showTable(ctx.scene, { pos: P, w: 1.9, d: 1.05 });
    const list = [
      ['spear', preset('spear', 'lightning', { steel: 'fine', seed: 45, parts: { guard: 'silver-guard', grip: 'ash', pommel: 'iron-disc' } }), [0.22, -0.34]],
      ['longsword', preset('longsword', 'frost', { steel: 'master', seed: 21 }), [-0.62, -0.08]],
      ['axe', preset('axe', 'fire', { steel: 'fine', seed: 33, parts: { guard: 'brass-guard', grip: 'oak', pommel: 'iron-wheel' } }), [0.36, 0.3]],
      ['dagger', preset('dagger', null, { steel: 'common', seed: 9 }), [-0.62, 0.24]],
    ];
    const out = [];
    for (const [type, d, at] of list) {
      if (only && only !== type) continue;
      const w = buildFinishedWeapon(d);
      w.setRuneGlow(glow);
      t.lay(w, at, type === 'axe' ? -1.2 : 0, type === 'axe' ? 0.03 : 0.022);
      for (let i = 0; i < 40; i++) { if (i === 38) w.fx?.burst(0.3); w.update(1 / 30, 21.4 - (40 - i) / 30); }
      out.push(w);
    }
    return out;
  },
};

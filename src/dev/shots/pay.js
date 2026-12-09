// The pay screen after the test cut, over the yard view: a Fine frost dagger for Ylva (fixed numbers).
import { CLIENTS, STATS } from '../../game/data/index.js';
import { evaluate } from '../../game/scoring.js';
import { ui } from '../../ui/ui.js';

export default {
  id: 'pay',
  camera: { pos: [5.6, 1.6, 2.6], target: [7.6, 1.1, 1.5], fov: 55 },
  time: 30.0,
  seed: 303,
  state: { gold: 170, night: 1 },
  hud: { counters: true, labels: false, crosshair: false, prompt: null },
  setup() {
    const c = CLIENTS.ylva, o = c.order;
    const scores = { material: 1, heat: 0.82, forge: 0.74, fuller: 0.7, normalize: 0.9, grind: 0.78, harden: 0.8, temper: 0.86, enchant: 0.7, polish: 0.84, hilt: 0.8, test: 0.9 };
    const v = evaluate({ weapon: 'dagger', element: 'frost', ore: 'frost', steel: 'fine', scores, stepStats: {}, flaws: [] }, o, c.tier);
    ui.set({ pay: {
      client: c.name, role: c.role, weapon: 'Dagger', element: 'frost', static: true,
      grade: { label: v.grade.label, letter: v.grade.letter, color: v.grade.color, capped: v.grade.capped }, overall: v.overall,
      stats: Object.fromEntries(STATS.map((s) => [s, v.stats[s]])), wish: { text: o.wish.text, met: v.wishMet },
      price: v.price, stars: v.stars, reaction: c.reactions.good,
    } });
  },
};

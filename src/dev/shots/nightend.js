// The end-of-night summary card (Phase 7) over the workshop.
import { ui } from '../../ui/ui.js';
import { midGame } from './_p7.js';

export default {
  id: 'nightend',
  camera: { pos: [0.4, 1.7, 3.2], target: [0.3, 1.1, -2.5], fov: 58 },
  time: 24.0,
  seed: 708,
  state: {},
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup() {
    midGame();
    ui.set({ nightEnd: { night: 6, orders: 4, left: 0, gold: 512, earned: 1134, stars: 13, rep: 61, tier: 'Knight', total: 742,
      next: { label: 'Noble', need: 130, k: 0.08 }, best: { name: 'Frostbrand Longsword', grade: 'Masterwork', gradeId: 'masterwork', client: 'Ser Aldric Penhallow', price: 655 } } });
  },
};

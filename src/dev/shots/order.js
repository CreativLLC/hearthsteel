// The order card at the counter (like docs/ref/2-order.png): counter view, Ylva's dagger order.
import { CLIENTS } from '../../game/data/index.js';
import { ui } from '../../ui/ui.js';

export function ylvaCard() {
  const c = CLIENTS.ylva;
  return { name: c.name, role: c.role, tier: c.tier, story: c.story, portrait: null, weapon: c.order.weapon, element: c.order.element,
    wish: c.order.wish.text, base: c.order.base, budget: c.order.budget, steel: c.order.steel };
}

export default {
  id: 'order',
  camera: { pos: [2.1, 1.62, 2.7], target: [4.6, 1.3, 0.3], fov: 58 },
  time: 20.0,
  seed: 202,
  state: { gold: 120, night: 1 },
  hud: { counters: true, labels: false, crosshair: false, prompt: null },
  setup() { ui.set({ orderCard: ylvaCard() }); },
};

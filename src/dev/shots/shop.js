// The between-nights shop (Phase 7): Upgrades tab over the workshop at dawn. &tab=materials|ledger.
import { ui } from '../../ui/ui.js';
import { url } from '../../core/url.js';
import { midGame } from './_p7.js';

export default {
  id: 'shop',
  camera: { pos: [0.4, 1.7, 3.2], target: [0.3, 1.1, -2.5], fov: 58 },
  time: 24.0,
  seed: 707,
  state: {},
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup() { midGame(); ui.set({ shop: { night: 7, t: 1, tab: url.get('tab') || 'upgrades' } }); },
};

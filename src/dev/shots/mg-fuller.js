// The fuller minigame mid-groove (docs/ref/7-fuller.png): the left glove holds the top fuller on the
// hot blade, the hammer has just struck it, sparks, the groove cut so far, guide line, centring gauge.
import fuller, { FULLER_VIEW } from '../../minigames/fuller.js';
import { shotMinigame } from './mg-heat.js';
import { url } from '../../core/url.js';
import { getSparks } from '../../world/fx/sparks.js';

export default {
  id: 'mg-fuller',
  camera: FULLER_VIEW,
  time: 7.3,
  seed: 103,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const weapon = url.get('weapon') || 'longsword';
    const { inst } = shotMinigame(ctx, fuller, { weapon, temp: 1040, shape: { drawOut: 1, point: 1, bevel: 0.32, fuller: 0 } });
    inst._pose({ k: +(url.get('k') ?? 4), off: +(url.get('off') ?? 0.05), T: 1040 });
    // look A: take the frame a beat later (~0.06 s after the blow) so the burst is in the air, not a clump under the flash
    getSparks(ctx.scene).advance(+(url.get('spark') ?? 0.012), { keepFlash: true });
  },
};

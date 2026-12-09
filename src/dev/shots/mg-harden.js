// The harden minigame at the quench moment: a longsword plunged point first in the water, steam
// columns and bursts, the liquid lit orange under the surface, the plumb gauge at the top.
// &k= (0..1 of the quench), &medium=oil|water, &theta= (rad), &weapon=, &cam= overrides.
import harden, { quenchView, hardenView } from '../../minigames/harden.js';
import { shotMinigame } from './mg-heat.js';
import { STEPS } from '../../game/data/index.js';
import { url } from '../../core/url.js';

export default {
  id: 'mg-harden',
  get camera() { return url.get('phase') === 'heat' ? hardenView() : quenchView(); },
  time: 9.3,
  seed: 71,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const weapon = url.get('weapon') || 'longsword';
    const { inst } = shotMinigame(ctx, harden, { weapon, temp: 40, shape: { bevel: 0.7, fuller: weapon === 'longsword' ? 0.8 : 0, guard: 0.6 },
      params: { step: STEPS.harden, knobs: { ...STEPS.harden.knobs, durationMul: 1 } } });
    inst._pose({ phase: url.get('phase'), t: +(url.get('t') ?? 6), k: +(url.get('k') ?? 0.33), medium: url.get('medium') || 'water', theta: url.get('theta') != null ? +url.get('theta') : 0.05 });
  },
};

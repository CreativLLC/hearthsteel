// The temper minigame mid-play: the polished longsword flat over low coals, oxide colours running from
// the spine toward the edge, the wanted-vs-now temper strip top right. &t= (seconds of bot play),
// &weapon=, &cam= overrides.
import temper, { temperView } from '../../minigames/temper.js';
import { shotMinigame } from './mg-heat.js';
import { STEPS } from '../../game/data/index.js';
import { url } from '../../core/url.js';

export default {
  id: 'mg-temper',
  get camera() { return temperView(); },
  time: 11.1,
  seed: 73,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const weapon = url.get('weapon') || 'longsword';
    const { inst } = shotMinigame(ctx, temper, { weapon, temp: 50, shape: { bevel: 0.8, fuller: weapon === 'longsword' ? 0.8 : 0, guard: 0.6 },
      params: { step: STEPS.temper, knobs: { ...STEPS.temper.knobs, durationMul: 1 } } });
    inst._pose({ t: +(url.get('t') ?? 14) });
  },
};

// The normalize minigame at its key moment: the blade glowing cherry-orange in the coals, the magnet
// just let go and swinging free on its chain, the needle entering the thin sweet band (cycle 2 of 3).
import normalize, { NORM_VIEW } from '../../minigames/normalize.js';
import { shotMinigame } from './mg-heat.js';
import { url } from '../../core/url.js';

export default {
  id: 'mg-normalize',
  camera: NORM_VIEW,
  time: 9.6,
  seed: 55,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const { inst } = shotMinigame(ctx, normalize, { temp: 430, params: { knobs: { windowMs: 120, speed: 1, duration: 18, durationMul: 1 } } });
    inst._pose({ cycle: 1, released: +(url.get('rel') ?? 0.12), marks: ['perfect'] });
  },
};

// The grind minigame mid-play (like docs/ref/8-grind.png): both gloves on a longsword across the wet
// wheel, a thick spark stream off the contact, the bevel bright where it has been ground, the needle
// in the sweet spot of the HOLD THE ANGLE gauge, side A about two thirds done.
// &t= (seconds of bot play), &cam= framing overrides.
import grind, { grindView } from '../../minigames/grind.js';
import { shotMinigame } from './mg-heat.js';
import { url } from '../../core/url.js';

export default {
  id: 'mg-grind',
  get camera() { return grindView(); },
  time: 14.2,
  seed: 61,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const weapon = url.get('weapon') || 'longsword';
    const { inst } = shotMinigame(ctx, grind, { weapon, temp: 20, shape: { bevel: 0.3, fuller: weapon === 'longsword' ? 0.8 : 0, guard: 0.6 },
      params: { knobs: { windowMs: 110, speed: 1, duration: 16, durationMul: 1 } } });
    inst._pose({ t: +(url.get('t') ?? 3.4), skill: 0.97, sparks: +(url.get('sp') ?? 0.9) });
  },
};

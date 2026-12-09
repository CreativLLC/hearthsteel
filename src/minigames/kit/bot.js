// Autoplay helpers: human-like timing error scaled by skill (1 = near perfect, 0.5 = average,
// 0.2 = sloppy), deterministic from the seeded rng.
//   const b = createBot(rng, skill)
//   b.errMs()              signed timing error (gaussian, sigma from TUNING.bot.sigmaMs)
//   b.pressAt(time, kind)  schedule a press at time + error (beat-clock seconds); skips it on a lapse
//   b.holdFor(time, dur)   press at time + err, release after dur + err
//   b.chance(p)  b.pick(arr)  b.aim(target, spread)  analog aim with error
import { TUNING } from '../../game/data/tuning.js';
import { mgInput } from './input.js';

export function createBot(rng, skill = 0.9) {
  const s = Math.max(0, Math.min(1, skill));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sigma = lerp(TUNING.bot.sigmaMs[1], TUNING.bot.sigmaMs[0], s);
  const lapse = lerp(TUNING.bot.missChance[1], TUNING.bot.missChance[0], s);
  const gauss = () => { const u = Math.max(1e-9, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const b = {
    skill: s, sigmaMs: sigma,
    errMs: () => gauss() * sigma,
    chance: (p) => rng() < p,
    pick: (arr) => arr[Math.floor(rng() * arr.length)],
    lapse: () => rng() < lapse,
    pressAt(time, kind = 'primary') {
      if (b.lapse()) return false;
      const at = time + b.errMs() / 1000;
      mgInput.inject(kind, { at });
      mgInput.inject(`${kind}Up`, { at: at + 0.08 });
      return true;
    },
    holdFor(time, dur, kind = 'primary') {
      const at = time + b.errMs() / 1000;
      mgInput.inject(kind, { at });
      mgInput.inject(`${kind}Up`, { at: at + dur + b.errMs() / 1000 });
    },
    aim: (target, spread = 1) => target + gauss() * (1 - s) * 0.35 * spread,
  };
  return b;
}

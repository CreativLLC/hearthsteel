// Normalize (step 5): the pure model, shared by the live minigame, its bot and simulate(). No three/DOM.
//
// Real craft: heat the blade just past non-magnetic (Curie point, about 770 C: cherry going orange),
// then let it cool in still air to black. Three cycles, each a little cooler than the last, refine
// the grain and relieve the stress of forging. Too early: not through; too late: the grain grows.
//
// Model per cycle: the steel creeps toward the fire (dT/dt = k (fire - T)); the magnet lets go at
// the Curie point; the target is a few degrees past it (825, 805, 790 C), the window narrows
// (half 32, 26, 20 C, scaled by the window knob and tools). The press is judged by the steel
// temperature at that moment. Then a 2.6 s air-cool time-lapse, and the next cycle.
import { TEMPS } from '../../game/data/craft.js';
import { createBot } from '../kit/bot.js';
import { HEAT_WEAPON } from './heatsim.js';

export const NORM = {
  cycles: 3, centers: [825, 805, 790], half: [32, 26, 20], fire: 1050, baseRate: 0.2,
  start: 430,        // black heat: where each cycle starts (and what the air cool reaches)
  lift: 0.55, cool: 2.6, back: 0.6, gap: 0.35, // seconds of the between-cycle beats
};

export function normConfig(p) {
  const W = HEAT_WEAPON[p.weapon] || HEAT_WEAPON.dagger;
  const tools = p.tools || {};
  const wk = ((p.knobs?.windowMs || 120) / 120) * (tools.window ?? 1);
  return {
    curie: TEMPS.curie,
    centers: NORM.centers.slice(),
    half: NORM.half.map((h) => h * wk * (W.rate / 1.3)),   // same time window for every blade: a slow-heating bar gets a narrower band in C
    k: NORM.baseRate * W.rate * (tools.heat ?? 1) * (p.knobs?.speed ?? 1),
    fire: NORM.fire, start: NORM.start, cycles: NORM.cycles,
  };
}

// steel temperature after `t` seconds of heating from `T0`, and the time to reach `T`
export const tempAt = (cfg, T0, t) => cfg.fire - (cfg.fire - T0) * Math.exp(-cfg.k * t);
export const timeTo = (cfg, T0, T) => Math.log((cfg.fire - T0) / Math.max(1, cfg.fire - T)) / cfg.k;

// value of one pull: offset d (C) from the cycle centre, half window h
export function cycleValue(d, h) {
  const x = Math.abs(d) / h;
  if (x <= 0.4) return 1;
  if (x <= 1) return 1 - 0.38 * (x - 0.4) / 0.6;
  if (x <= 2.2) return 0.5 * (1 - (x - 1) / 1.2);
  return 0;
}
export function cycleKind(d, h) { const x = Math.abs(d) / h; return x <= 0.4 ? 'perfect' : x <= 1 ? 'good' : 'miss'; }
export function cycleNote(cfg, i, T) {
  const d = T - cfg.centers[i], h = cfg.half[i];
  if (T < cfg.curie) return 'Still magnetic';
  if (d < -h) return 'Not through';
  if (d > h) return 'Overheated';
  return null;
}
// auto pull when the steel is this hot (the grain is growing badly)
export const overLimit = (cfg, i) => cfg.centers[i] + cfg.half[i] * 3.2;

export function normResult(cfg, pulls) {
  const vals = pulls.map((P, i) => cycleValue(P.T - cfg.centers[i], cfg.half[i]));
  const raw = vals.reduce((a, v) => a + v, 0) / Math.max(1, cfg.cycles);
  const flaws = [];
  const over = pulls.filter((P, i) => P.T > cfg.centers[i] + cfg.half[i] * 2.2).length;
  if (over >= 2) flaws.push({ kind: 'crack', cause: 'grain grown coarse from overheating', severity: 0.2 + 0.1 * over });
  return { score: Math.pow(Math.max(0, Math.min(1, raw)), 1.15), flaws, vals };
}

// The bot: watches for the magnet to let go, then presses after the delay it thinks reaches the
// target; low skill misreads the delay and reacts late.
export function createNormBot(rng, skill, cfg) {
  const b = createBot(rng, skill), s = b.skill;
  const g = () => { const u = Math.max(1e-9, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  return {
    bot: b,
    // delay (s) after the magnet lets go for cycle i
    delay(i) {
      const ideal = timeTo(cfg, cfg.curie, cfg.centers[i]);
      const sig = 0.05 + 1.0 * (1 - s);              // reading the colour + reaction spread (s)
      let d = ideal + b.errMs() / 1000 + g() * sig + (1 - s) * 0.22;
      if (b.lapse()) d += 0.5 + rng() * 0.7;
      return Math.max(0.02, d);
    },
  };
}

export function simulateNorm(params, skill) {
  const cfg = normConfig(params);
  const bot = createNormBot(params.rng, skill, cfg);
  const pulls = [];
  let dur = 0.4;
  for (let i = 0; i < cfg.cycles; i++) {
    const tCurie = timeTo(cfg, cfg.start, cfg.curie);
    const tMax = timeTo(cfg, cfg.start, overLimit(cfg, i));
    const tPull = Math.min(tMax, tCurie + bot.delay(i));
    const T = tempAt(cfg, cfg.start, tPull);
    pulls.push({ T, t: tPull });
    dur += tPull + NORM.lift + NORM.cool + (i < cfg.cycles - 1 ? NORM.back + NORM.gap : 0.6);
  }
  const r = normResult(cfg, pulls);
  return { ...r, duration: dur, judgements: pulls.map((P, i) => ({ t: i, kind: cycleKind(P.T - cfg.centers[i], cfg.half[i]) })), pulls };
}

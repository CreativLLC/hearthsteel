// Heat (step 2 + every reheat): the pure model, shared by the live minigame, its autoplay bot and
// simulate(). No three.js, no DOM (node-testable).
//
// Real craft: a coal fire with no blast sits well below forging heat; air from the bellows makes it
// roar. Steel creeps toward the fire's temperature (thin stock faster than heavy stock). Forge between
// orange and yellow; dull red is too cold (cracks, cold shuts); sparkling white is burning steel.
//
// Model: air (0..2.2) gets an impulse per pump and decays (tau 1.1 s). The fire's equilibrium
// temperature Teq = idle + gain * air; the steel follows Teq at rate k. Pumping on every beat settles
// a little above the band top, every other beat well below it, so holding the band means pumping on
// the beat and skipping the odd beat. Off-beat pumps are jerky: more air and a heat spike.
// Soak fills only inside the band, pauses below it, drains above it.
import { TEMPS } from '../../game/data/craft.js';
import { judge as judgeKind, judgementValue } from '../../game/scoring.js';
import { createBot } from '../kit/bot.js';

// per weapon: heating rate (thin dagger stock heats fast, a longsword bar slowly) and soak seconds
export const HEAT_WEAPON = {
  dagger: { rate: 1.3, soak: 5.5 },
  longsword: { rate: 0.75, soak: 7.5 },
  axe: { rate: 0.85, soak: 7.0 },
  spear: { rate: 1.05, soak: 6.0 },
};
export const PUMP_AIR = { perfect: 0.5, good: 0.46, miss: 0.68 };
const TAU_AIR = 1.1, BASE_RATE = 0.22, AIR_MAX = 2.2;
const EVERY_BEAT_AIR = 0.77; // mean air with one perfect pump per beat at 84 bpm

export function heatConfig(p) {
  const W = HEAT_WEAPON[p.weapon] || HEAT_WEAPON.dagger;
  const tools = p.tools || {};
  const reheat = !!p.reheat;
  const raw = (p.reheat?.band || TEMPS.forgeIdeal).slice();
  const c = (raw[0] + raw[1]) / 2, h = ((raw[1] - raw[0]) / 2) * (tools.window ?? 1);
  const band = [c - h, c + h];
  const idle = raw[0] - 180;                                  // coals with no blast
  const gain = (raw[1] + 50 - idle) / EVERY_BEAT_AIR;         // every beat -> just over the top
  return {
    reheat, band, idle, gain,
    burn: TEMPS.burn, cold: TEMPS.forgeMin, white: 1250,
    k: BASE_RATE * W.rate * (tools.heat ?? 1) * (p.knobs?.speed ?? 1),
    power: tools.power ?? 1,
    soakSec: reheat ? 3 : W.soak * (p.knobs?.durationMul ?? 1),
    windowMs: p.knobs?.windowMs || 110,
    maxSec: reheat ? 24 : 38,
    readyWait: 4.0,                                           // auto pull this long after the soak is full
    T0: Math.max(TEMPS.ambient, Math.min(p.workpiece?.temp ?? TEMPS.ambient, raw[0] - 60)),
  };
}

export function createHeatSim(cfg) {
  const s = {
    cfg, t: 0, T: cfg.T0, air: 0, soak: 0, ready: false, readyAt: null, pulled: null,
    overSec: 0, burnSec: 0, inBandSec: 0, firstBand: null, pumps: [], spike: 0, lastPump: -9,
    // share of the time since the needle first reached the band that it stayed inside (steadiness)
    steady() { return s.firstBand == null ? 0 : Math.min(1, s.inBandSec / Math.max(0.01, (s.pulled?.t ?? s.t) - s.firstBand)); },
    zone() { const T = s.T; return T >= cfg.burn ? 'burn' : T > cfg.band[1] ? 'hot' : T >= cfg.band[0] ? 'band' : T < cfg.cold ? 'cold' : 'warm'; },
    teq() { return cfg.idle + cfg.gain * s.air; },
    rate() { return cfg.k * (s.teq() - s.T); },
    // a pump at sim time t judged `kind` ('perfect' | 'good' | 'miss' = off the beat)
    pump(kind) {
      s.air = Math.min(AIR_MAX, s.air + PUMP_AIR[kind] * cfg.power);
      if (kind === 'miss') { s.T += 10 * cfg.power; s.spike = 1; }
      s.pumps.push(kind); s.lastPump = s.t;
    },
    step(dt) {
      if (s.pulled) return;
      s.t += dt;
      s.air *= Math.exp(-dt / TAU_AIR);
      s.spike *= Math.exp(-dt * 4);
      s.T += (s.teq() - s.T) * (1 - Math.exp(-cfg.k * dt));
      const z = s.zone();
      const r = dt / cfg.soakSec;
      if (!s.ready) {
        if (z === 'band') { s.soak = Math.min(1, s.soak + r); s.inBandSec += dt; if (s.firstBand == null) s.firstBand = s.t - dt; }
        else if (z === 'hot') s.soak = Math.max(0, s.soak - 0.6 * r);
        else if (z === 'burn') s.soak = Math.max(0, s.soak - 1.2 * r);
        if (s.soak >= 1) { s.ready = true; s.readyAt = s.t; }
      }
      if (z === 'hot' || z === 'burn') s.overSec += dt;
      if (z === 'burn') s.burnSec += dt;
    },
    pull(reason = 'player') { if (!s.pulled) s.pulled = { t: s.t, T: s.T, soak: s.soak, reason }; return s.pulled; },
  };
  return s;
}

// quality of the pull temperature: the top of the band is best
export function pullQuality(cfg, T) {
  const [a, b] = cfg.band, w = b - a;
  if (T >= cfg.burn) return 0.3;
  if (T > b) return 0.8 - 0.35 * (T - b) / Math.max(1, cfg.burn - b);
  if (T >= a) return Math.min(1, 0.45 + 0.55 * (T - a) / (0.75 * w));
  return Math.max(0, 0.4 * (T - (a - 250)) / 250);
}

export function pullKind(q) { return q >= 0.93 ? 'perfect' : q >= 0.7 ? 'good' : 'miss'; }

export function heatResult(s) {
  const cfg = s.cfg, P = s.pulled || { T: s.T, soak: s.soak };
  const rhythm = s.pumps.length ? s.pumps.reduce((a, k) => a + judgementValue(k), 0) / s.pumps.length : 0.5;
  const pq = pullQuality(cfg, P.T);
  const steady = s.steady();
  const soakQ = Math.pow(Math.max(0, Math.min(1, P.soak)), 1.3) * Math.pow(steady, 1.5);
  let score = 0.3 * soakQ + 0.35 * rhythm + 0.35 * pq - 0.03 * Math.max(0, s.overSec - 0.5);
  const flaws = [], notes = [];
  if (s.burnSec > 0.9) {
    const sev = Math.min(1, 0.2 + (s.burnSec - 0.9) / 3);
    flaws.push({ kind: 'burn', cause: 'burnt at white heat', severity: +sev.toFixed(2) });
    score -= 0.12 * sev;
  }
  if (P.T < cfg.cold + 60 && !cfg.reheat) { flaws.push({ kind: 'crack', cause: 'pulled too cold: cold shut risk', severity: +Math.min(0.6, 0.15 + (cfg.cold + 60 - P.T) / 400).toFixed(2) }); }
  if (P.soak < 1) notes.push('Pulled before the heat soaked through');
  return {
    score: Math.pow(Math.max(0, Math.min(1, score)), 1.35), flaws,   // shaped: sloppy runs fall off faster
    parts: { soak: soakQ, steady, rhythm, pull: pq, pullT: Math.round(P.T), overSec: +s.overSec.toFixed(2), burnSec: +s.burnSec.toFixed(2), pumps: s.pumps.length, notes },
  };
}

// The bot: decides on each beat whether to pump, with perception noise and anticipation that grow
// with skill; low skill also mashes extra off-beat pumps. Times are on the sim clock.
export function createHeatBot(rng, skill, cfg) {
  const b = createBot(rng, skill), s = b.skill;
  const g = () => { const u = Math.max(1e-9, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const [a, bb] = cfg.band;
  const aim = a + (bb - a) * (0.55 + 0.3 * s);
  return {
    bot: b,
    // returns a list of { dt (offset from the beat, s) } presses for this beat
    onBeat(sim) {
      const seen = sim.T + g() * (1 - s) * 220;
      const ahead = (0.1 + 1.9 * s) * sim.rate();               // skilled smiths read where the heat is going
      const out = [];
      if (seen + ahead < aim && !b.lapse()) out.push(b.errMs() / 1000);
      if (rng() < (1 - s) * 0.4) out.push(0.3 + rng() * 0.15);    // jerky extra pump between beats
      return out;
    },
    pullDelay() { return 0.18 + (1 - s) * 1.0 + Math.abs(g()) * (1 - s) * 0.9; },
  };
}

// Headless run: same model, same bot, fixed 60 Hz steps.
export function simulateHeat(params, skill, spb = 60 / 84) {
  const cfg = heatConfig(params);
  const sim = createHeatSim(cfg);
  const bot = createHeatBot(params.rng, skill, cfg);
  const dt = 1 / 60;
  const queue = [];
  let nextBeat = spb, pullAt = null;
  while (!sim.pulled) {
    if (sim.t + dt >= nextBeat - 0.12 && !sim.ready) {
      for (const off of bot.onBeat(sim)) queue.push({ at: nextBeat + off, off });
      nextBeat += spb;
    } else if (sim.t + dt >= nextBeat) nextBeat += spb;
    queue.sort((x, y) => x.at - y.at);
    while (queue.length && queue[0].at <= sim.t + dt) {
      const q = queue.shift();
      if (sim.ready) continue;
      const near = Math.round(q.at / spb) * spb;
      sim.pump(judgeKind((q.at - near) * 1000, cfg.windowMs));
    }
    sim.step(dt);
    if (sim.ready && pullAt == null) pullAt = sim.t + bot.pullDelay();
    if (pullAt != null && sim.t >= pullAt) sim.pull('player');
    if (sim.ready && sim.t - sim.readyAt > cfg.readyWait) sim.pull('wait');
    if (sim.t > cfg.maxSec) sim.pull('time');
  }
  const r = heatResult(sim);
  return { ...r, duration: sim.t, judgements: sim.pumps.map((kind, i) => ({ t: i, kind })) };
}

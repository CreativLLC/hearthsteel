// Cut the fuller (step 4): the pure model, shared by the live minigame, its bot and simulate().
// No three.js, no DOM (node-testable).
//
// Real craft: a fuller is a groove hammered into the hot blade with a round-nosed fullering tool (a
// "top fuller" held on the steel and struck with the hammer). It lightens the blade and stiffens it
// (an I-beam section); it was never a "blood groove". The tool must stay on the blade's midline or
// the groove wanders and the blade's balance and symmetry suffer.
//
// Game (a steady-hand steering game, NOT a timing game): the tool drifts sideways off the guide line
// by itself (smooth seeded noise, growing a little toward the tip, plus a kick after every blow); the
// player keeps it centred with the analog axis (A/D or mouse X) and strikes (primary) whenever they
// choose. Each blow is judged only on how centred the tool is at that moment, sinks one section of
// groove at that offset, and the tool steps toward the tip. The pressure is the cooling steel: wait
// too long to line up and it gets too cold.
// Offsets are in gauge units: 0 = on the line, +-1 = at the edge of the allowed groove band.
import { TUNING } from '../../game/data/tuning.js';
import { createBot } from '../kit/bot.js';

export const FULLER = {
  settle: 0.36,      // s after a blow (the tool slides to the next spot) before the next blow counts
  lead: 0.6,         // s before the first blow (placing the tool)
  tipDrift: 0.45,    // drift grows by this much from the first spot to the last
  sweet: 0.12,       // |offset| for a clean (PERFECT) blow
  good: 0.32,        // |offset| beyond this the blow is off the line (MISS)
  keyRate: 1.7,      // gauge units / s at full A/D
  mouseGain: 3.2,    // gauge units per screen width of mouse travel
  kick: 0.6,         // sideways velocity kick after a blow (units / s)
  kickTau: 0.32,
  stepT: 0.32,       // s for the tool to slide to the next spot
  crackT: 750,
  finishT: 2.6,      // s: the hand pass and the glint
  u0: 0.1, u1: 0.68, // groove span along the blade (blade 0..1), matches the workpiece fuller range
};
export const FULLER_WEAPON = {
  dagger: { blows: 6, drift: 0.9, cool: 0.012 },
  longsword: { blows: 10, drift: 1.1, cool: 0.012 },
  axe: { blows: 5, drift: 1.0, cool: 0.006 },
  spear: { blows: 5, drift: 1.0, cool: 0.006 },
};
const JV = TUNING.judge.value;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const clamp01 = (x) => clamp(x, 0, 1);
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
// smooth 1D value noise in -1..1
export function noise1(x, seed) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return (hash(i + seed * 17.13) * (1 - u) + hash(i + 1 + seed * 17.13) * u) * 2 - 1;
}

export function fullerConfig(p) {
  const W = FULLER_WEAPON[p.weapon] || FULLER_WEAPON.dagger;
  const tools = p.tools || {}, knobs = p.knobs || {};
  const wk = (knobs.windowMs || 110) / 110;
  return {
    weapon: p.weapon || 'dagger',
    blows: W.blows,
    drift: 0.95 * W.drift * (knobs.speed ?? 1) * (knobs.drift ?? 1) / (tools.steady ?? 1),
    sweet: FULLER.sweet * wk * (tools.window ?? 1), good: FULLER.good * wk * (tools.window ?? 1),
    cool: W.cool * (knobs.cool ?? 1) / (tools.cool ?? 1),
    spb: 60 / (p.beat?.bpm || 84),
    seed: ((p.seed ?? 1) * 7 + 3) >>> 0,
    T0: p.workpiece?.temp ?? 1050,
  };
}

export function blowU(cfg, k) { return FULLER.u0 + (FULLER.u1 - FULLER.u0) * (cfg.blows > 1 ? k / (cfg.blows - 1) : 0.5); }

export function newFullerWork() { return { k: 0, cuts: [], js: [], cold: 0, coldSev: 0, heats: 1, done: false, play: 0 }; }

// times are sim seconds from the session start; the player strikes at their own pace
export function createFullerSim(cfg, saved = null, rng = Math.random) {
  const W = saved || newFullerWork();
  const s = {
    cfg, W, t: 0, T: cfg.T0, off: 0, kv: 0, events: [], noiseT: (cfg.seed % 97) * 1.7, readyAt: FULLER.lead,
    get ready() { return !s.done && s.t >= s.readyAt; },
    zone() { const a = Math.abs(s.off); return a <= cfg.sweet ? 'perfect' : a <= cfg.good ? 'good' : 'miss'; },
    get k() { return W.k; },
    get done() { return W.k >= cfg.blows; },
    // advance by dt with the player's steering: axisX (-1..1 held keys), mouseDx (screen widths)
    step(dt, axisX = 0, mouseDx = 0) {
      s.t += dt; W.play += dt;
      s.T = 20 + (s.T - 20) * Math.exp(-cfg.cool * dt);
      s.noiseT += dt * 0.85;
      const tip = 1 + FULLER.tipDrift * (cfg.blows > 1 ? Math.min(1, W.k / (cfg.blows - 1)) : 0);
      const drift = cfg.drift * tip * (noise1(s.noiseT, cfg.seed) * 0.85 + 0.35 * noise1(s.noiseT * 2.7 + 9, cfg.seed + 3));
      s.kv *= Math.exp(-dt / FULLER.kickTau);
      s.off += (drift + s.kv) * dt + axisX * FULLER.keyRate * dt + mouseDx * FULLER.mouseGain;
      s.off = clamp(s.off, -1.25, 1.25);
      return s.events.splice(0);
    },
    // a blow now (the player's choice); null while the tool is still sliding into place
    press() { return s.ready ? s.blow() : null; },
    blow() {
      const landed = true;
      const k = W.k, off = s.off, ao = Math.abs(off);
      const kind = s.zone(), why = kind === 'miss' ? 'Off the line' : null, ms = null;
      // centring credit falls off gently past the line (a near miss still cuts a usable groove)
      const center = clamp01(1 - Math.max(0, ao - cfg.sweet * 0.5) / (cfg.good * 3.2));
      const eff = Math.pow(clamp01((s.T - 650) / 300), 0.6);
      const depth = clamp01((0.55 + 0.45 * center) * (0.35 + 0.65 * eff));
      let crack = 0;
      if (landed && s.T < FULLER.crackT) { W.cold++; crack = 0.06 + (FULLER.crackT - s.T) * 0.002; W.coldSev += crack; }
      W.cuts.push({ u: blowU(cfg, k), off: landed ? clamp(off, -1.25, 1.25) : 0, depth });
      W.js.push({ t: s.t, kind, center });
      W.k++; s.readyAt = s.t + FULLER.settle;
      if (W.k >= cfg.blows) W.done = true;
      // the blow knocks the tool sideways (a random side), the slide to the next spot keeps the offset
      if (landed) s.kv += (rng() < 0.5 ? -1 : 1) * FULLER.kick * (0.6 + 0.4 * rng()) * cfg.drift / 0.6;
      const r = { type: 'blow', k, kind, why, ms, off, center, depth, landed, crack, T: s.T };
      s.events.push(r);
      return r;
    },
  };
  return s;
}

export function fullerResult(W, cfg) {
  const js = W.js, n = Math.max(1, js.length);
  const nP = js.filter((j) => j.kind === 'perfect').length, nG = js.filter((j) => j.kind === 'good').length;
  const rq = (nP + 0.5 * nG) / n;
  const center = js.reduce((a, j) => a + j.center, 0) / n;
  const depth = W.cuts.length ? W.cuts.reduce((a, c) => a + c.depth, 0) / W.cuts.length : 0;
  // wander: how far the groove line strays step to step
  let wander = 0; for (let i = 1; i < W.cuts.length; i++) wander += Math.abs(W.cuts[i].off - W.cuts[i - 1].off); wander /= Math.max(1, W.cuts.length - 1);
  const cold = Math.min(1, W.coldSev);
  const raw = 0.25 * rq + 0.5 * center + 0.25 * depth - 0.25 * cold - 0.1 * Math.max(0, wander - 0.15);
  const score = clamp01(SCALE[0] * raw + SCALE[1]);
  const flaws = [];
  if (W.coldSev > 0.05) flaws.push({ kind: 'crack', cause: 'fullered below cherry red', severity: +Math.min(1, W.coldSev).toFixed(2) });
  // balance from how centred and straight the groove is; toughness from its depth (worked hot) and no cracks
  const stats = { balance: clamp01(0.4 * score + 0.45 * Math.pow(center, 1.3) + 0.15 * clamp01(1 - wander)), toughness: clamp01(0.5 * score + 0.3 * depth + 0.2 * (1 - cold)) };
  const notes = [];
  notes.push(center > 0.85 ? '+ A straight, even groove' : center > 0.6 ? 'The groove wanders a little' : 'The groove wanders off the midline');
  if (depth < 0.6) notes.push('A shallow groove: the steel was cooling');
  if (W.cold) notes.push(`${W.cold} cold blow${W.cold > 1 ? 's' : ''}: crack risk`);
  return { score, flaws, stats, notes, fuller: +(0.25 + 0.6 * depth * (0.5 + 0.5 * center)).toFixed(3), parts: { rq, center, depth, wander, cold } };
}
const SCALE = [1.9, -0.88];   // raw -> score: skill 0.4 bot ~0.4, skill 0.9 ~0.9 (tools/playtest)

// The bot: steers with perception noise and reaction lag (less with skill); strikes when it sees the
// tool inside its own tolerance (tighter with skill), or out of impatience as the steel cools.
export function createFullerBot(rng, skill, cfg) {
  const b = createBot(rng, skill), s = b.skill;
  const g = () => { const u = Math.max(1e-9, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  let seen = 0, look = 0, err = 0, waited = 0, react = -1;
  const tol = cfg.sweet * (0.6 + 3.2 * (1 - s));
  const patience = 0.2 + 1.4 * s;
  return {
    bot: b,
    steer(dt, off) {
      look -= dt;
      if (look <= 0) { seen = off + g() * (1 - s) * 0.42; err = g() * (1 - s) * 0.2; look = 0.07 + (1 - s) * 0.28; }
      const gain = 1.0 + 5.0 * s;
      return clamp(-(seen + err) * gain, -1, 1);
    },
    // per frame while the tool is ready: true = strike now (after a human reaction delay)
    decide(dt, sim) {
      if (!sim.ready) { waited = 0; react = -1; return false; }
      waited += dt;
      if (react >= 0) { react -= dt; return react < 0; }
      if (Math.abs(seen) <= tol || waited > patience) { react = 0.12 + (1 - s) * 0.18 + Math.abs(g()) * 0.05; if (b.lapse()) react += 0.3; }
      return false;
    },
    leave(T, remaining) { return remaining > 1 && T < 790 && (T < 745 || rng() > (1 - s) * 0.7); },
    reheatTo() { return 1090 + 80 * s + (rng() - 0.5) * 60; },
  };
}

export function simulateFuller(params, skill) {
  const cfg = fullerConfig(params);
  const bot = createFullerBot(params.rng, skill, cfg);
  let W = newFullerWork(), T0 = cfg.T0, playS = 0, sessions = 0;
  const dt = 1 / 60;
  while (!W.done && sessions < 5) {
    sessions++;
    const sim = createFullerSim({ ...cfg, T0 }, W, params.rng);
    let left = false;
    while (!sim.done && sim.t < 90) {
      sim.step(dt, bot.steer(dt, sim.off), 0);
      if (bot.decide(dt, sim)) { sim.press(); sim.events.length = 0; if (bot.leave(sim.T, cfg.blows - W.k)) { left = true; break; } }
    }
    playS += sim.t;
    if (left) { W.heats++; T0 = bot.reheatTo(); }
  }
  const r = fullerResult(W, cfg);
  return { ...r, duration: playS + FULLER.finishT, heats: W.heats, judgements: W.js.map(({ t, kind }) => ({ t, kind })), work: W };
}

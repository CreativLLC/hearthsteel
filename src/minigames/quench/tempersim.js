// Temper (step 8): the pure model, shared by the live minigame, its autoplay bot and simulate().
// No three.js, no DOM (node-testable).
//
// Real craft: a hardened blade is brittle; gentle reheating relaxes it. On polished steel a thin oxide
// film shows how hot each part got: pale straw ~200 C, straw/gold 220-240, bronze 250-260, purple
// 270-280, blue 290-300. The colours never go back (they record the highest heat), and hotter =
// tougher but softer. A good blade gets a hard edge (straw/gold) and a springy spine (purple/blue):
// the smith heats the SPINE over low coals and lets the colour run toward the edge.
//
// Grid: NU cells along the blade (heel -> tip) x NA across (0 = spine / centre line, 1 = the edge).
// Controls: x 0..1 = which part of the blade sits over the hottest coals, h 0..1 = how far the spine is
// from the coals (0 = close, strong; 1 = lifted away, no heat). Heat enters at the spine under x and
// conducts toward the edge and along the blade; the thin edge takes it fast. Colour = Tmax.
import { TEMPER_COLORS } from '../../game/data/craft.js';
import { createBot } from '../kit/bot.js';

export const NU = 24, NA = 6;
const AMB = 40;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const C = Object.fromEntries(TEMPER_COLORS.map((c) => [c.id, c.c]));
// colour targets with a little room (centre temps); 'purple-blue' between the two
C['purple-blue'] = 287;

// Per weapon: the wanted bands. zones: { id, label, want (colour id), w(u, a) weight 0..1 }. The
// target temperature at a cell is the weighted mix of the zone targets.
export const TEMPER_WEAPON = {
  dagger: { len: 0.27, zones: [
    { id: 'edge', label: 'Edge', want: 'straw', w: (u, a) => sstep(0.55, 0.95, a) },
    { id: 'spine', label: 'Spine', want: 'bronze', w: (u, a) => 1 - sstep(0.3, 0.7, a) },
  ] },
  longsword: { len: 0.8, tolK: 1.7, zones: [
    { id: 'edge', label: 'Edge', want: 'gold', w: (u, a) => sstep(0.55, 0.95, a) },
    { id: 'spine', label: 'Spine', want: 'purple-blue', w: (u, a) => 1 - sstep(0.3, 0.7, a) },
  ] },
  axe: { len: 0.17, tolK: 1.35, zones: [
    { id: 'edge', label: 'Bit', want: 'bronze', w: (u, a) => sstep(0.6, 0.85, u) * sstep(0.3, 0.8, a) },
    { id: 'body', label: 'Body', want: 'blue', w: (u, a) => 1 - sstep(0.6, 0.85, u) * sstep(0.3, 0.8, a) },
  ] },
  spear: { len: 0.3, tolK: 1.6, zones: [
    { id: 'edge', label: 'Tip', want: 'gold', w: (u) => sstep(0.55, 0.8, u) },
    { id: 'spine', label: 'Socket end', want: 'purple', w: (u) => 1 - sstep(0.55, 0.8, u) },
  ] },
};

export function temperConfig(p) {
  const W = TEMPER_WEAPON[p.weapon] || TEMPER_WEAPON.dagger;
  const tools = p.tools || {}, k = p.knobs || {};
  const zones = (p.step?.temperBands?.[p.weapon] ? W.zones.map((z) => ({ ...z, want: p.step.temperBands[p.weapon][z.id] || z.want })) : W.zones)
    .map((z) => ({ ...z, T: C[z.want] ?? 250 }));
  const target = new Float32Array(NU * NA);
  for (let i = 0; i < NU; i++) for (let j = 0; j < NA; j++) {
    const u = (i + 0.5) / NU, a = j / (NA - 1);
    let sw = 0, st = 0;
    for (const z of zones) { const w = Math.max(1e-4, z.w(u, a)); sw += w; st += w * z.T; }
    target[i * NA + j] = st / sw;
  }
  // a long blade is painted with a narrower patch of heat (relative to its length)
  const sigU = clamp(0.06 / Math.sqrt(W.len), 0.07, 0.22);
  return {
    W, zones, target, sigU,
    tol: 9 * (W.tolK ?? 1) * (k.bandTol ?? 1) * (tools.window ?? 1),   // tolK (Phase 7 balance): long blades are harder to paint evenly      // band tolerance (C)
    power: 235 * Math.sqrt(W.len / 0.27) * (tools.heat ?? 1) * (k.speed ?? 1),        // C/s at the spine, held close
    condA: 2.1 * (k.conduct ?? 1), condU: 0.8 * (k.conduct ?? 1),
    cool: 0.025,
    vX: 0.75, vH: 1.6, mouseX: 1.6, mouseH: 3.0,
    maxSec: 40, settle: 1.6,
    T0: clamp(p.workpiece?.temp ?? AMB, AMB, 150),
  };
}

export function createTemperSim(cfg) {
  const T = new Float32Array(NU * NA).fill(cfg.T0), Tmax = new Float32Array(NU * NA).fill(cfg.T0);
  const s = {
    cfg, t: 0, x: 0.5, h: 0.75, T, Tmax, phase: 'play', settleT: 0, ended: null,
    heatIn(i, j) {
      const u = (i + 0.5) / NU, a = j / (NA - 1);
      const S = Math.pow(1 - clamp(s.h, 0, 1), 2);
      return cfg.power * S * Math.exp(-Math.pow((u - s.x) / cfg.sigU, 2)) * (1 - 0.95 * sstep(0, 0.5, a));
    },
    step(dt, { ax = 0, ay = 0, mx = 0, my = 0, setX = null, setH = null } = {}) {
      const ev = [];
      if (s.phase === 'play') {
        if (setX != null) s.x = setX; else s.x += ax * cfg.vX * dt + mx * cfg.mouseX;
        if (setH != null) s.h = setH; else s.h += ay * cfg.vH * dt - my * cfg.mouseH;   // W / mouse up = lift away, S / mouse down = closer
        s.x = clamp(s.x, -0.05, 1.05); s.h = clamp(s.h, 0, 1);
      } else s.h = Math.min(1, s.h + dt * 2);
      const n = Math.max(1, Math.ceil(dt / 0.01)), hh = dt / n;
      const d = new Float32Array(NU * NA);
      for (let k = 0; k < n; k++) {
        for (let i = 0; i < NU; i++) for (let j = 0; j < NA; j++) {
          const id = i * NA + j, Tc = T[id];
          const a = j / (NA - 1), mass = 1 - 0.55 * a;           // the thin edge takes heat fast
          let lap = 0;
          if (j > 0) lap += T[id - 1] - Tc; if (j < NA - 1) lap += T[id + 1] - Tc;
          let lu = 0;
          if (i > 0) lu += T[id - NA] - Tc; if (i < NU - 1) lu += T[id + NA] - Tc;
          const heat = s.phase === 'play' ? s.heatIn(i, j) : 0;
          const cool = (s.phase === 'play' ? cfg.cool : 0.9) * (Tc - AMB);
          d[id] = (heat + cfg.condA * lap + cfg.condU * lu) / mass - cool;
        }
        for (let id = 0; id < NU * NA; id++) { T[id] += d[id] * hh; if (T[id] > Tmax[id]) Tmax[id] = T[id]; }
      }
      s.t += dt;
      if (s.phase === 'play') {
        const z = s.zoneStats();
        const edge = z.find((q) => q.id === 'edge');
        if (edge && edge.err > cfg.tol + 55) { s.end('overshoot'); ev.push('overshoot'); }
        else if (s.t > cfg.maxSec) { s.end('time'); ev.push('time'); }
      } else if (s.phase === 'settle') {
        s.settleT += dt;
        if (s.settleT >= cfg.settle) { s.phase = 'done'; ev.push('done'); }
      }
      return ev;
    },
    clone() { const c = createTemperSim(cfg); c.T.set(T); c.Tmax.set(Tmax); Object.assign(c, { t: s.t, x: s.x, h: s.h, phase: s.phase, settleT: s.settleT }); return c; },
    // the player sets it down: heat stops, the colour still creeps a moment while it cools
    end(reason = 'player') { if (s.phase !== 'play') return; s.ended = { reason, t: s.t, h: s.h }; s.phase = 'settle'; s.settleT = 0; },
    // per zone: weighted mean error (C, Tmax - target) and match 0..1
    zoneStats() {
      return cfg.zones.map((z) => {
        let sw = 0, se = 0, sm = 0;
        for (let i = 0; i < NU; i++) for (let j = 0; j < NA; j++) {
          const u = (i + 0.5) / NU, a = j / (NA - 1), w = z.w(u, a);
          if (w < 0.5) continue;
          const id = i * NA + j, e = Tmax[id] - z.T;
          sw += w; se += w * e; sm += w * matchOf(cfg, e);
        }
        const err = sw ? se / sw : 0;
        return { id: z.id, label: z.label, want: z.want, T: z.T, err, match: sw ? sm / sw : 0, state: err < -cfg.tol ? 'pale' : err > cfg.tol ? 'far' : 'right' };
      });
    },
    // smooth loss for the bot (mean degrees outside the tolerance, overshoot counts double)
    loss() { let l = 0; for (let id = 0; id < NU * NA; id++) { const e = Tmax[id] - cfg.target[id]; l += Math.max(0, Math.abs(e) - cfg.tol) * (e > 0 ? 2 : 1); } return l / (NU * NA); },
    match() { let s1 = 0, sw = 0; for (let id = 0; id < NU * NA; id++) { const a = (id % NA) / (NA - 1), w = 0.8 + 0.5 * a; s1 += w * matchOf(cfg, Tmax[id] - cfg.target[id]); sw += w; } return s1 / sw; },
  };
  return s;
}

const matchOf = (cfg, e) => clamp(1 - (Math.abs(e) - cfg.tol) / 30, 0, 1);

export function temperResult(s) {
  const cfg = s.cfg, zs = s.zoneStats(), m = s.match();
  const flaws = [], notes = [];
  const edge = zs.find((z) => z.id === 'edge'), spine = zs.find((z) => z.id !== 'edge');
  let score = Math.pow(clamp((m - 0.15) / 0.75, 0, 1), 1.6);   // the grid between zones never matches perfectly
  if (edge.err > cfg.tol + 14) { const sev = clamp((edge.err - cfg.tol) / 60, 0.1, 1); flaws.push({ kind: 'soft', cause: `the ${edge.label.toLowerCase()} ran past ${label(edge.want)}`, severity: +sev.toFixed(2) }); }
  if (spine.err < -cfg.tol - 14) { const sev = clamp((-spine.err - cfg.tol) / 60, 0.1, 1); flaws.push({ kind: 'brittle', cause: `the ${spine.label.toLowerCase()} never reached ${label(spine.want)}`, severity: +sev.toFixed(2) }); }
  for (const z of zs) notes.push(z.state === 'right' ? `+ ${z.label}: ${label(z.want)}, spot on` : `${z.label}: ${z.state === 'pale' ? 'too pale' : 'ran too far'} (wanted ${label(z.want)})`);
  if (s.ended?.reason === 'overshoot') notes.push('The colours ran away: the edge went soft');
  const eS = clamp(1 - Math.max(0, edge.err - cfg.tol) / 50, 0, 1), sT = clamp(1 - Math.max(0, -spine.err - cfg.tol) / 50, 0, 1);
  return {
    score: clamp(score, 0, 1), flaws, notes, zones: zs, match: m,
    stats: { toughness: clamp(score * (0.55 + 0.45 * sT), 0, 1), sharpness: clamp(score * (0.55 + 0.45 * eS), 0, 1) },
    parts: { match: +m.toFixed(2), zones: zs.map((z) => `${z.id}:${Math.round(z.err)}`).join(' '), reason: s.ended?.reason },
  };
}
const label = (id) => (TEMPER_COLORS.find((c) => c.id === id)?.label || (id === 'purple-blue' ? 'purple-blue' : id)).toLowerCase();

// The bot: sweeps the heat along the parts that still need colour (perceived with noise), holds the
// spine close while far off, eases away as it nears, and sets it down when it judges the colours
// (counting the creep still to come) are there. Low skill reads the colours late and overshoots.
export function createTemperBot(rng, skill, cfg) {
  const b = createBot(rng, skill), s = b.skill;
  const g = () => { const u = Math.max(1e-9, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  let goalX = 0.5, goalH = 0.3, next = 0, dir = 1, stopAt = null;
  const H = [0.05, 0.3, 0.6];
  // how the colours would end up: carry on for `sec` at height h, then set it down and let it settle
  const finalMatch = (sim, h, sec) => {
    const c = sim.clone();
    for (let t = 0; t < sec; t += 1 / 30) c.step(1 / 30, { setX: c.x + Math.sign(goalX - c.x) * Math.min(Math.abs(goalX - c.x), cfg.vX / 30), setH: h });
    c.end('player');
    while (c.phase !== 'done') c.step(1 / 30);
    return -c.loss();
  };
  return {
    bot: b,
    step(dt, sim) {
      next -= dt;
      if (next <= 0 && stopAt == null) {
        next = 0.2 + 0.4 * (1 - s);
        // paint where the colour is furthest behind (perceived), sweeping back and forth across it
        let bi = 0, bn = -1e9;
        for (let i = 0; i < NU; i++) {
          let n = 0; for (let j = 0; j < NA; j++) n += cfg.target[i * NA + j] - sim.Tmax[i * NA + j];
          n = n / NA + g() * (1 - s) * 30;
          if (n > bn) { bn = n; bi = i; }
        }
        goalX = clamp((bi + 0.5) / NU + dir * 0.1 + g() * (1 - s) * 0.1, 0, 1);
        if (Math.abs(sim.x - goalX) < 0.05) dir = -dir;
        // compare: set it down now vs carry on a little at each height (noisy for a weaker eye)
        const noise = () => g() * Math.pow(1 - s, 1.5) * 14;
        const now = finalMatch(sim, 1, 0) + noise();
        let best = -1e9, bh = goalH;
        for (const h of H) { const m = finalMatch(sim, h, 0.6) + noise(); if (m > best) { best = m; bh = h; } }
        goalH = rng() < (1 - s) * 0.6 ? H[Math.floor(rng() * H.length)] * (0.5 + rng()) : bh;   // a weaker hand holds it too close or too far
        let mn = 0; for (let id = 0; id < NU * NA; id++) mn += cfg.target[id] - sim.Tmax[id];
        mn = mn / (NU * NA) + g() * (1 - s) * 10;
        if (sim.t > 3 && ((now >= best - 0.05 && mn < 5 + 24 * (1 - s)) || mn < -4 - 24 * (1 - s))) stopAt = sim.t + 0.1 + (1 - s) * (0.4 + 2.2 * rng());
      }
      const ax = clamp((goalX - sim.x) / 0.06, -1, 1) * (0.7 + 0.3 * s);
      const ay = clamp(((stopAt != null ? 1 : goalH) - sim.h) / 0.08, -1, 1);
      return { ax, ay, end: stopAt != null && sim.t >= stopAt };
    },
  };
}

export function simulateTemper(params, skill) {
  const cfg = temperConfig(params);
  const sim = createTemperSim(cfg);
  const bot = createTemperBot(params.rng, skill, cfg);
  const dt = 1 / 60;
  while (sim.phase !== 'done') {
    const d = sim.phase === 'play' ? bot.step(dt, sim) : {};
    if (d.end) sim.end('player');
    sim.step(dt, d);
  }
  const r = temperResult(sim);
  return { ...r, duration: sim.t + 0.6, judgements: r.zones.map((z, i) => ({ t: i, kind: z.state === 'right' ? 'perfect' : Math.abs(z.err) < cfg.tol * 2.5 ? 'good' : 'miss' })) };
}

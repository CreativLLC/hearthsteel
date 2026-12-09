// Harden (step 7): the pure model, shared by the live minigame, its autoplay bot and simulate().
// No three.js, no DOM (node-testable).
//
// Real craft: before the quench the whole blade must sit just past non-magnetic (~800-830 C, a bright
// cherry) AT THE SAME TIME. A coal fire has a hot spot; thin parts (the tip) heat fastest, the thick
// heel by the tongs lags. Uneven heat warps in the quench; steel left far too hot grows coarse grain.
// Water quenches fastest (hardest, most crack risk: right for simple low-carbon steel); oil is gentler
// (right for most blades). In the quench, steam bursts and boiling push the blade sideways: held
// crooked while each part transforms, it sets crooked (warp).
//
// Three beats: 'heat' (slide the blade through the fire: p = how deep the tip sits, metres), 'choice'
// (oil or water), 'quench' (hold it plumb: tilt = disturbance + hand). Positions are in metres along
// the coal bed from its tang-side edge (z = 0) to the far edge (BED).
import { QUENCH } from '../../game/data/craft.js';
import { createBot } from '../kit/bot.js';

export const NC = 10;                 // heat-map cells along the blade (heel -> tip)
export const BED = 1.3;               // coal bed length (m)
export const BRACKET = [800, 830];    // critical: just past non-magnetic, bright cherry-orange
export const T_BED = 780, T_HOT = 965, T_OUT = 420, T_TARGET = 815;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// per weapon: blade length (m), hot-spot sigma (m), how much faster the tip heats, quench seconds
export const HARDEN_WEAPON = {
  dagger: { blade: 0.27, hot: 0.075, tip: 1.25, quench: 5.0 },
  longsword: { blade: 0.80, hot: 0.16, tip: 1.0, quench: 6.4, maxHeat: 24, pad: 14 },   // Phase 7 balance (was 0.72 at skill 0.8): wider hot spot, more time to even the long blade
  axe: { blade: 0.17, hot: 0.065, tip: 1.4, quench: 5.2 },     // thin bit, thick eye
  spear: { blade: 0.30, hot: 0.08, tip: 1.3, quench: 5.4 },
};

// the right medium: water only for simple low-carbon stock (common steel in an axe/tool-like blade),
// oil for everything else; step data (steps.harden.quench) can override per weapon / steel
export function rightMedium(p) {
  const q = p.step?.quench || {};
  const st = p.workpiece?.steel || p.order?.steel || 'common', steel = st.id || st;
  if (q.byWeapon?.[p.weapon]) return q.byWeapon[p.weapon];
  if (q.waterWeapons) return q.waterSteels?.includes(steel) && q.waterWeapons.includes(p.weapon) ? 'water' : 'oil';
  return p.weaponDef?.quench && steel !== 'master' ? p.weaponDef.quench : 'oil';
}

export function hardenConfig(p) {
  const W = HARDEN_WEAPON[p.weapon] || HARDEN_WEAPON.dagger;
  const tools = p.tools || {}, k = p.knobs || {};
  const widen = 6 * ((tools.window ?? 1) - 1) + (W.pad ?? 0);   // pad: long blades get a wider bracket
  const L = W.blade;
  return {
    W, L,
    bracket: [BRACKET[0] - widen, BRACKET[1] + widen],
    hot: W.hot * (k.hotSpot ?? 1) * (tools.fire ?? 1),   // a wider hot spot is easier
    hotC: BED * 0.5,
    K: 0.16 * (tools.heat ?? 1) * (k.speed ?? 1),
    kappa: 0.5,
    pMin: 0.12, pMax: BED * 0.5 + L + 0.06,           // heel can just reach the hot spot
    vKey: 0.55, mouseGain: 1.4,
    holdEven: 0.35, maxHeat: W.maxHeat ?? 18,
    T0: clamp(p.workpiece?.temp ?? 20, 20, 700),   // below ~520 it starts from a soak in the coals (see createHardenSim)
    right: rightMedium(p),
    oilBonus: clamp(tools.quenchOil ?? 0, 0, 1),        // quench-oil upgrade: less kick, less risk
    kick: (k.kick ?? 1),
    plumbSweet: 0.07, plumbMax: 0.55, handRate: 1.5, handMouse: 3.0,
    warpAt: 0.16,                                        // tilt (rad) that starts to set a bend
  };
}

const thin = (cfg, b) => 0.55 + (0.45 + cfg.W.tip) * b * b;     // 0.55 at the heel, ~1.8-2.2 at the tip
export const cellB = (i) => (i + 0.5) / NC;
export function cellZ(cfg, p, i) { return p - (1 - cellB(i)) * cfg.L; }
export function teqAt(cfg, z) {
  const bed = sstep(-0.04, 0.05, z) * sstep(BED + 0.04, BED - 0.05, z);
  const hot = Math.exp(-Math.pow((z - cfg.hotC) / cfg.hot, 2));
  return T_OUT + (T_BED - T_OUT) * bed + (T_HOT - T_BED) * hot * bed;
}
export const hotAt = (cfg, z) => Math.exp(-Math.pow((z - cfg.hotC) / cfg.hot, 2));

export function createHardenSim(cfg, rng) {
  const T = new Float32Array(NC), Tmax = new Float32Array(NC);
  // the blade has soaked in the coals while the smith banked the fire: an uneven start, tip ahead
  for (let i = 0; i < NC; i++) { T[i] = Math.max(cfg.T0, 500 + 170 * Math.pow(cellB(i), 1.4) + 25 * (rng() - 0.5)); Tmax[i] = T[i]; }
  const s = {
    cfg, t: 0, phase: 'heat', phaseT: 0, p: cfg.pMin + 0.3 * cfg.L, T, Tmax, evenT: 0, evenAt: null, pulled: null,
    medium: null, choiceT: 0,
    // quench
    q: { d: 0, v: 0, h: 0, theta: 0, front: 1, warp: new Float32Array(NC), set: new Uint8Array(NC), maxTilt: 0, sumTilt: 0, n: 0, nextKick: 0, kicks: 0 },
    inBand(i) { return T[i] >= cfg.bracket[0] && T[i] <= cfg.bracket[1]; },
    nIn() { let n = 0; for (let i = 0; i < NC; i++) if (s.inBand(i)) n++; return n; },
    spread() { let a = 1e9, b = -1e9; for (let i = 0; i < NC; i++) { a = Math.min(a, T[i]); b = Math.max(b, T[i]); } return b - a; },
    minT() { let a = 1e9; for (let i = 0; i < NC; i++) a = Math.min(a, T[i]); return a; },
    rate(i) { return cfg.K * thin(cfg, cellB(i)) * (teqAt(cfg, cellZ(cfg, s.p, i)) - T[i]); },
    // phase 'heat': move = { axis -1..1, mouse (screen widths) }
    stepHeat(dt, { axis = 0, mouse = 0, setP = null } = {}) {
      const ev = [];
      if (setP != null) s.p = setP; else s.p += axis * cfg.vKey * dt + mouse * cfg.mouseGain;
      s.p = clamp(s.p, cfg.pMin, cfg.pMax);
      const n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
      for (let k = 0; k < n; k++) {
        const dT = new Float32Array(NC);
        for (let i = 0; i < NC; i++) {
          dT[i] = cfg.K * thin(cfg, cellB(i)) * (teqAt(cfg, cellZ(cfg, s.p, i)) - T[i]);
          const l = i > 0 ? T[i - 1] : T[i], r = i < NC - 1 ? T[i + 1] : T[i];
          dT[i] += cfg.kappa * (l + r - 2 * T[i]);
        }
        for (let i = 0; i < NC; i++) { T[i] += dT[i] * h; Tmax[i] = Math.max(Tmax[i], T[i]); }
      }
      s.t += dt; s.phaseT += dt;
      const all = s.nIn() === NC;
      if (all) { if (s.evenT === 0) ev.push('even-start'); s.evenT += dt; } else { if (s.evenT > 0) ev.push('even-lost'); s.evenT = 0; }
      if (s.evenT >= cfg.holdEven) { s.pull('even'); ev.push('even'); }
      else if (s.phaseT >= cfg.maxHeat) { s.pull('time'); ev.push('time'); }
      return ev;
    },
    canPull() { return s.minT() >= cfg.bracket[0] - 60; },
    pull(reason) {
      if (s.pulled) return;
      s.pulled = { reason, t: s.t, T: Array.from(T), nIn: s.nIn(), spread: s.spread(), over: s.overheat() };
      s.phase = 'choice'; s.phaseT = 0;
    },
    // degrees-past-limit summary: grain growth risk
    overheat() { let o = 0; for (let i = 0; i < NC; i++) o += Math.max(0, Tmax[i] - 880); return o / NC; },
    choose(m) { if (s.phase !== 'choice') return; s.medium = m; s.choiceT = s.phaseT; s.phase = 'plunge'; s.phaseT = 0; },
    // phase 'quench': hand = { axis, mouse }
    startQuench() {
      s.phase = 'quench'; s.phaseT = 0;
      const q = s.q; q.nextKick = 0.15 + rng() * 0.25;
    },
    quenchDur() { return cfg.W.quench * (s.medium === 'oil' ? 1.12 : 0.9); },
    kickStrength() { const M = QUENCH[s.medium] || QUENCH.oil; return M.steam * cfg.kick * (1 - 0.35 * cfg.oilBonus); },
    stepQuench(dt, { axis = 0, mouse = 0 } = {}) {
      const q = s.q, D = s.quenchDur(), ev = [];
      s.t += dt; s.phaseT += dt;
      const k = s.phaseT / D;
      // boiling: calm vapour jacket, violent nucleate boiling around a third of the way, then calm
      const boil = 0.35 + 1.3 * Math.exp(-Math.pow((k - 0.32) / 0.2, 2));
      const ks = s.kickStrength();
      q.nextKick -= dt;
      if (q.nextKick <= 0 && k < 0.92) {
        const sign = rng() < 0.5 ? -1 : 1, mag = (0.25 + 0.5 * rng()) * ks * boil;
        q.v += sign * mag; q.kicks++;
        ev.push({ type: 'kick', side: sign, mag });
        q.nextKick = (0.32 + 0.5 * rng()) / Math.max(0.4, boil * (0.6 + 0.6 * ks));
      }
      // a small boiling shiver all the time
      q.v += (rng() - 0.5) * 0.9 * ks * boil * dt;
      q.v *= Math.exp(-2.4 * dt);
      q.d += q.v * dt;
      q.h = clamp(q.h + axis * cfg.handRate * dt + mouse * cfg.handMouse, -0.7, 0.7);
      q.theta = q.d + q.h;
      const at = Math.abs(q.theta);
      q.maxTilt = Math.max(q.maxTilt, at); q.sumTilt += at * dt; q.n += dt;
      // the cooling front runs tip -> heel; each cell sets at the tilt it had when the front passed
      const front = 1 - Math.min(1, k / 0.85);
      q.front = front;
      for (let i = 0; i < NC; i++) {
        if (!q.set[i] && cellB(i) >= front) { q.set[i] = 1; q.warp[i] = at; ev.push({ type: 'set', i }); }
      }
      if (s.phaseT >= D) { s.phase = 'lift'; s.phaseT = 0; ev.push({ type: 'done' }); }
      return ev;
    },
  };
  return s;
}

// result (pure): rng rolls the rare crack
export function hardenResult(s, rng) {
  const cfg = s.cfg, P = s.pulled || { T: Array.from(s.T), nIn: s.nIn(), spread: s.spread(), over: s.overheat() };
  const frac = P.nIn / NC;
  const evenQ = clamp(0.5 * frac + 0.5 * (1 - (P.spread - 30) / 90), 0, 1);
  const coldCells = P.T.filter((x) => x < cfg.bracket[0] - 40).length;   // would not harden fully
  const over = s.overheat();
  const overQ = clamp(1 - over / 45, 0, 1);
  const right = s.medium === cfg.right;
  const choiceQ = s.medium ? (right ? 1 : 0.3) : 0;
  // straightness: the tilt each part had as it set (degrees off plumb matter past the sweet zone)
  let w = 0;
  for (let i = 0; i < NC; i++) w += Math.max(0, s.q.warp[i] - cfg.plumbSweet * 0.6);
  w /= NC;
  const straight = clamp(1 - w / 0.1, 0, 1);
  let score = 0.3 * evenQ + 0.12 * overQ + 0.2 * choiceQ + 0.38 * straight - 0.03 * coldCells;
  score = Math.pow(clamp(score, 0, 1), 1.7);
  const flaws = [], notes = [];
  // warp: a bend sets where the blade was crooked
  let bend = 0, bendAt = 0.6;
  for (let i = 0; i < NC; i++) { const b = Math.max(0, s.q.warp[i] - cfg.warpAt); if (b > bend) { bend = b; bendAt = cellB(i); } }
  if (bend > 0.02) flaws.push({ kind: 'warp', cause: 'held crooked in the quench', severity: +clamp(0.2 + bend * 2.2, 0, 1).toFixed(2) });
  if (over > 20) flaws.push({ kind: 'grain', cause: 'overheated before the quench: coarse grain', severity: +clamp(over / 80, 0.15, 1).toFixed(2) });
  // crack: rare with the right medium and even heat
  const M = QUENCH[s.medium] || QUENCH.oil;
  const uneven = clamp((P.spread - 30) / 160, 0, 1);
  const pc = M.crackRisk * (right ? 0.25 : 1.4) * (1 + 1.6 * uneven + over / 40) * (1 - 0.6 * cfg.oilBonus) * (s.medium === 'water' ? 1 : 0.6);
  const crackRoll = rng ? rng() : 1;
  let crackU = null;
  if (crackRoll < pc) {
    // it cracks where the heat was most uneven (the hottest cell next to a cold neighbour)
    let best = 0, bi = NC - 2;
    for (let i = 1; i < NC; i++) { const d = Math.abs(P.T[i] - P.T[i - 1]) + Math.max(0, P.T[i] - 850); if (d > best) { best = d; bi = i; } }
    crackU = cellB(bi);
    flaws.push({ kind: 'crack', cause: right ? 'quench crack' : `quench crack: ${M.label.toLowerCase()} was too harsh`, severity: +clamp(0.35 + 0.4 * uneven, 0, 0.9).toFixed(2) });
  }
  if (P.reason === 'even') notes.push('+ Even heat: the whole blade at hardening heat together');
  else notes.push(`Quenched uneven: ${P.nIn} of ${NC} parts at hardening heat`);
  if (coldCells) notes.push(`${coldCells} part${coldCells > 1 ? 's' : ''} too cold to harden fully`);
  if (over > 6) notes.push('Ran hot in the fire: some grain growth');
  notes.push(right ? `+ ${M.label}: the right quench for this steel` : `${M.label}: the wrong quench for this steel`);
  notes.push(straight > 0.85 ? '+ Held plumb: it came out straight' : straight > 0.55 ? 'Wobbled in the quench' : 'Went in crooked');
  const hardness = M.hardness * (s.medium === 'oil' && cfg.right === 'water' ? 0.85 : 1) * (1 - 0.25 * coldCells / NC);
  return {
    score, flaws, notes, crackU, bend: +bend.toFixed(3), bendAt,
    stats: { sharpness: clamp(score * hardness + 0.05, 0, 1), toughness: clamp(score * (1 - 0.3 * (1 - overQ)), 0, 1) },
    parts: { even: +evenQ.toFixed(2), over: +over.toFixed(1), choice: s.medium, right, straight: +straight.toFixed(2), nIn: P.nIn, spread: Math.round(P.spread), reason: P.reason },
  };
}

// The bot. heat: greedy controller, picks the slide that puts the hot spot on the parts that need it
// most (with anticipation + perception noise by skill) and moves there at a human hand speed.
// quench: a delayed, noisy PD hand on the plumb line.
export function createHardenBot(rng, skill, cfg) {
  const b = createBot(rng, skill), s = b.skill;
  const g = () => { const u = Math.max(1e-9, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  let goal = null, nextDecide = 0, hist = [], wob = 0;
  const lag = 0.08 + 0.45 * (1 - s);
  return {
    bot: b,
    heat(dt, sim) {
      nextDecide -= dt;
      if (nextDecide <= 0) {
        nextDecide = 0.12 + 0.5 * (1 - s);
        // look ahead: where would each part be in tau seconds with the hot spot here? (asymmetric:
        // overshooting is worse than lagging)
        const tau = 0.5 + 0.8 * s;
        const seen = Array.from(sim.T, (T) => T + g() * (1 - s) * 80);
        let best = 1e18, bp = sim.p;
        for (let k = 0; k <= 48; k++) {
          const p = cfg.pMin + (cfg.pMax - cfg.pMin) * (k / 48);
          let c = 0;
          for (let i = 0; i < NC; i++) {
            const kk = cfg.K * thin(cfg, cellB(i));
            const Tq = seen[i] + (teqAt(cfg, cellZ(cfg, p, i)) - seen[i]) * (1 - Math.exp(-kk * tau));
            const e = Tq - T_TARGET;
            c += e > 0 ? (e * 1.7) * (e * 1.7) : e * e;
          }
          c += Math.abs(p - sim.p) * 300 * (1.2 - s);
          if (c < best) { best = c; bp = p; }
        }
        goal = bp + g() * (1 - s) * 0.16;
      }
      wob += dt;
      const err = (goal ?? sim.p) - sim.p;
      const axis = clamp(err / 0.08, -1, 1) * (0.75 + 0.25 * s) + Math.sin(wob * 3.1) * 0.25 * (1 - s);
      return { axis };
    },
    pullEarly(sim) { return s < 0.5 && sim.phaseT > 12 + 6 * s && sim.canPull() && rng() < 0.01; },
    choose() { return rng() < 0.35 + 0.65 * s ? cfg.right : (cfg.right === 'oil' ? 'water' : 'oil'); },
    choiceDelay() { return 0.7 + 1.0 * (1 - s) + rng() * 0.4; },
    plungeDelay() { return 0.35 + 0.5 * (1 - s) + rng() * 0.2; },
    quench(dt, sim) {
      const q = sim.q;
      hist.push({ t: sim.t, th: q.theta });
      while (hist.length > 2 && hist[1].t <= sim.t - lag) hist.shift();
      const h0 = hist[0], h1 = hist[Math.min(1, hist.length - 1)];
      const th = h0.th + g() * (1 - s) * 0.07;
      const dth = (h1.th - h0.th) / Math.max(1e-3, h1.t - h0.t);
      const kp = 2.5 + 5 * s, kd = 0.3 + 0.6 * s;
      return { axis: clamp(-(kp * th + kd * dth) * (0.8 + 0.4 * rng() * (1 - s)), -1, 1) };
    },
  };
}

// Headless run at 60 Hz with the same bot.
export function simulateHarden(params, skill) {
  const cfg = hardenConfig(params);
  const sim = createHardenSim(cfg, params.rng);
  const bot = createHardenBot(params.rng, skill, cfg);
  const dt = 1 / 60;
  while (sim.phase === 'heat') {
    sim.stepHeat(dt, bot.heat(dt, sim));
    if (sim.phase === 'heat' && bot.pullEarly(sim)) sim.pull('player');
  }
  const cd = bot.choiceDelay(); sim.t += cd; sim.choose(bot.choose());
  sim.t += 0.8 + bot.plungeDelay();     // camera swing + the press to plunge
  sim.startQuench();
  while (sim.phase === 'quench') sim.stepQuench(dt, bot.quench(dt, sim));
  sim.t += 1.4;                          // the lift
  const r = hardenResult(sim, params.rng);
  return { ...r, duration: sim.t, judgements: [{ t: 0, kind: r.parts.even > 0.8 ? 'perfect' : r.parts.even > 0.5 ? 'good' : 'miss' }, { t: 1, kind: r.parts.right ? 'perfect' : 'miss' }, { t: 2, kind: r.parts.straight > 0.85 ? 'perfect' : r.parts.straight > 0.55 ? 'good' : 'miss' }] };
}

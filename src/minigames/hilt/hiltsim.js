// Assemble the hilt (step 11): the pure model, shared by the live minigame, its bot and simulate().
// No three/DOM.
//
// a. Balance puzzle: pick a guard, a grip core and a pommel. The balance point (cm ahead of the guard)
//    is the mass-weighted mean of blade, tang and parts (the pommel is the counterweight); land it in
//    the weapon's target zone, keep the total weight within the client's wish, stay in budget.
// b. Wrap: the leather strip winds round the grip as the player makes circles (angle swept). Even,
//    steady circles keep the TENSION in the green; too fast bunches the leather, too slow or jerky
//    leaves slack gaps. Each turn is judged on how even it was.
// c. Peen: the tang end sticks out of the pommel; the hammer wobbles over it, the player steers it
//    onto the tang and strikes three times at their own pace (judged on aim only).
import { createBot } from '../kit/bot.js';
import { TUNING } from '../../game/data/tuning.js';
import { HILT_PARTS, HILT_WEAPON, HILT_KINDS } from '../../game/data/hilt.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const clamp01 = (x) => clamp(x, 0, 1);
const JV = TUNING.judge.value;

export const WRAP = { mid: 1.2, span: 0.85, green: 0.42, perfect: 0.84, good: 0.55 };
export const PEEN = { blows: 3, perfect: 0.13, good: 0.33, keyRate: 1.6, mouseGain: 7 };
export const HILT_T = { assemble: 2.2, peenAnim: 0.55, twist: 1.3, finish: 0.8 };

export function hiltConfig(p) {
  const W = HILT_WEAPON[p.weapon] || HILT_WEAPON.dagger;
  const tools = p.tools || {};
  const wish = p.order?.wish || {};
  const up = p.upgrades || {};
  const parts = {};
  for (const k of HILT_KINDS) parts[k] = HILT_PARTS[k].map((x) => ({ ...x, locked: !!x.unlock && !up[x.unlock] }));
  const wk = (p.knobs?.windowMs || 120) / 120;
  return {
    weapon: p.weapon, W, parts,
    target: W.target, targetText: W.targetText,
    maxWeight: wish.maxWeight ?? W.maxWeight,
    weightText: wish.maxWeight ? wish.text : W.weightText,
    wishText: wish.text || '',
    budget: p.order?.hiltBudget ?? W.budget,
    turns: Math.max(6, Math.round(W.turns * Math.sqrt(p.knobs?.durationMul ?? 1))),
    green: WRAP.green * clamp(wk, 0.7, 1.3) * (tools.window ?? 1),
    speed: p.knobs?.speed ?? 1,
    peenTol: clamp(wk, 0.7, 1.3) * (tools.window ?? 1),
  };
}

// ---- balance ----
// positions in cm, + = ahead of the guard toward the tip
export function balanceOf(cfg, pick) {
  const W = cfg.W, s = W.scale, L = W.tang.len;
  const g = pick.guard, gr = pick.grip, po = pick.pommel;
  const items = [[W.blade.m, W.blade.x], [W.tang.m, -L / 2]];
  if (g) items.push([g.weight * s, 0]);
  if (gr) items.push([gr.weight * s, -L * 0.47]);
  if (po) items.push([po.weight * s, -L * 0.94]);
  let m = 0, mx = 0; for (const [a, x] of items) { m += a; mx += a * x; }
  const weight = m;
  const cost = (g?.cost || 0) + (gr?.cost || 0) + (po?.cost || 0);
  return { bp: mx / m, weight, cost };
}
export function puzzleScore(cfg, pick) {
  const b = balanceOf(cfg, pick), [lo, hi] = cfg.target, w = hi - lo;
  const dist = b.bp < lo ? lo - b.bp : b.bp > hi ? b.bp - hi : 0;
  const balQ = dist === 0 ? 1 : 0.65 * clamp01(1 - dist / Math.max(0.8, w * 1.1));
  const weightQ = b.weight <= cfg.maxWeight ? 1 : clamp01(1 - (b.weight - cfg.maxWeight) / (cfg.maxWeight * 0.12)) * 0.8;
  const budgetQ = b.cost <= cfg.budget ? 1 : 0.7 * clamp01(1 - (b.cost - cfg.budget) / cfg.budget);
  return { ...b, balQ, weightQ, budgetQ, inZone: dist === 0, wish: b.weight <= cfg.maxWeight, inBudget: b.cost <= cfg.budget, q: 0.55 * balQ + 0.3 * weightQ + 0.15 * budgetQ };
}
export function allCombos(cfg) {
  const out = [];
  const av = (k) => cfg.parts[k].filter((x) => !x.locked);
  for (const g of av('guard')) for (const gr of av('grip')) for (const po of av('pommel')) {
    const pick = { guard: g, grip: gr, pommel: po };
    out.push({ pick, s: puzzleScore(cfg, pick) });
  }
  return out.sort((a, b) => b.s.q - a.s.q || a.s.cost - b.s.cost);
}

// ---- wrap ----
// step(dt, dTheta) with the signed angle swept this frame (rad). Events: turn { i, q, kind, tension }.
export function createWrapSim(cfg) {
  const s = {
    cfg, t: 0, angle: 0, dir: 0, ws: 0, wslow: 0, jerk: 0, tension: -1, turns: [], cur: { a: 0, q: 0, tn: 0 }, done: false, started: false,
    get progress() { return clamp01(s.angle / (2 * Math.PI * cfg.turns)); },
    step(dt, dth) {
      const ev = [];
      if (s.done || dt <= 0) return ev;
      s.t += dt;
      if (!s.dir && Math.abs(dth) > 0.02) s.dir = Math.sign(dth);
      const fw = s.dir ? Math.max(0, dth * s.dir) : 0;
      const wi = fw / dt / (2 * Math.PI);
      s.ws += (wi - s.ws) * (1 - Math.exp(-dt / 0.2));
      s.wslow += (s.ws - s.wslow) * (1 - Math.exp(-dt / 0.9));
      s.jerk += (Math.abs(s.ws - s.wslow) - s.jerk) * (1 - Math.exp(-dt / 0.5));
      if (s.dir && dth * s.dir < -0.03) s.jerk += 0.05;          // backing up is jerky
      s.tension = clamp((s.ws - WRAP.mid) / WRAP.span, -1, 1);
      if (fw > 0) {
        s.started = true;
        const g = cfg.green, a = Math.abs(s.tension);
        const qf = s.angle < 2.2 ? 1 : (a <= g ? 1 : clamp01(1 - (a - g) / 0.42)) * (1 - 0.55 * clamp01((s.jerk - 0.08) / 0.5));
        s.cur.a += fw; s.cur.q += qf * fw; s.cur.tn += s.tension * fw;
        s.angle += fw;
        while (s.cur.a >= 2 * Math.PI && !s.done) {
          const over = s.cur.a - 2 * Math.PI, k = 2 * Math.PI / s.cur.a;
          const q = s.cur.q / s.cur.a, tn = s.cur.tn / s.cur.a;
          const kind = q >= WRAP.perfect ? 'perfect' : q >= WRAP.good ? 'good' : 'miss';
          s.turns.push({ q, kind, tension: tn, t: s.t });
          ev.push({ type: 'turn', i: s.turns.length - 1, q, kind, tension: tn });
          s.cur = { a: over, q: s.cur.q * (1 - k) , tn: s.cur.tn * (1 - k) };
          if (s.turns.length >= cfg.turns) { s.done = true; s.angle = 2 * Math.PI * cfg.turns; ev.push({ type: 'done' }); }
        }
      }
      return ev;
    },
  };
  return s;
}
export const wrapQ = (turns) => (turns.length ? turns.reduce((a, t) => a + 0.6 * Math.pow(t.q, 1.5) + 0.4 * JV[t.kind], 0) / turns.length : 0);

// ---- peen ----
// the marker's wobble (units: -1..1 = the aim bar), a smooth seeded drift
export function peenWobble(seed, t, speed = 1) {
  const a = seed * 1.7;
  return 0.55 * Math.sin(t * 1.9 * speed + a) + 0.3 * Math.sin(t * 3.3 * speed + a * 2.3) + 0.15 * Math.sin(t * 5.9 * speed + a * 0.7);
}
export function peenJudge(x, tol = 1) { const a = Math.abs(x); return a <= PEEN.perfect * tol ? 'perfect' : a <= PEEN.good * tol ? 'good' : 'miss'; }

// ---- bots ----
export function createHiltBot(rng, skill, cfg) {
  const b = createBot(rng, skill), s = b.skill, e0 = 1 - s, E = 1.05 * Math.pow(e0, 0.75);
  const g = () => { const u = Math.max(1e-9, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const combos = allCombos(cfg);
  const idx = s >= 0.999 ? 0 : Math.min(combos.length - 1, Math.floor(combos.length * Math.pow(e0, 0.8) * rng() * 1.3));
  const choice = combos[idx].pick;
  const bias = g() * E * 0.55;
  let ou = 0, pause = 0;
  return {
    skill: s, choice,
    browseT: 0.5 + 0.45 * e0 + rng() * 0.25,                 // s per move in the trays
    // wrap: angular speed (turns/s) this frame
    omega(dt) {
      ou += (-ou / 0.5) * dt + g() * E * 1.0 * Math.sqrt(dt);
      if (pause > 0) { pause -= dt; return 0.15; }
      if (rng() < E * 0.28 * dt) pause = 0.15 + rng() * 0.35;
      return Math.max(0, WRAP.mid * (1 + bias) + ou);
    },
    // peen: where the strike lands (aim error), and how long the smith lines it up
    aimErr: () => g() * E * 0.42,
    lineUp: () => 0.55 + 0.5 * e0 + rng() * 0.3,
  };
}

export function hiltResult(cfg, pick, turns, peen) {
  const pz = puzzleScore(cfg, pick);
  const wq = wrapQ(turns);
  const pq = peen.length ? peen.reduce((a, k) => a + JV[k], 0) / peen.length : 0;
  const score = clamp01(0.3 * pz.balQ + 0.12 * pz.weightQ + 0.05 * pz.budgetQ + 0.38 * wq + 0.15 * pq);
  const bonus = { balance: 0, toughness: 0, element: 0 };
  for (const k of HILT_KINDS) for (const [st, v] of Object.entries(pick[k]?.stats || {})) bonus[st] = (bonus[st] || 0) + v;
  const stats = {
    balance: clamp01(0.5 * pz.balQ + 0.15 * pz.weightQ + 0.35 * wq + bonus.balance),
    toughness: clamp01(0.55 * pq + 0.45 * wq + bonus.toughness),
  };
  const notes = [];
  notes.push(pz.inZone ? `+Balance ${pz.bp.toFixed(1)} cm ahead of the guard: in the zone` : `Balance ${pz.bp.toFixed(1)} cm: ${pz.bp > cfg.target[1] ? 'blade-heavy' : 'hilt-heavy'}`);
  notes.push(pz.wish ? `+Weight ${Math.round(pz.weight)} g: ${cfg.weightText}` : `Weight ${Math.round(pz.weight)} g: heavier than wished`);
  if (!pz.inBudget) notes.push(`Parts ${pz.cost} g over the ${cfg.budget} g budget`);
  const nE = turns.filter((t) => t.kind !== 'miss').length;
  notes.push(`${nE === turns.length ? '+' : ''}Wrap: ${nE} of ${turns.length} turns even`);
  notes.push(`${pq >= 0.8 ? '+' : ''}Peen: ${peen.filter((k) => k !== 'miss').length} of ${peen.length} true blows`);
  const judgements = [...turns.map((t) => ({ t: t.t, kind: t.kind })), ...peen.map((k, i) => ({ t: 100 + i, kind: k }))];
  return { score, judgements, flaws: [], stats, puzzle: pz, wrap: wq, peen: pq, bonus, notes };
}

export function simulateHilt(params, skill) {
  const cfg = hiltConfig(params);
  const bot = createHiltBot(params.rng, skill, cfg);
  let t = 1.0;
  // browsing: about two moves per tray plus a look at the diagram, then ASSEMBLE
  t += 3 * (1 + 2 * bot.browseT) + 1.2 + (1 - bot.skill) * 3;
  t += HILT_T.assemble;
  const w = createWrapSim(cfg), dt = 1 / 60;
  while (!w.done && w.t < 40) w.step(dt, bot.omega(dt) * 2 * Math.PI * dt);
  t += w.t + 0.8;
  const peen = [];
  for (let i = 0; i < PEEN.blows; i++) { t += bot.lineUp() + HILT_T.peenAnim; peen.push(peenJudge(bot.aimErr(), cfg.peenTol)); }
  t += HILT_T.twist + HILT_T.finish;
  return { ...hiltResult(cfg, bot.choice, w.turns, peen), duration: t, pick: bot.choice };
}

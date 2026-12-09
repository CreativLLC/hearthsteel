// Set the runes (step 9): the pure model, shared by the live minigame, its bot and simulate(). No three/DOM.
//
// An original rune alphabet made in code: 12 runes, each 2 to 5 straight or gently curved strokes on
// a small grid (x 0..1, y 0..1.5, y down), 4 per element. A round shows each rune (it draws itself in
// light, then fades to a ghost or, at high difficulty, to nothing), the player cuts it stroke by
// stroke in any order, then the cut is judged on shape: coverage of the rune's strokes and how much
// of the cut lies on them, forgiving of a small offset and scale. A slow "ore charge" drains while
// tracing (dawdling costs a little Element Power). Rune chisel upgrades (tools.chisel) widen the
// tolerance; a tighter knobs.windowMs fades the ghost (memory).
import { createBot } from '../kit/bot.js';
import { TUNING } from '../../game/data/tuning.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const clamp01 = (x) => clamp(x, 0, 1);
const JV = TUNING.judge.value;

// ---- the alphabet ----
const L = (x0, y0, x1, y1) => ({ p: [[x0, y0], [x1, y1]] });
const Q = (x0, y0, cx, cy, x1, y1) => ({ p: [[x0, y0], [x1, y1]], c: [cx, cy] });
const Z = (...xy) => { const out = []; for (let i = 0; i + 3 < xy.length; i += 2) out.push(L(xy[i], xy[i + 1], xy[i + 2], xy[i + 3])); return out; };

const DEF = {
  // frost: upright, crystalline
  isk: { el: 'frost', name: 'Isk', meaning: 'Still', s: [L(0.5, 0, 0.5, 1.5), L(0.5, 0.45, 0.1, 0.05), L(0.5, 0.45, 0.9, 0.05)] },
  nara: { el: 'frost', name: 'Nara', meaning: 'Deep', s: [L(0.15, 0, 0.15, 1.5), L(0.85, 0, 0.85, 1.5), Q(0.15, 1.05, 0.5, 0.45, 0.85, 1.05)] },
  vael: { el: 'frost', name: 'Vael', meaning: 'Bite', s: [L(0.1, 0, 0.5, 0.85), L(0.9, 0, 0.5, 0.85), L(0.5, 0.85, 0.5, 1.5), L(0.25, 1.2, 0.75, 1.2)] },
  hrim: { el: 'frost', name: 'Hrim', meaning: 'Rime', s: [L(0.5, 0, 0.9, 0.75), L(0.9, 0.75, 0.5, 1.5), L(0.5, 1.5, 0.1, 0.75), L(0.5, 0.4, 0.5, 1.1)] },
  // fire: curved, rising
  kael: { el: 'fire', name: 'Kael', meaning: 'Kindle', s: [Q(0.5, 1.35, -0.05, 0.75, 0.5, 0), Q(0.5, 1.35, 1.05, 0.75, 0.5, 0), L(0.1, 1.5, 0.9, 1.5)] },
  brann: { el: 'fire', name: 'Brann', meaning: 'Roar', s: [Q(0.1, 1.5, 0.05, 0.9, 0.3, 0.45), L(0.5, 1.5, 0.5, 0), Q(0.9, 1.5, 0.95, 0.9, 0.7, 0.45)] },
  usha: { el: 'fire', name: 'Usha', meaning: 'Ember', s: [Q(0.08, 0.3, 0.5, 1.35, 0.92, 0.3), L(0.5, 0.82, 0.5, 1.5), L(0.32, 0, 0.68, 0)] },
  tor: { el: 'fire', name: 'Tor', meaning: 'Hearth', s: [L(0.12, 1.5, 0.12, 0.65), Q(0.12, 0.65, 0.5, -0.15, 0.88, 0.65), L(0.88, 0.65, 0.88, 1.5), L(0.5, 0.7, 0.5, 1.2)] },
  // lightning: zigzags and crossings
  zhar: { el: 'lightning', name: 'Zhar', meaning: 'Strike', s: Z(0.75, 0, 0.25, 0.7, 0.75, 0.8, 0.25, 1.5) },
  vey: { el: 'lightning', name: 'Vey', meaning: 'Swift', s: [L(0.5, 0, 0.5, 1.5), L(0.08, 0.15, 0.5, 0.6), L(0.5, 0.9, 0.92, 1.35)] },
  oru: { el: 'lightning', name: 'Oru', meaning: 'Thunder', s: [L(0.08, 0.15, 0.92, 0.15), ...Z(0.5, 0.15, 0.22, 0.85, 0.78, 0.85, 0.5, 1.5)] },
  lis: { el: 'lightning', name: 'Lis', meaning: 'Spark', s: [L(0.5, 0, 0.5, 1.5), L(0.1, 0.4, 0.9, 1.1), L(0.9, 0.4, 0.1, 1.1)] },
};

// sample a stroke into a polyline (~every 0.05 units)
function sampleStroke(st, step = 0.05) {
  const [a, b] = st.p, pts = [];
  if (!st.c) {
    const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step) + 1);
    for (let i = 0; i < n; i++) { const t = i / (n - 1); pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    return pts;
  }
  const c = st.c, q = (t) => [(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]];
  let len = 0, prev = a; for (let i = 1; i <= 20; i++) { const p = q(i / 20); len += Math.hypot(p[0] - prev[0], p[1] - prev[1]); prev = p; }
  const n = Math.max(3, Math.ceil(len / step) + 1);
  for (let i = 0; i < n; i++) pts.push(q(i / (n - 1)));
  return pts;
}
const plen = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; };

export const RUNES = {};
for (const [id, d] of Object.entries(DEF)) {
  const strokes = d.s.map((s) => sampleStroke(s));
  const nodes = [];
  for (const s of d.s) for (const p of [s.p[0], s.p[1]]) if (!nodes.some((n) => Math.hypot(n[0] - p[0], n[1] - p[1]) < 0.05)) nodes.push(p);
  RUNES[id] = { id, el: d.el, name: d.name, meaning: d.meaning, strokes, nodes, length: strokes.reduce((a, s) => a + plen(s), 0) };
}
export const RUNE_FAMILY = { frost: ['isk', 'nara', 'vael', 'hrim'], fire: ['kael', 'brann', 'usha', 'tor'], lightning: ['zhar', 'vey', 'oru', 'lis'] };
export const RUNE_COLOR = { frost: [0.55, 0.85, 1.0], fire: [1.0, 0.42, 0.1], lightning: [0.82, 0.76, 1.0] };

export const ENCHANT = {
  showT: 1.45,        // s the rune draws itself
  fadeT: 0.45,       // s fading to the ghost
  judgeT: 0.85,      // s of the judge flare before the next rune
  finishT: 2.6,      // s of the finish (pulse along the blade, ore crumbles)
  drain: 0.011,      // ore charge per second of tracing
  tol: 0.135,         // match tolerance (rune units; the rune is 1 x 1.5)
  perfect: 0.8, good: 0.5,
  doneCover: 0.72,   // a stroke counts as cut when this much of it is covered
};
export const RUNE_COUNT = { dagger: 3, longsword: 5, axe: 4, spear: 4 };

export function enchantConfig(p) {
  const tools = p.tools || {};
  const wk = (p.knobs?.windowMs || 120) / 120;
  const element = p.workpiece?.element || p.order?.element || p.element || 'frost';
  const n = RUNE_COUNT[p.weapon] ?? 3;
  const fam = RUNE_FAMILY[element] || RUNE_FAMILY.frost;
  // pick n runes from the family (seeded): a shuffled pass, repeats only past 4
  const r = p.rng, order = [];
  while (order.length < n) {
    const pool = [...fam];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    for (const id of pool) if (order.length < n && order[order.length - 1] !== id) order.push(id);
  }
  return {
    element, runes: order, n,
    tol: ENCHANT.tol * clamp(wk, 0.6, 1.4) * (tools.chisel ?? 1),
    ghost: 0.42 * clamp01((wk - 0.7) / 0.3),           // 0 = memory only
    drain: ENCHANT.drain * (p.knobs?.speed ?? 1),
    showT: ENCHANT.showT / Math.sqrt(p.knobs?.speed ?? 1),
  };
}

// distance from point to segment
function dseg(px, py, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy;
  const t = l2 > 1e-9 ? clamp(((px - ax) * vx + (py - ay) * vy) / l2, 0, 1) : 0;
  return Math.hypot(px - ax - vx * t, py - ay - vy * t);
}
function dPoly(px, py, polys) {
  let d = Infinity;
  for (const s of polys) {
    if (s.length === 1) { d = Math.min(d, Math.hypot(px - s[0][0], py - s[0][1])); continue; }
    for (let i = 1; i < s.length; i++) d = Math.min(d, dseg(px, py, s[i - 1][0], s[i - 1][1], s[i][0], s[i][1]));
  }
  return d;
}

// per-stroke coverage without alignment (live "cut" pips): fraction of each stroke's samples near the cut
export function strokeCover(rune, drawn, tol) {
  if (!drawn.length) return rune.strokes.map(() => 0);
  return rune.strokes.map((s) => s.filter(([x, y]) => dPoly(x, y, drawn) < tol).length / s.length);
}

// Shape match: align the cut to the rune (translation and a little scale), then coverage x precision.
// -> { q 0..1, kind, cover, prec, strokes [per-stroke coverage] }
export function matchRune(rune, drawn, tol) {
  const pts = drawn.flat();
  if (pts.length < 2) return { q: 0, kind: 'miss', cover: 0, prec: 0, strokes: rune.strokes.map(() => 0) };
  const rp = rune.strokes.flat();
  const bb = (P) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of P) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, s: Math.max(0.2, Math.hypot(x1 - x0, y1 - y0)) }; };
  const A = bb(pts), B = bb(rp);
  const sc = clamp(B.s / A.s, 0.78, 1.28);
  const ox = clamp(B.cx - A.cx, -0.3, 0.3), oy = clamp(B.cy - A.cy, -0.3, 0.3);
  const al = drawn.map((s) => s.map(([x, y]) => [A.cx + ox + (x - A.cx) * sc, A.cy + oy + (y - A.cy) * sc]));
  // try aligned and raw, keep the better (alignment must never hurt a well placed cut)
  const score = (D) => {
    const strokes = rune.strokes.map((s) => s.filter(([x, y]) => dPoly(x, y, D) < tol).length / s.length);
    const cover = strokes.reduce((a, b) => a + b, 0) / strokes.length;
    let on = 0, all = 0;
    for (const s of D) for (let i = 1; i < s.length; i++) {
      const l = Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]);
      const mx = (s[i][0] + s[i - 1][0]) / 2, my = (s[i][1] + s[i - 1][1]) / 2;
      all += l; if (dPoly(mx, my, rune.strokes) < tol * 1.35) on += l;
    }
    const prec = all > 0 ? on / all : 0;
    const q = clamp01(Math.pow(cover, 1.35) * (0.25 + 0.75 * Math.pow(prec, 1.2)));
    return { q, cover, prec, strokes };
  };
  const r0 = score(drawn), r1 = score(al);
  const r = r1.q > r0.q ? r1 : r0;
  r.kind = r.q >= ENCHANT.perfect ? 'perfect' : r.q >= ENCHANT.good ? 'good' : 'miss';
  return r;
}
export const runeValue = (m) => 0.6 * Math.pow(m.q, 1.5) + 0.4 * JV[m.kind];

// ---- the bot: a human-like hand, deterministic from the rng ----
// plan(runeId) -> { think, strokes: [{ pts: [[x,y]...], dur, pause }] }  (rune units, seconds)
export function createRuneBot(rng, skill) {
  const b = createBot(rng, skill), s = b.skill, e0 = 1 - s, e = 1.05 * Math.pow(e0, 0.75);
  const g = () => { const u = Math.max(1e-9, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  return {
    skill: s,
    plan(id) {
      const rune = RUNES[id];
      const ox = g() * e * 0.2, oy = g() * e * 0.2, k = 1 + g() * e * 0.16, rot = g() * e * 0.2;
      const cx = 0.5, cy = 0.75;
      const xf = ([x, y]) => { const dx = (x - cx) * k, dy = (y - cy) * k; return [cx + ox + dx * Math.cos(rot) - dy * Math.sin(rot), cy + oy + dx * Math.sin(rot) + dy * Math.cos(rot)]; };
      const speed = 1.05 + 1.25 * s;                      // rune units per second
      const out = { think: 0.3 + 0.8 * e + rng() * 0.3, strokes: [] };
      const order = rune.strokes.map((_, i) => i);
      if (rng() < 0.5) order.reverse();
      for (const i of order) {
        let src = rune.strokes[i];
        // memory slips: a forgotten stroke, or a wrong one from the same family
        if (rng() < 0.6 * Math.pow(e, 1.4)) {
          if (rng() < 0.55) continue;
          const other = RUNES[RUNE_FAMILY[rune.el][Math.floor(rng() * 4)]];
          src = other.strokes[Math.floor(rng() * other.strokes.length)];
        }
        const ex = g() * e * 0.15, ey = g() * e * 0.15, w = e * 0.1, ph = rng() * 6.28, fr = 2 + rng() * 3;
        const pts = src.map(([x, y], j) => {
          const t = j / Math.max(1, src.length - 1);
          const [X, Y] = xf([x, y]);
          return [X + ex * (1 - t) + Math.sin(ph + t * fr * 3.14) * w + g() * (0.006 + 0.01 * e), Y + ey * t + Math.cos(ph * 1.3 + t * fr * 3.14) * w + g() * (0.006 + 0.01 * e)];
        });
        // sloppy hands stop short of the ends
        const cut = e * 0.25 * rng();
        const n0 = Math.floor(pts.length * cut * 0.5), n1 = pts.length - Math.floor(pts.length * cut * 0.5);
        const p2 = pts.slice(n0, Math.max(n0 + 2, n1));
        out.strokes.push({ pts: p2, dur: plen(p2) / speed + 0.05, pause: 0.2 + 0.3 * e + rng() * 0.15 });
      }
      return out;
    },
  };
}

// headless round: same bot, no rendering
export function simulateEnchant(params, skill) {
  const cfg = enchantConfig(params);
  const bot = createRuneBot(params.rng, skill);
  let t = 0, charge = 1;
  const runes = [], judgements = [];
  for (const id of cfg.runes) {
    t += cfg.showT + ENCHANT.fadeT;
    const pl = bot.plan(id);
    // no ghost: memory slips cost more (the bot also "forgets" more without a ghost to follow)
    let trace = pl.think;
    for (const s of pl.strokes) trace += s.dur + s.pause;
    t += trace; charge = Math.max(0, charge - cfg.drain * trace);
    const m = matchRune(RUNES[id], pl.strokes.map((s) => s.pts), cfg.tol);
    runes.push({ id, q: m.q, kind: m.kind });
    judgements.push({ t, kind: m.kind });
    t += ENCHANT.judgeT;
  }
  t += ENCHANT.finishT;
  return { ...enchantResult(cfg, runes, charge, judgements), duration: t };
}

export function enchantResult(cfg, runes, charge, judgements) {
  const mean = runes.length ? runes.reduce((a, r) => a + runeValue(r), 0) / runes.length : 0;
  const score = clamp01(mean * (0.84 + 0.16 * charge));
  const nP = runes.filter((r) => r.kind === 'perfect').length, nM = runes.filter((r) => r.kind === 'miss').length;
  const notes = [`${runes.length - nM} of ${runes.length} runes set${nP ? `, ${nP} perfect` : ''}`];
  if (nM) notes.push(`${nM} rune${nM > 1 ? 's' : ''} misshapen: the charge leaks`); else notes[0] = '+' + notes[0];
  if (charge < 0.75) notes.push('The ore charge ran low: work a little quicker');
  else notes.push(`+Ore charge kept: ${Math.round(charge * 100)}%`);
  return { score, judgements, flaws: [], stats: { element: score }, runes, charge, notes };
}

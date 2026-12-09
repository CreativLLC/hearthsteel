// Draw out the blade (step 3): the pure model, shared by the live minigame, its bot and simulate().
// No three.js, no DOM (node-testable).
//
// Real craft: the heated bar is drawn out on the anvil face with even overlapping blows worked from the
// shoulder toward the end, then the point is formed with quick angled blows near the tip, then the
// edge bevels are forged with alternating blows on each edge. The blade is turned over (flipped) every
// few blows so both faces move evenly and it stays straight. Best forging heat 900 to 1150 C; stop
// under about 800 C (cherry red): cold steel barely moves and below ~750 C it starts to crack.
//
// Game: a composed note chart on the beat clock. Phrases of 8 beats (2 bars) built from a small
// pattern library per stage (steady quarters to draw out, "tap tap TAP" figures for the point,
// alternating edge blows for the bevels), sparse first phrase, fullest last phrase, the last beat of
// every phrase is a FLIP (secondary), the last phrase ends on the hero blow. Notes carry a position
// along the blade (ub 0 = shoulder .. 1 = tip); the player aims along the blade with generous
// magnetism, so it is rhythm first, aim second. Every landed good blow moves the stage's progress
// (scaled by heat); misses leave hammer marks and cost symmetry / straightness.
import { TEMPS } from '../../game/data/craft.js';
import { TUNING } from '../../game/data/tuning.js';
import { TYPES } from '../../workpiece/shape.js';
import { createBot } from '../kit/bot.js';

export const STAGES = ['draw', 'point', 'bevel'];
export const STAGE_LABEL = ['Draw Out', 'Point', 'Bevels'];
export const FORGE = {
  phraseBeats: 8,
  stageGap: 4,        // beats of rest (a bar) before a new stage: the stage banner
  look: 2.25,         // beats a marker shows before its beat
  capture: 0.12,      // s beyond the GOOD window that a press still belongs to a note (judged MISS)
  aimMiss: 0.035,     // m past the magnet radius: off the mark
  aimSoft: 0.012,     // m past the magnet radius: one grade down
  crackT: 750,        // C: blows below this risk a crack
  stopT: 800,         // C: below cherry: stop and reheat
  heroTail: 1.6,      // s after the hero blow before the step ends
};
export const FORGE_WEAPON = {
  dagger: { phrases: [2, 1, 1], cool: 0.0085, ring: 1.25 },
  longsword: { phrases: [3, 2, 2], cool: 0.0135, ring: 0.8 },
  axe: { phrases: [2, 1, 2], cool: 0.0095, ring: 0.9 },
  spear: { phrases: [2, 2, 1], cool: 0.01, ring: 1.1 },
};
const JV = TUNING.judge.value;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// Pattern library: [beat in phrase, kind ('s' strike, 'a' accent, 'f' flip), edge (-1 near, 1 far)]
const PAT = {
  draw: {
    open: [[0, 's'], [2, 's'], [3, 's'], [4, 's'], [5, 'a'], [7, 'f']],
    mid: [
      [[0, 's'], [1, 's'], [2, 's'], [3, 's'], [4, 's'], [5, 'a'], [7, 'f']],
      [[0, 's'], [1, 's'], [3, 's'], [4, 's'], [5, 's'], [6, 'a'], [7, 'f']],
    ],
    full: [[0, 's'], [1, 's'], [2, 's'], [3, 's'], [4, 's'], [5, 's'], [6, 'a'], [7, 'f']],
  },
  point: {
    open: [[0, 's'], [0.5, 's'], [1, 'a'], [3, 's'], [4, 's'], [4.5, 's'], [5, 'a'], [7, 'f']],
    mid: [[[0, 's'], [0.5, 's'], [1, 'a'], [2, 's'], [2.5, 's'], [3, 'a'], [4, 's'], [5, 'a'], [7, 'f']]],
    full: [[0, 's'], [0.5, 's'], [1, 'a'], [2, 's'], [2.5, 's'], [3, 'a'], [4, 's'], [4.5, 's'], [5, 's'], [6, 'a'], [7, 'f']],
  },
  bevel: {
    open: [[0, 's', -1], [1, 's', 1], [2, 's', -1], [3, 's', 1], [4, 's', -1], [5, 'a', 1], [7, 'f']],
    mid: [[[0, 's', -1], [1, 's', 1], [1.5, 's', -1], [2, 's', 1], [4, 's', -1], [5, 's', 1], [6, 'a', -1], [7, 'f']]],
    full: [[0, 's', -1], [1, 's', 1], [2, 's', -1], [3, 's', 1], [4, 's', -1], [4.5, 's', 1], [5, 's', -1], [6, 'a', 1], [7, 'f']],
  },
};

function rngOf(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function forgeConfig(p) {
  const W = FORGE_WEAPON[p.weapon] || FORGE_WEAPON.dagger;
  const T = TYPES[p.weapon] || TYPES.dagger;
  const tools = p.tools || {}, knobs = p.knobs || {};
  const wk = (knobs.windowMs || 110) / 110;
  return {
    weapon: p.weapon || 'dagger',
    phrases: W.phrases.slice(),
    perfectMs: 60 * wk, goodMs: 130 * wk,
    density: knobs.density ?? tools.density ?? 1,
    magnet: 0.045 * (tools.magnet ?? 1),
    cool: W.cool * (knobs.cool ?? 1) / (tools.cool ?? 1),
    power: (tools.power ?? 1),
    ring: W.ring,
    spb: 60 / (p.beat?.bpm || 84),
    bladeLen: T.blade[0],
    seed: (p.order?.seed ?? p.seed ?? 1) >>> 0,
    T0: p.workpiece?.temp ?? 1120,
  };
}

// Phrase notes for stage s, phrase i (deterministic per order, so a resumed phrase is the same).
function phraseNotes(cfg, s, i, isFinal) {
  const n = cfg.phrases[s], P = PAT[STAGES[s]];
  const r = rngOf(cfg.seed * 31 + s * 977 + i * 131);
  let pat = n === 1 || i === n - 1 ? P.full : i === 0 ? P.open : P.mid[Math.floor(r() * P.mid.length)];
  pat = pat.map((x) => x.slice());
  const mirror = r() < 0.5 ? -1 : 1;
  // difficulty: sparse drops plain off-beat strikes, dense adds sixteenth grace notes before accents
  if (cfg.density < 0.85) pat = pat.filter(([b, k]) => !(k === 's' && b % 2 === 1));
  if (cfg.density >= 1.25) for (const [b, k] of pat.slice()) if (k === 'a' && !pat.some((x) => Math.abs(x[0] - (b - 0.25)) < 0.2)) pat.push([b - 0.25, 's', 0]);
  pat.sort((a, b) => a[0] - b[0]);
  if (isFinal) {
    pat = pat.filter(([, k]) => k !== 'f');
    const lastA = pat.map((x) => x[1]).lastIndexOf('a');
    if (lastA >= 0) pat[lastA][1] = 'h';
  }
  const hits = pat.filter(([, k]) => k !== 'f');
  const out = [];
  let hi = 0, fig = 0;
  for (const [b, k, e0] of pat) {
    let ub = 0.5, e = (e0 || 0) * mirror;
    if (k === 'f') { ub = 0.04; e = 0; }
    else if (k === 'h') { ub = 0.5; e = 0; }
    else if (s === 0) ub = 0.12 + 0.66 * (hits.length > 1 ? hi / (hits.length - 1) : 0.5) + (r() - 0.5) * 0.04;
    else if (s === 1) { ub = k === 'a' ? 0.9 + (r() - 0.5) * 0.03 : 0.8 + (r() - 0.5) * 0.04; e = (fig % 2 ? 1 : -1) * mirror; if (k === 'a') fig++; }
    else { const pairs = Math.max(1, Math.ceil(hits.length / 2) - 1); ub = 0.1 + 0.74 * Math.min(1, Math.floor(hi / 2) / pairs) + (r() - 0.5) * 0.03; }
    if (k !== 'f') hi++;
    out.push({ b, k, ub: clamp01(ub), e });
  }
  return out;
}

// The chart from (stage, phrase) to the end. Beat 0 = the first phrase's downbeat.
export function buildChart(cfg, stage = 0, phrase = 0) {
  const phrases = [];
  let beatAt = 0;
  for (let s = stage; s < STAGES.length; s++) {
    for (let i = s === stage ? phrase : 0; i < cfg.phrases[s]; i++) {
      if (i === 0 && phrases.length) beatAt += FORGE.stageGap;
      const isFinal = s === STAGES.length - 1 && i === cfg.phrases[s] - 1;
      const notes = phraseNotes(cfg, s, i, isFinal).map((n) => ({ ...n, beat: beatAt + n.b, t: (beatAt + n.b) * cfg.spb, stage: s, judged: false, kind: null }));
      phrases.push({ stage: s, index: i, beat: beatAt, t: beatAt * cfg.spb, notes, isFinal, newStage: i === 0 });
      beatAt += FORGE.phraseBeats;
    }
  }
  const notes = [];
  phrases.forEach((ph, pi) => ph.notes.forEach((n) => { n.ph = pi; notes.push(n); }));
  return { phrases, notes, beats: beatAt };
}

// Work needed per stage: the full chart's strike notes, so a mostly-good run completes every stage.
export function stageNeed(cfg) {
  const c = buildChart(cfg, 0, 0), need = [0, 0, 0];
  for (const n of c.notes) if (n.k !== 'f') need[n.stage] += n.k === 'h' ? 1.5 : 1;
  return need.map((x) => Math.max(1, x * 0.8));
}

export function heatEff(T) { return Math.pow(clamp01((T - 700) / 250), 0.8); }

export function newWork(gwShape) {
  return { stage: 0, phrase: 0, prog: [clamp01(gwShape?.drawOut ?? 0), 0, 0], js: [], cold: 0, coldSev: 0, sym: 1, straight: 1, heats: 1,
    best: 0, combo: 0, flips: 0, play: 0, done: false, faceFlip: 0 };
}

export function createForgeSim(cfg, saved = null) {
  const W = saved || newWork();
  const chart = buildChart(cfg, W.stage, W.phrase);
  const need = stageNeed(cfg);
  const capture = cfg.goodMs / 1000 + FORGE.capture;
  const s = {
    cfg, W, chart, need, t: 0, T: cfg.T0, ptr: 0, events: [], lastStage: W.stage,
    get notes() { return chart.notes; },
    get done() { return s.ptr >= chart.notes.length; },
    next(t = s.t) { for (let i = s.ptr; i < chart.notes.length; i++) { const n = chart.notes[i]; if (!n.judged && n.t + cfg.goodMs / 1000 >= t) return n; } return null; },
    nextOf(type, t = s.t) { for (let i = s.ptr; i < chart.notes.length; i++) { const n = chart.notes[i]; if (!n.judged && (n.k === 'f') === (type === 'f') && n.t + cfg.goodMs / 1000 >= t) return n; } return null; },
    stageAt(t = s.t) { const n = s.next(t); return n ? n.stage : STAGES.length - 1; },
    // advance the clock: cooling, auto-miss passed notes, commit finished phrases
    advanceTo(t) {
      const dt = Math.max(0, t - s.t);
      if (dt > 0) { s.T = 20 + (s.T - 20) * Math.exp(-cfg.cool * dt); if (t > 0) W.play += Math.min(dt, Math.max(0, t)); }
      s.t = Math.max(s.t, t);
      for (const n of chart.notes) {
        if (n.judged) continue;
        if (n.t > s.t - cfg.goodMs / 1000) break;
        judge(n, 'miss', null, null, false, s.t);
      }
      s.commit();
      return s.events.splice(0);
    },
    commit() {
      while (s.ptr < chart.notes.length && chart.notes[s.ptr].judged) s.ptr++;
      // a phrase is committed when all its notes are judged: progress pointer moves on
      for (const ph of chart.phrases) {
        if (ph.committed || !ph.notes.every((n) => n.judged)) continue;
        ph.committed = true;
        for (const n of ph.notes) W.js.push({ t: n.t, kind: n.kind, ms: n.ms, k: n.k, stage: n.stage });
        W.stage = ph.stage; W.phrase = ph.index + 1;
        if (W.phrase >= cfg.phrases[W.stage]) { W.stage++; W.phrase = 0; }
        if (W.stage >= STAGES.length) W.done = true;
        s.events.push({ type: 'phrase', ph });
      }
    },
    // a press at time t; aimUb = blade position (0..1) of the aim (strikes). Returns a result or null.
    press(type, t, aimUb = null) {
      let best = null, bd = Infinity;
      for (let i = s.ptr; i < chart.notes.length; i++) {
        const n = chart.notes[i];
        if (n.t - t > capture) break;
        if (n.judged || (n.k === 'f') !== (type === 'f')) continue;
        const d = Math.abs(t - n.t);
        if (d < bd) { bd = d; best = n; }
      }
      if (!best || bd > capture) return null;
      const ms = (t - best.t) * 1000, a = Math.abs(ms);
      let kind = a <= cfg.perfectMs ? 'perfect' : a <= cfg.goodMs ? 'good' : 'miss';
      let why = kind === 'miss' ? (ms < 0 ? 'Early' : 'Late') : null, d = 0;
      if (best.k !== 'f' && aimUb != null) {
        d = Math.abs(aimUb - best.ub) * cfg.bladeLen;
        const dd = Math.max(0, d - cfg.magnet);
        if (dd > FORGE.aimMiss) { kind = 'miss'; why = why || 'Off the mark'; }
        else if (dd > FORGE.aimSoft && kind !== 'miss') kind = kind === 'perfect' ? 'good' : 'miss';
      }
      const r = judge(best, kind, ms, why, true, t, d);
      s.commit();
      return r;
    },
  };

  function judge(n, kind, ms, why, landed, t, d = 0) {
    n.judged = true; n.kind = kind; n.ms = ms == null ? null : Math.round(ms);
    const v = JV[kind] ?? 0;
    const st = n.stage, eff = heatEff(s.T);
    let moved = 0, crack = 0;
    if (kind === 'miss') W.combo = 0; else { W.combo++; W.best = Math.max(W.best, W.combo); }
    if (n.k === 'f') {
      W.flips++; W.faceFlip = 1 - W.faceFlip;
      if (kind === 'miss') W.straight -= 0.01;
    } else {
      if (kind !== 'miss') {
        moved = v * eff * cfg.power * (n.k === 'h' ? 1.5 : 1) / s.need[st];
        W.prog[st] = clamp01(W.prog[st] + moved);
        if (kind === 'good') W.sym -= 0.002;
      } else if (landed) W.sym -= 0.012; else W.straight -= 0.006;
      if (landed) {
        s.T += 2.5;
        if (s.T < FORGE.crackT) { W.cold++; crack = 0.06 + (FORGE.crackT - s.T) * 0.002; W.coldSev += crack; }
      }
    }
    W.sym = Math.max(0.6, W.sym); W.straight = Math.max(0.6, W.straight);
    const r = { type: 'judge', note: n, kind, ms: n.ms, why, landed, moved, crack, eff, T: s.T, combo: W.combo, d, t };
    s.events.push(r);
    return r;
  }
  return s;
}

// Final numbers from the work state.
export function forgeResult(W, cfg) {
  const js = W.js;
  const rhythm = js.length ? js.reduce((a, j) => a + (JV[j.kind] ?? 0), 0) / js.length : 0;
  const comp = (W.prog[0] + W.prog[1] + W.prog[2]) / 3;
  const shapeQ = clamp01(((W.sym + W.straight) / 2 - 0.75) / 0.25);
  const cold = Math.min(1, W.coldSev);
  const bev = js.filter((j) => j.stage === 2 && j.k !== 'f');
  const edgeR = bev.length ? bev.reduce((a, j) => a + (JV[j.kind] ?? 0), 0) / bev.length : rhythm;
  // rhythm quality leans on PERFECT blows (a GOOD blow moves the steel but leaves a rougher face)
  const nP = js.filter((j) => j.kind === 'perfect').length, nG = js.filter((j) => j.kind === 'good').length;
  const rq = js.length ? (nP + 0.5 * nG) / js.length : 0;
  const raw = 0.6 * rq + 0.22 * Math.pow(comp, 1.5) + 0.18 * shapeQ - 0.25 * cold;
  const score = clamp01(1.22 * raw - 0.27);
  const flaws = [];
  if (W.coldSev > 0.05) flaws.push({ kind: 'crack', cause: W.cold > 1 ? `${W.cold} blows below cherry red` : 'struck below cherry red', severity: +Math.min(1, W.coldSev).toFixed(2) });
  const stats = {
    balance: clamp01(0.55 * score + 0.45 * shapeQ * (0.4 + 0.6 * rhythm)),
    sharpness: clamp01(0.55 * score + 0.45 * Math.pow(edgeR, 1.3) * (0.5 + 0.5 * W.prog[1] * W.prog[2])),
    toughness: clamp01(0.6 * score + 0.4 * (1 - cold)),
  };
  const c = { perfect: 0, good: 0, miss: 0 };
  for (const j of js) c[j.kind]++;
  const notes = [];
  if (W.prog.every((p) => p >= 0.99)) notes.push('+ The blade fills its outline');
  else notes.push(`${STAGE_LABEL[W.prog.findIndex((p) => p < 0.99)]} left unfinished (${Math.round(comp * 100)}%)`);
  if (W.best >= 12) notes.push(`+ Best combo ${W.best}`);
  if (W.heats > 1) notes.push(`${W.heats} heats`);
  if (W.cold) notes.push(`${W.cold} cold blow${W.cold > 1 ? 's' : ''}: crack risk`);
  const shape = {
    drawOut: 0.9 + 0.1 * W.prog[0], point: 0.85 + 0.15 * W.prog[1], bevel: 0.15 + 0.2 * W.prog[2],
    straightness: +clamp01(0.86 + 0.14 * ((W.straight - 0.6) / 0.4)).toFixed(3), symmetry: +clamp01(0.84 + 0.16 * ((W.sym - 0.6) / 0.4)).toFixed(3),
    marks: +clamp01(1 - 0.75 * rhythm).toFixed(3),
  };
  return { score, flaws, stats, shape, notes, parts: { rhythm, comp, shapeQ, cold, counts: c, best: W.best, heats: W.heats } };
}

// The bot: human-like timing (kit createBot), aim error in meters, and when to leave to reheat.
export function createForgeBot(rng, skill, cfg) {
  const b = createBot(rng, skill), s = b.skill;
  return {
    bot: b,
    pressErr() { return b.lapse() ? null : b.errMs(); },
    aimErr() { return b.aim(0, 0.12); },
    // at a phrase boundary: go reheat? (skilled smiths stop at cherry; sloppy ones push on)
    leave(T, remaining) {
      if (remaining <= 0) return false;
      if (T < 745) return true;
      if (T < FORGE.stopT + 15) return rng() > (1 - s) * 0.7;
      return false;
    },
    reheatTo() { return 1090 + 80 * s + (rng() - 0.5) * 60; },
  };
}

// Headless run: same chart, model and bot; reheats when the bot would.
export function simulateForge(params, skill) {
  const cfg = forgeConfig(params);
  const bot = createForgeBot(params.rng, skill, cfg);
  let W = newWork(params.workpiece?.shape), T0 = cfg.T0, playS = 0, sessions = 0;
  const leadS = 3.5 * cfg.spb;
  while (!W.done && sessions < 6) {
    sessions++;
    const sim = createForgeSim({ ...cfg, T0 }, W);
    sim.advanceTo(-leadS); sim.t = -leadS;
    let left = false;
    for (const ph of sim.chart.phrases) {
      const presses = [];
      for (const n of ph.notes) {
        const e = bot.pressErr();
        if (e == null) continue;
        presses.push({ t: n.t + e / 1000, type: n.k === 'f' ? 'f' : 's', aim: n.k === 'f' ? null : n.ub + bot.aimErr() / cfg.bladeLen });
      }
      presses.sort((a, b) => a.t - b.t);
      for (const p of presses) { sim.advanceTo(p.t); sim.press(p.type, p.t, p.aim); }
      sim.advanceTo(ph.notes[ph.notes.length - 1].t + cfg.goodMs / 1000 + 0.01);
      const remaining = sim.chart.phrases.length - sim.chart.phrases.indexOf(ph) - 1;
      if (bot.leave(sim.T, remaining)) { left = true; break; }
    }
    playS += sim.t + leadS;
    if (left) { W.heats++; T0 = bot.reheatTo(); }
  }
  const r = forgeResult(W, cfg);
  return { ...r, duration: playS + FORGE.heroTail, heats: W.heats, judgements: W.js.map(({ t, kind }) => ({ t, kind })), work: W };
}

// Polish and sharpen (step 10): the pure model, shared by the live minigame, its bot and simulate().
//
// Real craft: after tempering the edge is honed on an oiled whetstone in long, even strokes from heel
// to tip at one constant angle, alternating sides, coarse stone first, then fine, then stropped on
// leather to take off the burr.
//
// Model: one stroke per bar of the beat clock (4 beats). Press primary on the downbeat, sweep the
// contact marker along the stone so it follows the guide (it moves at constant speed over 3 beats),
// release on beat 4; the blade is flipped on the off-beat. Each stroke is judged on start timing,
// smoothness (mean distance from the guide while pressed, scaled by how much of the stroke was
// covered) and end timing. 8 strokes for a dagger, the last two on the strop.
import { createBot } from '../kit/bot.js';
import { TUNING } from '../../game/data/tuning.js';

export const POLISH = { barBeats: 4, strokeBeats: 3, leadBeats: 4, finishT: 1.8, relLate: 0.7 };
export const POLISH_WEAPON = { dagger: 1, longsword: 1.25, axe: 1, spear: 1 };
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const JV = TUNING.judge.value;

export function polishConfig(p) {
  const tools = p.tools || {};
  const n = Math.max(6, 2 * Math.round(4 * (POLISH_WEAPON[p.weapon] ?? 1) * (p.knobs?.durationMul ?? 1)));
  const stones = Array.from({ length: n }, (_, i) => (i >= n - 2 ? 'strop' : i < Math.ceil((n - 2) / 2) ? 'coarse' : 'fine'));
  const win = (p.knobs?.windowMs || 110) * (tools.window ?? 1);
  return {
    n, stones, spb: p.beat?.spb ?? 60 / 84,
    win: win / 1000, relWin: (win * 1.4) / 1000,   // s
    smoothTol: 0.045 * (tools.window ?? 1),          // mean guide error for a perfect stroke (stone lengths)
  };
}
export const strokeDur = (cfg) => POLISH.strokeBeats * cfg.spb;
// guide position 0..1 at time t for a stroke starting at T0
export const guideAt = (cfg, T0, t) => clamp01((t - T0) / strokeDur(cfg));

function timingValue(off, w) {
  const x = Math.abs(off) / w;
  if (x <= 0.4) return 1;
  if (x <= 1) return 1 - 0.38 * (x - 0.4) / 0.6;
  if (x <= 2.5) return 0.62 * (1 - (x - 1) / 1.5);
  return 0;
}
// st = { pressOff (s) | null, releaseOff (s) | null, err (mean |marker - guide|), cover 0..1 }
export function evalStroke(cfg, st) {
  if (st.pressOff == null) return { kind: 'miss', value: 0, parts: { start: 0, smooth: 0, end: 0 }, text: 'No stroke' };
  const start = timingValue(st.pressOff, cfg.win);
  const end = st.releaseOff == null ? 0 : timingValue(st.releaseOff, cfg.relWin);
  const e = st.err / cfg.smoothTol;
  const sm = (e <= 1 ? 1 : e <= 2.4 ? 1 - 0.38 * (e - 1) / 1.4 : Math.max(0, 0.62 * (1 - (e - 2.4) / 3.5))) * Math.pow(clamp01(st.cover), 1.5);
  const value = 0.33 * start + 0.42 * sm + 0.25 * end;
  const kind = value >= 0.86 ? 'perfect' : value >= 0.5 ? 'good' : 'miss';
  let text = null;
  if (kind !== 'perfect') {
    const worst = Math.min(start, sm, end);
    text = worst === sm ? 'Wobbly' : worst === start ? (st.pressOff < 0 ? 'Early' : 'Late') : st.releaseOff == null ? 'Held on' : st.releaseOff < 0 ? 'Lifted early' : 'Lifted late';
    if (kind === 'good') text = null;
  }
  return { kind, value, parts: { start, smooth: sm, end }, text };
}

export function polishResult(cfg, strokes) {
  const vals = strokes.map((s) => s.value);
  const raw = vals.reduce((a, v) => a + v, 0) / Math.max(1, cfg.n);
  const score = clamp01(Math.pow(clamp01(raw), 1.7));
  const jv = strokes.reduce((a, s) => a + (JV[s.kind] ?? 0), 0) / Math.max(1, cfg.n);
  let combo = 0, best = 0;
  for (const s of strokes) { combo = s.kind === 'perfect' ? combo + 1 : 0; best = Math.max(best, combo); }
  const notes = [];
  const per = strokes.filter((s) => s.kind === 'perfect').length, miss = strokes.filter((s) => s.kind === 'miss').length;
  notes.push(`${per ? '+ ' : ''}${per} of ${cfg.n} strokes perfect${best >= 3 ? ` (best run ${best})` : ''}`);
  const sm = strokes.reduce((a, s) => a + s.parts.smooth, 0) / Math.max(1, cfg.n);
  notes.push(sm > 0.8 ? '+ Long, even strokes: the edge is keen' : sm > 0.55 ? 'A few uneven strokes: the edge is a little ragged' : 'Wobbly strokes: the edge angle wanders');
  if (miss) notes.push(`${miss} stroke${miss > 1 ? 's' : ''} missed the beat`);
  const flaws = [];
  return { score, flaws, notes, jv, best, stats: { sharpness: clamp01(0.75 * score + 0.25 * sm) } };
}

// The bot: presses near the downbeat (timing error from skill), follows the guide with a lag and a
// wobble, lifts near beat 4; lapses miss a stroke or come in late.
export function createPolishBot(rng, skill, cfg) {
  const b = createBot(rng, skill), s = b.skill;
  const lag = 0.03 + 0.2 * (1 - s);
  const amp = 0.012 + 0.12 * (1 - s);
  return {
    bot: b,
    plan(k) {
      if (b.lapse()) return rng() < 0.5 ? null : { press: 0.25 + 0.3 * rng(), release: b.errMs() / 1000 * 1.3, ph: rng() * 6.28, f: 2 + 3 * rng() };
      return { press: b.errMs() / 1000, release: b.errMs() / 1000 * 1.3 - 0.02 * (1 - s), ph: rng() * 6.28, f: 2 + 3 * rng() };
    },
    // marker the bot aims for at time t into the stroke (s)
    track(plan, tIn) {
      const g = clamp01((tIn - lag) / strokeDur(cfg));
      return clamp01(g + amp * (0.7 * Math.sin(tIn * plan.f + plan.ph) + 0.3 * Math.sin(tIn * 7.3 + plan.ph * 2)) * Math.min(1, tIn * 3));
    },
  };
}

export function simulatePolish(params, skill) {
  const cfg = polishConfig(params);
  const bot = createPolishBot(params.rng, skill, cfg);
  const strokes = [], D = strokeDur(cfg), dt = 1 / 60;
  for (let k = 0; k < cfg.n; k++) {
    const plan = bot.plan(k);
    if (!plan) { strokes.push(evalStroke(cfg, { pressOff: null })); continue; }
    const tP = Math.max(-0.9 * cfg.spb, plan.press), tR = D + plan.release;
    let err = 0, m = 0, cov = 0;
    for (let t = tP; t < Math.min(tR, D); t += dt) {
      if (t < 0) continue;
      const x = bot.track(plan, t - Math.max(0, tP)), gd = clamp01(t / D);
      err += Math.abs(x - gd); m++; cov += dt;
    }
    strokes.push(evalStroke(cfg, { pressOff: tP, releaseOff: tR - D, err: m ? err / m : 1, cover: cov / D }));
  }
  const r = polishResult(cfg, strokes);
  const duration = POLISH.leadBeats * cfg.spb + cfg.n * POLISH.barBeats * cfg.spb + POLISH.finishT;
  return { ...r, strokes, duration, judgements: strokes.map((s, i) => ({ t: i, kind: s.kind })) };
}

// Scoring and money: pure functions of plain data (no DOM, no three), so node can unit-test them.
//   rollupStats(craft)  step scores -> the four stats (0..1; element null when the order has none)
//   overallOf(stats, weaponId)  weighted mean by the weapon's statWeights
//   gradeOf(overall, steelId)   grade, capped by the steel tier
//   wishMet(wish, stats, flaws) / priceOf(...) / starsOf(...) / evaluate(craft, order, tier)
// craft = { weapon, element, ore, steel, scores: {step: 0..1}, stepStats: {step: {stat: 0..1}}, flaws: [{kind, severity}] }
import { STEPS, WEAPONS, GRADES, GRADE_INDEX, STEELS, ORES, TIERS, TUNING, STATS, stepMul } from './data/index.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));

// Weighted mean of the step scores each stat is fed by. Only finished steps count, so the tracker can
// show live values; `complete: true` counts unfinished steps as 0.
export function rollupStats(craft, { complete = false } = {}) {
  const acc = {}, wsum = {};
  for (const s of STATS) { acc[s] = 0; wsum[s] = 0; }
  const W = WEAPONS[craft.weapon];
  for (const stepId of W.steps) {
    const step = STEPS[stepId];
    if (step.needsElement && !craft.element) continue;
    const done = craft.scores[stepId] != null;
    if (!done && !complete) continue;
    const m = stepMul(craft.weapon, stepId).weight;
    for (const [stat, w] of Object.entries(step.feeds)) {
      const v = done ? (craft.stepStats?.[stepId]?.[stat] ?? craft.scores[stepId]) : 0;
      acc[stat] += w * m * clamp01(v); wsum[stat] += w * m;
    }
  }
  const out = {};
  for (const s of STATS) out[s] = wsum[s] > 0 ? acc[s] / wsum[s] : (complete ? 0 : null);
  // element power: wrong ore weakens it, no ore removes it; an order without element has none
  if (!craft.element) out.element = null;
  else if (out.element != null) {
    const ore = ORES[craft.ore || 'none'];
    if (!ore.element) out.element = TUNING.element.noOre;
    else if (ore.element !== craft.element) out.element *= TUNING.element.wrongOre;
  }
  // flaws
  for (const f of craft.flaws || []) {
    const pen = TUNING.flaws[f.kind];
    if (!pen) continue;
    for (const s of STATS) if (pen[s] && out[s] != null) out[s] = clamp01(out[s] - pen[s] * (f.severity ?? 1));
  }
  return out;
}

export function overallOf(stats, weaponId, flaws = []) {
  const w = WEAPONS[weaponId].statWeights;
  let a = 0, ws = 0;
  for (const s of STATS) if (stats[s] != null) { a += stats[s] * w[s]; ws += w[s]; }
  let o = ws > 0 ? a / ws : 0;
  for (const f of flaws) o -= (TUNING.flaws[f.kind]?.overall ?? 0) * (f.severity ?? 1);
  return clamp01(o);
}

export function gradeOf(overall, steelId = 'master') {
  let g = GRADES[0];
  for (const x of GRADES) if (overall >= x.min) g = x;
  const cap = STEELS[steelId]?.cap;
  if (cap != null && GRADE_INDEX[g.id] > GRADE_INDEX[cap]) return { ...GRADES[GRADE_INDEX[cap]], capped: true };
  return { ...g, capped: false };
}

export function wishMet(wish, stats, flaws = [], craft = {}) {
  if (!wish) return false;
  if (wish.stat && (stats[wish.stat] ?? 0) < (wish.min ?? 0)) return false;
  if (wish.noFlaws && flaws.some((f) => wish.noFlaws.includes(f.kind))) return false;
  if (wish.element && craft.element && ORES[craft.ore]?.element !== craft.element) return false;
  // weight wish: the assembled hilt's total weight (g) from the hilt step (craft.hiltWeight)
  if (wish.maxWeight && craft.hiltWeight != null && craft.hiltWeight > wish.maxWeight) return false;
  // "fine work, nothing less": the overall quality
  if (wish.minOverall != null && craft.weapon && overallOf(stats, craft.weapon, flaws) < wish.minOverall) return false;
  return true;
}

// price = order base x grade multiplier x client tier, plus a tip when the wish is met
// mods (progression): tip (decor, + share of the tip), late (pay x, late work), stars (decor bonus), lateStars
export function priceOf(base, grade, tierId, met, mods = {}) {
  const tierMult = TIERS[tierId]?.mult ?? 1, late = mods.late ?? 1;
  const subtotal = base * grade.mult * tierMult * late;
  const tip = met ? subtotal * (TUNING.price.wishTip + (mods.tip ?? 0)) : 0;
  return { base, gradeMult: grade.mult, tierMult, late, subtotal: Math.round(subtotal), tip: Math.round(tip), total: Math.round(subtotal) + Math.round(tip) };
}

export function starsOf(grade, met, mods = {}) {
  const S = TUNING.stars;
  const s = grade.stars + (met ? S.wishMet : S.wishMissed) + (mods.stars ?? 0) + (mods.lateStars ?? 0);
  return Math.max(S.min, Math.min(S.max, Math.round(s)));
}

// Everything the pay screen needs.
export function evaluate(craft, order, tierId, mods = {}) {
  const stats = rollupStats(craft, { complete: true });
  const overall = overallOf(stats, craft.weapon, craft.flaws);
  const grade = gradeOf(overall, craft.steel);
  const met = wishMet(order.wish, stats, craft.flaws, craft);
  const price = priceOf(order.base, grade, tierId, met, mods);
  const stars = starsOf(grade, met, mods);
  return { stats, overall, grade, wishMet: met, price, stars };
}

// Judgement of one timed input. offsetMs = input time - target time.
export function judge(offsetMs, windowMs) {
  const a = Math.abs(offsetMs);
  if (a <= windowMs * TUNING.judge.perfectFrac) return 'perfect';
  if (a <= windowMs) return 'good';
  return 'miss';
}
export function judgementValue(kind) { return TUNING.judge.value[kind] ?? 0; }
export function scoreOf(judgements) {
  if (!judgements.length) return 0;
  return judgements.reduce((a, j) => a + judgementValue(j.kind), 0) / judgements.length;
}

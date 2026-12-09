// Headless craft simulation (pure: no DOM, no three). Builds the same step params as flow.params and
// runs each minigame's pure simulate model, then scores the order with scoring.evaluate. Used by
// tools/balance.mjs (node) for tuning, and nowhere in the live game loop.
//   simulateOrder(order, skill, { upgrades, unlocked, seed }) -> { verdict, scores, flaws, durationS, cost }
import { makeRng } from '../core/rng.js';
import { STEPS, WEAPONS, STEELS, ORES, STEEL_ORDER, stepMul } from './data/index.js';
import { toolsFor, upgradeFlags, bestSteel } from './progression.js';
import { evaluate } from './scoring.js';
import { simulateHeat } from '../minigames/forge/heatsim.js';
import { simulateForge } from '../minigames/anvil/forgesim.js';
import { simulateFuller } from '../minigames/anvil/fullersim.js';
import { simulateNorm } from '../minigames/forge/normsim.js';
import { simulateGrind } from '../minigames/bench/grindsim.js';
import { simulateHarden } from '../minigames/quench/hardsim.js';
import { simulateTemper } from '../minigames/quench/tempersim.js';
import { simulateEnchant } from '../minigames/rune/runesim.js';
import { simulatePolish } from '../minigames/bench/polishsim.js';
import { simulateHilt } from '../minigames/hilt/hiltsim.js';

const BPM = 84;
const TEMPER_CACHE = new Map();
const SIMS = {
  heat: (p, s) => simulateHeat(p, s, 60 / BPM), forge: simulateForge, fuller: simulateFuller, normalize: simulateNorm,
  grind: simulateGrind, harden: simulateHarden, temper: simulateTemper, enchant: simulateEnchant, polish: simulatePolish, hilt: simulateHilt,
};
// what each step leaves the workpiece at (the live game reheats between steps; the bot always does)
const TEMP_AFTER = { heat: 1120, forge: 900, fuller: 880, normalize: 60, grind: 40, harden: 60, temper: 60 };
const TEMP_BEFORE = { forge: 1120, fuller: 1100, harden: 20 };

export function stepParams(order, stepId, gw, { upgrades = {}, seed = 1, n = 1 } = {}) {
  const st = STEPS[stepId], m = stepMul(order.weapon, stepId);
  const tools = toolsFor(stepId, upgrades);
  const s = (seed + st.n * 1013 + n * 7) >>> 0;
  return {
    weapon: order.weapon, weaponDef: WEAPONS[order.weapon], stepId, step: st,
    knobs: { windowMs: st.knobs.windowMs * (tools.window ?? 1), speed: st.knobs.speed, duration: st.knobs.duration * m.dur, durationMul: m.dur },
    tools, upgrades: upgradeFlags(upgrades), beat: { bpm: BPM, spb: 60 / BPM }, workpiece: gw, rng: makeRng(s), seed: s, order,
  };
}

// one step's pure result: { score, flaws, stats, duration }
export function simulateStep(order, stepId, gw, skill, opts = {}) {
  const fn = SIMS[stepId];
  if (!fn) return null;
  if (TEMP_BEFORE[stepId] != null) gw.temp = TEMP_BEFORE[stepId];
  const params = stepParams(order, stepId, gw, opts);
  let r;
  // the temper model is slow (~130 ms): balance runs reuse a small pool of results per weapon/skill/tools
  if (opts.cache && stepId === 'temper') {
    const key = `${order.weapon}|${skill.toFixed(2)}|${params.tools.heat.toFixed(2)}|${params.tools.window.toFixed(2)}|${(opts.seed ?? 1) % 5}`;
    r = opts.cache.get(key) || fn(params, skill);
    opts.cache.set(key, r);
  } else r = fn(params, skill);
  if (TEMP_AFTER[stepId] != null) gw.temp = TEMP_AFTER[stepId];
  if (stepId === 'forge' && r.shape) Object.assign(gw.shape, r.shape);
  if (stepId === 'hilt' && r.puzzle) gw.hiltWeight = Math.round(r.puzzle.weight);
  return { score: r.score, flaws: r.flaws || [], stats: r.stats || {}, duration: r.duration ?? r.parts?.duration ?? 0, cost: r.puzzle?.cost ?? 0 };
}

// material step: the recommended steel if unlocked (else the best unlocked), the right ore with skill
export function pickMaterials(order, skill, rng, unlocked) {
  const steel = bestSteel(order.steel, unlocked);
  const oreOk = !order.element || unlocked.ore?.[order.element];
  const ore = !order.element ? 'none' : (oreOk && rng() < Math.min(1, skill + 0.35) ? order.element : 'none');
  const d = STEEL_ORDER.indexOf(steel) - STEEL_ORDER.indexOf(order.steel);
  const sScore = d >= 0 ? 1 : d === -1 ? 0.6 : 0.3;
  const oScore = !order.element ? 1 : ore === order.element ? 1 : 0.2;
  return { steel, ore, score: 0.5 * sScore + 0.5 * oScore, cost: STEELS[steel].cost + ORES[ore].cost, oreScore: oScore };
}

// skillFor(stepId) -> skill (per-step skill lets the balance run model mastery / the apprentice)
export function simulateOrder(order, skillFor, { upgrades = {}, unlocked, seed = 1, capFor = null, mods = {} } = {}) {
  const sk = typeof skillFor === 'function' ? skillFor : () => skillFor;
  const rng = makeRng(seed ^ 0x9e3779b9);
  const mat = pickMaterials(order, sk('material'), rng, unlocked || { steel: { common: 1, fine: 1, master: 1 }, ore: { frost: 1, fire: 1, lightning: 1 } });
  const gw = { weapon: order.weapon, element: order.element, steel: mat.steel, ore: mat.ore, temp: 20, shape: {}, hiltWeight: null };
  const scores = { material: mat.score }, stepStats = { material: { element: mat.oreScore } }, flaws = [];
  let dur = 0, cost = mat.cost;
  for (const stepId of WEAPONS[order.weapon].steps) {
    if (stepId === 'material' || stepId === 'test') continue;
    if (STEPS[stepId].needsElement && !order.element) continue;
    const r = simulateStep(order, stepId, gw, sk(stepId), { upgrades, seed: seed + 17, cache: TEMPER_CACHE });
    const cap = capFor?.(stepId);
    let score = r.score, st = r.stats;
    if (cap != null && score > cap) { const k = cap / score; score = cap; st = Object.fromEntries(Object.entries(st).map(([a, v]) => [a, v * k])); }
    scores[stepId] = score;
    if (Object.keys(st).length) stepStats[stepId] = st;
    for (const f of r.flaws) flaws.push({ ...f, step: stepId });
    dur += r.duration; cost += r.cost;
  }
  scores.test = 0.5 + 0.5 * sk('test');
  const verdict = evaluate({ weapon: order.weapon, element: order.element, ore: mat.ore, steel: mat.steel, scores, stepStats, flaws, hiltWeight: gw.hiltWeight }, order, order.tier, mods);
  return { verdict, scores, flaws, durationS: dur, cost };
}

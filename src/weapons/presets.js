// Preset finished weapons (descriptions): the rack fill-ins, dev shots, and the reveal shot.
//   preset(type, element, { steel, quality 0..1 (1 = perfect), seed, parts }) -> desc
//   PRESET_RACK: three good pieces of different types and elements
import { RUNES, RUNE_FAMILY } from '../minigames/rune/runesim.js';

const PARTS = {
  dagger: { guard: 'brass-guard', grip: 'ash', pommel: 'brass-pear' },
  longsword: { guard: 'silver-guard', grip: 'walnut-silver', pommel: 'gem-pommel' },
  axe: { guard: 'iron-bar', grip: 'oak', pommel: 'iron-disc' },
  spear: { guard: 'brass-guard', grip: 'ash', pommel: 'iron-disc' },
};
const NRUNE = { dagger: 3, longsword: 5, axe: 2, spear: 3 };

// differential temper: blue spine (tough) -> straw edge (hard), slight unevenness along the blade
function temperGrid(q, seed) {
  const nu = 24, na = 6, g = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < na; j++) {
    const a = j / (na - 1), u = i / (nu - 1);
    g.push(Math.round(300 - 95 * a + (1 - q) * 30 * Math.sin(u * 9 + seed) + 6 * Math.sin(u * 23 + seed * 2)));
  }
  return { grid: g, nu, na };
}

export function preset(type, element, { steel = 'master', quality = 1, seed = 11, parts = null } = {}) {
  const q = quality, bad = 1 - q;
  const fam = element ? RUNE_FAMILY[element] : null;
  const n = NRUNE[type] || 3;
  const fuller = type === 'longsword' || type === 'dagger';
  const off = Array.from({ length: 32 }, (_, i) => +(bad * 0.35 * Math.sin(i * 0.9 + seed)).toFixed(2));
  const depth = Array.from({ length: 32 }, (_, i) => +(Math.min(1, Math.sin(Math.PI * (i + 0.5) / 32) * 3) * (0.9 - 0.3 * bad * (0.5 + 0.5 * Math.sin(i * 1.7)))).toFixed(2));
  const ground = Array.from({ length: 24 }, (_, i) => +Math.max(0.2, 1 - bad * 0.8 * (0.5 + 0.5 * Math.sin(i * 1.3 + seed))).toFixed(2));
  const gouge = Array.from({ length: 24 }, (_, i) => (bad > 0.3 && (i === 7 || i === 15) ? 0.9 : 0));
  return {
    v: 1, type, element, steel, seed, grade: q > 0.9 ? 'masterwork' : q > 0.6 ? 'fine' : 'crude', overall: q, stats: {},
    flaws: bad > 0.3 ? [{ kind: 'crack', severity: 0.8 }, { kind: 'warp', severity: 0.7 }, { kind: 'burn', severity: 0.6 }] : [],
    shape: { point: 1 - bad * 0.25, bevel: 1 - bad * 0.4, fuller: fuller ? 0.95 : 0, straightness: 1 - bad * 0.55, symmetry: 1 - bad * 0.6, marks: 0.05 + bad * 0.5 },
    fprof: fuller ? { u0: type === 'longsword' ? 0.24 : 0.3, u1: type === 'longsword' ? 0.76 : 0.75, off, depth } : null,
    finish: {
      bevelGround: [ground, ground.map((x) => x)], gouge: [gouge, gouge.map(() => 0)],
      edgePolish: 1 - bad * 0.6, edgeGleam: 0.9 - bad * 0.6, temper: temperGrid(q, seed),
      crackU: bad > 0.3 ? 0.58 : -1, bevelQ: 1 - bad, polishQ: q, burn: bad > 0.3 ? 0.7 : 0,
    },
    runes: fam ? { element, list: Array.from({ length: n }, (_, i) => ({ slot: i, q: 0.9 * q + 0.1, strokes: RUNES[fam[i % fam.length]].strokes })) } : null,
    parts: parts || PARTS[type], wrap: { n: type === 'longsword' ? 11 : 8, q: 0.55 + 0.45 * q },
  };
}

export const PRESET_RACK = [
  preset('longsword', 'frost', { steel: 'master', seed: 21 }),
  preset('axe', 'fire', { steel: 'fine', seed: 33, parts: { guard: 'brass-guard', grip: 'oak', pommel: 'iron-wheel' } }),
  preset('spear', 'lightning', { steel: 'fine', seed: 45, parts: { guard: 'silver-guard', grip: 'ash', pommel: 'iron-disc' } }),
];

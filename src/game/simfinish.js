// Steps done without their minigame (the apprentice's simulate(), the dev menu's "jump to step") never
// ran the code that writes the step's look onto the workpiece: ground bevels, temper colours, runes,
// the honed edge, the hilt parts. applySimFinish(gw, stepId, result) writes the same fields the real
// minigame writes (gw.shape / gw.finish / gw.runes / gw.hilt / the fuller profile), scaled by the score,
// and pushes them to the visual, so the reveal and the rack show the work. Heat and normalize leave no
// mark on the blade in either path. Shapes come from weapons/presets.js at quality = score.
import { preset } from '../weapons/presets.js';
import { WEAPONS } from './data/index.js';

export function applySimFinish(gw, stepId, r) {
  if (!gw) return;
  const q = Math.max(0.2, Math.min(1, r?.score ?? 0.85));
  const P = preset(gw.weapon, gw.element || null, { steel: gw.steel || 'fine', quality: q, seed: (gw.order?.seed ?? 7) % 97 });
  const v = gw.visual;
  const fin = (patch) => { gw.finish = { ...(gw.finish || {}), ...patch }; v?.setFinish?.(patch); };
  switch (stepId) {
    case 'material':
      gw.steel = gw.steel || gw.order?.steel || 'fine';
      gw.ore = gw.ore || gw.element || 'none';
      break;
    case 'forge':
      gw.setShape({ drawOut: 1, point: P.shape.point, bevel: Math.max(gw.shape.bevel || 0, 0.3), straightness: P.shape.straightness, symmetry: P.shape.symmetry, marks: P.shape.marks }, { instant: true });
      break;
    case 'fuller':
      if (P.fprof && WEAPONS[gw.weapon]?.steps.includes('fuller')) { gw.fprof = P.fprof; v?.setFullerProfile?.(P.fprof); gw.setShape({ fuller: P.shape.fuller }, { instant: true }); }
      break;
    case 'grind':
      gw.setShape({ bevel: Math.min(1, 0.45 + 0.5 * q) }, { instant: true });
      fin({ bevelGround: P.finish.bevelGround, gouge: P.finish.gouge });
      break;
    case 'temper':
      gw.temperColor = q > 0.7 ? 'straw' : 'bronze';
      fin({ temper: P.finish.temper });
      break;
    case 'enchant':
      if (P.runes && gw.element) {
        gw.runes = { element: gw.element, power: q, charge: q, list: P.runes.list.map((x) => ({ ...x })) };
        v?.setRunes?.({ element: gw.element, list: gw.runes.list, n: gw.runes.list.length });
      }
      break;
    case 'polish':
      fin({ edgePolish: Math.max(gw.finish?.edgePolish ?? 0, q), edgeGleam: 0.3 + 0.7 * q });
      gw.setShape({ marks: Math.max(0, 0.4 - 0.4 * q) }, { instant: true });
      break;
    case 'hilt': {
      const n = P.wrap.n;
      gw.hilt = gw.hilt || { ...P.parts, weight: 140, wrap: { q: P.wrap.q, turns: Array.from({ length: n }, () => ({ q: P.wrap.q, kind: 'good', tension: 0 })) }, peen: [1] };
      break;
    }
    default: break;
  }
}

// First-person hands entry point. getHands({ scene, camera }) builds the rig once (SDF meshing of
// the glove, bracer, sleeve and tools takes a few hundred ms) and registers its per-frame system.
//   hands.setGrip('left'|'right', 'open'|'relaxed'|'hammer'|'tongs'|'flat'|'crank')
//   hands.setToolPose('hammer'|'tongs', worldPos, worldQuat)   (or null via hands.hide(tool))
//   hands.setStrikeKeys({ rest, top, impact, recoil })          world hammer poses (hammerPoseFromFace)
//   hands.strike(quality) / hands.strikeAt(time, quality)      impact lands exactly at `time`
//   hands.onImpact(fn)  hands.kick(q)  hands.poseStrike(phase)  hands.visible = bool
import { createRig, hammerPoseFromFace, tongsPoseFromJaw, basisQ } from './rig.js';
import { engine } from '../../core/engine.js';
import { beat } from '../../core/beat.js';

export { hammerPoseFromFace, tongsPoseFromJaw, basisQ };
let rig = null;

export function getHands({ scene, camera }) {
  if (rig) return rig;
  rig = createRig({ scene, camera });
  rig.timeSource = () => beat.now();
  if (import.meta.env.DEV) window.__hsHands = rig;
  Object.defineProperty(rig, 'visible', { get: () => rig.root.visible, set: (v) => { rig.root.visible = v; } });
  rig.hide = (tool) => { if (tool) rig.setToolPose(tool, null); };
  engine.addSystem('fp-hands', (dt, t) => { if (rig.root.visible) rig.update(dt, t); }, 150);
  return rig;
}

// Look check for the workpiece finish API (wp.setFinish): a cold longsword lying on the anvil face,
// the top bevels ground bright from the heel to about half way (dark forge scale beyond, a ragged
// boundary, two gouges), the honed edge line polished heel -> middle, a glint running on it, a
// faint straw tint at the edge where it was ground hot. No hands, no HUD.
import * as THREE from 'three';
import { createWorkpiece } from '../../workpiece/workpiece.js';
import { anvilAnchors } from '../../player/hands/anvil-work.js';

export default {
  id: 'blade-finish',
  camera: { pos: [0.42, 1.42, 0.42], target: [0.4, 0.86, -0.12], fov: 50 },
  time: 7.3,
  seed: 101,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const A = anvilAnchors();
    const wp = createWorkpiece({
      scene: ctx.scene, heat: 20,
      shape: { type: 'longsword', drawOut: 1, point: 1, bevel: 0.95, fuller: 0, guard: 0, straightness: 1, symmetry: 1, marks: 0.25, seed: 3 },
    });
    wp.attachTo({ pos: A.face.clone().add(new THREE.Vector3(0.02, 0, 0.0)).toArray(), yaw: 0.14 }, { u: 0.5 });
    // half ground: good bevels heel -> ~55 %, thinning out, then raw scale
    const ground = (s) => Array.from({ length: 48 }, (_, i) => {
      const t = i / 47;
      return Math.max(0, Math.min(1, (0.95 - 0.06 * Math.sin(i * 1.7 + s)) * (1 - THREE.MathUtils.smoothstep(t, 0.45, 0.6)) + 0.35 * THREE.MathUtils.smoothstep(t, 0.6, 0.62) * (1 - THREE.MathUtils.smoothstep(t, 0.68, 0.72))));
    });
    const gouge = Array.from({ length: 48 }, (_, i) => (i === 14 ? 0.9 : i === 27 ? 0.6 : 0));
    wp.setFinish({ bevelGround: [ground(0), ground(2)], gouge: [gouge, new Array(48).fill(0)], edgeHeat: 0.25, edgePolish: 0.5, edgeGleam: 0.85, glintU: 0.4, glintI: 0.7 });
    return wp;
  },
};

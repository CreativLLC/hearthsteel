// The snowy yard with the test dummy, like docs/ref/11-testcut.png: a client mid-swing at the dummy with a
// frost longsword (strike frame of the clip), the blade flaring. &client=<id> &weapon=<type> &el=<element>.
import * as THREE from 'three';
import { assets } from '../../core/assets.js';
import { url } from '../../core/url.js';
import { stations } from '../../world/stations/index.js';
import { whenPack, spawnClient, setRimDirs } from '../../characters/index.js';
import { strikeTime } from '../../characters/character.js';
import { YARD_RIM } from '../../characters/stage.js';
import { SWING, yardPose } from '../../minigames/test.js';
import { buildFinishedWeapon } from '../../weapons/finished.js';
import { preset } from '../../weapons/presets.js';
import { testImpact } from '../../weapons/impact.js';
import { createTrail } from '../../weapons/vfx.js';
import { camera } from '../../core/renderer.js';

const CAM = { pos: [10.39, 1.4, 3.21], target: [7.42, 1.02, 2.01], fov: 44 }; // look B: the play camera (test-dummy view = test.js yardView)
const PLAY_CAM = CAM.pos;
export default {
  id: 'yard',
  camera: CAM,
  time: 30.0,
  seed: 303,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup() {
    const id = url.get('client') || 'aldric', type = url.get('weapon') || 'longsword', el0 = url.get('element') || url.get('el') || 'frost', el = el0 === 'none' ? null : el0;
    setRimDirs(YARD_RIM.warm, YARD_RIM.cold);
    assets.track(whenPack().then(() => {
      const d = stations.get('test-dummy'), C = new THREE.Vector3(...d.anchors.chest);
      const pose = yardPose(C, new THREE.Vector3(...PLAY_CAM), type);
      const a = spawnClient(id, { pos: [pose.pos.x, pose.pos.z], yaw: pose.yaw });
      const fw = buildFinishedWeapon(preset(type, el, { steel: 'master', seed: 21 }));
      a.hold(fw.object, type, fw.anchors.grip);
      a.lookAt(new THREE.Vector3(C.x, C.y + 0.25, C.z));
      const sw = SWING[type];
      const act = a.play(sw.clip, { fade: 0, loop: false });
      act.time = strikeTime(sw.clip) - 0.03;
      a.update(1e-4, 30); a.update(1e-4, 30);
      fw.setRuneGlow(3); fw.setElementFx(1); fw.fx?.burst(1.5);
      for (let i = 0; i < 14; i++) fw.update?.(1 / 60, 30 + i / 60);
      d.hit?.(0.8, C.x - pose.pos.x, C.z - pose.pos.z);
      // Phase 5 B: the impact effects at their peak (~0.12 s after contact) + the slash trail of the swing
      const sc = fw.object.parent ? fw.object.parent : null; const scn = sc ? (() => { let o = sc; while (o.parent) o = o.parent; return o; })() : null;
      if (scn) {
        const st = act.time, G = new THREE.Vector3(), T = new THREE.Vector3();
        const trail = createTrail(scn).set({ col: el ? { frost: [0.3, 0.6, 1], fire: [1, 0.45, 0.12], lightning: [0.8, 0.75, 1] }[el] : [1, 0.9, 0.75], I: 1.6, life: 0.2 });
        for (let k = 0; k <= 9; k++) { act.time = st - 0.17 + k * 0.02; a.update(1e-4, 30); fw.object.updateMatrixWorld(true);
          G.copy(fw.anchors.tip).multiplyScalar(0.3); fw.object.localToWorld(G); T.copy(fw.anchors.tip); fw.object.localToWorld(T); trail.push(G, T, k * 0.02); }
        act.time = st; a.update(1e-4, 30); a.update(1e-4, 30);
        trail.update(0.2);
        const dir = new THREE.Vector3(C.x - pose.pos.x, 0, C.z - pose.pos.z).normalize();
        const im = testImpact({ scene: scn, camera, dummy: scn.getObjectByName('test-dummy'), point: C.clone().addScaledVector(dir, -0.12), dir, element: el, power: 0.95, damage: 329, seed: 5, still: true });
        im.advance(0.16);
      }
    }), 'yard client');
  },
};

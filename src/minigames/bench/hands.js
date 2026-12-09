// Bench hands for the grindstone and whetstone: both gloves on the bare blade, no tools. A small
// wrapper over the public hands API (src/player/hands is not edited): the right glove is driven
// through the (hidden) hammer slot, the left through the (hidden) tongs slot. We ask for a hand
// frame in world space (where the palm / fist centre is, where the fingers point, which way the palm
// faces) and solve back to the tool pose that makes the rig put the glove there, mirroring for the
// left arm exactly as the rig does.
//   const bh = benchHands(hands, camera)
//   bh.fist(side, { at, along, knuckles })   fist around a rod: at = rod point, along = rod direction
//                                            (toward the thumb side), knuckles = where the knuckles face
//   bh.palm(side, { at, fingers, normal })   flat hand: palm centre at `at`, fingers along `fingers`,
//                                            palm facing `normal` (pointing out of the palm)
//   bh.squeeze(side, k)  curl the fingers a little (pressure); bh.dispose() restores the rig
import * as THREE from 'three';
import { GRIPS, basisQ } from '../../player/hands/rig.js';

const PALM = new THREE.Vector3(0.062, -0.036, 0.0);  // flat palm centre in hand space (palm faces -Y)

export function benchHands(hands, camera) {
  const saved = {
    rest: hands.strikeState.rest, r: { dev: hands.right.dev, flex: hands.right.flex, roll: hands.right.roll },
    l: { dev: hands.left.dev, flex: hands.left.flex, roll: hands.left.roll }, visible: hands.visible,
  };
  const toolMeshes = [];
  for (const t of [hands.hammer, hands.tongs]) t.traverse((o) => { if (o.isMesh) { toolMeshes.push([o, o.visible]); o.visible = false; } });
  hands.strikeState.rest = null; hands.strikeState.active = false;
  hands.right.roll = 0; hands.left.roll = 0;
  hands.right.container.visible = true; hands.left.container.visible = true;
  hands.visible = true;
  hands.snap();

  const _rm = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1);
  const inv = new THREE.Matrix4(), rootQ = new THREE.Quaternion(), rootQi = new THREE.Quaternion();
  const m = (v) => v.set(-v.x, v.y, v.z);
  const tmp = { X: new THREE.Vector3(), Y: new THREE.Vector3(), P: new THREE.Vector3(), hq: new THREE.Quaternion() };

  // hand frame (camera/root space, right-hand convention after mirroring) -> tool pose in world
  function solve(side, gripId, Pc, contactLocal, X, Y) {
    const left = side === 'left';
    // the rig's root follows the camera (position exact, rotation with a little lag): solve in the
    // camera frame so a camera that just moved (shots, the station tween) mirrors correctly
    camera.updateMatrixWorld(true);
    const root = { matrixWorld: _rm.compose(camera.position, camera.quaternion, _one) };
    inv.copy(root.matrixWorld).invert();
    rootQ.copy(camera.quaternion); rootQi.copy(rootQ).invert();
    const P = tmp.P.copy(Pc).applyMatrix4(inv);
    const x = X.clone().applyQuaternion(rootQi), y = Y.clone().applyQuaternion(rootQi);
    if (left) { m(P); m(x); m(y); }
    const hq = basisQ(x, y);
    const G = GRIPS[gripId];
    const tq = hq.clone().multiply(G.q);
    const wrist = P.clone().sub(contactLocal.clone().applyQuaternion(hq));
    const gp = wrist.add(G.hand.clone().applyQuaternion(hq));
    const tp = gp.sub(G.tool.clone().applyQuaternion(tq));
    let q = tq;
    if (left) {
      m(tp);
      const xa = m(new THREE.Vector3(1, 0, 0).applyQuaternion(tq)), ya = m(new THREE.Vector3(0, 1, 0).applyQuaternion(tq));
      q = basisQ(xa, ya);
    }
    const wp = tp.applyMatrix4(root.matrixWorld), wq = rootQ.clone().multiply(q);
    hands.setToolPose(gripId, wp, wq);
  }
  const slot = (side) => (side === 'left' ? 'tongs' : 'hammer');
  const arm = (side) => (side === 'left' ? hands.left : hands.right);

  const api = {
    fist(side, { at, along, knuckles, grip = 'hammer' }) {
      // tool frame: X = rod direction, -Y = knuckles  ->  hand frame via the grip's rotation
      const G = GRIPS[slot(side)];
      const tq = basisQ(along, knuckles.clone().negate());
      const hq = tq.clone().multiply(G.q.clone().invert());
      tmp.X.set(1, 0, 0).applyQuaternion(hq); tmp.Y.set(0, 1, 0).applyQuaternion(hq);
      if (arm(side).grip !== grip) hands.setGrip(side, grip);
      solve(side, slot(side), at, G.hand, tmp.X, tmp.Y);
    },
    palm(side, { at, fingers, normal, grip = 'flat' }) {
      if (arm(side).grip !== grip) hands.setGrip(side, grip);
      solve(side, slot(side), at, PALM, fingers, normal.clone().negate());
    },
    squeeze(side, k) {
      const t = arm(side).target;
      if (arm(side).grip === 'flat') { t.f.index = -0.04 + 0.12 * k; t.f.middle = -0.04 + 0.12 * k; t.f.ring = -0.02 + 0.14 * k; t.f.pinky = 0.16 * k; }
    },
    arms: { right: hands.right, left: hands.left },
    // forearm direction per arm (rig fields: dev = turn toward the thumb side, flex = tilt toward the back of the hand)
    forearm(side, dev, flex) { const a = arm(side); a.dev = dev; a.flex = flex; },
    dispose() {
      for (const [o, v] of toolMeshes) o.visible = v;
      hands.hide('hammer'); hands.hide('tongs');
      hands.strikeState.rest = saved.rest;
      Object.assign(hands.right, saved.r); Object.assign(hands.left, saved.l);
      hands.setGrip('left', 'relaxed'); hands.setGrip('right', 'relaxed');
      hands.visible = false;
    },
  };
  return api;
}

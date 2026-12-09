// Carrying the workpiece in the tongs while walking: the left glove holds the tongs, the visual
// workpiece hangs in their jaws, both follow the camera (hands API: setGrip + setToolPose).
//   carry.init({ scene, camera })  carry.hold(visual)  carry.release()
import * as THREE from 'three';
import { engine } from '../core/engine.js';
import { state } from './state.js';
import { getHands, tongsPoseFromJaw } from '../player/hands/index.js';

let hands = null, cam = null, held = null;
const carrier = new THREE.Object3D(); carrier.name = 'tongs-carrier';
// camera-space jaw point and blade direction (tip forward and a little right, down)
const JAW = new THREE.Vector3(-0.12, -0.42, -0.82);
const DIR = new THREE.Vector3(0.2, -0.12, -0.97).normalize();
const _j = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();

export const carry = {
  get holding() { return !!held; },
  init({ scene, camera }) {
    cam = camera;
    scene.add(carrier);
    hands = getHands({ scene, camera });
    hands.visible = false;
    engine.addSystem('carry', update, 145);
    return hands;
  },
  hold(visual) {
    held = visual;
    state.carried = 'workpiece';
    if (!hands) return;
    if (visual) visual.attachTo(carrier);
    hands.strikeState.rest = null; hands.strikeState.active = false; hands.hide('hammer');
    hands.setGrip('left', 'tongs'); hands.setGrip('right', 'relaxed');
    hands.left.roll = -1.0; hands.right.dev = 0; hands.right.flex = 0; hands.right.roll = 0;
    hands.right.container.visible = false; // the free hand stays out of view while walking
    hands.snapGrips(); hands.snap();
    update();
    hands.visible = true;
  },
  release() {
    held = null; state.carried = null;
    if (hands) { hands.hide('tongs'); hands.visible = false; hands.right.container.visible = true; }
  },
};

function update() {
  if (!held || !hands) return;
  const show = state.mode === 'explore';
  hands.visible = show; held.group.visible = show;
  if (!show) return;
  cam.updateMatrixWorld(true);
  _j.copy(JAW).applyMatrix4(cam.matrixWorld);
  _d.copy(DIR).transformDirection(cam.matrixWorld);
  _u.set(0, 1, 0).transformDirection(cam.matrixWorld);
  // carrier: +X along the blade, +Y up (the blade lies flat in the jaws)
  const z = new THREE.Vector3().crossVectors(_d, _u).normalize();
  const y = new THREE.Vector3().crossVectors(z, _d).normalize();
  _m.makeBasis(_d, y, z); _q.setFromRotationMatrix(_m);
  carrier.position.copy(_j); carrier.quaternion.copy(_q);
  carrier.updateMatrixWorld(true);
  const tp = tongsPoseFromJaw(held.pointAt(0.04), _d, y.clone().negate());
  hands.setToolPose('tongs', tp.pos, tp.q);
}

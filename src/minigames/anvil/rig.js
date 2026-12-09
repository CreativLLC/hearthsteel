// Anvil minigame scene helpers (forge + fuller), a wrapper over the public hands / workpiece / sparks
// APIs (src/player/hands, src/workpiece and src/world/fx are not edited):
//   ANVIL_VIEW                       the key-shot camera (docs/ref/1-anvil.png)
//   layOnAnvil(gw)                   the game workpiece flat on the anvil face, tang end toward the horn
//   uOf(shape, ub)                   blade position (0 shoulder .. 1 tip) -> whole-length u (0 tang end)
//   bladeFrame()                     world axis / across vectors of the laid blade
//   anvilHands(hands, camera)        gloves posed like setupAnvilWork (tongs left, hammer right)
//   hammerDriver(hands)              the hammer swing: wind-up that follows the beat, a fast drop on the
//                                    player's press timed so the face meets the steel at `at` (the note's
//                                    beat for an on-time press: sound, sparks and the visible hit land
//                                    together), recoil, settle. Replaces
//                                    rig.strikeAt() here: that fixed 0.98 s keyframe swing overlaps
//                                    itself on eighth notes and lands on a fixed point, not the aim.
//   tongsOn(hands, v, { twist })     tongs jaws on the tang (re-solved each frame: the bar grows)
//   heatProfile(v)                   per-frame forging heat along the blade (body T + strike bump)
//   anvilSparks(scene)               spark colliders on the face + floor
import * as THREE from 'three';
import { anvilAnchors } from '../../player/hands/anvil-work.js';
import { hammerPoseFromFace, tongsPoseFromJaw } from '../../player/hands/index.js';
import { getSparks } from '../../world/fx/sparks.js';
import { lengthOf, TYPES } from '../../workpiece/shape.js';

export const ANVIL_VIEW = { pos: [0.42, 1.16, 0.42], target: [0.35, 0.8, -0.6], fov: 65 };
export const YAW = 0.14;
const AXIS = new THREE.Vector3(Math.cos(YAW), 0, -Math.sin(YAW));
const ACROSS = new THREE.Vector3(Math.sin(YAW), 0, Math.cos(YAW));   // toward the smith
const ss = (x) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
const clamp01 = (x) => Math.max(0, Math.min(1, x));

export function bladeFrame() { return { axis: AXIS, across: ACROSS }; }

export function layOnAnvil(gw, { back = 0.26 } = {}) {
  const A = anvilAnchors();
  gw.place('anvil');
  const centre = A.face.clone().add(new THREE.Vector3(0, 0, 0.012));
  const tangEnd = centre.clone().addScaledVector(AXIS, -back);
  gw.visual?.attachTo({ pos: tangEnd.toArray(), yaw: YAW }, { u: 0 });
  return { A, centre, tangEnd };
}

export function uOf(shape, ub) {
  const T = TYPES[shape.type] || TYPES.longsword;
  const total = lengthOf(shape), tang = T.tang[0] * ss(shape.drawOut);
  const f = tang / Math.max(1e-4, total);
  return f + clamp01(ub) * (1 - f);
}
export function ubOf(shape, u) {
  const T = TYPES[shape.type] || TYPES.longsword;
  const total = lengthOf(shape), tang = T.tang[0] * ss(shape.drawOut);
  const f = tang / Math.max(1e-4, total);
  return clamp01((u - f) / Math.max(1e-4, 1 - f));
}

export function anvilSparks(scene) {
  const A = anvilAnchors(), sp = getSparks(scene);
  sp.setColliders([
    { y: A.top, x: [A.span[0], A.span[1]], z: [A.face.z - A.halfZ, A.face.z + A.halfZ], bounce: 0.32 },
    { y: 0.0, x: [-10, 10], z: [-10, 10], bounce: 0.25 },
  ]);
  return sp;
}

// gloves posed like the key shot; returns restore()
export function anvilHands(hands, { left = 'tongs' } = {}) {
  const saved = { r: { dev: hands.right.dev, flex: hands.right.flex, roll: hands.right.roll }, l: { dev: hands.left.dev, flex: hands.left.flex, roll: hands.left.roll, gripShift: hands.left.gripShift || 0 } };
  hands.visible = true; hands.right.container.visible = true; hands.left.container.visible = true;
  hands.strikeState.rest = null; hands.strikeState.active = false;
  hands.setGrip('right', 'hammer');
  if (left === 'tongs') hands.setGrip('left', 'tongs');
  hands.snapGrips();
  hands.right.dev = 0.72; hands.right.flex = -0.12; hands.right.roll = 0.9;
  if (left === 'tongs') { hands.left.dev = 0.9; hands.left.flex = 0.3; hands.left.roll = -0.05; hands.left.gripShift = 0.08; }
  hands.snap();
  return {
    buckles() { hands.update(0, 0); hands.aimBuckle('right'); if (left === 'tongs') hands.aimBuckle('left', Math.PI * 0.85); },
    restore() {
      hands.hide('hammer'); hands.hide('tongs');
      Object.assign(hands.right, saved.r); Object.assign(hands.left, saved.l); hands.left.gripShift = 0;
      hands.strikeState.rest = null; hands.strikeState.active = false;
    },
  };
}

// tongs jaws on the tang end; twist (rad) turns the reins (the flip), lift raises the jaws (m)
const TDIR = new THREE.Vector3(0.08, -0.36, -0.93).normalize();
const _j = new THREE.Vector3(), _up = new THREE.Vector3(), _q = new THREE.Quaternion();
export function tongsOn(hands, v, { twist = 0 } = {}) {
  v.pointAt(0.045, _j); _j.y -= 0.004;
  _up.set(0, -1, 0).applyQuaternion(_q.setFromAxisAngle(TDIR, twist));
  const tp = tongsPoseFromJaw(_j, TDIR, _up);
  hands.setToolPose('tongs', tp.pos, tp.q);
}

// ---- the hammer ----
const HANDLE = new THREE.Vector3(-0.64, -0.36, -0.68);
const SDIR = new THREE.Vector3(0.06, -0.97, 0.2);
const KEYS = {
  recoil: { off: new THREE.Vector3(0.01, 0.05, 0.01), handle: HANDLE, dir: new THREE.Vector3(0.0, -1, 0.05) },
  rest: { off: new THREE.Vector3(0.04, 0.12, 0.0), handle: new THREE.Vector3(-0.66, -0.2, -0.72), dir: new THREE.Vector3(0.08, -0.9, 0.42) },
  top: { off: new THREE.Vector3(0.05, 0.3, 0.05), handle: new THREE.Vector3(-0.6, 0.3, -0.74), dir: new THREE.Vector3(0.1, -0.45, 0.89) },
};
export const DROP = 0.05;
const RECOIL = 0.08;
const in3 = (t) => t * t * t, out2 = (t) => 1 - (1 - t) * (1 - t), eio = (t) => t * t * (3 - 2 * t);

export function hammerDriver(hands, { flat = 1 } = {}) {
  // flat < 1 lowers the handle (the glove and forearm sit lower in the view: the fuller tool is tall)
  const H = (v) => (flat === 1 ? v : new THREE.Vector3(v.x, v.y * flat, v.z).normalize());
  const key = { hf: new THREE.Vector3(1e9, 0, 0), impact: null, recoil: null, rest: null, top: null };
  const cur = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), init: false };
  const from = { pos: new THREE.Vector3(), q: new THREE.Quaternion() };
  const tgt = { pos: new THREE.Vector3(), q: new THREE.Quaternion() };
  const mid = { pos: new THREE.Vector3(), q: new THREE.Quaternion() };
  const tmp = new THREE.Vector3(), faceQ = new THREE.Quaternion();
  let mode = 'idle', t0 = 0, onHit = null, hitQ = 1, dStart = 0, dDur = DROP, held = false;
  function keys(hf) {
    if (key.impact && key.hf.distanceToSquared(hf) < 1e-6) return key;
    key.hf.copy(hf);
    key.impact = hammerPoseFromFace(hf, H(HANDLE), SDIR);
    for (const k of ['recoil', 'rest', 'top']) key[k] = hammerPoseFromFace(tmp.copy(hf).add(KEYS[k].off), H(KEYS[k].handle), KEYS[k].dir);
    return key;
  }
  const lerpPose = (out, a, b, e) => { out.pos.copy(a.pos).lerp(b.pos, e); out.q.copy(a.q).slerp(b.q, Math.max(0, Math.min(1, e))); return out; };
  const api = {
    get mode() { return mode; },
    // per frame: hf = where the face lands (world), windup 0..1 (how far into the wind-up), amp 0..1
    // (height of the lift: quick taps lift less); returns true on the impact frame
    update(dt, now, { hf, windup = 0, amp = 1, snap = false }) {
      const K = keys(hf);
      let hit = false;
      held = false;
      if (mode === 'drop') {
        if (now < dStart) held = true;      // armed: keep winding up until the drop must start
        else {
          if (!from.set) { from.pos.copy(cur.pos); from.q.copy(cur.q); from.set = true; }
          const k = (now - dStart + 0.006) / dDur;   // half a frame early: the frame shown is the impact
          if (k >= 1) { mode = 'recoil'; t0 = dStart + dDur; hit = true; lerpPose(cur, K.impact, K.impact, 0); }
          else lerpPose(cur, from, K.impact, in3(Math.max(0, k)));
        }
      }
      if (mode === 'recoil') {
        const k = (now - t0) / RECOIL;
        if (k >= 1) mode = 'idle';
        else lerpPose(cur, K.impact, K.recoil, out2(Math.max(0, k)));
      }
      if (mode === 'idle' || held) {
        lerpPose(mid, K.rest, K.top, amp);
        lerpPose(tgt, K.rest, mid, eio(Math.max(0, Math.min(1, windup))));
        if (!cur.init || snap || dt <= 0) { cur.pos.copy(tgt.pos); cur.q.copy(tgt.q); }
        else { const a = 1 - Math.exp(-dt * 16); cur.pos.lerp(tgt.pos, a); cur.q.slerp(tgt.q, a); }
      }
      cur.init = true;
      hands.setToolPose('hammer', cur.pos, cur.q);
      if (hit) { hands.kick(0.55 + 0.45 * hitQ); hands.shock(hitQ); const f = onHit; onHit = null; f?.(); }
      return hit;
    },
    // the press: drop from wherever the hammer is so the face lands at `at` (beat-clock s; default
    // now + DROP); a press closer than DROP to `at` drops faster (min one frame). fn() runs on impact.
    swing(now, q = 1, fn = null, at = now + DROP) {
      if (mode === 'drop') { const f = onHit; onHit = null; f?.(); }
      dDur = Math.max(0.016, Math.min(DROP, at - now)); dStart = Math.max(now, at - dDur);
      from.set = false; mode = 'drop'; hitQ = q; onHit = fn;
    },
    // where the hammer face is right now (world): the face sits at hf in the impact pose
    face(out = new THREE.Vector3()) {
      const K = keys(key.hf);
      if (!K.impact || !cur.init) return out.copy(key.hf);
      faceQ.copy(K.impact.q).invert();
      return out.copy(key.hf).sub(K.impact.pos).applyQuaternion(faceQ).applyQuaternion(cur.q).add(cur.pos);
    },
    // shots: freeze at the impact (phase 0) or just after it (phase s)
    pose(hf, phase = 0) {
      const K = keys(hf);
      if (phase <= 0) lerpPose(cur, K.impact, K.impact, 0); else lerpPose(cur, K.impact, K.recoil, out2(Math.min(1, phase / RECOIL)));
      cur.init = true; mode = 'idle';
      hands.setToolPose('hammer', cur.pos, cur.q);
    },
  };
  return api;
}

// forging heat along the blade: body temperature T (C) with a cooler tang (in the tongs) and tip,
// plus a white-hot bump where the last blow landed (decays)
export function heatProfile(v) {
  const h = { T: 1100, hitU: 0.4, bump: 0, wide: 1 };
  h.fn = (u) => {
    const d = u - h.hitU;
    const tang = 260 * (1 - ss((u - 0.02) / 0.16)) * h.wide;
    return h.T + 55 * Math.exp(-Math.pow((u - 0.5) / 0.32, 2)) - 30 + h.bump * Math.exp(-(d * d) / 0.0036) - tang - 60 * Math.max(0, u - 0.86) / 0.14;
  };
  h.apply = () => v.setHeat(h.fn);
  return h;
}

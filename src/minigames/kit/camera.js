// Camera moves into a station's close view and back, plus additive screen shake.
//   await camMove.to(view, dur)       view = { pos:[x,y,z], target:[x,y,z], fov }
//   await camMove.toPlayer(player, dur)  back to the first-person eye pose
//   shake(amount 0..1, dur s)         small rotational shake, undone every frame (no drift)
// The controller does not touch the camera outside 'explore', so in stations this module owns it.
import * as THREE from 'three';
import { engine } from '../../core/engine.js';
import { camera } from '../../core/renderer.js';
import { noise1 } from '../../core/rng.js';
import { events } from '../../core/events.js';

const tw = { active: false, t: 0, dur: 0.6, p0: new THREE.Vector3(), p1: new THREE.Vector3(), q0: new THREE.Quaternion(), q1: new THREE.Quaternion(), f0: 60, f1: 60, resolve: null };
const ease = (x) => x * x * (3 - 2 * x);
const m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);

function startTween(pos, quat, fov, dur) {
  tw.resolve?.();
  tw.p0.copy(camera.position); tw.q0.copy(camera.quaternion); tw.f0 = camera.fov;
  tw.p1.copy(pos); tw.q1.copy(quat); tw.f1 = fov; tw.t = 0; tw.dur = Math.max(0.001, dur); tw.active = true;
  return new Promise((r) => { tw.resolve = r; });
}

export const camMove = {
  get busy() { return tw.active; },
  to(view, dur = 0.7) {
    const p = new THREE.Vector3(...view.pos);
    m.lookAt(p, new THREE.Vector3(...view.target), up);
    return startTween(p, new THREE.Quaternion().setFromRotationMatrix(m), view.fov ?? camera.fov, dur);
  },
  toPlayer(player, dur = 0.55) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
    return startTween(new THREE.Vector3(player.x, player.eye, player.z), q, 60, dur);
  },
  snap() { if (tw.active) { tw.t = tw.dur; } },
};

// runs before the hands (150) so their kick is applied on top of the tween
engine.addSystem('mg-camera', (dt, t, clock) => {
  if (!tw.active) return;
  tw.t += clock.realDt;
  const k = ease(Math.min(1, tw.t / tw.dur));
  camera.position.lerpVectors(tw.p0, tw.p1, k);
  camera.quaternion.slerpQuaternions(tw.q0, tw.q1, k);
  camera.fov = tw.f0 + (tw.f1 - tw.f0) * k; camera.updateProjectionMatrix();
  if (k >= 1) { tw.active = false; const r = tw.resolve; tw.resolve = null; r?.(); }
}, 140);

// additive shake: applied just before render (order 160), removed right after the frame renders
const sh = { amt: 0, t: 9, dur: 0.3, applied: new THREE.Quaternion(), on: false };
export function shake(amount = 0.5, dur = 0.3) { sh.amt = Math.max(sh.amt * Math.max(0, 1 - sh.t / sh.dur), amount); sh.t = 0; sh.dur = dur; }
engine.addSystem('mg-shake', (dt, t, clock) => {
  if (sh.t >= sh.dur) return;
  sh.t += clock.realDt;
  const k = Math.max(0, 1 - sh.t / sh.dur) * sh.amt;
  const tt = t * 40 + sh.t * 60;
  sh.applied.setFromEuler(new THREE.Euler((noise1(tt) - 0.5) * 0.03 * k, (noise1(tt + 7) - 0.5) * 0.03 * k, (noise1(tt + 13) - 0.5) * 0.02 * k));
  camera.quaternion.multiply(sh.applied); sh.on = true;
}, 160);
events.on('engine:frame', () => { if (sh.on) { camera.quaternion.multiply(sh.applied.invert()); sh.on = false; } });

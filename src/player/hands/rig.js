// First-person arms rig: two gloved arms (right = hammer, left = tongs, mirrored), tools, grip-pose
// springs, two-bone arm IK with elbow placement, idle life (breathing, tremor, inertia behind camera
// turns), the weighted strike animation (wind-up, fast drop, impact, recoil, settle) with camera
// kick + FOV punch + shake, and beat-exact scheduling (strikeAt(time)).
import * as THREE from 'three';
import { makeGloveMesh } from './glove.js';
import { buildCuffStrap, cuffBucklePlacement } from './arm.js';
import { makeLeather } from './leather.js';
import { loadHandGeo } from './geo-cache.js';
import { assets } from '../../core/assets.js';
import { makeIron, makeHickory, makeHammer, makeTongs, HAMMER, TONGS } from './tools.js';
import { POSES, applyPose, clonePose, FINGERS, FOREARM_LEN } from './skeleton.js';
import { noise1 } from '../../core/rng.js';

const UPPER = 0.30;
const _X = new THREE.Vector3(1, 0, 0);
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const ease = { inOut: (t) => t * t * (3 - 2 * t), in3: (t) => t * t * t, out2: (t) => 1 - (1 - t) * (1 - t), out3: (t) => 1 - Math.pow(1 - t, 3) };
const clamp01 = (t) => Math.max(0, Math.min(1, t));

// Where a tool sits in the hand (hand space). Tool basis: tool +X = hand -Z (handle through the
// fist, head out of the thumb side), tool +Y = hand -X (so the hammer face, tool -Y, points where the
// knuckles point). GRIP = point in hand space the handle axis passes through; TOOL_GRIP = the
// matching point on the tool (tool space).
const TOOL_IN_HAND = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)));
const TILT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.0, -0.7)); // handle diagonal across the palm
export const GRIPS = {
  hammer: { hand: new THREE.Vector3(0.071, -0.033, -0.004), tool: new THREE.Vector3(0.065, 0, 0), q: TOOL_IN_HAND.clone().multiply(TILT) },
  tongs: { hand: new THREE.Vector3(0.069, -0.032, -0.004), tool: new THREE.Vector3(-0.2, 0, 0), q: TOOL_IN_HAND.clone().multiply(TILT) },
};

let shared = null;
// Geometry comes from geo-cache.js (IndexedDB or meshing workers, async). Until it lands the meshes
// hold empty placeholders; then every registered mesh gets its real geometry (assets.track makes
// the first frame wait for it).
const GEO_NAMES = ['glove', 'bracer', 'buckle', 'sleeve', 'hammerHead', 'hammerWood', 'tongsHalf', 'rivet'];
function sharedAssets() {
  if (shared) return shared;
  const t0 = performance.now();
  const geo = {}, users = {};
  for (const k of GEO_NAMES) { geo[k] = new THREE.BufferGeometry(); users[k] = []; }
  const mats = {
    // dark saddle-brown worn leather; the fire light adds the orange
    glove: makeLeather({ tint: [1.55, 2.05, 1.6], bright: 1.3, texScale: 1 / 0.42, wearCol: 0xa8805a, thread: 0x6e5236, wearAmt: 1.4, grain: 0.0004, rough: [0.6, 0.88], name: 'glove-leather', sheen: 0.6 }),
    bracer: makeLeather({ tint: [1.3, 1.75, 1.85], bright: 0.9, texScale: 1 / 0.45, wearCol: 0x6e4a30, thread: 0x6e5236, grain: 0.0004, rough: [0.72, 0.9], name: 'bracer-leather', sheen: 0.4 }),
    sleeve: makeLeather({ set: 'burlap', tint: 0x8a6656, bright: 1.0, texScale: 1 / 0.12, wearCol: 0x806050, wearAmt: 0.4, rough: [0.85, 1.0], grain: 0.0005, name: 'sleeve-cloth' }),
    iron: (() => { const m = makeIron({ name: 'tool-iron-w', world: true }); m.envMapIntensity = 0.16; return m; })(),
    buckle: makeIron({ name: 'buckle-iron', tint: 0xa8a29a }),
    wood: makeHickory(),
  };
  shared = { geo, users, mats, ms: 0, ready: null };
  shared.use = (name, mesh) => { users[name].push(mesh); mesh.geometry = geo[name]; return mesh; };
  shared.ready = assets.track(loadHandGeo().then((G) => {
    for (const k of GEO_NAMES) { geo[k] = G[k]; for (const m of users[k]) m.geometry = G[k]; }
    shared.ms = Math.round(performance.now() - t0);
    shared.info = G.info;
    if (import.meta.env.DEV) console.info(`[hands] geometry from ${G.info.source} in ${G.info.ms} ms`);
  }), 'hands');
  return shared;
}

// One arm (right-hand convention); `mirror` puts it under an x-mirror (camera space) = left arm.
function makeArm(mirror) {
  const S = sharedAssets();
  const container = new THREE.Group(); container.name = mirror ? 'arm-left' : 'arm-right';
  if (mirror) container.scale.x = -1;
  const { mesh, sk } = makeGloveMesh(S.geo.glove, S.mats.glove);
  S.use('glove', mesh);
  container.add(mesh);
  const fore = sk.root;
  const bracer = S.use('bracer', new THREE.Mesh(S.geo.bracer, S.mats.bracer));
  const sleeve = S.use('sleeve', new THREE.Mesh(S.geo.sleeve, S.mats.sleeve));
  const buckle = S.use('buckle', new THREE.Mesh(S.geo.buckle, S.mats.buckle));
  // the strap + steel buckle ride on the gauntlet cuff, right behind the hand (on show like the ref)
  if (!S.cuffStrap) S.cuffStrap = buildCuffStrap();
  const strap = new THREE.Mesh(S.cuffStrap, S.mats.bracer);
  const bp = cuffBucklePlacement();
  buckle.position.copy(bp.pos); buckle.quaternion.copy(bp.q);
  bracer.position.x = 0.045; sleeve.position.x = 0.035;
  // rigid parts keep frustum culling (bounding spheres are exact): sleeves and the far bracer are often off screen
  for (const m of [bracer, sleeve, buckle, strap]) { m.receiveShadow = false; fore.add(m); }
  const toolSlot = new THREE.Group(); toolSlot.name = 'tool-slot';
  sk.hand.add(toolSlot);
  const pose = clonePose(POSES.relaxed), vel = clonePose(POSES.relaxed), target = clonePose(POSES.relaxed);
  for (const f of FINGERS) if (f !== 'thumb') vel.f[f] = 0;
  vel.thumb.curl = vel.thumb.wrap = vel.spread = 0;
  return {
    mirror, container, mesh, sk, toolSlot, pose, vel, target, tool: null, grip: null, buckle,
    dev: 0.9, flex: 0.3,
    shoulder: new THREE.Vector3(0.21, -0.36, 0.16),
    pole: new THREE.Vector3(0.55, -1.0, 0.35).normalize(),
    // current hand target in camera space: wrist position + orientation (right-hand convention after mirroring)
    wrist: new THREE.Vector3(0.2, -0.2, -0.4), handQ: new THREE.Quaternion(),
  };
}

function springPose(a, dt, w = 22) {
  if (dt <= 0) return;
  const step = (cur, vel, tgt) => {
    const acc = w * w * (tgt - cur) - 2 * w * vel;
    vel += acc * dt; cur += vel * dt; return [cur, vel];
  };
  for (const f of FINGERS) if (f !== 'thumb') [a.pose.f[f], a.vel.f[f]] = step(a.pose.f[f], a.vel.f[f], a.target.f[f]);
  [a.pose.thumb.curl, a.vel.thumb.curl] = step(a.pose.thumb.curl, a.vel.thumb.curl, a.target.thumb.curl);
  [a.pose.thumb.wrap, a.vel.thumb.wrap] = step(a.pose.thumb.wrap, a.vel.thumb.wrap, a.target.thumb.wrap);
  [a.pose.spread, a.vel.spread] = step(a.pose.spread, a.vel.spread, a.target.spread);
}

// Two-bone IK in arm-local space: place the forearm bone (elbow) and the hand bone.
function solveArm(a) {
  // The upper arm is never on screen, so the forearm follows the hand: wrist ulnar-deviated by
  // a.dev (forearm rotated toward the thumb side) and flexed by a.flex, elbow one forearm behind.
  const W = a.wrist;
  const hx = _v.set(1, 0, 0).applyQuaternion(a.handQ);
  const hy = _v2.set(0, 1, 0).applyQuaternion(a.handQ);
  const hz = new THREE.Vector3(0, 0, 1).applyQuaternion(a.handQ);
  const fdir = hx.clone().multiplyScalar(Math.cos(a.dev)).addScaledVector(hz, -Math.sin(a.dev))
    .multiplyScalar(Math.cos(a.flex)).addScaledVector(hy, Math.sin(a.flex)).normalize();
  const E = W.clone().addScaledVector(fdir, -FOREARM_LEN);
  const x = W.clone().sub(E).normalize();
  const y = hy.clone().addScaledVector(x, -hy.dot(x)).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  const qF = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(x, y, z));
  a.sk.root.position.copy(E);
  a.sk.root.quaternion.copy(qF);
  a.sk.hand.position.set(FOREARM_LEN, 0, 0);
  a.sk.hand.quaternion.copy(qF).invert().multiply(a.handQ);
}

// Tool pose -> hand target. tool: { pos (tool origin), q } in arm-local space.
function handFromTool(a, gripId, toolPos, toolQ) {
  const G = GRIPS[gripId];
  // a.roll turns the hand about the handle axis (tool X) so the knuckles can face the camera
  a.handQ.copy(toolQ).multiply(_q2.setFromAxisAngle(_X, a.roll || 0)).multiply(_q.copy(G.q).invert());
  // a.gripShift slides the hand along the handle (tool X, meters) from the default grip point
  const gp = G.tool.clone().setX(G.tool.x + (a.gripShift || 0)).applyQuaternion(toolQ).add(toolPos);
  a.wrist.copy(gp).sub(G.hand.clone().applyQuaternion(a.handQ));
}

// Basis helper: quaternion from tool X axis and approximate Y axis.
export function basisQ(xAxis, yHint) {
  const x = xAxis.clone().normalize();
  const y = yHint.clone().addScaledVector(x, -yHint.dot(x)).normalize();
  const z = new THREE.Vector3().crossVectors(x, y);
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

export function createRig({ scene, camera }) {
  const root = new THREE.Group(); root.name = 'fp-hands';
  scene.add(root);
  const S = sharedAssets();
  const right = makeArm(false), left = makeArm(true);
  root.add(right.container, left.container);
  const hammer = makeHammer(S.mats.iron, S.mats.wood, { headGeo: S.geo.hammerHead, woodGeo: S.geo.hammerWood });
  S.use('hammerHead', hammer.children[0]); S.use('hammerWood', hammer.children[1]);
  const tongs = makeTongs(S.mats.iron, { half: S.geo.tongsHalf, rivet: S.geo.rivet });
  tongs.traverse((o) => { if (o.isMesh) S.use(o.geometry === S.geo.rivet ? 'rivet' : 'tongsHalf', o); });
  hammer.visible = tongs.visible = false;
  root.add(hammer, tongs); // tools live in camera space; hands follow them
  // Draw the viewmodel first: its meshes sit at the camera, so three's depth sort (object origin
  // projected) is undefined for them and they could land last, shading the room behind them for
  // nothing. Early depth from the hands saves ~0.45 ms at 1440p.
  root.traverse((o) => { if (o.isMesh) o.renderOrder = -10; });

  const lagQ = new THREE.Quaternion().copy(camera.quaternion);
  const kick = { pitch: 0, roll: 0, fov: 0, shake: 0, t: 9, q: 1 };
  const applied = { q: new THREE.Quaternion(), fov: 0 };
  let snap = true;

  // Tool poses (world space, converted each frame). Each: { pos: V3 world tool origin, q: world quat }.
  const poses = { hammer: null, tongs: null };
  const strikeState = { active: false, time: 0, quality: 1, fired: true, rest: null, top: null, impact: null, recoil: null, frozen: null };
  const listeners = [];

  const rig = {
    root, right, left, hammer, tongs, get buildMs() { return S.ms; }, ready: S.ready, strikeState,
    timeSource: () => performance.now() / 1000,
    shockL: 0, shockT: 9,
    setGrip(side, name) { const a = side === 'left' ? left : right; Object.assign(a.target, clonePose(POSES[name] || POSES.relaxed)); a.grip = name; return rig; },
    snapGrips() { for (const a of [left, right]) { const t = a.target; a.pose.f = { ...t.f }; a.pose.thumb = { ...t.thumb }; a.pose.spread = t.spread; } },
    // world-space tool pose (keyframes for the anvil work)
    setToolPose(tool, pos, q) { poses[tool] = pos ? { pos: pos.clone(), q: q.clone() } : null; },
    // Strike keyframes (world-space hammer poses): rest (raised), top (wind-up), impact (face on steel).
    setStrikeKeys({ rest, top, impact, recoil }) { Object.assign(strikeState, { rest, top, impact, recoil }); },
    onImpact(fn) { listeners.push(fn); return () => listeners.splice(listeners.indexOf(fn), 1); },
    // Schedule a strike so the impact lands exactly at `time` (timeSource base). Wind-up starts before.
    strikeAt(time, quality = 1) { Object.assign(strikeState, { active: true, time, quality, fired: false, frozen: null }); },
    strike(quality = 1) { rig.strikeAt(rig.timeSource() + 0.42, quality); },
    // Freeze the strike at a phase (seconds relative to impact) for shots.
    poseStrike(phase, quality = 1) { Object.assign(strikeState, { active: true, frozen: phase, quality, fired: true }); },
    kick(q = 1) { kick.t = 0; kick.q = q; },
    shock(q = 1) { rig.shockT = 0; rig.shockL = q; },
    snap() { snap = true; },
    // Turn the bracer strap so its buckle faces the camera (bias: radians toward the top of the arm).
    aimBuckle(side = 'right', bias = 0.35) {
      const a = side === 'left' ? left : right;
      root.updateMatrixWorld(true);
      const fore = a.sk.root;
      fore.updateMatrixWorld(true);
      const c = fore.worldToLocal(camera.getWorldPosition(new THREE.Vector3()));
      const ang = Math.atan2(c.z, c.y) - Math.sign(Math.atan2(c.z, c.y) || 1) * bias;
      const bp = cuffBucklePlacement(ang);
      a.buckle.position.copy(bp.pos); a.buckle.quaternion.copy(bp.q);
    },
    update(dt, t) {
      // follow the camera (position exact, rotation with a little inertia)
      if (!rig.noFollow) {
      root.position.copy(camera.position);
      if (snap) { lagQ.copy(camera.quaternion); snap = false; } else lagQ.slerp(camera.quaternion, 1 - Math.exp(-dt * 16));
      root.quaternion.copy(lagQ);
      }
      root.updateMatrixWorld(true);
      // strike animation -> hammer world pose
      if (strikeState.rest) {
        const now = rig.timeSource();
        const ph = strikeState.active ? (strikeState.frozen ?? (now - strikeState.time)) : -1;
        hammerAt(ph, strikeState, poses);
        if (strikeState.active && !strikeState.fired && ph >= 0) {
          strikeState.fired = true;
          rig.kick(strikeState.quality); rig.shock(strikeState.quality);
          for (const fn of listeners) fn({ quality: strikeState.quality, late: ph });
        }
        if (strikeState.active && strikeState.frozen == null && ph > 0.7) strikeState.active = false;
      }
      kick.t += dt; rig.shockT += dt;
      // place tools and arms
      const inv = _m.copy(root.matrixWorld).invert();
      placeTool(hammer, poses.hammer, inv, right, 'hammer', t, 0);
      placeTool(tongs, poses.tongs, inv, left, 'tongs', t, 1.7, rig);
      for (const a of [right, left]) {
        springPose(a, Math.min(dt, 0.05));
        if (dt === 0) { /* frozen: pose == target */ a.pose.f = { ...a.target.f }; a.pose.thumb = { ...a.target.thumb }; a.pose.spread = a.target.spread; }
        applyPose(a.sk, a.pose);
        solveArm(a);
      }
      if (rig.noFollow) return;
      // camera kick (additive, undone next frame)
      camera.quaternion.multiply(_q2.copy(applied.q).invert());
      camera.fov -= applied.fov;
      const k = kick.t < 0.6 ? Math.exp(-kick.t * 11) * kick.q : 0;
      const sh = kick.t < 0.25 ? (1 - kick.t / 0.25) * kick.q : 0;
      applied.q.setFromEuler(new THREE.Euler(-0.012 * k + (noise1(t * 60) - 0.5) * 0.006 * sh, (noise1(t * 55 + 9) - 0.5) * 0.004 * sh, (noise1(t * 50 + 3) - 0.5) * 0.004 * sh));
      applied.fov = -0.9 * k;
      camera.quaternion.multiply(applied.q);
      camera.fov += applied.fov;
      if (applied.fov !== 0 || k > 0) camera.updateProjectionMatrix();
    },
  };

  function placeTool(obj, pose, inv, arm, gripId, t, seed) {
    if (!pose) { obj.visible = false; return; }
    obj.visible = true;
    // world -> camera space
    const p = pose.pos.clone().applyMatrix4(inv);
    const q = _q.copy(root.quaternion).invert().multiply(pose.q);
    // idle life: breathing + tremor (camera space)
    const br = Math.sin(t * 1.55 + seed) * 0.0025;
    p.y += br + (noise1(t * 9 + seed * 10) - 0.5) * 0.0009;
    p.x += (noise1(t * 7 + seed * 20) - 0.5) * 0.0007;
    if (arm === left) {
      const s = rig.shockT < 0.5 ? Math.exp(-rig.shockT * 14) * Math.cos(rig.shockT * 55) * rig.shockL : 0;
      p.y -= 0.007 * s;
    }
    obj.position.copy(p); obj.quaternion.copy(q);
    if (gripId === 'tongs') obj.userData.setOpen?.(0);
    // to arm-local (mirror x for the left arm)
    const lp = p.clone(), lq = q.clone();
    if (arm.mirror) {
      lp.x = -lp.x;
      const xA = new THREE.Vector3(1, 0, 0).applyQuaternion(q), yA = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      xA.x = -xA.x; yA.x = -yA.x;
      lq.copy(basisQ(xA, yA));
    }
    handFromTool(arm, gripId, lp, lq);
  }

  function hammerAt(ph, s, out) {
    const P = (k) => k;
    const R = s.rest, T = s.top, I = s.impact, B = s.recoil;
    let a, b, e;
    if (ph < -0.45) { a = R; b = R; e = 0; }
    else if (ph < -0.13) { a = R; b = T; e = ease.inOut((ph + 0.45) / 0.32); }
    else if (ph < 0) { a = T; b = I; e = ease.in3((ph + 0.13) / 0.13); }
    else if (ph < 0.08) { a = I; b = B; e = ease.out2(ph / 0.08); }
    else { a = B; b = R; const u = clamp01((ph - 0.08) / 0.45); e = ease.out3(u) + Math.sin(u * Math.PI * 2) * 0.06 * (1 - u); }
    const pos = P(a.pos).clone().lerp(b.pos, e);
    const q = a.q.clone().slerp(b.q, Math.min(1, Math.max(0, e)));
    out.hammer = { pos, q };
  }

  return rig;
}

// Hammer pose from where its face centre should be, the handle direction (butt -> head) and the
// strike direction (face normal, outward). All world space.
export function hammerPoseFromFace(face, handleDir, strikeDir) {
  const q = basisQ(handleDir, strikeDir.clone().negate());
  const pos = face.clone().sub(new THREE.Vector3(HAMMER.headX, HAMMER.faceY, 0).applyQuaternion(q));
  return { pos, q };
}
// Tongs pose from the jaw centre, the rein->jaw direction and the jaw opening axis.
export function tongsPoseFromJaw(jaw, dir, up) {
  const q = basisQ(dir, up);
  const pos = jaw.clone().sub(new THREE.Vector3(TONGS.bitX, 0, 0).applyQuaternion(q));
  return { pos, q };
}

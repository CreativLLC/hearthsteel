// One client in the world: a cloned KayKit body with its own palette, pack props shown/hidden, code
// accessories on bones, a soft contact shadow, an AnimationMixer, and a procedural layer on top of the
// clips (breathing, weight shifts, head + upper-spine look-at with limits and smoothing, talk rhythm,
// nod / head shake / slump moods, cloth sway).
//   const a = createCharacter(look, { scene })   look = roster entry (roster.js)
//   a.root (world placement; yaw 0 faces +Z)   a.play(clip, { fade, loop, speed })   a.gesture(clip, weight, sec)
//   a.lookAt(vec3 | null)   a.talking = bool   a.wordPulse()   a.mood = 'none'|'nod'|'shake'|'slump'|'admire'
//   a.walkTo(points, speed) -> Promise   a.hold(weaponObject3D, type, gripVec3) / a.hold(null)
//   a.bones   a.handWorld(v)   a.update(dt, t)   a.dispose()
import * as THREE from 'three';
import { clone as skClone } from 'three/addons/utils/SkeletonUtils.js';
import { packNow } from './pack.js';
import { clientTextures } from './palette.js';
import { bodyMaterial, accMaterial } from './material.js';
import { buildAccessories, BIND, HAND_BONE } from './accessories.js';

const PROPS = ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword', 'Knight_Helmet', 'Knight_Cape',
  'Barbarian_Hat', 'Barbarian_Cape', '1H_Axe_Offhand', 'Barbarian_Round_Shield', '1H_Axe', '2H_Axe', 'Mug', 'Mage_Hat', 'Mage_Cape', 'Spellbook', 'Spellbook_open',
  '1H_Wand', '2H_Staff', 'Rogue_Cape', 'Knife_Offhand', 'Knife', '1H_Crossbow', '2H_Crossbow', 'Throwable'];
const PROC_BONES = ['hips', 'spine', 'chest', 'head', 'upperarml', 'upperarmr', 'upperlegl', 'upperlegr'];
export const MODEL_H = 2.31;     // authored height to the top of the head
const HEAD_ABOVE = 1.07;         // head mesh above the head bone

let blobTex = null;
function blobTexture() {
  if (blobTex) return blobTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, 'rgba(0,0,0,0.75)'); r.addColorStop(0.5, 'rgba(0,0,0,0.38)'); r.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  blobTex = new THREE.CanvasTexture(c);
  return blobTex;
}
let blobMat = null;

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export function createCharacter(look, { scene = null } = {}) {
  const pack = packNow();
  if (!pack) throw new Error('character pack not loaded');
  const body = pack.bodies[look.body];
  const model = skClone(body.scene);
  // proportions: the pack is chibi (head ~45% of the height). Bones are stretched along their length
  // (spine, chest, thighs, shins, upper and lower arms) and the head and hands scaled down, for an adult of
  // about 5.6 heads. Each stretched bone's child bones hang from a wrapper that carries the (stretched)
  // offset but cancels the parent's scale, so no shear reaches the feet, hands or head. A short code-made
  // neck sits between the chest and the head. Re-applied after the mixer each frame.
  const P = { head: (look.headScale ?? 0.56) * 0.62, hand: HAND_BONE, neck: 0.075 }; // look B: head a touch smaller
  // [x, y, z] scale per bone (y = along the bone); the pack body is also very broad, so hips, spine and chest
  // are narrowed a little
  // look B: longer, much slimmer arms (the pack's are padded tubes), the forearm thinner than the upper arm so
  // the elbow and wrist read; shoulders a touch narrower
  const L = look.legs ?? 2.0, T = look.torso ?? 1.15, AU = 1.42, AL = 1.36, UW = 0.66, LW = 0.56;
  const STRETCH = { hips: [0.9, 1, 0.92], spine: [0.9, T, 0.92], chest: [0.8, 1.1, 0.9], upperlegl: [1, L, 1], upperlegr: [1, L, 1], lowerlegl: [1, L, 1], lowerlegr: [1, L, 1],
    upperarml: [UW, AU, UW], upperarmr: [UW, AU, UW], lowerarml: [LW, AL, LW], lowerarmr: [LW, AL, LW] };
  const wraps = [];
  let toe0 = 0;
  {
    const bn = {}; model.traverse((o) => { if (o.isBone) bn[o.name] = o; });
    model.updateMatrixWorld(true);
    toe0 = bn.toesl.getWorldPosition(new THREE.Vector3()).y; // before the wrappers go in
    for (const [n, k] of Object.entries(STRETCH)) {
      const b = bn[n]; if (!b) continue;
      for (const c of b.children.filter((o) => o.isBone)) {
        const w = new THREE.Object3D(); w.name = `${c.name}-wrap`;
        w.scale.set(1 / k[0], 1 / k[1], 1 / k[2]); b.add(w); w.add(c);
        wraps.push({ w, c, extra: c.name === 'head' ? P.neck / k[1] : 0 });
      }
    }
  }
  const proportion = (bn) => {
    for (const [n, k] of Object.entries(STRETCH)) if (bn[n]) { bn[n].scale.x *= k[0]; bn[n].scale.y *= k[1]; bn[n].scale.z *= k[2]; }
    for (const { w, c, extra } of wraps) { w.position.copy(c.position); w.position.y += extra; c.position.set(0, 0, 0); }
    bn.head.scale.multiplyScalar(P.head);
    for (const n of ['handl', 'handr']) if (bn[n]) bn[n].scale.multiplyScalar(P.hand);
  };
  const PROP_BONES = [...new Set([...Object.keys(STRETCH), ...wraps.map((x) => x.c.name), 'head', 'handl', 'handr'])];
  let lift = 0, headTop = MODEL_H;
  {
    const bn = {}; model.traverse((o) => { if (o.isBone) bn[o.name] = o; });
    const keep = PROP_BONES.filter((n) => bn[n]).map((n) => [bn[n], bn[n].scale.clone(), bn[n].position.clone()]);
    proportion(bn); model.updateMatrixWorld(true);
    lift = toe0 - bn.toesl.getWorldPosition(new THREE.Vector3()).y;
    headTop = bn.head.getWorldPosition(new THREE.Vector3()).y + HEAD_ABOVE * P.head + lift;
    for (const [b, sc, ps] of keep) { b.scale.copy(sc); b.position.copy(ps); }
  }
  // the walk clip was timed for the old legs: slow it by the leg-length ratio so the feet do not slide
  const legK = 0.478 / (0.376 * L);
  const S = (look.height ?? 1.75) / headTop;
  model.scale.setScalar(S);
  const armature = new THREE.Group(); // carries the lift so the hop can still move model.position
  armature.position.y = lift * S;
  const root = new THREE.Group(); root.name = `client-${look.id}`;
  root.add(armature); armature.add(model);

  // palette + material
  const tex = clientTextures(look.body, body.atlas, look.colors, look.id);
  const mat = bodyMaterial({ ...tex, snow: look.snow ?? 0.5, skin: look.colors?.skin });
  const bones = {};
  const shown = new Set(look.show || []);
  const nodes = {};
  model.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (PROPS.includes(o.name)) nodes[o.name] = o;
    if (o.isMesh) { o.material = mat; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; }
  });
  for (const [n, o] of Object.entries(nodes)) o.visible = shown.has(n);
  // pack props moved elsewhere: shield on the back, helmet under the arm
  const moved = look.move || {};
  for (const [n, where] of Object.entries(moved)) {
    const o = nodes[n]; if (!o) continue;
    o.visible = true;
    if (where === 'back') { bones.chest.add(o); o.position.set(0, 0.05, -0.5); o.rotation.set(0.1, Math.PI, 0); o.scale.setScalar(0.85); }
    if (where === 'underArm' || where === 'hip') { bones.hips.add(o); o.position.set(0.4, -0.05, 0.02); o.rotation.set(0.1, 0.4, -0.15); o.scale.setScalar(0.48); }
  }
  // the neck: a short skin cylinder under the head (collars and scarves sit on it)
  {
    const hw = wraps.find((x) => x.c.name === 'head');
    if (hw) {
      const nm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, P.neck + 0.13, 12, 1, true), accMaterial('skin', look.colors?.skin || '#d29c78'));
      nm.position.y = -P.neck / 2 + 0.02; nm.castShadow = true; nm.receiveShadow = true; nm.frustumCulled = false;
      hw.w.add(nm);
    }
  }
  // code accessories on bones
  const sway = [], uprights = [];
  const accList = [...(look.acc || [])];
  if (!accList.some((x) => (Array.isArray(x) ? x[0] : x) === 'gloves')) accList.push(['gloves', look.body === 'Knight' ? { kind: 'metal', color: look.colors?.plate || '#8a8c8e', cuff: look.colors?.leather } : { color: look.colors?.leather || '#4a3020' }]);
  for (const { bone, obj, sway: k } of buildAccessories(accList, look.snow ?? 0.5)) {
    const b = bones[bone]; if (!b) continue;
    if (BIND[bone] == null && !bone.startsWith('handslot') && bone !== 'handl' && bone !== 'handr') continue;
    obj.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    if (obj.userData.upright) { const h = new THREE.Group(); h.add(obj); root.add(h); uprights.push({ h, bone: b }); continue; }
    b.add(obj);
    if (k) sway.push({ obj, k, base: obj.rotation.x, a: 0, v: 0 });
  }
  // pack capes sway too
  for (const n of ['Knight_Cape', 'Barbarian_Cape', 'Mage_Cape', 'Rogue_Cape']) if (nodes[n]?.visible) sway.push({ obj: nodes[n], k: 0.5, base: nodes[n].rotation.x, a: 0, v: 0, cape: true });

  // contact shadow
  blobMat ||= new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, name: 'char-blob' });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.75).rotateX(-Math.PI / 2), blobMat);
  blob.position.y = 0.012; blob.renderOrder = 1; blob.userData.noEnv = true;
  root.add(blob);

  // clip output of the procedurally driven bones (restored each frame before the mixer runs)
  const rest = {};
  for (const n of new Set([...PROC_BONES, ...PROP_BONES])) { const b = bones[n]; if (b) rest[n] = { q: b.quaternion.clone(), p: b.position.clone(), s: b.scale.clone() }; }

  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map();
  const action = (name) => {
    if (!actions.has(name)) { const c = pack.clips.get(name); if (!c) return null; actions.set(name, mixer.clipAction(c)); }
    return actions.get(name);
  };
  let base = null, gest = null, gestT = 0, gestDur = 0, gestW = 0;
  const seed = [...look.id].reduce((a, c) => a + c.charCodeAt(0), 0);
  const ph = (seed % 97) / 97 * 6.28;

  const st = {
    look: null, lookW: 0, yaw: 0, pitch: 0, talk: 0, pulse: 0, moodT: 0, slump: 0, moodK: 0, hop: 0,
    walk: null, blinkT: 2 + (seed % 3), idleNext: 6 + (seed % 5), idleT: 0,
  };

  const ik = { tl: new THREE.Vector3(), tr: new THREE.Vector3(), onL: false, onR: false, wL: 0, wR: 0 };
  const a = {
    id: look.id, look, root, model, bones, mixer, scale: S, talking: false, mood: 'none',
    play(name, { fade = 0.35, loop = true, speed = 1, start = 0 } = {}) {
      const act = action(name); if (!act) return null;
      if (base === act && loop) return act;
      act.reset(); act.enabled = true; act.setEffectiveTimeScale(speed); act.setEffectiveWeight(1);
      act.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); act.clampWhenFinished = !loop;
      act.time = start;
      act.play();
      if (base && base !== act) base.crossFadeTo(act, fade, false);
      base = act;
      return act;
    },
    // a partial-weight clip on top of the base (talk gestures, small reactions)
    gesture(name, weight = 0.35, sec = 1.2, start = 0) {
      const act = action(name); if (!act || act === base) return;
      if (gest && gest !== act) gest.stop();
      gest = act; gestT = 0; gestDur = sec; gestW = weight;
      act.reset(); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.time = start; act.setEffectiveWeight(0); act.play();
    },
    lookAt(v) { if (v) { st.look ||= new THREE.Vector3(); st.look.copy(v); } else st.look = null; },
    // look B: rest the hands on a surface (world points for the left / right wrist, null = let go). Two-bone IK
    // on top of the clip, eased in and out; the right hand lets go while talking (its gesture plays).
    restHands(l, r) { ik.onL = !!l; ik.onR = !!r; if (l) ik.tl.copy(l); if (r) ik.tr.copy(r); },
    wordPulse() { st.pulse = 1; },
    setMood(m) { a.mood = m; st.moodT = 0; },
    hop() { st.hop = 1; },
    walkTo(points, speed = 1.15) {
      return new Promise((resolve) => {
        st.walk = { pts: points.map((p) => new THREE.Vector3(p[0], 0, p[1])), i: 0, speed, resolve };
        a.play('Walking_A', { fade: 0.25, speed: (speed / 1.25) * legK });
      });
    },
    faceYaw(y) { root.rotation.y = y; },
    faceToward(x, z) { root.rotation.y = Math.atan2(x - root.position.x, z - root.position.z); },
    // the finished weapon in the right hand (weapon frame: origin guard, blade +Y, flats +-Z, axe bit +X)
    hold(obj, type = 'longsword', grip = null) {
      if (a._holder) { a._holder.removeFromParent(); a._holder = null; }
      if (!obj) return;
      // the holder follows the hand slot in update() (position + rotation only: the stretched torso must
      // not shear the weapon), the inner group turns the weapon frame into the pack's hand-slot frame
      const h = new THREE.Group(); h.name = 'client-weapon';
      const inner = new THREE.Group(); inner.rotation.y = type === 'axe' ? 0 : Math.PI;
      if (grip) obj.position.set(-grip.x, -grip.y, -grip.z);
      inner.add(obj); h.add(inner);
      root.add(h);
      a._holder = h;
    },
    handWorld(v = new THREE.Vector3()) { return bones['handslotr'].getWorldPosition(v); },
    headWorld(v = new THREE.Vector3()) { return bones.head.getWorldPosition(v); },
    update(dt, t) {
      // undo last frame's procedural layer (back to the clip's output: the mixer only writes changed values)
      for (const [n, r] of Object.entries(rest)) { const b = bones[n]; b.quaternion.copy(r.q); b.position.copy(r.p); b.scale.copy(r.s); }
      // walking along a path
      if (st.walk) {
        const w = st.walk, p = root.position, tgt = w.pts[w.i];
        _v.set(tgt.x - p.x, 0, tgt.z - p.z);
        const d = _v.length(), step = w.speed * dt;
        if (d <= step + 1e-4) { p.x = tgt.x; p.z = tgt.z; if (++w.i >= w.pts.length) { st.walk = null; a.play(look.idle || 'Idle', { fade: 0.4 }); w.resolve(); } }
        else { p.addScaledVector(_v, step / d); const yaw = Math.atan2(_v.x, _v.z); let dy = yaw - root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); root.rotation.y += dy * (1 - Math.exp(-10 * dt)); }
      }
      // gesture weight envelope
      if (gest) {
        gestT += dt;
        const k = Math.min(1, gestT / 0.3, Math.max(0, (gestDur - gestT) / 0.4));
        gest.setEffectiveWeight(gestW * k);
        if (gestT >= gestDur) { gest.stop(); gest = null; }
      }
      // idle variety: an occasional weight-shift gesture
      if (!st.walk && base === action(look.idle || 'Idle') && !a.talking) {
        st.idleT += dt;
        if (st.idleT > st.idleNext) { st.idleT = 0; st.idleNext = 7 + ((seed + Math.floor(t)) % 6); a.gesture(look.fidget || 'Use_Item', 0.22, 1.6); }
      }
      mixer.update(dt);
      for (const [n, r] of Object.entries(rest)) { const b = bones[n]; r.q.copy(b.quaternion); r.p.copy(b.position); r.s.copy(b.scale); }
      const B = bones;
      proportion(B);
      // breathing + slow weight shift
      const br = Math.sin(t * 1.75 + ph), sh = Math.sin(t * 0.37 + ph * 2);
      B.chest.quaternion.multiply(_q.setFromEuler(_e.set(-0.025 * br, 0, 0)));
      B.chest.scale.multiplyScalar(1 + 0.012 * br);
      if (!st.walk) { B.hips.position.x += 0.02 * sh; B.hips.quaternion.multiply(_q.setFromEuler(_e.set(0, 0.03 * sh, -0.025 * sh))); B.spine.quaternion.multiply(_q.setFromEuler(_e.set(0, 0, 0.03 * sh))); }
      // moods
      st.moodT += dt;
      const slumpT = a.mood === 'slump' ? 1 : 0;
      st.slump = damp(st.slump, slumpT, 3, dt);
      if (st.slump > 0.001) {
        B.spine.quaternion.multiply(_q.setFromEuler(_e.set(0.18 * st.slump, 0, 0)));
        B.chest.quaternion.multiply(_q.setFromEuler(_e.set(0.16 * st.slump, 0, 0)));
        for (const s of [-1, 1]) { const u = B[s < 0 ? 'upperarml' : 'upperarmr']; if (u) u.quaternion.premultiply(_q.setFromEuler(_e.set(0, 0, 0.12 * s * st.slump))); }
      }
      let headYawAdd = 0, headPitchAdd = 0;
      if (a.mood === 'shake') headYawAdd = 0.32 * Math.sin(st.moodT * 9) * Math.exp(-st.moodT * 0.9);
      if (a.mood === 'nod') headPitchAdd = 0.22 * Math.max(0, Math.sin(st.moodT * 5.5)) * Math.exp(-st.moodT * 0.8);
      if (a.mood === 'shake' || a.mood === 'slump') headPitchAdd += 0.25 * st.slump;
      // talking: head bobs on each word, small chest turn; a hand gesture now and then
      st.talk = damp(st.talk, a.talking ? 1 : 0, 6, dt);
      st.pulse = Math.max(0, st.pulse - dt * 4.5);
      if (st.talk > 0.01) {
        const pu = Math.sin((1 - st.pulse) * Math.PI) * st.pulse;
        headPitchAdd += st.talk * (0.07 * pu + 0.02 * Math.sin(t * 7.3));
        headYawAdd += st.talk * 0.04 * Math.sin(t * 2.1 + ph);
        B.chest.quaternion.multiply(_q.setFromEuler(_e.set(0, st.talk * 0.05 * Math.sin(t * 1.6), 0)));
        if (a.talking && !gest && !st.walk) a.gesture(((t * 10) | 0) % 2 ? 'Interact' : 'Use_Item', 0.3, 1.4, 0.15);
      }
      // hop (delighted)
      st.hop = Math.max(0, st.hop - dt * 2.2);
      model.position.y = st.hop > 0 ? Math.sin((1 - st.hop) * Math.PI) * 0.16 : 0;
      // look-at: head (55%), chest (30%), spine (15%), limited and smoothed
      let yawT = 0, pitchT = 0, want = 0;
      if (st.look && !st.walk) {
        model.updateWorldMatrix(true, false);
        B.head.updateWorldMatrix(true, false);
        _v.setFromMatrixPosition(B.head.matrixWorld); _v.y += 0.35 * S;
        _v2.copy(st.look).sub(_v);
        _v2.applyQuaternion(_q.copy(root.quaternion).invert());
        yawT = Math.max(-1.15, Math.min(1.15, Math.atan2(_v2.x, _v2.z)));
        pitchT = Math.max(-0.45, Math.min(0.5, Math.atan2(-_v2.y, Math.hypot(_v2.x, _v2.z))));
        want = Math.abs(Math.atan2(_v2.x, _v2.z)) < 2.2 ? 1 : 0;
      }
      st.lookW = damp(st.lookW, want, 3, dt);
      st.yaw = damp(st.yaw, yawT, 5, dt); st.pitch = damp(st.pitch, pitchT, 5, dt);
      const ly = st.yaw * st.lookW, lp = st.pitch * st.lookW;
      B.spine.quaternion.multiply(_q.setFromEuler(_e.set(lp * 0.1, ly * 0.15, 0)));
      B.chest.quaternion.multiply(_q.setFromEuler(_e.set(lp * 0.2, ly * 0.3, 0)));
      B.head.quaternion.multiply(_q.setFromEuler(_e.set(lp * 0.7 + headPitchAdd, ly * 0.55 + headYawAdd, 0)));
      // hands resting on the counter (two-bone IK, a small lean toward it)
      ik.wL = damp(ik.wL, ik.onL && !st.walk ? 1 : 0, 4, dt);
      ik.wR = damp(ik.wR, ik.onR && !st.walk && !a.talking ? 1 : 0, 4, dt);
      if (ik.wL > 0.002 || ik.wR > 0.002) {
        const lean = Math.max(ik.wL, ik.wR);
        B.spine.quaternion.multiply(_q.setFromEuler(_e.set(0.1 * lean, 0, 0)));
        B.chest.quaternion.multiply(_q.setFromEuler(_e.set(0.08 * lean, 0, 0)));
        root.updateWorldMatrix(true, false); model.updateMatrixWorld(true);
        if (ik.wL > 0.002) solveArm('l', ik.tl, ik.wL);
        if (ik.wR > 0.002) solveArm('r', ik.tr, ik.wR);
      }
      // cloth sway: a damped spring driven by the root's motion and a little breeze
      const vel = st.walk ? st.walk.speed : 0;
      for (const s of sway) {
        const target = (s.cape ? 0.12 : 0.05) * vel + 0.02 * Math.sin(t * 1.3 + s.k * 7 + ph) * (s.cape ? 1 : 0.6);
        const acc = (target - s.a) * 40 - s.v * 7;
        s.v += acc * dt; s.a += s.v * dt;
        s.obj.rotation.x = s.base + s.a * (s.cape ? -1 : 1) * Math.min(1, s.k * 2);
      }
      a._followHand();
      for (const u of uprights) { u.bone.getWorldPosition(u.h.position); root.worldToLocal(u.h.position); }
      // blinks every few seconds (the eye cells turn to skin for a moment)
      st.blinkT -= dt;
      if (st.blinkT < 0) st.blinkT = 2.5 + ((seed * 7 + Math.floor(t * 3)) % 40) / 10;
      mat.userData.blink.value = st.blinkT < 0.13 ? 1 : 0;
    },
    dispose() {
      mixer.stopAllAction(); mixer.uncacheRoot(model);
      root.removeFromParent();
      blob.geometry.dispose();
    },
    get actionNow() { return base; },
    _followHand() {
      const h = a._holder; if (!h) return;
      root.updateWorldMatrix(true, false); model.updateMatrixWorld(true);
      _m.copy(root.matrixWorld).invert().multiply(bones.handslotr.matrixWorld);
      _m.decompose(h.position, h.quaternion, _v);
    },
    action,
  };
  // two-bone IK: rotate the upper arm so the elbow lands on the circle that reaches the target (elbow out and
  // back), then the forearm onto the target, then the wrist palm-down with the fingers forward. Works on world
  // directions, so the bone frames and the stretch scales do not matter (each bone's parent is unsheared).
  const S0 = new THREE.Vector3(), E0 = new THREE.Vector3(), W0 = new THREE.Vector3(), Tg = new THREE.Vector3(), pole = new THREE.Vector3(), d1 = new THREE.Vector3(), d2 = new THREE.Vector3();
  const qP = new THREE.Quaternion(), qD = new THREE.Quaternion(), qT = new THREE.Quaternion(), mB = new THREE.Matrix4();
  function turnWorld(bone, dq, w) {
    bone.parent.getWorldQuaternion(qP);
    qT.copy(qP).invert().multiply(dq).multiply(qP).multiply(bone.quaternion);
    bone.quaternion.slerp(qT, w);
    bone.updateMatrixWorld(true);
  }
  function solveArm(s, target, w) {
    const up = bones['upperarm' + s], lo = bones['lowerarm' + s], wr = bones['wrist' + s];
    if (!up || !lo || !wr) return;
    up.getWorldPosition(S0); lo.getWorldPosition(E0); wr.getWorldPosition(W0);
    const la = S0.distanceTo(E0), lb = E0.distanceTo(W0);
    Tg.copy(target).sub(S0);
    const d = Math.min(Math.max(Tg.length(), 0.02), (la + lb) * 0.995);
    Tg.normalize();
    // pole: out to the side, back and down (root space)
    pole.set(s === 'l' ? 0.9 : -0.9, -0.5, -0.7).applyQuaternion(root.quaternion);
    pole.addScaledVector(Tg, -pole.dot(Tg)).normalize();
    const cosA = Math.min(1, Math.max(-1, (la * la + d * d - lb * lb) / (2 * la * d)));
    const sinA = Math.sqrt(1 - cosA * cosA);
    d2.copy(Tg).multiplyScalar(cosA).addScaledVector(pole, sinA).normalize();  // new upper-arm direction
    d1.copy(E0).sub(S0).normalize();
    turnWorld(up, qD.setFromUnitVectors(d1, d2), w);
    lo.getWorldPosition(E0); wr.getWorldPosition(W0);
    d1.copy(W0).sub(E0).normalize();
    d2.copy(target).sub(E0).normalize();
    turnWorld(lo, qD.setFromUnitVectors(d1, d2), w);
    // wrist: fingers (+y) forward and a little inward, palm (-z) down
    const yv = d1.set(s === 'l' ? -0.25 : 0.25, -0.12, 1).applyQuaternion(root.quaternion).normalize();
    const zv = d2.set(0, 1, 0); zv.addScaledVector(yv, -zv.dot(yv)).normalize();
    const xv = pole.crossVectors(yv, zv).normalize();
    mB.makeBasis(xv, yv, zv); qT.setFromRotationMatrix(mB);
    wr.getWorldQuaternion(qP);
    qD.copy(qT).multiply(qP.invert());
    turnWorld(wr, qD, w);
  }
  a.play(look.idle || 'Idle', { fade: 0 });
  if (scene) scene.add(root);
  return a;
}

// Strike frame of an attack clip: the right hand moving fast with the blade pointing forward (sampled once per clip on a
// scratch rig). Returns seconds from the clip start.
const strikeCache = new Map();
let scratch = null;
export function strikeTime(clipName) {
  if (strikeCache.has(clipName)) return strikeCache.get(clipName);
  const pack = packNow(); const clip = pack?.clips.get(clipName);
  if (!clip) return 0.4;
  if (!scratch) { const m = skClone(pack.bodies.Knight.scene); const hand = m.getObjectByName('handslotr'); scratch = { m, hand, mixer: new THREE.AnimationMixer(m) }; }
  const { m, hand, mixer } = scratch;
  const act = mixer.clipAction(clip); act.reset(); act.play();
  let best = 0, bestT = clip.duration * 0.45; const prev = new THREE.Vector3(), cur = new THREE.Vector3();
  const n = Math.max(8, Math.round(clip.duration * 60));
  for (let i = 0; i <= n; i++) {
    const tt = (i / n) * clip.duration;
    mixer.setTime(tt); m.updateMatrixWorld(true);
    hand.getWorldPosition(cur);
    // the hit: hand moving fast while the blade (hand slot +Y) points forward (+Z) toward the target
    const fwd = Math.max(0, _v2.set(0, 1, 0).transformDirection(hand.matrixWorld).z);
    if (i > 0) { const sp = cur.distanceTo(prev) * (0.15 + fwd * fwd); if (sp > best && tt > clip.duration * 0.15) { best = sp; bestT = tt; } }
    prev.copy(cur);
  }
  act.stop(); mixer.uncacheClip(clip);
  strikeCache.set(clipName, bestT);
  return bestT;
}

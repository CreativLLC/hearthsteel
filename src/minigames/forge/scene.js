// Shared visuals for the forge minigames (heat, normalize): the blade lying in the coals with a
// per-segment glow, ember puffs from the coals, a heat shimmer card, the magnet on its chain, and the
// right glove on the bellows lever grip (leverHand: a small wrapper over the public hands API).
import * as THREE from 'three';
import { makeRng } from '../../core/rng.js';
import { mats } from '../../world/materials.js';
import { chainLinks } from '../../world/arch/shapes.js';
import { LEVER_GRIP } from '../../world/stations/bellows.js';
import { basisQ } from '../../player/hands/index.js';
import { renderer } from '../../core/renderer.js';

const AMB = 20;
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------------------------------------
// Blade in the coals. pose = { pos: [x,y,z] (where point u sits), yaw, u }. The glow profile: the
// part in the coals (fire = 0..1 along u) runs at the core temperature, the tang out of the fire lags;
// soak 0..1 evens it out (heat conducts through).
export function bladeInCoals(gw, pose) {
  const prevMode = gw.heatMode;
  gw.held = true; gw.heatMode = 'manual';
  const v = gw.visual;
  // roll: tilt about the blade's length (flat toward the smith), pitch: tang raised, tip down in the coals
  const put = (p) => {
    if (!v) return;
    v.group.visible = true; v.attachTo({ pos: p.pos, yaw: p.yaw }, { u: p.u, lift: p.lift ?? 0 });
    if (p.roll) v.group.rotateX(p.roll);
    if (p.pitch) v.group.rotateZ(p.pitch);
  };
  put(pose);
  // the coal fire lights the blade so brightly that a cherry glow drowns: lift the steel's emission
  // here (uDim is the hot-steel material's public glow multiplier) and put it back on restore
  const mat = v?.group.getObjectByName('workpiece')?.material, mu = mat?.userData?.u;
  const dim0 = mu?.uDim.value ?? 1, env0 = mat?.envMapIntensity ?? 1, col0 = mat?.color.getHex() ?? 0xffffff;
  if (mu) mu.uDim.value = pose.glowGain ?? 4;
  if (mat) { mat.envMapIntensity = 0.15; mat.color.setHex(0x3a3a3a); } // and keep the fire-lit surface from washing it pale
  const inFire = pose.inFire || ((u) => sstep(0.1, 0.36, u) * (1 - 0.1 * sstep(0.85, 1, u)));
  return {
    visual: v,
    // core: the temperature of the hottest part (the gauge needle); soak: 0..1
    glow(core, soak = 0, { flicker = 0 } = {}) {
      gw.setTemp(core);
      if (!v) return;
      v.setHeat((u) => {
        const f = inFire(u);
        const k = f + (1 - f) * (0.38 + 0.4 * soak);
        return AMB + (core - AMB) * k + flicker * f;
      });
    },
    place: put,
    restore() { gw.heatMode = prevMode === 'manual' ? 'auto' : prevMode; gw.held = false; if (mu) mu.uDim.value = dim0; if (mat) { mat.envMapIntensity = env0; mat.color.setHex(col0); } },
  };
}

// ---------------------------------------------------------------------------------------------
// Ember puffs: a CPU particle pool drawn as one additive Points object. puff(origin, n, power, seed)
// throws n embers up out of the coals; they drift, flicker and fade. advance(dt) is deterministic.
const EMBER_VS = /* glsl */`
  attribute float aSize; attribute float aHeat; uniform float uPR;
  varying float vHeat;
  void main() { vHeat = aHeat; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPR * 900.0 / -mv.z; }`;
const EMBER_FS = /* glsl */`
  varying float vHeat;
  void main() { vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d); a *= a;
    vec3 col = mix(vec3(0.9, 0.12, 0.02), vec3(1.0, 0.55, 0.12), clamp(vHeat * 1.3, 0.0, 1.0));
    col = mix(col, vec3(1.0, 0.85, 0.5), clamp(vHeat * 2.0 - 1.4, 0.0, 1.0));
    gl_FragColor = vec4(col * a * (0.4 + 5.0 * vHeat * vHeat), 1.0); }`;
export function createEmbers(scene, max = 260) {
  const P = new Float32Array(max * 3), V = new Float32Array(max * 3), age = new Float32Array(max), life = new Float32Array(max), seedA = new Float32Array(max);
  const alive = new Uint8Array(max);
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const size = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
  const heat = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos); geo.setAttribute('aSize', size); geo.setAttribute('aHeat', heat);
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({ uniforms: { uPR: { value: 1 } }, vertexShader: EMBER_VS, fragmentShader: EMBER_FS,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 9; pts.name = 'mg-embers';
  pts.userData.noEnv = true;
  scene.add(pts);
  let tAcc = 0;
  const api = {
    // origin Vector3 or [x,y,z]; spread (m) radius; power scales speed
    puff(origin, n = 30, { power = 1, seed = 1, spread = 0.22, dir = null } = {}) {
      const r = makeRng(seed);
      const o = Array.isArray(origin) ? origin : [origin.x, origin.y, origin.z];
      let made = 0;
      for (let i = 0; i < max && made < n; i++) {
        if (alive[i]) continue;
        const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * spread;
        P[i * 3] = o[0] + Math.cos(a) * rr; P[i * 3 + 1] = o[1] + r() * 0.04; P[i * 3 + 2] = o[2] + Math.sin(a) * rr * 0.7;
        const up = (0.7 + r() * 1.5) * power;
        V[i * 3] = (r() - 0.5) * 0.7 * power + (dir ? dir[0] * up * 0.6 : 0);
        V[i * 3 + 1] = up;
        V[i * 3 + 2] = (r() - 0.5) * 0.5 * power + (dir ? dir[2] * up * 0.6 : 0);
        age[i] = 0; life[i] = 0.6 + r() * 1.2; seedA[i] = r() * 100; alive[i] = 1; made++;
      }
      return made;
    },
    advance(dt) {
      if (dt <= 0) return api.upload();
      tAcc += dt;
      for (let i = 0; i < max; i++) {
        if (!alive[i]) continue;
        age[i] += dt; if (age[i] >= life[i]) { alive[i] = 0; continue; }
        const f = Math.exp(-1.6 * dt);
        V[i * 3] = V[i * 3] * f + Math.sin(tAcc * 3 + seedA[i]) * 0.6 * dt;
        V[i * 3 + 2] = V[i * 3 + 2] * f + Math.cos(tAcc * 2.3 + seedA[i]) * 0.5 * dt;
        V[i * 3 + 1] = V[i * 3 + 1] * f + 0.35 * dt;   // buoyant
        P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      }
      api.upload();
    },
    upload() {
      let n = 0;
      for (let i = 0; i < max; i++) {
        if (!alive[i]) continue;
        const t = age[i] / life[i];
        pos.array[n * 3] = P[i * 3]; pos.array[n * 3 + 1] = P[i * 3 + 1]; pos.array[n * 3 + 2] = P[i * 3 + 2];
        const fl = 0.75 + 0.25 * Math.sin(tAcc * 23 + seedA[i] * 7);
        heat.array[n] = Math.max(0, (1 - t) * (1 - t) * fl);
        size.array[n] = (0.006 + 0.004 * Math.sin(seedA[i])) * (1 - 0.5 * t);
        n++;
      }
      geo.setDrawRange(0, n);
      pos.needsUpdate = size.needsUpdate = heat.needsUpdate = true;
      mat.uniforms.uPR.value = renderer.getPixelRatio();
    },
    clear() { alive.fill(0); api.upload(); },
    dispose() { pts.removeFromParent(); geo.dispose(); mat.dispose(); },
  };
  return api;
}

// ---------------------------------------------------------------------------------------------
// Heat shimmer: a faint additive card of rising wavy streaks over hot steel (strength 0..1).
export function createShimmer(scene, { w = 0.5, h = 0.35 } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uS: { value: 0 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`uniform float uT; uniform float uS; varying vec2 vUv;
      float n(vec2 p){ return sin(p.x * 21.0 + sin(p.y * 9.0 - uT * 5.0) * 2.0 + uT * 1.3) * sin(p.y * 13.0 - uT * 7.0 + p.x * 4.0); }
      void main(){ float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.3, vUv.y);
        float s = pow(abs(n(vUv * vec2(1.0, 1.6))), 6.0);
        gl_FragColor = vec4(vec3(1.0, 0.55, 0.25) * s * edge * uS * 0.22, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.renderOrder = 8; m.frustumCulled = false; m.userData.noEnv = true; m.name = 'mg-shimmer';
  scene.add(m);
  return {
    mesh: m,
    set(pos, camera, strength, t) {
      m.position.copy(pos); m.position.y += h * 0.5;
      m.quaternion.copy(camera.quaternion);
      mat.uniforms.uS.value = strength; mat.uniforms.uT.value = t;
      m.visible = strength > 0.01;
    },
    dispose() { m.removeFromParent(); m.geometry.dispose(); mat.dispose(); },
  };
}

// ---------------------------------------------------------------------------------------------
// The magnet: a short dark bar magnet with a red-painted end on a thin chain from an iron arm.
// A damped pendulum about the pivot; while the steel is magnetic it is pulled toward the blade
// (contact = the click), at the Curie point it lets go and swings free.
//   const mg = createMagnet(scene, { pivot: V3, contact: V3, armTo: V3 })
//   mg.update(dt, magnetism 0..1) -> events: 'click' | 'release' (or null)
export function createMagnet(scene, { pivot, contact, armTo }) {
  const g = new THREE.Group(); g.name = 'mg-magnet';
  const iron = mats.ironDark || mats.iron;
  const red = new THREE.MeshStandardMaterial({ color: 0x8a1408, roughness: 0.55, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23201e, roughness: 0.35, metalness: 0.85 });
  // arm from the forge pier to the pivot, with a hook
  if (armTo) {
    const a = new THREE.Vector3().copy(armTo), b = pivot.clone().add(new THREE.Vector3(0, 0.012, 0));
    const len = a.distanceTo(b);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(len, 0.014, 0.014), iron);
    bar.position.copy(a).add(b).multiplyScalar(0.5); bar.lookAt(b); bar.rotateY(Math.PI / 2);
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.003, 6, 12, Math.PI * 1.4), iron);
    hook.position.copy(pivot); hook.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z), Math.PI * 0.8);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.03), iron); brace.position.copy(a);
    for (const m of [bar, hook, brace]) { m.castShadow = true; g.add(m); }
  }
  const L = contact.distanceTo(pivot);
  // swing frame: hangs along -Y from the pivot; swings about `axis` (horizontal, perpendicular to the pull)
  const swing = new THREE.Group(); swing.position.copy(pivot); g.add(swing);
  const below = new THREE.Vector3(pivot.x, pivot.y - L, pivot.z);
  const pullDir = contact.clone().sub(below); pullDir.y = 0;
  const gap = pullDir.length(); pullDir.normalize();
  const axis = new THREE.Vector3(0, 1, 0).cross(pullDir).normalize().negate();
  const thetaC = Math.atan2(gap, L);                 // contact angle
  const chainLen = L - 0.078;
  const chain = new THREE.Mesh(chainLinks(chainLen, { link: 0.018, wire: 0.0022 }), iron); chain.castShadow = true;
  swing.add(chain);
  const body = new THREE.Group(); body.position.y = -chainLen - 0.004; swing.add(body);
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.009, 0.0028, 6, 12), dark); eye.position.y = -0.003; body.add(eye);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.017, 0.044, 16), dark); bar.position.y = -0.032; body.add(bar);
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.0172, 0.0165, 0.024, 16), red); tip.position.y = -0.065; body.add(tip);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.002, 16), dark); cap.position.y = -0.077; body.add(cap);
  for (const m of [eye, bar, tip]) m.castShadow = true;
  scene.add(g);
  const G = 9.81;
  const REL = (G * Math.sin(thetaC) * 0.004 * 0.004) / 0.00055; // magnetism below which gravity wins
  const st = { th: thetaC, w: 0, stuck: true, m: 1 };
  const q = new THREE.Quaternion();
  const apply = () => { q.setFromAxisAngle(axis, st.th); swing.quaternion.copy(q); };
  apply();
  return {
    group: g, thetaC, get stuck() { return st.stuck; }, get angle() { return st.th; },
    tipWorld(out = new THREE.Vector3()) { return tip.getWorldPosition(out); },
    set(theta, stuck = theta >= thetaC - 1e-4) { st.th = theta; st.w = 0; st.stuck = stuck; apply(); },
    // m: magnetism 0..1 (1 = cold steel, 0 past Curie); tug: small extra pulse (the "clicks" near Curie)
    update(dt, m, t = 0) {
      if (dt <= 0) { apply(); return null; }
      let ev = null;
      // the steel loses its magnetism at the Curie point: the moment the pull can no longer hold the
      // magnet against gravity it lets go (event fires once per crossing, stuck or not)
      if (st.m > REL && m <= REL) { ev = 'release'; if (st.stuck) { st.stuck = false; st.w = -0.6; } }
      st.m = m;
      const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
      for (let i = 0; i < n; i++) {
        if (st.stuck) {
          if (m <= REL) { st.stuck = false; st.w = -0.6; }
          else {
            // held fast; as the pull weakens toward Curie it shivers and tugs
            const weak = Math.pow(1 - Math.min(1, (m - REL) / 0.35), 1.5);
            const gate = Math.sin(t * 5.1) > 0.2 ? 1 : 0.35;
            st.th = thetaC - (0.012 / L) * weak * gate * (0.5 + 0.5 * Math.sin(t * 26));
            continue;
          }
        }
        const dist = Math.max(0.004, (thetaC - st.th) * L + 0.004);
        const pull = m > REL ? (m * 0.00055) / (dist * dist) : 0;   // magnetic accel (m/s^2)
        const acc = -G / L * Math.sin(st.th) + pull / L - 1.6 * st.w;
        st.w += acc * h; st.th += st.w * h;
        if (st.th >= thetaC) {
          st.th = thetaC;
          if (st.w > 0.4) ev = ev || 'click';
          if (m > REL * 1.5) { st.stuck = true; st.w = 0; } else st.w = -st.w * 0.25;
        }
      }
      apply();
      return ev;
    },
    dispose() { g.removeFromParent(); g.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } }); red.dispose(); dark.dispose(); },
  };
}

// ---------------------------------------------------------------------------------------------
// The right glove on the bellows lever grip. The hands API has no "grip this world handle" call, so
// this poses the (hidden) hammer as a stand-in tool whose handle lies along the lever grip: the rig
// then closes the right hand around it. Left arm hidden. Call update() after bellows.setPump().
export function leverHand(hands, scene) {
  const lever = scene.getObjectByName('bellows-grip');
  const hammerMeshes = [];
  hands.hammer.traverse((o) => { if (o.isMesh) { hammerMeshes.push([o, o.visible]); o.visible = false; } });
  hands.strikeState.rest = null; hands.strikeState.active = false;
  hands.hide('tongs');
  hands.visible = true;
  hands.right.container.visible = true; hands.left.container.visible = false;
  hands.setGrip('right', 'crank');
  const prev = { dev: hands.right.dev, flex: hands.right.flex, roll: hands.right.roll };
  hands.right.dev = 0.75; hands.right.flex = 0.15; hands.right.roll = -0.9; // overhand: fingers over the top of the grip
  const c = new THREE.Vector3(), ax = new THREE.Vector3(), up = new THREE.Vector3(), toCam = new THREE.Vector3();
  const api = {
    lever,
    gripWorld(out = new THREE.Vector3()) { lever.updateMatrixWorld(true); return out.set(0, LEVER_GRIP.y, 0).applyMatrix4(lever.matrixWorld); },
    // squeeze 0..1 tightens the fist (fingers) on the pull; lift: extra wrist offset (m, world y)
    update(camera, { squeeze = 0, lift = 0 } = {}) {
      if (!lever) return;
      api.gripWorld(c);
      ax.set(-1, 0, 0).transformDirection(lever.matrixWorld);        // tool X: toward the thumb (camera left)
      toCam.copy(camera.position).sub(c).normalize();
      up.set(0, 1, 0).multiplyScalar(-0.75).addScaledVector(toCam, -0.65); // tool Y: knuckles (tool -Y) up and toward the camera
      const q = basisQ(ax, up);
      const pos = c.clone().sub(new THREE.Vector3(0.065, 0, 0).applyQuaternion(q));
      pos.y += lift;
      hands.setToolPose('hammer', pos, q);
      const tgt = hands.right.target;
      tgt.f.index = 0.6 + 0.12 * squeeze; tgt.f.middle = 0.66 + 0.12 * squeeze; tgt.f.ring = 0.7 + 0.1 * squeeze; tgt.f.pinky = 0.74 + 0.1 * squeeze;
    },
    dispose() {
      for (const [o, v] of hammerMeshes) o.visible = v;
      hands.hide('hammer');
      hands.left.container.visible = true;
      Object.assign(hands.right, prev);
      hands.visible = false;
    },
  };
  return api;
}

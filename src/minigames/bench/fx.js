// Bench effects for the grindstone and whetstone.
//   sparkStream(scene): CONTINUOUS mode on top of the burst-only sparks API (src/world/fx/sparks.js is
//     not edited): each frame it fires a small directed burst sized by rate x dt, with a big `dir` so
//     the sparks leave in a tight tangent cone; flash kept tiny. stream.emit(dt, { origin, dir, rate,
//     heat, white }) ; stream.prewarm(sec, opts) for shots (emits + advances deterministically).
//   createMotes(scene, kind): a CPU particle pool for water droplets ('water'), steam ('steam'),
//     honing dust / oil mist ('dust'): puff(origin, n, { vel, spread, seed }), advance(dt), dispose().
import * as THREE from 'three';
import { getSparks } from '../../world/fx/sparks.js';
import { workLight } from '../../world/fx/hotmetal.js';
import { makeRng } from '../../core/rng.js';
import { renderer } from '../../core/renderer.js';

export function sparkStream(scene) {
  const sp = getSparks(scene);
  let acc = 0, seed = 1;
  const d = new THREE.Vector3();
  const api = {
    sparks: sp,
    seed(s) { seed = s >>> 0; },
    // rate: sparks per second; dir: unit exit direction; speed scales the cone (bigger = tighter, faster)
    emit(dt, { origin, dir, rate = 600, heat = 0.8, quality = 0.7, white = 0, speed = 7 } = {}) {
      acc += dt * rate;
      const n = Math.floor(acc);
      if (n <= 0) return 0;
      acc -= n;
      d.copy(dir).normalize().multiplyScalar(speed * (1 + 0.4 * white));
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const made = sp.burst(origin, { quality: quality + 0.3 * white, heat: Math.min(1, heat + white), seed, dir: d, count: n, flash: 0.04 + 0.25 * white });
      workLight.addFlash(0.06 + 0.1 * white + Math.min(0.3, n * 0.004), origin);
      return made;
    },
    prewarm(sec, opts, step = 1 / 60) {
      for (let t = 0; t < sec; t += step) { api.emit(step, opts); sp.advance(step, { keepFlash: true }); }
    },
  };
  return api;
}

const VS = /* glsl */`
  attribute float aSize; attribute float aA; uniform float uPR;
  varying float vA;
  void main() { vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPR * 900.0 / -mv.z; }`;
const FS = /* glsl */`
  uniform vec3 uCol; uniform float uSoft; varying float vA;
  void main() { vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard;
    float a = mix(smoothstep(0.5, 0.35, d), smoothstep(0.5, 0.0, d), uSoft) * vA;
    gl_FragColor = vec4(uCol * a, a); }`;
const KINDS = {
  water: { col: [0.75, 0.82, 0.9], size: [0.004, 0.0025], life: [0.5, 0.5], grav: 9.8, drag: 0.4, soft: 0.2, add: false, grow: 0 },
  steam: { col: [0.85, 0.85, 0.88], size: [0.05, 0.05], life: [0.9, 1.0], grav: -0.6, drag: 2.2, soft: 1, add: false, grow: 2.2, alpha: 0.22 },
  dust: { col: [0.9, 0.8, 0.62], size: [0.004, 0.003], life: [0.6, 0.7], grav: 0.4, drag: 3.5, soft: 0.8, add: true, grow: 0.3, alpha: 0.5 },
};

export function createMotes(scene, kind = 'water', max = 220) {
  const K = KINDS[kind];
  const P = new Float32Array(max * 3), V = new Float32Array(max * 3), age = new Float32Array(max), life = new Float32Array(max), sz = new Float32Array(max);
  const alive = new Uint8Array(max);
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const size = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
  const al = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos); geo.setAttribute('aSize', size); geo.setAttribute('aA', al);
  geo.setDrawRange(0, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uPR: { value: 1 }, uCol: { value: new THREE.Color(...K.col) }, uSoft: { value: K.soft } }, vertexShader: VS, fragmentShader: FS,
    transparent: true, depthWrite: false, blending: K.add ? THREE.AdditiveBlending : THREE.NormalBlending, premultipliedAlpha: true,
  });
  if (!K.add) { mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; }
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 8; pts.name = `mg-${kind}`;
  pts.userData.noEnv = true;
  scene.add(pts);
  const api = {
    points: pts,
    color(r, g, b) { mat.uniforms.uCol.value.setRGB(r, g, b); },
    puff(origin, n, { vel = [0, 0, 0], spread = 0.3, speed = 1, seed = 1, jitter = 0.01 } = {}) {
      const r = makeRng(seed >>> 0);
      let made = 0;
      for (let i = 0; i < max && made < n; i++) {
        if (alive[i]) continue;
        P[i * 3] = origin.x + (r() - 0.5) * jitter; P[i * 3 + 1] = origin.y + (r() - 0.5) * jitter; P[i * 3 + 2] = origin.z + (r() - 0.5) * jitter;
        const k = speed * (0.5 + r());
        V[i * 3] = (vel[0] + (r() - 0.5) * 2 * spread) * k; V[i * 3 + 1] = (vel[1] + (r() - 0.5) * 2 * spread) * k; V[i * 3 + 2] = (vel[2] + (r() - 0.5) * 2 * spread) * k;
        age[i] = 0; life[i] = K.life[0] + r() * K.life[1]; sz[i] = K.size[0] + r() * K.size[1]; alive[i] = 1; made++;
      }
      return made;
    },
    advance(dt) {
      if (dt > 0) for (let i = 0; i < max; i++) {
        if (!alive[i]) continue;
        age[i] += dt; if (age[i] >= life[i]) { alive[i] = 0; continue; }
        const f = Math.exp(-K.drag * dt);
        V[i * 3] *= f; V[i * 3 + 2] *= f; V[i * 3 + 1] = V[i * 3 + 1] * f - K.grav * dt;
        P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
        if (kind === 'water' && P[i * 3 + 1] < 0.02) alive[i] = 0;
      }
      let n = 0;
      for (let i = 0; i < max; i++) {
        if (!alive[i]) continue;
        const t = age[i] / life[i];
        pos.array[n * 3] = P[i * 3]; pos.array[n * 3 + 1] = P[i * 3 + 1]; pos.array[n * 3 + 2] = P[i * 3 + 2];
        size.array[n] = sz[i] * (1 + K.grow * t);
        al.array[n] = (K.alpha ?? 0.9) * Math.min(1, t * 8) * (1 - t) * (1 - t * 0.3);
        n++;
      }
      geo.setDrawRange(0, n);
      pos.needsUpdate = size.needsUpdate = al.needsUpdate = true;
      mat.uniforms.uPR.value = renderer.getPixelRatio();
    },
    clear() { alive.fill(0); api.advance(0); },
    dispose() { pts.removeFromParent(); geo.dispose(); mat.dispose(); },
  };
  return api;
}

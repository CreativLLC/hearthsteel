// Forge sparks: a burst on every hammer impact.
// CPU-simulated (gravity, drag, bounces off registered planes like the anvil face and the floor),
// drawn as ONE instanced draw call of motion-stretched quads (screen-space streaks from velocity),
// cooling white-yellow -> orange -> red. Kinds: 0 streak, 1 long-lived skitterer, 2 scale flake.
// Plus an impact core flash (one billboard) and a flash on the shared work light.
//   const sp = getSparks(scene);  sp.setColliders([{ y, x:[a,b], z:[a,b], bounce }]);
//   sp.burst(origin, { quality 0..1, heat 0..1, seed, dir });  sp.advance(seconds) (deterministic)
// Pure function of the seed + elapsed time when driven with advance() (shots).
import * as THREE from 'three';
import { makeRng } from '../../core/rng.js';
import { engine } from '../../core/engine.js';
import { quality } from '../../core/quality.js';
import { workLight } from './hotmetal.js';
import { renderer } from '../../core/renderer.js';
import { events } from '../../core/events.js';

const MAX = 2400;
let inst = null;

export function getSparks(scene) {
  if (inst) return inst;
  inst = createSparks(scene);
  return inst;
}

function createSparks(scene) {
  const P = new Float32Array(MAX * 3), V = new Float32Array(MAX * 3);
  const ext = new Float32Array(MAX), age = new Float32Array(MAX), life = new Float32Array(MAX), size = new Float32Array(MAX), kind = new Uint8Array(MAX), hot = new Float32Array(MAX);
  const alive = new Uint8Array(MAX);
  // shots: bursts made while `protect` is on survive clear() (the boot warm-up / prewarm clean-ups run
  // after a ?shot= is set up and used to wipe its burst: no sparks in any shot)
  const keep = new Uint8Array(MAX); let protect = false;
  let count = 0; // high-water mark

  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  const iPos = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const iVel = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const iDat = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute('iPos', iPos); quad.setAttribute('iVel', iVel); quad.setAttribute('iDat', iDat);
  quad.instanceCount = 0;

  const res = new THREE.Vector2(2560, 1440);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uRes: { value: res }, uStretch: { value: 0.01 }, uGain: { value: 1 } },
    vertexShader: /* glsl */`
      attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iDat; // heat, size(m), kind, alpha
      uniform vec2 uRes; uniform float uStretch;
      varying vec2 vQ; varying float vHeat; varying float vA; varying float vKind;
      void main() {
        vec4 cH = projectionMatrix * viewMatrix * vec4(iPos, 1.0);
        float kd = floor(iDat.z + 0.001); float st = fract(iDat.z + 0.001) * 4.0;   // kind + tail stretch
        vec4 cT = projectionMatrix * viewMatrix * vec4(iPos - iVel * uStretch * st, 1.0);
        vec2 sH = cH.xy / cH.w * uRes * 0.5, sT = cT.xy / cT.w * uRes * 0.5;
        vec2 d = sH - sT; float len = length(d);
        vec2 dir = len > 1e-3 ? d / len : vec2(1.0, 0.0);
        vec2 n = vec2(-dir.y, dir.x);
        float wpx = iDat.y * projectionMatrix[1][1] * uRes.y * 0.5 / max(cH.w, 1e-3);
        float w = max(wpx, 2.2);
        float along = position.x;
        vec4 c = mix(cT, cH, along);
        vec2 off = n * position.y * w * 0.5 + dir * (along * 2.0 - 1.0) * w * 0.5;
        c.xy += off / (uRes * 0.5) * c.w;
        gl_Position = c;
        vQ = vec2(along, position.y);
        vHeat = iDat.x; vKind = kd;
        vA = iDat.w * min(1.0, wpx / 2.2) * clamp(w / max(len, w), 0.45, 1.0);
        vA *= mix(1.0, 2.2, clamp(len / 80.0, 0.0, 1.0)); // long fast streaks keep their energy
      }`,
    fragmentShader: /* glsl */`
      uniform float uGain;
      varying vec2 vQ; varying float vHeat; varying float vA; varying float vKind;
      void main() {
        float across = 1.0 - vQ.y * vQ.y;
        float x = clamp(vQ.x, 0.0, 1.0);
        // ember: thick tapered tail, saturated orange body, a bright yellow-white head
        float tail = pow(max(0.0, x), 1.6);
        float a = across * mix(0.05, 1.0, tail);
        float head = smoothstep(0.7, 1.0, x) * across * across;
        float h = vHeat;
        vec3 red = vec3(0.9, 0.09, 0.008), orange = vec3(1.0, 0.3, 0.03), yel = vec3(1.0, 0.62, 0.16), white = vec3(1.0, 0.88, 0.62);
        vec3 body = h > 0.5 ? mix(orange, yel, smoothstep(0.75, 1.0, h) * 0.55) : mix(red, orange, h / 0.5);
        body = mix(red, body, 0.35 + 0.65 * x);
        vec3 hc = mix(yel, white, smoothstep(0.6, 1.0, h));
        float inten = mix(1.1, 4.8, h * h) * (vKind > 1.5 ? 0.45 : 1.0);   // look A: bright enough to read at 2560x1440 against the hot steel
        vec3 col = body * a * inten + hc * head * inten * mix(0.4, 1.6, h);
        gl_FragColor = vec4(col * vA * uGain, 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(quad, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  mesh.name = 'sparks';
  scene.add(mesh);

  // impact core flash: star + glow billboard
  const flashMat = new THREE.ShaderMaterial({
    uniforms: { uI: { value: 0 }, uRot: { value: 0 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0;
      vec4 c = viewMatrix * modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      vec2 s = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
      c.xy += position.xy * s; gl_Position = projectionMatrix * c; }`,
    fragmentShader: /* glsl */`uniform float uI; uniform float uRot; varying vec2 vUv;
      void main(){ float r = length(vUv); float a = atan(vUv.y, vUv.x) + uRot;
        float white = exp(-r * r * 140.0) * 2.2;
        float yellow = exp(-r * r * 30.0) * 0.45;
        float orange = exp(-r * 7.0) * 0.08;
        float rays = (pow(abs(cos(a * 4.0)), 60.0) * exp(-r * 9.0) * 0.35 + pow(abs(cos(a * 7.0 + 0.6)), 80.0) * exp(-r * 12.0) * 0.25);
        vec3 col = vec3(1.0, 0.92, 0.78) * white + vec3(1.0, 0.62, 0.22) * (yellow + rays) + vec3(1.0, 0.35, 0.08) * orange;
        gl_FragColor = vec4(col * smoothstep(1.0, 0.6, r) * uI, 1.0); }`,
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
  });
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flashMat);
  flash.frustumCulled = false; flash.renderOrder = 11; flash.visible = false; flash.name = 'spark-flash';
  scene.add(flash);
  let flashAge = 9, flashStr = 0, flashKeep = false;

  let colliders = [{ y: 0, x: [-50, 50], z: [-50, 50], bounce: 0.3 }];

  function spawn(i, o, rng, q, heat, dir) {
    const r = rng();
    const k = r < 0.08 ? 1 : r < 0.2 ? 2 : 0;
    kind[i] = k;
    // direction: radial burst, mostly flat and upward, some down onto the face (they bounce)
    const az = rng() * Math.PI * 2;
    let el = Math.asin(rng() * 1.2 - 0.32);
    if (k === 2) el = rng() * 1.2;
    const fast = rng() < 0.08;   // a handful of long arcs
    const sp = k === 2 ? 0.4 + rng() * 1.1 : fast ? 3.6 + rng() * 2.2 : (0.6 + Math.pow(rng(), 1.8) * 3.4) * (0.7 + 0.5 * q);
    let vx = Math.cos(az) * Math.cos(el), vy = Math.sin(el), vz = Math.sin(az) * Math.cos(el);
    if (dir) { vx += dir.x * 0.5; vy += dir.y * 0.5; vz += dir.z * 0.5; }
    P[i * 3] = o.x + (rng() - 0.5) * 0.02; P[i * 3 + 1] = o.y + rng() * 0.004; P[i * 3 + 2] = o.z + (rng() - 0.5) * 0.02;
    V[i * 3] = vx * sp; V[i * 3 + 1] = vy * sp; V[i * 3 + 2] = vz * sp;
    age[i] = 0;
    life[i] = k === 1 ? 1.1 + rng() * 1.3 : k === 2 ? 0.5 + rng() * 0.6 : fast ? 0.7 + rng() * 0.6 : 0.3 + Math.pow(rng(), 1.5) * 0.8;
    size[i] = k === 2 ? 0.003 + rng() * 0.002 : k === 1 ? 0.0042 : (0.0028 + rng() * 0.0026) * (fast ? 0.85 : 1.0);
    // tail stretch (screen streak length factor): short tails mostly, strong variation, long arcs
    ext[i] = k === 2 ? 0.12 : fast ? 1.6 + rng() * 1.6 : 0.25 + Math.pow(rng(), 2.0) * 1.3;
    hot[i] = Math.min(1, 0.62 + 0.2 * heat + Math.pow(rng(), 1.4) * 0.3);
    alive[i] = 1;
  }

  function step(h) {
    let hi = 0;
    for (let i = 0; i < count; i++) {
      if (!alive[i]) continue;
      age[i] += h;
      if (age[i] >= life[i]) { alive[i] = 0; continue; }
      hi = i + 1;
      const k = kind[i];
      const drag = k === 2 ? 3.5 : k === 1 ? 0.35 : 0.9;
      const f = Math.exp(-drag * h);
      V[i * 3] *= f; V[i * 3 + 2] *= f; V[i * 3 + 1] = V[i * 3 + 1] * f - 9.81 * h * (k === 2 ? 0.45 : 1);
      const py = P[i * 3 + 1];
      P[i * 3] += V[i * 3] * h; P[i * 3 + 1] += V[i * 3 + 1] * h; P[i * 3 + 2] += V[i * 3 + 2] * h;
      for (const c of colliders) {
        const x = P[i * 3], z = P[i * 3 + 2];
        if (py >= c.y && P[i * 3 + 1] < c.y && x > c.x[0] && x < c.x[1] && z > c.z[0] && z < c.z[1]) {
          P[i * 3 + 1] = c.y + 0.0005;
          const b = (k === 1 ? 0.22 : c.bounce);
          V[i * 3 + 1] = -V[i * 3 + 1] * b;
          V[i * 3] *= 0.75; V[i * 3 + 2] *= 0.75;
          if (k === 1) life[i] = Math.min(life[i], age[i] + 0.9); // skitter, then die
          else age[i] += 0.08;
        }
      }
    }
    count = hi;
  }

  function upload() {
    const a = iPos.array, v = iVel.array, d = iDat.array;
    let n = 0;
    for (let i = 0; i < count; i++) {
      if (!alive[i]) continue;
      // a bounce can push age past life between steps: kill it here (pow of a negative = NaN, and
      // one NaN in the HDR buffer turns the whole bloom chain black)
      if (!(age[i] < life[i]) || !Number.isFinite(P[i * 3] + P[i * 3 + 1] + P[i * 3 + 2] + V[i * 3] + V[i * 3 + 1] + V[i * 3 + 2])) { alive[i] = 0; continue; }
      const t = age[i] / life[i];
      a[n * 3] = P[i * 3]; a[n * 3 + 1] = P[i * 3 + 1]; a[n * 3 + 2] = P[i * 3 + 2];
      v[n * 3] = V[i * 3]; v[n * 3 + 1] = V[i * 3 + 1]; v[n * 3 + 2] = V[i * 3 + 2];
      const heat = hot[i] * Math.pow(Math.max(0, 1 - t), kind[i] === 1 ? 0.6 : 1.1);
      d[n * 4] = heat; d[n * 4 + 1] = size[i]; d[n * 4 + 2] = kind[i] + Math.min(0.99, ext[i] / 4); d[n * 4 + 3] = Math.min(1, (1 - t) * 4);
      n++;
    }
    quad.instanceCount = n;
    iPos.needsUpdate = iVel.needsUpdate = iDat.needsUpdate = true;
    iPos.addUpdateRange?.(0, n * 3); iVel.addUpdateRange?.(0, n * 3); iDat.addUpdateRange?.(0, n * 4);
  }

  const api = {
    mesh, flash,
    get live() { return quad.instanceCount; },
    setColliders(list) { colliders = list; },
    burst(origin, { quality: q = 1, heat = 1, seed = 1, dir = null, count: n = null, flash: fl = 1 } = {}) {
      const rng = makeRng(seed);
      const scale = quality.get().particles ?? 1;
      const want = Math.round((n ?? (90 + 190 * q * (0.35 + 0.65 * heat))) * scale);
      let made = 0;
      for (let i = 0; i < MAX && made < want; i++) {
        if (alive[i]) continue;
        spawn(i, origin, rng, q, heat, dir); keep[i] = protect ? 1 : 0; made++;
        count = Math.max(count, i + 1);
      }
      flash.position.copy(origin); flash.position.y += 0.006;
      flashAge = 0; flashStr = fl * (0.6 + 0.6 * q) * (0.4 + 0.6 * heat); flashKeep = protect;
      flashMat.uniforms.uRot.value = rng() * 6.28;
      workLight.addFlash(0.2 * flashStr, origin);
      return made;
    },
    // Deterministic: simulate `sec` seconds in fixed 1/240 s steps (also used by update()).
    advance(sec, { keepFlash = false } = {}) {
      const h = 1 / 240;
      let n = Math.round(sec / h);
      while (n-- > 0) step(h);
      if (!keepFlash) flashAge += sec;
      upload();
    },
    // look B: clear() also ends an unprotected impact flash. The boot warm-up burst's flash never decayed in shots
    // (frozen clock, dt 0): it was the hot white star at the centre of every non-spark shot (counter, reveal...).
    clear(all = false) { for (let i = 0; i < MAX; i++) if (all || !keep[i]) alive[i] = 0; if (all || !flashKeep) { flashAge = 9; flash.visible = false; } upload(); },
    setProtect(on) { protect = !!on; },
    update(dt) {
      if (dt > 0 && count > 0) {
        const n = Math.max(1, Math.round(dt * 240));
        for (let i = 0; i < n; i++) step(dt / n);
        upload();
      }
      if (dt > 0) flashAge += dt;
      const fi = flashStr * Math.exp(-flashAge * 30) * (flashAge < 0.25 ? 1 : 0);
      flash.visible = fi > 0.01;
      flashMat.uniforms.uI.value = fi * 0.9;
      flash.scale.setScalar(0.05 + 0.02 * flashStr);
    },
    setResolution(w, h) { res.set(w, h); },
  };
  const syncRes = () => renderer.getDrawingBufferSize(res);
  syncRes(); events.on('render:resize', syncRes); events.on('quality:dynscale', syncRes);
  engine.addSystem('fx:sparks', (dt) => api.update(dt), 320);
  return api;
}

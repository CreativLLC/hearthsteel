// Pooled weapon VFX (reveal + test cut): ONE instanced draw call of camera-facing quads, CPU-simulated.
// Premultiplied blending (ONE, ONE_MINUS_SRC_ALPHA): col = emitted HDR light, a = coverage, so the
// same call draws additive glows (a = 0) and occluding smoke / ice / chips (a > 0). No lights.
//   const fx = getVfx(scene)      singleton, ticks itself (engine system 'weapon-vfx', order 305)
//   fx.spawn({ kind, pos, vel, end, col, I, a, size | w,h, grow, life, rot, spin, drag, grav, flick, stretch,
//              follow (Object3D: pos/end are local to it), fadeIn, fadeOut })
//   fx.advance(sec)  (shots: simulate)   fx.clear()   fx.count
// kinds: GLOW 0 (soft dot), MIST 1 (wispy puff), SHARD 2 (faceted ice sliver), STREAK 3 (spark streak along
// vel), RING 4 (shock ring), FLAME 5 (licking flame tongue), SEG 6 (lightning segment pos -> end),
// CHIP 7 (solid flake: wood chip / straw), SMOKE 8 (dark soft puff)
//   createTrail(scene) -> slash ribbon: trail.push(base, tip, t), trail.update(t), trail.set({ col, life })
//   createShaft(scene) -> cylindrical-billboard light shaft: shaft.set(top, bottom, w0, w1, col, I)
import * as THREE from 'three';
import { engine } from '../core/engine.js';

export const K = { GLOW: 0, MIST: 1, SHARD: 2, STREAK: 3, RING: 4, FLAME: 5, SEG: 6, CHIP: 7, SMOKE: 8 };
const MAX = 1400;

const VS = /* glsl */`
attribute vec3 iPos; attribute vec3 iDir; attribute vec4 iCol; attribute vec4 iPar;
varying vec2 vUv; varying vec4 vCol; varying float vKind; varying float vSeed; varying float vLen;
void main(){
  vUv = position.xy * 2.0; vCol = iCol;
  float kind = floor(iPar.w + 0.001); vKind = kind; vSeed = fract(iPar.w) * 100.0;
  vec4 mv = viewMatrix * vec4(iPos, 1.0);
  vLen = 1.0;
  if (kind == 6.0) {
    vec3 a = mv.xyz, b = (viewMatrix * vec4(iDir, 1.0)).xyz;
    vec3 d = b - a; float L = length(d);
    vec3 side = normalize(cross(d, (a + b) * 0.5) + 1e-6);
    vec3 p = mix(a, b, position.x + 0.5) + side * position.y * iPar.x + normalize(d + 1e-6) * position.x * iPar.x * 0.6;
    vLen = L;
    gl_Position = projectionMatrix * vec4(p, 1.0);
    return;
  }
  float r = iPar.z;
  if (kind == 3.0) { vec3 vd = (viewMatrix * vec4(iDir, 0.0)).xyz; if (dot(vd.xy, vd.xy) > 1e-8) r = atan(vd.y, vd.x) - 1.5707963; }
  float c = cos(r), s = sin(r);
  vec2 q = position.xy * iPar.xy;
  mv.xy += vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  gl_Position = projectionMatrix * mv;
}`;
const FS = /* glsl */`
varying vec2 vUv; varying vec4 vCol; varying float vKind; varying float vSeed; varying float vLen;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * 0.55 + vn(p * 2.1 + 3.1) * 0.3 + vn(p * 4.3 + 7.7) * 0.15; }
void main(){
  vec2 u = vUv; float r2 = dot(u, u); float m = 0.0; vec3 e = vCol.rgb; float cov = vCol.a;
  if (vKind == 0.0) { m = exp(-r2 * 4.0) * max(0.0, 1.0 - r2); }
  else if (vKind == 1.0 || vKind == 8.0) {
    float n = fbm(u * 1.7 + vSeed);
    m = smoothstep(1.0, 0.15, sqrt(r2) + (n - 0.5) * 0.9) * smoothstep(0.25, 0.75, n + 0.25 - r2 * 0.2);
    m *= vKind == 1.0 ? 0.55 + 0.45 * vn(u * 5.0 + vSeed * 2.0) : 1.0;
  }
  else if (vKind == 2.0) {   // ice sliver: diamond, long along y, two facets, bright rim
    float w = 1.0 - abs(u.y); float x = abs(u.x) / max(0.02, w);
    m = step(x, 1.0) * step(abs(u.y), 1.0);
    float facet = u.x > 0.0 ? 1.0 : 0.45; float rim = smoothstep(0.7, 1.0, x);
    e *= (0.35 + 0.65 * facet) + rim * 1.6 + (1.0 - abs(u.y)) * 0.3;
  }
  else if (vKind == 3.0) { m = exp(-u.x * u.x * 6.0) * (1.0 - u.y * u.y) * (0.6 + 0.4 * smoothstep(-1.0, 1.0, u.y)); }
  else if (vKind == 4.0) { float rr = sqrt(r2); m = exp(-(((rr - 0.85) / 0.045) * ((rr - 0.85) / 0.045))) + 0.08 * exp(-(((rr - 0.75) / 0.12) * ((rr - 0.75) / 0.12))); }
  else if (vKind == 5.0) {   // flame tongue: rises along +y, frayed by noise, hot core
    float y = u.y * 0.5 + 0.5;
    float n = fbm(vec2(u.x * 2.2, y * 2.6 - vSeed * 0.31) + vSeed);
    float wdt = (1.0 - y) * 0.85 * (0.55 + 0.6 * n) + 0.08;
    float body = smoothstep(wdt, wdt * 0.25, abs(u.x + (n - 0.5) * 0.5 * y)) * smoothstep(0.0, 0.12, y) * smoothstep(1.0, 0.55, y + (n - 0.5) * 0.4);
    m = body * (0.75 + 0.25 * n); e = mix(e, vec3(1.0, 0.7, 0.35) * e.r, 0.45 * body * body * (1.0 - y));
  }
  else if (vKind == 6.0) { float v = u.y; m = exp(-v * v * 40.0) * 1.0 + exp(-v * v * 4.0) * 0.35; e = mix(e, vec3(max(e.r, max(e.g, e.b))), exp(-v * v * 60.0) * 0.7); }
  else if (vKind == 7.0) { m = step(abs(u.x), 1.0) * step(abs(u.y), 1.0) * step(abs(u.x) + abs(u.y) * 0.3, 1.0); e *= 0.8 + 0.4 * h2(floor(u * 3.0) + vSeed); }
  if (m <= 0.004) discard;
  gl_FragColor = vec4(e * m, cov * m);
}`;

let inst = null;
export function vfxMaterial() {
  const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  mat.name = 'weapon-vfx';
  return mat;
}

export function getVfx(scene) {
  if (inst) { if (scene && inst.mesh.parent !== scene) scene.add(inst.mesh); return inst; }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = (n) => new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage);
  const aPos = A(3), aDir = A(3), aCol = A(4), aPar = A(4);
  g.setAttribute('iPos', aPos); g.setAttribute('iDir', aDir); g.setAttribute('iCol', aCol); g.setAttribute('iPar', aPar);
  g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, vfxMaterial()); mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.userData.noEnv = true; mesh.name = 'weapon-vfx';
  // particle state (struct of arrays)
  const P = [];
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
  function spawn(o) {
    if (P.length >= MAX) P.shift();
    const s = o.size ?? 0.05;
    const p = {
      kind: o.kind ?? 0, pos: new THREE.Vector3().copy(o.pos), vel: o.vel ? new THREE.Vector3().copy(o.vel) : new THREE.Vector3(),
      end: o.end ? new THREE.Vector3().copy(o.end) : null, col: o.col || [1, 1, 1], I: o.I ?? 1, a: o.a ?? 0,
      w: o.w ?? s, h: o.h ?? s, grow: o.grow ?? 0, life: o.life ?? 1, age: -(o.delay || 0), rot: o.rot ?? 0, spin: o.spin ?? 0,
      drag: o.drag ?? 0, grav: o.grav ?? 0, flick: o.flick ?? 0, stretch: o.stretch ?? 0, follow: o.follow || null,
      fadeIn: o.fadeIn ?? 0.06, fadeOut: o.fadeOut ?? 0.5, seed: o.seed ?? Math.floor(((P.length * 7919) % 997)) / 10,
      stick: o.stick ?? -1, floor: o.floor ?? -1e9,
    };
    P.push(p);
    return p;
  }
  function step(dt) {
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      p.age += dt;
      if (p.age > p.life) { P.splice(i, 1); continue; }
      if (p.age < 0) continue;
      if (p.stick >= 0 && p.age > p.stick) { p.vel.set(0, 0, 0); p.spin = 0; p.grav = 0; }
      p.vel.y -= p.grav * dt;
      if (p.drag) p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      if (p.pos.y < p.floor) { p.pos.y = p.floor; p.vel.set(p.vel.x * 0.3, 0, p.vel.z * 0.3); p.spin *= 0.2; }
      p.rot += p.spin * dt;
      p.w += p.grow * dt; p.h += p.grow * dt;
    }
  }
  function write() {
    let n = 0;
    for (const p of P) {
      if (p.age < 0) continue;
      const t = p.age / p.life;
      let f = Math.min(1, p.age / Math.max(1e-3, p.fadeIn)) * Math.min(1, (1 - t) / Math.max(1e-3, p.fadeOut));
      if (p.flick) f *= 1 - p.flick + p.flick * (0.5 + 0.5 * Math.sin(p.age * 37 + p.seed * 11));
      v1.copy(p.pos); if (p.follow) p.follow.localToWorld(v1);
      let h = p.h;
      if (p.kind === K.STREAK) { v2.copy(p.vel); if (p.follow) v2.transformDirection(p.follow.matrixWorld).multiplyScalar(p.vel.length()); h = p.h + p.vel.length() * p.stretch; }
      else if (p.end) { v2.copy(p.end); if (p.follow) p.follow.localToWorld(v2); }
      else v2.set(0, 0, 0);
      aPos.array.set([v1.x, v1.y, v1.z], n * 3); aDir.array.set([v2.x, v2.y, v2.z], n * 3);
      aCol.array.set([p.col[0] * p.I * f, p.col[1] * p.I * f, p.col[2] * p.I * f, p.a * f], n * 4);
      aPar.array.set([p.w, h, p.rot, p.kind + (p.seed % 99) / 100], n * 4);
      n++;
    }
    g.instanceCount = n;
    if (n) { for (const a of [aPos, aDir, aCol, aPar]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } }
  }
  inst = {
    mesh, K, spawn,
    get count() { return P.length; },
    advance(sec, dt = 1 / 60) { for (let t = 0; t < sec - 1e-6; t += dt) step(Math.min(dt, sec - t)); write(); },
    clear() { P.length = 0; g.instanceCount = 0; },
    // world update only (followers move with their parents)
    refresh: write,
  };
  if (scene) scene.add(mesh);
  engine.addSystem('weapon-vfx', (dt) => { if (!P.length && !g.instanceCount) return; step(Math.min(dt, 0.05)); write(); }, 305);
  return inst;
}

// ---- slash trail: a ribbon swept by the blade (base -> tip) over the last ~0.15 s ----
const TN = 24;
export function trailMaterial() {
  const m = new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(1, 1, 1) }, uI: { value: 0 } },
    vertexShader: /* glsl */`attribute vec2 aT; varying vec2 vT; void main(){ vT = aT; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`uniform vec3 uCol; uniform float uI; varying vec2 vT;
      void main(){ float a = vT.x; float across = vT.y; float k = pow(max(0.0, 1.0 - a), 1.6) * smoothstep(0.0, 0.35, across) * (0.35 + 0.65 * across);
        float core = exp(-(((across - 0.97) / 0.05) * ((across - 0.97) / 0.05))) * (1.0 - a);
        vec3 c = uCol * k + mix(uCol, vec3(1.0), 0.3) * core * 1.2; if (k + core < 0.004) discard; gl_FragColor = vec4(c * uI, 0.0); }`,
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  m.name = 'weapon-trail';
  return m;
}
export function createTrail(scene, { life = 0.16 } = {}) {
  const pos = new Float32Array(TN * 2 * 3), at = new Float32Array(TN * 2 * 2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aT', new THREE.BufferAttribute(at, 2).setUsage(THREE.DynamicDrawUsage));
  const idx = []; for (let i = 0; i < TN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setIndex(idx);
  const mat = trailMaterial();
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 19; mesh.userData.noEnv = true; mesh.name = 'weapon-trail';
  scene.add(mesh);
  const S = []; // { b, t, time }
  const api = {
    mesh, life, on: true,
    set({ col, I, life: L } = {}) { if (col) mat.uniforms.uCol.value.setRGB(...col); if (I != null) mat.uniforms.uI.value = I; if (L) api.life = L; return api; },
    push(base, tip, time) { S.unshift({ b: base.clone(), t: tip.clone(), time }); if (S.length > TN) S.pop(); },
    clear() { S.length = 0; mesh.visible = false; },
    update(now) {
      while (S.length && now - S[S.length - 1].time > api.life) S.pop();
      mesh.visible = S.length > 1;
      if (!mesh.visible) return;
      for (let i = 0; i < TN; i++) {
        const s = S[Math.min(i, S.length - 1)];
        const a = Math.min(1, (now - s.time) / api.life);
        pos.set([s.b.x, s.b.y, s.b.z, s.t.x, s.t.y, s.t.z], i * 6);
        at.set([a, 0, a, 1], i * 4);
      }
      g.attributes.position.needsUpdate = true; g.attributes.aT.needsUpdate = true;
    },
    dispose() { g.dispose(); mat.dispose(); mesh.removeFromParent(); },
  };
  return api;
}

// ---- light shaft: a soft cylindrical-billboard beam with drifting dust (additive) ----
export function shaftMaterial() {
  const m = new THREE.ShaderMaterial({
    uniforms: { uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3(0, -1, 0) }, uW: { value: new THREE.Vector2(0.2, 0.5) }, uCol: { value: new THREE.Color(0.7, 0.8, 1) }, uI: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */`uniform vec3 uA, uB; uniform vec2 uW; varying vec2 vU; varying vec3 vW;
      void main(){ vec3 ax = uB - uA; vec3 p = uA + ax * position.y; vec3 side = normalize(cross(normalize(ax), cameraPosition - p));
        p += side * position.x * mix(uW.x, uW.y, position.y); vU = position.xy; vW = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */`uniform vec3 uCol; uniform float uI, uTime; varying vec2 vU; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 13758.5); }
      float n1(float x){ float i = floor(x), f = fract(x); return mix(h(vec2(i, 1.0)), h(vec2(i + 1.0, 1.0)), f * f * (3.0 - 2.0 * f)); }
      void main(){ float x = vU.x; float a = exp(-x * x * 3.2) * smoothstep(0.0, 0.25, vU.y) * smoothstep(1.0, 0.75, vU.y);
        float streak = 0.65 + 0.35 * n1(x * 9.0 + 3.0) * n1(x * 23.0 - uTime * 0.2);
        float dust = 0.0;
        vec3 c = uCol * a * streak * uI + uCol * dust * a * uI;
        if (dot(c, c) < 1e-7) discard; gl_FragColor = vec4(c, 0.0); }`,
    transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  m.name = 'weapon-shaft';
  return m;
}
export function createShaft(scene) {
  const g = new THREE.PlaneGeometry(2, 1, 1, 8); g.translate(0, 0.5, 0);
  const mat = shaftMaterial();
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = 18; mesh.userData.noEnv = true; mesh.name = 'reveal-shaft';
  scene.add(mesh);
  const U = mat.uniforms;
  return {
    mesh,
    set(top, bottom, w0, w1, col, I) { U.uA.value.copy(top); U.uB.value.copy(bottom); U.uW.value.set(w0, w1); if (col) U.uCol.value.setRGB(...col); U.uI.value = I; mesh.visible = I > 0.001; },
    tick(t) { U.uTime.value = t; },
    dispose() { g.dispose(); mat.dispose(); mesh.removeFromParent(); },
  };
}

// every material this module makes (boot prewarm)
export function vfxPrewarmMaterials() { return [vfxMaterial(), trailMaterial(), shaftMaterial()]; }

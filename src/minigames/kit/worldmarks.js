// Note markers on a world object (the strike cue ON THE BLADE, forge step): a small pool of flat decals
// that lie on a surface. Each marker is a small target (bright core ring + dot inside a dark outline) and
// a big approach ring that shrinks onto it exactly on its beat (a little thicker and brighter as it
// closes). A hit pops it: PERFECT = white flash + the ring snaps tight + a shock ring; GOOD = a smaller
// pop; MISS = a loose, broken, dull ring that drifts outward and fades. Premultiplied blend: bright
// lines over a dark outline, so they read on white-hot steel and on a dark anvil alike.
//   const wm = worldMarks(scene, { max: 8, size: 0.012 })     size = target radius (m)
//   wm.set(i, { pos, normal, close 0..1 (1 = ring at its widest, 0 = on the beat), ring 0..1 (approach
//     ring opacity; 0 = faint upcoming marker only), kind 'strike'|'accent'|'hero'|'flip', alpha,
//     hit 0..1 (pop progress, > 0 = popping), result 'perfect'|'good'|'miss', size, t (seconds, wobble) })
//   wm.hide(i); wm.hideAll(); wm.dispose()
//   wm.RING_MAX: approach ring start radius in target radii
import * as THREE from 'three';

const RING_MAX = 3.4;
const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */`
uniform float uClose, uA, uHit, uKind, uRing, uRes, uT; uniform vec3 uCol;
varying vec2 vUv;
#define RMAX ${RING_MAX.toFixed(2)}
float band(float d, float r, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(d - r)); }
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float d = length(q) * RMAX;                    // in target radii
  float ang = atan(q.y, q.x);
  float aa = max(fwidth(d) * 0.9, 0.02);
  float acc = step(0.5, uKind) * (1.0 - step(2.5, uKind));
  float hero = step(1.5, uKind) * (1.0 - step(2.5, uKind));
  float near = 1.0 - uClose;
  float popping = step(0.0001, uHit);
  // target: ring at 1.0 + small core dot (+ outer tick ring on accents / hero)
  float tw = 0.13 + 0.03 * acc;
  float tgt = band(d, 1.0, tw, aa) + acc * 0.8 * band(d, 1.32, tw * 0.55, aa);
  float dotc = 1.0 - smoothstep(0.24 - aa, 0.24 + aa, d);
  float tgtDark = max(band(d, 1.0, tw + 0.3, aa), 1.0 - smoothstep(0.5, 0.58, d));
  tgtDark = max(tgtDark, acc * band(d, 1.32, tw * 0.55 + 0.22, aa));
  // approach ring: shrinks from RMAX to 1.0, thicker as it closes
  float r = 1.0 + (RMAX - 1.0) * uClose;
  float rw = mix(0.12, 0.22, near * near);
  float on = uRing * (1.0 - popping) * smoothstep(0.0, 0.05, uClose + 0.05);
  float cl = band(d, r, rw, aa) * on;
  float clCore = band(d, r, rw * 0.4, aa) * on;
  float clDark = band(d, r, rw + 0.26, aa) * on;
  // pops
  float h = uHit;
  float perf = step(1.5, uRes), good = step(0.5, uRes) * (1.0 - perf), miss = 1.0 - step(0.5, uRes);
  float fadeH = 1.0 - h;
  // PERFECT: white disc flash, the ring snaps tight, a shock ring flies out
  float snapR = 1.0 - 0.28 * sin(min(h * 3.5, 1.0) * 1.5708);
  float shockR = 1.0 + 2.1 * (1.0 - (1.0 - h) * (1.0 - h));
  float flash = (1.0 - smoothstep(snapR + 0.05, snapR + 0.25, d)) * exp(-h * 7.0);
  float pPerf = perf * popping * (band(d, snapR, 0.2 * fadeH + 0.04, aa) * 1.6 + band(d, shockR, 0.16 * fadeH + 0.02, aa) * fadeH * 1.4 + flash * 2.5);
  // GOOD: a smaller, softer pop
  float pGood = good * popping * (band(d, 1.0 + 1.2 * h, 0.12 * fadeH + 0.02, aa) * fadeH * 1.1 + band(d, 1.0, tw, aa) * fadeH);
  // MISS: loose, broken ring drifting outward with a wobble, dull
  float wob = 1.0 + 0.55 * h + 0.09 * sin(ang * 5.0 + uT * 9.0) * (0.4 + h);
  float dash = smoothstep(-0.2, 0.25, sin(ang * 9.0 + h * 3.0));
  float pMiss = miss * popping * band(d, wob, 0.1, aa) * dash * fadeH;
  float lumT = (tgt * (0.65 + 0.7 * near) + dotc * (0.6 + 1.0 * near)) * (1.0 - popping * (1.0 - miss * 0.5));
  float lum = lumT + cl * (0.55 + 0.6 * near) + clCore * (0.6 + 1.4 * near) + pPerf + pGood;
  lum *= 1.0 + 0.7 * hero;
  vec3 col = uCol * lum * 0.8 + vec3(1.0, 0.97, 0.9) * (clCore * near * 0.5 + pPerf * 0.8);
  col += vec3(0.55, 0.22, 0.16) * pMiss * 1.4;
  float dark = max(max(tgtDark * (1.0 - popping * 0.7), clDark), miss * popping * band(d, wob, 0.2, aa) * dash * fadeH);
  dark = max(dark, perf * popping * band(d, snapR, 0.32 * fadeH + 0.06, aa) * fadeH);
  gl_FragColor = vec4(col * uA, dark * 0.9 * uA);
}`;

const COLORS = {
  strike: new THREE.Color(1.0, 0.78, 0.42).multiplyScalar(1.3),
  accent: new THREE.Color(1.0, 0.84, 0.5).multiplyScalar(1.5),
  hero: new THREE.Color(1.0, 0.9, 0.66).multiplyScalar(1.8),
  flip: new THREE.Color(0.66, 0.84, 1.0).multiplyScalar(1.3),
};
const KIND = { strike: 0, accent: 1, hero: 2, flip: 3 };
const RES = { miss: 0, good: 1, perfect: 2 };
const Z = new THREE.Vector3(0, 0, 1);

export function worldMarks(scene, { max = 8, size = 0.012 } = {}) {
  const geo = new THREE.PlaneGeometry(2, 2);
  const base = new THREE.ShaderMaterial({
    uniforms: { uClose: { value: 1 }, uA: { value: 1 }, uHit: { value: 0 }, uKind: { value: 0 }, uRing: { value: 1 }, uRes: { value: 2 }, uT: { value: 0 }, uCol: { value: new THREE.Color() } },
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const items = [];
  const group = new THREE.Group(); group.name = 'world-marks';
  for (let i = 0; i < max; i++) {
    const m = new THREE.Mesh(geo, base.clone());
    m.frustumCulled = false; m.renderOrder = 12; m.visible = false; m.userData.noEnv = true;
    group.add(m); items.push(m);
  }
  scene.add(group);
  return {
    group, items, RING_MAX,
    set(i, { pos, normal = null, close = 1, ring = 1, kind = 'strike', alpha = 1, hit = 0, result = 'perfect', size: s = size, t = 0 }) {
      const m = items[i]; if (!m) return;
      m.visible = alpha > 0.003;
      m.position.copy(pos);
      if (normal) m.quaternion.setFromUnitVectors(Z, normal);
      m.scale.setScalar(s * RING_MAX);
      const u = m.material.uniforms;
      u.uClose.value = Math.max(0, Math.min(1, close)); u.uA.value = alpha; u.uHit.value = hit; u.uKind.value = KIND[kind] ?? 0;
      u.uRing.value = ring; u.uRes.value = RES[result] ?? 2; u.uT.value = t;
      u.uCol.value.copy(COLORS[kind] || COLORS.strike);
    },
    hide(i) { if (items[i]) items[i].visible = false; },
    hideAll() { for (const m of items) m.visible = false; },
    dispose() { group.removeFromParent(); geo.dispose(); for (const m of items) m.material.dispose(); base.dispose(); },
  };
}

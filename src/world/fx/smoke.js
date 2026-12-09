// Soft smoke rising from the forge hood into the rafters. Points with a procedural wispy puff;
// position, size and alpha are pure functions of time (deterministic for shots).
// createSmoke({ origin, count, rise, spread }) -> Points; .userData.update(t, pixelRatio, fireLevel).
import * as THREE from 'three';
import { makeRng } from '../../core/rng.js';

const vert = /* glsl */`
  attribute vec4 seed; // x/z offset, phase, speed
  uniform float uTime, uRise, uSize, uPixelRatio;
  varying float vLife; varying float vSeed;
  void main() {
    float life = fract(uTime * 0.045 * seed.w + seed.z);
    vLife = life; vSeed = seed.z;
    vec3 p = position;
    p.x += seed.x * (1.0 + life * 1.6) + sin(uTime * 0.3 + seed.z * 30.0) * 0.25 * life;
    p.z += seed.y + life * 1.1;                 // drifts out into the room under the roof
    p.y += uRise * (1.0 - (1.0 - life) * (1.0 - life));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * (0.5 + life * 1.8) * uPixelRatio / -mv.z;
  }`;
const frag = /* glsl */`
  uniform float uTime, uFire;
  varying float vLife; varying float vSeed;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y); }
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    vec2 q = c * 3.0 + vSeed * 17.0;
    float wisp = n(q + vec2(0.0, uTime * 0.2)) * 0.6 + n(q * 2.3 - uTime * 0.1) * 0.4;
    float a = smoothstep(0.5, 0.1, d) * smoothstep(0.25, 0.75, wisp + 0.25 - d * 0.5);
    a *= smoothstep(0.0, 0.15, vLife) * (1.0 - vLife) * 0.32;
    vec3 lit = mix(vec3(0.9, 0.38, 0.12) * 0.55 * uFire, vec3(0.07, 0.05, 0.045), smoothstep(0.0, 0.6, vLife));
    gl_FragColor = vec4(lit * a, a);
  }`;

export function createSmoke({ origin = [0, 0, 0], count = 40, rise = 2.6, spread = 0.7, size = 900, seed = 21 } = {}) {
  const r = makeRng(seed);
  const pos = new Float32Array(count * 3), sd = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) sd.set([(r() - 0.5) * spread, (r() - 0.5) * 0.3, r(), 0.7 + r() * 0.6], i * 4);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(sd, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, rise / 2, 0.6), rise + 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { uTime: { value: 0 }, uRise: { value: rise }, uSize: { value: size }, uPixelRatio: { value: 1 }, uFire: { value: 1 } },
  });
  const pts = new THREE.Points(geo, mat);
  pts.position.set(...origin);
  pts.renderOrder = 5;
  pts.userData.update = (t, pr = 1, fire = 1) => { mat.uniforms.uTime.value = t; mat.uniforms.uPixelRatio.value = pr; mat.uniforms.uFire.value = fire; };
  return pts;
}

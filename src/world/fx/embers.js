// Floating embers: GPU points whose position is a pure function of time (deterministic for shots).
// createEmbers({ origin, count, spread, rise }) -> Points; call .userData.update(t) each frame.
import * as THREE from 'three';
import { makeRng } from '../../core/rng.js';

const vert = /* glsl */`
  attribute vec4 seed; // x,z offset, phase, speed
  uniform float uTime, uRise, uSize, uPixelRatio;
  varying float vLife;
  void main() {
    float life = fract(uTime * seed.w * 0.18 + seed.z);
    vLife = life;
    vec3 p = position;
    p.x += seed.x + sin(uTime * 1.3 + seed.z * 40.0) * 0.12 * life;
    p.z += seed.y + cos(uTime * 1.1 + seed.z * 23.0) * 0.12 * life;
    p.y += life * uRise;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPixelRatio * (1.0 - life * 0.6) / -mv.z;
  }`;
const frag = /* glsl */`
  uniform vec3 uColor;
  varying float vLife;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d) * smoothstep(0.0, 0.08, vLife) * (1.0 - vLife);
    gl_FragColor = vec4(uColor * a, a);
  }`;

export function createEmbers({ origin = [0, 0, 0], count = 120, spread = 0.6, rise = 2.4, size = 34, seed = 9, color = [8, 2.6, 0.6] } = {}) {
  const r = makeRng(seed);
  const pos = new Float32Array(count * 3);
  const sd = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    sd.set([(r() - 0.5) * spread, (r() - 0.5) * spread * 0.6, r(), 0.6 + r() * 0.9], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(sd, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, rise / 2, 0), rise + spread);
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uRise: { value: rise }, uSize: { value: size },
      uPixelRatio: { value: 1 }, uColor: { value: new THREE.Vector3(...color) },
    },
  });
  const pts = new THREE.Points(geo, mat);
  pts.position.set(...origin);
  pts.frustumCulled = true;
  pts.userData.update = (t, pixelRatio = 1) => { mat.uniforms.uTime.value = t; mat.uniforms.uPixelRatio.value = pixelRatio; };
  return pts;
}

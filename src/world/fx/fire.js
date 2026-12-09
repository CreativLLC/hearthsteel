// Forge flames: layered noise-driven flame sheets (back curtain, middle body, front tongues) at
// different depths so the fire has parallax and volume. Each sheet: domain-warped fbm scrolling up,
// a tongue field that thins with height, sway that grows with height, and an HDR black-body-ish
// ramp (deep red edges -> orange body -> yellow; near-white only in a small low core).
// Additive, depth-tested (the coal bed hides the sheet bases). Driven by the fire level
// (lighting.lights.fireLevel, 0..1.5; 0.8 = normal): taller, brighter, faster when hotter.
// Pure function of clock time (deterministic in shots).
import * as THREE from 'three';
import { lights } from '../lighting.js';

const vert = /* glsl */`
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const frag = /* glsl */`
  uniform float uTime, uSeed, uIntensity, uLevel, uAspect, uTongue;
  varying vec2 vUv;
  float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p) {
    vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h(i), h(i + vec2(1, 0)), u.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), u.x), u.y);
  }
  float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n(p); p = p * 2.07 + vec2(1.7, 9.2); a *= 0.5; } return s; }
  vec3 ramp(float T) {
    vec3 c0 = vec3(0.45, 0.035, 0.0), c1 = vec3(1.0, 0.16, 0.01), c2 = vec3(1.0, 0.3, 0.03), c3 = vec3(1.0, 0.5, 0.1), c4 = vec3(1.0, 0.8, 0.42);
    if (T < 0.3) return mix(c0 * 0.3, c0, T / 0.3);
    if (T < 0.55) return mix(c0, c1, (T - 0.3) / 0.25);
    if (T < 0.75) return mix(c1, c2, (T - 0.55) / 0.2);
    if (T < 0.9) return mix(c2, c3, (T - 0.75) / 0.15);
    return mix(c3, c4, (T - 0.9) / 0.1);
  }
  void main() {
    float L = clamp(uLevel, 0.0, 1.5);
    float t = uTime * (0.85 + 0.25 * L) + uSeed * 17.0;
    float H = 0.6 + 0.5 * min(L, 1.2);            // flame height share of the sheet
    float y = vUv.y / H;
    float x = (vUv.x - 0.5) * 2.0;
    // sway: low-frequency warp that grows with height
    vec2 qw = vec2(vUv.x * uAspect * 1.3 + uSeed * 3.0, vUv.y * 1.4 - t * 0.9);
    float w1 = n(qw) * 0.67 + n(qw * 2.1 + 3.7) * 0.33;
    float sway = (w1 - 0.5) * 0.7 * y + sin(t * 1.7 + uSeed * 5.0 + vUv.y * 3.0) * 0.06 * y;
    float xs = x + sway;
    // licking detail scrolling upward
    float nA = fbm(vec2(xs * uAspect * 1.9 + uSeed * 5.1, vUv.y * 3.0 - t * 2.4));
    float nB = n(vec2(xs * uAspect * 5.5 - uSeed * 2.0, vUv.y * 7.5 - t * 4.6));
    // separate tongues: periodic columns whose phase wanders
    float cols = 0.5 + 0.5 * cos((xs * uAspect * 2.6 + (nA - 0.5) * 2.2 + uSeed) * 3.14159);
    float side = 1.0 - smoothstep(0.45, 1.0, abs(xs));
    float body = max(1.0 - y, -0.6);
    float d = (body * 1.3 + (nA - 0.5) * 1.6 + (nB - 0.5) * 0.4 - 0.14) * side;
    d -= (1.0 - cols) * uTongue * 1.3 * smoothstep(0.05, 0.6, y);
    d *= smoothstep(0.0, 0.07, vUv.y) * smoothstep(1.0, 0.75, vUv.y) * smoothstep(1.0, 0.8, abs(x));
    d = clamp(d, 0.0, 1.0);
    float a = smoothstep(0.06, 0.32, d);
    // temperature: hot near the bed and in the dense middle, cooling with height
    float T = clamp(d * (1.18 - 0.55 * y) + 0.05 * (L - 0.8), 0.0, 1.0);
    float core = smoothstep(0.82, 1.0, T) * (1.0 - smoothstep(0.0, 0.35, y));
    vec3 col = ramp(T);
    float I = (0.24 + 1.45 * T * T + 1.0 * core) * uIntensity * (0.55 + 0.45 * L);
    gl_FragColor = vec4(col * I * a, 1.0);
  }`;

// Sheet layout (local to the fire origin = centre of the coal bed surface; +z toward the room):
// [x, z, width, height, yaw, intensity, tongue]
const SHEETS = [
  [0.0, -0.34, 1.38, 1.12, 0.0, 0.42, 0.5],   // back curtain, fills the arch
  [-0.08, -0.2, 1.2, 1.04, 0.18, 0.4, 0.65],
  [0.1, -0.06, 1.05, 0.82, -0.22, 0.42, 0.8],
  [-0.32, 0.08, 0.52, 0.66, 0.1, 0.5, 0.9],   // front tongues
  [0.28, 0.12, 0.5, 0.74, -0.12, 0.5, 0.9],
  [-0.02, 0.2, 0.42, 0.5, 0.05, 0.55, 0.6],
  [0.5, -0.12, 0.36, 0.48, -0.3, 0.45, 0.6],
  [-0.55, -0.1, 0.36, 0.44, 0.3, 0.45, 0.6],
];

export function createFire({ scale = 1, intensity = 1 } = {}) {
  const g = new THREE.Group(); g.name = 'fire';
  const mats = [];
  SHEETS.forEach(([x, z, w, hgt, yaw, k, tongue], i) => {
    const geo = new THREE.PlaneGeometry(w * scale, hgt * scale);
    geo.translate(0, hgt * scale / 2 - 0.05, 0);
    const m = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      uniforms: {
        uTime: { value: 0 }, uSeed: { value: i * 1.37 + 0.31 }, uIntensity: { value: k * intensity },
        uLevel: { value: 0.8 }, uAspect: { value: w / hgt }, uTongue: { value: tongue },
      },
    });
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x * scale, 0, z * scale);
    mesh.rotation.y = yaw;
    mesh.renderOrder = 3 + i;
    mesh.frustumCulled = false;
    m.userData.k = k * intensity;
    g.add(mesh); mats.push(m);
  });
  g.userData.update = (t) => {
    const L = lights.fireLevel ?? 0.8;
    const f = lights.fireFlicker ?? 1;
    for (const m of mats) {
      m.uniforms.uTime.value = t;
      m.uniforms.uLevel.value = L;
      m.uniforms.uIntensity.value = m.userData.k * (0.85 + 0.15 * f);
    }
  };
  g.userData.setIntensity = (v) => { for (const m of mats) m.userData.k = v; };
  return g;
}

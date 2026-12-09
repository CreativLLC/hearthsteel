// Dust motes: tiny points drifting in the room; each one tests the moon shadow map in the vertex
// shader, so motes only sparkle where they float inside a moonlight shaft. A faint warm glint
// near the forge keeps a few visible there too. Deterministic in time.
// createMotes({ min, max, count }) -> Points; .userData.update(t, pixelRatio, moonLight, fireLevel).
import * as THREE from 'three';
import { makeRng } from '../../core/rng.js';

const vert = /* glsl */`
  attribute vec4 seed;
  uniform float uTime, uSize, uPixelRatio, uMoonOn;
  uniform vec3 uMin, uMax, uForge;
  uniform highp sampler2DShadow uMoonShadow;
  uniform mat4 uMoonMatrix;
  varying float vMoon; varying float vWarm; varying float vNear;
  void main() {
    vec3 span = uMax - uMin;
    vec3 p = position;
    p.y = uMin.y + fract(seed.x + uTime * 0.004 * (seed.w - 0.5)) * span.y;
    p.x += sin(uTime * 0.13 + seed.y * 40.0) * 0.18;
    p.z += cos(uTime * 0.11 + seed.z * 40.0) * 0.18;
    vec4 sc = uMoonMatrix * vec4(p, 1.0);
    vec3 s = sc.xyz / sc.w;
    vMoon = uMoonOn > 0.5 ? texture(uMoonShadow, vec3(s.xy, s.z - 0.002)) : 0.0;
    vWarm = smoothstep(2.2, 0.4, length(p - uForge));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.6 + 0.4 * sin(uTime * 2.0 + seed.y * 50.0);
    gl_PointSize = uSize * (0.6 + seed.w * 0.8) * tw * uPixelRatio / -mv.z;
    vNear = smoothstep(0.9, 2.2, -mv.z); // look B: no blown-out blobs right in front of the lens (the hot star in the counter shot)
    if (vMoon + vWarm < 0.01) gl_PointSize = 0.0;
  }`;
const frag = /* glsl */`
  uniform vec3 uMoonColor, uWarmColor;
  varying float vMoon; varying float vWarm; varying float vNear;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4((uMoonColor * vMoon + uWarmColor * vWarm) * a * vNear, a * vNear);
  }`;

export function createMotes({ min = [-4.4, 0.1, -3.4], max = [4.4, 3.2, 3.4], count = 1400, size = 9, seed = 33 } = {}) {
  const r = makeRng(seed);
  const pos = new Float32Array(count * 3), sd = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    pos.set([min[0] + r() * (max[0] - min[0]), 0, min[2] + r() * (max[2] - min[2])], i * 3);
    sd.set([r(), r(), r(), r()], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(sd, 4));
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(...min), new THREE.Vector3(...max));
  geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 }, uSize: { value: size }, uPixelRatio: { value: 1 }, uMoonOn: { value: 0 },
      uMin: { value: new THREE.Vector3(...min) }, uMax: { value: new THREE.Vector3(...max) },
      uForge: { value: new THREE.Vector3(0.6, 1.3, -2.3) },
      uMoonShadow: { value: null }, uMoonMatrix: { value: new THREE.Matrix4() },
      uMoonColor: { value: new THREE.Color(0.9, 1.25, 2.2) }, uWarmColor: { value: new THREE.Color(2.2, 0.9, 0.3) },
    },
  });
  const pts = new THREE.Points(geo, mat);
  pts.userData.update = (t, pr, moon, fire = 1) => {
    const u = mat.uniforms;
    u.uTime.value = t; u.uPixelRatio.value = pr;
    const dt = moon?.shadow?.map?.depthTexture;
    if (moon?.castShadow && dt) { u.uMoonShadow.value = dt; u.uMoonMatrix.value.copy(moon.shadow.matrix); u.uMoonOn.value = 1; } else u.uMoonOn.value = 0;
    u.uWarmColor.value.setRGB(2.2, 0.9, 0.3).multiplyScalar(0.6 * fire);
  };
  return pts;
}

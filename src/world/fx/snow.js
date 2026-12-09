// Falling snow outside (box volume), plus a low gust that blows a few flakes in over the door sill.
// Positions are pure functions of time (deterministic for shots).
import * as THREE from 'three';
import { makeRng } from '../../core/rng.js';

const vert = /* glsl */`
  attribute vec3 seed; // phase, drift, size
  uniform float uTime, uHeight, uPixelRatio;
  varying float vA;
  void main() {
    vec3 p = position;
    float fall = fract(seed.x + uTime * 0.09 * (0.7 + seed.y));
    p.y = uHeight * (1.0 - fall);
    p.x += sin(uTime * 0.7 + seed.x * 31.0) * 0.25 - fall * 0.8;
    p.z += cos(uTime * 0.5 + seed.x * 17.0) * 0.25;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (11.0 + seed.z * 20.0) * uPixelRatio / -mv.z;
    vA = smoothstep(0.0, 0.06, fall) * smoothstep(1.0, 0.94, fall) * smoothstep(40.0, 4.0, -mv.z);
  }`;
const frag = /* glsl */`
  uniform vec3 uColor;
  varying float vA;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.1, d) * 0.85 * vA;
    gl_FragColor = vec4(uColor * a, a);
  }`;

export function createSnow({ min = [4.75, 0, -13], max = [16.8, 8, 14], count = 2500, seed = 4, color = [0.9, 1.0, 1.35] } = {}) {
  const r = makeRng(seed);
  count = Math.round(count * 2.4); // the volume covers the whole view through the door
  const pos = new Float32Array(count * 3), sd = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos.set([min[0] + r() * (max[0] - min[0]), 0, min[2] + r() * (max[2] - min[2])], i * 3);
    sd.set([r(), r(), r()], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(sd, 3));
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(min[0] - 1, 0, min[2]), new THREE.Vector3(max[0], max[1], max[2]));
  geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uHeight: { value: max[1] }, uPixelRatio: { value: 1 }, uColor: { value: new THREE.Vector3(...color) } },
  });
  const pts = new THREE.Points(geo, mat);
  pts.name = 'snow';   // world/night-look.js thins it per night (draw range only)
  pts.userData.update = (t, pixelRatio = 1) => { mat.uniforms.uTime.value = t; mat.uniforms.uPixelRatio.value = pixelRatio; };
  return pts;
}

// Gust: flakes skimming low over the sill into the room along `dir`, fading as they travel.
const gustVert = /* glsl */`
  attribute vec4 seed;
  uniform float uTime, uPixelRatio, uLen;
  uniform vec3 uDir;
  varying float vA;
  void main() {
    float life = fract(seed.x + uTime * (0.22 + seed.y * 0.2));
    vec3 p = position + uDir * life * uLen;
    p.y += sin(life * 3.14159) * 0.25 * seed.z + sin(uTime * 3.0 + seed.w * 20.0) * 0.03;
    p.z += sin(uTime * 1.7 + seed.w * 11.0) * 0.12 * life;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (4.0 + seed.z * 6.0) * uPixelRatio / -mv.z;
    vA = smoothstep(0.0, 0.1, life) * (1.0 - life);
  }`;

export function createGust({ origin = [5.6, 0.05, 0.1], dir = [-1, 0, 0], len = 2.2, width = 1.3, height = 0.5, count = 160, seed = 8, color = [0.8, 0.92, 1.2] } = {}) {
  const r = makeRng(seed);
  const pos = new Float32Array(count * 3), sd = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    pos.set([origin[0], origin[1] + r() * height, origin[2] + (r() - 0.5) * width], i * 3);
    sd.set([r(), r(), r(), r()], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(sd, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(origin[0] + dir[0] * len / 2, 0.4, origin[2]), len + 1);
  const mat = new THREE.ShaderMaterial({
    vertexShader: gustVert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uLen: { value: len }, uDir: { value: new THREE.Vector3(...dir) }, uColor: { value: new THREE.Vector3(...color) } },
  });
  const pts = new THREE.Points(geo, mat);
  pts.userData.update = (t, pr = 1) => { mat.uniforms.uTime.value = t; mat.uniforms.uPixelRatio.value = pr; };
  return pts;
}

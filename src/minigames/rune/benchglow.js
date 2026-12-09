// The rune bench glow in the chosen element's colour (enchant step): one additive disc lying on the
// slab over the carved rune circle. Soft pool of light, the two carved rings lit with a slow comet of
// light running round them, faint rotating spokes between the rings and a breathing shimmer. No lights
// (adding one at runtime recompiles every material); it also tints the station's carved-ring material.
//   const bg = benchGlow(scene, element, centre (world Vector3))   bg.set(level 0..1, t)   bg.dispose()
//   ELEMENT_GLOW[element] = rgb
import * as THREE from 'three';

export const ELEMENT_GLOW = { frost: [0.62, 0.86, 1.0], fire: [1.0, 0.46, 0.12], lightning: [0.82, 0.74, 1.0] };
const R = 0.21;   // disc radius (m); carved rings at 0.075 and 0.12 m (rune-bench station)

const VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FRAG = /* glsl */`
uniform vec3 uCol; uniform float uI, uT, uEl;
varying vec2 vUv;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p), a = atan(p.y, p.x);
  float r1 = ${(0.12 / R).toFixed(4)}, r2 = ${(0.075 / R).toFixed(4)};
  float pool = exp(-r * r * 5.0) * 0.32 + exp(-r * r * 22.0) * 0.18;
  float rings = exp(-(((r - r1) / 0.04) * ((r - r1) / 0.04))) + 0.8 * exp(-(((r - r2) / 0.035) * ((r - r2) / 0.035)));
  float halo = exp(-(((r - r1) / 0.16) * ((r - r1) / 0.16))) * 0.22;
  float band = smoothstep(r2 + 0.02, r2 + 0.08, r) * (1.0 - smoothstep(r1 - 0.08, r1 - 0.02, r));
  float spokes = pow(0.5 + 0.5 * cos(a * 8.0 + uT * 0.35), 7.0) * band;
  float comet = pow(0.5 + 0.5 * cos(a - uT * 1.3), 14.0) + 0.6 * pow(0.5 + 0.5 * cos(a * 1.0 + uT * 0.9 + 2.1), 18.0);
  // element character: frost = slow breathing, fire = flicker, lightning = sharp crackle
  float flick = uEl < 0.5 ? 0.9 + 0.1 * sin(uT * 1.7)
              : uEl < 1.5 ? 0.82 + 0.1 * sin(uT * 11.0 + r * 9.0) + 0.08 * sin(uT * 23.0 + a * 3.0)
              : 0.85 + 0.35 * step(0.93, fract(sin(floor(uT * 14.0) * 91.7 + a * 2.0) * 437.5));
  float shimmer = 0.85 + 0.15 * sin(a * 23.0 + r * 40.0 - uT * 2.0);
  float lum = (pool + halo + rings * (0.75 + 1.2 * comet) * shimmer + spokes * 0.3) * flick;
  lum *= 1.0 - smoothstep(0.82, 1.0, r);
  vec3 core = mix(uCol, vec3(1.0), 0.35 * rings);   // the lit rings run a little whiter
  gl_FragColor = vec4(core * lum * uI, 1.0);
}`;

export function benchGlowMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color() }, uI: { value: 0 }, uT: { value: 0 }, uEl: { value: 0 } },
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

export function benchGlow(scene, element, centre) {
  const col = ELEMENT_GLOW[element] || ELEMENT_GLOW.frost;
  const mat = benchGlowMaterial();
  mat.uniforms.uCol.value.setRGB(...col);
  mat.uniforms.uEl.value = element === 'fire' ? 1 : element === 'lightning' ? 2 : 0;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R).rotateX(-Math.PI / 2), mat);
  mesh.position.copy(centre); mesh.position.y += 0.0012;
  mesh.renderOrder = 6; mesh.userData.noEnv = true; mesh.name = 'rune-bench-glow';
  scene.add(mesh);
  // the carved rings take the element colour too (material colour only: no recompile)
  scene.traverse((o) => { if (o.isMesh && o.material?.name === 'runeCircle') o.material.emissive.setRGB(...col); });
  return {
    mesh,
    set(level, t) { mat.uniforms.uI.value = 0.18 + 1.5 * level; mat.uniforms.uT.value = t; },
    dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); mat.dispose(); },
  };
}

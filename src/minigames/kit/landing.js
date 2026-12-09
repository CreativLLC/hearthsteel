// Hammer landing indicator (forge step): WHERE the hammer will land right now. A thin soft line drops
// from the hammer face to the steel, and a small diamond lies on the blade at the strike point. The
// approach ring is "when", this is "where": a diamond (not a ring), cool pale ink with a dark outline so
// it reads on white-hot steel and on the dark anvil. Brighter + gold when inside the target marker.
//   const ld = landingMark(scene, { size: 0.0085 })
//   ld.set({ from (hammer face, world), to (strike point, world), normal, inside 0..1, alpha 0..1, t })
//   ld.hide(); ld.dispose()
// Two meshes, one shader program (prewarmed in kit/prewarm.js through landingPrewarm()).
import * as THREE from 'three';

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// uMode 0 = line (uv.x across 0..1, uv.y from the hammer 0 to the steel 1), 1 = diamond mark
const FRAG = /* glsl */`
uniform float uMode, uA, uIn, uT;
varying vec2 vUv;
void main() {
  vec3 cool = vec3(0.78, 0.92, 1.25), gold = vec3(1.6, 1.25, 0.55);
  vec3 col = mix(cool, gold, uIn);
  float core, dark;
  if (uMode < 0.5) {
    float x = abs(vUv.x * 2.0 - 1.0);
    float aa = max(fwidth(x) * 1.2, 0.04);
    core = 1.0 - smoothstep(0.22 - aa, 0.22 + aa, x);
    dark = 1.0 - smoothstep(0.85 - aa, 0.85 + aa, x);
    // soft: fades in from the hammer, small travelling dashes toward the steel
    float along = smoothstep(0.0, 0.35, vUv.y) * (0.75 + 0.25 * smoothstep(0.3, 0.7, fract(vUv.y * 7.0 - uT * 1.6)));
    core *= along; dark *= along * 0.85;
  } else {
    vec2 q = vUv * 2.0 - 1.0;
    float d = abs(q.x) + abs(q.y);                       // diamond distance
    float aa = max(fwidth(d) * 1.0, 0.02);
    float r = 0.62 + 0.05 * sin(uT * 6.0) * (1.0 - uIn);
    float ring = 1.0 - smoothstep(0.08 - aa, 0.08 + aa, abs(d - r));
    float dotc = 1.0 - smoothstep(0.16 - aa, 0.16 + aa, d);
    // four short ticks pointing in (a sight), so it never reads as the round timing ring
    float tick = (1.0 - smoothstep(0.05 - aa, 0.05 + aa, min(abs(q.x), abs(q.y)))) * step(0.78, d) * (1.0 - step(0.98, d));
    core = max(max(ring, dotc), tick);
    dark = max(1.0 - smoothstep(0.3 - aa, 0.3 + aa, abs(d - r)), max(1.0 - smoothstep(0.34, 0.4, d), step(0.7, d) * (1.0 - step(1.0, d)) * (1.0 - smoothstep(0.12, 0.16, min(abs(q.x), abs(q.y))))));
  }
  float a = uA * max(dark * 0.8, core);
  vec3 c = col * core * (1.0 + 0.6 * uIn) * uA;
  gl_FragColor = vec4(c, a);                              // premultiplied
}`;

function material(mode) {
  return new THREE.ShaderMaterial({
    name: 'hs-landing', vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uMode: { value: mode }, uA: { value: 0 }, uIn: { value: 0 }, uT: { value: 0 } },
    transparent: true, depthWrite: false, depthTest: false, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
}
export function landingPrewarm() { return [material(0), material(1)]; }

export function landingMark(scene, { size = 0.0105, width = 0.003 } = {}) {
  const lineGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(12);
  lineGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  lineGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
  lineGeo.setIndex([0, 2, 1, 1, 2, 3]);
  const line = new THREE.Mesh(lineGeo, material(0));
  const mark = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material(1));
  for (const m of [line, mark]) { m.frustumCulled = false; m.renderOrder = 12; m.userData.noEnv = true; m.visible = false; scene.add(m); }
  const cam = new THREE.Vector3(), d = new THREE.Vector3(), side = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let inS = 0;
  const api = {
    set({ from, to, normal = up, inside = 0, alpha = 1, t = 0, camera = null }) {
      inS += (inside - inS) * 0.35;
      for (const m of [line, mark]) { const U = m.material.uniforms; U.uA.value = alpha; U.uIn.value = inS; U.uT.value = t; }
      // diamond on the surface
      mark.visible = alpha > 0.01;
      mark.position.copy(to).addScaledVector(normal, 0.0015);
      mark.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.copy(normal).normalize());
      mark.scale.setScalar(size * 2 * (1 + 0.25 * inS));
      // camera-facing ribbon from the face down to the mark
      const L = from ? d.copy(to).sub(from).length() : 0;
      line.visible = alpha > 0.01 && L > 0.012;
      if (!line.visible) return api;
      d.divideScalar(L);
      if (camera) cam.copy(camera.position); else cam.set(0, 1.6, 2);
      side.copy(cam).sub(from).cross(d).normalize().multiplyScalar(width * 0.5 * (1 + 0.4 * inS));
      const end = n.copy(to).addScaledVector(d, -size * 0.9);   // stop at the diamond's rim
      const P = [from.x - side.x, from.y - side.y, from.z - side.z, from.x + side.x, from.y + side.y, from.z + side.z,
        end.x - side.x, end.y - side.y, end.z - side.z, end.x + side.x, end.y + side.y, end.z + side.z];
      pos.set(P); lineGeo.attributes.position.needsUpdate = true;
      return api;
    },
    hide() { line.visible = mark.visible = false; },
    dispose() { for (const m of [line, mark]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } },
  };
  return api;
}

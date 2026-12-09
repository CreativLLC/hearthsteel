// Element look on a finished weapon at rest (cheap: one Points + one LineSegments draw call).
//   frost: faint cold mist sinking off the blade (the rime itself is in the blade shader)
//   fire: ember motes drifting up + a faint heat-wobble veil of motes over the edge
//   lightning: small arcs crawling along the edge now and then, with a few sparks
//   const fx = createElementFx(element, edge, { seed })   edge: [{ p: Vector3, n: Vector3 }] samples (weapon frame)
//   fx.object (add to the weapon root)  fx.strength (0..1+; 0 hides)  fx.update(dt, t, root)  fx.dispose()
// Hooks for the reveal / test cut: fx.burst(k) (a short surge), fx.strength.
import * as THREE from 'three';
import { makeRng } from '../core/rng.js';

const N = 72, NARC = 3, ASEG = 9;
let PMAT = null, LMAT = null;
function pointMat() {
  if (PMAT) return PMAT;
  PMAT = new THREE.ShaderMaterial({
    uniforms: { uPx: { value: 700 } },
    vertexShader: /* glsl */`attribute vec4 aCol; attribute float aSize; varying vec4 vCol;
      uniform float uPx;
      void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSize * uPx / max(0.05, -mv.z), 0.0, 64.0); }`,
    fragmentShader: /* glsl */`varying vec4 vCol;
      void main(){ vec2 c = gl_PointCoord - 0.5; float d = dot(c, c) * 4.0; float a = exp(-d * 3.0) * (1.0 - d);
        if (a <= 0.003) discard; gl_FragColor = vec4(vCol.rgb * vCol.a * a, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  PMAT.name = 'weapon-fx-points';
  return PMAT;
}
function lineMat() {
  if (LMAT) return LMAT;
  LMAT = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  LMAT.name = 'weapon-fx-arcs';
  return LMAT;
}
export function fxMaterials() { return [pointMat(), lineMat()]; }

export function createElementFx(element, edge, { seed = 1 } = {}) {
  const r = makeRng(seed);
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 4), size = new Float32Array(N);
  const vel = new Float32Array(N * 3), age = new Float32Array(N), life = new Float32Array(N);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const pts = new THREE.Points(g, pointMat()); pts.frustumCulled = false; pts.renderOrder = 9; pts.userData.noEnv = true; pts.name = `weapon-fx-${element}`;
  const object = new THREE.Group(); object.add(pts); object.name = 'weapon-element-fx';
  // arcs (lightning only)
  let arcs = null, apos = null, acol = null;
  if (element === 'lightning') {
    apos = new Float32Array(NARC * ASEG * 2 * 3); acol = new Float32Array(NARC * ASEG * 2 * 3);
    const ag = new THREE.BufferGeometry();
    ag.setAttribute('position', new THREE.BufferAttribute(apos, 3)); ag.setAttribute('color', new THREE.BufferAttribute(acol, 3));
    arcs = new THREE.LineSegments(ag, lineMat()); arcs.frustumCulled = false; arcs.renderOrder = 10; arcs.userData.noEnv = true;
    object.add(arcs);
  }
  const C = { frost: [0.6, 0.82, 1.0], fire: [1.0, 0.42, 0.1], lightning: [0.78, 0.72, 1.0] }[element] || [1, 1, 1];
  const down = new THREE.Vector3(), q = new THREE.Quaternion(), tmp = new THREE.Vector3();
  const E = edge.length ? edge : [{ p: new THREE.Vector3(), n: new THREE.Vector3(1, 0, 0) }];
  function spawn(i) {
    const e = E[Math.floor(r() * E.length)];
    pos[i * 3] = e.p.x + (r() - 0.5) * 0.01; pos[i * 3 + 1] = e.p.y + (r() - 0.5) * 0.01; pos[i * 3 + 2] = e.p.z + (r() - 0.5) * 0.01;
    const sp = element === 'fire' ? 0.05 : element === 'frost' ? 0.015 : 0.25;
    vel[i * 3] = e.n.x * sp + (r() - 0.5) * sp; vel[i * 3 + 1] = e.n.y * sp + (r() - 0.5) * sp; vel[i * 3 + 2] = e.n.z * sp + (r() - 0.5) * sp;
    age[i] = 0; life[i] = element === 'fire' ? 0.9 + r() * 1.3 : element === 'frost' ? 1.6 + r() * 1.8 : 0.15 + r() * 0.2;
    size[i] = element === 'frost' ? 0.016 + r() * 0.016 : element === 'fire' ? 0.0028 + r() * 0.003 : 0.002 + r() * 0.0018;
  }
  for (let i = 0; i < N; i++) { spawn(i); age[i] = r() * life[i]; }
  let arcT = 0.4 + r(), arcOn = 0, arcRegen = 0, surge = 0;
  const api = {
    object, strength: 1,
    burst(k = 1) { surge = Math.max(surge, k); if (arcs) { arcOn = 0.3; arcRegen = 0; } },
    update(dt, t, root) {
      dt = Math.min(dt, 0.05);
      const S = api.strength * (1 + surge * 2);
      surge = Math.max(0, surge - dt * 1.5);
      object.visible = S > 0.01;
      if (!object.visible) return;
      pointMat().uniforms.uPx.value = (window.innerHeight || 720) * 0.5 * Math.min(2, window.devicePixelRatio || 1) * 1.2;
      // gravity / buoyancy in the weapon frame
      root.updateMatrixWorld(); root.getWorldQuaternion(q).invert();
      down.set(0, -1, 0).applyQuaternion(q);
      const acc = element === 'fire' ? -0.35 : element === 'frost' ? 0.05 : 0;   // embers rise, mist sinks slowly
      const sc = root.getWorldScale(tmp).x || 1;
      const nActive = Math.min(N, Math.round(N * Math.min(1, 0.35 + 0.65 * S)));
      for (let i = 0; i < N; i++) {
        age[i] += dt;
        if (age[i] > life[i]) { if (i < nActive) spawn(i); else { col[i * 4 + 3] = 0; continue; } }
        const k = i * 3, drag = element === 'frost' ? 0.6 : 0.2;
        vel[k] += down.x * acc * dt / sc; vel[k + 1] += down.y * acc * dt / sc; vel[k + 2] += down.z * acc * dt / sc;
        if (element === 'fire') { vel[k] += Math.sin(t * 3 + i) * 0.03 * dt; vel[k + 2] += Math.cos(t * 2.3 + i * 1.7) * 0.03 * dt; }
        vel[k] *= 1 - drag * dt; vel[k + 1] *= 1 - drag * dt; vel[k + 2] *= 1 - drag * dt;
        pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
        const a = age[i] / life[i], fade = Math.sin(Math.PI * Math.min(1, a));
        let I;
        if (element === 'frost') { I = 0.1 * fade; size[i] += dt * 0.012; }   // look A: thin cold mist
        else if (element === 'fire') I = 2.4 * fade * (0.6 + 0.4 * Math.sin(t * 17 + i * 3.1));
        else I = 3.5 * (1 - a);
        col[i * 4] = C[0]; col[i * 4 + 1] = C[1]; col[i * 4 + 2] = C[2]; col[i * 4 + 3] = I * Math.min(1.5, S);
        if (element === 'fire' && a > 0.5) { col[i * 4 + 1] *= 0.6; col[i * 4 + 2] *= 0.4; }
      }
      g.attributes.position.needsUpdate = true; g.attributes.aCol.needsUpdate = true; g.attributes.aSize.needsUpdate = true;
      if (arcs) {
        arcT -= dt * (0.6 + S);
        if (arcT <= 0) { arcOn = 0.22 + r() * 0.2; arcT = 0.7 + r() * 1.8; }
        arcOn = Math.max(0, arcOn - dt); arcRegen -= dt;
        if (arcRegen <= 0) {
          arcRegen = 0.045;
          for (let a = 0; a < NARC; a++) {
            const on = arcOn > 0 && (a === 0 || S > 0.6 || r() < 0.4);
            const i0 = Math.floor(r() * E.length), span = 2 + Math.floor(r() * 5), i1 = Math.min(E.length - 1, i0 + span);
            const A = E[i0], B = E[i1];
            let px = A.p.x, py = A.p.y, pz = A.p.z;
            for (let s = 0; s < ASEG; s++) {
              const f = (s + 1) / ASEG, j = s === ASEG - 1 ? 0 : 0.006;
              const nx = A.p.x + (B.p.x - A.p.x) * f + A.n.x * (0.004 + r() * 0.01) * Math.sin(Math.PI * f) + (r() - 0.5) * j;
              const ny = A.p.y + (B.p.y - A.p.y) * f + A.n.y * (0.004 + r() * 0.01) * Math.sin(Math.PI * f) + (r() - 0.5) * j;
              const nz = A.p.z + (B.p.z - A.p.z) * f + A.n.z * (0.004 + r() * 0.01) * Math.sin(Math.PI * f) + (r() - 0.5) * j;
              const o = (a * ASEG + s) * 6;
              apos[o] = px; apos[o + 1] = py; apos[o + 2] = pz; apos[o + 3] = nx; apos[o + 4] = ny; apos[o + 5] = nz;
              const I = on ? 3.2 * Math.min(1.5, S) : 0;
              for (let c = 0; c < 6; c += 3) { acol[o + c] = C[0] * I; acol[o + c + 1] = C[1] * I; acol[o + c + 2] = C[2] * I; }
              px = nx; py = ny; pz = nz;
            }
            if (on) for (let k = 0; k < 3; k++) { const i = (a * 3 + k + Math.floor(t * 60)) % N; age[i] = 0; life[i] = 0.2; pos[i * 3] = px; pos[i * 3 + 1] = py; pos[i * 3 + 2] = pz; }
          }
          arcs.geometry.attributes.position.needsUpdate = true; arcs.geometry.attributes.color.needsUpdate = true;
        }
      }
    },
    dispose() { g.dispose(); arcs?.geometry.dispose(); object.removeFromParent(); },
  };
  return api;
}

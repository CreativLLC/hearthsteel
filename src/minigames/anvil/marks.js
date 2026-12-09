// World-space guides for the anvil minigames (own meshes on the workpiece, no workpiece edits):
//   ghostOutline(v, shape)      faint golden outline of the finished blade, lying on the anvil face
//                               around the bar (the hot steel grows into it; hidden where it is covered)
//                               .set({ intensity, flash, t })  .dispose()
//   guideLine(v, u0, u1)        thin pale line down the blade's midline (fuller guide)  .set({ a, t })
//   grooveOverlay(v)            the fuller groove as cut so far, written into the workpiece
//                               (wp.setFullerProfile): wanders with each blow's sideways offset.
//                               .rebuild(cuts, band)  .set({ glint, glintI })  .dispose()
import * as THREE from 'three';
import { section } from '../../workpiece/shape.js';

// ribbon along a polyline (local points, Y up): width w, attribute aS (0..1 along), aX (-1..1 across)
function ribbon(pts, w, closed = false) {
  const n = pts.length, pos = new Float32Array(n * 2 * 3), aS = new Float32Array(n * 2), aX = new Float32Array(n * 2), idx = [];
  let len = 0; const acc = [0];
  for (let i = 1; i < n; i++) { len += pts[i].distanceTo(pts[i - 1]); acc.push(len); }
  const d = new THREE.Vector3(), nn = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    if (closed && (i === 0 || i === n - 1)) d.subVectors(pts[1], pts[n - 2]); else d.subVectors(b, a);
    d.y = 0; d.normalize();
    nn.set(-d.z, 0, d.x);
    for (let s = 0; s < 2; s++) {
      const k = i * 2 + s, sg = s ? 1 : -1;
      pos[k * 3] = pts[i].x + nn.x * w * 0.5 * sg; pos[k * 3 + 1] = pts[i].y; pos[k * 3 + 2] = pts[i].z + nn.z * w * 0.5 * sg;
      aS[k] = acc[i] / Math.max(1e-6, len); aX[k] = sg;
    }
    if (i < n - 1) { const a0 = i * 2, b0 = a0 + 2; idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
  g.setAttribute('aX', new THREE.BufferAttribute(aX, 1));
  g.setIndex(idx);
  return g;
}

const RIB_V = /* glsl */`
attribute float aS; attribute float aX; varying float vS; varying float vX;
void main() { vS = aS; vX = aX; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

export function ghostOutline(v, shape) {
  const full = { ...shape, drawOut: 1, point: 1, bevel: 1, straightness: 1, symmetry: 1 };
  const N = 90, sec = {}, L = [], R = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N; section(full, s, sec);
    const hw = Math.max(0.0004, sec.hw) + 0.0016;
    L.push(new THREE.Vector3(sec.x, 0.0009, sec.oz + hw)); R.push(new THREE.Vector3(sec.x, 0.0009, sec.oz - hw));
  }
  const pts = [...L, ...R.reverse(), L[0].clone()];
  const geo = ribbon(pts, 0.0032, true);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uI: { value: 0.55 }, uFlash: { value: 0 }, uT: { value: 0 }, uCol: { value: new THREE.Color(1.0, 0.72, 0.34) } },
    vertexShader: RIB_V,
    fragmentShader: /* glsl */`
      uniform float uI, uFlash, uT; uniform vec3 uCol; varying float vS; varying float vX;
      void main() {
        float edge = 1.0 - smoothstep(0.35, 1.0, abs(vX));
        float dash = 0.65 + 0.35 * smoothstep(0.2, 0.8, 0.5 + 0.5 * sin(vS * 220.0));
        float sweep = pow(0.5 + 0.5 * sin(vS * 6.2832 * 2.0 - uT * 1.6), 12.0);
        float I = uI * dash * (1.0 + 1.2 * sweep) + uFlash * 3.0;
        gl_FragColor = vec4(uCol * I * edge, 1.0);
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'ghost-outline'; mesh.renderOrder = 11; mesh.frustumCulled = false; mesh.userData.noEnv = true;
  v.group.add(mesh);
  return {
    mesh,
    set({ intensity, flash, t } = {}) { const u = mat.uniforms; if (intensity != null) u.uI.value = intensity; if (flash != null) u.uFlash.value = flash; if (t != null) u.uT.value = t; mesh.visible = u.uI.value + u.uFlash.value > 0.005; },
    dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); },
  };
}

// local point on the top face centre line at u (+ across offset in m), in the frame of `obj`
const _w = new THREE.Vector3();
function topLocal(v, u, across, obj, out, lift = 0.0006) {
  v.pointAt(u, _w);
  const a = new THREE.Vector3(0, 0, 1).transformDirection(v.group.matrixWorld);
  _w.addScaledVector(a, across); _w.y += lift;
  obj.updateMatrixWorld(true);
  return obj.worldToLocal(out.copy(_w));
}

export function guideLine(v, u0, u1) {
  const pts = [];
  for (let i = 0; i <= 40; i++) pts.push(topLocal(v, u0 + (u1 - u0) * i / 40, 0, v.group, new THREE.Vector3(), 0.0007));
  const geo = ribbon(pts, 0.0032);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uA: { value: 1 }, uT: { value: 0 }, uK: { value: 0 } },
    vertexShader: RIB_V,
    fragmentShader: /* glsl */`
      uniform float uA, uT, uK; varying float vS; varying float vX;
      void main() {
        // bright dashed core inside a dark outline: reads on white-hot steel and on dull red alike
        float core = 1.0 - smoothstep(0.22, 0.42, abs(vX));
        float back = 1.0 - smoothstep(0.75, 1.0, abs(vX));
        float dash = step(0.42, fract(vS * 34.0 - uT * 0.8));
        float done = step(vS, uK);
        vec3 c = mix(vec3(1.0, 0.92, 0.7) * 0.9, vec3(0.6, 0.5, 0.35) * 0.25, done);
        float a = core * uA * mix(0.3 + 0.7 * dash, 0.35, done);
        gl_FragColor = vec4(c * a, max(a, back * uA * mix(0.6, 0.25, done)));
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'fuller-guide'; mesh.renderOrder = 11; mesh.frustumCulled = false;
  v.group.add(mesh);
  return {
    mesh,
    set({ a, t, k } = {}) { const u = mat.uniforms; if (a != null) u.uA.value = a; if (t != null) u.uT.value = t; if (k != null) u.uK.value = k; mesh.visible = u.uA.value > 0.01; },
    dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); },
  };
}

export function grooveOverlay(v, { u0, u1, segs = 48 } = {}) {
  // adapter: the groove is carved into the workpiece itself (wp.setFullerProfile: geometry + satin),
  // following each blow's sideways offset; it flips with the blade and stays after the step
  const n = segs + 1;
  const api = {
    mesh: v.mesh,
    // cuts: [{ u (whole-length), off (-1..1 of band), depth 0..1 }], band = allowed half wander (fraction of half width)
    rebuild(cuts, band = 0.42) {
      const sp = cuts.length > 1 ? Math.abs(cuts[1].u - cuts[0].u) : (u1 - u0) / 6;
      const off = new Array(n), depth = new Array(n);
      for (let i = 0; i < n; i++) {
        const u = u0 + (u1 - u0) * i / segs;
        let d = 0, wsum = 0, osum = 0;
        for (const c of cuts) {
          const x = (u - c.u) / (sp * 0.75);
          const f = Math.exp(-x * x * 1.4);
          d = Math.max(d, c.depth * f);
          const w = Math.exp(-x * x * 2) + 1e-4; wsum += w; osum += w * c.off;
        }
        off[i] = (cuts.length ? osum / wsum : 0) * band; depth[i] = d;
      }
      v.setFullerProfile({ u0, u1, off, depth });
    },
    set({ glint, glintI } = {}) {
      const f = {};
      if (glint != null) f.glintU = u0 + (u1 - u0) * glint;
      if (glintI != null) f.glintI = glintI;
      if (Object.keys(f).length) v.setFinish(f);
    },
    dispose() {},
  };
  return api;
}

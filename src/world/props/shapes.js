// Prop geometry kit (Part E). Builds on D's shared helpers in ../arch/shapes.js
// (bevelBox, hewnBeam, roundedStone, voussoirArch, plankPanel, chainLinks, mergeStatic, noise3).
// UVs are in METERS everywhere (materials use repeat = 1 / worldSize).
//
//   kit()                     collector of static parts -> kit.build(name) = one mesh per material
//     k.add(geo, mat, {pos, rot, scale})   (geo is cloned; uv projected in meters unless geo.userData.uvM)
//     k.at({pos, rot, scale}, fn)          nested transform for sub-assemblies
//   bb(w,h,d,opts)            bevelBox with meter UVs (tagged)
//   lathe(profile, seg)       profile [[r, y], ...] -> LatheGeometry with meter UVs
//   rock(r, rng, opts)        lumpy rock / coal / ore chunk
//   tube(points, r, seg)      tube along a CatmullRom curve (rope, wire, chain bar)
//   boxUV(geo)                project meter UVs by dominant normal axis
//   jitter(geo, amp, freq, seed)  smooth positional displacement (crack-free: by position)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bevelBox, mergeStatic, noise3 } from '../arch/shapes.js';

export { noise3 };

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export function mat4({ pos = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) {
  _e.set(rot[0], rot[1], rot[2], rot[3] || 'XYZ'); _q.setFromEuler(_e);
  const s = Array.isArray(scale) ? scale : [scale, scale, scale];
  return new THREE.Matrix4().compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(s[0], s[1], s[2]));
}

export function boxUV(g) {
  const P = g.attributes.position, N = g.attributes.normal;
  const uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)), nz = Math.abs(N.getZ(i));
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (ny >= nx && ny >= nz) { uv[i * 2] = x; uv[i * 2 + 1] = z; }
    else if (nx >= nz) { uv[i * 2] = z; uv[i * 2 + 1] = y; }
    else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

export function tagUV(g) { g.userData.uvM = true; return g; }
export function bb(w, h, d, opts = {}) { return tagUV(bevelBox(w, h, d, opts)); }

// Kit: collect parts with nested transforms, then merge per material.
export function kit() {
  const parts = [];
  const stack = [new THREE.Matrix4()];
  const k = {
    parts,
    add(geo, mat, tr = {}) {
      const m = stack[stack.length - 1].clone().multiply(tr.isMatrix4 ? tr : mat4(tr));
      const g = geo.clone();
      g.applyMatrix4(m);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!geo.userData.uvM) boxUV(g);
      parts.push({ geo: g, mat });
      return k;
    },
    at(tr, fn) {
      stack.push(stack[stack.length - 1].clone().multiply(tr.isMatrix4 ? tr : mat4(tr)));
      fn(k);
      stack.pop();
      return k;
    },
    build(name = 'props', opts = {}) {
      const g = mergeStatic(parts, { name, ...opts });
      for (const p of parts) p.geo.dispose();
      parts.length = 0;
      return g;
    },
  };
  return k;
}

// Lathe around Y. profile: [[radius, y], ...] bottom to top. Meter UVs: u = arc length, v = y.
export function lathe(profile, seg = 24, { phi = 0, len = Math.PI * 2 } = {}) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y));
  const g = new THREE.LatheGeometry(pts, seg, phi, len);
  const P = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), y = P.getY(i);
    const r = Math.hypot(x, z);
    uv.setXY(i, Math.atan2(z, x) * Math.max(r, 0.05), y);
  }
  g.computeVertexNormals();
  return tagUV(g);
}

// Smooth position-based displacement (same position -> same offset, so seams stay closed).
export function jitter(g, amp = 0.01, freq = 6, seed = 0, { alongNormal = false } = {}) {
  const P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (alongNormal && N) {
      const k = noise3(x * freq + seed, y * freq, z * freq) * amp;
      P.setXYZ(i, x + N.getX(i) * k, y + N.getY(i) * k, z + N.getZ(i) * k);
    } else {
      P.setXYZ(i,
        x + noise3(x * freq + seed, y * freq, z * freq) * amp,
        y + noise3(x * freq, y * freq + seed + 17, z * freq) * amp,
        z + noise3(x * freq, y * freq, z * freq + seed + 31) * amp);
    }
  }
  P.needsUpdate = true;
  return g;
}

// Lumpy rock: icosphere, stretched, displaced; flat-ish facets like coal / ore / stones.
export function rock(r, rng, { detail = 1, lump = 0.35, squash = [1, 0.75, 1], facet = true } = {}) {
  let g = new THREE.IcosahedronGeometry(r, detail);
  const seed = rng() * 100;
  const P = g.attributes.position;
  const sx = squash[0] * (0.8 + rng() * 0.4), sy = squash[1] * (0.8 + rng() * 0.4), sz = squash[2] * (0.8 + rng() * 0.4);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const k = 1 + noise3(x / r * 1.3 + seed, y / r * 1.3, z / r * 1.3) * lump;
    P.setXYZ(i, x * k * sx, y * k * sy, z * k * sz);
  }
  if (facet) { if (g.index) g = g.toNonIndexed(); g.computeVertexNormals(); g = mergeVerticesIdx(g); }
  else g.computeVertexNormals();
  return g;
}

function mergeVerticesIdx(g) {
  const n = g.attributes.position.count;
  g.setIndex([...Array(n).keys()]);
  return g;
}

// Tube along points (Vector3 or [x,y,z]).
export function tube(points, r = 0.01, seg = 32, radial = 6, closed = false) {
  const pts = points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p)));
  const curve = new THREE.CatmullRomCurve3(pts, closed, 'centripetal');
  return new THREE.TubeGeometry(curve, seg, r, radial, closed);
}

// Flat band ring (barrel hoop, stump strap): radius R at height, band height h, thickness t.
export function hoop(R, h, t = 0.006, seg = 40) {
  return lathe([[R - 0.001, -h / 2], [R + t, -h / 2 + 0.002], [R + t, h / 2 - 0.002], [R - 0.001, h / 2]], seg);
}

// Rivet / nail head: little dome.
const rivetGeo = new THREE.SphereGeometry(1, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2);
export function rivet(r = 0.008) { return rivetGeo.clone().scale(r, r * 0.6, r); }

export function merge(geos) {
  const fixed = geos.map((g) => {
    const c = g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()]);
    for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k);
    if (!c.attributes.uv) c.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(c.attributes.position.count * 2), 2));
    return c;
  });
  return mergeGeometries(fixed);
}

// Count triangles + draw calls under an object (for reports).
export function stats(obj) {
  let tris = 0, calls = 0;
  obj.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const g = o.geometry; const n = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
    const inst = o.isInstancedMesh ? o.count : 1;
    tris += n * inst; calls += Array.isArray(o.material) ? o.material.length : 1;
  });
  return { tris: Math.round(tris), calls };
}

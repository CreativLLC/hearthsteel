// Shared geometry helpers for hand-made looking architecture and props.
// Every helper returns an indexed BufferGeometry with position, normal and uv (uv in METERS,
// so a material with repeat = 1 / worldSize tiles at the texture's real size).
// Pass a seeded rng (core/rng.js makeRng) for irregularity; never Math.random.
//
//   bevelBox(w, h, d, { r, seg, grain, deform })   box with rounded edges (r = bevel radius)
//   hewnBeam(len, w, h, { rng, axis, wobble })     adze-hewn timber: bevelled, bent, lumpy, grain along len
//   roundedStone(w, h, d, { rng, lump, r })        pillowy stone block
//   voussoirArch({ span, rise, ring, depth, count, rng })  arch of wedge stones (XY plane, depth on Z)
//   plankPanel(w, h, t, { rng, plankW, gap, axis })  row of slightly uneven planks (door leaves, decks)
//   chainLinks(len, { link, wire })                hanging chain along -Y from the origin
//   mergeStatic(parts) -> Group                    merge [{ geo, mat, matrix|pos/rot/scale }] into one mesh per material
//   place(geo, { pos, rot, scale, order })              apply a transform to a geometry (returns it)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---- small deterministic 3D value noise (for deformations) ----
function h3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => h3(xi + dx, yi + dy, zi + dz);
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}

// Grid stops along one axis of half-size a: bevel band at both ends + interior stops every `step`.
function stops(a, r, seg, step) {
  const out = [];
  const band = [];
  for (let k = 0; k <= seg; k++) band.push(r * (1 - Math.cos((k / seg) * Math.PI / 2)));
  for (const b of band) out.push(-a + b);
  const inner = 2 * (a - r);
  const n = step > 0 ? Math.max(1, Math.round(inner / step)) : 1;
  for (let i = 1; i < n; i++) out.push(-a + r + (inner * i) / n);
  for (let k = band.length - 1; k >= 0; k--) out.push(a - band[k]);
  // dedupe (r = 0 case)
  return out.filter((v, i) => i === 0 || Math.abs(v - out[i - 1]) > 1e-6);
}

// Box with rounded edges. grain: 'x' | 'y' | 'z' = axis the texture's V runs along (wood grain).
// step: interior subdivision (meters) so deform() can bend it. deform(p: Vector3, n: Vector3) mutates p.
export function bevelBox(w, h, d, { r = 0.02, seg = 2, grain = 'y', step = 0, deform = null, smooth = true } = {}) {
  const half = [w / 2, h / 2, d / 2];
  r = Math.max(0, Math.min(r, half[0] * 0.98, half[1] * 0.98, half[2] * 0.98));
  const st = half.map((a) => stops(a, r, r > 0 ? seg : 1, step));
  const pos = [], nor = [], uv = [], idx = [];
  const gi = { x: 0, y: 1, z: 2 }[grain] ?? 1;
  const p = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  // faces: normal axis na, sign s; tangent axes ua, va
  for (let na = 0; na < 3; na++) for (const s of [1, -1]) {
    let ua = (na + 1) % 3, va = (na + 2) % 3;
    // V along grain if this face contains the grain axis
    if (ua === gi) [ua, va] = [va, ua];
    const su = st[ua], sv = st[va];
    const base = pos.length / 3;
    for (let j = 0; j < sv.length; j++) for (let i = 0; i < su.length; i++) {
      const v3 = [0, 0, 0];
      v3[na] = s * half[na]; v3[ua] = su[i]; v3[va] = sv[j];
      p.set(v3[0], v3[1], v3[2]);
      c.set(
        Math.max(-half[0] + r, Math.min(half[0] - r, p.x)),
        Math.max(-half[1] + r, Math.min(half[1] - r, p.y)),
        Math.max(-half[2] + r, Math.min(half[2] - r, p.z)),
      );
      n.subVectors(p, c);
      if (n.lengthSq() < 1e-12) { n.set(0, 0, 0); n.setComponent(na, s); }
      n.normalize();
      if (r > 0) p.copy(c).addScaledVector(n, r);
      if (deform) deform(p, n);
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z);
      // meters UV; flip U on negative faces so textures are not mirrored
      uv.push((su[i] + half[ua]) * (s > 0 ? 1 : -1) * (na === 1 ? 1 : 1), sv[j] + half[va]);
    }
    const nu = su.length;
    for (let j = 0; j < sv.length - 1; j++) for (let i = 0; i < nu - 1; i++) {
      const a = base + j * nu + i, b = a + 1, cc = a + nu, dd = cc + 1;
      // winding so faces point outward: depends on handedness of (ua, va, na)
      const right = ((ua + 1) % 3 === va) ? s > 0 : s < 0;
      if (right) idx.push(a, b, dd, a, dd, cc); else idx.push(a, dd, b, a, cc, dd);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  if (deform && smooth) smoothNormals(g);
  g.computeBoundingSphere();
  return g;
}

// Area-weighted normals shared across vertices at the same position (ignores uv seams).
export function smoothNormals(g, q = 1e4) {
  const P = g.attributes.position, I = g.index.array;
  const acc = new Map(), key = (i) => `${Math.round(P.getX(i) * q)},${Math.round(P.getY(i) * q)},${Math.round(P.getZ(i) * q)}`;
  const keys = new Array(P.count);
  for (let i = 0; i < P.count; i++) keys[i] = key(i);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  for (let t = 0; t < I.length; t += 3) {
    a.fromBufferAttribute(P, I[t]); b.fromBufferAttribute(P, I[t + 1]); c.fromBufferAttribute(P, I[t + 2]);
    e1.subVectors(b, a); e2.subVectors(c, a); e1.cross(e2);
    for (let k = 0; k < 3; k++) {
      const kk = keys[I[t + k]];
      const v = acc.get(kk) || acc.set(kk, [0, 0, 0]).get(kk);
      v[0] += e1.x; v[1] += e1.y; v[2] += e1.z;
    }
  }
  const N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) {
    const v = acc.get(keys[i]); const l = Math.hypot(v[0], v[1], v[2]) || 1;
    N.setXYZ(i, v[0] / l, v[1] / l, v[2] / l);
  }
  N.needsUpdate = true;
  return g;
}

// Adze-hewn timber. axis = long axis ('x' | 'y' | 'z'). Bent slightly, faces lumpy, edges chamfered.
export function hewnBeam(len, w, h, { rng = Math.random, axis = 'x', wobble = 1, bevel = null, step = 0.22 } = {}) {
  const seed = rng() * 100;
  const r = bevel ?? Math.min(w, h) * (0.12 + rng() * 0.08);
  const dims = axis === 'x' ? [len, h, w] : axis === 'y' ? [w, len, h] : [w, h, len];
  const li = { x: 0, y: 1, z: 2 }[axis];
  const bendA = (rng() - 0.5) * 0.03 * wobble * Math.min(1, len / 2), bendB = (rng() - 0.5) * 0.03 * wobble * Math.min(1, len / 2);
  const tw = (rng() - 0.5) * 0.04 * wobble;
  const deform = (p) => {
    const t = p.getComponent(li) / (len / 2); // -1..1
    const bend = 1 - t * t;
    const ca = (li + 1) % 3, cb = (li + 2) % 3;
    const L = p.getComponent(li);
    // adze facets: low-freq along length, small amplitude, scale cross-section
    const facet = noise3(L * 3.1 + seed, p.getComponent(ca) * 6, p.getComponent(cb) * 6) * 0.006 * wobble;
    const swell = 1 + noise3(L * 0.9 + seed, seed, 1) * 0.05 * wobble;
    let A = p.getComponent(ca) * swell, B = p.getComponent(cb) * swell;
    // twist
    const ang = tw * t, cs = Math.cos(ang), sn = Math.sin(ang);
    [A, B] = [A * cs - B * sn, A * sn + B * cs];
    const len2 = Math.hypot(A, B) || 1;
    A += (A / len2) * facet; B += (B / len2) * facet;
    p.setComponent(ca, A + bendA * bend);
    p.setComponent(cb, B + bendB * bend);
  };
  return bevelBox(dims[0], dims[1], dims[2], { r, seg: 2, grain: axis, step, deform });
}

// Pillowy stone. lump = surface noise amplitude (m).
export function roundedStone(w, h, d, { rng = Math.random, lump = 0.012, r = null, seg = 3, deform: extra = null } = {}) {
  const seed = rng() * 100;
  const rr = r ?? Math.min(w, h, d) * (0.22 + rng() * 0.12);
  const deform = (p, n) => {
    const k = noise3(p.x * 7 + seed, p.y * 7, p.z * 7) * lump + noise3(p.x * 19, p.y * 19 + seed, p.z * 19) * lump * 0.35;
    p.addScaledVector(n, k);
    if (extra) extra(p, n);
  };
  return bevelBox(w, h, d, { r: rr, seg, grain: 'x', step: Math.min(w, h, d) * 0.5, deform });
}

// Arch of wedge stones in the XY plane, centered at the origin of the springing line, depth along Z.
// span: clear opening width, rise: arch height above springing, ring: radial stone depth.
export function voussoirArch({ span = 1.4, rise = 0.5, ring = 0.32, depth = 0.5, count = 9, rng = Math.random, gap = 0.012, round = 0.2 } = {}) {
  // segmental arch: circle through (+-span/2, 0) and (0, rise)
  const half = span / 2;
  const R = (half * half + rise * rise) / (2 * rise);
  const cy = rise - R;
  const a0 = Math.atan2(-cy, half); // angle at the right springing
  const geos = [], stones = [];
  for (let i = 0; i < count; i++) {
    const t0 = a0 + ((Math.PI - 2 * a0) * i) / count, t1 = a0 + ((Math.PI - 2 * a0) * (i + 1)) / count;
    const tm = (t0 + t1) / 2;
    const arc = (t1 - t0) * (R + ring / 2) - gap;
    const keystone = i === Math.floor(count / 2);
    const rr = ring * (keystone ? 1.18 : 0.92 + rng() * 0.16);
    const dd = depth * (0.96 + rng() * 0.06);
    stones.push({ t0, t1, rr });
    const taper = ((t1 - t0) * ring) / arc; // wedge: wider at the outside
    const g = roundedStone(arc, rr, dd, {
      rng, lump: 0.01, r: Math.min(arc, rr) * round,
      deform: (p) => { p.x *= 1 + (p.y / rr) * taper; },
    });
    smoothNormals(g);
    const m = new THREE.Matrix4().makeRotationZ(tm - Math.PI / 2);
    m.setPosition(Math.cos(tm) * (R + rr / 2), cy + Math.sin(tm) * (R + rr / 2), (rng() - 0.5) * 0.02);
    g.applyMatrix4(m);
    geos.push(g);
  }
  const out = mergeGeometries(geos);
  out.userData = { R, cy, a0, stones };
  return out;
}

// Vertical planks side by side along X (width w, height h, thickness t). Grain along Y.
export function plankPanel(w, h, t, { rng = Math.random, plankW = 0.18, gap = 0.006, bevel = 0.008 } = {}) {
  const n = Math.max(1, Math.round(w / plankW));
  const pw = w / n;
  const geos = [];
  for (let i = 0; i < n; i++) {
    const tt = t * (0.92 + rng() * 0.16);
    const g = bevelBox(pw - gap, h * (0.995 + rng() * 0.01), tt, { r: bevel, seg: 1, grain: 'y' });
    // offset uv so neighbouring planks do not repeat
    const uv = g.attributes.uv; const du = rng() * 3, dv = rng() * 3;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) + du, uv.getY(k) + dv);
    g.translate(-w / 2 + pw * (i + 0.5), 0, (tt - t) / 2 + (rng() - 0.5) * 0.004);
    geos.push(g);
  }
  return mergeGeometries(geos);
}

// Chain hanging down -Y from the origin, total length len.
export function chainLinks(len, { link = 0.06, wire = 0.008 } = {}) {
  const geos = [];
  const step = link * 0.82;
  const n = Math.max(1, Math.floor(len / step));
  for (let i = 0; i < n; i++) {
    const g = new THREE.TorusGeometry(link * 0.32, wire, 5, 10);
    g.scale(1, 1.5, 1);
    if (i % 2) g.rotateY(Math.PI / 2);
    g.translate(0, -i * step - link * 0.4, 0);
    geos.push(g);
  }
  return mergeGeometries(geos);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
export function place(geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], order = 'XYZ' } = {}) {
  _e.set(rot[0], rot[1], rot[2], order); _q.setFromEuler(_e);
  _m.compose(_p.set(...pos), _q, _s.set(...(Array.isArray(scale) ? scale : [scale, scale, scale])));
  return geo.applyMatrix4(_m);
}

// Merge many static parts into one mesh per material (few draw calls).
// parts: [{ geo, mat, pos?, rot?, scale?, matrix? }]. Returns a Group. Options: cast/receive shadows.
export function mergeStatic(parts, { cast = true, receive = true, name = 'merged' } = {}) {
  const byMat = new Map();
  for (const part of parts) {
    let g = part.geo.clone();
    if (part.matrix) g.applyMatrix4(part.matrix); else place(g, part);
    if (!g.index) {
      const idx = new Array(g.attributes.position.count).fill(0).map((_, i) => i);
      g.setIndex(idx);
    }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!byMat.has(part.mat)) byMat.set(part.mat, []);
    byMat.get(part.mat).push(g);
  }
  const grp = new THREE.Group(); grp.name = name;
  for (const [mat, geos] of byMat) {
    const merged = mergeGeometries(geos);
    for (const g of geos) g.dispose();
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = cast; mesh.receiveShadow = receive;
    mesh.name = `${name}:${mat.name || 'mat'}`;
    grp.add(mesh);
  }
  return grp;
}

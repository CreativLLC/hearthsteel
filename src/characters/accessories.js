// Accessories modelled in code, attached to bones. Authored in the pack's model units (about 2.3 tall,
// +Z forward) as offsets from the bone's bind position: hips, spine, chest and head bones are axis-aligned
// in the bind pose, so bone-local = model-space offset. The head bone is scaled per client, so head gear
// scales with it. Each builder returns [{ bone, obj, sway? }].
import * as THREE from 'three';
import { lathe, jitter } from '../world/props/shapes.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { accMaterial } from './material.js';
import { bevelBox } from '../world/arch/shapes.js';

export const BIND = { hips: 0.406, spine: 0.598, chest: 0.973, head: 1.242 };
const PI = Math.PI;

function mesh(geo, mat, { pos = [0, 0, 0], rot = [0, 0, 0], scale = 1 } = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos); m.rotation.set(...rot);
  if (Array.isArray(scale)) m.scale.set(...scale); else m.scale.setScalar(scale);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
const group = (...kids) => { const g = new THREE.Group(); kids.forEach((k) => g.add(k)); return g; };

// geometry cache (shared by every client)
const G = new Map();
const geo = (key, fn) => { if (!G.has(key)) G.set(key, fn()); return G.get(key); };

function furRing(R, r, seed) {
  const g = new THREE.TorusGeometry(R, r, 10, 28);
  g.scale(1, 1, 1).rotateX(PI / 2);
  jitter(g, r * 0.45, 9, seed);
  g.computeVertexNormals();
  return g;
}
// a curved cloth panel (part of a cylinder) facing +Z: width w (arc), height h, radius R, top at y 0
function panel(w, h, R, { flare = 0.12, segW = 10, segH = 12 } = {}) {
  const g = new THREE.PlaneGeometry(w, h, segW, segH);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i) - h / 2; // y 0 .. -h
    const v = -y / h;                      // 0 top .. 1 hem
    const rr = R + v * flare + 0.05 * Math.sin(v * Math.PI) * h;   // drapes out over the belly, back in at the hem
    const a = x / R;
    P.setXYZ(i, Math.sin(a) * rr, y, Math.cos(a) * rr - R + 0.015 * Math.sin(x * 40 + v * 3) * v);
  }
  g.computeVertexNormals();
  return g;
}

// heraldic device on a shield-shaped field, for tabards
const devCache = new Map();
function deviceTexture(field, charge, kind) {
  const k = `${field}|${charge}|${kind}`;
  if (devCache.has(k)) return devCache.get(k);
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = field; g.fillRect(0, 0, 128, 256);
  // trim border down the sides
  g.fillStyle = charge; g.fillRect(0, 0, 6, 256); g.fillRect(122, 0, 6, 256); g.fillRect(0, 250, 128, 6);
  g.save(); g.translate(64, 92);
  g.fillStyle = charge; g.strokeStyle = charge; g.lineWidth = 9; g.lineJoin = 'round';
  if (kind === 'tower') { g.fillRect(-20, -18, 40, 50); for (let i = -1; i <= 1; i++) g.fillRect(i * 16 - 6, -30, 12, 14); g.fillStyle = field; g.fillRect(-6, 12, 12, 20); }
  else if (kind === 'chevron') { g.beginPath(); g.moveTo(-40, 26); g.lineTo(0, -22); g.lineTo(40, 26); g.lineWidth = 14; g.stroke(); }
  else if (kind === 'star') { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -PI / 2 + i * PI / 5, r = i % 2 ? 13 : 32; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); }
  else if (kind === 'cross') { g.fillRect(-7, -34, 14, 68); g.fillRect(-28, -14, 56, 14); }
  else if (kind === 'stag') { g.beginPath(); g.arc(0, 8, 14, 0, PI * 2); g.fill(); g.lineWidth = 6; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 8, -2); g.lineTo(s * 22, -26); g.lineTo(s * 34, -30); g.moveTo(s * 18, -18); g.lineTo(s * 30, -16); g.stroke(); } }
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  devCache.set(k, t);
  return t;
}

// A cloth sheet with real thickness: fn(u 0..1, v 0..1) -> [x, y, z] is the outer surface; the inner
// surface is offset by `th` against the outer normal and the four rims are closed with strips, so hems
// and edges show a thickness instead of a paper edge. (v 0 = top, 1 = hem.)
function thickSheet(fn, nu, nv, th, closedU = false) {
  const O = [], N = [];
  const at = (i, j) => fn(i / nu, j / nv);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) O.push(new THREE.Vector3(...at(i, j)));
  const idx = (i, j) => j * (nu + 1) + i;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(nu, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nv, j + 1);
    const du = O[idx(i1, j)].clone().sub(O[idx(i0, j)]), dv = O[idx(i, j1)].clone().sub(O[idx(i, j0)]);
    N.push(dv.cross(du).normalize()); // outward for a sheet wrapped round +y seen from outside
  }
  const I = O.map((p, k) => p.clone().addScaledVector(N[k], -th));
  const pos = [];
  const quad = (a, b, c, d) => { pos.push(...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray()); };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    quad(O[idx(i, j)], O[idx(i, j + 1)], O[idx(i + 1, j + 1)], O[idx(i + 1, j)]);
    quad(I[idx(i, j)], I[idx(i + 1, j)], I[idx(i + 1, j + 1)], I[idx(i, j + 1)]);
  }
  for (let i = 0; i < nu; i++) { // hem + top rims
    quad(O[idx(i, nv)], I[idx(i, nv)], I[idx(i + 1, nv)], O[idx(i + 1, nv)]);
    quad(O[idx(i + 1, 0)], I[idx(i + 1, 0)], I[idx(i, 0)], O[idx(i, 0)]);
  }
  if (!closedU) for (let j = 0; j < nv; j++) { // side rims
    quad(O[idx(0, j + 1)], I[idx(0, j + 1)], I[idx(0, j)], O[idx(0, j)]);
    quad(O[idx(nu, j)], I[idx(nu, j)], I[idx(nu, j + 1)], O[idx(nu, j + 1)]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
// a flat band (rectangular section: width w across, thickness t) as a ring round the +y axis, radii rx/rz
function bandRing(rx, rz, w, t, seg = 40) {
  const pos = [];
  const P = (a, r, y) => [Math.sin(a) * rx * r, y, Math.cos(a) * rz * r];
  const k = t / Math.max(rx, rz);
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * PI * 2, a1 = ((i + 1) / seg) * PI * 2;
    const q = (A, B, C, D) => pos.push(...A, ...B, ...C, ...A, ...C, ...D);
    q(P(a0, 1 + k, -w / 2), P(a1, 1 + k, -w / 2), P(a1, 1 + k, w / 2), P(a0, 1 + k, w / 2)); // outer face
    q(P(a0, 1 + k, w / 2), P(a1, 1 + k, w / 2), P(a1, 1, w / 2), P(a0, 1, w / 2));          // top edge
    q(P(a0, 1, -w / 2), P(a1, 1, -w / 2), P(a1, 1 + k, -w / 2), P(a0, 1 + k, -w / 2));      // bottom edge
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
// a buckle: a square frame with a tongue, facing +z
function buckleGeo(s = 0.06) {
  const parts = [];
  const bar = (w, h, x, y) => { const b = new THREE.BoxGeometry(w, h, 0.012); b.translate(x, y, 0); parts.push(b); };
  bar(s, s * 0.18, 0, s * 0.41); bar(s, s * 0.18, 0, -s * 0.41); bar(s * 0.18, s, s * 0.41, 0); bar(s * 0.18, s, -s * 0.41, 0);
  bar(s * 0.1, s * 0.9, 0, 0);
  return mergeGeometries(parts.map((p) => p.toNonIndexed()));
}
// a strap running diagonally round the chest (front and back): a leather band with thickness + a buckle
function strapRing(m, tilt) {
  const o = group(mesh(geo('strapBand', () => bandRing(0.36, 0.42, 0.05, 0.016).rotateZ(PI / 2)), m));
  o.add(mesh(geo('strapBuckle', () => buckleGeo(0.07)), accMaterial('metal', '#a08a5a'), { pos: [0, 0.0, 0.44], rot: [0, 0, PI / 2] }));
  o.rotation.set(0, 0, tilt); o.position.set(0, 0.02, -0.01);
  return { bone: 'chest', obj: o };
}

// ---- the outer garment every client wears (look B): a thick wool mantle over the shoulders with sculpted
// folds and a rolled, trimmed hem, an optional cloak panel hanging down the back and sides (sways), fur
// trim for the rich, a hood lying down on the back for bare heads, and a clasp at the throat.
function hemTube(fn, n, r) { // a rolled hem / trim cord along a curve fn(t 0..1) -> [x, y, z]
  const pts = []; for (let i = 0; i <= n; i++) pts.push(new THREE.Vector3(...fn(i / n)));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n * 2, r, 5, false);
}


export const HAND_BONE = 0.45; // the pack's mitten hands are shrunk to this inside the code gloves
const shade = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();
const outward = (p, d) => { const r = Math.hypot(p[0], p[2]) || 1; return [p[0] * (1 + d / r), p[1], p[2] * (1 + d / r)]; };
function mantleFn(len, seed) {
  // look B: drapes over the shoulders (out, nearly level) then falls almost straight, folds deepen to the hem
  const gap = 0.3; // front opening (rad each side of +z)
  return (u, v) => {
    const a = gap + u * (PI * 2 - 2 * gap);           // angle from +z
    const back = 0.5 - 0.5 * Math.cos(a);              // 0 front .. 1 back
    const t1 = Math.min(1, v / 0.4), t2 = Math.max(0, (v - 0.4) / 0.6);
    const drop = 0.2 + len * (0.6 + 0.4 * back);
    const y = 0.42 - 0.2 * t1 * t1 - t2 * drop + 0.025 * Math.sin(a * 3 + seed) * t2; // sloped shoulders, an uneven hem
    const fold = Math.sin(a * 9 + seed) * 0.6 + Math.sin(a * 5 + 1.7 + seed) * 0.4;
    const r = 0.16 + 0.16 * Math.sin(t1 * PI / 2) + 0.045 * t2 + 0.035 * fold * Math.min(1, v * 1.5);
    return [Math.sin(a) * r * 1.1, y, Math.cos(a) * r * 0.84 - 0.02];
  };
}
function cloakFn(len, seed) {
  return (u, v) => {
    const a = PI + (u - 0.5) * 2.0;
    const fold = Math.sin(u * 22 + seed) * 0.55 + Math.sin(u * 9 + 2.1 + seed) * 0.45;
    const r = 0.33 + 0.09 * v + 0.03 * fold * (0.25 + v);
    const y = -v * len + 0.03 * Math.sin(u * 13 + seed) * v;
    return [Math.sin(a) * r * 1.05, y, Math.cos(a) * r * 0.86];
  };
}
function gloveGeo(s) {
  const parts = [];
  const palm = bevelBox(0.112, 0.11, 0.052, { r: 0.018, seg: 2 }); palm.translate(0, 0.05, -0.004); parts.push(palm);
  const seg = (r, L, start, rx, rz) => { const c = new THREE.CapsuleGeometry(r, L, 3, 7); c.translate(0, L / 2, 0); c.rotateX(rx); c.rotateZ(rz); c.translate(start.x, start.y, start.z); parts.push(c);
    return start.clone().add(new THREE.Vector3(0, L, 0).applyEuler(new THREE.Euler(rx, 0, rz, 'ZYX'))); };
  [-0.041, -0.014, 0.013, 0.04].forEach((x, i) => {
    const L = [0.04, 0.046, 0.044, 0.036][i];
    const k = seg(0.0175, L, new THREE.Vector3(-x * s, 0.1, -0.004), -0.35, 0);
    seg(0.016, L * 0.85, k, -1.15, 0);
  });
  const t1 = seg(0.02, 0.04, new THREE.Vector3(s * 0.05, 0.025, -0.018), -0.45, -s * 0.65);
  seg(0.018, 0.035, t1, -0.85, -s * 0.35);
  return mergeGeometries(parts.map((p) => { const q = p.index ? p.toNonIndexed() : p; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; }));
}

const B = {
  furCollar({ color = '#8a7a66', snow = 0.4 }) {
    return [{ bone: 'chest', obj: mesh(geo('fur', () => furRing(0.34, 0.12, 3)), accMaterial('fur', color, { snow }), { pos: [0, 0.3, -0.02], rot: [0.12, 0, 0], scale: [0.84, 0.6, 0.82] }) }];
  },
  scarf({ color = '#7a3a2a', snow = 0.2 }) {
    const m = accMaterial('wool', color, { snow });
    const ring = mesh(geo('scarf', () => { const g = new THREE.TorusGeometry(0.3, 0.085, 8, 24).rotateX(PI / 2); jitter(g, 0.02, 7, 5); g.computeVertexNormals(); return g; }), m, { pos: [0, 0.31, 0.0], rot: [0.15, 0, 0], scale: [0.8, 0.75, 0.8] });
    const tail = mesh(geo('scarfTail', () => panel(0.15, 0.5, 0.5, { flare: 0.03, segW: 2 })), m, { pos: [-0.13, 0.26, 0.3], rot: [-0.08, 0.1, 0.12] });
    return [{ bone: 'chest', obj: ring }, { bone: 'chest', obj: tail, sway: 0.5 }];
  },
  mantle({ color = '#4a3a2a', trim = null, snow = 0.5 }) {
    const m = accMaterial('wool', color, { snow });
    const g = geo('mantle', () => { const l = lathe([[0.3, 0.06], [0.4, 0.0], [0.5, -0.18], [0.56, -0.42]], 26, { phi: PI * 0.62, len: PI * 1.76 }); l.computeVertexNormals(); return l; });
    const o = group(mesh(g, m, { scale: [1.02, 1, 0.98] }));
    o.position.set(0, 0.32, -0.01);
    const out = [{ bone: 'chest', obj: o, sway: 0.25 }];
    if (trim) out.push(...B.furCollar({ color: trim, snow }));
    return out;
  },
  cowl({ color = '#5a4a3a', snow = 0.4 }) {
    return [{ bone: 'chest', obj: mesh(geo('cowl', () => { const g = new THREE.TorusGeometry(0.3, 0.13, 8, 24).rotateX(PI / 2); jitter(g, 0.03, 6, 9); g.computeVertexNormals(); return g; }), accMaterial('wool', color, { snow }), { pos: [0, 0.32, -0.06], rot: [-0.35, 0, 0], scale: [0.84, 0.65, 0.88] }) }];
  },
  apron({ color = '#6a4a30', kind = 'leather' }) {
    const m = accMaterial(kind, color);
    const p = mesh(geo('apron', () => panel(0.5, 0.74, 0.5, { flare: 0.1 })), m, { pos: [0, 0.5, 0.43] });
    return [{ bone: 'hips', obj: p, sway: 0.15 }];
  },
  tabard({ color = '#7a1f22', charge = '#d8b45a', device = 'tower', snow = 0.3 }) {
    const tex = deviceTexture(color, charge, device);
    const mf = accMaterial('wool', '#ffffff', { snow, map: tex });
    const mb = accMaterial('wool', color, { snow });
    const front = mesh(geo('tabard', () => panel(0.5, 0.98, 0.5, { flare: 0.06 })), mf, { pos: [0, 0.85, 0.36] });
    const back = mesh(geo('tabard', () => panel(0.5, 0.98, 0.5, { flare: 0.06 })), mb, { pos: [0, 0.85, -0.37], rot: [0, PI, 0] });
    return [{ bone: 'hips', obj: front, sway: 0.12 }, { bone: 'hips', obj: back, sway: 0.12 }];
  },
  satchel({ color = '#6a4528', snow = 0.2 }) {
    const m = accMaterial('leather', color, { snow });
    const bag = group(
      mesh(geo('satchelBox', () => new THREE.BoxGeometry(0.24, 0.2, 0.1, 2, 2, 1)), m),
      mesh(geo('satchelFlap', () => new THREE.BoxGeometry(0.25, 0.11, 0.11)), m, { pos: [0, 0.06, 0.005] }),
      mesh(geo('buckle', () => new THREE.BoxGeometry(0.04, 0.04, 0.012)), accMaterial('metal', '#b89a5a'), { pos: [0, 0.02, 0.06] }),
    );
    bag.position.set(0.4, 0.12, 0.08); bag.rotation.set(0, PI / 2 - 0.3, 0);
    return [{ bone: 'hips', obj: bag, sway: 0.2 }, strapRing(m, -0.8)];
  },
  quiver({ color = '#5a3a22', fletch = '#d8d0c0' }) {
    const m = accMaterial('leather', color);
    const q = group(mesh(geo('quiver', () => new THREE.CylinderGeometry(0.085, 0.07, 0.62, 10, 1, true)), m));
    const shaft = accMaterial('wood', '#8a6a42'), fl = accMaterial('linen', fletch);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2, r = 0.04;
      q.add(mesh(geo('arrow', () => new THREE.CylinderGeometry(0.007, 0.007, 0.3, 4)), shaft, { pos: [Math.cos(a) * r, 0.42 + (i % 2) * 0.03, Math.sin(a) * r] }));
      q.add(mesh(geo('fletch', () => new THREE.BoxGeometry(0.035, 0.11, 0.004)), fl, { pos: [Math.cos(a) * r, 0.52 + (i % 2) * 0.03, Math.sin(a) * r], rot: [0, a, 0] }));
    }
    q.position.set(0.12, 0.05, -0.53); q.rotation.set(0.12, 0, -0.38); // look B: out over the cloak
    return [{ bone: 'chest', obj: q }, strapRing(m, 0.8)];
  },
  pack({ color = '#5a4632', roll = '#7a6a4a', snow = 0.6 }) {
    const m = accMaterial('leather', color, { snow }), r = accMaterial('wool', roll, { snow });
    const p = group(
      mesh(geo('packBox', () => new THREE.BoxGeometry(0.5, 0.5, 0.22, 2, 2, 1)), m),
      mesh(geo('bedroll', () => new THREE.CylinderGeometry(0.11, 0.11, 0.62, 12).rotateZ(PI / 2)), r, { pos: [0, 0.33, 0.0] }),
      mesh(geo('packFlap', () => new THREE.BoxGeometry(0.52, 0.2, 0.24)), m, { pos: [0, 0.16, 0.01] }),
    );
    p.position.set(0, -0.02, -0.52);
    return [{ bone: 'chest', obj: p }];
  },
  kettleHelm({ color = '#7a7a78', snow = 0.6 }) {
    const m = accMaterial('metal', color, { snow });
    const h = group(
      mesh(geo('kettleDome', () => new THREE.SphereGeometry(0.58, 24, 12, 0, PI * 2, 0, PI * 0.5)), m, { pos: [0, 0.6, 0], scale: [1, 1.05, 1] }),
      mesh(geo('kettleBrim', () => lathe([[0.55, 0.02], [0.64, 0.0], [0.74, -0.1], [0.74, -0.12], [0.64, -0.03], [0.55, -0.01]], 28)), m, { pos: [0, 0.62, 0] }),
      mesh(geo('kettleBand', () => new THREE.TorusGeometry(0.585, 0.025, 6, 28).rotateX(PI / 2)), accMaterial('metal', '#5a5a58'), { pos: [0, 0.63, 0] }),
      mesh(geo('kettleRidge', () => new THREE.TorusGeometry(0.58, 0.02, 5, 28, PI)), m, { pos: [0, 0.6, 0], rot: [0, PI / 2, 0], scale: [1, 1.05, 1] }),
    );
    return [{ bone: 'head', obj: h }];
  },
  hat({ color = '#4a3a2a', snow = 0.7 }) { // wide-brimmed wool traveller's hat
    const m = accMaterial('wool', color, { snow });
    const h = group(
      mesh(geo('hatCrown', () => lathe([[0.001, 0.46], [0.36, 0.42], [0.5, 0.25], [0.6, 0.0]], 22)), m, { pos: [0, 0.64, 0] }),
      mesh(geo('hatBrim', () => lathe([[0.55, 0.02], [0.8, 0.0], [0.98, -0.06], [0.98, -0.08], [0.8, -0.02], [0.55, 0.0]], 28)), m, { pos: [0, 0.66, 0] }),
    );
    return [{ bone: 'head', obj: h }];
  },
  circlet({ gold = '#d8b060', gem = '#3a8a6a', y = 0.7, R = 0.47, points = 0 }) {
    const gm = accMaterial('gold', gold);
    const c = group(mesh(geo(`circ${R}`, () => new THREE.TorusGeometry(R, 0.028, 6, 36).rotateX(PI / 2)), gm));
    c.add(mesh(geo('gem', () => new THREE.OctahedronGeometry(0.06, 0)), accMaterial('gem', gem), { pos: [0, 0.01, R + 0.02], scale: [1, 1.3, 0.6] }));
    for (let i = 0; i < points; i++) {
      const a = (i / points) * PI * 2;
      c.add(mesh(geo('crownPt', () => new THREE.ConeGeometry(0.05, 0.16, 5)), gm, { pos: [Math.sin(a) * R, 0.09, Math.cos(a) * R] }));
      if (i % 2 === 0) c.add(mesh(geo('gemS', () => new THREE.OctahedronGeometry(0.03, 0)), accMaterial('gem', i ? '#a02030' : gem), { pos: [Math.sin(a) * (R + 0.025), 0.0, Math.cos(a) * (R + 0.025)] }));
    }
    c.position.set(0, y, 0.0); c.rotation.x = -0.12;
    return [{ bone: 'head', obj: c }];
  },
  necklace({ gold = '#d8b060', gem = '#a02434' }) {
    const gm = accMaterial('gold', gold);
    const n = group(
      mesh(geo('chain', () => new THREE.TorusGeometry(0.25, 0.014, 5, 32).rotateX(PI / 2)), gm, { scale: [1, 1, 1.1] }),
      mesh(geo('pend', () => new THREE.OctahedronGeometry(0.06, 0)), accMaterial('gem', gem), { pos: [0, -0.11, 0.3], scale: [1, 1.4, 0.6] }),
      mesh(geo('pendSet', () => new THREE.TorusGeometry(0.065, 0.012, 4, 14)), gm, { pos: [0, -0.11, 0.29] }),
    );
    n.position.set(0, 0.25, 0.08); n.rotation.x = 0.42;
    return [{ bone: 'chest', obj: n }];
  },
  staff({ color = '#6a4a2a', top = null }) {
    const m = accMaterial('wood', color);
    const s = group(mesh(geo('staff', () => { const g = new THREE.CylinderGeometry(0.035, 0.045, 2.1, 7, 6); jitter(g, 0.01, 4, 2); g.computeVertexNormals(); return g; }), m, { pos: [0, 0.35, 0] }));
    s.add(mesh(geo('staffKnob', () => new THREE.SphereGeometry(0.07, 8, 6)), m, { pos: [0, 1.4, 0], scale: [1, 1.3, 1] }));
    if (top) s.add(mesh(geo('gemS2', () => new THREE.OctahedronGeometry(0.06, 0)), accMaterial('gem', top), { pos: [0, 1.52, 0] }));
    // held upright in the left hand (follows the hand position, stays vertical: never through the body)
    s.userData.upright = true; s.scale.setScalar(0.8); s.position.set(0, -0.35, 0.05);
    const w = group(s); w.userData.upright = true;
    return [{ bone: 'handslotl', obj: w }];
  },
  pouches({ color = '#5a3a20' }) {
    const m = accMaterial('leather', color);
    const out = [];
    for (const [x, z, s] of [[0.3, 0.3, 1], [-0.34, 0.22, 0.8]]) {
      const p = group(mesh(geo('pouch', () => { const g = new THREE.SphereGeometry(0.1, 10, 8); g.scale(1, 1.1, 0.6); return g; }), m), mesh(geo('pouchTie', () => new THREE.TorusGeometry(0.05, 0.012, 4, 12).rotateX(PI / 2)), m, { pos: [0, 0.08, 0] }));
      p.position.set(x, 0.08, z); p.scale.setScalar(s);
      out.push({ bone: 'hips', obj: p, sway: 0.3 });
    }
    return out;
  },
  belt({ color = '#3a2414', buckle = '#b89a5a' }) {
    const m = accMaterial('leather', color), bm = accMaterial('metal', buckle);
    const b = group(
      mesh(geo('beltBand', () => bandRing(0.44, 0.42, 0.08, 0.022)), m),
      mesh(geo('beltBuckle2', () => buckleGeo(0.1)), bm, { pos: [0, 0, 0.445] }),
      mesh(geo('beltTip', () => new THREE.BoxGeometry(0.09, 0.07, 0.016)), m, { pos: [0.1, -0.005, 0.44], rot: [0, 0.22, 0] }),
    );
    for (const a of [-0.9, 0.9, 2.2, -2.2]) b.add(mesh(geo('beltRivet', () => new THREE.SphereGeometry(0.012, 6, 4)), bm, { pos: [Math.sin(a) * 0.465, 0, Math.cos(a) * 0.445] }));
    b.position.set(0, 0.26, 0.0);
    return [{ bone: 'hips', obj: b }];
  },
  // the outer garment (look B), see mantleFn / cloakFn above
  cloak({ color = '#4a3a2a', trim = null, fur = null, hood = false, back = true, len = 0.8, mlen = 0.12, clasp = '#b89a5a', snow = 0.5, seed = 1 }) {
    const m = accMaterial('wool', color, { snow });
    const tm = accMaterial(trim ? 'linen' : 'wool', trim || shade(color, 0.7), { snow: snow * 0.5 });
    const fm = fur ? accMaterial('fur', fur, { snow }) : null;
    const out = [];
    const mf = mantleFn(mlen, seed);
    const mantle = group(mesh(geo(`mantle${mlen}|${seed}`, () => thickSheet(mf, 36, 7, 0.022)), m));
    mantle.add(fur
      ? mesh(geo(`mantleFur${mlen}|${seed}`, () => { const g = hemTube((t) => outward(mf(t, 1), 0.012), 40, 0.04); jitter(g, 0.014, 14, seed); g.computeVertexNormals(); return g; }), fm)
      : mesh(geo(`mantleHem${mlen}|${seed}`, () => hemTube((t) => outward(mf(t, 1), 0.006), 40, 0.016)), tm));
    // collar: fur ring for the rich, a rolled wool collar for the rest
    mantle.add(fur
      ? mesh(geo('fur', () => furRing(0.34, 0.12, 3)), fm, { pos: [0, 0.34, -0.02], rot: [0.12, 0, 0], scale: [0.72, 0.62, 0.72] })
      : mesh(geo('collarRoll', () => hemTube((t) => outward(mf(t, 0.02), 0.01), 30, 0.028)), m));
    // clasp at the throat (two discs + a bar)
    const cm = accMaterial('metal', clasp);
    for (const sx of [-1, 1]) mantle.add(mesh(geo('claspDisc', () => new THREE.CylinderGeometry(0.035, 0.035, 0.014, 12).rotateX(PI / 2)), cm, { pos: [sx * 0.07, 0.3, 0.21] }));
    mantle.add(mesh(geo('claspBar', () => new THREE.CylinderGeometry(0.008, 0.008, 0.14, 5).rotateZ(PI / 2)), cm, { pos: [0, 0.3, 0.215] }));
    out.push({ bone: 'chest', obj: mantle });
    if (back) {
      const cf = cloakFn(len, seed);
      const c = group(
        mesh(geo(`cloak${len}|${seed}`, () => thickSheet(cf, 30, 10, 0.02)), m),
        fur ? mesh(geo(`cloakFur${len}|${seed}`, () => { const g = hemTube((t) => outward(cf(t, 1), 0.01), 32, 0.035); jitter(g, 0.012, 14, seed + 2); g.computeVertexNormals(); return g; }), fm)
          : mesh(geo(`cloakHem${len}|${seed}`, () => hemTube((t) => outward(cf(t, 1), 0.006), 32, 0.014)), tm),
      );
      c.position.set(0, 0.3, 0);
      out.push({ bone: 'chest', obj: c, sway: 0.45 });
    }
    if (hood) {
      const h = group(
        mesh(geo('hoodDown', () => { const g = new THREE.SphereGeometry(0.2, 16, 8, 0, PI * 2, PI * 0.35, PI * 0.65); g.scale(1.25, 0.62, 0.85); jitter(g, 0.018, 9, 7); g.computeVertexNormals(); return g; }), m),
        mesh(geo('hoodRoll', () => { const g = new THREE.TorusGeometry(0.17, 0.03, 6, 20).rotateX(PI / 2); g.scale(1.3, 1, 0.8); jitter(g, 0.01, 10, 3); g.computeVertexNormals(); return g; }), m, { pos: [0, 0.03, 0.0] }),
      );
      h.position.set(0, 0.36, -0.3); h.rotation.x = -0.45;
      out.push({ bone: 'chest', obj: h });
    }
    return out;
  },
  // gloves / gauntlets with a thumb and curled fingers over the pack's mitten hands (which are shrunk to
  // HAND_BONE inside them); authored in hand-bone space: fingers +y, palm -z, thumb at +x (left) / -x (right)
  gloves({ color = '#4a3020', kind = 'leather', cuff = null, snow = 0 }) {
    const m = accMaterial(kind, color), cm = accMaterial(kind, cuff || shade(color, 0.8));
    return ['l', 'r'].map((s) => {
      const g = group(mesh(geo(`glove${s}`, () => gloveGeo(s === 'l' ? 1 : -1)), m), mesh(geo('gloveCuff', () => lathe([[0.05, -0.085], [0.072, -0.085], [0.077, -0.05], [0.066, 0.0], [0.056, 0.012], [0.05, 0.012]], 14).scale(1, 1, 0.78)), cm));
      g.scale.setScalar(1 / HAND_BONE);
      return { bone: `hand${s}`, obj: g };
    });
  },
  // ---- headgear worn up (they came in from the cold) + a few hair shapes for the bare heads ----
  hood({ color = '#5a4a3a', snow = 0.6 }) { // open-faced hood over the head, falls to the shoulders
    const m = accMaterial('wool', color, { snow });
    const h = group(
      mesh(geo('hood', () => { const g = new THREE.SphereGeometry(0.62, 24, 14, PI / 2 + 0.78, PI * 2 - 1.56, 0, PI * 0.7); jitter(g, 0.015, 6, 4); g.computeVertexNormals(); return g; }), m, { pos: [0, 0.5, -0.05], scale: [1.0, 1.1, 1.06] }),
      mesh(geo('hoodRim', () => new THREE.TorusGeometry(0.5, 0.045, 6, 22, PI * 1.25)), m, { pos: [0, 0.48, 0.3], rot: [-0.25, 0, -PI * 0.125 + PI / 2 - PI * 0.5], scale: [0.92, 1.05, 1] }),
    );
    return [{ bone: 'head', obj: h }];
  },
  woolCap({ color = '#6a5a48', snow = 0.6 }) { // knitted cap with a rolled brim
    const m = accMaterial('wool', color, { snow });
    const h = group(
      mesh(geo('capDome', () => new THREE.SphereGeometry(0.56, 22, 10, 0, PI * 2, 0, PI * 0.5)), m, { pos: [0, 0.62, -0.02], scale: [1, 0.78, 1] }),
      mesh(geo('capRoll', () => new THREE.TorusGeometry(0.55, 0.075, 8, 28).rotateX(PI / 2)), m, { pos: [0, 0.63, -0.02] }),
    );
    h.rotation.x = -0.12;
    return [{ bone: 'head', obj: h }];
  },
  furHat({ color = '#5e4a3c', top = '#1c3e2e', snow = 0.5 }) { // noble's fur-banded hat (a crown can sit over it)
    const h = group(
      mesh(geo('furHatBand', () => furRing(0.52, 0.12, 6)), accMaterial('fur', color, { snow }), { pos: [0, 0.72, 0] }),
      mesh(geo('furHatTop', () => new THREE.SphereGeometry(0.5, 20, 8, 0, PI * 2, 0, PI * 0.5)), accMaterial('wool', top, { snow }), { pos: [0, 0.74, 0], scale: [1, 0.55, 1] }),
    );
    h.rotation.x = -0.08;
    return [{ bone: 'head', obj: h }];
  },
  hair({ color = '#3a2a1e', styles = ['fringe'] }) { // a few strands so the hair is not one smooth shell
    const m = accMaterial('hair', color);
    const lock = geo('lock', () => { const g = new THREE.SphereGeometry(1, 8, 6); g.translate(0, -0.85, 0); return g; });
    const h = new THREE.Group();
    if (styles.includes('fringe')) for (let i = 0; i < 7; i++) {
      const a = -0.75 + i * 0.25, r = 0.5;
      h.add(mesh(lock, m, { pos: [Math.sin(a) * r, 0.86 - Math.abs(a) * 0.1, Math.cos(a) * r - 0.06], rot: [0.3, a, (i % 2 ? 0.15 : -0.15) - a * 0.4], scale: [0.1, 0.17 + (i % 3) * 0.03, 0.055] }));
    }
    if (styles.includes('locks')) for (const sx of [-1, 1]) for (let j = 0; j < 2; j++) {
      h.add(mesh(lock, m, { pos: [sx * (0.5 + j * 0.03), 0.82, 0.18 - j * 0.14], rot: [0.08, 0, sx * (0.08 + j * 0.06)], scale: [0.08, 0.38 - j * 0.06, 0.09] }));
    }
    if (styles.includes('braid')) for (let j = 0; j < 6; j++) {
      h.add(mesh(lock, m, { pos: [0.08 - j * 0.012, 0.55 - j * 0.11, -0.5 - j * 0.02], rot: [0.15, 0, j % 2 ? 0.3 : -0.3], scale: [0.075 - j * 0.004, 0.09, 0.07] }));
    }
    if (styles.includes('bun')) h.add(mesh(geo('bun', () => { const g = new THREE.SphereGeometry(0.2, 12, 8); jitter(g, 0.02, 8, 3); g.computeVertexNormals(); return g; }), m, { pos: [0, 0.78, -0.5], scale: [1, 0.85, 0.8] }));
    return [{ bone: 'head', obj: h }];
  },
  snowCaps({ amount = 1 }) {
    const m = accMaterial('snow', '#dfe6ee');
    const out = [];
    for (const [x, s] of [[0.27, 1], [-0.3, 0.85]]) {
      out.push({ bone: 'chest', obj: mesh(geo('snowClump', () => { const g = new THREE.SphereGeometry(0.12, 10, 6, 0, PI * 2, 0, PI * 0.5); jitter(g, 0.025, 10, 4); g.computeVertexNormals(); return g; }), m, { pos: [x, 0.3, -0.02], scale: [s * amount, 0.35 * amount, s * 0.9 * amount], rot: [0, x, x > 0 ? -0.25 : 0.25] }) });
    }
    return out;
  },
};

export function buildAccessories(list = [], snow = 0) {
  const out = [];
  for (const a of list) {
    const [name, opts = {}] = Array.isArray(a) ? a : [a];
    const fn = B[name];
    if (!fn) { console.warn(`[characters] unknown accessory ${name}`); continue; }
    out.push(...fn({ snow, ...opts }));
  }
  return out;
}
export const ACCESSORIES = Object.keys(B);

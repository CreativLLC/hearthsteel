// SDF toolkit for the first-person hands (own copy so the hands never depend on prop code).
// meshSDF(f, min, max, cell) -> indexed BufferGeometry (position, normal) via Surface Nets, with
// a coarse pre-pass (only cells near the surface are sampled finely) and vertices projected onto
// the zero surface; normals from the field gradient. f(x, y, z) < 0 inside.
import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const mix = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function smin(a, b, k) {
  if (k <= 0) return Math.min(a, b);
  const h = clamp(0.5 + (0.5 * (b - a)) / k, 0, 1);
  return mix(b, a, h) - k * h * (1 - h);
}
export function smax(a, b, k) { return -smin(-a, -b, k); }

// Capsule from a to b (arrays [x,y,z]) with radius ra at a and rb at b (round cone).
// Returns { d, t } where t is the 0..1 parameter of the closest point along the axis.
export function capsule(px, py, pz, a, b, ra, rb, out) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
  const pax = px - a[0], pay = py - a[1], paz = pz - a[2];
  const L2 = bax * bax + bay * bay + baz * baz;
  const t = clamp((pax * bax + pay * bay + paz * baz) / L2, 0, 1);
  const dx = pax - bax * t, dy = pay - bay * t, dz = paz - baz * t;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t);
  if (out) out.t = t;
  return d;
}

export function sdRoundBox(x, y, z, bx, by, bz, r) {
  const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r, qz = Math.abs(z) - bz + r;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
  return Math.hypot(ox, oy, oz) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

// Ellipse-section tube along +X from x0 to x1; ry/rz are functions of u (0..1) or numbers.
export function ellTube(x, y, z, x0, x1, ry, rz, round = 0.004) {
  const u = clamp((x - x0) / (x1 - x0), 0, 1);
  const a = typeof ry === 'function' ? ry(u) : ry, b = typeof rz === 'function' ? rz(u) : rz;
  const k = Math.hypot(y / a, z / b);
  const dr = (k - 1) * Math.min(a, b);
  const dx = Math.max(x0 - x, x - x1);
  return smax(dr, dx, round);
}

// Cheap 3D value noise in [-1, 1] (same hash as arch/shapes noise3, but local).
function h3(x, y, z) { let n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); }
export function noise3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), uz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  const v = l(
    l(l(h3(ix, iy, iz), h3(ix + 1, iy, iz), ux), l(h3(ix, iy + 1, iz), h3(ix + 1, iy + 1, iz), ux), uy),
    l(l(h3(ix, iy, iz + 1), h3(ix + 1, iy, iz + 1), ux), l(h3(ix, iy + 1, iz + 1), h3(ix + 1, iy + 1, iz + 1), ux), uy), uz);
  return v * 2 - 1;
}

export function meshSDF(f, min, max, cell, { project = 3 } = {}) {
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const V = new Float32Array(nx * ny * nz);
  const id = (i, j, k) => i + nx * (j + ny * k);
  // Coarse pass: blocks of B cells; skip fine sampling far from the surface.
  const B = 4, cs = cell * B;
  const cx0 = Math.ceil((nx - 1) / B) + 1, cy0 = Math.ceil((ny - 1) / B) + 1, cz0 = Math.ceil((nz - 1) / B) + 1;
  const C = new Float32Array(cx0 * cy0 * cz0);
  for (let k = 0; k < cz0; k++) for (let j = 0; j < cy0; j++) for (let i = 0; i < cx0; i++)
    C[i + cx0 * (j + cy0 * k)] = f(min[0] + i * cs, min[1] + j * cs, min[2] + k * cs);
  const far = cs * 1.0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const ci = Math.round(i / B), cj = Math.round(j / B), ck = Math.round(k / B);
    const c = C[Math.min(ci, cx0 - 1) + cx0 * (Math.min(cj, cy0 - 1) + cy0 * Math.min(ck, cz0 - 1))];
    V[id(i, j, k)] = Math.abs(c) > far ? c : f(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  }
  const cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const cellVert = new Int32Array(cx * cy * cz).fill(-1);
  const cid = (i, j, k) => i + cx * (j + cy * k);
  const pos = [];
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) {
      const A = corners[c];
      cv[c] = V[id(i + A[0], j + A[1], k + A[2])];
      if (cv[c] < 0) mask |= 1 << c;
    }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [e0, e1] of edges) {
      const v0 = cv[e0], v1 = cv[e1];
      if ((v0 < 0) === (v1 < 0)) continue;
      const t = v0 / (v0 - v1);
      const A = corners[e0], Bc = corners[e1];
      sx += A[0] + (Bc[0] - A[0]) * t; sy += A[1] + (Bc[1] - A[1]) * t; sz += A[2] + (Bc[2] - A[2]) * t; n++;
    }
    cellVert[cid(i, j, k)] = pos.length / 3;
    pos.push(min[0] + (i + sx / n) * cell, min[1] + (j + sy / n) * cell, min[2] + (k + sz / n) * cell);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, d, c, a, c, b); else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < cz; k++) for (let j = 1; j < cy; j++) for (let i = 0; i < cx; i++) {
    const v0 = V[id(i, j, k)], v1 = V[id(i + 1, j, k)];
    if ((v0 < 0) !== (v1 < 0)) quad(cellVert[cid(i, j - 1, k - 1)], cellVert[cid(i, j, k - 1)], cellVert[cid(i, j, k)], cellVert[cid(i, j - 1, k)], v1 < 0);
  }
  for (let k = 1; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 1; i < cx; i++) {
    const v0 = V[id(i, j, k)], v1 = V[id(i, j + 1, k)];
    if ((v0 < 0) !== (v1 < 0)) quad(cellVert[cid(i - 1, j, k - 1)], cellVert[cid(i - 1, j, k)], cellVert[cid(i, j, k)], cellVert[cid(i, j, k - 1)], v1 < 0);
  }
  for (let k = 0; k < cz; k++) for (let j = 1; j < cy; j++) for (let i = 1; i < cx; i++) {
    const v0 = V[id(i, j, k)], v1 = V[id(i, j, k + 1)];
    if ((v0 < 0) !== (v1 < 0)) quad(cellVert[cid(i - 1, j - 1, k)], cellVert[cid(i, j - 1, k)], cellVert[cid(i, j, k)], cellVert[cid(i - 1, j, k)], v1 < 0);
  }
  const e = cell * 0.3;
  const nor = new Float32Array(pos.length);
  const g3 = [0, 0, 0];
  const grad = (x, y, z) => {
    g3[0] = f(x + e, y, z) - f(x - e, y, z);
    g3[1] = f(x, y + e, z) - f(x, y - e, z);
    g3[2] = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(g3[0], g3[1], g3[2]) || 1;
    g3[0] /= l; g3[1] /= l; g3[2] /= l;
  };
  for (let v = 0; v < pos.length; v += 3) {
    let x = pos[v], y = pos[v + 1], z = pos[v + 2];
    for (let it = 0; it < project; it++) {
      const d = f(x, y, z);
      grad(x, y, z);
      const s = clamp(d, -cell, cell);
      x -= g3[0] * s; y -= g3[1] * s; z -= g3[2] * s;
    }
    pos[v] = x; pos[v + 1] = y; pos[v + 2] = z;
    grad(x, y, z);
    nor[v] = g3[0]; nor[v + 1] = g3[1]; nor[v + 2] = g3[2];
  }
  const P = pos;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
    const wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2];
    const fx = uy * wz - uz * wy, fy = uz * wx - ux * wz, fz = ux * wy - uy * wx;
    const d = fx * (nor[a] + nor[b] + nor[c]) + fy * (nor[a + 1] + nor[b + 1] + nor[c + 1]) + fz * (nor[a + 2] + nor[b + 2] + nor[c + 2]);
    if (d < 0) { const tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// Per-vertex convexity (Laplacian of the field): > 0 on convex edges, < 0 in creases.
export function curvature(g, f, e = 0.004) {
  const P = g.attributes.position;
  const out = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const c = f(x, y, z);
    const lap = f(x + e, y, z) + f(x - e, y, z) + f(x, y + e, z) + f(x, y - e, z) + f(x, y, z + e) + f(x, y, z - e) - 6 * c;
    out[i] = lap / (e * e);
  }
  return out;
}

// Distance from point to a polyline (array of [x,y,z]); returns { d, s } with s = arc length (m).
export function polyDist(px, py, pz, pts, out) {
  let best = Infinity, bs = 0, acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
    const L2 = bx * bx + by * by + bz * bz, L = Math.sqrt(L2);
    const t = clamp(((px - a[0]) * bx + (py - a[1]) * by + (pz - a[2]) * bz) / (L2 || 1), 0, 1);
    const dx = px - a[0] - bx * t, dy = py - a[1] - by * t, dz = pz - a[2] - bz * t;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < best) { best = d; bs = acc + L * t; }
    acc += L;
  }
  out.d = best; out.s = bs;
  return out;
}

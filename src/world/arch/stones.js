// Real-geometry stonework (round 6): every floor cobble and every visible wall block is its own
// low rounded "pillow" mesh standing proud of a dark grout / mortar plane, so the gaps are real,
// thin and dark by occlusion, and the fire and lanterns rake across real domes and bevels.
//
//   buildCobbles({ mats, quality, bounds })  -> Mesh   floor stones (relaxed Voronoi of a jittered grid)
//   buildWallBlocks({ mats, quality, walls }) -> Group  coursed rubble blocks on the inner wall faces (one mesh per wall)
//
// Floor: one merged mesh (one draw call); walls: one per wall (4). Receive shadows, cast none. Per-vertex attributes:
// color = per-stone tint (linear), aStone = (roughness of the top, ring 0 = base .. 1 = crown).
// Stone tops sit at y = 0 +- 1.5 cm (floor), grout plane at -3 cm. Quality: medium drops the rim
// rounding pass and the crown ring (about half the triangles); low does not call these (flat maps).
import * as THREE from 'three';
import { makeRng } from '../../core/rng.js';
import { noise3 } from './shapes.js';

class Buf {
  constructor() { this.pos = []; this.col = []; this.st = []; this.uv = []; this.idx = []; this.tris = 0; }
  get n() { return this.pos.length / 3; }
  vert(p, c, rough, ring, uv) { this.pos.push(p.x, p.y, p.z); this.col.push(c[0], c[1], c[2]); this.st.push(rough, ring); this.uv.push(uv[0], uv[1]); return this.n - 1; }
  mesh(mat, name) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aStone', new THREE.Float32BufferAttribute(this.st, 2));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = false; m.receiveShadow = true; m.name = name;
    // draw before everything else (round 7): the stones then hide the grout / mortar planes behind them
    // in the depth test, so those big planes are not shaded twice under the full light loop.
    m.renderOrder = -1;
    m.userData.tris = this.idx.length / 3;
    return m;
  }
}

// Pillow over a convex planar rim (Vector3[], any winding) with normal N.
// rings: [{ inset (m) | frac (0..1 toward the centroid), h (m along N), ring (0..1) }], crown: h of the centre.
// jit(i, k) -> extra inset jitter. uvOf(p) -> [u, v]. lump(p) -> extra h.
function pillow(buf, rim, N, { rings, crown, color, rough, uvOf, lump, jit }) {
  const n = rim.length;
  const c = new THREE.Vector3(); for (const p of rim) c.add(p); c.divideScalar(n);
  // winding CCW about N
  const nw = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const a = rim[i], b = rim[(i + 1) % n]; nw.x += (a.y - b.y) * (a.z + b.z); nw.y += (a.z - b.z) * (a.x + b.x); nw.z += (a.x - b.x) * (a.y + b.y); }
  if (nw.dot(N) < 0) rim = rim.slice().reverse();
  // inward offset direction per vertex (bisector of the two edge normals)
  const dirs = [], scl = [], maxIn = [];
  const e0 = new THREE.Vector3(), e1 = new THREE.Vector3(), n0 = new THREE.Vector3(), n1 = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = rim[i], pp = rim[(i + n - 1) % n], pn = rim[(i + 1) % n];
    e0.subVectors(p, pp).normalize(); e1.subVectors(pn, p).normalize();
    n0.crossVectors(N, e0).normalize(); n1.crossVectors(N, e1).normalize();
    const d = new THREE.Vector3().addVectors(n0, n1).normalize();
    dirs.push(d); scl.push(1 / Math.max(0.5, d.dot(n0)));
    maxIn.push(p.distanceTo(c) * 0.42);
  }
  const ids = [];
  const q = new THREE.Vector3();
  rings.forEach((R, k) => {
    const row = [];
    for (let i = 0; i < n; i++) {
      const p = rim[i];
      if (R.frac != null) q.copy(p).lerp(c, R.frac);
      else q.copy(p).addScaledVector(dirs[i], Math.min(maxIn[i], (R.inset + (jit ? jit(i, k) : 0)) * scl[i]));
      q.addScaledVector(N, R.h + (lump && R.ring > 0.8 ? lump(q) : 0));
      row.push(buf.vert(q, color, rough, R.ring, uvOf(q)));
    }
    ids.push(row);
  });
  q.copy(c).addScaledVector(N, crown + (lump ? lump(c) : 0));
  const ci = buf.vert(q, color, rough, 1, uvOf(q));
  for (let k = 0; k < ids.length - 1; k++) {
    const o = ids[k], I = ids[k + 1];
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; buf.idx.push(o[i], o[j], I[j], o[i], I[j], I[i]); }
  }
  const L = ids[ids.length - 1];
  for (let i = 0; i < n; i++) buf.idx.push(L[i], L[(i + 1) % n], ci);
}

// ---------------- floor ----------------
// Sutherland-Hodgman: keep the side where f(p) <= 0.
function clip(poly, f) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const fa = f(a), fb = f(b);
    if (fa <= 0) out.push(a);
    if ((fa <= 0) !== (fb <= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
const centroid = (P) => { let a = 0, x = 0, y = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; const cr = p[0] * q[1] - q[0] * p[1]; a += cr; x += (p[0] + q[0]) * cr; y += (p[1] + q[1]) * cr; } a *= 0.5; return Math.abs(a) < 1e-9 ? P[0] : [x / (6 * a), y / (6 * a)]; };
const area = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };

function voronoi(seeds, cols, rows, s, bounds, gapOf) {
  const cells = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const p = seeds[j * cols + i];
    let poly = [[p[0] - 1.6 * s, p[1] - 1.6 * s], [p[0] + 1.6 * s, p[1] - 1.6 * s], [p[0] + 1.6 * s, p[1] + 1.6 * s], [p[0] - 1.6 * s, p[1] + 1.6 * s]];
    const g = gapOf(j * cols + i);
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
      if (!di && !dj) continue;
      const ii = i + di, jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= cols || jj >= rows) continue;
      const q = seeds[jj * cols + ii];
      const d = [q[0] - p[0], q[1] - p[1]], L = Math.hypot(d[0], d[1]);
      const lim = L * L / 2 - g * L;
      poly = clip(poly, (x) => (x[0] - p[0]) * d[0] + (x[1] - p[1]) * d[1] - lim);
      if (poly.length < 3) break;
    }
    if (bounds) {
      const [x0, x1, z0, z1] = bounds;
      poly = clip(poly, (x) => x0 - x[0]); poly = clip(poly, (x) => x[0] - x1);
      poly = clip(poly, (x) => z0 - x[1]); poly = clip(poly, (x) => x[1] - z1);
    }
    cells.push(poly);
  }
  return cells;
}

function chaikin(P, k = 0.13) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length];
    out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], [a[0] + (b[0] - a[0]) * (1 - k), a[1] + (b[1] - a[1]) * (1 - k)]);
  }
  return out;
}

// Floor cobble tints (linear albedo multipliers on the luminance detail map).
const FLOOR_TINTS = [
  [0.95, [0.12, 0.088, 0.076]], // grey-brown
  [0.55, [0.128, 0.093, 0.075]], // warmer
  [0.4, [0.104, 0.088, 0.084]],  // greyer
  [0.45, [0.06, 0.048, 0.042]],  // dark
  [0.3, [0.13, 0.086, 0.073]],  // reddish (look A: less red)
];
function pickTint(r, table) {
  let tot = 0; for (const [w] of table) tot += w;
  let x = r() * tot;
  for (const [w, c] of table) { if ((x -= w) <= 0) return c; }
  return table[0][1];
}

export function buildCobbles({ mat, quality, bounds, seed = 6101, spacing = 0.36 }) {
  const r = makeRng(seed);
  const lite = quality.id === 'medium';
  const [x0, x1, z0, z1] = bounds;
  const s = lite ? spacing * 1.15 : spacing;
  const cols = Math.ceil((x1 - x0) / s) + 3, rows = Math.ceil((z1 - z0) / (s * 0.87)) + 3;
  let seeds = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const big = r() < 0.18 ? 0.15 : 0;
    seeds.push([x0 - s + (i + (j % 2) * 0.5) * s + (r() - 0.5) * 0.95 * s, z0 - s + j * s * 0.87 + (r() - 0.5) * (0.85 + big) * s]);
  }
  const gaps = seeds.map(() => 0.003 + r() * 0.004);
  // one Lloyd relaxation: rounder, more even stones
  const relax = voronoi(seeds, cols, rows, s, null, () => 0);
  seeds = relax.map((P, i) => { if (P.length < 3) return seeds[i]; const c = centroid(P); return [seeds[i][0] + (c[0] - seeds[i][0]) * 0.45, seeds[i][1] + (c[1] - seeds[i][1]) * 0.45]; });
  const cells = voronoi(seeds, cols, rows, s, [x0, x1, z0, z1], (i) => gaps[i]);

  const buf = new Buf();
  const N = new THREE.Vector3(0, 1, 0);
  const base = -0.032;
  let count = 0;
  for (let ci = 0; ci < cells.length; ci++) {
    let P = cells[ci];
    if (P.length < 3 || area(P) < 0.004) continue;
    if (!lite) P = chaikin(P);
    count++;
    const [cx, cz] = centroid(P);
    const top = -0.009 + r() * 0.013;
    const tx = (r() - 0.5) * 0.06, tz = (r() - 0.5) * 0.06;
    const dome = 0.003 + r() * 0.008;
    const tint = pickTint(r, FLOOR_TINTS).map((v) => v * (0.85 + r() * 0.3));
    // ash / coal dust near the forge and the anvil: greyer, darker stones there
    const dF = Math.hypot((cx - 0.6) * 0.8, (cz + 2.0) * 1.1), dA = Math.hypot(cx - 0.3, cz + 0.1);
    const ash = Math.max(0, 1 - dF / 1.8) * 0.5 + Math.max(0, 1 - dA / 1.2) * 0.25;
    const L = (tint[0] + tint[1] + tint[2]) / 3;
    for (let k = 0; k < 3; k++) tint[k] = tint[k] * (1 - ash) + L * 0.8 * ash;
    const rough = 0.6 + r() * 0.3;   // final tune: matte tops (worn glossy patches come from the shader)
    const ou = r() * 7, ov = r() * 7;
    const chip = r() < 0.3 ? r() * P.length | 0 : -1;
    const hAt = (p, h) => h + tx * (p.x - cx) + tz * (p.z - cz);
    const rim = P.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const rings = [
      { inset: 0, h: base, ring: 0 },
      { inset: 0.004, h: top - 0.014, ring: 0.45 },
      { inset: 0.013, h: top - 0.0035, ring: 0.85 },
    ];
    if (!lite) rings.push({ frac: 0.5, h: top + dome * 0.65, ring: 1 });
    // tilt: applied through lump on the crown rings, plus per ring below
    pillow(buf, rim, N, {
      rings: rings.map((R) => ({ ...R })), crown: top + dome, color: tint, rough,
      uvOf: (p) => [p.x + ou, -p.z + ov],
      lump: (p) => noise3(p.x * 9, 3.1, p.z * 9) * 0.003,
      jit: (i, k) => (k === 0 ? 0 : (noise3(i * 1.7 + ci, k, 0.5) * 0.004 + (i === chip || i === chip + 1 ? 0.012 : 0))),
    });
    // tilt the stone (all vertices above the base ring) after the fact
    const nv = rim.length * rings.length + 1, start = buf.n - nv;
    for (let v = start + rim.length; v < buf.n; v++) {
      const px = buf.pos[v * 3], pz = buf.pos[v * 3 + 2];
      buf.pos[v * 3 + 1] = hAt({ x: px, z: pz }, buf.pos[v * 3 + 1]);
    }
  }
  const mesh = buf.mesh(mat, 'floor-cobbles');
  mesh.userData.stones = count;
  return mesh;
}

// ---------------- walls ----------------
// Round 7 ("room2"): tight coursed rubble in the family of the forge surround. Thin recessed joints
// (12 mm at the face + 0..3 mm chips), stones fill their cells (small corner chamfers, flat slightly
// tilted faces, a few chipped arrises), size variety (through-stones, small stacked fillers), and
// stones CUT to the openings: rect exclusions (quoins, jambs, sill, lintel, shelves, the forge mass)
// leave partial spans that get filler stones; arch exclusions (voussoir rings) are met by pushing the
// rim of each nearby stone radially onto that voussoir's extrados + one joint, so the courses die
// into the ring with no mortar field.
//
// walls: [{ axis: 'x'|'z', v, sign, a0, a1, top(a) -> y, rects: [[a0, a1, y0, y1]],
//           arches: [{ ac, ys, R, cy, t0, flip, stones: [{ t0, t1, rr }] }], courses?: [y, y, ...] }]
// axis 'z' = wall plane z = v (back/front), a = world x; axis 'x' = plane x = v, a = world z.
// arch: centre (ac, ys + cy) in wall coords (cy < 0: segmental), intrados R, springing angle t0,
// local x = (flip ? -1 : 1) * (a - ac); stones = the voussoirs' angle ranges and ring depths.
// final tune: one stone family (warm grey .. grey-brown); variety comes from value + roughness, not hue
const WALL_TINTS = [
  [1.0, [0.12, 0.1, 0.088]],
  [0.6, [0.112, 0.1, 0.092]],   // slightly cooler grey
  [0.45, [0.124, 0.1, 0.086]],   // grey-brown
  [0.4, [0.07, 0.061, 0.055]],  // dark
  [0.25, [0.122, 0.098, 0.086]],  // warm grey
];
const J = 0.006; // half joint

function archHit(A, a, y) {
  if (y <= A.ys) return null;
  const x = (A.flip ? -1 : 1) * (a - A.ac), yl = y - (A.ys + A.cy);
  const th = Math.atan2(yl, x);
  if (th < A.t0 || th > Math.PI - A.t0) return null;
  let rr = A.stones[A.stones.length - 1].rr;
  for (const s of A.stones) if (th >= s.t0 && th < s.t1) { rr = s.rr; break; }
  return { x, yl, r: Math.hypot(x, yl), Ro: A.R + rr + (A.gap ?? 0.007) };
}
const polyArea = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } return Math.abs(s) / 2; };

export function buildWallBlocks({ mat, quality, walls, seed = 7207, y0 = 0.24 }) {
  const r = makeRng(seed);
  const lite = quality.id === 'medium';
  const grp = new THREE.Group(); grp.name = 'wall-blocks';
  let count = 0, tris = 0;
  for (const W of walls) {
    const buf = new Buf(); // one mesh per wall so walls behind the camera are frustum-culled
    const N = W.axis === 'z' ? new THREE.Vector3(0, 0, W.sign) : new THREE.Vector3(W.sign, 0, 0);
    const P3 = (a, y, h) => (W.axis === 'z' ? new THREE.Vector3(a, y, W.v + W.sign * h) : new THREE.Vector3(W.v + W.sign * h, y, a));
    const aOf = (p) => (W.axis === 'z' ? p.x : p.z);
    const rects = W.rects || W.holes || [];
    const arches = (W.arches || []).map((A) => {
      const rrMin = Math.min(...A.stones.map((s) => s.rr)), rrMax = Math.max(...A.stones.map((s) => s.rr));
      return { ...A, Rmin: A.R + rrMin, Rmax: A.R + rrMax + 0.02, crown: A.ys + A.cy + A.R + rrMax + 0.02 };
    });
    const ymax = Math.max(W.top(W.a0), W.top(W.a1), W.top((W.a0 + W.a1) / 2));
    const wseed = r() * 40;

    const stone = (ca0, ca1, sy0, sy1) => {
      const b0 = ca0 + J, b1 = ca1 - J, by0 = sy0 + J;
      const by1 = Math.min(sy1 - J, W.top(b0), W.top(b1));
      if (by1 - by0 < 0.06 || b1 - b0 < 0.06) return;
      const near = arches.some((A) => b1 > A.ac - A.Rmax && b0 < A.ac + A.Rmax && by1 > A.ys && by0 < A.crown);
      const step = near ? 0.045 : 0.2;
      // rim: chamfered corners (small; now and then a broken corner), edges subdivided, jittered inward
      const C = [[b0, by0], [b1, by0], [b1, by1], [b0, by1]];
      const ch = C.map(() => (r() < 0.12 ? 0.025 + r() * 0.02 : 0.005 + r() * 0.01));
      let pts = [];
      for (let k = 0; k < 4; k++) {
        const A0 = C[k], A1 = C[(k + 1) % 4];
        const L = Math.hypot(A1[0] - A0[0], A1[1] - A0[1]);
        const dx = (A1[0] - A0[0]) / L, dy = (A1[1] - A0[1]) / L;
        const c0 = Math.min(ch[k], L * 0.3), c1 = Math.min(ch[(k + 1) % 4], L * 0.3);
        // small chamfers: one rim point at the (slightly cut) corner; broken corners: two points
        const b0k = ch[k] > 0.02, b1k = ch[(k + 1) % 4] > 0.02;
        const s0 = b0k ? [A0[0] + dx * c0, A0[1] + dy * c0] : [A0[0] + (dx - dy) * c0 * 0.5, A0[1] + (dy + dx) * c0 * 0.5];
        const s1 = [A1[0] - dx * c1, A1[1] - dy * c1];
        const n = Math.max(1, Math.ceil((L - c0 - c1) / step));
        for (let i = 0; i < n + (b1k ? 1 : 0); i++) {
          const t = i / n, jin = (i === 0 || i === n) ? 0 : 0.0015 + r() * 0.0045; // inward = left of the CCW edge
          pts.push([s0[0] + (s1[0] - s0[0]) * t - dy * jin, s0[1] + (s1[1] - s0[1]) * t + dx * jin]);
        }
      }
      // smooth warp of the wall plane: course lines undulate, vertical joints lean, every stone gets an
      // irregular outline, yet neighbours share their joint curve (one continuous map), so joints stay thin.
      // Fades out within 0.3 m of an opening so the cut faces stay tight on the quoins / jambs / ring.
      pts = pts.map(([pa, py]) => {
        let dm = 9;
        for (const [x0, x1, yy0, yy1] of rects) dm = Math.min(dm, Math.hypot(Math.max(x0 - pa, 0, pa - x1), Math.max(yy0 - py, 0, py - yy1)));
        for (const A of arches) dm = Math.min(dm, Math.max(0, Math.hypot(pa - A.ac, py - (A.ys + A.cy)) - A.Rmax));
        const k = THREE.MathUtils.smoothstep(dm, 0.03, 0.3);
        return [pa + k * 0.026 * noise3(pa * 2.3, py * 2.3, wseed), py + k * 0.03 * noise3(pa * 1.6 + 5.1, py * 1.9, wseed + 3.7)];
      });
      const area0 = polyArea(pts);
      if (near) {
        pts = pts.map(([pa, py]) => {
          for (const A of arches) {
            const h = archHit(A, pa, py);
            if (h && h.r < h.Ro) { const k = h.Ro / Math.max(1e-4, h.r); return [A.ac + (A.flip ? -1 : 1) * h.x * k, A.ys + A.cy + h.yl * k]; }
          }
          return [pa, py];
        });
        // drop collapsed points, then stones the ring ate
        pts = pts.filter((p, i) => { const q = pts[(i + 1) % pts.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.004; });
        const a1 = polyArea(pts);
        if (pts.length < 3 || a1 < 0.012 || a1 < area0 * 0.3) return;
      }
      count++;
      const rim = pts.map(([pa, py]) => P3(pa, py, 0));
      const ac = (b0 + b1) / 2, yc = (by0 + by1) / 2;
      const d = 0.026 + r() * 0.022;
      const ta = (r() - 0.5) * 0.022, ty = (r() - 0.5) * 0.032; // face tilt (m per m)
      const tint = pickTint(r, WALL_TINTS).map((v) => v * (0.8 + r() * 0.66));
      const ou = r() * 7, ov = r() * 7, sd = r() * 50;
      const chipA = (r() * rim.length) | 0, chipB = r() < 0.5 ? (r() * rim.length) | 0 : -9, chipK = 0.008 + r() * 0.01;
      const rings = [
        { inset: 0, h: -0.004, ring: 0 },
        { inset: 0.004, h: d * 0.55, ring: 0.45 },
        { inset: 0.013, h: d * 0.88, ring: 0.85 },
      ];
      if (!lite) rings.push({ inset: 0.032, h: d, ring: 0.95 });
      const before = buf.idx.length;
      pillow(buf, rim, N, {
        rings, crown: d + 0.003 + r() * 0.006, color: tint, rough: 0.78 + r() * 0.22,
        uvOf: (p) => (W.axis === 'z' ? [p.x * W.sign + ou, p.y + ov] : [-p.z * W.sign + ou, p.y + ov]),
        lump: (p) => ta * (aOf(p) - ac) + ty * (p.y - yc) + noise3(p.x * 5 + sd, p.y * 5, p.z * 5) * 0.007 + noise3(p.x * 14, p.y * 14 + sd, p.z * 14) * 0.0025,
        jit: (i, k) => (k < 2 ? 0 : noise3(i * 2.3 + count, k * 1.3, 0.7) * 0.002 + (Math.abs(i - chipA) <= 1 || Math.abs(i - chipB) <= 1 ? chipK : 0)),
      });
      tris += (buf.idx.length - before) / 3;
    };

    let y = W.courses ? W.courses[0] : y0, ci = 0;
    while (y < ymax - 0.1) {
      const cy0 = y;
      const cy1 = W.courses && ci + 1 < W.courses.length ? W.courses[ci + 1] : y + (r() < 0.15 ? 0.15 + r() * 0.04 : 0.2 + r() * 0.15);
      const A0 = W.a0 + (ci % 2 ? -0.05 : -0.2), A1 = W.a1 + 0.1;
      // exclusions overlapping this course: [ea0, ea1, ey0, ey1]
      const ex = [];
      for (const [ra0, ra1, ry0, ry1] of rects) if (ry1 > cy0 + 0.004 && ry0 < cy1 - 0.004) ex.push([ra0, ra1, Math.max(cy0, ry0), Math.min(cy1, ry1)]);
      const breaks = [];
      for (const A of arches) {
        if (cy1 <= A.ys || cy0 >= A.crown) continue;
        breaks.push(A.ac);
        const yl = cy1 - 0.004 - (A.ys + A.cy);
        if (yl < A.Rmin) {
          const half = Math.min(Math.sqrt(A.Rmin * A.Rmin - yl * yl), yl / Math.tan(A.t0));
          ex.push([A.ac - half, A.ac + half, Math.max(cy0, A.ys), cy1]);
        }
      }
      const xs = [...new Set([A0, A1, ...ex.flatMap((e) => [e[0], e[1]]), ...breaks].map((v) => Math.min(A1, Math.max(A0, v))))].sort((p, q) => p - q);
      // columns -> free vertical spans, merged into runs
      const runs = [];
      for (let i = 0; i < xs.length - 1; i++) {
        const xa = xs[i], xb = xs[i + 1];
        if (xb - xa < 1e-4) continue;
        const mid = (xa + xb) / 2;
        const cov = ex.filter((e) => e[0] < mid && e[1] > mid).map((e) => [e[2], e[3]]).sort((p, q) => p[0] - q[0]);
        const spans = []; let s = cy0;
        for (const [e0, e1] of cov) { if (e0 > s) spans.push([s, e0]); s = Math.max(s, e1); }
        if (s < cy1) spans.push([s, cy1]);
        const key = spans.map((p) => p.map((v) => v.toFixed(4)).join(':')).join('|');
        const last = runs[runs.length - 1];
        if (last && last.key === key && Math.abs(last.xb - xa) < 1e-6 && !breaks.some((b) => Math.abs(b - xa) < 1e-6)) last.xb = xb;
        else runs.push({ xa, xb, key, spans });
      }
      for (const R of runs) for (const [sy0, sy1] of R.spans) {
        if (sy1 - sy0 < 0.07 || R.xb - R.xa < 0.08) continue;
        const full = sy1 - sy0 > cy1 - cy0 - 0.001;
        let s = R.xa;
        while (R.xb - s > 0.07) {
          const q = r();
          let len = !full ? 0.16 + r() * 0.22 : q < 0.07 ? 0.85 + r() * 0.3 : q < 0.25 ? 0.18 + r() * 0.14 : 0.32 + r() * 0.4;
          if (R.xb - s - len < 0.16) len = R.xb - s;
          if (full && len < 0.34 && sy1 - sy0 > 0.25 && r() < 0.35) {
            const ym = sy0 + (sy1 - sy0) * (0.4 + r() * 0.2);
            stone(s, s + len, sy0, ym); stone(s, s + len, ym, sy1);
          } else stone(s, s + len, sy0, sy1);
          s += len;
        }
      }
      y = cy1; ci++;
    }
    if (buf.idx.length) { const m = buf.mesh(mat, 'wall-blocks'); grp.add(m); }
  }
  grp.userData.stones = count; grp.userData.tris = tris;
  return grp;
}

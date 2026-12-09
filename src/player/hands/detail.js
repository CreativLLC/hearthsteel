// Per-vertex leather detail attributes (seams, stitches, folds, convexity, grime) baked from SDF
// data. Pure geometry code: no textures or DOM, so the meshing worker can import it.
import * as THREE from 'three';
import { polyDist, clamp } from './sdf.js';

// Fill default detail attributes on a geometry that has none (so un-detailed meshes render clean).
export function ensureDetail(g) {
  const n = g.attributes.position.count;
  if (!g.attributes.aDet) { const a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a[i * 4] = 1; g.setAttribute('aDet', new THREE.BufferAttribute(a, 4)); }
  if (!g.attributes.aFold) g.setAttribute('aFold', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
  if (!g.attributes.aKind) g.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}

// Bake detail attributes from SDF + seam polylines.
// seams: [{ pts: [[x,y,z]...], kind: 1|2 }], folds: fn(x,y,z) -> [ax, ay, az, strength] or null,
// conv: Float32Array of SDF Laplacian; convScale maps it to -1..1; grime: fn(x,y,z) -> 0..1.
export function bakeDetail(g, { seams = [], folds = null, conv = null, convScale = 1 / 400, grime = null, seamWidth = 0.006 } = {}) {
  const P = g.attributes.position, n = P.count;
  const det = new Float32Array(n * 4), fold = new Float32Array(n * 4), kind = new Float32Array(n);
  const o = { d: 0, s: 0 };
  // per-seam bounding boxes (grown by the reach that matters): far seams are skipped
  const reach = Math.max(seamWidth, 0.012);
  const boxes = seams.map((sm) => {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const p of sm.pts) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p[k] - reach); b[k + 3] = Math.max(b[k + 3], p[k] + reach); }
    return b;
  });
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    let bd = 1, bs = 0, bk = 0;
    for (let si = 0; si < seams.length; si++) {
      const sm = seams[si], b = boxes[si];
      if (x < b[0] || y < b[1] || z < b[2] || x > b[3] || y > b[4] || z > b[5]) continue;
      polyDist(x, y, z, sm.pts, o);
      if (o.d < bd) { bd = o.d; bs = o.s + (sm.s0 || 0); bk = sm.kind; }
    }
    if (bd > seamWidth) bk = 0;
    det[i * 4] = bd; det[i * 4 + 1] = bs;
    det[i * 4 + 2] = conv ? clamp(conv[i] * convScale, -1, 1) : 0;
    det[i * 4 + 3] = grime ? grime(x, y, z) : 0;
    kind[i] = bk;
    const f = folds ? folds(x, y, z) : null;
    if (f) { fold[i * 4] = f[0]; fold[i * 4 + 1] = f[1]; fold[i * 4 + 2] = f[2]; fold[i * 4 + 3] = f[3]; }
  }
  g.setAttribute('aDet', new THREE.BufferAttribute(det, 4));
  g.setAttribute('aFold', new THREE.BufferAttribute(fold, 4));
  g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  return g;
}

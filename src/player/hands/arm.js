// Forearm dressing (rigid, parented to the forearm bone): leather bracer with whip-stitched edges,
// a strap with a forged steel buckle, and the rolled-up wool sleeve behind it. All SDF meshes.
// Forearm space: x from the elbow (0) to the wrist (FOREARM_LEN), palm-down: wider in z.
import * as THREE from 'three';
import { meshSDF, curvature, ellTube, sdRoundBox, capsule, smin, smax, mix, clamp, noise3 } from './sdf.js';
import { bakeDetail } from './detail.js';

const ring = (x, ry, rz, n = 80) => {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pts.push([x, Math.cos(a) * ry, Math.sin(a) * rz]); }
  return pts;
};
// Push polyline points onto the zero surface of f.
function project(f, pts) {
  return pts.map((p) => {
    let [x, y, z] = p;
    for (let i = 0; i < 6; i++) {
      const d = f(x, y, z), e = 0.0005;
      let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1;
      x -= (gx / l) * d; y -= (gy / l) * d; z -= (gz / l) * d;
    }
    return [x, y, z];
  });
}

export const BUCKLE_ANGLE = 0.55; // around the forearm from +Y (back) toward +Z (outer side)
const STRAP_X = 0.098;

export function buildBracer() {
  const ryF = (u) => mix(0.0425, 0.0405, u), rzF = (u) => mix(0.0505, 0.0475, u);
  const outer = (x, y, z) => ellTube(x, y, z, 0.035, 0.165, ryF, rzF, 0.0035);
  const inner = (x, y, z) => ellTube(x, y, z, 0.02, 0.17, (u) => ryF(u) - 0.0065, (u) => rzF(u) - 0.0065, 0.002);
  const strapO = (x, y, z) => ellTube(x, y, z, STRAP_X - 0.0125, STRAP_X + 0.0125, 0.0462, 0.0542, 0.0018);
  const f = (x, y, z) => {
    let d = smax(outer(x, y, z) + noise3(x * 60, y * 60, z * 60) * 0.0005, -inner(x, y, z), 0.0015);
    // raised edge rolls
    for (const ex of [0.037, 0.162]) {
      const u = clamp((ex - 0.035) / 0.13, 0, 1);
      const k = Math.hypot(y / ryF(u), z / rzF(u));
      d = smin(d, Math.hypot((k - 1) * 0.045, x - ex) - 0.0026, 0.0015);
    }
    d = smin(d, smax(strapO(x, y, z), -inner(x, y, z), 0.001), 0.0012);
    return d;
  };
  const g = meshSDF(f, [0.025, -0.06, -0.068], [0.175, 0.06, 0.068], 0.0019);
  const seams = [
    { pts: project(f, ring(0.044, 0.044, 0.052, 96)), kind: 2 },
    { pts: project(f, ring(0.155, 0.042, 0.049, 96)), kind: 2 },
    { pts: project(f, ring(STRAP_X - 0.0095, 0.047, 0.055, 96)), kind: 1 },
    { pts: project(f, ring(STRAP_X + 0.0095, 0.047, 0.055, 96)), kind: 1 },
  ];
  const conv = curvature(g, f, 0.003);
  const grime = (x, y, z) => clamp(-y / 0.04, 0, 1) * 0.3;
  bakeDetail(g, { seams, conv, convScale: 1 / 500, grime, seamWidth: 0.0065 });
  return g;
}

// Forged buckle frame + prong, in buckle space (x along the forearm, y out of the strap, z around).
export function buildBuckle() {
  const f = (x, y, z) => {
    const outer = sdRoundBox(x, y, z, 0.0175, 0.0032, 0.0145, 0.0028);
    const hole = sdRoundBox(x, y, z, 0.0105, 0.01, 0.0085, 0.002);
    let d = smax(outer, -hole, 0.0012);
    const prong = capsule(x, y, z, [-0.0135, 0.0025, 0], [0.0145, 0.0048, 0], 0.0019, 0.0016);
    d = Math.min(d, prong);
    d += noise3(x * 500, y * 500, z * 500) * 0.00012;
    return d;
  };
  const g = meshSDF(f, [-0.022, -0.006, -0.019], [0.022, 0.009, 0.019], 0.0006);
  const conv = curvature(g, f, 0.0012);
  const w = new Float32Array(g.attributes.position.count);
  for (let i = 0; i < w.length; i++) w[i] = clamp(conv[i] / 900, 0, 1);
  g.setAttribute('wear', new THREE.BufferAttribute(w, 1));
  return g;
}

export function buildSleeve() {
  const f = (x, y, z) => {
    const a = Math.atan2(z, y);
    const fold = Math.sin(a * 5 + x * 40) * 0.0025 + noise3(x * 30, a * 2, 0.5) * 0.003;
    let d = ellTube(x, y, z, -0.16, 0.06, (u) => mix(0.05, 0.046, u) + fold, (u) => mix(0.058, 0.053, u) + fold, 0.006);
    // rolled cuff: two fat rolls
    for (const [rx, r] of [[0.032, 0.0115], [0.052, 0.0095]]) {
      const k = Math.hypot(y / (0.05 + fold * 0.5), z / (0.057 + fold * 0.5));
      d = smin(d, Math.hypot((k - 1) * 0.05, x - rx) - r + noise3(a * 3, rx * 50, 1) * 0.002, 0.006);
    }
    return d;
  };
  const g = meshSDF(f, [-0.17, -0.075, -0.082], [0.075, 0.075, 0.082], 0.0032);
  const conv = curvature(g, f, 0.004);
  const grime = (x, y, z) => clamp((0.04 - x) / 0.2, 0, 1) * 0.5;
  bakeDetail(g, { seams: [], conv, convScale: 1 / 300, grime });
  return g;
}

export function bucklePlacement(a = BUCKLE_ANGLE) {
  const R = 0.0475;
  const pos = new THREE.Vector3(STRAP_X, Math.cos(a) * R * 1.02, Math.sin(a) * R * 1.12);
  const n = new THREE.Vector3(0, Math.cos(a), Math.sin(a));
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
  return { pos, q };
}

// Wrist strap around the glove's gauntlet cuff (like the reference: strap + steel buckle right
// behind the hand). Cheap lathe band (no SDF), in forearm space; the cuff is a cone, so is the band.
// hx is hand space (x - FOREARM_LEN); radii follow glove.js cuffOuter + leather thickness.
const CUFF = { x0: -0.066, x1: -0.042, L: 0.27 };
const cuffR = (hx) => {
  const u = clamp((hx + 0.092) / 0.096, 0, 1), k = Math.pow(u, 0.75);
  return [mix(0.047, 0.0285, k) + 0.0028, mix(0.054, 0.0355, k) + 0.0028];
};
export function buildCuffStrap() {
  const h = CUFF.x1 - CUFF.x0;
  const g = new THREE.CylinderGeometry(1, 1, h, 72, 10, true);
  g.rotateZ(-Math.PI / 2);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), hx = CUFF.x0 + (x + h / 2);
    const [ry, rz] = cuffR(hx);
    // slightly domed band (thicker in the middle), soft edges
    const t = (x + h / 2) / h, bulge = 1 + 0.035 * Math.sin(Math.PI * t);
    P.setXYZ(i, CUFF.L + hx, P.getY(i) * ry * bulge, P.getZ(i) * rz * bulge);
  }
  g.computeVertexNormals();
  const ring = (hx, n = 96) => { const [ry, rz] = cuffR(hx); const pts = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pts.push([CUFF.L + hx, Math.cos(a) * ry * 1.02, Math.sin(a) * rz * 1.02]); } return pts; };
  bakeDetail(g, { seams: [{ pts: ring(CUFF.x0 + 0.0035), kind: 1 }, { pts: ring(CUFF.x1 - 0.0035), kind: 1 }], seamWidth: 0.006 });
  return g;
}
export function cuffBucklePlacement(a = BUCKLE_ANGLE) {
  const hx = (CUFF.x0 + CUFF.x1) / 2, [ry, rz] = cuffR(hx);
  const n = new THREE.Vector3(0, Math.cos(a) / ry, Math.sin(a) / rz).normalize();
  const pos = new THREE.Vector3(CUFF.L + hx, Math.cos(a) * ry * 1.06, Math.sin(a) * rz * 1.06);
  // buckle frame: x along the arm, y out of the strap
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
  return { pos, q };
}

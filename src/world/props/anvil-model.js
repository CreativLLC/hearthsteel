// London-pattern anvil as one smooth SDF mesh (Surface Nets), with wear/grime vertex attributes.
// Local frame: feet on y = 0, face on y = FACE_Y, long axis X (horn toward -X, heel toward +X).
import * as THREE from 'three';
import { meshSDF, curvature, sdRoundBox, smin, smax, clamp } from './sdf.js';
import { noise3 } from './shapes.js';

export const ANVIL = { faceY: 0.32, faceX: [-0.125, 0.33], faceHalfZ: 0.072, hornTipX: -0.47, hardyX: 0.255, pritchelX: 0.18 };

const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function anvilSDF(x, y, z) {
  // --- top block (face + heel) ---
  const hzTop = 0.074 - 0.012 * ss(0.16, 0.34, x) - 0.008 * (1 - ss(0.2, 0.31, y));
  let body = sdRoundBox(x - 0.1025, y - 0.255, z, 0.2275, 0.065, hzTop, 0.007);
  const under = 0.205 + 0.06 * ss(0.08, 0.34, x);       // heel underside sweeps up
  body = smax(body, under - y, 0.012);
  // heel end slightly rounded in plan
  // --- table / step (lower than the face) ---
  const table = sdRoundBox(x + 0.17, y - 0.268, z, 0.05, 0.025, 0.062 - 0.012 * ss(-0.15, -0.22, x), 0.006);
  // --- horn: tapered, drooping round cone toward -X ---
  const u = clamp((-0.175 - x) / 0.295, 0, 1);
  const r = 0.074 * Math.pow(1 - u, 0.85) + 0.007;
  const yc = 0.289 - r * 0.92 - 0.012 * u * u;
  let horn = Math.hypot((y - yc) * 1.0, z * 1.08) - r;
  horn = smax(horn, x - (-0.15), 0.01);                    // stop inside the table
  horn = smax(horn, -0.47 - x, 0.004);                     // rounded tip
  // --- waist: pinched pillar ---
  const tw = (y - 0.145) / 0.085;
  const hxW = 0.08 + 0.09 * tw * tw * (tw > 0 ? 1.2 : 1.0);
  const hzW = 0.05 + 0.045 * tw * tw;
  const waist = sdRoundBox(x - 0.035, y - 0.145, z, hxW, 0.09, hzW, 0.014);
  // --- feet: spread base with arched cut-outs leaving four feet ---
  const fy = clamp(y / 0.08, 0, 1);
  let feet = sdRoundBox(x - 0.03, y - 0.04, z, 0.215 - 0.045 * fy, 0.04, 0.135 - 0.04 * fy, 0.014);
  feet = smax(feet, -(Math.hypot(x - 0.03, y + 0.02) - 0.085), 0.012);
  feet = smax(feet, -(Math.hypot(z, y + 0.03) - 0.055), 0.01);
  // --- union with fillets ---
  let d = smin(body, table, 0.004);
  d = smin(d, horn, 0.035);
  d = smin(d, waist, 0.05);
  d = smin(d, feet, 0.04);
  // --- hardy (square) and pritchel (round) holes through the heel ---
  const hardy = Math.max(Math.abs(x - 0.255), Math.abs(z)) - 0.0135;
  d = smax(d, -hardy, 0.002);
  const pritchel = Math.hypot(x - 0.18, z) - 0.0095;
  d = smax(d, -pritchel, 0.002);
  // --- hammered surface on sides (keep the face flat) ---
  const side = 1 - ss(0.305, 0.316, y);
  if (side > 0) d += side * (noise3(x * 70, y * 70, z * 70) * 0.0009 + noise3(x * 18 + 3, y * 18, z * 18) * 0.0012);
  return d;
}

export function buildAnvilGeometry({ cell = 0.0042 } = {}) {
  const g = meshSDF(anvilSDF, [-0.5, -0.01, -0.15], [0.37, 0.335, 0.15], cell);
  const lap = curvature(g, anvilSDF, 0.005);
  const P = g.attributes.position, N = g.attributes.normal;
  const wear = new Float32Array(P.count), grime = new Float32Array(P.count);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), ny = N.getY(i);
    const scuff = noise3(x * 45, z * 45, 7) * 0.5 + 0.5;
    let w = ss(35, 150, lap[i]) * (0.7 + 0.3 * scuff);
    if (ny > 0.96 && y > 0.314) w = Math.max(w, 0.5 + 0.35 * scuff);          // polished face
    if (ny > 0.96 && y > 0.285 && x < -0.12 && x > -0.21) w = Math.max(w, 0.3 + 0.3 * scuff); // table
    if (x < -0.2 && ny > 0.4) w = Math.max(w, 0.35 * ny * scuff);           // horn top rubbed
    let gr = ss(-15, -90, lap[i]) * 0.8 + (1 - ss(0.0, 0.16, y)) * 0.35;
    gr += Math.max(0, noise3(x * 20, y * 20, z * 20 + 5)) * 0.25 * (1 - w);
    wear[i] = clamp(w, 0, 1); grime[i] = clamp(gr, 0, 1);
  }
  g.setAttribute('wear', new THREE.BufferAttribute(wear, 1));
  g.setAttribute('grime', new THREE.BufferAttribute(grime, 1));
  // meter UVs by projection
  const uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i));
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    if (ay >= ax && ay >= az) { uv[i * 2] = x; uv[i * 2 + 1] = z; } else if (ax >= az) { uv[i * 2] = z; uv[i * 2 + 1] = y; } else { uv[i * 2] = x; uv[i * 2 + 1] = y; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aAUv', g.attributes.uv);
  return g;
}

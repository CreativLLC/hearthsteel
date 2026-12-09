// Hand-tool geometry (pure: SDF meshing + baked wear/scale attributes, no materials or DOM, so the
// meshing worker can build it): forging hammer head + hickory handle, tongs half, rivet.
import * as THREE from 'three';
import { meshSDF, curvature, capsule, sdRoundBox, ellTube, smin, smax, clamp, mix, sstep, noise3 } from './sdf.js';

function attr(g, name, arr, size = 1) { g.setAttribute(name, new THREE.BufferAttribute(arr, size)); }

// ---------- hammer ----------
// Hammer space: handle along +X from the butt (0) to the head; head centre at HEAD_X; the striking
// face points -Y (FACE_Y below the handle axis).
export const HAMMER = { len: 0.37, headX: 0.335, faceY: -0.118, topY: 0.102 };

// Big hand-forged cross-peen sledge head (viewmodel scale, cheated a little large): a tall block that
// tapers from a wide struck face to a narrower peen, heavy 45-degree chamfers down all four corners
// (two light-catching facets beside every cheek), crowned cheeks, a bevelled rim round a domed
// polished face, chipped corners, an eye collar where the handle enters and the wedge on the far side.
export function buildHammer() {
  const H = HAMMER;
  const HW = 0.046;                       // half width of the block at the face
  const CL = 0.024;                       // chamfer leg (corner cut) in meters
  const half = (H.topY - H.faceY) / 2, yMid = (H.faceY + H.topY) / 2;
  const wAt = (t) => HW * (1.04 - 0.12 * t);                         // taper toward the peen
  // deterministic chips on the corner chamfers and the face rim: [hx, y, z, r]
  const CHIPS = [];
  let sd = 11;
  const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  for (let i = 0; i < 22; i++) {
    const sx = rnd() < 0.5 ? -1 : 1, sz = rnd() < 0.5 ? -1 : 1;
    if (i < 12) {
      // bites out of the chamfer's arris (the line where the chamfer meets a side), not mid-facet
      const y = H.faceY + 0.03 + rnd() * 0.15, t = (y - H.faceY) / (H.topY - H.faceY), w = wAt(t);
      const onX = rnd() < 0.5, a = w + 0.001, b = w - CL + 0.001;
      CHIPS.push([sx * (onX ? a : b), y, sz * (onX ? b : a), 0.0022 + rnd() * 0.0025]);
    } else {
      const a = rnd() * Math.PI * 2, rr = HW * (0.92 + 0.12 * rnd());
      CHIPS.push([Math.cos(a) * rr, H.faceY + 0.006 + rnd() * 0.004, Math.sin(a) * rr, 0.0035 + rnd() * 0.0035]);
    }
  }
  const head = (x, y, z) => {
    const hx = x - H.headX;
    const yy = y - yMid;
    const t = (y - H.faceY) / (H.topY - H.faceY);      // 0 face .. 1 peen
    const bound = sdRoundBox(hx, yy, z, HW * 1.15, half, HW * 1.15, 0);
    if (bound > 0.006) return bound;                     // far from the head: cheap bound
    // broad forged facets: low frequency, flat-ish (no lumps)
    const lump = noise3(x * 22, y * 14, z * 22) * 0.0011 + noise3(x * 70, y * 70, z * 70) * 0.00025;
    const w = wAt(Math.min(1, Math.max(0, t)));
    const sx = w * (1 - 0.6 * sstep(0.62, 1.0, t));      // cross peen: narrows along the handle
    const sz = w * (1 - 0.04 * sstep(0.62, 1.0, t));
    // crowned cheeks: a few mm proud in the middle of every side
    const crown = 0.0022 * (1 - (yy / half) ** 2);
    let d = sdRoundBox(hx, yy, z, sx, half, sz, 0.0025) - crown;
    // heavy corner chamfers (flat 45-degree facets)
    const oct = (Math.abs(hx) + Math.abs(z) - (sx + sz - CL)) * 0.7071 - crown * 0.6;
    d = smax(d, oct, 0.0018) + lump;
    // bevelled rim round the struck face (45 degrees, ~10 mm) and a slightly domed face
    const fc = y - H.faceY;
    const rimE = Math.max(Math.abs(hx) - sx, Math.abs(z) - sz, (Math.abs(hx) + Math.abs(z) - (sx + sz - CL)) * 0.7071);
    d = smax(d, (rimE + 0.010 - fc) * 0.7071, 0.0015);
    d = smax(d, -fc + (hx * hx + z * z) * 1.5, 0.002);
    // rounded peen edge
    d = smax(d, y - H.topY + (z * z) * 2.0, 0.003);
    // eye collar: a slightly raised boss round the handle on both eye faces
    const eyeE = Math.hypot(y / 0.024, z / 0.019) - 1;
    const boss = Math.max(eyeE * 0.02, Math.abs(hx) - (sx + 0.0025));
    d = smin(d, boss, 0.003);
    // the eye itself: a dark slot round the wood, a few mm deep
    const slot = Math.max(Math.hypot(y / 0.0185, z / 0.0145) - 1, -(Math.abs(hx) - sx + 0.004) / 0.02) * 0.018;
    d = smax(d, -slot, 0.0008);
    // chipped edges
    let ch = 1;
    for (const c of CHIPS) ch = Math.min(ch, Math.hypot(hx - c[0], y - c[1], z - c[2]) - c[3]);
    d = smax(d, -ch, 0.0012);
    return d;
  };
  const handle = (x, y, z) => {
    const u = clamp(x / H.headX, 0, 1);
    const ry = mix(0.0195, 0.0158, sstep(0.2, 0.75, u)) + 0.0026 * (1 - sstep(0.0, 0.1, u));
    const rz = mix(0.0148, 0.0122, sstep(0.2, 0.75, u)) + 0.002 * (1 - sstep(0.0, 0.1, u));
    const g = noise3(x * 25, y * 25, z * 25) * 0.0005;
    return ellTube(x, y, z, 0.0, H.headX + 0.05, ry, rz, 0.007) + g;
  };
  const wedge = (x, y, z) => sdRoundBox(x - H.headX - 0.049, y, z, 0.004, 0.0125, 0.003, 0.001);
  const fHead = (x, y, z) => Math.min(head(x, y, z), 1);
  const gh = meshSDF(fHead, [H.headX - 0.062, H.faceY - 0.008, -0.062], [H.headX + 0.062, H.topY + 0.008, 0.062], 0.002);
  const conv = curvature(gh, fHead, 0.0018);
  const P = gh.attributes.position, n = P.count;
  const wear = new Float32Array(n), scale = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    let w = sstep(200, 1000, conv[i]) * 0.75;
    const hx = x - H.headX, tt = (y - H.faceY) / (H.topY - H.faceY), ww = HW * (1.04 - 0.12 * tt);
    if (Math.abs(hx) + Math.abs(z) > 2 * ww - 0.026 && y > H.faceY + 0.012) w = Math.max(w, 0.4);   // chamfer facets: handled, smoother
    if (y < H.faceY + 0.004) w = Math.max(w, 0.95);                 // struck face, bright
    else if (y < H.faceY + 0.012) w = Math.max(w, 0.55);            // the bevelled rim, worn
    if (y > H.topY - 0.004) w = Math.max(w, 0.6);                   // peen edge
    let s = (1 - w) * (0.3 + 0.55 * sstep(-0.3, 0.6, noise3(x * 60, y * 60, z * 60)));
    s *= sstep(H.faceY + 0.006, H.faceY + 0.022, y);
    wear[i] = clamp(w, 0, 1); scale[i] = clamp(s, 0, 1);
  }
  attr(gh, 'aWear', wear); attr(gh, 'aScale', scale);

  const fWood = (x, y, z) => Math.min(handle(x, y, z), wedge(x, y, z) + 0.0);
  const gw = meshSDF(fWood, [-0.01, -0.026, -0.021], [H.headX + 0.058, 0.026, 0.021], 0.0017);
  const W = gw.attributes.position, m = W.count;
  const uv = new Float32Array(m * 2), grip = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    const x = W.getX(i), y = W.getY(i), z = W.getZ(i);
    uv[i * 2] = x * 1.6; uv[i * 2 + 1] = Math.atan2(z, y) * 0.03 + 0.3;
    grip[i] = (1 - sstep(0.08, 0.2, x)) * 0.8 + sstep(H.headX - 0.03, H.headX - 0.005, x) * 0.5;
  }
  attr(gw, 'aWoodUV', uv, 2); attr(gw, 'aGrip', grip);
  return { headGeo: gh, woodGeo: gw };
}

// ---------- tongs ----------
// Tongs space: rivet at origin, axis Z; jaws toward +X, reins toward -X (to REIN_END).
export const TONGS = { reinEnd: -0.42, jawEnd: 0.1, gap: 0.0052, bitX: 0.07 };

// Flat forged bar from a to b (in the XY plane at depth zc): rectangular section half-thickness
// hv0..hv1 (in plane) x hw (along z), chamfered long edges (ch), squared ends.
function bar(x, y, z, a, b, hv0, hv1, hw, zc, ch) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L;
  const px = x - a[0], py = y - a[1];
  const u = px * ux + py * uy, v = -px * uy + py * ux, w = z - zc;
  const t = clamp(u / L, 0, 1), hv = hv0 + (hv1 - hv0) * t;
  const qu = Math.abs(u - L / 2) - L / 2, qv = Math.abs(v) - hv, qw = Math.abs(w) - hw;
  const box = Math.hypot(Math.max(qu, 0), Math.max(qv, 0), Math.max(qw, 0)) + Math.min(Math.max(qu, qv, qw), 0);
  const cham = (Math.abs(v) - hv + Math.abs(w) - hw + ch) * 0.7071;
  return Math.max(box, cham);
}

// Heavy forged tongs (viewmodel scale): flat rectangular reins with hammer facets and chamfered
// edges, a round boss with a domed rivet, flat bits with a V-groove that clamps the tang.
export function buildTongsHalf() {
  const T = TONGS;
  // one half: upper jaw (+Y) crossing to the lower rein (-Y); lap joint on +Z
  const zo = 0.0062;
  const f = (x, y, z) => {
    // hammer facets: broad planar-ish dents (low frequency, small amplitude), no lumps
    const fac = noise3(x * 38, y * 9, z * 9) * 0.0006 + noise3(x * 90 + 3, y * 20, z * 20) * 0.00018;
    const zr = zo * 0.5 * (1 + x / 0.42);
    let d = bar(x, y, z, [-0.012, -0.006], [-0.14, -0.019], 0.0072, 0.0064, 0.0058, zr, 0.0022);
    d = smin(d, bar(x, y, z, [-0.14, -0.019], [T.reinEnd, -0.0125], 0.0064, 0.0056, 0.0056, zr, 0.002), 0.006);
    // rein end: rounded off where the glove grips
    d = smax(d, -(x - T.reinEnd - 0.002), 0.002);
    // boss: thick disc around the rivet with a chamfered rim
    let boss = smax(Math.hypot(x, y) - 0.026, Math.abs(z - zo) - 0.0062, 0.0012);
    boss = Math.max(boss, (Math.hypot(x, y) - 0.026 + Math.abs(z - zo) - 0.0062 + 0.0025) * 0.7071);
    d = smin(d, boss, 0.006);
    // jaw: short bent neck, then the flat bit with a lip; V-groove on the inside face
    d = smin(d, bar(x, y, z, [0.012, 0.004], [0.046, T.gap + 0.0055], 0.0068, 0.0058, 0.0058, zo * 0.5, 0.002), 0.006);
    let bit = sdRoundBox(x - T.bitX, y - (T.gap + 0.0052), z, 0.03, 0.0052, 0.0128, 0.0012);
    bit = Math.max(bit, (Math.abs(y - (T.gap + 0.0052)) - 0.0052 + Math.abs(z) - 0.0128 + 0.002) * 0.7071);
    d = smin(d, bit, 0.005);
    d = Math.min(d, sdRoundBox(x - T.bitX - 0.0285, y - T.gap * 0.55, z, 0.0032, 0.0042, 0.0118, 0.001));
    const vg = (T.gap + 0.0034 - 0.55 * Math.abs(z)) - y;           // V-groove (positive inside it)
    d = smax(d, Math.min(vg, 0.03 - Math.abs(x - T.bitX)), 0.0008);
    return d + fac;
  };
  const g = meshSDF(f, [T.reinEnd - 0.01, -0.036, -0.016], [T.jawEnd + 0.008, 0.03, 0.02], 0.0012);
  const conv = curvature(g, f, 0.0014);
  const P = g.attributes.position, n = P.count;
  const wear = new Float32Array(n), scale = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const gripZone = sstep(-0.24, -0.32, x);
    const e = sstep(500, 1800, conv[i]);                        // chamfer edges catch the light
    wear[i] = clamp(e * 0.75 + gripZone * 0.25, 0, 1);
    scale[i] = clamp(0.5 + sstep(0.03, 0.08, x) * 0.35 + 0.2 * noise3(x * 70, y * 70, z * 70) - wear[i] * 0.8, 0, 1);
  }
  attr(g, 'aWear', wear); attr(g, 'aScale', scale);
  return g;
}

export function buildRivet() {
  // shaft through both bosses + a domed, slightly flattened head on each side
  const f = (x, y, z) => {
    const r = Math.hypot(x, y);
    let d = Math.max(r - 0.0088, Math.abs(z) - 0.0135);
    const az = Math.abs(z);
    const dome = Math.max(Math.hypot(r, az - 0.0078) - 0.0138, 0.0128 - az);
    d = Math.min(d, Math.max(dome, az - 0.0198));
    return d + noise3(x * 300, y * 300, z * 300) * 0.00015;
  };
  const g = meshSDF(f, [-0.016, -0.016, -0.023], [0.016, 0.016, 0.023], 0.0007);
  const conv = curvature(g, f, 0.001);
  const n = g.attributes.position.count, w = new Float32Array(n), sc = new Float32Array(n);
  for (let i = 0; i < n; i++) { w[i] = clamp(0.35 + sstep(300, 1500, conv[i]) * 0.6, 0, 1); sc[i] = 0.25; }
  attr(g, 'aWear', w); attr(g, 'aScale', sc);
  return g;
}


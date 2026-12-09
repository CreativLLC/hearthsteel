// The gloved hand as ONE smooth surface: an SDF (smooth union of palm, thenar, finger capsules
// with knuckle volume, wrist, a flared hollow gauntlet cuff with a rolled hem) meshed with Surface
// Nets in a half-curled bind pose, then skinned to the hand skeleton (soft weights from the
// distance to each bone's capsule, no cross-finger bleed). Seams, stitches and creases are baked
// as vertex detail for the leather shader. Built once (right hand); the left arm reuses it mirrored.
import * as THREE from 'three';
import { meshSDF, curvature, capsule, sdRoundBox, ellTube, smin, smax, clamp, sstep, mix, noise3 } from './sdf.js';
import { buildSkeleton, applyPose, BIND_POSE, FINGERS, FOREARM_LEN, HAND } from './skeleton.js';
import { bakeDetail } from './detail.js';

const L = FOREARM_LEN;
const v3 = (o) => { const p = new THREE.Vector3(); o.getWorldPosition(p); return [p.x - L, p.y, p.z]; }; // hand space
const axis = (o, ax) => { const q = new THREE.Quaternion(); o.getWorldQuaternion(q); return ax.clone().applyQuaternion(q); };

function bindLayout() {
  const sk = buildSkeleton();
  applyPose(sk, BIND_POSE);
  sk.root.updateMatrixWorld(true);
  const segs = []; // { bone index, a, b, ra, rb, finger }
  const fingers = {};
  for (const f of FINGERS) {
    const { bones, tip } = sk.chains[f];
    const J = [...bones.map(v3), v3(tip)];
    const R = HAND.rad[f];
    const zs = bones.map((b) => axis(b, new THREE.Vector3(0, 0, 1)));
    const ys = bones.map((b) => axis(b, new THREE.Vector3(0, 1, 0)));
    const xs = bones.map((b) => axis(b, new THREE.Vector3(1, 0, 0)));
    fingers[f] = { J, R, zs, ys, xs };
    for (let i = 0; i < 3; i++) {
      segs.push({ bone: sk.bones.indexOf(bones[i]), a: J[i], b: J[i + 1], ra: R[i], rb: i < 2 ? R[i + 1] : R[2] * 0.93, finger: f, i });
    }
  }
  return { sk, segs, fingers };
}

export function buildGloveGeometry({ cell = 0.0019 } = {}) {
  const { sk, segs, fingers } = bindLayout();
  const T = fingers.thumb.J;
  const tmp = {};

  const palm = (hx, y, z) => {
    const u = clamp(hx / 0.09, 0, 1);
    const by = mix(0.0175, 0.0125, u);
    const bz = mix(0.0345, 0.0415, sstep(0, 0.6, u));
    const dome = 0.0035 * (1 - (z / 0.045) ** 2);
    let d = sdRoundBox(hx - 0.046, y + 0.0015 - dome * (y > 0 ? 1 : 0.3), z + 0.0005, 0.047, by, bz, 0.012);
    // hypothenar (pinky-side heel of the palm)
    d = smin(d, capsule(hx, y, z, [0.016, -0.007, 0.021], [0.066, -0.005, 0.027], 0.0125, 0.0105), 0.012);
    return d;
  };
  // Flattened finger phalanx: round cone a->b whose section is an ellipse (thinner back-to-palm
  // than side-to-side), like a stuffed leather finger, not a sausage. ky < 1 squashes along up.
  const ecap = (x, y, z, a, b, ra, rb, up, ky) => {
    const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2];
    const pax = x - a[0], pay = y - a[1], paz = z - a[2];
    const t = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
    const ox = pax - bax * t, oy = pay - bay * t, oz = paz - baz * t;
    const yd = ox * up[0] + oy * up[1] + oz * up[2];
    const rest = Math.max(0, ox * ox + oy * oy + oz * oz - yd * yd);
    return (Math.sqrt((yd / ky) ** 2 + rest) - (ra + (rb - ra) * t)) * ky;
  };
  // thin straight groove (capsule) for creases: centre c, along dir, half length h, radius r
  const groove = (x, y, z, c, dir, h, r) => {
    const px = x - c[0], py = y - c[1], pz = z - c[2];
    const t = clamp(px * dir[0] + py * dir[1] + pz * dir[2], -h, h);
    return Math.hypot(px - dir[0] * t, py - dir[1] * t, pz - dir[2] * t) - r;
  };
  const FD = {};
  for (const f of FINGERS) {
    const { J, R, ys, zs, xs } = fingers[f];
    const up = ys.map((v) => [v.x, v.y, v.z]), lat = zs.map((v) => [v.x, v.y, v.z]), ax = xs.map((v) => [v.x, v.y, v.z]);
    const thumb = f === 'thumb';
    const rs = R.map((r) => r * (thumb ? 0.98 : 0.96));                 // slimmer: fingers stay separate
    const creases = [];
    for (let i = (thumb ? 1 : 0); i < 3; i++) {
      const j = J[i], u = up[i], l = lat[i], a = ax[i], r = rs[i];
      // palm-side crease right at the joint, two short wrinkles on the back just behind it
      creases.push([[j[0] - u[0] * r * 0.92, j[1] - u[1] * r * 0.92, j[2] - u[2] * r * 0.92], l, r * 0.55, 0.0011]);
      if (i > 0) for (const off of [-0.0045, 0.0005]) {
        creases.push([[j[0] + u[0] * r * 0.98 + a[0] * off, j[1] + u[1] * r * 0.98 + a[1] * off, j[2] + u[2] * r * 0.98 + a[2] * off], l, r * 0.45, 0.0006]);
      }
    }
    // bounding sphere of the whole finger: far samples return a cheap lower bound
    const cx = (J[0][0] + J[3][0]) / 2, cy = (J[0][1] + J[3][1]) / 2, cz = (J[0][2] + J[3][2]) / 2;
    let br = 0; for (const j of J) br = Math.max(br, Math.hypot(j[0] - cx, j[1] - cy, j[2] - cz));
    FD[f] = { J, R: rs, up, creases, thumb, bs: [cx, cy, cz, br + Math.max(...rs) * 1.2] };
  }
  const fingerD = (x, y, z, f) => {
    const F = FD[f], J = F.J, R = F.R;
    const bd = Math.hypot(x - F.bs[0], y - F.bs[1], z - F.bs[2]) - F.bs[3];
    if (bd > 0.02) return bd;
    let d = 1;
    for (let i = 0; i < 3; i++) {
      const rb = i < 2 ? R[i + 1] : R[2] * 0.92;
      d = smin(d, ecap(x, y, z, J[i], J[i + 1], R[i], rb, F.up[i], F.thumb ? 0.88 : 0.84), 0.0016);
    }
    if (!F.thumb) {
      // knuckle (MCP) on the back: a firm bump, PIP knuckle a smaller one
      const u = F.up[0];
      d = smin(d, Math.hypot(x - J[0][0] - u[0] * 0.003, y - J[0][1] - u[1] * 0.003, z - J[0][2] - u[2] * 0.003) - R[0] * 0.78, 0.0035);
      const u1 = F.up[1];
      d = smin(d, Math.hypot(x - J[1][0] - u1[0] * 0.0015, y - J[1][1] - u1[1] * 0.0015, z - J[1][2] - u1[2] * 0.0015) - R[1] * 0.86, 0.0022);
    }
    // joint creases cut into the leather
    if (Math.abs(d) > 0.0035) return d;          // creases only matter right at the surface
    let c = 1;
    for (const q of F.creases) c = Math.min(c, groove(x, y, z, q[0], q[1], q[2], q[3]));
    return smax(d, -c, 0.0007);
  };
  const cuffOuter = (hx, y, z) => ellTube(hx, y, z, -0.092, 0.004,
    (u) => mix(0.047, 0.0285, Math.pow(u, 0.75)), (u) => mix(0.054, 0.0355, Math.pow(u, 0.75)), 0.004);
  const cuffInner = (hx, y, z) => ellTube(hx, y, z, -0.12, -0.03,
    (u) => mix(0.0415, 0.031, u), (u) => mix(0.0485, 0.037, u), 0.004);

  const f = (x, y, z) => {
    const hx = x - L;
    let d = palm(hx, y, z);
    let df = 1;
    for (const fi of FINGERS) if (fi !== 'thumb') df = Math.min(df, fingerD(hx, y, z, fi));
    d = smin(d, df, 0.005);
    d = smin(d, fingerD(hx, y, z, 'thumb'), 0.013);
    // wrist
    d = smin(d, ellTube(hx, y, z, -0.04, 0.025, 0.0255, 0.0335, 0.01), 0.02);
    // cuff: flared hollow gauntlet, rolled hem, slight leather wobble
    let c = cuffOuter(hx, y, z) + noise3(hx * 40, y * 40, z * 40) * 0.0007;
    c = smax(c, -cuffInner(hx, y, z), 0.002);
    const u0 = 0, ry = 0.047, rz = 0.054;
    const kk = Math.hypot(y / (ry + 0.001), z / (rz + 0.001));
    // turned-back hem: a flat band with hard folded edges (box profile), not a rolled tube
    const band = Math.max(Math.abs((kk - 1) * 0.047 - 0.0005) - 0.0026, Math.abs(hx + 0.0855) - 0.0072);
    const hem = smax(band, -1, 0) - 0.0003;
    c = Math.min(c, hem);
    d = smin(d, c, 0.012);
    return d + u0;
  };

  const g = meshSDF(f, [L - 0.1, -0.085, -0.10], [L + 0.205, 0.065, 0.075], cell);

  // ---- skin weights ----
  const P = g.attributes.position, N = P.count;
  const si = new Uint16Array(N * 4), sw = new Float32Array(N * 4);
  const fingerOf = segs.map((s) => s.finger);
  const sd = new Float32Array(segs.length);
  for (let v = 0; v < N; v++) {
    const x = P.getX(v), y = P.getY(v), z = P.getZ(v), hx = x - L;
    const tHand = sstep(-0.03, 0.008, hx);
    let best = Infinity, bi = -1;
    for (let s = 0; s < segs.length; s++) {
      const S = segs[s];
      sd[s] = capsule(hx, y, z, S.a, S.b, S.ra, S.rb);
      if (sd[s] < best) { best = sd[s]; bi = s; }
    }
    const dp = palm(hx, y, z) - 0.001;
    const cand = [];
    const tau = 0.0024;
    const palmW = Math.exp(-(dp - Math.min(best, dp)) / tau);
    cand.push([1, palmW]);
    const bf = dp < best ? null : fingerOf[bi];
    for (let s = 0; s < segs.length; s++) {
      let d = sd[s];
      if (bf && fingerOf[s] !== bf) d += 0.006;
      if (!bf) d += 0.0015;
      const w = Math.exp(-(d - Math.min(best, dp)) / tau);
      if (w > 0.01) cand.push([segs[s].bone, w]);
    }
    cand.sort((a, b) => b[1] - a[1]);
    const top = cand.slice(0, 3);
    let sum = 0; for (const c of top) sum += c[1];
    const k = v * 4;
    si[k] = 0; sw[k] = 1 - tHand;
    for (let i = 0; i < 3; i++) {
      si[k + 1 + i] = top[i] ? top[i][0] : 0;
      sw[k + 1 + i] = top[i] ? (top[i][1] / sum) * tHand : 0;
    }
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));

  // ---- seams (projected onto the surface), creases, convexity ----
  const project = (pts) => pts.map((p) => {
    let [x, y, z] = p;
    for (let i = 0; i < 6; i++) {
      const d = f(x, y, z), e = 0.0005;
      let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
      const l = Math.hypot(gx, gy, gz) || 1; gx /= l; gy /= l; gz /= l;
      x -= gx * d; y -= gy * d; z -= gz * d;
    }
    return [x, y, z];
  });
  const resample = (pts, step = 0.0025) => {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / step));
      for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, a[2] + (b[2] - a[2]) * k / n]);
    }
    return out;
  };
  const W = (p) => [p[0] + L, p[1], p[2]];
  const seams = [];
  for (const fi of ['index', 'middle', 'ring', 'pinky', 'thumb']) {
    const { J, R, zs, xs } = fingers[fi];
    for (const side of [-1, 1]) {
      const pts = [];
      for (let i = 0; i < 4; i++) {
        const zz = zs[Math.min(i, 2)], r = R[Math.min(i, 2)] * (i === 3 ? 0.6 : 1);
        const p = J[i];
        const xx = xs[Math.min(i, 2)];
        const back = i === 3 ? 0.006 : 0;
        pts.push(W([p[0] + zz.x * r * side - xx.x * back, p[1] + zz.y * r * side - xx.y * back, p[2] + zz.z * r * side - xx.z * back]));
      }
      seams.push({ pts: project(resample(pts)), kind: 1 });
    }
  }
  // wrist seam and cuff hem (big whip stitches like the ref)
  const ring = (hx, ry, rz, n = 72) => {
    const pts = [];
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pts.push([L + hx, Math.cos(a) * ry, Math.sin(a) * rz]); }
    return project(pts);
  };
  seams.push({ pts: ring(-0.028, 0.03, 0.038), kind: 1 });
  seams.push({ pts: ring(-0.08, 0.049, 0.056, 96), kind: 2 });
  // cuff side seam (outer side)
  seams.push({ pts: project(resample([W([-0.078, 0.0, 0.054]), W([-0.05, 0.0, 0.047]), W([-0.025, 0.0, 0.038])])), kind: 1 });

  const folds = (x, y, z) => {
    const hx = x - L;
    let best = null, bs = 0;
    for (const fi of FINGERS) {
      const { J, xs } = fingers[fi];
      for (let i = 0; i < 3; i++) {
        const d = Math.hypot(hx - J[i][0], y - J[i][1], z - J[i][2]);
        const s = Math.max(0, 1 - d / (HAND.rad[fi][i] * 1.6)) * (i === 0 ? 0.8 : 1);
        if (s > bs) { bs = s; const a = xs[Math.max(0, i - 1)].clone().add(xs[i]).normalize(); best = [a.x, a.y, a.z, s]; }
      }
    }
    const wr = Math.max(0, 1 - Math.abs(hx + 0.012) / 0.02) * 0.9;
    if (wr > bs) return [1, 0, 0, wr];
    return best;
  };
  // palm side darker; soot-blackened fingertips (fading over the last phalanx)
  const tips = FINGERS.map((fi) => fingers[fi].J[3]);
  const grime = (x, y, z) => {
    const hx = x - L;
    let g = clamp(-y / 0.03, 0, 1) * 0.2;
    // soot gradient: from clean at the knuckles to near black at the tips (handled hot steel)
    for (const t of tips) g = Math.max(g, Math.exp(-Math.hypot(hx - t[0], y - t[1], z - t[2]) / 0.022) * 0.95);
    return clamp(g, 0, 1);
  };
  const conv = curvature(g, f, 0.003);
  bakeDetail(g, { seams, folds, conv, convScale: 1 / 500, grime, seamWidth: 0.0065 });
  g.computeBoundingSphere();
  return { geometry: g, sdf: f };
}

// Fresh skeleton + SkinnedMesh for one arm (the geometry is shared between arms).
export function makeGloveMesh(geometry, material) {
  const sk = buildSkeleton();
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = 'glove';
  mesh.add(sk.root);
  applyPose(sk, BIND_POSE);
  sk.root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(sk.bones));
  mesh.frustumCulled = false;
  mesh.receiveShadow = false;   // viewmodel: shadow-map taps on a third of the screen cost ~0.4 ms; the fake fill reads better
  return { mesh, sk };
}

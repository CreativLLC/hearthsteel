// Structured height for masonry and wood (used by tex-process.mjs for cfg.struct sets).
// Instead of embossing albedo brightness, it finds the joints (dark connected lines), labels each
// stone / plank, and builds height from the distance to the nearest joint with a bevel profile:
// crisp deep joint, rounded shoulder, flat-ish top with a per-stone tilt, a little large-scale
// waviness and a few chips at the edges. Wood adds soft long grain along the plank direction only.
// Out: { H (0..1 height), AO (0..1), R (roughness 0..1), id (0..1 per stone), joint (0/1) } at w x h.
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
const lumOf = (ch, i) => 0.2126 * ch[0][i] + 0.7152 * ch[1][i] + 0.0722 * ch[2][i];

// wrapped box blur, separate radii per axis, 3 passes ~ gaussian
export function blurXY(src, w, h, rx, ry) {
  let a = Float32Array.from(src); const t = new Float32Array(w * h);
  rx = Math.max(0, Math.round(rx)); ry = Math.max(0, Math.round(ry));
  for (let pass = 0; pass < 3; pass++) {
    if (rx > 0) { const d = 2 * rx + 1;
      for (let y = 0; y < h; y++) { const row = y * w; let s = 0;
        for (let k = -rx; k <= rx; k++) s += a[row + ((k % w) + w) % w];
        for (let x = 0; x < w; x++) { t[row + x] = s / d; s += a[row + (x + rx + 1) % w] - a[row + ((x - rx) % w + w) % w]; } }
    } else t.set(a);
    if (ry > 0) { const d = 2 * ry + 1;
      for (let x = 0; x < w; x++) { let s = 0;
        for (let k = -ry; k <= ry; k++) s += t[(((k % h) + h) % h) * w + x];
        for (let y = 0; y < h; y++) { a[y * w + x] = s / d; s += t[((y + ry + 1) % h) * w + x] - t[(((y - ry) % h + h) % h) * w + x]; } }
    } else a.set(t);
  }
  return a;
}

function rngOf(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// smooth wrapped noise: white noise blurred at radius r, normalized to -1..1-ish
function noiseField(w, h, r, seed) {
  const R = rngOf(seed), n = new Float32Array(w * h);
  for (let i = 0; i < n.length; i++) n[i] = R() - 0.5;
  const b = blurXY(n, w, h, r, r); let sd = 0;
  for (const v of b) sd += v * v; sd = Math.sqrt(sd / b.length) + 1e-9;
  for (let i = 0; i < b.length; i++) b[i] /= 2.5 * sd;
  return b;
}

// wrapped binary morphology (square r)
function dilate(m, w, h, r, val) { // grows pixels == val
  const o = Uint8Array.from(m);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (m[y * w + x] === val) continue;
    let hit = false;
    for (let dy = -r; dy <= r && !hit; dy++) for (let dx = -r; dx <= r; dx++) {
      if (m[((y + dy + h) % h) * w + ((x + dx + w) % w)] === val) { hit = true; break; } }
    if (hit) o[y * w + x] = val;
  }
  return o;
}

function maxFilter(a, w, h, r) { // wrapped separable max (square r)
  const t = new Float32Array(w * h), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = -1e9; for (let d = -r; d <= r; d++) m = Math.max(m, a[y * w + (x + d + w) % w]); t[y * w + x] = m; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = -1e9; for (let d = -r; d <= r; d++) m = Math.max(m, t[((y + d + h) % h) * w + x]); o[y * w + x] = m; }
  return o;
}

// wrapped 4-connected components of pixels where m == val; returns labels (-1 elsewhere) + sizes
function components(m, w, h, val) {
  const lab = new Int32Array(w * h).fill(-1), q = new Int32Array(w * h), sizes = [];
  let n = 0;
  for (let i = 0; i < w * h; i++) {
    if (m[i] !== val || lab[i] >= 0) continue;
    let qh = 0, qt = 0; q[qt++] = i; lab[i] = n; let c = 0;
    while (qh < qt) {
      const p = q[qh++]; c++; const x = p % w, y = (p / w) | 0;
      const nb = [y * w + (x + 1) % w, y * w + (x - 1 + w) % w, ((y + 1) % h) * w + x, ((y - 1 + h) % h) * w + x];
      for (const k of nb) if (m[k] === val && lab[k] < 0) { lab[k] = n; q[qt++] = k; }
    }
    sizes.push(c); n++;
  }
  return { lab, sizes };
}

// exact Euclidean distance (px) from every pixel to the nearest joint pixel, wrapped via padding
function edt1(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
}
function distanceToJoint(joint, w, h, P) {
  const W = w + 2 * P, H = h + 2 * P, INF = 1e12, g = new Float64Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = ((x - P) % w + w) % w, sy = ((y - P) % h + h) % h;
    g[y * W + x] = joint[sy * w + sx] ? 0 : INF;
  }
  const N = Math.max(W, H), f = new Float64Array(N), d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = g[y * W + x]; edt1(f, H, d, v, z); for (let y = 0; y < H; y++) g[y * W + x] = d[y]; }
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) f[x] = g[y * W + x]; edt1(f, W, d, v, z); for (let x = 0; x < W; x++) g[y * W + x] = d[x]; }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(Math.min(g[(y + P) * W + x + P], P * P * 4));
  return out;
}

function resizeWrap(src, w, h, W, H) { // bilinear, wrapped
  const o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) { const fy = (y + 0.5) * h / H - 0.5, y0 = Math.floor(fy), ty = fy - y0;
    const r0 = ((y0 % h) + h) % h * w, r1 = (((y0 + 1) % h) + h) % h * w;
    for (let x = 0; x < W; x++) { const fx = (x + 0.5) * w / W - 0.5, x0 = Math.floor(fx), tx = fx - x0;
      const c0 = ((x0 % w) + w) % w, c1 = (((x0 + 1) % w) + w) % w;
      o[y * W + x] = (src[r0 + c0] * (1 - tx) + src[r0 + c1] * tx) * (1 - ty) + (src[r1 + c0] * (1 - tx) + src[r1 + c1] * tx) * ty; } }
  return o;
}

// cfg.struct: { kind: 'stone'|'wood', work: px, jointPct, jointMode: 'dark'|'grey', bevel (fraction of tile),
//   close, minJoint, minStone, tilt, offset, dome, wave, chips, fine, grain: 'v'|'h', grainAmt, cup,
//   ao, aoMin, rough: { joint, top, var }, seed }
export function structuredMaps(img, cfg) {
  const st = cfg.struct, { ch, w, h } = img, S = w;
  const s = st.work || 1024, k = S / s;
  // 1. luminance at working res (box downsample)
  const L = new Float32Array(s * s), Cg = new Float32Array(s * s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    let a = 0, c = 0, n = 0;
    for (let yy = 0; yy < k; yy++) for (let xx = 0; xx < k; xx++) {
      const i = (y * k + yy) * w + x * k + xx; a += lumOf(ch, i);
      const mx = Math.max(ch[0][i], ch[1][i], ch[2][i]), mn = Math.min(ch[0][i], ch[1][i], ch[2][i]); c += mx > 0 ? (mx - mn) / mx : 0; n++; }
    L[y * s + x] = a / n; Cg[y * s + x] = c / n;
  }
  // 2. joint score: low relative to the local mean (dark joints) or low chroma (grey mortar)
  const gx = st.grain === 'v' ? 0 : 1, gy = st.grain === 'h' ? 0 : 1; // wood: smear along the gap direction
  const along = st.kind === 'wood' ? Math.round(s * 0.03) : 1;
  const Lb = blurXY(L, s, s, st.grain === 'h' ? along : 1, st.grain === 'v' ? along : 1);
  const Lm = blurXY(L, s, s, s * 0.035, s * 0.035);
  const score = new Float32Array(s * s);
  if (st.jointMode === 'grey') { // light grey mortar: low chroma AND locally bright (soot is low chroma but dark)
    const Cb = blurXY(Cg, s, s, 1, 1); for (let i = 0; i < s * s; i++) score[i] = Cb[i] - 0.5 * Lb[i] / (Lm[i] + 1e-4); }
  else for (let i = 0; i < s * s; i++) score[i] = Lb[i] / (Lm[i] + 1e-4);
  if (st.scoreBlur) { const b = blurXY(score, s, s, st.scoreBlur, st.scoreBlur); score.set(b); }
  const sorted = Float32Array.from(score).sort();
  const thr = sorted[Math.floor(clamp01(st.jointPct) * (s * s - 1))];
  let joint = new Uint8Array(s * s);
  if (st.jointPct > 0) for (let i = 0; i < s * s; i++) joint[i] = score[i] <= thr ? 1 : 0;
  void gx; void gy;
  // 3. clean: close gaps in joint lines, drop tiny joint specks and tiny stone islands
  if (st.close) { joint = dilate(joint, s, s, st.close, 1); joint = dilate(joint, s, s, st.close, 0); }
  const jc = components(joint, s, s, 1);
  for (let i = 0; i < s * s; i++) if (joint[i] && jc.sizes[jc.lab[i]] < (st.minJoint ?? 40)) joint[i] = 0;
  let sc = components(joint, s, s, 0);
  for (let i = 0; i < s * s; i++) if (!joint[i] && sc.sizes[sc.lab[i]] < (st.minStone ?? 60)) joint[i] = 1;
  // thinner joints: erode the joint mask (keeps the network, drops the fat painted shadow edges)
  const wide = Float32Array.from(joint); // the painted (fat) joint, before thinning: albedo fill uses it
  if (st.core) { // medial core: keep the joint pixels near its centre ridge (never breaks a narrow joint)
    const inv = new Uint8Array(s * s); for (let i = 0; i < s * s; i++) inv[i] = joint[i] ? 0 : 1;
    const Dj = distanceToJoint(inv, s, s, 16); // inside a joint: distance to the nearest stone
    const mxF = maxFilter(Dj, s, s, Math.ceil(st.core * 2));
    for (let i = 0; i < s * s; i++) if (joint[i]) joint[i] = Dj[i] >= Math.min(st.core, mxF[i] * 0.75) ? 1 : 0;
  } else if (st.thin) joint = dilate(joint, s, s, st.thin, 0);
  // 4. distance to joint -> bevel profile
  const bev = Math.max(1.5, st.bevel * s);
  const D = st.jointPct > 0 ? distanceToJoint(joint, s, s, Math.ceil(bev * 3)) : new Float32Array(s * s).fill(bev * 3);
  // stone ids: components of the stone cores (D > split px, so thin bridges through joint gaps
  // break), then every other pixel takes the label of the nearest core (multi-source BFS)
  // seeds: stone cores at rising distance thresholds; a core is accepted once it is small enough
  // (big blobs merged through gaps in the joints split apart at higher thresholds)
  const split = st.split ?? bev * 0.8, maxA = (st.maxStone ?? 0.025) * s * s, seed = new Int32Array(s * s).fill(-1);
  let nSeed = 0;
  for (const f of [1, 1.4, 1.9, 2.5, 3.2, 4, 5]) {
    const core = new Uint8Array(s * s);
    for (let i = 0; i < s * s; i++) core[i] = D[i] > split * f && seed[i] < 0 ? 1 : 0;
    const c = components(core, s, s, 1), ok = c.sizes.map((n) => (n <= maxA || f === 5) && n >= (st.minStone ?? 60));
    const ids = c.sizes.map((_, j) => (ok[j] ? nSeed++ : -1));
    for (let i = 0; i < s * s; i++) if (c.lab[i] >= 0 && ok[c.lab[i]]) seed[i] = ids[c.lab[i]];
  }
  if (!nSeed) { for (let i = 0; i < s * s; i++) if (!joint[i]) seed[i] = 0; nSeed = 1; } // no joints (beam): one piece
  sc = { lab: seed, sizes: new Array(nSeed).fill(1) };
  { const m = nSeed;
    const q = new Int32Array(s * s); let qh = 0, qt = 0; const sizes = new Array(m).fill(0);
    for (let i = 0; i < s * s; i++) if (sc.lab[i] >= 0) q[qt++] = i;
    while (qh < qt) { const p = q[qh++], x = p % s, y = (p / s) | 0;
      for (const k of [y * s + (x + 1) % s, y * s + (x - 1 + s) % s, ((y + 1) % s) * s + x, ((y - 1 + s) % s) * s + x])
        if (sc.lab[k] < 0) { sc.lab[k] = sc.lab[p]; q[qt++] = k; } }
    for (let i = 0; i < s * s; i++) { if (joint[i]) sc.lab[i] = -1; else if (sc.lab[i] >= 0) sizes[sc.lab[i]]++; }
    sc.sizes = sizes; }
  const nSt = sc.sizes.length;
  if (process.env.HS_DBG) console.log("sizes", [...sc.sizes].sort((a, b) => b - a).slice(0, 8), "split", split);
  // per-stone params: tilt, offset, dome, id; stone centroid (wrapped mean) for the tilt
  const R = rngOf(st.seed || 7);
  const P = Array.from({ length: nSt }, () => ({ tx: (R() - 0.5) * 2, ty: (R() - 0.5) * 2, off: (R() - 0.5) * 2, dome: 0.5 + R(), id: R(), cx: 0, cy: 0, sx: 0, sy: 0, cxs: 0, cys: 0, n: 0, dmax: 1 }));
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const l = sc.lab[y * s + x]; if (l < 0) continue; const p = P[l];
    const ax = 2 * Math.PI * x / s, ay = 2 * Math.PI * y / s; p.cx += Math.cos(ax); p.sx += Math.sin(ax); p.cy += Math.cos(ay); p.sy += Math.sin(ay); p.n++;
    if (D[y * s + x] > p.dmax) p.dmax = D[y * s + x]; }
  for (const p of P) { p.mx = (Math.atan2(p.sx, p.cx) / (2 * Math.PI) * s + s) % s; p.my = (Math.atan2(p.sy, p.cy) / (2 * Math.PI) * s + s) % s; }
  const wave = noiseField(s, s, s * 0.06, (st.seed || 7) + 11);
  const chipN = noiseField(s, s, Math.max(1, bev * 0.45), (st.seed || 7) + 23);
  const chipN2 = noiseField(s, s, Math.max(1, bev * 1.2), (st.seed || 7) + 29);
  const Hs = new Float32Array(s * s), id = new Float32Array(s * s), top = new Float32Array(s * s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const i = y * s + x, l = sc.lab[i];
    if (l < 0) { Hs[i] = 0; id[i] = 0; top[i] = 0; continue; }
    const p = P[l];
    let t = clamp01(D[i] / bev);
    // chips: notches bitten out of the shoulder where the noise peaks
    const chip = smooth(0.42, 0.62, chipN[i] * 0.7 + chipN2[i] * 0.5) * (1 - smooth(0.5, 1.6, D[i] / bev));
    t = clamp01(t - chip * 0.85);
    const sh = 1 - Math.pow(1 - t, st.shoulder ?? 2.4); // rounded shoulder, flat top
    let dxp = x - p.mx, dyp = y - p.my; if (dxp > s / 2) dxp -= s; if (dxp < -s / 2) dxp += s; if (dyp > s / 2) dyp -= s; if (dyp < -s / 2) dyp += s;
    const rad = Math.sqrt(p.n / Math.PI) + 1;
    const tilt = rad > s * 0.18 ? 0 : (p.tx * dxp + p.ty * dyp) / rad * (st.tilt ?? 0.1);
    const dome = (st.dome ?? 0) * p.dome * Math.sqrt(clamp01(D[i] / p.dmax));
    Hs[i] = p.off * (st.offset ?? 0.06) + tilt + dome + wave[i] * (st.wave ?? 0.05); // top shape (smoothed below)
    id[i] = p.id; top[i] = sh;
  }
  { // smooth the top shape so neighbouring labels that meet without a joint do not show a facet seam
    const Tb = blurXY(Hs, s, s, bev * 0.8, bev * 0.8);
    for (let i = 0; i < s * s; i++) Hs[i] = top[i] * (1 + Tb[i]);
  }
  // 5. wood grain: luminance high-passed across the grain, smeared along it (soft long grain only)
  if (st.kind === 'wood' && st.grainAmt) {
    const along2 = Math.round(s * 0.05), rxA = st.grain === 'h' ? along2 : 1, ryA = st.grain === 'v' ? along2 : 1;
    const g1 = blurXY(L, s, s, rxA, ryA);
    const g2 = blurXY(L, s, s, st.grain === 'h' ? along2 : s * 0.012, st.grain === 'v' ? along2 : s * 0.012);
    let sd = 0; const G = new Float32Array(s * s);
    for (let i = 0; i < s * s; i++) { G[i] = g1[i] - g2[i]; sd += G[i] * G[i]; } sd = Math.sqrt(sd / (s * s)) + 1e-6;
    for (let i = 0; i < s * s; i++) Hs[i] += Math.max(-2, Math.min(2, G[i] / sd)) * st.grainAmt * top[i];
  }
  // 6. a touch of mid-frequency albedo detail on the tops only (no fine noise)
  if (st.fine) {
    const a = blurXY(L, s, s, s * 0.004, s * 0.004), b = blurXY(L, s, s, s * 0.02, s * 0.02);
    let sd = 0; for (let i = 0; i < s * s; i++) sd += (a[i] - b[i]) ** 2; sd = Math.sqrt(sd / (s * s)) + 1e-6;
    for (let i = 0; i < s * s; i++) Hs[i] += Math.max(-2, Math.min(2, (a[i] - b[i]) / sd)) * st.fine * top[i];
  }
  // 7. AO from height: cavity vs a blurred height, joints darkest
  const Hb = blurXY(Hs, s, s, bev * 1.5, bev * 1.5);
  const AO = new Float32Array(s * s), Rr = new Float32Array(s * s);
  const rr = st.rough || { joint: 0.97, top: 0.8, var: 0.08 };
  let mx = 0; for (const v of Hs) mx = Math.max(mx, v);
  for (let i = 0; i < s * s; i++) {
    const cav = Math.max(0, Hb[i] - Hs[i]);
    AO[i] = clamp01(1 - cav * (st.ao ?? 2.2)) * (st.aoMin ?? 0.35) + (1 - (st.aoMin ?? 0.35)) * Math.pow(top[i], st.aoPow ?? 0.35);
    AO[i] = clamp01(AO[i]);
    Rr[i] = clamp01(rr.joint + (rr.top + (id[i] - 0.5) * 2 * rr.var - rr.joint) * smooth(0.2, 0.9, top[i]));
    Hs[i] /= mx;
  }
  const up = (a) => (s === S ? a : resizeWrap(a, s, s, S, S));
  const jf = Float32Array.from(joint);
  let jsum = 0; for (const v of joint) jsum += v;
  return { H: up(Hs), AO: up(AO), R: up(Rr), id: up(id), joint: up(jf), wide: up(wide), D: up(D), info: `struct: ${nSt} stones, joints ${(100 * jsum / (s * s)).toFixed(1)}%, bevel ${bev.toFixed(1)}px@${s}` };
}

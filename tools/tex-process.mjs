#!/usr/bin/env node
// Turns raw ChatGPT textures (assets-src/gen/<name>.png) into game-ready PBR sets.
// Usage: node tools/tex-process.mjs            (all)
//        node tools/tex-process.mjs beam iron  (only these)
// Out:   public/textures/<name>_albedo.jpg, <name>_normal.jpg (q95, 4:4:4), <name>_rough.jpg, manifest.json
//        shots/tiles/<name>.jpg (3x3 tiling check of albedo, plus a lit preview from the normal map)
// Steps: color grade -> make seamless (half-offset copy, height-aware blend near the edges)
//        -> flatten low-frequency brightness/color drift (wrapped blur) -> resize
//        -> height from luminance (high-pass) -> normal (Sobel, wrapped) + roughness.
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { structuredMaps, blurXY } from './tex-height.mjs';

// ---- per-texture config ----------------------------------------------------
// size: output px. world: meters covered by one tile. normal: normal strength.
// rough: [min,max] roughness. roughInvert: true = bright/high areas rougher (default: high points smoother, worn).
// sat: saturation multiplier. gain: brightness multiplier. warm: >0 warmer, <0 cooler (red/blue balance).
// blend: width of seamless blend zone (fraction of the tile). flatten: 0..1 how hard low-frequency drift is removed.
// soft: height-blend softness at the seamless cut (0.07 = crisp cuts along gaps; ~0.5 = plain cross-fade for soft, low-contrast surfaces).
// axis: 'x' / 'y' / 'xy' = the pattern repeats along this axis (plank lines, brick courses): pick that axis' wrap offset by 1D autocorrelation.
// detail: height high-pass radius (fraction of tile) - bigger keeps larger shapes (blocks) in the normal map.
const CONFIG = {
  stone_wall:  { size: 2048, world: 2.0, normal: 3.0, rough: [0.72, 0.95], sat: 0.80, gain: 0.95, warm: -0.03, blend: 0.16, flatten: 0.85, detail: 0.06 },
  cobble_floor: { struct: { kind: 'stone', core: 2.5, fill: { edge: 2.0, grout: [0.5, 0.39, 0.33], grime: 0.18 }, jointPct: 0.13, scoreBlur: 2, minJoint: 500, minStone: 150, close: 3, bevel: 0.008, shoulder: 1.6, tilt: 0.25, offset: 0.05, dome: 0.3, wave: 0.08, fine: 0.05, aoMin: 0.3, aoAlbedo: 0.3, rough: { joint: 0.98, top: 0.62, var: 0.1 }, seed: 3 }, size: 2048, world: 1.9, normal: 3.2, rough: [0.7, 0.96], sat: 0.85, gain: 1.0, warm: -0.02, blend: 0.14, soft: 0.07, flatten: 0.85, detail: 0.05 },
  block_wall:   { struct: { kind: 'stone', thin: 1, jointPct: 0.12, scoreBlur: 2, minJoint: 500, minStone: 150, close: 2, bevel: 0.011, shoulder: 3.2, tilt: 0.3, offset: 0.1, dome: 0.3, wave: 0.12, fine: 0.04, aoMin: 0.25, aoAlbedo: 0.6, rough: { joint: 1.0, top: 0.88, var: 0.05 }, seed: 5 }, size: 2048, world: 2.2, normal: 3.4, rough: [0.78, 0.97], sat: 0.85, gain: 1.0, warm: -0.02, blend: 0.14, soft: 0.07, flatten: 0.85, detail: 0.06 },
  flagstone:   { struct: { kind: 'stone', jointPct: 0.11, scoreBlur: 2, minJoint: 500, minStone: 150, close: 2, bevel: 0.012, tilt: 0.3, offset: 0.06, dome: 0.15, wave: 0.12, fine: 0.03, aoMin: 0.3, aoAlbedo: 0.55, rough: { joint: 0.98, top: 0.7, var: 0.08 }, seed: 9 }, size: 2048, world: 2.5, normal: 2.6, rough: [0.62, 0.92], sat: 0.78, gain: 0.95, warm: -0.04, blend: 0.16, flatten: 0.85, detail: 0.06 },
  planks:      { struct: { kind: 'wood', grain: 'v', jointPct: 0.035, close: 0, minJoint: 400, bevel: 0.006, tilt: 0.15, offset: 0.06, dome: 0.1, wave: 0.05, grainAmt: 0.05, aoMin: 0.35, aoAlbedo: 0.5, rough: { joint: 0.95, top: 0.74, var: 0.06 }, seed: 17 }, axis: 'x', size: 2048, world: 2.0, normal: 2.0, rough: [0.62, 0.88], sat: 0.70, gain: 0.85, warm: -0.05, blend: 0.12, flatten: 0.80, detail: 0.03 },
  beam:        { struct: { kind: 'wood', grain: 'v', jointPct: 0, bevel: 0.01, tilt: 0, offset: 0, dome: 0, wave: 0.15, grainAmt: 0.06, aoMin: 0.6, aoAlbedo: 0.3, rough: { joint: 0.9, top: 0.78, var: 0.04 }, seed: 21 }, size: 1024, world: 1.2, normal: 2.4, rough: [0.65, 0.90], sat: 1.10, gain: 1.25, warm: 0.03, blend: 0.18, flatten: 0.80, detail: 0.05 },
  forge_brick: { struct: { kind: 'stone', jointMode: 'grey', jointPct: 0.15, scoreBlur: 1, minJoint: 1500, minStone: 150, close: 2, bevel: 0.012, tilt: 0.2, offset: 0.08, dome: 0.15, wave: 0.1, fine: 0.04, aoMin: 0.3, aoAlbedo: 0.5, rough: { joint: 1.0, top: 0.86, var: 0.05 }, seed: 13 }, axis: 'y', size: 2048, world: 1.6, normal: 3.0, rough: [0.75, 0.97], sat: 0.85, gain: 0.95, warm: -0.03, blend: 0.14, flatten: 0.80, detail: 0.05 },
  leather:     { size: 1024, world: 0.6, normal: 1.8, rough: [0.45, 0.75], sat: 0.80, gain: 0.95, warm: -0.04, blend: 0.20, flatten: 0.85, detail: 0.04 },
  iron:        { size: 1024, world: 0.5, normal: 2.2, rough: [0.30, 0.65], sat: 0.85, gain: 1.05, warm: 0.00, blend: 0.20, flatten: 0.85, detail: 0.05 },
  parchment:   { size: 1024, world: 0.5, normal: 0.6, rough: [0.80, 0.95], sat: 0.62, gain: 1.00, warm: -0.04, blend: 0.22, flatten: 0.70, detail: 0.03, roughInvert: true, soft: 0.45 },
  snow:        { size: 2048, world: 3.0, normal: 1.4, rough: [0.55, 0.85], sat: 1.00, gain: 1.00, warm: 0.00, blend: 0.22, flatten: 0.90, detail: 0.05 },
  workbench:   { struct: { kind: 'wood', grain: 'h', jointPct: 0.035, close: 0, minJoint: 400, bevel: 0.006, tilt: 0.15, offset: 0.06, dome: 0.1, wave: 0.05, grainAmt: 0.05, aoMin: 0.35, aoAlbedo: 0.5, rough: { joint: 0.95, top: 0.7, var: 0.06 }, seed: 19 }, axis: 'y', size: 2048, world: 1.5, normal: 1.8, rough: [0.55, 0.85], sat: 0.70, gain: 0.88, warm: -0.05, blend: 0.12, flatten: 0.80, detail: 0.03 },
  // Part E props
  sandstone:   { size: 1024, world: 0.8, normal: 1.6, rough: [0.75, 0.97], sat: 0.85, gain: 1.00, warm: -0.02, blend: 0.20, flatten: 0.85, detail: 0.05 },
  straw:       { axis: 'y', size: 1024, world: 0.6, normal: 2.2, rough: [0.7, 0.95], sat: 0.85, gain: 1.00, warm: 0.00, blend: 0.16, flatten: 0.80, detail: 0.03 },
  burlap:      { size: 1024, world: 0.4, normal: 2.0, rough: [0.8, 0.98], sat: 0.80, gain: 1.00, warm: -0.02, blend: 0.20, flatten: 0.85, detail: 0.03, soft: 0.45 },
  red_cloth:   { size: 1024, world: 0.5, normal: 1.0, rough: [0.8, 0.98], sat: 0.95, gain: 1.00, warm: 0.00, blend: 0.22, flatten: 0.85, detail: 0.03, soft: 0.45 },
  endgrain:    { size: 1024, world: 0.7, normal: 2.0, rough: [0.65, 0.92], sat: 0.85, gain: 1.00, warm: -0.03, blend: 0.18, flatten: 0.75, detail: 0.05 },
  rope:        { axis: 'y', size: 512, world: 0.25, normal: 2.4, rough: [0.7, 0.95], sat: 0.85, gain: 1.00, warm: 0.00, blend: 0.18, flatten: 0.80, detail: 0.04 },
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'assets-src/gen');
const OUT = path.join(ROOT, 'public/textures');
const TILES = path.join(ROOT, 'shots/tiles');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(TILES, { recursive: true });

// ---- helpers -----------------------------------------------------------------
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (e0, e1, x) => { const t = clamp01((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };

async function load(file, w, h) {
  let img = sharp(file).removeAlpha().toColourspace('srgb');
  if (w) img = img.resize(w, h, { kernel: 'lanczos3' });
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height, f = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) f[c][i] = data[i * info.channels + c] / 255;
  return { w: info.width, h: info.height, ch: f };
}
function toBuf(chs, w, h) {
  const n = w * h, k = chs.length, b = Buffer.alloc(n * k);
  for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) b[i * k + c] = Math.round(clamp01(chs[c][i]) * 255);
  return b;
}
// wrapped (toroidal) box blur, 3 passes ~ gaussian
function blurWrap(src, w, h, r) {
  r = Math.max(1, Math.round(r));
  let a = Float32Array.from(src), t = new Float32Array(w * h);
  const d = 2 * r + 1;
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) { // horizontal
      const row = y * w; let s = 0;
      for (let k = -r; k <= r; k++) s += a[row + ((k % w) + w) % w];
      for (let x = 0; x < w; x++) { t[row + x] = s / d; s += a[row + (x + r + 1) % w] - a[row + ((x - r) % w + w) % w]; }
    }
    for (let x = 0; x < w; x++) { // vertical
      let s = 0;
      for (let k = -r; k <= r; k++) s += t[(((k % h) + h) % h) * w + x];
      for (let y = 0; y < h; y++) { a[y * w + x] = s / d; s += t[((y + r + 1) % h) * w + x] - t[(((y - r) % h + h) % h) * w + x]; }
    }
  }
  return a;
}
const lum = (ch, i) => 0.2126 * ch[0][i] + 0.7152 * ch[1][i] + 0.0722 * ch[2][i];

function grade(img, cfg) {
  const { ch, w, h } = img;
  for (let i = 0; i < w * h; i++) {
    const L = lum(ch, i);
    for (let c = 0; c < 3; c++) ch[c][i] = (L + (ch[c][i] - L) * cfg.sat) * cfg.gain;
    ch[0][i] *= 1 + cfg.warm; ch[2][i] *= 1 - cfg.warm;
  }
}

// Find the wrap offset (near half the tile) at which the texture best matches itself, so regular
// patterns (brick courses, plank lines) line up between the original and the shifted copy.
function bestShift(img) {
  const { ch, w, h } = img;
  const grid = (S) => { // downsampled high-passed luminance
    const L = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) L[y * S + x] = lum(ch, Math.floor(y * h / S) * w + Math.floor(x * w / S));
    const lo = blurWrap(L, S, S, S / 16); let m = 0;
    for (let i = 0; i < S * S; i++) { L[i] -= lo[i]; m += L[i] * L[i]; }
    m = Math.sqrt(m / (S * S)) + 1e-6; for (let i = 0; i < S * S; i++) L[i] /= m;
    return L;
  };
  const score = (L, S, sx, sy) => { let s = 0; for (let y = 0; y < S; y += 1) { const r = y * S, r2 = ((y + sy) % S) * S; for (let x = 0; x < S; x++) s += L[r + x] * L[r2 + (x + sx) % S]; } return s / (S * S); };
  const S1 = 128, L1 = grid(S1); let best = { s: -1e9, x: S1 / 2, y: S1 / 2 };
  for (let sy = Math.round(S1 * 0.3); sy <= Math.round(S1 * 0.7); sy++) for (let sx = Math.round(S1 * 0.3); sx <= Math.round(S1 * 0.7); sx++) {
    const bias = 0.15 * (Math.abs(sx / S1 - 0.5) + Math.abs(sy / S1 - 0.5)); // prefer near half
    const s = score(L1, S1, sx, sy) - bias; if (s > best.s) best = { s, x: sx, y: sy };
  }
  const S2 = 512, L2 = grid(S2), k = S2 / S1; let b2 = { s: -1e9, x: best.x * k, y: best.y * k };
  for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) {
    const sx = best.x * k + dx, sy = best.y * k + dy, s = score(L2, S2, sx, sy); if (s > b2.s) b2 = { s, x: sx, y: sy };
  }
  return { sx: Math.round(b2.x / S2 * w), sy: Math.round(b2.y / S2 * h), corr: b2.s };
}

// 1D autocorrelation of the row (axis 'y') or column (axis 'x') mean profile
function axisShift(img, axis, blend) {
  const { ch, w, h } = img, N = axis === 'y' ? h : w, P = new Float64Array(N);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) P[axis === 'y' ? y : x] += lum(ch, y * w + x);
  const sm = (a, r) => { const o = new Float64Array(N); for (let i = 0; i < N; i++) { let s = 0; for (let k = -r; k <= r; k++) s += a[(i + k + N) % N]; o[i] = s / (2 * r + 1); } return o; };
  const lo = sm(P, Math.round(N / 8)); let v = 0;
  for (let i = 0; i < N; i++) { P[i] -= lo[i]; v += P[i] * P[i]; } v = v / N + 1e-9;
  let best = { s: N / 2 | 0, c: -1 };
  const a = Math.ceil((blend + 0.04) * N);
  for (let s = a; s <= N - a; s++) { let c = 0; for (let i = 0; i < N; i++) c += P[i] * P[(i + s) % N]; c /= N * v; c -= 0.1 * Math.abs(s / N - 0.5); if (c > best.c) best = { s, c }; }
  return best;
}

// height-aware seamless blend with an offset copy (offset from bestShift)
function makeSeamless(img, cfg) {
  const { ch, w, h } = img, n = w * h;
  // regular patterns (corr >= 0.08) use the best-match offset; irregular ones use plain half offset
  let { sx, sy, corr } = cfg.shift === 'half' ? { sx: w / 2 | 0, sy: h / 2 | 0, corr: 0 } : bestShift(img);
  if (corr < 0.08) { sx = w / 2 | 0; sy = h / 2 | 0; }
  if (cfg.shift !== 'half') { // strong 1D periodicity (plank lines, brick courses) wins per axis
    const py = axisShift(img, 'y', cfg.blend), px = axisShift(img, 'x', cfg.blend);
    const ax = cfg.axis || ''; if (ax.includes('y')) sy = py.s; if (ax.includes('x')) sx = px.s;
    img.axisInfo = `axis x ${px.c.toFixed(2)} y ${py.c.toFixed(2)}`;
  }
  const lo = Math.ceil((cfg.blend + 0.04) * w); sx = Math.min(Math.max(sx, lo), w - lo); sy = Math.min(Math.max(sy, lo), h - lo);
  img.shiftInfo = `shift ${(sx / w).toFixed(3)},${(sy / h).toFixed(3)} corr ${corr.toFixed(2)}`;
  const H = new Float32Array(n); for (let i = 0; i < n; i++) H[i] = lum(ch, i);
  const Hs = blurWrap(H, w, h, w * 0.004); // slightly smoothed height for picking
  let mn = 1, mx = 0; for (const v of Hs) { mn = Math.min(mn, v); mx = Math.max(mx, v); }
  const hn = (v) => (v - mn) / (mx - mn + 1e-6);
  const out = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const T = cfg.blend, B = 1.15, soft = cfg.soft ?? 0.07;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, j = ((y + sy) % h) * w + ((x + sx) % w);
    const dx = Math.min(x, w - 1 - x) / w, dy = Math.min(y, h - 1 - y) / h;
    const wEdge = Math.max(1 - smooth(0, T, dx), 1 - smooth(0, T, dy)); // 1 at the wrap edges
    const so = hn(Hs[i]) + (1 - wEdge) * B, ss = hn(Hs[j]) + wEdge * B;
    const m = smooth(-soft, soft, ss - so); // 1 = take shifted copy
    for (let c = 0; c < 3; c++) out[c][i] = ch[c][i] * (1 - m) + ch[c][j] * m;
  }
  img.ch = out;
}

// remove low-frequency brightness/color drift so tiling does not show blotches
function flatten(img, cfg) {
  const { ch, w, h } = img, n = w * h;
  for (let c = 0; c < 3; c++) {
    const b = blurWrap(ch[c], w, h, w / 7);
    let mean = 0; for (let i = 0; i < n; i++) mean += ch[c][i]; mean /= n;
    for (let i = 0; i < n; i++) ch[c][i] *= Math.pow(mean / Math.max(b[i], 1e-3), cfg.flatten);
  }
}

function heightMap(img, cfg) {
  const { ch, w, h } = img, n = w * h;
  const L = new Float32Array(n); for (let i = 0; i < n; i++) L[i] = lum(ch, i);
  const low = blurWrap(L, w, h, w * cfg.detail);
  const fine = blurWrap(L, w, h, Math.max(1, w / 1024));
  const H = new Float32Array(n);
  let sd = 0; for (let i = 0; i < n; i++) { H[i] = fine[i] - low[i]; sd += H[i] * H[i]; }
  sd = Math.sqrt(sd / n) + 1e-6;
  for (let i = 0; i < n; i++) H[i] = clamp01(0.5 + H[i] / (5 * sd)); // ~ +/-2.5 sigma -> 0..1
  return H;
}
function normalMap(H, w, h, strength) {
  const n = w * h, R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n);
  const s = strength * (w / 1024) * 2; // keep look similar across sizes
  const at = (x, y) => H[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const gx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
    const gy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
    let nx = -gx * s / 8, ny = gy * s / 8, nz = 1; // OpenGL convention (+Y up), as three.js expects
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = y * w + x; R[i] = nx * 0.5 + 0.5; G[i] = ny * 0.5 + 0.5; B[i] = nz * 0.5 + 0.5;
  }
  return [R, G, B];
}

// Narrow painted joints in the albedo: the fat dark joint of the source (outside the thinned joint
// core) is filled with the surrounding stone colour (normalised blur of stone-only pixels), and the
// core becomes a thin dark-brown grout with a soft edge. fill: { edge (work px), grout [r,g,b] mult, grime }
function fillJoints(big, st, f, S) {
  const n = S * S, ch = big.ch, k = S / 1024;
  const m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = st.wide[i] > 0.5 ? 0 : 1;
  const r = 14 * k, mb = blurXY(m, S, S, r, r), mb2 = blurXY(m, S, S, r * 2.5, r * 2.5);
  const g = f.grout || [0.42, 0.34, 0.3];
  for (let c = 0; c < 3; c++) {
    const cm = new Float32Array(n); for (let i = 0; i < n; i++) cm[i] = ch[c][i] * m[i];
    const a = blurXY(cm, S, S, r, r), a2 = blurXY(cm, S, S, r * 2.5, r * 2.5);
    for (let i = 0; i < n; i++) {
      const fillC = mb[i] > 0.08 ? a[i] / mb[i] : a2[i] / Math.max(mb2[i], 1e-3);
      const base = m[i] > 0.5 ? ch[c][i] : fillC;
      const t = smooth(0, f.edge ?? 2.5, st.D[i]); // 0 in the joint core -> grout
      const grime = 1 - (f.grime ?? 0.2) * (1 - smooth(0, (f.edge ?? 2.5) * 3, st.D[i])); // darker near joints
      ch[c][i] = (fillC * g[c] * (1 - t) + base * t) * grime;
    }
  }
}

async function processOne(name) {
  const cfg = CONFIG[name];
  const src = path.join(SRC, `${name}.png`);
  if (!fs.existsSync(src)) { console.log(`skip ${name}: no ${src}`); return null; }
  const img = await load(src);
  grade(img, cfg);
  makeSeamless(img, cfg);
  flatten(img, cfg);
  // resize to output size
  const S = cfg.size;
  const big = await load(await sharp(toBuf(img.ch, img.w, img.h), { raw: { width: img.w, height: img.h, channels: 3 } }).png().toBuffer(), S, S);
  let H, N, Rf, roughChs, structInfo = '';
  if (cfg.struct) {
    // structured sets: height from joints (distance transform + bevel), AO baked into the albedo,
    // rough map = R stone id, G roughness, B height (surface.js heightB reads B as "stone top")
    const st = structuredMaps(big, cfg);
    H = st.H; N = normalMap(H, S, S, cfg.normal); Rf = st.R; structInfo = st.info;
    if (cfg.struct.fill) fillJoints(big, st, cfg.struct.fill, S);
    const aoK = cfg.struct.aoAlbedo ?? 0.6;
    for (let i = 0; i < S * S; i++) { const a = 1 - aoK * (1 - st.AO[i]); for (let c = 0; c < 3; c++) big.ch[c][i] *= a; }
    roughChs = [st.id, Rf, H];
    const prev = async (a, nm) => sharp(toBuf([a], S, S), { raw: { width: S, height: S, channels: 1 } }).resize(512, 512).toColourspace('srgb').jpeg().toBuffer();
    const Lit = new Float32Array(S * S); const Ld = [-0.6, 0.55, 0.58]; const ll = Math.hypot(...Ld);
    for (let i = 0; i < S * S; i++) Lit[i] = Math.max(0, ((N[0][i] * 2 - 1) * Ld[0] + (N[1][i] * 2 - 1) * Ld[1] + (N[2][i] * 2 - 1) * Ld[2]) / ll) * 0.9 * st.AO[i];
    const nrm = await sharp(toBuf(N, S, S), { raw: { width: S, height: S, channels: 3 } }).resize(512, 512).jpeg().toBuffer();
    const litc = await sharp(toBuf([0, 1, 2].map((c) => { const o = new Float32Array(S * S); for (let i = 0; i < S * S; i++) o[i] = Math.min(1, big.ch[c][i] * Lit[i] * 2.2); return o; }), S, S), { raw: { width: S, height: S, channels: 3 } }).resize(512, 512).jpeg().toBuffer();
    const tiles = [await prev(H), await prev(st.AO), nrm, await prev(Lit), await prev(Rf), litc];
    await sharp({ create: { width: 1536, height: 1024, channels: 3, background: '#000' } })
      .composite(tiles.map((t, i) => ({ input: t, left: (i % 3) * 512, top: Math.floor(i / 3) * 512 }))).jpeg({ quality: 88 }).toFile(path.join(TILES, `${name}-struct.jpg`));
  } else {
    H = heightMap(big, cfg);
    N = normalMap(H, S, S, cfg.normal);
    const [r0, r1] = cfg.rough; Rf = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) { const t = cfg.roughInvert ? H[i] : 1 - H[i]; Rf[i] = r0 + (r1 - r0) * clamp01(0.15 + 0.85 * t); }
    roughChs = [Rf];
  }

  const raw = (chs) => sharp(toBuf(chs, S, S), { raw: { width: S, height: S, channels: chs.length } });
  await raw(big.ch).jpeg({ quality: 90, mozjpeg: true }).toFile(path.join(OUT, `${name}_albedo.jpg`));
  await raw(N).jpeg({ quality: 95, chromaSubsampling: "4:4:4" }).toFile(path.join(OUT, `${name}_normal.jpg`));
  await raw(roughChs).jpeg({ quality: 92, chromaSubsampling: '4:4:4' }).toFile(path.join(OUT, `${name}_rough.jpg`));

  // 3x3 tiling sheet (albedo) + small lit preview strip from the normal map
  const t = 512, alb = await raw(big.ch).resize(t, t).jpeg().toBuffer();
  const lit = new Float32Array(S * S); const Ld = [-0.5, 0.5, 0.7]; const ll = Math.hypot(...Ld);
  for (let i = 0; i < S * S; i++) lit[i] = Math.max(0, ((N[0][i] * 2 - 1) * Ld[0] + (N[1][i] * 2 - 1) * Ld[1] + (N[2][i] * 2 - 1) * Ld[2]) / ll) * 0.8;
  const litT = await raw([lit]).resize(t, t).toColourspace('srgb').jpeg().toBuffer();
  const comps = [];
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) comps.push({ input: alb, left: x * t, top: y * t });
  for (let x = 0; x < 3; x++) comps.push({ input: litT, left: x * t, top: 3 * t });
  await sharp({ create: { width: 3 * t, height: 4 * t, channels: 3, background: '#000' } }).composite(comps).jpeg({ quality: 85 }).toFile(path.join(TILES, `${name}.jpg`));

  console.log(`ok ${name} ${S}px ${img.shiftInfo} ${img.axisInfo || ""} ${structInfo}`);
  return { albedo: `textures/${name}_albedo.jpg`, normal: `textures/${name}_normal.jpg`, rough: `textures/${name}_rough.jpg`,
    size: S, worldSize: cfg.world, normalStrength: cfg.normal, roughness: cfg.rough, normalConvention: 'OpenGL (+Y)', ...(cfg.struct ? { roughChannels: 'R stone id, G roughness, B height; AO baked into albedo' } : {}), colorSpace: 'albedo sRGB, others linear' };
}

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CONFIG);
for (const n of names) if (!CONFIG[n]) { console.error(`unknown texture ${n}; known: ${Object.keys(CONFIG).join(', ')}`); process.exit(1); }
const manPath = path.join(OUT, 'manifest.json');
const manifest = fs.existsSync(manPath) ? JSON.parse(fs.readFileSync(manPath, 'utf8')) : {};
for (const n of names) { const e = await processOne(n); if (e) manifest[n] = e; }
fs.writeFileSync(manPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`manifest: ${Object.keys(manifest).length} textures`);

#!/usr/bin/env node
// Turns raw ChatGPT UI art (assets-src/gen/<name>.png) into game-ready files.
// Usage: node tools/ui-process.mjs            (all)
//        node tools/ui-process.mjs medallion icons_misc   (only these sources)
// Out:   public/backdrops/<name>.jpg, public/ui/title_art.jpg, public/ui/<piece>.png (transparent), public/ui/manifest.json
//        shots/ui-check/<name>.png  (each piece on a dark and a light background, for eyeballing)
// Cut-out: key color = median of the image border; alpha from RGB distance to it (t0..t1 ramp);
//          colors un-mixed from the key (C = a*F + (1-a)*K), spill removed in the edge band,
//          tiny specks dropped, alpha eroded 1 px and feathered, trimmed, resized.
// Sheets: a 2x2 icon sheet is keyed as a whole, its blobs grouped by quadrant, each cropped to a square icon.
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GEN = path.join(ROOT, 'assets-src/gen');
const UI = path.join(ROOT, 'public/ui');
const BD = path.join(ROOT, 'public/backdrops');
const CHECK = path.join(ROOT, 'shots/ui-check');
for (const d of [UI, BD, CHECK]) fs.mkdirSync(d, { recursive: true });

// ---- config ------------------------------------------------------------------
// jpg: painted pictures.  width: output width.  sat/gain/warm/gamma: grade (warm<0 = cooler).
// piece: cut-out.  max: longest side.  t0/t1: key distance ramp.  slice: 9-slice insets [top,right,bottom,left] in OUTPUT px.
// sheet: 2x2 icon sheet -> names in reading order (TL, TR, BL, BR); null = skip that quadrant.
const CONFIG = {
  door_village:   { jpg: 'backdrops', width: 3072, sat: 1.0, gain: 1.0, warm: 0, gamma: 1.0 },
  window_village: { jpg: 'backdrops', width: 3072, sat: 1.08, gain: 1.0, warm: -0.04, gamma: 1.0 },
  sky_night:      { jpg: 'backdrops', width: 3072, sat: 1.0, gain: 1.0, warm: 0, gamma: 1.0 },
  title_art:      { jpg: 'ui',        width: 2560, sat: 1.0, gain: 1.0, warm: 0, gamma: 1.0 },
  panel_parchment:{ piece: true, max: 1024 },
  panel_brass:    { piece: true, max: 1024, slice: [64, 64, 64, 64] }, // frame+wood ~30 px, corner ornaments ~58 px
  medallion:      { piece: true, max: 512 },
  banner_label:   { piece: true, max: 768, slice: [16, 64, 16, 64], note: 'pointed tips: stretch width only, scale height uniformly' },
  bar_frame:      { piece: true, max: 1024, slice: [20, 100, 20, 100], note: 'dark glass channel inside: about y 19..61 of 81, x from 96 to width-96; scale height uniformly' },
  ring_strike:    { piece: true, max: 512 },
  button:         { piece: true, max: 768, sat: 0.82, slice: [64, 64, 64, 64] },
  seal_wax:       { piece: true, max: 512, sat: 0.9, gain: 0.85 },
  stamp_grade:    { piece: true, max: 512 },
  divider:        { piece: true, max: 1024 },
  icons_weapons:  { sheet: ['icon_dagger', 'icon_longsword', 'icon_axe', 'icon_spear'] },
  icons_elements: { mode: 'diff', spillA: 0.95, erode: 2, alphaGamma: 3, sheet: [null, null, null, 'icon_star'] }, // green key fringed the glows; frost/fire/lightning come from icons_elements_b (black key)
  icons_elements_b: { mode: 'black', sheet: ['icon_frost', 'icon_fire', 'icon_lightning', 'icon_spark'] },
  icons_stats:    { sheet: ['icon_sharpness', 'icon_balance', 'icon_toughness', 'icon_power'] },
  icon_sharpness2: { piece: true, out: 'icon_sharpness', square: true, max: 256, sat: 0.55 }, // replaces the cropped sharpness blade from icons_stats
  icons_misc:     { mode: 'diff', spillA: 0.95, sheet: ['icon_coin', 'icon_moon', 'icon_hammer', 'icon_book'] },
  icons_shop_a:   { mode: 'diff', spillA: 0.95, sheet: ['icon_bellows', 'icon_chisel', 'icon_oil', 'icon_apprentice'] },   // Phase 8: shop upgrade icons
  icons_shop_b:   { mode: 'diff', spillA: 0.95, sheet: ['icon_hilt', 'icon_banner', 'icon_anvil', 'icon_whetstone'] },
};

// ---- helpers -----------------------------------------------------------------
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
async function load(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { d: new Float32Array(data), w: info.width, h: info.height };
}
function median(a) { a.sort((x, y) => x - y); return a[a.length >> 1]; }
function borderKey(img) {
  const { d, w, h } = img, r = [], g = [], b = [], m = 6;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x >= m && x < w - m && y >= m && y < h - m) continue;
    const i = (y * w + x) * 4; r.push(d[i]); g.push(d[i + 1]); b.push(d[i + 2]);
  }
  return [median(r), median(g), median(b)];
}
function boxBlur(a, w, h, r) { // separable box blur on a single channel, r in px
  if (r <= 0) return a.slice();
  const t = new Float32Array(a.length), o = new Float32Array(a.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * w + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) { t[y * w + x] = s / n; s += a[y * w + Math.min(x + r + 1, w - 1)] - a[y * w + Math.max(x - r, 0)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += t[Math.min(y + r + 1, h - 1) * w + x] - t[Math.max(y - r, 0) * w + x]; } }
  return o;
}
function erode(a, w, h) { // 3x3 min
  const o = new Float32Array(a.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let m = 1;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const v = a[clamp(y + j, 0, h - 1) * w + clamp(x + i, 0, w - 1)]; if (v < m) m = v; }
    o[y * w + x] = m; }
  return o;
}
function components(mask, w, h) { // 4-connected labels for mask>0; returns {lab, comps:[{n,x0,y0,x1,y1,cx,cy}]}
  const lab = new Int32Array(w * h).fill(-1), comps = [], st = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || lab[s] >= 0) continue;
    const id = comps.length, c = { n: 0, x0: w, y0: h, x1: 0, y1: 0, sx: 0, sy: 0 };
    lab[s] = id; st.push(s);
    while (st.length) { const p = st.pop(), x = p % w, y = (p / w) | 0;
      c.n++; c.sx += x; c.sy += y; if (x < c.x0) c.x0 = x; if (x > c.x1) c.x1 = x; if (y < c.y0) c.y0 = y; if (y > c.y1) c.y1 = y;
      for (const q of [p - 1, p + 1, p - w, p + w]) {
        if (q < 0 || q >= w * h) continue; if ((q === p - 1 && x === 0) || (q === p + 1 && x === w - 1)) continue;
        if (mask[q] && lab[q] < 0) { lab[q] = id; st.push(q); } } }
    c.cx = c.sx / c.n; c.cy = c.sy / c.n; comps.push(c);
  }
  return { lab, comps };
}

// Key out the background. Returns RGBA float image with straight (un-premultiplied) color.
function keyOut(img, cfg) {
  const { d, w, h } = img, K = cfg.key || borderKey(img), N = w * h;
  const t0 = cfg.t0 ?? 70, t1 = cfg.t1 ?? 170;
  let A = new Float32Array(N);
  const domK = K.map(v => v > 128), diffOf = (r, g, b) => { const c = [r, g, b];
    return Math.min(...c.filter((_, k) => domK[k])) - Math.max(...c.filter((_, k) => !domK[k]).concat([0])); };
  const kd = diffOf(...K), d0 = cfg.d0 ?? 25;
  for (let p = 0; p < N; p++) { const i = p * 4;
    if (cfg.mode === 'black') { // luminance key for glowing art on black: alpha from the brightest channel
      A[p] = clamp((Math.max(d[i], d[i + 1], d[i + 2]) - (cfg.b0 ?? 12)) / ((cfg.b1 ?? 150) - (cfg.b0 ?? 12))); continue; }
    if (cfg.mode === 'diff') { // colour-difference key: better for soft glows (alpha = how much key colour is left)
      A[p] = 1 - clamp((diffOf(d[i], d[i + 1], d[i + 2]) - d0) / (kd - d0)); continue; }
    const dist = Math.hypot(d[i] - K[0], d[i + 1] - K[1], d[i + 2] - K[2]);
    A[p] = clamp((dist - t0) / (t1 - t0)); }
  // drop specks: solid components smaller than minArea (fraction of image)
  const solid = new Uint8Array(N); for (let p = 0; p < N; p++) solid[p] = A[p] > 0.5 ? 1 : 0;
  const { lab, comps } = components(solid, w, h), minA = (cfg.minArea ?? 0.0004) * N;
  const keep = comps.map(c => c.n >= minA);
  // pixels of dropped specks and faint halo not touching kept blobs -> 0
  const keptMask = new Float32Array(N); for (let p = 0; p < N; p++) keptMask[p] = lab[p] >= 0 && keep[lab[p]] ? 1 : 0;
  const near = boxBlur(keptMask, w, h, cfg.haloR ?? 6);
  for (let p = 0; p < N; p++) if (near[p] <= 0) A[p] = 0; else if (lab[p] >= 0 && !keep[lab[p]]) A[p] = 0;
  // un-mix the key color from partially transparent pixels
  const out = new Float32Array(N * 4), dom = K.map(v => v > 128), anyDom = dom.some(Boolean);
  const band = boxBlur(A.map(a => (a > 0.98 ? 1 : 0)), w, h, 2);
  for (let p = 0; p < N; p++) { const i = p * 4, a = A[p];
    let c = [d[i], d[i + 1], d[i + 2]];
    if (a > 0 && a < 1) c = c.map((v, k) => clamp((v - (1 - a) * K[k]) / Math.max(a, 0.15), 0, 255));
    if (anyDom && band[p] < 0.999 && a < (cfg.spillA ?? 1.01)) { // spill suppression near edges
      const o = c.filter((_, k) => !dom[k]), hi = Math.min(...c.filter((_, k) => dom[k]));
      const lo = o.length ? (cfg.mode === 'diff' ? o.reduce((x, y) => x + y, 0) / o.length : Math.max(...o)) : 0;
      const spill = hi - lo; if (spill > 0) c = c.map((v, k) => (dom[k] ? v - spill * 0.9 : v)); }
    out[i] = c[0]; out[i + 1] = c[1]; out[i + 2] = c[2]; out[i + 3] = a; }
  // erode 1 px then feather
  let a2 = new Float32Array(N); for (let p = 0; p < N; p++) a2[p] = out[p * 4 + 3];
  for (let e = 0; e < (cfg.erode ?? 1); e++) a2 = erode(a2, w, h);
  const fr = cfg.feather ?? 1; if (fr > 0) { const b = boxBlur(a2, w, h, fr); for (let p = 0; p < N; p++) a2[p] = Math.min(a2[p] * 0.5 + b[p] * 0.5, out[p * 4 + 3]); }
  const ga = cfg.alphaGamma ?? 1; // >1 chokes soft halos (painted glows that do not un-mix cleanly)
  for (let p = 0; p < N; p++) out[p * 4 + 3] = ga === 1 ? a2[p] : Math.pow(a2[p], ga);
  return { d: out, w, h, key: K };
}
function crop(img, x0, y0, x1, y1) {
  const w = x1 - x0 + 1, h = y1 - y0 + 1, o = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) o.set(img.d.subarray(((y + y0) * img.w + x0) * 4, ((y + y0) * img.w + x1 + 1) * 4), y * w * 4);
  return { d: o, w, h };
}
function bbox(img, thr = 0.03) {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.d[(y * img.w + x) * 4 + 3] > thr) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}
function toSharp(img) {
  const b = Buffer.alloc(img.w * img.h * 4);
  for (let i = 0; i < b.length; i++) b[i] = (i & 3) === 3 ? Math.round(img.d[i] * 255) : Math.round(clamp(img.d[i], 0, 255));
  return sharp(b, { raw: { width: img.w, height: img.h, channels: 4 } });
}
async function savePng(img, file, maxW, maxH, pad = 4, square = false) {
  let [x0, y0, x1, y1] = bbox(img);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(img.w - 1, x1 + pad); y1 = Math.min(img.h - 1, y1 + pad);
  let c = crop(img, x0, y0, x1, y1);
  let s = toSharp(c);
  if (square) { const S = Math.max(c.w, c.h);
    s = sharp(await s.png().toBuffer()).extend({ top: (S - c.h) >> 1, bottom: S - c.h - ((S - c.h) >> 1), left: (S - c.w) >> 1, right: S - c.w - ((S - c.w) >> 1), background: { r: 0, g: 0, b: 0, alpha: 0 } }); }
  const buf = await sharp(await s.png().toBuffer()).resize({ width: maxW, height: maxH, fit: 'inside', withoutEnlargement: !square, kernel: 'lanczos3' })
    .png({ compressionLevel: 9, palette: false }).toBuffer();
  fs.writeFileSync(file, buf);
  const m = await sharp(buf).metadata(); return { width: m.width, height: m.height, srcScale: m.width / c.w };
}
async function checkComposite(files, out) {
  const tiles = [];
  for (const f of files) {
    const m = await sharp(f).metadata(), sc = Math.min(1, 360 / Math.max(m.width, m.height));
    const im = await sharp(f).resize(Math.round(m.width * sc), Math.round(m.height * sc)).png().toBuffer();
    const mm = await sharp(im).metadata(), W = mm.width + 24, H = mm.height + 24;
    for (const bg of [{ r: 22, g: 17, b: 14 }, { r: 214, g: 206, b: 190 }])
      tiles.push(await sharp({ create: { width: W, height: H, channels: 4, background: { ...bg, alpha: 1 } } }).composite([{ input: im, left: 12, top: 12 }]).png().toBuffer());
  }
  const metas = await Promise.all(tiles.map(t => sharp(t).metadata()));
  const rowH = []; let W = 0; for (let i = 0; i < tiles.length; i += 2) { rowH.push(Math.max(metas[i].height, metas[i + 1].height)); W = Math.max(W, metas[i].width + metas[i + 1].width); }
  const comp = []; let y = 0;
  for (let i = 0, r = 0; i < tiles.length; i += 2, r++) { comp.push({ input: tiles[i], left: 0, top: y }, { input: tiles[i + 1], left: metas[i].width, top: y }); y += rowH[r]; }
  await sharp({ create: { width: W, height: y, channels: 4, background: { r: 128, g: 128, b: 128, alpha: 1 } } }).composite(comp).png().toFile(out);
}

// ---- processors --------------------------------------------------------------
async function doJpg(name, cfg) {
  const img = await load(path.join(GEN, name + '.png')), { d } = img;
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
    r *= 1 + cfg.warm; b *= 1 - cfg.warm;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    [r, g, b] = [r, g, b].map(v => Math.pow(clamp((l + (v - l) * cfg.sat) * cfg.gain), cfg.gamma));
    d[i] = r * 255; d[i + 1] = g * 255; d[i + 2] = b * 255; d[i + 3] = 1;
  }
  const out = path.join(cfg.jpg === 'ui' ? UI : BD, name + '.jpg');
  await toSharp(img).removeAlpha().resize({ width: cfg.width, kernel: 'lanczos3' }).sharpen({ sigma: 0.8, m1: 0.3, m2: 0.6 })
    .jpeg({ quality: 90, chromaSubsampling: '4:4:4', mozjpeg: true }).toFile(out);
  const m = await sharp(out).metadata();
  await sharp(out).resize({ width: 1200 }).toFile(path.join(CHECK, name + '.png'));
  return [{ name, file: path.relative(path.join(ROOT, 'public'), out), width: m.width, height: m.height }];
}
async function doPiece(name, cfg) {
  const img = keyOut(await load(path.join(GEN, name + '.png')), cfg);
  if (cfg.sat !== undefined || cfg.gain !== undefined) for (let i = 0; i < img.d.length; i += 4) { // optional grade
    const l = 0.2126 * img.d[i] + 0.7152 * img.d[i + 1] + 0.0722 * img.d[i + 2];
    for (let k = 0; k < 3; k++) img.d[i + k] = clamp((l + (img.d[i + k] - l) * (cfg.sat ?? 1)) * (cfg.gain ?? 1), 0, 255); }
  const outName = cfg.out || name, out = path.join(UI, outName + '.png');
  const r = await savePng(img, out, cfg.max, cfg.max, cfg.square ? 10 : 4, !!cfg.square);
  await checkComposite([out], path.join(CHECK, name + '.png'));
  const e = { name: outName, file: 'ui/' + outName + '.png', width: r.width, height: r.height };
  if (cfg.slice) e.slice = { top: cfg.slice[0], right: cfg.slice[1], bottom: cfg.slice[2], left: cfg.slice[3] };
  if (cfg.note) e.note = cfg.note;
  console.log(`  ${outName}: ${r.width}x${r.height} key=${img.key.map(Math.round)}`);
  return [e];
}
async function doSheet(name, cfg) {
  const img = keyOut(await load(path.join(GEN, name + '.png')), { minArea: 0.0003, ...cfg });
  const { w, h } = img, res = [], files = [];
  for (let q = 0; q < 4; q++) {
    const nm = cfg.sheet[q]; if (!nm) continue;
    const qx = q & 1, qy = q >> 1, x0 = qx * (w >> 1), y0 = qy * (h >> 1);
    const c = crop(img, x0, y0, x0 + (w >> 1) - 1, y0 + (h >> 1) - 1);
    const [bx0, by0, bx1, by1] = bbox(c);
    const touches = bx0 <= 1 || by0 <= 1 || bx1 >= c.w - 2 || by1 >= c.h - 2;
    const out = path.join(UI, nm + '.png');
    const r = await savePng(c, out, cfg.size ?? 256, cfg.size ?? 256, 10, true);
    files.push(out); res.push({ name: nm, file: 'ui/' + nm + '.png', width: r.width, height: r.height });
    console.log(`  ${nm}: ${r.width}x${r.height}${touches ? '  WARNING: touches quadrant edge' : ''}`);
  }
  await checkComposite(files, path.join(CHECK, name + '.png'));
  return res;
}

// ---- main --------------------------------------------------------------------
const only = process.argv.slice(2);
const mfFile = path.join(UI, 'manifest.json');
const manifest = fs.existsSync(mfFile) ? JSON.parse(fs.readFileSync(mfFile)) : { note: 'Made by tools/ui-process.mjs from ChatGPT images in assets-src/gen. slice = 9-slice insets in px (CSS border-image-slice order: top right bottom left).', items: {} };
for (const [name, cfg] of Object.entries(CONFIG)) {
  if (only.length && !only.includes(name)) continue;
  if (!fs.existsSync(path.join(GEN, name + '.png'))) { console.log(`skip ${name} (no raw image yet)`); continue; }
  console.log(name);
  const items = cfg.jpg ? await doJpg(name, cfg) : cfg.sheet ? await doSheet(name, cfg) : await doPiece(name, cfg);
  for (const it of items) manifest.items[it.name] = it;
}
fs.writeFileSync(mfFile, JSON.stringify(manifest, null, 2) + '\n');
console.log('manifest:', Object.keys(manifest.items).length, 'items');

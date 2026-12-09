// Pure DSP for the sampled-in-code instruments (no Web Audio here, runs in node too).
// Plucked strings (extended Karplus-Strong), hand bells (inharmonic partials) and drums
// (tuned membrane) are rendered into Float32Arrays at RENDER_SR and cached by key, so the
// same notes play in realtime and in OfflineAudioContext renders.
export const RENDER_SR = 32000;

export const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

// small seeded PRNG (mulberry32)
export function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// RBJ biquad coefficients
export function biquad(type, f, q, gainDb, sr) {
  const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q);
  const A = Math.pow(10, (gainDb || 0) / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
  else if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } // 'bp' (0 dB peak)
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
export function applyBiquad(x, k) {
  const [b0, b1, b2, a1, a2] = k; let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let n = 0; n < x.length; n++) {
    const xn = x[n], y = b0 * xn + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = xn; y2 = y1; y1 = y; x[n] = y;
  }
  return x;
}
function onePole(x, cutoff, sr) { const a = Math.exp((-2 * Math.PI * cutoff) / sr); let y = 0; for (let n = 0; n < x.length; n++) { y = (1 - a) * x[n] + a * y; x[n] = y; } return x; }
function normPeak(x, peak) { let m = 0; for (let n = 0; n < x.length; n++) m = Math.max(m, Math.abs(x[n])); if (m > 0) { const g = peak / m; for (let n = 0; n < x.length; n++) x[n] *= g; } return x; }
function fadeTail(x, sr, sec = 0.05) { const n0 = Math.max(0, x.length - Math.floor(sec * sr)); for (let n = n0; n < x.length; n++) x[n] *= (x.length - n) / (x.length - n0); return x; }

// ---------- plucked strings ----------
// Instrument voicings. t60 = decay of the fundamental at 220 Hz (scaled by pitch), S = loop
// filter tap (more = darker: higher partials die sooner), pick = pluck point along the string,
// soft = excitation smoothing (finger flesh) per layer, body = soundboard resonances.
export const PLUCK = {
  lute: { t60: 2.2, tilt: 0.45, S: 0.5, pick: 0.2, maxDur: 2.0, noise: 0.12,
    soft: { thumb: [900, 1500], finger: [1800, 3200] },
    body: [['hp', 70, 0.7, 0], ['peak', 105, 2.5, 5], ['peak', 230, 2.0, 3], ['peak', 410, 2.2, 2.5], ['peak', 2600, 0.8, -4], ['lp', 4200, 0.6, 0]] },
  harp: { t60: 5.0, tilt: 0.4, S: 0.32, pick: 0.11, maxDur: 3.4, noise: 0.18,
    soft: { finger: [2600, 5200] },
    body: [['hp', 110, 0.7, 0], ['peak', 260, 1.6, 2], ['peak', 640, 1.8, 2.5], ['peak', 1500, 1.2, 1.5], ['lp', 7500, 0.6, 0]] },
};
export function renderPluck(kind, midi, layer = 1, stroke = 'finger', sr = RENDER_SR) {
  const P = PLUCK[kind], f = midiHz(midi);
  const rnd = prng((midi * 131 + layer * 17 + (stroke === 'thumb' ? 7 : 0) + (kind === 'harp' ? 1000 : 0)) | 0);
  const N = sr / f;
  const t60 = P.t60 * Math.pow(220 / f, P.tilt);
  const w = (2 * Math.PI * f) / sr, rho = Math.pow(10, -3 / (f * t60));
  // decay stretching: on high strings the two-tap loop filter alone would kill the note, so
  // lower the tap S until its own loss at the fundamental matches the wanted T60
  const kS = (1 - rho * rho) / (2 * (1 - Math.cos(w)));
  const S = Math.min(P.S, kS < 0.25 ? (1 - Math.sqrt(1 - 4 * kS)) / 2 : P.S);
  const L = Math.max(2, Math.floor(N - S - 0.1)), apd = N - S - L, C = (1 - apd) / (1 + apd);
  const Hmag = Math.sqrt((1 - S) * (1 - S) + S * S + 2 * (1 - S) * S * Math.cos(w));
  const g = Math.min(0.99999, rho / Hmag);
  // excitation: ideal pluck triangle at the pick point + a little noise, smoothed by finger flesh
  const exc = new Float32Array(L);
  const pk = Math.max(1, Math.round(P.pick * L));
  for (let n = 0; n < L; n++) exc[n] = (n < pk ? n / pk : (L - n) / (L - pk)) + P.noise * (rnd() * 2 - 1);
  const soft = (P.soft[stroke] || P.soft.finger)[layer > 0 ? 1 : 0];
  onePole(exc, soft, sr); onePole(exc, soft * 1.5, sr);
  // pick-position comb: removes the harmonics with a node at the pluck point
  const cp = Math.round(P.pick * L);
  for (let n = L - 1; n >= cp; n--) exc[n] -= 0.5 * exc[n - cp];
  let mean = 0; for (let n = 0; n < L; n++) mean += exc[n]; mean /= L; for (let n = 0; n < L; n++) exc[n] -= mean;
  const len = Math.floor(Math.min(P.maxDur, t60 * 1.1) * sr);
  const out = new Float32Array(len), buf = exc;
  let idx = 0, prev = 0, ax = 0, ay = 0;
  for (let n = 0; n < len; n++) {
    const x = buf[idx]; out[n] = x;
    const lf = g * ((1 - S) * x + S * prev); prev = x;
    const ap = C * lf + ax - C * ay; ax = lf; ay = ap;
    buf[idx] = ap; idx++; if (idx === L) idx = 0;
  }
  for (const [t, fq, q, gd] of P.body) applyBiquad(out, biquad(t, fq, q, gd, sr));
  // a short 'thock' of the finger/nail meeting the string, louder when plucked hard
  const tl = Math.floor(0.004 * sr);
  for (let n = 0; n < tl; n++) out[n] += (rnd() * 2 - 1) * 0.08 * (layer > 0 ? 1 : 0.5) * (1 - n / tl);
  return fadeTail(normPeak(out, 1), sr);
}

// ---------- hand bells ----------
const BELL = { ratios: [1, 1.004, 2.01, 2.42, 3.0, 4.18, 5.43, 6.79], amps: [1, 0.55, 0.5, 0.3, 0.42, 0.2, 0.12, 0.06], t60: [3.4, 3.1, 2.3, 1.6, 1.5, 0.9, 0.6, 0.4] };
export function renderBell(midi, layer = 1, sr = RENDER_SR) {
  const f = midiHz(midi), len = Math.floor(3.6 * sr), out = new Float32Array(len);
  const rnd = prng(midi * 977 + layer);
  BELL.ratios.forEach((r, i) => {
    const fr = f * r; if (fr > sr * 0.45) return;
    const k = 6.91 / BELL.t60[i], a = BELL.amps[i] * (layer > 0 || i < 4 ? 1 : 0.5), ph = rnd() * 6.28;
    for (let n = 0; n < len; n++) { const t = n / sr; out[n] += a * Math.exp(-k * t) * Math.sin(2 * Math.PI * fr * t + ph); }
  });
  const tl = Math.floor(0.003 * sr); // clapper strike
  for (let n = 0; n < tl; n++) out[n] += (rnd() * 2 - 1) * 0.3 * (1 - n / tl);
  for (let n = 0; n < Math.floor(0.002 * sr); n++) out[n] *= n / (0.002 * sr);
  return fadeTail(normPeak(out, 1), sr, 0.2);
}

// ---------- drums: tuned membrane (pitch-dropping sine + 2nd mode) + filtered noise ----------
export const DRUM = {
  B: { f: 68, drop: 1.6, dropT: 0.03, t60: 0.55, m2: 1.59, m2a: 0.3, m2t: 0.25, nf: ['lp', 500], na: 0.35, nt: 0.05, dur: 0.7 },   // bodhran, open low stroke
  T: { f: 146, drop: 1.3, dropT: 0.02, t60: 0.38, m2: 2.13, m2a: 0.3, m2t: 0.18, nf: ['bp', 1100], na: 0.35, nt: 0.03, dur: 0.5 }, // frame drum, open tone
  t: { f: 250, drop: 1.15, dropT: 0.01, t60: 0.12, m2: 1.71, m2a: 0.4, m2t: 0.06, nf: ['bp', 1900], na: 0.6, nt: 0.016, dur: 0.2 }, // finger tip near the rim
};
export function renderDrum(kind, layer = 1, sr = RENDER_SR) {
  const D = DRUM[kind], len = Math.floor(D.dur * sr), out = new Float32Array(len);
  const rnd = prng(kind.charCodeAt(0) * 31 + layer);
  let ph = 0, ph2 = 0;
  const k = 6.91 / D.t60, k2 = 6.91 / D.m2t;
  for (let n = 0; n < len; n++) {
    const t = n / sr, fr = D.f * (1 + (D.drop - 1) * Math.exp(-t / D.dropT));
    ph += (2 * Math.PI * fr) / sr; ph2 += (2 * Math.PI * fr * D.m2) / sr;
    out[n] = Math.exp(-k * t) * Math.sin(ph) + D.m2a * Math.exp(-k2 * t) * Math.sin(ph2);
  }
  const nz = new Float32Array(len);
  for (let n = 0; n < len; n++) nz[n] = (rnd() * 2 - 1) * Math.exp(-n / sr / D.nt);
  applyBiquad(nz, biquad(D.nf[0], D.nf[1] * (layer > 0 ? 1.2 : 0.8), 0.9, 0, sr));
  const na = D.na * (layer > 0 ? 1 : 0.6);
  for (let n = 0; n < len; n++) out[n] += na * nz[n];
  for (let n = 0; n < Math.floor(0.0015 * sr); n++) out[n] *= n / (0.0015 * sr);
  return fadeTail(normPeak(out, 1), sr, 0.03);
}

// ---------- shared buffer cache (Float32Array per key) ----------
const cache = new Map();
export function sampleFor(key) {
  let b = cache.get(key); if (b) return b;
  const [k, a, l, s] = key.split(':');
  if (k === 'lute' || k === 'harp') b = renderPluck(k, +a, +l, s || 'finger');
  else if (k === 'bell') b = renderBell(+a, +l);
  else b = renderDrum(a, +l);
  cache.set(key, b); return b;
}
export const hasSample = (key) => cache.has(key);
// render a list of keys in small slices (budget ms per slice) so no frame hitches
export function prerender(keys, budgetMs = 4, done) {
  const todo = keys.filter((k) => !cache.has(k)); let i = 0;
  const step = () => {
    const t0 = performance.now();
    while (i < todo.length && performance.now() - t0 < budgetMs) sampleFor(todo[i++]);
    if (i < todo.length) setTimeout(step, 0); else done && done();
  };
  step();
}

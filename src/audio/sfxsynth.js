// Pure synthesis of every one-shot sound effect into mono Float32Arrays at SFX_SR (no Web Audio,
// runs in node for the checks). Each recipe layers damped modal partials (recursive resonators),
// filtered noise bursts, swept band-pass noise (state-variable filter), crackle grains, pitch-
// dropping thumps and impulse-train creaks. RECIPES[name] = { v: variants, render(rnd, vi, sub) };
// `sub` is the parameter sub-key (hammer temperature band + kind, element, medium...). The engine
// (sfx.js) caches one buffer per `name|sub|variant` and adds live pitch/gain/timing jitter.
import { prng, biquad, applyBiquad } from './dsp.js';

export const SFX_SR = 44100;
const SR = SFX_SR, TAU = Math.PI * 2;
const D = { D4: 293.66, A4: 440, D5: 587.33, E5: 659.26, F5: 698.46, A5: 880, C6: 1046.5, D6: 1174.66, E6: 1318.5, A6: 1760, D7: 2349.3 };

// ---------------- building blocks ----------------
const mk = (sec) => new Float32Array(Math.max(1, Math.ceil(sec * SR)));
// damped sine a*e^(-6.91 t/t60)*sin(2 pi f t + ph), by the 2-pole recursion; optional soft attack
export function partial(o, t0, f, a, t60, { ph = 0, atk = 0 } = {}) {
  if (f <= 0 || f >= SR * 0.45 || a === 0) return;
  const n0 = Math.max(0, Math.floor(t0 * SR)), r = Math.exp(-6.91 / (t60 * SR)), w = (TAU * f) / SR;
  const len = Math.min(o.length - n0, Math.ceil(t60 * SR * 1.35));
  const c = 2 * r * Math.cos(w), r2 = r * r, an = atk > 0 ? 1 / (atk * SR) : 0;
  let y2 = Math.sin(ph), y1 = r * Math.sin(w + ph);
  for (let n = 0; n < len; n++) {
    const y = n === 0 ? y2 : n === 1 ? y1 : c * y1 - r2 * y2;
    if (n >= 2) { y2 = y1; y1 = y; }
    o[n0 + n] += a * y * (an ? 1 - Math.exp(-n * an) : 1);
  }
}
// filtered noise burst, scaled to RMS 0.35 before the envelope; env(t) or atk/t60
export function noise(o, t0, dur, rnd, { a = 1, atk = 0.001, t60 = dur, hp, lp, bp, q = 1, env, lp2 } = {}) {
  const n0 = Math.floor(t0 * SR), n = Math.min(Math.ceil(dur * SR), o.length - n0); if (n <= 0) return;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = rnd() * 2 - 1;
  if (hp) applyBiquad(x, biquad('hp', hp, 0.7, 0, SR));
  if (lp) applyBiquad(x, biquad('lp', lp, 0.7, 0, SR));
  if (lp2) applyBiquad(x, biquad('lp', lp2, 0.7, 0, SR));
  if (bp) applyBiquad(x, biquad('bp', bp, q, 0, SR));
  let e = 0; for (let i = 0; i < n; i++) e += x[i] * x[i];
  const g = (0.35 / Math.sqrt(e / n + 1e-12)) * a, k = 6.91 / t60;
  for (let i = 0; i < n; i++) { const t = i / SR; o[n0 + i] += x[i] * g * (env ? env(t) : Math.min(1, t / atk) * Math.exp(-k * t)); }
}
// band-pass noise whose centre moves: fOf(t) Hz, env(t) amplitude (Chamberlin SVF)
export function sweep(o, t0, dur, rnd, fOf, env, { a = 1, q = 2, src = null } = {}) {
  const n0 = Math.floor(t0 * SR), n = Math.min(Math.ceil(dur * SR), o.length - n0);
  let low = 0, band = 0; const q1 = 1 / q, g = a * 1.6 / Math.sqrt(q);
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = 2 * Math.sin((Math.PI * Math.min(7000, fOf(t))) / SR);
    const x = src ? src(t, i) : rnd() * 2 - 1;
    low += f * band; const high = x - low - q1 * band; band += f * high;
    o[n0 + i] += band * g * env(t);
  }
}
// crackle: random micro-grains (decaying noise blips), rate(t) per second, then hp/lp
export function crackle(o, t0, dur, rnd, { rate = 60, a = 1, hp = 1500, lp = 0, grain = 0.0007, rateOf = null, ampOf = null } = {}) {
  const n0 = Math.floor(t0 * SR), n = Math.min(Math.ceil(dur * SR), o.length - n0); if (n <= 0) return;
  const x = new Float32Array(n), gl = Math.ceil(grain * 5 * SR), k = 1 / (grain * SR);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if (rnd() < ((rateOf ? rateOf(t) : rate) / SR)) {
      const amp = (0.2 + 0.8 * rnd() ** 2) * (rnd() < 0.5 ? -1 : 1) * (ampOf ? ampOf(t) : 1);
      for (let j = 0; j < gl && i + j < n; j++) x[i + j] += amp * (rnd() * 2 - 1) * Math.exp(-j * k);
    }
  }
  if (hp) applyBiquad(x, biquad('hp', hp, 0.7, 0, SR));
  if (lp) applyBiquad(x, biquad('lp', lp, 0.7, 0, SR));
  for (let i = 0; i < n; i++) o[n0 + i] += x[i] * a;
}
// sine with an exponential pitch drop f1 -> f2 (tau s), amplitude decay t60
export function thump(o, t0, f1, f2, tau, t60, a = 1) {
  const n0 = Math.floor(t0 * SR), n = Math.min(Math.ceil(t60 * 1.3 * SR), o.length - n0); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / SR, f = f2 + (f1 - f2) * Math.exp(-t / tau); ph += (TAU * f) / SR; o[n0 + i] += a * Math.sin(ph) * Math.min(1, t / 0.0015) * Math.exp((-6.91 * t) / t60); }
}
// creak: impulse train at rateOf(t) Hz with jitter, through parallel resonators [f, q, gain]
export function creak(o, t0, dur, rnd, rateOf, ampOf, res, a = 1) {
  const n0 = Math.floor(t0 * SR), n = Math.min(Math.ceil(dur * SR), o.length - n0); if (n <= 0) return;
  const x = new Float32Array(n); let next = 0;
  for (let i = 0; i < n; i++) { const t = i / SR; if (t >= next) { x[i] = ampOf(t) * (0.6 + 0.4 * rnd()); next = t + (1 / Math.max(5, rateOf(t))) * (0.8 + 0.4 * rnd()); } }
  const y = new Float32Array(n);
  for (const [f, q, g] of res) { const z = Float32Array.from(x); applyBiquad(z, biquad('bp', f, q, 0, SR)); for (let i = 0; i < n; i++) y[i] += z[i] * g; }
  for (let i = 0; i < n; i++) o[n0 + i] += y[i] * a * 6;
}
// small metallic object: inharmonic partials with jitter, upper ones dying faster
export function metal(o, t0, rnd, f0, ratios, amps, t60, a = 1, jit = 0.015) {
  ratios.forEach((r, i) => partial(o, t0, f0 * r * (1 + (rnd() - 0.5) * jit), a * amps[i] * (0.8 + 0.4 * rnd()), t60 / (1 + 0.45 * i), { ph: rnd() * TAU }));
}
// a soft tuned chime (UI cues: in the music's key, D)
function chime(o, t0, f, a, t60, rnd) {
  partial(o, t0, f, a, t60, { atk: 0.002 });
  partial(o, t0, f * 2.01, a * 0.35, t60 * 0.5, { atk: 0.001, ph: rnd() });
  partial(o, t0, f * 3.0, a * 0.12, t60 * 0.3, { atk: 0.001 });
  partial(o, t0, f * 4.17, a * 0.06, t60 * 0.2);
}
const BAR = [1, 2.756, 5.404, 8.933, 13.34, 18.64]; // free-free bar modes (a blade on the anvil)
const ANVIL = [[322, 1], [763, 0.62], [1187, 0.5], [1745, 0.38], [2410, 0.26], [3215, 0.16], [4120, 0.1]];
const TONGS = [1, 2.71, 5.1, 8.3];
export function normPeak(x, peak = 1) { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); if (m > 0) { const g = peak / m; for (let i = 0; i < x.length; i++) x[i] *= g; } return x; }
function fadeOut(x, sec = 0.03) { const n0 = Math.max(0, x.length - Math.floor(sec * SR)); for (let i = n0; i < x.length; i++) x[i] *= (x.length - i) / (x.length - n0); return x; }
const ex = (t, t60) => Math.exp((-6.91 * t) / t60);
const hump = (t, a, d) => (t < a ? t / a : Math.exp((-6.91 * (t - a)) / d)); // attack a, then t60 d

// ---------------- the hammer ----------------
// Bands by steel temperature. Hot steel is soft: the blow squashes it (thud, little ring, the anvil
// barely answers). As it cools it stiffens: the blade rings higher and longer and the anvil rings out.
export const HAMMER_BANDS = [
  { T: 1150, f0: 330, t60: 0.09, thud: 1.0, anvil: 0.18, bright: 0.2 },
  { T: 1000, f0: 430, t60: 0.2, thud: 0.75, anvil: 0.32, bright: 0.4 },
  { T: 870, f0: 560, t60: 0.42, thud: 0.5, anvil: 0.5, bright: 0.65 },
  { T: 760, f0: 700, t60: 0.75, thud: 0.32, anvil: 0.7, bright: 0.85 },
  { T: 600, f0: 880, t60: 1.15, thud: 0.2, anvil: 0.85, bright: 1.0 }, // cold: harsh high clank
];
export function hammerBand(T) { let b = 0, d = 1e9; HAMMER_BANDS.forEach((B, i) => { const e = Math.abs(B.T - T); if (e < d) { d = e; b = i; } }); return b; }
// layers: 'all' | 'blade' (steel ring only, for the pitch/decay check)
export function renderHammer(rnd, band, kind, { layers = 'all', tool = false, hero = false } = {}) {
  const B = HAMMER_BANDS[band], perfect = kind === 'perfect' || hero, miss = kind === 'miss';
  const o = mk(0.3 + Math.max(B.t60 * 2.2, 0.5 + B.anvil * 1.1) + (hero ? 0.6 : 0));
  const blade = layers === 'blade';
  if (!blade) {
    // face contact: a 1-3 ms broadband click, harder as the steel cools; muffled on a miss
    noise(o, 0, 0.014, rnd, { a: (0.55 + 0.7 * B.bright) * (miss ? 0.6 : 1) * (perfect ? 1.15 : 1), atk: 0.0002, t60: 0.0045 + 0.004 * B.thud, hp: miss ? 300 : 1400, lp: miss ? 2600 : 11000 });
    // mass: the hammer driving soft steel into the anvil (sine drop) + a short squash of low noise
    thump(o, 0, 170, 58, 0.025, 0.07 + 0.11 * B.thud, (0.5 + 0.6 * B.thud) * (miss ? 1.2 : 1));
    noise(o, 0, 0.12, rnd, { a: 0.55 * B.thud, atk: 0.0006, t60: 0.05, lp: 520 });
    // anvil bell: answers more when the steel is cold; a miss is an off-centre clunk on the face
    const an = (miss ? 0.75 : perfect ? 0.95 : 0.8) * B.anvil + (miss ? 0.35 : 0);
    ANVIL.forEach(([f, g], i) => partial(o, 0.0005, f * (1 + (rnd() - 0.5) * 0.008), an * g * 0.42, (miss ? 0.16 : 0.5 + 0.9 * B.anvil) / (1 + 0.28 * i), { ph: rnd() * TAU }));
    if (miss) noise(o, 0, 0.09, rnd, { a: 0.6, atk: 0.0005, t60: 0.05, bp: 900, q: 2.2 });
    if (tool) metal(o, 0.001, rnd, 1460, [1, 2.4, 4.6], [0.5, 0.3, 0.18], 0.35 + 0.3 * B.anvil, 0.55);
    if (hero) { thump(o, 0, 110, 42, 0.06, 0.5, 0.9); noise(o, 0.004, 0.5, rnd, { a: 0.35, atk: 0.003, t60: 0.35, hp: 3000 }); }
  }
  if (!miss) {
    // the blade: free-bar modes, upper partials by brightness (cold = harsh), perfect = fuller + longer
    const amps = [1, 0.75, 0.55, 0.42, 0.3, 0.2];
    BAR.forEach((r, i) => {
      const br = i < 2 ? 1 : (B.bright * (perfect ? 1.3 : 1)) ** (0.6 + 0.3 * i);
      partial(o, 0.0004, B.f0 * r * (1 + (rnd() - 0.5) * 0.014), 0.55 * amps[i] * br * (perfect ? 1.15 : 1), (B.t60 * (perfect ? 1.3 : 1)) / (1 + 0.42 * i), { ph: rnd() * TAU });
    });
    if (perfect && !blade) { // the sweet ring: a soft D6/A6 shimmer tuned to the music
      partial(o, 0.002, D.D6 * (1 + (rnd() - 0.5) * 0.002), 0.09 + 0.06 * B.bright, 0.6 + B.t60, { atk: 0.004 });
      partial(o, 0.002, D.A6, 0.05 + 0.04 * B.bright, 0.4 + B.t60 * 0.6, { atk: 0.004 });
    }
  }
  return fadeOut(normPeak(o, 1));
}

// ---------------- recipes ----------------
const ELEMENTS = ['frost', 'fire', 'lightning', 'none'];
function elementBurst(o, t0, rnd, el, big = 1) {
  if (el === 'frost') { // glassy chime + ice crackle
    [D.D7, 2.76 * D.D6, D.A6 * 2.01, 3 * D.E6].forEach((f, i) => partial(o, t0 + i * 0.012, f * (1 + (rnd() - 0.5) * 0.004), 0.25 / (1 + i * 0.3), 0.9 * big, { atk: 0.001 }));
    crackle(o, t0, 0.5 * big, rnd, { rateOf: (t) => 900 * ex(t, 0.35 * big), a: 0.9, hp: 3500, grain: 0.0003 });
    noise(o, t0, 0.5 * big, rnd, { a: 0.3, atk: 0.002, t60: 0.3 * big, hp: 5000 });
  } else if (el === 'fire') { // soft whoomp + ember crackle
    sweep(o, t0, 0.9 * big, rnd, (t) => 160 + 900 * Math.exp(-t / 0.18), (t) => hump(t, 0.06, 0.6 * big), { a: 1.4, q: 0.8 });
    thump(o, t0, 90, 45, 0.08, 0.45, 0.6);
    crackle(o, t0 + 0.05, 0.9 * big, rnd, { rateOf: (t) => 70 * ex(t, 0.8), a: 1, hp: 900, lp: 6000, grain: 0.0012 });
  } else if (el === 'lightning') { // snap + electric buzz
    noise(o, t0, 0.02, rnd, { a: 1.6, atk: 0.0001, t60: 0.008, hp: 1500 });
    const f = 110 + rnd() * 8;
    sweep(o, t0, 0.55 * big, rnd, () => 2200, (t) => hump(t, 0.004, 0.45 * big), { a: 0.9, q: 0.7, src: (t) => (((t * f) % 1) < 0.5 ? 1 : -1) * (0.6 + 0.4 * Math.sin(TAU * 7 * t)) + (rnd() - 0.5) * 0.8 });
    crackle(o, t0, 0.4 * big, rnd, { rateOf: (t) => 500 * ex(t, 0.25), a: 1, hp: 2500, grain: 0.0002 });
  } else { noise(o, t0, 0.3, rnd, { a: 0.4, atk: 0.005, t60: 0.2, bp: 1800, q: 1.2 }); }
}
function whoosh(o, t0, dur, rnd, f1, f2, a = 1, q = 1.6) { sweep(o, t0, dur, rnd, (t) => f1 + (f2 - f1) * Math.sin((Math.PI * t) / dur) ** 2, (t) => Math.sin((Math.PI * t) / dur) ** 2, { a, q }); }
function clink(o, t0, rnd, f0 = 2200, a = 0.6, t60 = 0.25) { metal(o, t0, rnd, f0, [1, 1.52, 2.67, 3.9], [1, 0.6, 0.35, 0.2], t60, a, 0.03); noise(o, t0, 0.006, rnd, { a: a * 0.7, atk: 0.0001, t60: 0.003, hp: 3000 }); }
function coin(o, t0, rnd, a = 0.6) { const f = 2900 + rnd() * 900; metal(o, t0, rnd, f, [1, 1.41, 2.3, 2.91, 4.2], [1, 0.8, 0.5, 0.35, 0.2], 0.5 + rnd() * 0.3, a, 0.05); noise(o, t0, 0.005, rnd, { a: a * 0.8, atk: 0.0001, t60: 0.002, hp: 4000 }); }
function knock(o, t0, rnd, f = 220, a = 0.7, t60 = 0.12) { thump(o, t0, f * 1.6, f, 0.01, t60, a); noise(o, t0, 0.04, rnd, { a: a * 0.5, atk: 0.0002, t60: 0.025, bp: f * 4, q: 1.5 }); }
function wood(o, t0, rnd, f = 620, a = 0.6) { [1, 2.3, 3.9].forEach((r, i) => partial(o, t0, f * r * (1 + (rnd() - 0.5) * 0.04), a / (1 + i), 0.07 / (1 + i * 0.5), { ph: rnd() })); noise(o, t0, 0.02, rnd, { a: a * 0.6, atk: 0.0001, t60: 0.01, bp: f * 2, q: 1 }); }
function sizzle(o, t0, dur, rnd, a = 1, hp = 2500, t60 = dur) { noise(o, t0, dur, rnd, { a, atk: 0.004, t60, hp, lp: 12000 }); crackle(o, t0, dur, rnd, { rateOf: (t) => 300 * ex(t, t60), a: a * 0.6, hp: 2000, grain: 0.0004 }); }
function bubbles(o, t0, dur, rnd, rate, a = 0.5, fLo = 300, fHi = 1100) { // each bubble: a short rising sine blip
  for (let t = 0; t < dur; t += (-Math.log(1 - rnd() * 0.999) / rate)) {
    const f = fLo + (fHi - fLo) * rnd(), n0 = Math.floor((t0 + t) * SR), L = Math.floor(0.03 * SR), amp = a * (0.3 + 0.7 * rnd()) * (1 - t / dur);
    let ph = 0; for (let i = 0; i < L && n0 + i < o.length; i++) { ph += (TAU * f * (1 + 2.5 * i / L)) / SR; o[n0 + i] += amp * Math.sin(ph) * ex(i / SR, 0.025); }
  }
}
function scrapeNoise(o, t0, dur, rnd, fc, q, env, a = 1, grit = 0.5) { // gritty: noise amplitude-chopped by random grains
  let g = 1; sweep(o, t0, dur, rnd, typeof fc === 'function' ? fc : () => fc, env, { a, q, src: () => { if (rnd() < 0.004) g = 1 - grit * rnd(); return (rnd() * 2 - 1) * g; } });
}
function leatherCreak(o, t0, rnd, tension = 0.5, dur = 0.22, a = 1) {
  creak(o, t0, dur, rnd, (t) => 40 + 120 * tension + 60 * (t / dur), (t) => Math.sin((Math.PI * t) / dur), [[380 + 400 * tension, 4, 1], [950 + 600 * tension, 5, 0.6], [2100, 3, 0.25]], a);
}
const R = (v, render) => ({ v, render });
const steelLay = (rnd, o, t0 = 0, hard = 1) => { metal(o, t0, rnd, 520, BAR, [1, 0.6, 0.4, 0.25, 0.15, 0.1], 0.4 * hard, 0.45); knock(o, t0, rnd, 180, 0.5, 0.08); };

export const RECIPES = {
  // ---- anvil ----
  'hammer': R(3, (rnd, vi, sub) => { const [b, k, x] = sub.split('.'); return renderHammer(rnd, +b, k, { tool: x === 'tool', hero: x === 'hero' }); }),
  'swing': R(3, (rnd) => { const o = mk(0.3); whoosh(o, 0, 0.26, rnd, 350, 1300, 0.5, 1.4); return o; }),
  'scale-crackle': R(4, (rnd) => { const o = mk(0.45); crackle(o, 0, 0.4, rnd, { rateOf: (t) => 1400 * ex(t, 0.18), a: 1, hp: 2500, grain: 0.00035 }); crackle(o, 0.01, 0.3, rnd, { rateOf: (t) => 90 * ex(t, 0.2), a: 0.8, hp: 600, lp: 4000, grain: 0.0015 }); return o; }),
  'phrase-ring': R(2, (rnd) => { const o = mk(1.6); metal(o, 0, rnd, D.D5 * 0.5, BAR, [1, 0.7, 0.45, 0.3, 0.2, 0.12], 1.4, 0.4, 0.004); chime(o, 0.003, D.D6, 0.22, 1.2, rnd); return o; }),
  'steel-crack-tick': R(3, (rnd) => { const o = mk(0.35); metal(o, 0, rnd, 4100, [1, 1.47, 2.13], [1, 0.6, 0.4], 0.18, 0.8, 0.04); noise(o, 0, 0.01, rnd, { a: 0.7, atk: 0.0001, t60: 0.004, hp: 3000 }); return o; }),
  'flip-clank': R(3, (rnd) => { const o = mk(0.6); metal(o, 0.0, rnd, 1180, TONGS, [1, 0.6, 0.4, 0.25], 0.32, 0.6); metal(o, 0.035, rnd, 560, BAR, [0.8, 0.5, 0.3, 0.2, 0.1, 0.05], 0.25, 0.35); scrapeNoise(o, 0.01, 0.12, rnd, 3200, 2, (t) => hump(t, 0.01, 0.1), 0.3); return o; }),
  'anvil-place': R(3, (rnd) => { const o = mk(0.7); steelLay(rnd, o); ANVIL.slice(0, 4).forEach(([f, g], i) => partial(o, 0, f, 0.12 * g, 0.4 / (1 + i * 0.3))); metal(o, 0.08, rnd, 1180, TONGS, [0.5, 0.3, 0.2, 0.1], 0.2, 0.4); return o; }),
  'tool-step': R(3, (rnd) => { const o = mk(0.3); clink(o, 0, rnd, 1500, 0.4, 0.18); return o; }),
  'hand-pass': R(2, (rnd) => { const o = mk(0.5); whoosh(o, 0, 0.4, rnd, 500, 1500, 0.5, 1.1); leatherCreak(o, 0.05, rnd, 0.3, 0.15, 0.4); return o; }),
  'glint': R(2, (rnd) => { const o = mk(1.3); chime(o, 0, D.D7, 0.35, 1.0, rnd); chime(o, 0.06, D.A6 * 2, 0.15, 0.7, rnd); noise(o, 0, 0.6, rnd, { a: 0.08, atk: 0.05, t60: 0.5, hp: 7000 }); return o; }),
  // ---- forge fire / bellows ----
  'bellows-pump': R(4, (rnd) => {
    const o = mk(1.4);
    creak(o, 0, 0.18, rnd, (t) => 55 + 90 * t, (t) => Math.sin((Math.PI * t) / 0.18), [[720, 9, 1], [1460, 10, 0.5], [2600, 6, 0.2]], 0.5); // wooden lever creak
    sweep(o, 0.04, 0.5, rnd, (t) => 420 + 500 * Math.sin((Math.PI * t) / 0.5), (t) => hump(t, 0.07, 0.5), { a: 1.3, q: 0.9 }); // squeeze: leather + air
    noise(o, 0.06, 0.4, rnd, { a: 0.35, env: (t) => hump(t, 0.06, 0.35), lp: 260 }); // the blast into the tuyere
    sweep(o, 0.62, 0.7, rnd, (t) => 900 + 600 * t, (t) => hump(t, 0.2, 0.6), { a: 0.38, q: 1.2 }); // softer refill
    creak(o, 0.6, 0.14, rnd, () => 70, (t) => Math.sin((Math.PI * t) / 0.14), [[640, 9, 1], [1350, 9, 0.4]], 0.25);
    return o;
  }),
  'bellows-wheeze': R(2, (rnd) => { const o = mk(0.9); sweep(o, 0, 0.8, rnd, (t) => 1400 + 300 * Math.sin(t * 20), (t) => hump(t, 0.05, 0.7), { a: 0.5, q: 6 }); sweep(o, 0, 0.6, rnd, () => 500, (t) => hump(t, 0.05, 0.5), { a: 0.6, q: 1 }); return o; }),
  'fire-flare': R(3, (rnd) => { const o = mk(1.6); sweep(o, 0, 1.5, rnd, (t) => 180 + 700 * Math.exp(-t / 0.35), (t) => hump(t, 0.18, 1.2), { a: 1.2, q: 0.7 }); noise(o, 0, 1.4, rnd, { a: 0.6, env: (t) => hump(t, 0.2, 1.1), lp: 300 }); crackle(o, 0.1, 1.3, rnd, { rateOf: (t) => 40 * ex(t, 1), a: 0.7, hp: 1000, lp: 7000, grain: 0.001 }); return o; }),
  'fire-crackle': R(8, (rnd) => { const o = mk(0.25); crackle(o, 0, 0.2, rnd, { rateOf: (t) => 260 * ex(t, 0.08), a: 1, hp: 900, lp: 7000, grain: 0.0009 }); return o; }),
  'fire-pop': R(4, (rnd) => { const o = mk(0.3); noise(o, 0, 0.012, rnd, { a: 1.3, atk: 0.0001, t60: 0.006, hp: 500, lp: 6000 }); partial(o, 0, 900 + rnd() * 700, 0.25, 0.03); crackle(o, 0.01, 0.2, rnd, { rateOf: (t) => 200 * ex(t, 0.06), a: 0.6, hp: 2000, grain: 0.0005 }); return o; }),
  'forge-start': R(2, (rnd) => { const o = mk(1.2); sweep(o, 0, 1.0, rnd, (t) => 200 + 500 * Math.exp(-t / 0.2), (t) => hump(t, 0.08, 0.8), { a: 0.7, q: 0.8 }); crackle(o, 0, 0.6, rnd, { rate: 120, a: 0.8, hp: 700, lp: 5000, grain: 0.0015 }); return o; }),
  'forge-low': R(2, (rnd) => { const o = mk(1.0); crackle(o, 0, 0.9, rnd, { rate: 40, a: 0.6, hp: 500, lp: 3000, grain: 0.002 }); noise(o, 0, 0.9, rnd, { a: 0.25, env: (t) => hump(t, 0.3, 0.6), lp: 300 }); return o; }),
  'pull-steel': R(3, (rnd) => { const o = mk(0.7); crackle(o, 0, 0.45, rnd, { rateOf: (t) => 350 * ex(t, 0.35), a: 0.9, hp: 400, lp: 4500, grain: 0.0018 }); scrapeNoise(o, 0.02, 0.35, rnd, 2400, 2, (t) => hump(t, 0.05, 0.3), 0.35); return o; }),
  'steel-into-coals': R(3, (rnd) => { const o = mk(0.7); crackle(o, 0, 0.55, rnd, { rateOf: (t) => 420 * ex(t, 0.4), a: 0.9, hp: 350, lp: 4000, grain: 0.002 }); sizzle(o, 0.05, 0.4, rnd, 0.25, 3500, 0.3); return o; }),
  'steel-burn': R(3, (rnd) => { const o = mk(0.6); crackle(o, 0, 0.5, rnd, { rateOf: (t) => 900 * ex(t, 0.4), a: 1, hp: 2500, grain: 0.0004 }); sizzle(o, 0, 0.5, rnd, 0.4, 4000, 0.35); return o; }),
  'steel-burn-start': R(2, (rnd) => { const o = mk(1.0); crackle(o, 0, 0.9, rnd, { rateOf: (t) => 1600 * ex(t, 0.7), a: 1, hp: 2000, grain: 0.0004 }); sizzle(o, 0, 0.9, rnd, 0.6, 3000, 0.7); thump(o, 0, 120, 60, 0.05, 0.3, 0.4); return o; }),
  // ---- normalize / magnet / steel handling ----
  'steel-tick': R(5, (rnd) => { const o = mk(0.2); metal(o, 0, rnd, 3200 + rnd() * 1800, [1, 1.6], [1, 0.4], 0.07, 0.5, 0.05); return o; }),
  'magnet-click': R(3, (rnd) => { const o = mk(0.5); noise(o, 0, 0.004, rnd, { a: 1, atk: 0.0001, t60: 0.002, hp: 2500 }); metal(o, 0, rnd, 2650, [1, 2.2, 3.7], [1, 0.4, 0.2], 0.35, 0.6, 0.03); metal(o, 0.015, rnd, 1900, [1, 1.33, 1.71, 2.3], [0.5, 0.4, 0.3, 0.2], 0.15, 0.4, 0.1); return o; }),
  'magnet-release': R(3, (rnd) => { const o = mk(0.8); knock(o, 0, rnd, 260, 0.5, 0.1); for (let i = 0; i < 6; i++) clink(o, 0.03 + i * (0.035 + rnd() * 0.03), rnd, 1700 + rnd() * 1200, 0.3 * (1 - i / 7), 0.12); return o; }),
  'steel-set-down': R(3, (rnd) => { const o = mk(0.6); steelLay(rnd, o, 0, 0.7); noise(o, 0.0, 0.08, rnd, { a: 0.35, atk: 0.0004, t60: 0.05, bp: 1200, q: 1 }); return o; }),
  'tongs-clank': R(3, (rnd) => { const o = mk(0.4); metal(o, 0, rnd, 1180, TONGS, [1, 0.6, 0.4, 0.25], 0.28, 0.7); metal(o, 0.022, rnd, 1240, TONGS, [0.6, 0.4, 0.2, 0.1], 0.2, 0.4); return o; }),
  // ---- quench ----
  'quench-plunge': R(2, (rnd, vi, sub) => { // a violent hiss burst that decays into bubbling, with steam; oil lower/softer/longer
    const oil = sub === 'oil', o = mk(oil ? 2.8 : 2.2);
    noise(o, 0, 0.05, rnd, { a: 1.1, atk: 0.0004, t60: 0.04, lp: 800 }); // splash
    sweep(o, 0, 0.25, rnd, (t) => 700 + 1500 * t, (t) => hump(t, 0.004, 0.2), { a: 0.6, q: 1 });
    if (oil) { noise(o, 0.01, 2.6, rnd, { a: 0.9, env: (t) => hump(t, 0.06, 1.8), hp: 400, lp: 3200 }); crackle(o, 0.05, 2.4, rnd, { rateOf: (t) => 260 * ex(t, 1.6), a: 0.7, hp: 400, lp: 3000, grain: 0.003 }); bubbles(o, 0.3, 2.3, rnd, 22, 0.25, 160, 520); thump(o, 0.05, 90, 50, 0.2, 0.9, 0.35); }
    else { noise(o, 0.005, 2.0, rnd, { a: 1.6, env: (t) => hump(t, 0.015, 0.9) * (0.85 + 0.15 * Math.sin(t * 90)), hp: 1800, lp: 13000 }); crackle(o, 0.01, 1.6, rnd, { rateOf: (t) => 2000 * ex(t, 0.6), a: 0.9, hp: 2500, grain: 0.0004 }); bubbles(o, 0.25, 1.9, rnd, 40, 0.3, 350, 1300); }
    return o;
  }),
  'steam-burst': R(3, (rnd, vi, sub) => { const o = mk(1.2); noise(o, 0, 1.1, rnd, { a: 1, env: (t) => hump(t, 0.03, 0.8), hp: sub === 'oil' ? 900 : 2200, lp: 11000 }); bubbles(o, 0.05, 0.6, rnd, 25, 0.2); return o; }),
  'quench-set': R(3, (rnd, vi, sub) => { const o = mk(0.4); sizzle(o, 0, 0.3, rnd, 0.5, 2800, 0.2); if (sub === 'bad') crackle(o, 0, 0.3, rnd, { rate: 400, a: 1, hp: 3000, grain: 0.0003 }); return o; }),
  'quench-crack-tink': R(2, (rnd) => { const o = mk(0.9); metal(o, 0, rnd, 3700, [1, 1.38, 2.05, 2.9], [1, 0.6, 0.4, 0.25], 0.8, 0.9, 0.01); noise(o, 0, 0.006, rnd, { a: 0.8, atk: 0.0001, t60: 0.002, hp: 4000 }); return o; }),
  'quench-choose': R(2, (rnd) => { const o = mk(0.8); sweep(o, 0, 0.7, rnd, (t) => 400 + 400 * Math.sin(t * 9), (t) => hump(t, 0.1, 0.5), { a: 0.5, q: 2 }); bubbles(o, 0.05, 0.5, rnd, 20, 0.25, 250, 800); return o; }),
  'dip-hiss': R(3, (rnd) => { const o = mk(0.8); sizzle(o, 0, 0.7, rnd, 0.9, 2500, 0.45); noise(o, 0, 0.04, rnd, { a: 0.5, atk: 0.0004, t60: 0.03, lp: 900 }); return o; }),
  'steam-puff': R(3, (rnd) => { const o = mk(0.8); noise(o, 0, 0.7, rnd, { a: 0.6, env: (t) => hump(t, 0.05, 0.5), hp: 1500, lp: 7000 }); return o; }),
  // ---- grindstone ----
  'grind-hit': R(4, (rnd, vi, sub) => { // a short grind accent per judged contact (the continuous screech is a loop)
    const o = mk(0.4), k = { perfect: [3400, 1.1], good: [2900, 0.8], miss: [1900, 0.7], bite: [1500, 1.2], skate: [4200, 0.35] }[sub] || [2900, 0.8];
    scrapeNoise(o, 0, 0.3, rnd, (t) => k[0] * (1 + 0.15 * Math.sin(t * 60)), 2.5, (t) => hump(t, 0.005, 0.25), k[1], 0.7);
    crackle(o, 0, 0.25, rnd, { rateOf: (t) => 600 * ex(t, 0.2), a: 0.5 * k[1], hp: 3000, grain: 0.0003 });
    if (sub === 'bite') { creak(o, 0, 0.25, rnd, () => 90, (t) => hump(t, 0.01, 0.2), [[900, 5, 1], [2300, 6, 0.6]], 0.8); }
    return o;
  }),
  'water-drip': R(4, (rnd) => { const o = mk(0.6); bubbles(o, 0, 0.4, rnd, 15, 0.4, 500, 1600); noise(o, 0, 0.05, rnd, { a: 0.4, atk: 0.0005, t60: 0.03, bp: 1500, q: 1 }); return o; }),
  'blade-flip': R(3, (rnd) => { const o = mk(0.4); whoosh(o, 0, 0.2, rnd, 600, 1800, 0.4, 1.4); clink(o, 0.16, rnd, 1900, 0.35, 0.2); return o; }),
  // ---- polish ----
  'whet-tail': R(4, (rnd) => { const o = mk(0.25); scrapeNoise(o, 0, 0.12, rnd, 4200, 1.6, (t) => ex(t, 0.08), 0.9, 0.6); noise(o, 0, 0.006, rnd, { a: 0.4, atk: 0.0002, t60: 0.004, hp: 3000 }); return o; }),
  'strop-tail': R(3, (rnd) => { const o = mk(0.25); scrapeNoise(o, 0, 0.15, rnd, 1100, 1.2, (t) => ex(t, 0.1), 0.7, 0.3); return o; }),
  'oil-dab': R(2, (rnd) => { const o = mk(0.35); bubbles(o, 0, 0.12, rnd, 30, 0.3, 300, 700); noise(o, 0, 0.1, rnd, { a: 0.3, atk: 0.002, t60: 0.08, lp: 1500 }); return o; }),
  'edge-ting': R(2, (rnd) => { const o = mk(1.8); metal(o, 0, rnd, D.D6, BAR.slice(0, 3), [0.5, 0.3, 0.15], 1.6, 0.5, 0.002); chime(o, 0.002, D.D7, 0.4, 1.5, rnd); chime(o, 0.05, D.A6 * 2, 0.18, 1.0, rnd); noise(o, 0, 0.8, rnd, { a: 0.07, atk: 0.1, t60: 0.6, hp: 8000 }); return o; }),
  // ---- runes ----
  'rune-node': R(3, (rnd, vi, sub) => { const o = mk(0.4); const f = { frost: D.D7, fire: D.A5 * 2, lightning: D.E6 * 2, none: D.D6 }[sub] || D.D6; partial(o, 0, f, 0.4, 0.25, { atk: 0.001 }); noise(o, 0, 0.004, rnd, { a: 0.6, atk: 0.0001, t60: 0.002, hp: 4000 }); metal(o, 0, rnd, 3900, [1, 1.5], [0.4, 0.2], 0.06, 0.4); return o; }),
  'rune-flare': R(2, (rnd, vi, sub) => { const [el, k] = sub.split('.'); const o = mk(1.4); if (k === 'miss') { noise(o, 0, 0.5, rnd, { a: 0.5, env: (t) => hump(t, 0.02, 0.35), bp: 900, q: 1.2 }); sweep(o, 0, 0.4, rnd, (t) => 1200 - 1500 * t, (t) => hump(t, 0.01, 0.3), { a: 0.4, q: 3 }); } else elementBurst(o, 0, rnd, el, k === 'perfect' ? 1.15 : 0.8); return o; }),
  'rune-show': R(2, (rnd, vi, sub) => { const o = mk(1.4); sweep(o, 0, 1.2, rnd, (t) => 600 + 2500 * t, (t) => hump(t, 0.4, 0.8), { a: 0.25, q: 4 }); chime(o, 0.35, { frost: D.D6, fire: D.A5, lightning: D.E6 }[sub] || D.D6, 0.18, 1.0, rnd); return o; }),
  'rune-fade': R(2, (rnd) => { const o = mk(1.2); sweep(o, 0, 1.0, rnd, (t) => 3000 - 2200 * t, (t) => hump(t, 0.05, 0.9), { a: 0.25, q: 5 }); return o; }),
  'rune-pulse': R(3, (rnd, vi, sub) => { const o = mk(0.9); const f = { frost: D.D5, fire: D.A4, lightning: D.E5 }[sub] || D.D5; partial(o, 0, f, 0.4, 0.7, { atk: 0.02 }); partial(o, 0, f * 1.5, 0.2, 0.5, { atk: 0.02 }); return o; }),
  'rune-finish': R(2, (rnd, vi, sub) => { const o = mk(2.4); elementBurst(o, 0, rnd, sub, 1.6); [D.D5, D.A5, D.D6].forEach((f, i) => chime(o, 0.05 + 0.09 * i, f, 0.2, 1.6, rnd)); return o; }),
  'ore-crumble': R(3, (rnd) => { const o = mk(1.1); crackle(o, 0, 1.0, rnd, { rateOf: (t) => 260 * ex(t, 0.7), a: 1, hp: 300, lp: 3500, grain: 0.004 }); for (let i = 0; i < 6; i++) knock(o, rnd() * 0.6, rnd, 300 + rnd() * 500, 0.25, 0.05); noise(o, 0, 0.9, rnd, { a: 0.2, env: (t) => hump(t, 0.05, 0.7), lp: 1200 }); return o; }),
  // ---- hilt ----
  'hilt-slide': R(3, (rnd, vi, sub) => { const o = mk(0.6); scrapeNoise(o, 0, 0.3, rnd, sub === 'grip' ? 900 : 2100, 2.5, (t) => hump(t, 0.05, 0.25), 0.6); if (sub === 'grip') wood(o, 0.28, rnd, 520, 0.7); else { metal(o, 0.28, rnd, sub === 'pommel' ? 700 : 1300, [1, 2.4, 3.9], [1, 0.5, 0.25], 0.25, 0.7); knock(o, 0.28, rnd, 180, 0.5, 0.08); } return o; }),
  'hilt-thunk': R(2, (rnd, vi, sub) => { const o = mk(0.9); knock(o, 0, rnd, 110, 1, 0.25); wood(o, 0, rnd, 420, 0.6); metal(o, 0.001, rnd, 820, [1, 2.4, 3.9], [0.6, 0.3, 0.15], sub === 'loose' ? 0.08 : 0.45, 0.5); if (sub === 'loose') creak(o, 0.05, 0.15, rnd, () => 60, (t) => hump(t, 0.01, 0.12), [[800, 6, 1]], 0.6); return o; }),
  'leather-creak': R(4, (rnd, vi, sub) => { const o = mk(0.4); leatherCreak(o, 0, rnd, +sub, 0.2 + 0.1 * rnd(), 1); return o; }),
  'leather-unroll': R(2, (rnd) => { const o = mk(0.8); scrapeNoise(o, 0, 0.6, rnd, 700, 1, (t) => hump(t, 0.1, 0.5), 0.5, 0.7); leatherCreak(o, 0.3, rnd, 0.3, 0.2, 0.5); return o; }),
  'leather-tie': R(2, (rnd) => { const o = mk(0.6); leatherCreak(o, 0, rnd, 0.9, 0.3, 1.1); knock(o, 0.28, rnd, 160, 0.4, 0.06); return o; }),
  'vise-clamp': R(2, (rnd) => { const o = mk(0.8); for (let i = 0; i < 5; i++) clink(o, i * 0.07, rnd, 1600 + 100 * i, 0.3, 0.06); knock(o, 0.38, rnd, 140, 0.9, 0.15); metal(o, 0.38, rnd, 960, [1, 2.6, 4.4], [0.5, 0.25, 0.1], 0.3, 0.6); return o; }),
  'peen-blow': R(4, (rnd, vi, sub) => { const o = mk(0.6); const m = sub === 'miss'; noise(o, 0, 0.008, rnd, { a: m ? 0.5 : 1, atk: 0.0001, t60: 0.004, hp: m ? 500 : 2000 }); metal(o, 0, rnd, m ? 900 : 1500, [1, 2.76, 5.4], m ? [0.6, 0.2, 0.05] : [1, 0.6, 0.35], m ? 0.1 : 0.32, 0.8); knock(o, 0, rnd, 200, 0.5, 0.06); return o; }),
  // ---- test cut ----
  'test-hit': R(3, (rnd, vi, sub) => { const o = mk(1.6); whoosh(o, 0, 0.12, rnd, 900, 2500, 0.5, 1.4); knock(o, 0.08, rnd, 95, 1.1, 0.18); noise(o, 0.08, 0.5, rnd, { a: 0.9, env: (t) => hump(t, 0.003, 0.35), bp: 2200, q: 0.6 }); crackle(o, 0.08, 0.45, rnd, { rateOf: (t) => 700 * ex(t, 0.3), a: 0.6, hp: 1500, lp: 9000, grain: 0.001 }); if (sub !== 'none') elementBurst(o, 0.09, rnd, sub, 1.1); if (sub === 'frost') crackle(o, 0.09, 0.3, rnd, { rateOf: (t) => 2500 * ex(t, 0.12), a: 1.2, hp: 2500, grain: 0.0005 }); if (sub === 'lightning') noise(o, 0.12, 1.4, rnd, { a: 0.6, env: (t) => hump(t, 0.01, 1.2) * (0.6 + 0.4 * Math.sin(t * 23)), lp: 400 }); return o; }),
  'damage-tick': R(3, (rnd) => { const o = mk(0.2); wood(o, 0, rnd, 1400, 0.4); return o; }),
  'reveal': R(2, (rnd) => { const o = mk(1.6); whoosh(o, 0, 0.5, rnd, 700, 2200, 0.5, 1); chime(o, 0.3, D.D6, 0.25, 1.2, rnd); chime(o, 0.42, D.A6, 0.18, 1.0, rnd); return o; }),
  // ---- UI and world ----
  'judge': R(2, (rnd, vi, sub) => { const o = mk(0.6); if (sub === 'perfect') { chime(o, 0, D.D6, 0.4, 0.35, rnd); chime(o, 0.045, D.A6, 0.3, 0.3, rnd); } else if (sub === 'good') chime(o, 0, D.A5, 0.35, 0.25, rnd); else { partial(o, 0, D.D4, 0.35, 0.12); noise(o, 0, 0.06, rnd, { a: 0.3, atk: 0.001, t60: 0.05, lp: 700 }); } return o; }),
  'cue': R(1, (rnd, vi, sub) => { // small musical cues in D: up (good news), done (step complete), warn, over, tick
    const o = mk(1.2);
    if (sub === 'up') { chime(o, 0, D.A5, 0.3, 0.5, rnd); chime(o, 0.07, D.D6, 0.3, 0.6, rnd); }
    else if (sub === 'done') { [D.D5, D.A5, D.D6, D.A6].forEach((f, i) => chime(o, i * 0.075, f, 0.28, 0.6 + 0.2 * i, rnd)); }
    else if (sub === 'warn') { partial(o, 0, D.D4 * 2, 0.35, 0.15); partial(o, 0.14, D.D4 * 2, 0.35, 0.15); noise(o, 0, 0.3, rnd, { a: 0.1, atk: 0.001, t60: 0.2, lp: 1200 }); }
    else if (sub === 'over') { partial(o, 0, D.F5, 0.3, 0.3); partial(o, 0.1, D.D5, 0.3, 0.4); }
    else if (sub === 'tick') { wood(o, 0, rnd, 1200, 0.5); }
    else if (sub === 'down') { wood(o, 0, rnd, 1800, 0.6); partial(o, 0, D.D6, 0.15, 0.1); }
    else if (sub === 'streak') { chime(o, 0, D.E6, 0.25, 0.35, rnd); chime(o, 0.05, D.A6, 0.22, 0.35, rnd); }
    return o;
  }),
  'ui-click': R(3, (rnd, vi, sub) => { const o = mk(0.25); if (sub === 'big') { wood(o, 0, rnd, 520, 0.7); clink(o, 0.004, rnd, 2400, 0.2, 0.15); } else wood(o, 0, rnd, 900 + 200 * rnd(), 0.5); return o; }),
  'parchment': R(2, (rnd) => { const o = mk(0.9); scrapeNoise(o, 0, 0.7, rnd, (t) => 1800 + 1500 * t, 0.8, (t) => hump(t, 0.08, 0.5) * (0.6 + 0.4 * Math.abs(Math.sin(t * 30))), 0.8, 0.8); crackle(o, 0, 0.7, rnd, { rate: 120, a: 0.3, hp: 1500, grain: 0.001 }); return o; }),
  'page-turn': R(3, (rnd) => { const o = mk(0.5); sweep(o, 0, 0.35, rnd, (t) => 2500 - 1500 * t, (t) => Math.sin((Math.PI * t) / 0.35) ** 2, { a: 0.6, q: 0.7 }); noise(o, 0.3, 0.05, rnd, { a: 0.3, atk: 0.001, t60: 0.03, bp: 1200, q: 1 }); return o; }),
  'quill': R(2, (rnd) => { const o = mk(1.0); for (let i = 0; i < 4; i++) scrapeNoise(o, i * 0.2 + rnd() * 0.05, 0.15, rnd, 5200 + 900 * rnd(), 3, (t) => Math.sin((Math.PI * t) / 0.15), 0.35, 0.9); return o; }),
  'wax-seal': R(2, (rnd) => { const o = mk(0.6); knock(o, 0, rnd, 140, 0.9, 0.12); wood(o, 0, rnd, 380, 0.5); sweep(o, 0.03, 0.2, rnd, () => 1500, (t) => hump(t, 0.01, 0.15), { a: 0.2, q: 1.5 }); return o; }),
  'coin': R(6, (rnd) => { const o = mk(0.8); coin(o, 0, rnd, 0.6); if (rnd() < 0.6) coin(o, 0.03 + rnd() * 0.05, rnd, 0.35); return o; }),
  'coins-pour': R(2, (rnd) => { const o = mk(1.6); for (let t = 0; t < 1.2; t += 0.015 + rnd() * 0.05) coin(o, t, rnd, 0.25 + 0.3 * rnd() * (1 - t / 1.4)); return o; }),
  'footstep': R(6, (rnd, vi, sub) => { const o = mk(0.3), out = sub === 'snow'; if (out) { crackle(o, 0, 0.18, rnd, { rateOf: (t) => 900 * ex(t, 0.12), a: 0.8, hp: 600, lp: 5000, grain: 0.0015 }); noise(o, 0, 0.15, rnd, { a: 0.4, atk: 0.005, t60: 0.1, lp: 900 }); } else { thump(o, 0, 110, 70, 0.02, 0.07, 0.6); noise(o, 0, 0.08, rnd, { a: 0.5, atk: 0.0006, t60: 0.04, bp: 520, q: 0.8, lp2: 2000 }); crackle(o, 0.005, 0.06, rnd, { rate: 300, a: 0.06, hp: 1500, lp: 4500, grain: 0.0006 }); } return o; }),
  'door-creak': R(2, (rnd) => { const o = mk(1.8); creak(o, 0, 1.2, rnd, (t) => 30 + 110 * Math.sin(t * 2.2) ** 2, (t) => hump(t, 0.15, 1.1), [[520, 12, 1], [1130, 14, 0.5], [1900, 8, 0.25]], 6); knock(o, 1.3, rnd, 90, 0.35, 0.2); return o; }),
  'pickup': R(3, (rnd) => { const o = mk(0.35); metal(o, 0, rnd, 1180, TONGS, [0.7, 0.4, 0.2, 0.1], 0.2, 0.5); whoosh(o, 0, 0.15, rnd, 500, 1200, 0.25, 1.2); return o; }),
  'shutter': R(2, (rnd) => { const o = mk(0.6); wood(o, 0, rnd, 300, 1); wood(o, 0.09, rnd, 340, 0.5); return o; }),
  'dog': R(3, (rnd) => { // distant bark: a formant-filtered pitch-dropping buzz, twice
    const o = mk(1.2);
    for (let b = 0; b < 2; b++) { const t0 = b * (0.32 + rnd() * 0.1), f = 420 + rnd() * 80; let ph = 0;
      sweep(o, t0, 0.18, rnd, (t) => 900 + 400 * Math.exp(-t / 0.05), (t) => hump(t, 0.01, 0.15), { a: 1, q: 3, src: (t) => { ph += (f * (1 - 0.5 * t)) / SR; return ((ph % 1) * 2 - 1) + (rnd() - 0.5) * 0.4; } }); }
    return o;
  }),
};
export { ELEMENTS };

// cut the silent tail (below -60 dB of the peak), 20 ms fade
function trimTail(x, db = -60) {
  let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  const th = m * Math.pow(10, db / 20); let e = x.length - 1; while (e > 0 && Math.abs(x[e]) < th) e--;
  const n = Math.min(x.length, e + Math.floor(0.02 * SR)); return n < x.length ? fadeOut(x.slice(0, n), 0.02) : x;
}
// rendered PCM by key `name|sub|variant` (filled in idle slices after loading, see sfxlive.js)
export const pcm = new Map();
export function pcmFor(key) { let x = pcm.get(key); if (!x) { const [r, s, v] = key.split('|'); x = renderSfx(r, s, +v); pcm.set(key, x); } return x; }
// render one variant: deterministic per (name, sub, variant)
export function renderSfx(name, sub = '', vi = 0) {
  const r = RECIPES[name]; if (!r) return null;
  let h = 2166136261; for (const c of `${name}|${sub}|${vi}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const x = r.render(prng(h >>> 0), vi, String(sub));
  return trimTail(name === 'hammer' ? x : fadeOut(normPeak(x, 1)));
}

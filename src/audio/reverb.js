// Room impulse response made in code: a small stone forge. Stereo, ~8 ms pre-delay, a cluster
// of early reflections off near stone walls (first 45 ms), then a dense noise tail whose high
// band dies much faster than its low band (warm, dark), T60 ~1.15 s low / ~0.45 s high.
import { prng, biquad, applyBiquad } from './dsp.js';

export const ROOM = { pre: 0.008, t60Low: 1.15, t60High: 0.45, split: 1400, length: 1.6, early: 14 };

export function roomImpulse(sr, seed = 7) {
  const len = Math.floor(ROOM.length * sr), chans = [];
  for (let c = 0; c < 2; c++) {
    const rnd = prng(seed * 101 + c * 7919);
    const lo = new Float32Array(len), hi = new Float32Array(len);
    for (let n = 0; n < len; n++) { const v = rnd() * 2 - 1; lo[n] = v; hi[n] = v; }
    applyBiquad(lo, biquad('lp', ROOM.split, 0.7, 0, sr));
    applyBiquad(hi, biquad('hp', ROOM.split, 0.7, 0, sr));
    const pre = Math.floor(ROOM.pre * sr), kL = 6.91 / ROOM.t60Low, kH = 6.91 / ROOM.t60High;
    const ir = new Float32Array(len);
    for (let n = pre; n < len; n++) {
      const t = (n - pre) / sr, build = Math.min(1, t / 0.025); // tail builds up behind the early reflections
      ir[n] = build * (1.4 * lo[n] * Math.exp(-kL * t) + 0.55 * hi[n] * Math.exp(-kH * t));
    }
    // early reflections: walls 2-4 m away, alternating signs, each a bit darker than direct
    for (let i = 0; i < ROOM.early; i++) {
      const t = ROOM.pre + 0.003 + rnd() * 0.042, n = Math.floor(t * sr);
      const a = (0.55 - i * 0.025) * (rnd() < 0.5 ? -1 : 1) * Math.exp(-t * 18);
      for (let k = 0; k < 6 && n + k < len; k++) ir[n + k] += a * [0.5, 1, 0.7, 0.4, 0.2, 0.1][k];
    }
    applyBiquad(ir, biquad('lp', 6000, 0.6, 0, sr));
    let e = 0; for (let n = 0; n < len; n++) e += ir[n] * ir[n];
    const g = 1 / Math.sqrt(e); for (let n = 0; n < len; n++) ir[n] *= g * 0.9;
    chans.push(ir);
  }
  return chans;
}

export function makeReverb(ctx) {
  const ir = roomImpulse(ctx.sampleRate);
  const buf = ctx.createBuffer(2, ir[0].length, ctx.sampleRate);
  buf.copyToChannel(ir[0], 0); buf.copyToChannel(ir[1], 1);
  const input = ctx.createGain(), conv = ctx.createConvolver(), out = ctx.createGain();
  conv.normalize = false; conv.buffer = buf;
  // a gentle low cut on the send so the bodhran and drone do not boom in the room
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 160;
  input.connect(hp).connect(conv).connect(out);
  return { input, out, ir };
}

// Pure analysis helpers for tools/audio-check.mjs (run inside the render page; no Web Audio).
// Loudness per ITU-R BS.1770 (K-weighting, 400 ms blocks, gated) and 3 s short-term values;
// long-term spectrum (Hann, 4096) -> centroid and 10th/90th energy percentile frequencies; onsets.

function kWeight(x, sr) {
  // BS.1770 pre-filter (high shelf) + RLB high-pass, coefficients derived for any sample rate
  const shelf = (() => { const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
    const K = Math.tan((Math.PI * f0) / sr), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
    const a0 = 1 + K / Q + K * K; return [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]; })();
  const hp = (() => { const f0 = 38.13547087602444, Q = 0.5003270373238773, K = Math.tan((Math.PI * f0) / sr);
    const a0 = 1 + K / Q + K * K; return [1, -2, 1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]; })();
  const y = Float32Array.from(x);
  for (const [b0, b1, b2, a1, a2] of [shelf, hp]) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let n = 0; n < y.length; n++) { const xn = y[n], v = b0 * xn + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = xn; y2 = y1; y1 = v; y[n] = v; } }
  return y;
}
const lufs = (ms) => -0.691 + 10 * Math.log10(ms + 1e-20);

export function loudness(chans, sr) {
  const k = chans.map((c) => kWeight(c, sr)), len = k[0].length;
  const blockMs = (start, size) => { let s = 0; for (const c of k) for (let n = start; n < start + size; n++) s += c[n] * c[n]; return s / size; };
  const B = Math.floor(0.4 * sr), hop = Math.floor(0.1 * sr), blocks = [];
  for (let s = 0; s + B <= len; s += hop) blocks.push(blockMs(s, B));
  const abs = blocks.filter((m) => lufs(m) > -70);
  const rel = lufs(abs.reduce((a, b) => a + b, 0) / Math.max(1, abs.length)) - 10;
  const gated = abs.filter((m) => lufs(m) > rel);
  const integrated = lufs(gated.reduce((a, b) => a + b, 0) / Math.max(1, gated.length));
  const S = 3 * sr, sh = sr, st = [];
  for (let s = 0; s + S <= len; s += sh) st.push(lufs(blockMs(s, S)));
  const stv = st.filter((v) => v > -70 && v > integrated - 20).sort((a, b) => a - b);
  const pct = (p) => stv.length ? stv[Math.min(stv.length - 1, Math.floor(p * (stv.length - 1)))] : NaN;
  let peak = 0; for (const c of chans) for (let n = 0; n < c.length; n++) peak = Math.max(peak, Math.abs(c[n]));
  return { integrated, shortTerm: st, lra: pct(0.95) - pct(0.1), stMin: stv[0], stMax: stv[stv.length - 1], peakDb: 20 * Math.log10(peak + 1e-12) };
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let j = 0; j < len / 2; j++) {
      const ur = re[i + j], ui = im[i + j], vr = re[i + j + len / 2] * cr - im[i + j + len / 2] * ci, vi = re[i + j + len / 2] * ci + im[i + j + len / 2] * cr;
      re[i + j] = ur + vr; im[i + j] = ui + vi; re[i + j + len / 2] = ur - vr; im[i + j + len / 2] = ui - vi;
      const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
export function spectrum(x, sr, N = 4096) {
  const P = new Float64Array(N / 2), win = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const re = new Float64Array(N), im = new Float64Array(N); let energy = 0;
  for (let s = 0; s + N <= x.length; s += N) {
    for (let i = 0; i < N; i++) { re[i] = x[s + i] * win[i]; im[i] = 0; }
    fft(re, im); for (let k = 1; k < N / 2; k++) { const p = re[k] * re[k] + im[k] * im[k]; P[k] += p; energy += p; }
  }
  if (energy <= 0) return null;
  let c = 0, cum = 0, p10 = 0, p90 = 0;
  for (let k = 1; k < N / 2; k++) { const f = (k * sr) / N; c += f * P[k]; cum += P[k]; if (!p10 && cum >= 0.1 * energy) p10 = f; if (!p90 && cum >= 0.9 * energy) p90 = f; }
  let rms = 0; for (let n = 0; n < x.length; n++) rms += x[n] * x[n];
  return { centroid: c / energy, p10, p90, rmsDb: 10 * Math.log10(rms / x.length + 1e-20) };
}

// first sample near each expected time (within +-win) where the signal rises above 3% of its peak
export function onsets(x, sr, times, win = 0.03) {
  return times.map((t) => {
    const a = Math.max(0, Math.floor((t - win) * sr)), b = Math.min(x.length, Math.floor((t + win) * sr));
    let pk = 0; for (let n = a; n < b; n++) pk = Math.max(pk, Math.abs(x[n]));
    // the window is silent before the note (the check skips notes that overlap others on the stem)
    const th = pk * 0.03;
    for (let n = a; n < b; n++) if (Math.abs(x[n]) >= th) return n / sr - t;
    return null;
  });
}

// The mix graph (diagram in audio.js). Shared by the live AudioContext and offline renders.
import { makeReverb } from './reverb.js';

// music mix trim: brings the composed mix to about -17 LUFS at the default slider (note: Chromium adds makeup gain inside DynamicsCompressorNode)
export const MUSIC_TRIM = 1.25;

export function buildGraph(ctx, dest = ctx.destination) {
  const g = (v = 1) => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const out = g(1), master = g(1), limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6; limiter.knee.value = 4; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.18;
  // soft ceiling after the compressor: linear below 0.7, tanh knee above, never past -1.2 dBFS
  const clip = ctx.createWaveShaper(), C = 0.87, K = 0.7, curve = new Float32Array(2049);
  for (let i = 0; i < curve.length; i++) { const x = (i / 1024) - 1, a = Math.abs(x); curve[i] = Math.sign(x) * (a <= K ? a : K + (C - K) * Math.tanh((a - K) / (C - K))); }
  clip.curve = curve; clip.oversample = '2x';
  master.connect(limiter).connect(clip).connect(out).connect(dest);
  const musicVol = g(1), musicSum = g(MUSIC_TRIM), duckDry = g(1), duckRev = g(1), mrev = makeReverb(ctx);
  duckDry.connect(musicSum); duckRev.connect(mrev.input); mrev.out.connect(musicSum); musicSum.connect(musicVol).connect(master);
  const sfxVol = g(1), sfxSum = g(1), sfxIn = g(1), srev = makeReverb(ctx);
  sfxIn.connect(sfxSum); srev.out.connect(sfxSum); sfxSum.connect(sfxVol).connect(master);
  return { ctx, out, master, limiter, musicVol, musicSum, musicRev: mrev.input, duckDry, duckRev, sfxVol, sfxIn, sfxRev: srev.input, ir: mrev.ir };
}

// Offline render of the music through the SAME graph, instruments and scheduler as the game.
// renderOffline({ what, seconds, offsetBeats, stems }) -> { mix: [L, R], stems: {name: Float32Array}, log, clock, sr }
//   what: 'workshop' | 'rush' | 'workshop+rush' | 'shop' | 'stinger:<name>'
// Used by tools/audio-check.mjs inside headless Chromium (page /src/dev/audio-render.html).
import { buildGraph } from './graph.js';
import { createPlayer, makeClock, allSampleKeys } from './music.js';
import { STEMS } from './instruments.js';
import { sampleFor } from './dsp.js';
import { createSfxEngine, allBufferKeys } from './sfx.js';
import { createAmbience } from './ambience.js';

export const SR = 48000;
export const MUSIC_LEVEL = 0.7 * 0.7; // the game's default music slider (0.7, squared taper)

export async function renderOffline({ what, seconds = 60, offsetBeats = 0, stems = true }) {
  allSampleKeys().forEach(sampleFor);
  const ch = 2 + (stems ? STEMS.length : 0);
  const ctx = new OfflineAudioContext({ numberOfChannels: ch, length: Math.floor(seconds * SR), sampleRate: SR });
  ctx.destination.channelCount = ch; ctx.destination.channelCountMode = 'explicit'; ctx.destination.channelInterpretation = 'discrete';
  const merger = ctx.createChannelMerger(ch); merger.connect(ctx.destination);
  const mixOut = ctx.createGain(), split = ctx.createChannelSplitter(2);
  mixOut.connect(split); split.connect(merger, 0, 0); split.connect(merger, 1, 1);
  const graph = buildGraph(ctx, mixOut);
  graph.musicVol.gain.value = MUSIC_LEVEL;
  const stemNodes = {};
  if (stems) STEMS.forEach((s, i) => { const g = ctx.createGain(); g.channelCount = 1; g.channelCountMode = 'explicit'; g.connect(merger, 0, 2 + i); stemNodes[s] = g; });
  const clock = makeClock(undefined, 0.1), log = [];
  const P = createPlayer({ ctx, graph, clock, stems: stems ? stemNodes : null, log });
  if (what.startsWith('stinger:')) P.stinger(what.slice(8), { now: 0, at: 0.1 });
  else if (what === 'rush') P.startRaw('rush', 0, offsetBeats, 1);
  else {
    const track = what === 'shop' ? 'shop' : 'workshop';
    P.play(track, { startBeat: 0, offset: offsetBeats, now: 0, withRush: what.includes('rush') });
    if (what.includes('rush')) P.setRush(1, 0);
  }
  P.tick(0, seconds + 1);
  const buf = await ctx.startRendering();
  const out = { mix: [buf.getChannelData(0), buf.getChannelData(1)], stems: {}, log, clock: { origin: clock.origin, spb: clock.spb }, sr: SR };
  if (stems) STEMS.forEach((s, i) => { out.stems[s] = buf.getChannelData(2 + i); });
  return out;
}

// The 20 s "busy forge" scene for the sfx check: workshop music + fire bed + bellows pumps + a
// hammer phrase on the beat at three temperatures + a water quench + coins, through the game graph.
// Extra channel 2 = the dry hammer voices only (for the beat-lock check). Returns hammer times.
export async function renderSfxScene({ seconds = 20, music = true, only = null } = {}) {
  allSampleKeys().forEach(sampleFor);
  const ctx = new OfflineAudioContext({ numberOfChannels: 3, length: Math.floor(seconds * SR), sampleRate: SR });
  ctx.destination.channelCount = 3; ctx.destination.channelCountMode = 'explicit'; ctx.destination.channelInterpretation = 'discrete';
  const merger = ctx.createChannelMerger(3); merger.connect(ctx.destination);
  const mixOut = ctx.createGain(), split = ctx.createChannelSplitter(2);
  mixOut.connect(split); split.connect(merger, 0, 0); split.connect(merger, 1, 1);
  const graph = buildGraph(ctx, mixOut);
  graph.musicVol.gain.value = MUSIC_LEVEL; graph.sfxVol.gain.value = 0.8 * 0.8; // default sliders
  const tap = ctx.createGain(); tap.channelCount = 1; tap.channelCountMode = 'explicit'; tap.connect(merger, 0, 2);
  const clock = makeClock(undefined, 0.1);
  if (music) { const P = createPlayer({ ctx, graph, clock, stems: null, log: [] }); P.play('workshop', { startBeat: 0, offset: 0, now: 0, withRush: false }); P.tick(0, seconds + 1); }
  const eng = createSfxEngine({ ctx, graph, seed: 7, taps: { hammer: tap } });
  eng.prerender(allBufferKeys());
  if (!only || only.includes('amb')) { const amb = createAmbience(eng); amb.setZone({ outdoor: 0, door: 0.2, fireDist: 2.5 }, 0); amb.setFire(0.9, 0); }
  const play = (name, opts) => { if (!only || only.includes(name)) eng.play(name, opts); };
  for (const t of [0.4, 1.6, 2.8]) { play('bellows-pump', { power: 1, at: t }); play('fire-roar', { level: 1.1, at: t }); }
  const hammers = [], b0 = Math.ceil(clock.position(3.6));
  [1150, 900, 700].forEach((heat, k) => {
    for (let i = 0; i < 6; i++) {
      const at = clock.timeOf(b0 + k * 6 + i), kind = i % 3 === 2 ? 'good' : 'perfect';
      play('hammer-ring', { kind, heat, weapon: 'dagger', accent: i === 5, at }); hammers.push({ at, heat, kind });
      if (heat > 850) play('scale-crackle', { amount: 0.8, at });
    }
  });
  const tq = clock.timeOf(b0 + 18) + 0.3;
  play('quench-plunge', { medium: 'water', at: tq }); play('quench-hiss', { state: 'start', medium: 'water', at: tq });
  play('quench-hiss', { state: 'stop', at: tq + 1.6 });
  play('coins-pour', { amount: 120, at: seconds - 1.8 }); play('coin', { at: seconds - 0.7 });
  eng.tick(0, seconds);
  const buf = await ctx.startRendering();
  return { mix: [buf.getChannelData(0), buf.getChannelData(1)], tap: buf.getChannelData(2), hammers, sr: SR, late: eng.lateRenders };
}

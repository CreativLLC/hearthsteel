// Beat clock v1. ONE clock drives the music and the rhythm minigames.
// Time base (seconds), picked in this order:
//   'game'  clock.t: when the clock is frozen (shots), beat.deterministic is on (?bot runs) or photo mode
//           slows / pauses time (clock.photoSlow): then minigames, hands, notes and sfx `at` slow down too
//   'audio' AudioContext.currentTime (sample accurate) once audio is unlocked (audio.js sets timeSource)
//   'perf'  performance.now() before that
// Switching base keeps the beat position continuous (rebase), so nothing jumps.
// API: now(), start(bpm), stop(), setBpm(bpm), position(t), beatAt(t), timeOf(n), nextBeatTime(t, div),
//      timeToBeat(t, div), nearest(t, div) -> { beat, time, offset }, offset(t), inputTime(evTimeStamp).
// latency (s): subtracted from input times (settings.latencyMs). Emits 'beat' { beat, bar, inBar, time }.
// Metronome: an option, default OFF since Phase 4 (the music carries the beat). flow.js still sets
// beat.metronome during steps; the tick only sounds when beat.metronomeEnabled is true too
// (?metronome in the URL turns it on, for latency tests).
import { events } from './events.js';
import { engine } from './engine.js';
import { clock } from './clock.js';

let audioFn = null;
let lastBase = null;
let scheduledUpTo = -1;

export const beat = {
  bpm: 84,
  beatsPerBar: 4,
  running: false,
  origin: 0,          // time of beat 0 in the current base
  lastBeat: -1,
  latency: 0,         // seconds, input latency compensation
  deterministic: false,
  metronome: false,
  metronomeEnabled: typeof location !== 'undefined' && /[?&]metronome\b/.test(location.search),
  metronomeVolume: 0.06,
  audioCtx: null,     // set by setAudio; used for the placeholder tick
  audioOut: null,
  get spb() { return 60 / this.bpm; },
  get base() { return clock.frozen || this.deterministic || clock.photoSlow ? 'game' : audioFn ? 'audio' : 'perf'; },
  rawNow(base = this.base) {
    if (base === 'game') return clock.t;
    if (base === 'audio') return audioFn();
    return performance.now() / 1000;
  },
  now() { syncBase(); return this.rawNow(); },
  // audio.js calls this (or sets timeSource) once the AudioContext exists
  set timeSource(fn) { syncBase(); const p = this.running ? this.position() : 0; audioFn = fn; rebase(p); },
  get timeSource() { return audioFn; },
  setAudio(ctx, out) { this.audioCtx = ctx; this.audioOut = out || ctx.destination; this.timeSource = () => ctx.currentTime; },
  start(bpm = this.bpm) {
    this.bpm = bpm; this.origin = this.now(); this.lastBeat = -1; this.running = true; scheduledUpTo = -1;
    events.emit('beat:start', { bpm });
  },
  stop() { this.running = false; },
  setBpm(bpm) { const p = this.position(); this.bpm = bpm; rebase(p); },
  position(t = this.now()) { return (t - this.origin) / this.spb; },
  beatAt(t = this.now()) { return Math.floor(this.position(t) + 1e-9); },
  timeOf(n) { return this.origin + n * this.spb; },
  // next beat (or subdivision: div 2 = eighths) strictly after t
  nextBeatTime(t = this.now(), div = 1) { const step = this.spb / div; return this.origin + (Math.floor((t - this.origin) / step + 1e-9) + 1) * step; },
  timeToBeat(t = this.now(), div = 1) { return this.nextBeatTime(t, div) - t; },
  nearest(t = this.now(), div = 1) {
    const step = this.spb / div; const n = Math.round((t - this.origin) / step);
    const time = this.origin + n * step;
    return { beat: n / div, time, offset: t - time };
  },
  offset(t = this.now()) { return this.nearest(t).offset; },
  // convert a DOM event timeStamp (performance ms) to clock base time, minus latency
  inputTime(evTimeStamp) {
    const now = this.now();
    const ageS = evTimeStamp != null ? Math.max(0, (performance.now() - evTimeStamp) / 1000) : 0;
    return now - (this.base === 'game' ? 0 : ageS) - this.latency;
  },
};

// audio.js emits audio:ready after setting timeSource; the tick goes to the sfx bus
events.on('audio:ready', (a) => { beat.audioCtx = a.ctx; beat.audioOut = a.sfx || a.ctx.destination; });

function rebase(pos) { beat.origin = beat.rawNow() - pos * beat.spb; lastBase = beat.base; }
function syncBase() {
  const b = beat.base;
  if (lastBase === null) { lastBase = b; return; }
  if (b !== lastBase) {
    const t = rawNowFor(lastBase); const p = (t - beat.origin) / beat.spb;
    rebase(p);
  }
}
function rawNowFor(b) { return b === 'game' ? clock.t : b === 'audio' && audioFn ? audioFn() : performance.now() / 1000; }

engine.addSystem('beat', () => {
  if (!beat.running) return;
  const now = beat.now();
  const b = beat.beatAt(now);
  if (b > beat.lastBeat) {
    beat.lastBeat = b;
    events.emit('beat', { beat: b, bar: Math.floor(b / beat.beatsPerBar), inBar: ((b % beat.beatsPerBar) + beat.beatsPerBar) % beat.beatsPerBar, time: beat.timeOf(b) });
  }
  // placeholder metronome: schedule ticks 0.15 s ahead on the audio clock (sample accurate)
  const ctx = beat.audioCtx;
  if (beat.metronome && beat.metronomeEnabled && ctx && beat.base === 'audio' && ctx.state === 'running') {
    const ahead = beat.beatAt(now + 0.15);
    for (let n = Math.max(scheduledUpTo + 1, b + 1); n <= ahead; n++) { tick(ctx, beat.timeOf(n), n % beat.beatsPerBar === 0); scheduledUpTo = n; }
  } else scheduledUpTo = b;
}, 5);

function tick(ctx, when, accent) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = accent ? 1320 : 990;
  const v = beat.metronomeVolume * (accent ? 1 : 0.7);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(v, when + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
  o.connect(g).connect(beat.audioOut || ctx.destination);
  o.start(when); o.stop(when + 0.06);
}

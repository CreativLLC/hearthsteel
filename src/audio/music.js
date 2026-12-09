// Music player: schedules the composed score (score.js) on the ONE beat clock with a lookahead
// scheduler on AudioContext time, so a note on beat n sounds exactly at beat.timeOf(n), the same
// time the rhythm minigames judge against. Tracks start and change only on bar lines.
// API: music.play('workshop'|'shop'), music.setRush(0..1), music.stinger('masterwork'|'levelup'|'order-done'|'night-end'), music.stop().
// createPlayer() is the engine used both live (with core/beat.js as clock) and in offline renders.
import { events } from '../core/events.js';
import { beat } from '../core/beat.js';
import { clock } from '../core/clock.js';
import { url } from '../core/url.js';
import { buildScore, stingerEvents, BPM } from './score.js';
import { makeInstruments, sampleKey } from './instruments.js';
import { prerender } from './dsp.js';
import { GRADE_INDEX } from '../game/data/grades.js';

export const score = buildScore(1);

// all cached sample keys the score can ask for (prerendered in idle slices after loading)
export function allSampleKeys() {
  const keys = new Set();
  const evs = [...Object.values(score.tracks).flatMap((t) => t.events), ...Object.values(score.stingers).flatMap((s) => [...stingerEvents(s, 'dorian'), ...stingerEvents(s, 'mixolydian')])];
  for (const e of evs) { const k = sampleKey(e); if (k) keys.add(k); if (e.grace != null) keys.add(sampleKey({ ...e, p: e.grace, v: e.v * 0.55 })); }
  keys.delete(null);
  return [...keys];
}

// same math as core/beat.js, for offline renders
export function makeClock(bpm = BPM, origin = 0.1) {
  return { bpm, origin, get spb() { return 60 / this.bpm; }, position(t) { return (t - this.origin) / this.spb; }, timeOf(n) { return this.origin + n * this.spb; },
    nextBeatTime(t, div = 1) { const s = this.spb / div; return this.origin + (Math.floor((t - this.origin) / s + 1e-9) + 1) * s; } };
}

// how long a note sounds (s), for the offline beat-lock check
const RING = { lute: (e, s) => e.d * s + 0.25, bass: (e, s) => e.d * s * 0.9, harp: (e, s) => e.d * s + 1.6, flute: (e, s) => e.d * s + 0.1, drone: (e, s) => e.d * s, buzz: (e, s) => e.d * s, bell: () => 3.6, drum: (e) => ({ B: 0.7, T: 0.5, t: 0.2 })[e.k] };
const ringOf = (e, spb) => RING[e.i](e, spb);

const hash = (a, b) => { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

export function createPlayer({ ctx, graph, clock, stems = null, log = null }) {
  const inst = makeInstruments(ctx);
  const players = []; let cur = null, rush = null, rushLevel = 0;
  const layer = (dry, rev, gain) => {
    const d = ctx.createGain(), r = ctx.createGain(); d.gain.value = r.gain.value = gain;
    d.connect(dry); r.connect(rev); return { dry: d, rev: r, stems };
  };
  const fadeLayer = (L, to, at, tc) => { for (const n of [L.dry, L.rev]) { n.gain.cancelScheduledValues(at); n.gain.setTargetAtTime(to, at, tc); } };
  function startPlayer(T, startBeat, offset = 0, gain = 1) {
    const L = T.beats, li = Math.floor(offset / L), within = offset - li * L;
    let ei = 0; while (ei < T.events.length && T.events[ei].b < within - 1e-9) ei++;
    const p = { T, start: startBeat - offset, next: startBeat, until: Infinity, li, ei, layer: layer(graph.duckDry, graph.duckRev, gain), n: 0 };
    players.push(p); return p;
  }
  function schedule(p, upto, now) {
    const T = p.T, L = T.beats, spb = clock.spb, end = Math.min(upto, p.until);
    for (;;) {
      if (p.ei >= T.events.length) { p.li++; p.ei = 0; }
      const ev = T.events[p.ei], ab = p.start + p.li * L + ev.b;
      if (ab >= end) break;
      p.ei++;
      if (ab < p.next - 1e-9) continue;
      let t = clock.timeOf(ab);
      let e = ev;
      if (!ev.lock) {
        const r1 = hash(p.li * 7919 + p.ei, 1) - 0.5, r2 = hash(p.li * 7919 + p.ei, 2) - 0.5;
        const frac = ev.b % 1;
        t += (ev.mel ? 0.012 : 0.007) * r1 + (Math.abs(frac - 0.5) < 1e-6 ? 0.018 * spb : 0); // small lilt on off-beat eighths
        e = { ...ev, v: Math.max(0.05, Math.min(1, ev.v * (1 + 0.1 * r2))) };
      }
      if (t < now - 0.03) continue; // too late (tab was asleep): drop rather than pile up
      inst.play(e, Math.max(t, now), p.layer, spb);
      p.n++;
      if (log) log.push({ track: T.name, i: ev.i, p: ev.p, k: ev.k, beat: ab, t, end: t + ringOf(ev, spb), lock: !!ev.lock });
    }
    p.next = Math.max(p.next, end);
  }
  const api = {
    inst, players, startRaw: (name, sb, offset = 0, gain = 1) => startPlayer(score.tracks[name], sb, offset, gain),
    get current() { return cur ? cur.T.name : null; },
    get mode() { return cur ? cur.T.mode : 'dorian'; },
    scheduled() { return players.reduce((s, p) => s + p.n, 0); },
    // start a track at the next bar line (or at startBeat), crossfading the old one out
    play(name, { startBeat = null, offset = 0, now = ctx.currentTime, withRush = true } = {}) {
      if (cur && cur.T.name === name && cur.until === Infinity) return;
      const T = score.tracks[name]; if (!T) throw new Error('no track ' + name);
      const sb = startBeat ?? Math.ceil(clock.position(now + 0.12) / 4 - 1e-9) * 4;
      const tStart = clock.timeOf(sb);
      for (const p of players) if (p.until === Infinity) { p.until = sb; fadeLayer(p.layer, 0, tStart, 0.35); }
      cur = startPlayer(T, sb, offset, 1);
      if (name === 'workshop' && withRush) { rush = startPlayer(score.tracks.rush, sb, offset, rushLevel); }
      else rush = null;
      return sb;
    },
    setRush(x, now = ctx.currentTime) {
      rushLevel = Math.max(0, Math.min(1, x));
      if (rush) fadeLayer(rush.layer, rushLevel, now, 0.7);
    },
    stinger(name, { now = ctx.currentTime, at = null } = {}) {
      const S = score.stingers[name]; if (!S) return null;
      const t0 = at ?? clock.nextBeatTime(now + 0.05, 2), spb = clock.spb;
      const L = layer(graph.musicSum, graph.musicRev, 1);
      for (const e of stingerEvents(S, api.mode)) { inst.play(e, t0 + e.b * spb, L, spb); if (log) log.push({ track: name, i: e.i, p: e.p, beat: clock.position(t0) + e.b, t: t0 + e.b * spb, end: t0 + e.b * spb + ringOf(e, spb) }); }
      const dur = S.beats * spb;
      for (const n of [graph.duckDry.gain, graph.duckRev.gain]) {
        n.cancelScheduledValues(now); n.setTargetAtTime(0.32, t0 - 0.06, 0.06); n.setTargetAtTime(1, t0 + dur * 0.75, 0.6);
      }
      return t0;
    },
    stop(now = ctx.currentTime) { for (const p of players) if (p.until === Infinity) { p.until = clock.position(now) ; fadeLayer(p.layer, 0, now, 0.5); } cur = null; rush = null; },
    tick(now = ctx.currentTime, ahead = 0.6) {
      const upto = clock.position(now + ahead);
      for (const p of players) schedule(p, upto, now);
      // forget finished players after their fade
      for (let i = players.length - 1; i >= 0; i--) { const p = players[i]; if (p.until !== Infinity && p.next >= p.until && clock.timeOf(p.until) < now - 4) { p.layer.dry.disconnect(); p.layer.rev.disconnect(); players.splice(i, 1); } }
    },
  };
  return api;
}

// ---------------- live wiring ----------------
export const music = {
  player: null, audio: null, timer: null, want: 'workshop', rush: 0, lastTick: 0,
  init(audio) {
    music.audio = audio;
    // prerender every instrument buffer in 4 ms idle slices once the game has loaded
    events.once('ready', () => setTimeout(() => prerender(allSampleKeys(), 4, () => { music.prerendered = true; }), 200));
    events.on('audio:ready', (a) => {
      if (beat.bpm !== BPM) beat.setBpm(BPM);
      music.player = createPlayer({ ctx: a.ctx, graph: a.graph, clock: beat });
      music.timer = setInterval(music.tick, 50);
      if (music.want) music.play(music.want);
      music.setRush(music.rush);
    });
    // ---- game hooks ----
    events.on('order:reveal', ({ verdict }) => { if (GRADE_INDEX[verdict?.grade?.id] >= GRADE_INDEX.masterwork) music.stinger('masterwork'); });
    events.on('order:done', ({ verdict }) => { if (!(GRADE_INDEX[verdict?.grade?.id] >= GRADE_INDEX.masterwork)) music.stinger('order-done'); });
    events.on('night:end', () => music.stinger('night-end'));
    events.on('night:start', () => music.play('workshop'));
    // HOOKS for screens/events that do not exist yet (emit these from the shop / tier / rush code):
    events.on('shop:open', () => music.play('shop'));          // HOOK: upgrade screen between nights
    events.on('shop:close', () => music.play('workshop'));     // HOOK: leaving the shop
    events.on('tier:up', () => music.stinger('levelup'));      // HOOK: client tier / level up
    events.on('rush:level', ({ level }) => music.setRush(level)); // HOOK: 0..1 from overlapping orders
  },
  // the scheduler only runs on audio time; in shots and ?bot runs the beat clock is on game time
  live() { return music.player && beat.base === 'audio' && music.audio.ctx.state === 'running' && !url.has('nomusic'); },
  tick() {
    // photo mode slow motion: the beat clock leaves audio time, the scheduler stops; duck what is queued
    const slow = !!(clock.photoSlow && music.audio?.ctx);
    if (slow !== !!music.slowed) {
      music.slowed = slow;
      if (slow) music.audio.graph.musicVol.gain.setTargetAtTime(0, music.audio.ctx.currentTime, 0.12);
      else music.audio.applyVolumes();
    }
    if (!music.live()) return;
    const now = music.audio.ctx.currentTime, gap = now - (music.lastTick || now);
    music.lastTick = now;
    music.player.tick(now, Math.max(0.6, gap + 0.3)); // background tabs throttle timers to ~1 s
  },
  play(name) { music.want = name; if (music.player) music.player.play(name); },
  setRush(x) { music.rush = x; if (music.player) music.player.setRush(x); },
  stinger(name) { if (music.player && music.live()) music.player.stinger(name); },
  stop() { music.want = null; if (music.player) music.player.stop(); },
};

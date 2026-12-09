// Audio engine. One AudioContext, created on the first user gesture (browsers block audio
// before that). Graph (buildGraph is shared with offline renders):
//
//   music layers --> duckDry --+--> musicSum --> musicVol --+
//              \--> duckRev --+--> musicRev (room) --^      |
//   stingers  --> musicSum / musicRev (not ducked)         +--> master --> limiter --> out (mute) --> speakers
//   sfx        --> sfxIn ---------> sfxSum --> sfxVol -----+
//              \--> sfxRev (room) --^
//
// Each bus has its own convolver with the same generated stone-forge impulse (reverb.js), so the
// music and sfx sliders also scale their own room sound. SFX code: connect dry to `audio.sfxIn`
// and a send (0.1..0.4 typical) to `audio.sfxRev`. Music API in music.js.
import { events } from '../core/events.js';
import { beat } from '../core/beat.js';
import { state } from '../game/state.js';
import { buildGraph } from './graph.js';
import { music } from './music.js';
import { prefs } from '../core/prefs.js';
import { initSfx } from './sfxlive.js';

export const audio = {
  ctx: null, graph: null,
  master: null, music: null, sfx: null, sfxIn: null, sfxRev: null, // aliases for other helpers
  muted: prefs.get('muted'),
  init() {
    // Phase 9: the context and the mix graph (three generated room reverbs, ~75 ms of work) are built
    // during the loading screen; the first gesture only resumes it and wires the music / sfx (audio:ready).
    // Building it inside the first click / key cost one ~76 ms frame.
    let pre = null, started = false;
    const build = () => {
      if (pre) return pre;
      const ctx = new AudioContext({ latencyHint: 'interactive' });   // starts suspended until a gesture
      pre = { ctx, G: buildGraph(ctx) };
      return pre;
    };
    try { build(); } catch (e) { pre = null; console.warn('[audio] early build failed, will build on the first gesture', e); }
    const start = () => {
      if (started) { if (audio.ctx.state === 'suspended') audio.ctx.resume(); return; }
      started = true;
      const { ctx, G } = build();
      audio.ctx = ctx; audio.graph = G;
      audio.master = G.master; audio.music = G.musicVol; audio.sfx = G.sfxVol; audio.sfxIn = G.sfxIn; audio.sfxRev = G.sfxRev;
      audio.applyVolumes();
      beat.timeSource = () => ctx.currentTime; // the beat clock follows audio time from here on
      if (ctx.state === 'suspended') ctx.resume();
      events.emit('audio:ready', audio);
    };
    addEventListener('pointerdown', start);
    addEventListener('keydown', start);
    events.on('input:key', ({ code }) => { if (code === 'KeyM') audio.mute(!audio.muted); });
    music.init(audio);
    initSfx(audio);
    if (typeof window !== 'undefined' && window.__hs) { window.__hs.audio = audio; window.__hs.music = music; }
  },
  // volumes + mute live in localStorage (core/prefs.js); state.settings mirrors them for old readers
  setMusicVolume(v) { prefs.set({ music: Math.max(0, Math.min(1, v)) }); audio.applyVolumes(); },
  setSfxVolume(v) { prefs.set({ sfx: Math.max(0, Math.min(1, v)) }); audio.applyVolumes(); },
  mute(on = true) { audio.muted = !!on; prefs.set({ muted: audio.muted }); audio.applyVolumes(); events.emit('audio:mute', { muted: audio.muted }); },
  applyVolumes() {
    state.settings.music = prefs.get('music'); state.settings.sfx = prefs.get('sfx');
    if (!audio.ctx) return;
    const t = audio.ctx.currentTime, G = audio.graph;
    // perceptual taper: slider^2
    G.out.gain.setTargetAtTime(audio.muted ? 0 : 1, t, 0.03);
    G.musicVol.gain.setTargetAtTime(prefs.get('music') ** 2, t, 0.05);
    G.sfxVol.gain.setTargetAtTime(prefs.get('sfx') ** 2, t, 0.05);
  },
};

// Live wiring of the sfx engine (sfx.js) and ambience (ambience.js):
// - prerenders every buffer (pure PCM) in ~4 ms idle slices from boot, during the loading screen
// - on audio:ready builds the engine on the shared graph, then plays every 'sfx' bus event
//   ({ name, ...opts }, emitted by the minigame kit's sfx() and the call sites below)
// - fills in sfx.loop handles ('sfx:loop' events from kit/feedback.js)
// - per frame: listener (player position/yaw) for panning, ambience zones (door, yard), the fire
//   level (lighting.fireLevel), chisel speed from the minigame mouse
// - game events with no sfx() call: order arrive/offer/accept/step, gold changes, workpiece pickup
import { events } from '../core/events.js';
import { engine } from '../core/engine.js';
import { beat } from '../core/beat.js';
import { clock } from '../core/clock.js';
import { state } from '../game/state.js';
import { player } from '../player/controller.js';
import { lights } from '../world/lighting.js';
import { stations } from '../world/stations/index.js';
import { DOOR, ROOM, YARD } from '../world/layout.js';
import { mgInput } from '../minigames/kit/input.js';
import { createSfxEngine, allBufferKeys } from './sfx.js';
import { createAmbience } from './ambience.js';
import { pcmFor, pcm } from './sfxsynth.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const sfxLive = { eng: null, amb: null, prerendered: 0, total: 0, prerenderMs: 0 };

function prerenderSlices() {
  const keys = allBufferKeys(); sfxLive.total = keys.length; let i = 0;
  const step = () => {
    const t0 = performance.now();
    while (i < keys.length && performance.now() - t0 < 4) pcmFor(keys[i++]);
    sfxLive.prerendered = i; sfxLive.prerenderMs += performance.now() - t0;
    if (i < keys.length) setTimeout(step, 0);
  };
  setTimeout(step, 0);
}

export function initSfx(audio) {
  prerenderSlices();
  if (typeof window !== 'undefined' && window.__hs) window.__hs.sfx = sfxLive;
  events.on('sfx', (e) => {
    if (!sfxLive.eng) return; // before the first gesture there is no audio
    const { name, ...opts } = e;
    // `at` is beat-clock time; off audio time (photo slow motion, ?bot) map it to AudioContext time
    if (opts.at != null && beat.base !== 'audio') {
      const k = clock.paused || !clock.scale ? 1 : clock.scale;
      opts.at = sfxLive.eng.ctx.currentTime + Math.max(0, opts.at - beat.now()) / k;
    }
    sfxLive.eng.play(name, opts);
  });
  events.on('sfx:loop', ({ name, opts, handle }) => {
    if (!sfxLive.eng) return;
    const h = sfxLive.eng.loop(name, opts || {});
    handle.set = (p, at) => h.set(p, at); handle.stop = (at) => h.stop(at);
  });
  events.on('audio:ready', (a) => {
    const eng = (sfxLive.eng = createSfxEngine({ ctx: a.ctx, graph: a.graph, seed: (Date.now() & 0xffff) + 1 }));
    const f = stations.get('forge')?.pos || [0.6, -2.75];
    sfxLive.amb = createAmbience(eng);
    sfxLive.forgePos = { x: f[0], z: f[1] };
    setInterval(() => { const t = a.ctx.currentTime; eng.tick(t, t + 0.5); }, 100);
    if (typeof window !== 'undefined' && window.__hs) window.__hs.sfx = sfxLive;
  });
  // ---- per frame: listener, zones, fire level, chisel speed ----
  let stride = 0, lastX = null, lastZ = null;
  engine.addSystem('audio-sfx', (dt, t, clock) => {
    const P = player;
    // [audio] footsteps by distance walked (explore mode only), louder when running
    if (lastX != null && state.mode === 'explore') {
      const d = Math.hypot(P.x - lastX, P.z - lastZ), sp = d / Math.max(1e-3, clock.realDt);
      stride += d;
      if (sp > 0.3 && stride > 0.72) { stride = 0; events.emit('sfx', { name: 'footstep', speed: sp, outside: P.x > ROOM.maxX + 0.2 }); }
      if (sp < 0.05) stride = Math.min(stride, 0.5);
    }
    lastX = P.x; lastZ = P.z;
    const eng = sfxLive.eng; if (!eng) return;
    Object.assign(eng.listener, { x: P.x, z: P.z, yaw: P.yaw });
    const fp = sfxLive.forgePos, outdoor = clamp((P.x - ROOM.maxX + 0.1) / (YARD.minX - ROOM.maxX + 0.6), 0, 1);
    const doorD = Math.hypot(P.x - ROOM.maxX, P.z - DOOR.center);
    sfxLive.amb.setZone({ outdoor, door: clamp(1 - doorD / 4.5, 0, 1), fireDist: Math.hypot(P.x - fp.x, P.z - fp.z) });
    sfxLive.amb.setFire(lights.fireLevel ?? 0.8);
    sfxLive.amb.setPan(state.mode === 'explore' ? eng.panOf(fp) : 0);
    const ch = eng.named.chisel;
    if (ch?.alive) { const a = mgInput.axis, sp = Math.hypot(a.dx || 0, a.dy || 0) / Math.max(1e-3, clock.realDt); ch.set({ speed: clamp(sp / 1.2, 0, 1) }); }
  }, 510);
  // ---- moments with no sfx() call in game code ----
  events.on('order:arrive', () => events.emit('sfx', { name: 'door-creak' }));
  events.on('order:offer', () => events.emit('sfx', { name: 'parchment' }));
  events.on('order:accept', () => { events.emit('sfx', { name: 'quill' }); events.emit('sfx', { name: 'wax-seal', delay: 0.85 }); });
  events.on('order:step', () => events.emit('sfx', { name: 'page-turn', delay: 0.3 }));
  events.on('gold:change', ({ delta = 0, reason }) => {
    if (!delta || reason === 'load' || reason === 'new game') return;
    if (delta > 0) { events.emit('sfx', { name: delta >= 20 ? 'coins-pour' : 'coin', amount: delta }); if (delta >= 20) events.emit('sfx', { name: 'coin', delay: 1.1 }); }
    else events.emit('sfx', { name: 'coin', intensity: 0.7 });
  });
  events.on('workpiece:loc', ({ from, to }) => {
    if (to === 'tongs') events.emit('sfx', { name: 'pickup' });
    else if (from === 'tongs' && to !== 'hidden') events.emit('sfx', { name: 'put-down' });
  });
  return sfxLive;
}
export { pcm };

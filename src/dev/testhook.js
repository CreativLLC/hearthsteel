// window.__hs: test hook for the playtest bot and screenshot tools.
//   __hs.state            live game state
//   __hs.mode             current fsm mode
//   __hs.fps              smoothed fps
//   __hs.loadMs           time from page start to ready
//   __hs.actions.*        scripted inputs (no pointer lock needed)
//   __hs.events           the event bus (on/emit)
//   __hs.game             the order flow (src/game/flow.js): phase, order, gw, nextAction(), check(id)
//   __hs.perf             { minFps, windows } 1-second fps windows since actions.perfReset()
//   __hs.ui               { overlaps() -> [{ a, b, area }] visible UI panels that intersect, panels() }
//   __hs.lesson           { cfg (bot, botWait, active, onStop), stops [{ step, stop, t }] } (kit/lesson.js)
//   __hs.log              last 200 game events [{ t, name, ... }] (order:*, step:*, night:*, save:*)
// window.__hsReady is set true when the first frames are rendered with all assets loaded.
import { engine } from '../core/engine.js';
import { clock } from '../core/clock.js';
import { events } from '../core/events.js';
import { input } from '../core/input.js';
import { quality } from '../core/quality.js';
import { state } from '../game/state.js';
import { fsm } from '../game/fsm.js';
import { player } from '../player/controller.js';
import { stations } from '../world/stations/index.js';
import { save } from '../core/save.js';
import { nearestStation } from '../world/world.js';
import { beat } from '../core/beat.js';
import { renderer } from '../core/renderer.js';
import { layout } from '../ui/layout.js';
import { lessonCfg, resetLessons } from '../minigames/kit/lesson.js';

const LOGGED = ['order:arrive', 'order:offer', 'order:accept', 'order:step', 'order:handover', 'order:reveal', 'order:test', 'order:paid', 'order:done',
  'step:start', 'step:end', 'step:cancel', 'step:blocked', 'night:start', 'night:end', 'save:written', 'workpiece:flaw', 'order:leave', 'order:switch', 'shop:open', 'shop:close', 'shop:buy', 'tier:up'];

export function installTestHook(extra = {}) {
  const hs = {
    state,
    events,
    get mode() { return state.mode; },
    get fps() { return engine.fps; },
    get player() { return { x: player.x, z: player.z, yaw: player.yaw, pitch: player.pitch, near: player.near }; },
    loadMs: null,
    ui: { overlaps: () => { layout.resolve(); return layout.overlaps(); }, panels: () => layout.panels().map((p) => ({ name: p.name, prio: p.prio, r: p.r })) },
    lesson: { cfg: lessonCfg, stops: [] },
    actions: {
      // playtest --lessons: bots run the lessons and perform each asked input
      lessons: (on = true, botWait) => { lessonCfg.bot = on; if (botWait != null) lessonCfg.botWait = botWait; resetLessons(); return on; },
      key: (code, down = true) => input.setKey(code, down),
      tap: (code, ms = 80) => new Promise((r) => { input.setKey(code, true); setTimeout(() => { input.setKey(code, false); r(); }, ms); }),
      look: (dx, dy) => { input.look.dx += dx; input.look.dy += dy; },
      teleport: (x, z, yaw, pitch) => player.teleport(x, z, yaw, pitch),
      use: () => player.use(),
      goTo: (stationId) => {
        const s = stations.get(stationId);
        if (!s) return false;
        const [x, z] = s.pos;
        const v = s.view?.pos;
        const px = v ? v[0] : x, pz = v ? v[2] : z + s.useRadius * 0.7;
        player.teleport(px, pz, Math.atan2(-(x - px), -(z - pz)), -0.2);
        return true;
      },
      // stand where E reaches this station (not another one): walk in from its close view
      goNear: (stationId) => {
        const s = stations.get(stationId);
        if (!s) return false;
        const [x, z] = s.pos, v = s.view?.pos || [x, 0, z + 1];
        const dx = v[0] - x, dz = v[2] - z, L = Math.hypot(dx, dz) || 1;
        for (const d of [L, 1.3, 1.1, 0.9, 0.75, 1.6, 1.9]) {
          const px = x + (dx / L) * d, pz = z + (dz / L) * d;
          player.teleport(px, pz, Math.atan2(-(x - px), -(z - pz)), -0.25);
          if (nearestStation(player.x, player.z)?.id === stationId) { player.near = nearestStation(player.x, player.z); return true; }
        }
        return false;
      },
      setQuality: (id) => quality.set(id),
      mode: (m, data) => fsm.go(m, data),
      emit: (name, payload) => events.emit(name, payload),
      // game (playtest bot): new game, autoplay skill for every minigame, what to do next, saves
      newGame: (seed) => { hs.game.autoplay = hs.game.autoplay ?? null; hs.game.newGame({ seed }); return true; },
      autoplay: (skill) => { hs.game.autoplay = skill; return skill; },
      // playtest --weapon: every new order asks for this weapon type (dev only)
      forceWeapon: (w) => { hs._forceWeapon = w; if (!hs._fwHook) hs._fwHook = events.on('order:arrive', ({ order }) => { if (hs._forceWeapon) order.weapon = hs._forceWeapon; }); return w; },
      next: () => hs.game.nextAction(),
      phase: () => hs.game.phase,
      verdict: () => hs.game.lastVerdict && JSON.parse(JSON.stringify(hs.game.lastVerdict)),
      readSave: (slot = 'auto') => save.read(slot),
      clearSaves: () => { for (const s of ['auto', '1', '2', '3', 'showcase']) save.clear(s); },
      perfReset: () => { perf.windows = []; perf.low = []; perf.minFps = Infinity; perf.worst = { ms: 0, where: null }; perf.dynMin = 1; perf.long = []; acc.n = 0; acc.t = 0; },
      temp: () => hs.game.gw?.temp ?? null,
      beatNow: () => beat.now(),
      // photo slow motion check: beat-clock seconds per real second at photo speed index i, off the bot's game clock
      beatRate: (i, ms = 600) => new Promise((res) => {
        const det = beat.deterministic; beat.deterministic = false; hs.photo.set(i);
        setTimeout(() => { const b0 = beat.now(), r0 = performance.now();
          setTimeout(() => { const rate = (beat.now() - b0) / ((performance.now() - r0) / 1000); hs.photo.set(0); beat.deterministic = det; res(+rate.toFixed(3)); }, ms); }, 150);
      }),
    },
    ...extra,
  };
  const perf = { windows: [], minFps: Infinity, low: [], worst: { ms: 0, where: null }, dynMin: 1, long: [] };
  let progs = 0, lastProgs = 0;
  // Chromium long-animation-frame entries (> 33 ms): which scripts, how long style/layout and render took
  perf.loaf = [];
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (window.__hsReady && e.duration > 33 && perf.loaf.length < 30) perf.loaf.push({
      t: Math.round(e.startTime), ms: Math.round(e.duration), block: Math.round(e.blockingDuration), render: Math.round(e.renderStart ? e.startTime + e.duration - e.renderStart : 0),
      style: Math.round(e.styleAndLayoutStart ? e.startTime + e.duration - e.styleAndLayoutStart : 0),
      scripts: e.scripts.filter((x) => x.duration > 4).map((x) => `${x.invoker || ''} ${(x.sourceURL || '').split('/').pop().split('?')[0]}:${x.sourceFunctionName || ''} ${Math.round(x.duration)}ms (forcedLayout ${Math.round(x.forcedStyleAndLayoutDuration || 0)})`) }); })
      .observe({ type: 'long-animation-frame', buffered: false });
  } catch { /* not Chromium */ }
  const acc = { n: 0, t: 0 };
  hs.perf = perf;
  events.on('engine:frame', () => {
    const dt = clock.realDt; if (!dt) return;
    acc.n++; acc.t += dt; acc.worst = Math.max(acc.worst || 0, dt);
    progs = renderer.info.programs?.length ?? 0;
    if (window.__hsReady && dt * 1000 > perf.worst.ms) perf.worst = { ms: Math.round(dt * 1000), where: state.activeStation || state.mode };
    // every frame over 33 ms after ready: where, new shader programs in that frame, the last logged events
    if (window.__hsReady && dt > 0.033 && perf.long.length < 30) perf.long.push({ ms: Math.round(dt * 1000), where: state.activeStation || state.mode, newProgs: progs - lastProgs, t: Math.round(performance.now()), ev: hs.log.slice(-3).map((e) => `${e.name}${e.step ? ':' + e.step : ''}@${e.t}`) });
    lastProgs = progs;
    perf.dynMin = Math.min(perf.dynMin, quality.dyn?.scale ?? 1);
    if (acc.t >= 1) { const f = acc.n / acc.t; perf.windows.push(Math.round(f)); if (perf.windows.length > 600) perf.windows.shift(); perf.minFps = Math.min(perf.minFps, f); if (f < 55) perf.low.push({ fps: Math.round(f), where: state.activeStation || state.mode, worstMs: Math.round(acc.worst * 1000) }); acc.n = 0; acc.worst = 0; acc.t = 0; }
  });
  hs.log = [];
  for (const name of LOGGED) events.on(name, (p) => {
    hs.log.push({ t: +performance.now().toFixed(0), name, step: p?.step ?? p?.stepId, id: p?.id, reason: p?.reason, slot: p?.slot, kind: p?.kind, cause: p?.cause, score: p?.score ?? p?.result?.score });
    if (hs.log.length > 200) hs.log.shift();
  });
  lessonCfg.onStop = (step, stop) => { hs.lesson.stops.push({ step, stop, t: Math.round(performance.now()) }); };
  window.__hs = hs;
  window.__hsReady = false;
  return hs;
}

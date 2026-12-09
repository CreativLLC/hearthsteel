// Minigame registry + runner. Every *.js file in this folder (except index.js and _*.js) is a minigame;
// the contract is in _template.js and docs/ARCHITECTURE.md ("Game core and minigame contract").
// runStep(opts) runs one: camera into the station view, intro card, play (or autoplay), result card,
// camera back. Resolves the result, or { cancelled: true } when the player leaves with Esc.
import { createRegistry } from '../core/registry.js';
import { engine } from '../core/engine.js';
import { events } from '../core/events.js';
import { state } from '../game/state.js';
import { fsm } from '../game/fsm.js';
import { kit, mgInput } from './kit/index.js';
import { wantLesson, runLesson, markLessonSeen, lessonActive } from './kit/lesson.js';

export const minigames = createRegistry('minigame').addModules(
  import.meta.glob(['./*.js', '!./index.js', '!./_*.js'], { eager: true }),
);

let shared = {};               // { scene, camera, ui, events, beat, hands, player }
let active = null;
export function setMinigameContext(ctx) { shared = ctx; }
export function activeMinigame() { return active?.id ?? null; }
export function cancelMinigame() { active?.cancel(); }
// dev menu: the bot takes over the step that is running now (from this moment on)
export function autoplayActive(skill) { return active?.autoplay?.(skill) ?? false; }

const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));

// Wait for primary (or a bot delay); rejects on cancel.
function waitPrimary(autoSec, botSec, isBot, token) {
  return new Promise((resolve) => {
    let off = null, timer = null;
    const fin = (v) => { off?.(); clearTimeout(timer); token.waiter = null; resolve(v); };
    token.waiter = () => fin(false);
    off = mgInput.on('primary', () => fin(true));
    const s = isBot ? botSec : autoSec;
    if (s != null) timer = setTimeout(() => fin(true), s * 1000);
  });
}

// opts = { minigame, step (STEPS entry), params, autoplay: skill|null, intro: { kicker, ... } | false,
//          summarize(result) -> { kicker, title, lines, tally } | null (no result card) }
export function runStep(opts) {
  const def = minigames.get(opts.minigame);
  if (!def) return Promise.reject(new Error(`unknown minigame ${opts.minigame}`));
  if (active) active.cancel();
  const { params } = opts;
  const isBot = opts.autoplay != null;
  // pace 'normal' (dev autoplay for footage): the bot plays, but cameras and cards keep the player's pace
  const fast = isBot && opts.pace !== 'normal';
  const cardS = (s) => (fast ? s : s == null ? 1.6 : Math.min(s, 2.4));
  const token = { cancelled: false, waiter: null };
  let inst = null, card = null, sysName = `mg:${def.id}`, resolveRun;
  const run = new Promise((r) => { resolveRun = r; });

  const cleanup = () => {
    engine.removeSystem(sysName);
    try { inst?.dispose?.(); } catch (e) { console.error('[minigame] dispose threw', e); }
    inst = null; card?.close(); card = null;
  };
  const leave = async (result) => {
    cleanup();
    mgInput.end();
    events.emit(result.cancelled ? 'step:cancel' : 'step:end', { id: def.id, step: opts.step?.id, result });
    await kit.camMove.toPlayer(shared.player, fast ? 0.25 : 0.55);
    active = null; state.activeStation = null;
    if (state.mode === 'station') fsm.go('explore');
    events.emit('minigame:end', { id: def.id, result });
    resolveRun(result);
  };
  const cancel = () => {
    if (token.cancelled) return;
    token.cancelled = true; token.waiter?.();
    leave({ cancelled: true, score: 0, judgements: [], flaws: [], stats: {} });
  };
  active = { id: def.id, cancel, autoplay: (skill) => { if (!inst?.autoplay || token.cancelled) return false; inst.autoplay(skill); return true; } };

  (async () => {
    fsm.go('station', { id: params.station.id });
    state.activeStation = params.station.id;
    mgInput.begin();
    events.emit('minigame:start', { id: def.id, step: opts.step?.id });
    events.emit('step:start', { id: def.id, step: opts.step?.id, station: params.station.id });
    await kit.camMove.to(params.view || (typeof def.view === 'function' ? def.view(params) : def.view) || params.station.view, fast ? 0.3 : 0.7);
    if (token.cancelled) return;
    if (opts.intro !== false) {
      // def.holdHeat: the steel does not cool while the intro card is read (the minigame owns the heat)
      const gwh = def.holdHeat ? params.workpiece : null, held0 = gwh?.held;
      if (gwh) gwh.held = true;
      card = kit.introCard({ keys: def.keys || [], ...opts.intro });
      await waitPrimary(null, fast ? 0.5 : cardS(null), isBot, token);
      if (gwh) gwh.held = held0;
      card?.close(); card = null;
      if (token.cancelled) return;
      await wait(0.12); // the "begin" press must not count as the first input
    }
    // first time at this step: a guided lesson (kit/lesson.js), then the real attempt starts fresh
    if (wantLesson(def, params, isBot)) {
      const how = await runLesson({ def, shared, params, kit, isBot, token });
      if (token.cancelled || how === 'cancelled') return;
      markLessonSeen(def.step || def.id);
      await kit.camMove.to(params.view || (typeof def.view === 'function' ? def.view(params) : def.view) || params.station.view, isBot ? 0.15 : 0.45);
      if (token.cancelled) return;
    }
    let finished = null;
    const ctx = { ...shared, kit, input: mgInput, sfx: kit.sfx, done: (r) => { if (!finished) finished = r; } };
    inst = def.create(ctx);
    inst.start(params);
    if (isBot) inst.autoplay?.(opts.autoplay);
    engine.addSystem(sysName, (dt, t) => {
      if (!inst || finished) return;
      mgInput.frame();
      const r = inst.update(dt, t);
      mgInput.endFrame();
      if (r && !finished) finished = r;
      if (finished) { const res = normalize(finished); finished = true; finish(res); }
    }, 200);

    async function finish(result) {
      engine.removeSystem(sysName);
      try { inst?.dispose?.(); } catch (e) { console.error('[minigame] dispose threw', e); }
      inst = null;
      const sum = opts.summarize?.(result);
      if (sum && !token.cancelled) {
        card = kit.resultCard(sum);
        await waitPrimary(3.5, fast ? 0.6 : cardS(3.5), isBot, token);
        if (token.cancelled) return;
      }
      leave(result);
    }
  })().catch((e) => { console.error('[minigame] run failed', e); cancel(); });

  return run;
}

function normalize(r) {
  return {
    score: Math.max(0, Math.min(1, Number(r.score) || 0)),
    judgements: Array.isArray(r.judgements) ? r.judgements : [],
    flaws: Array.isArray(r.flaws) ? r.flaws : [],
    stats: r.stats || {},
    ...(r.extra ? { extra: r.extra } : {}),
  };
}

// Esc leaves the station: the step is cancelled and can be restarted, no punishment.
// (during a lesson Esc / Tab are held to skip it instead)
events.on('ui:escape', () => { if (active && !lessonActive()) active.cancel(); });

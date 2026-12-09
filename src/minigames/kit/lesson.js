// Guided first-time lessons. The first time the player meets a step, the runner (minigames/index.js)
// runs a LESSON before the scored attempt: the minigame plays itself (its own autoplay) and at each
// moment the player must act it FREEZES (minigame time stops; the world, the music and the hands keep
// breathing; the music ducks a little), a prompt shows next to the thing to act on (one plain sentence,
// an animated input picture, a pulsing ring on the object), and waits for the player's own input. Then
// "Good", the demo goes on. After the last stop: "Your turn", and the real step starts fresh.
// Lessons are not scored and change nothing: the workpiece (data + look) and the gold are restored.
//
// Data, on the minigame def (small, per step):
//   lesson: { tail: 1.2, stops: [ {
//     on: 'primary' | 'secondary' | 'press' (either) | 'primaryUp' | 'step' | 'axis' | 'time'
//         (freeze on the bot's nth injected press of that kind / its first analog move / at `after`)
//     nth: 1, after: 0 (lesson seconds before the stop may trigger),
//     text: 'Click when the ring meets the mark',
//     pic: 'click' | 'rclick' | 'either' | 'hold' | 'moveX' | 'moveY' | 'move' | 'draw' | 'circle' | 'keys',
//     need: 'primary' | 'secondary' | 'either' | 'hold' | 'release' | 'axisX' | 'axisY' | 'axis' | 'step' | 'draw' | 'circle',
//     at: (p, ctx) => THREE.Vector3 (world) | { sel: '.mg-thermo' } | { x, y } (screen 0..1) | 'inst'
//         ('inst' = the minigame instance's lessonAnchor(stopIndex)); helpers: lessonAt.anchor/blade/hud
//   } ], skill: 0.97, tail: s after the last stop, maxWait: s without reaching the next stop }
// The freeze: a held copy of the beat clock (kit/timebase.js) stops; it resumes only when the hold is
// a whole number of beats, so the minigame's notes stay on the music's beat.
// Prefs: `lessons` (on/off, settings panel), `lessonsSeen` { stepId: 1 }. Bots skip lessons unless
// lessonCfg.bot is on (playtest --lessons), then the bot performs each asked input through real DOM events.
import * as THREE from 'three';
import { beat } from '../../core/beat.js';
import { engine } from '../../core/engine.js';
import { events } from '../../core/events.js';
import { prefs } from '../../core/prefs.js';
import { makeRng } from '../../core/rng.js';
import { state } from '../../game/state.js';
import { audio } from '../../audio/audio.js';
import { tb } from './timebase.js';
import { el, kitLayer } from './style.js';
import { mgInput } from './input.js';
import { stations } from '../../world/stations/index.js';

// anchor helpers for the lesson data
const v3 = (a) => (a?.isVector3 ? a.clone() : Array.isArray(a) ? new THREE.Vector3(a[0], a[1], a[2]) : a?.pos ? new THREE.Vector3(...a.pos) : null);
export const lessonAt = {
  anchor: (name, { station = null, dy = 0 } = {}) => (p) => { const a = v3((station ? stations.get(station) : p.station)?.anchors?.[name]); if (a) a.y += dy; return a; },
  blade: (u = 0.5) => (p) => p.workpiece?.visual?.pointAt?.(u, new THREE.Vector3()) ?? null,
  hud: (sel) => ({ sel }),
  screen: (x, y) => ({ x, y }),
};

export const lessonCfg = { bot: false, botWait: 0.55, active: null, onStop: null };

export function lessonsOn() { return prefs.get('lessons') !== false; }
export function lessonSeen(step) { return !!(prefs.get('lessonsSeen') || {})[step]; }
export function markLessonSeen(step) { prefs.set({ lessonsSeen: { ...(prefs.get('lessonsSeen') || {}), [step]: 1 } }); }
export function resetLessons() { prefs.set({ lessonsSeen: {} }); }
export function wantLesson(def, params, isBot) {
  if (!def.lesson?.stops?.length || params.reheat) return false;
  if (isBot ? !lessonCfg.bot : !lessonsOn()) return false;
  return !lessonSeen(def.step || def.id);
}
export const lessonActive = () => !!lessonCfg.active;

// ---- the held clock ----
function heldClock() {
  let H = 0, frozenAt = null, resumeReal = null, Hnext = 0;
  const c = Object.create(beat);
  Object.assign(c, {
    now: () => (frozenAt != null ? frozenAt : beat.now() - H),
    inputTime: (ts) => beat.inputTime(ts) - H,
    get H() { return H; },
    get frozen() { return frozenAt != null; },
    freeze() { if (frozenAt == null) frozenAt = beat.now() - H; resumeReal = null; },
    // resume on the next whole beat of hold (keeps the beat phase)
    resume() {
      if (frozenAt == null) return;
      const spb = beat.spb, need = beat.now() - frozenAt;
      Hnext = Math.max(H, Math.ceil(need / spb - 1e-6) * spb);
      resumeReal = frozenAt + Hnext;
    },
    tick() { if (resumeReal != null && beat.now() >= resumeReal - 0.004) { H = Hnext; frozenAt = null; resumeReal = null; } },
  });
  return c;
}

// ---- workpiece snapshot: data + look + gold, restored after the lesson ----
const clone = (v) => { try { return structuredClone(v); } catch { return v; } };
function snapUniforms(U) {
  const out = {};
  for (const [k, u] of Object.entries(U || {})) {
    const v = u?.value;
    if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
    else if (v && typeof v.clone === 'function' && typeof v.copy === 'function' && !v.isTexture) out[k] = v.clone();
    else if (Array.isArray(v) || ArrayBuffer.isView(v)) out[k] = v.slice();
  }
  return out;
}
function restoreUniforms(U, s) {
  for (const [k, v] of Object.entries(s)) {
    const u = U[k]; if (!u) continue;
    if (typeof v === 'number' || typeof v === 'boolean') u.value = v;
    else if (v?.copy && u.value?.copy) u.value.copy(v);
    else if (u.value?.length != null) for (let i = 0; i < v.length; i++) u.value[i] = v[i];
  }
}
export function snapshotWorkpiece(gw) {
  const gold = state.gold;
  if (!gw) return () => {};
  const skip = (k) => k === 'visual' || k === 'order' || k === 'finished' || k.startsWith('_');
  const data = {}, under = new Set();
  for (const k of Object.keys(gw)) { if (k.startsWith('_')) under.add(k); if (typeof gw[k] === 'function' || skip(k)) continue; data[k] = clone(gw[k]); }
  const v = gw.visual;
  const vs = v ? {
    target: clone(v.target), finish: v.finish ? clone(v.finish) : null, runes: v.runes ? clone(v.runes) : null,
    uni: snapUniforms(v.mesh?.material?.userData?.u), visible: v.group.visible, parent: v.group.parent,
    pos: v.group.position.clone(), quat: v.group.quaternion.clone(), scale: v.group.scale.clone(),
  } : null;
  return () => {
    for (const k of Object.keys(gw)) if (typeof gw[k] !== 'function' && !skip(k) && !(k in data)) delete gw[k];
    for (const [k, val] of Object.entries(data)) gw[k] = clone(val);
    for (const k of Object.keys(gw)) {
      if (!k.startsWith('_') || under.has(k)) continue;
      const o = gw[k];
      try { o?.dispose?.(); } catch { /* ignore */ }
      try { (o?.group || (o?.isObject3D ? o : null))?.removeFromParent(); } catch { /* ignore */ }
      delete gw[k];
    }
    if (v && vs) {
      try {
        v.setShape(clone(vs.target), { instant: true });
        v.setFullerProfile?.(vs.target.fprof || null);
        v.finish = null; v.setFinish(vs.finish ? clone(vs.finish) : null);
        v.setRunes?.(vs.runes ? clone(vs.runes) : null);
        restoreUniforms(v.mesh?.material?.userData?.u, vs.uni);
        if (vs.parent && v.group.parent !== vs.parent) vs.parent.add(v.group);
        v.group.position.copy(vs.pos); v.group.quaternion.copy(vs.quat); v.group.scale.copy(vs.scale); v.group.visible = vs.visible;
      } catch (e) { console.warn('[lesson] restore look', e); }
    }
    if (state.gold !== gold) { state.gold = gold; events.emit('gold:change', { gold, delta: 0, reason: 'lesson' }); }
  };
}

// ---- input pictures (CSS + inline SVG) ----
const MOUSE = (l, r) => `<svg class="ls-mouse" viewBox="0 0 40 56"><rect x="3" y="3" width="34" height="50" rx="17" class="body"/>
  <path d="M20 3 V23 M3 23 H37" class="seam"/><path d="M20 3 A17 17 0 0 0 3 20 V23 H20 Z" class="btn ${l ? 'lit' : ''}"/>
  <path d="M20 3 A17 17 0 0 1 37 20 V23 H20 Z" class="btn ${r ? 'lit' : ''}"/></svg>`;
const ARROWS = { x: '<i class="ar ax"><b>&#9664;</b><b>&#9654;</b></i>', y: '<i class="ar ay"><b>&#9650;</b><b>&#9660;</b></i>', c: '<i class="ar ac">&#8635;</i>', d: '<i class="ar ad">&#10138;</i>' };
const PICS = {
  click: () => MOUSE(1, 0) + '<i class="tap"></i>',
  rclick: () => MOUSE(0, 1) + '<i class="tap r"></i>',
  either: () => MOUSE(1, 1),
  hold: () => MOUSE(1, 0) + '<i class="holdbar"><u></u></i>',
  moveX: () => MOUSE(0, 0) + ARROWS.x,
  moveY: () => MOUSE(0, 0) + ARROWS.y,
  move: () => MOUSE(0, 0) + ARROWS.x + ARROWS.y,
  draw: () => MOUSE(1, 0) + ARROWS.d,
  circle: () => MOUSE(0, 0) + ARROWS.c,
  keys: () => '<span class="cap">A</span><span class="cap">D</span>',
};
const ALT = { release: 'primary', primary: 'primary', secondary: 'secondary', hold: 'primary', axisX: 'axisX', axisY: 'axisY', axis: 'axis', draw: 'draw', circle: 'circle' };
function altKeys(need) {
  if (need === 'either') return `${mgInput.prompt('primary')}<span class="mg-or">or</span>${mgInput.prompt('secondary')}`;
  if (need === 'step') return '<span class="mg-kbd">A</span><span class="mg-kbd">D</span>';
  return ALT[need] ? mgInput.prompt(ALT[need]) : '';
}

const CSS = `
.ls-banner { position: absolute; left: calc(var(--hs-u) * 1.2); bottom: calc(var(--hs-u) * 1.2); display: flex; flex-direction: column; align-items: flex-start; gap: calc(var(--hs-u) * 0.4); pointer-events: auto; cursor: pointer; }
.ls-banner .lt { color: #fff0c8; margin-right: 0.3em; }
.ls-banner .skip { font-size: calc(var(--hs-u) * 0.95); padding-top: calc(var(--hs-u) * 0.3); padding-bottom: calc(var(--hs-u) * 0.3); position: relative; overflow: hidden; }
.ls-banner .skip u { position: absolute; left: 0; bottom: 0; height: 3px; width: 0; background: var(--hs-brass-hi); text-decoration: none; }
.ls-ring { position: absolute; width: calc(var(--hs-u) * 4.4); height: calc(var(--hs-u) * 4.4); margin: calc(var(--hs-u) * -2.2) 0 0 calc(var(--hs-u) * -2.2); border-radius: 50%;
  border: 3px solid #fff1c4; box-shadow: 0 0 0 2px rgba(20,10,0,0.75), 0 0 14px rgba(255,210,120,0.9), inset 0 0 0 2px rgba(20,10,0,0.6); animation: ls-ring 1.1s ease-out infinite; pointer-events: none; }
@keyframes ls-ring { 0% { transform: scale(1.5); opacity: 0; } 30% { opacity: 1; } 100% { transform: scale(0.75); opacity: 0.85; } }
.ls-box { position: absolute; display: flex; align-items: center; gap: calc(var(--hs-u) * 1.2); max-width: calc(var(--hs-u) * 30); padding: calc(var(--hs-u) * 1.1) calc(var(--hs-u) * 1.6);
  background: url(${'${U}'}) center / 100% 100% no-repeat; color: var(--hs-ink); filter: drop-shadow(0 calc(var(--hs-u) * 0.5) calc(var(--hs-u) * 1) rgba(0,0,0,0.8));
  animation: ls-in 0.3s cubic-bezier(.2,1.4,.4,1); pointer-events: none; }
@keyframes ls-in { from { opacity: 0; transform: scale(0.9); } to { opacity: 1; transform: none; } }
.ls-box .pic { position: relative; flex: none; width: calc(var(--hs-u) * 5.6); height: calc(var(--hs-u) * 6); display: flex; align-items: center; justify-content: center; gap: calc(var(--hs-u) * 0.3); }
.ls-box .tx { font-size: calc(var(--hs-u) * 1.55); line-height: 1.3; font-weight: 600; color: #2a1405; }
.ls-box .keys { margin-top: calc(var(--hs-u) * 0.5); font-size: calc(var(--hs-u) * 1.0); color: #5a3510; }
.ls-box .keys .mg-kbd { color: #fff4d6; }
.ls-box .kick { font-size: calc(var(--hs-u) * 0.8); letter-spacing: 0.3em; text-transform: uppercase; color: #7a4a18; margin-bottom: calc(var(--hs-u) * 0.2); }
.ls-box.good .tx { color: #2f6a1a; }
.ls-box.good .pic { animation: ls-pop 0.35s cubic-bezier(.2,1.8,.4,1); }
@keyframes ls-pop { from { transform: scale(1.4); } to { transform: none; } }
.ls-box .tip { position: absolute; top: 50%; width: 0; height: 0; margin-top: calc(var(--hs-u) * -1); border: calc(var(--hs-u) * 1) solid transparent; }
.ls-box.r .tip { left: calc(var(--hs-u) * -1.7); border-right-color: #c9a24a; }
.ls-box.l .tip { right: calc(var(--hs-u) * -1.7); border-left-color: #c9a24a; }
.ls-mouse { width: calc(var(--hs-u) * 3.6); height: calc(var(--hs-u) * 5); overflow: visible; }
.ls-mouse .body { fill: #2a1c12; stroke: #c9a24a; stroke-width: 2.2; }
.ls-mouse .seam { stroke: #c9a24a; stroke-width: 1.6; fill: none; }
.ls-mouse .btn { fill: #3a2a1a; stroke: #c9a24a; stroke-width: 1.4; }
.ls-mouse .btn.lit { fill: #ffcf6a; animation: ls-lit 0.9s ease-in-out infinite alternate; filter: drop-shadow(0 0 3px #ffb040); }
@keyframes ls-lit { from { fill: #b8862a; } to { fill: #fff1b0; } }
.ls-box .tap { position: absolute; left: 30%; top: 6%; width: calc(var(--hs-u) * 1.4); height: calc(var(--hs-u) * 1.4); border-radius: 50%; border: 2px solid #ffcf6a; animation: ls-tap 0.9s ease-out infinite; }
.ls-box .tap.r { left: 52%; }
@keyframes ls-tap { from { transform: scale(0.4); opacity: 1; } to { transform: scale(1.6); opacity: 0; } }
.ls-box .holdbar { position: absolute; bottom: 0; left: 15%; right: 15%; height: calc(var(--hs-u) * 0.45); background: #2a1c12; border: 1px solid #c9a24a; }
.ls-box .holdbar u { position: absolute; left: 0; top: 0; bottom: 0; background: #ffcf6a; animation: ls-hold 1.4s ease-in-out infinite; }
@keyframes ls-hold { 0% { width: 0; } 70%, 100% { width: 100%; } }
.ls-box .ar { position: absolute; color: #8a4a10; font-style: normal; font-size: calc(var(--hs-u) * 1.3); text-shadow: 0 0 4px #ffcf6a; }
.ls-box .ar.ax { left: -10%; right: -10%; top: 58%; display: flex; justify-content: space-between; animation: ls-ax 1s ease-in-out infinite alternate; }
.ls-box .ar.ay { top: -6%; bottom: -6%; right: -4%; display: flex; flex-direction: column; justify-content: space-between; animation: ls-ay 1s ease-in-out infinite alternate; }
.ls-box .ar.ac { right: -12%; top: 30%; font-size: calc(var(--hs-u) * 2.6); animation: ls-spin 1.6s linear infinite; }
.ls-box .ar.ad { right: -14%; top: 30%; font-size: calc(var(--hs-u) * 2.2); animation: ls-ax 0.8s ease-in-out infinite alternate; }
@keyframes ls-ax { from { transform: translateX(-12%); } to { transform: translateX(12%); } }
@keyframes ls-ay { from { transform: translateY(-8%); } to { transform: translateY(8%); } }
@keyframes ls-spin { to { transform: rotate(360deg); } }
.ls-box .cap { display: inline-flex; align-items: center; justify-content: center; width: calc(var(--hs-u) * 2.4); height: calc(var(--hs-u) * 2.4); border: 2px solid #c9a24a; border-radius: 4px;
  background: linear-gradient(180deg, #3a2a1a, #1a110a); color: #fff1c4; font-size: calc(var(--hs-u) * 1.2); font-weight: 700; box-shadow: 0 3px 0 #0a0603; animation: ls-key 0.9s ease-in-out infinite alternate; }
.ls-box .cap + .cap { animation-delay: 0.45s; }
@keyframes ls-key { from { transform: translateY(0); } to { transform: translateY(2px); box-shadow: 0 1px 0 #0a0603; background: #8a5a1a; } }
.ls-turn { position: absolute; left: 50%; top: 40%; transform: translate(-50%, -50%); font-size: calc(var(--hs-u) * 4); font-weight: 700; letter-spacing: 0.12em; font-variant: small-caps;
  color: #ffe9a0; text-shadow: 0 0 calc(var(--hs-u) * 1) rgba(255,190,60,0.9), 0 3px 0 #4a2a00; animation: mg-punch 1.2s cubic-bezier(.2,1.6,.4,1) forwards; white-space: nowrap; pointer-events: none; }
.ls-turn small { display: block; text-align: center; font-size: 0.32em; letter-spacing: 0.3em; color: #f3d98a; }
`;
let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  kitLayer();
  const st = document.createElement('style');
  st.textContent = CSS.replace('${U}', `${import.meta.env.BASE_URL}ui/panel_parchment.png`);
  document.head.appendChild(st);
}

// ---- predicates: does this player input satisfy the stop? ----
function makeNeed(need) {
  const s = { done: false, mx: 0, my: 0, path: 0, downAt: -1, stepX: 0, lastDir: 0 };
  const now = () => performance.now() / 1000;
  s.feed = (kind, info) => {
    const d = info?.dir;
    if (kind === 'move') { s.mx += Math.abs(info.dx); s.my += Math.abs(info.dy); s.path += Math.hypot(info.dx, info.dy); }
    if (kind === 'primary') s.downAt = now();
    if (kind === 'primaryUp') { if (need === 'hold' && s.downAt > 0 && now() - s.downAt > 0.3) s.done = true; s.downAt = -1; }
    switch (need) {
      case 'primary': case 'secondary': if (kind === need) s.done = true; break;
      case 'either': if (kind === 'primary' || kind === 'secondary') s.done = true; break;
      case 'axisX': if (s.mx > 40 || (kind === 'step' && d[0])) s.done = true; break;
      case 'axisY': if (s.my > 30 || (kind === 'step' && d[1])) s.done = true; break;
      case 'axis': if (s.mx + s.my > 40 || kind === 'step') s.done = true; break;
      case 'step': if (kind === 'step') s.done = true; break;
      case 'release': if (kind === 'primaryUp') s.done = true; break;
      case 'draw': if (s.downAt > 0 && (s.path > 60 || kind === 'step')) s.done = true; break;
      case 'circle': if (s.path > 260) s.done = true; if (kind === 'step' && d[0] && d[0] !== s.lastDir) { s.stepX++; s.lastDir = d[0]; if (s.stepX >= 3) s.done = true; } break;
      default: break;
    }
  };
  s.tick = () => { if ((need === 'hold' || need === 'draw') && s.downAt > 0 && now() - s.downAt > 0.6) s.done = true; };
  return s;
}

// the bot does what the prompt asks, through real DOM events (tests the whole input path)
async function botPerform(need) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const md = (b, type = 'mousedown') => dispatchEvent(new MouseEvent(type, { button: b, bubbles: true }));
  const mv = (dx, dy) => dispatchEvent(new MouseEvent('mousemove', { movementX: dx, movementY: dy, bubbles: true }));
  const key = (code, type) => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  if (need === 'primary' || need === 'either' || need === 'release') { md(0); await wait(60); md(0, 'mouseup'); }
  else if (need === 'secondary') { key('KeyR', 'keydown'); await wait(60); key('KeyR', 'keyup'); } // the R key (RMB is the same input path as LMB)
  else if (need === 'hold') { md(0); await wait(700); md(0, 'mouseup'); }
  else if (need === 'step') { key('KeyD', 'keydown'); await wait(60); key('KeyD', 'keyup'); }
  else if (need === 'draw') { md(0); for (let i = 0; i < 8; i++) { mv(12, 4); await wait(30); } await wait(200); md(0, 'mouseup'); }
  else if (need === 'circle') { for (let i = 0; i < 24; i++) { const a = i * 0.5; mv(Math.round(22 * Math.cos(a)), Math.round(22 * Math.sin(a))); await wait(20); } }
  else { for (let i = 0; i < 6; i++) { mv(need === 'axisY' ? 0 : 14, need === 'axisX' ? 0 : 12); await wait(30); } }
}

const _v = new THREE.Vector3();
function anchorPx(a, camera) {
  if (!a) return null;
  if (a.isVector3) {
    _v.copy(a).project(camera);
    if (_v.z > 1 || Math.abs(_v.x) > 1.2 || Math.abs(_v.y) > 1.2) return null;
    return { x: (_v.x * 0.5 + 0.5) * innerWidth, y: (-_v.y * 0.5 + 0.5) * innerHeight };
  }
  if (a.sel) { const e = document.querySelector(a.sel); if (!e) return null; const r = e.getBoundingClientRect(); if (!r.width) return null; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  if (a.x != null) return { x: a.x * innerWidth, y: a.y * innerHeight };
  return null;
}

// ---- run one lesson; resolves 'done' | 'skipped' | 'cancelled' ----
export function runLesson({ def, shared, params, kit, isBot, token }) {
  css();
  const L = def.lesson, stops = L.stops;
  const clock = heldClock();
  const lp = { ...params, rng: makeRng(((params.seed || 1) ^ 0x5eed) >>> 0), beat: clock, lesson: true };
  const gw = params.workpiece;
  const restore = snapshotWorkpiece(gw);
  const hands = shared.hands, oldTS = hands?.timeSource;
  const ctx = { ...shared, beat: clock, kit, input: mgInput, sfx: kit.sfx, done: () => { finished = true; } };
  let inst = null, finished = false, si = 0, stop = null, need = null, count = 0, t0 = 0, lastEvent = 0;
  let box = null, ring = null, goodAt = -1, skipDown = -1, result = null, heldPrev = null, doneAt = -1;
  const banner = el('ls-banner', '<div class="hs-plate skip"><b class="lt">Lesson</b>Hold Tab to skip<u></u></div>');
  banner.dataset.zone = 'bottom-left';
  const skipFill = banner.querySelector('.skip u');
  for (const ev of ['mousedown', 'pointerdown']) banner.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'mousedown') result = result || 'skipped'; });
  const lt = () => clock.now() - t0;

  tb.clock = clock; tb.toReal = (t) => t + clock.H;
  if (hands) hands.timeSource = () => clock.now();
  lessonCfg.active = { def, get stop() { return si; }, get frozen() { return clock.frozen; } };

  const duck = (on) => {
    try { const G = audio.graph, c = audio.ctx; if (!G || !c) return; for (const n of [G.duckDry.gain, G.duckRev.gain]) { n.cancelScheduledValues(c.currentTime); n.setTargetAtTime(on ? 0.55 : 1, c.currentTime, on ? 0.12 : 0.3); } } catch { /* no audio yet */ }
  };
  const showStop = () => {
    const pic = (PICS[stop.pic] || PICS.click)();
    box = el('ls-box r', `<i class="tip"></i><div class="pic">${pic}</div><div><div class="kick">Step ${si + 1} of ${stops.length}</div><div class="tx">${stop.text}</div><div class="keys">${altKeys(stop.need)}</div></div>`);
    box.dataset.zone = 'lesson';
    shownAt = 0;
    ring = el('ls-ring', '');
    place();
    lessonCfg.onStop?.(def.step || def.id, si);
  };
  // Phase 8: the prompt sits BESIDE the thing it talks about, never on it: the area to keep clear is
  // the anchor plus the workpiece on screen (its centre line, padded) or, for a HUD anchor, the whole HUD
  // panel. Candidates: the side away from the screen edge, the other side, above, below; the first that
  // stays clear wins (else the least overlap). A HUD anchor that is not on screen yet (the quench choice
  // panel) keeps the prompt hidden until it appears (fallback after 2.5 s: centred).
  let shownAt = 0;
  const place = () => {
    if (!box) return;
    let a = null, at = null;
    try { at = stop.at === 'inst' ? inst?.lessonAnchor?.(si) : typeof stop.at === 'function' ? stop.at(lp, ctx) : stop.at; a = anchorPx(at, shared.camera); } catch { a = null; }
    const W = innerWidth, Hh = innerHeight, r = box.getBoundingClientRect(), gap = Math.max(26, W * 0.022);
    if (!shownAt) shownAt = performance.now();
    if (!a && at?.sel && performance.now() - shownAt < 2500) { box.style.visibility = 'hidden'; ring.style.display = 'none'; return; }
    box.style.visibility = '';
    if (!a) a = { x: W * 0.5, y: Hh * 0.45, none: true };
    ring.style.display = a.none ? 'none' : '';
    ring.style.left = `${a.x}px`; ring.style.top = `${a.y}px`;
    const R = { left: a.x, right: a.x, top: a.y, bottom: a.y };
    const grow = (x, y) => { R.left = Math.min(R.left, x); R.right = Math.max(R.right, x); R.top = Math.min(R.top, y); R.bottom = Math.max(R.bottom, y); };
    if (!a.none) {
      if (at?.sel) { const e = document.querySelector(at.sel)?.getBoundingClientRect(); if (e?.width) { grow(e.left, e.top); grow(e.right, e.bottom); } }
      const v = gw?.visual;
      if (v?.group?.visible && v.pointAt) for (let i = 0; i <= 8; i++) { const q = anchorPx(v.pointAt(i / 8, new THREE.Vector3()), shared.camera); if (q) grow(q.x, q.y); }
      const pad = Hh * 0.035; R.left -= pad; R.right += pad; R.top -= pad; R.bottom += pad;
    }
    const clampX = (x) => Math.max(10, Math.min(W - r.width - 10, x)), clampY = (y) => Math.max(W * 0.06, Math.min(Hh - r.height - W * 0.06, y));
    const rightFirst = a.x + gap + r.width < W - 10 && (a.x < W * 0.62 || a.x - gap - r.width < 10);
    const side = (dir) => ({ x: clampX(dir > 0 ? R.right + gap : R.left - gap - r.width), y: clampY(a.y - r.height / 2), cls: dir > 0 ? 'r' : 'l' });
    const vert = (dir) => ({ x: clampX(a.x - r.width / 2), y: clampY(dir < 0 ? R.top - gap * 0.6 - r.height : R.bottom + gap * 0.6), cls: '' });
    const cands = a.none ? [{ x: clampX(a.x - r.width / 2), y: clampY(a.y - r.height / 2), cls: '' }] : [side(rightFirst ? 1 : -1), side(rightFirst ? -1 : 1), vert(-1), vert(1)];
    const over = (c) => Math.max(0, Math.min(R.right, c.x + r.width) - Math.max(R.left, c.x)) * Math.max(0, Math.min(R.bottom, c.y + r.height) - Math.max(R.top, c.y));
    let best = cands[0], bo = Infinity;
    for (const c of cands) { const o = over(c); if (o < bo - 1) { best = c; bo = o; } if (o === 0) break; }
    box.style.left = `${best.x}px`; box.style.top = `${best.y}px`;
    box.classList.toggle('r', best.cls === 'r'); box.classList.toggle('l', best.cls === 'l');
  };
  const trigger = () => {
    if (stop.state !== 'armed') return;
    stop.state = 'wait';
    clock.freeze();
    if (gw) { heldPrev = gw.held; gw.held = true; }
    duck(true);
    need = makeNeed(stop.need);
    showStop();
    if (isBot) setTimeout(() => { if (stop?.state === 'wait') botPerform(stop.need); }, lessonCfg.botWait * 1000);
  };
  const good = () => {
    stop.state = 'good'; goodAt = performance.now();
    box.classList.add('good'); box.querySelector('.tx').textContent = stop.good || 'Good!';
    box.querySelector('.keys').innerHTML = '';
    kit.sfx('judge-good');
  };
  const next = () => {
    box?.remove(); ring?.remove(); box = ring = null;
    if (gw && heldPrev != null) gw.held = heldPrev;
    duck(false);
    clock.resume();
    si++; lastEvent = lt();
    stop = stops[si] ? { ...stops[si], state: 'armed' } : null; count = 0;
    if (!stop) doneAt = lt();
  };
  mgInput.capture = (kind, info) => {
    if (kind === 'key' && (info.code === 'Tab' || info.code === 'Escape')) { if (skipDown < 0) skipDown = performance.now(); return; }
    if (kind === 'keyUp' && (info.code === 'Tab' || info.code === 'Escape')) { skipDown = -1; return; }
    if (stop?.state === 'wait' && need) { need.feed(kind, info); if (need.done) good(); }
  };
  mgInput.gate = (pend) => {
    if (!stop || stop.state !== 'armed' || stop.on === 'axis' || stop.on === 'time') return true;
    const hit = stop.on === 'press' ? pend.kind === 'primary' || pend.kind === 'secondary' : pend.kind === stop.on;
    if (!hit || lt() < (stop.after || 0)) return true;
    if (++count < (stop.nth || 1)) return true;
    trigger(); return false;
  };
  mgInput.onBot = () => { if (stop?.state === 'armed' && stop.on === 'axis' && lt() >= (stop.after || 0)) trigger(); };

  return new Promise((resolve) => {
    const finish = async (how) => {
      engine.removeSystem('mg-lesson');
      box?.remove(); ring?.remove(); banner.remove();
      duck(false);
      try { inst?.dispose?.(); } catch (e) { console.error('[lesson] dispose threw', e); }
      inst = null;
      mgInput.capture = mgInput.gate = mgInput.onBot = null;
      mgInput.begin();   // drops the demo bot's queued presses and analog input: the real attempt starts clean
      tb.reset();
      if (hands) hands.timeSource = oldTS;
      if (gw && heldPrev != null && stop?.state === 'wait') gw.held = heldPrev;
      restore();
      if (how !== 'cancelled' && !token.cancelled) {
        const t = el('ls-turn', `Your turn<small>${how === 'skipped' ? 'lesson skipped' : 'this one counts'}</small>`);
        await new Promise((r) => setTimeout(r, isBot ? 300 : 1150));
        t.remove();
      }
      lessonCfg.active = null;
      resolve(how);
    };
    try {
      t0 = clock.now();
      inst = def.create(ctx);
      inst.start(lp);
      inst.autoplay?.(L.skill ?? 0.97);
    } catch (e) { console.error('[lesson] start failed', e); finish('skipped'); return; }
    stop = { ...stops[0], state: 'armed' };
    engine.addSystem('mg-lesson', (dt, t) => {
      if (token.cancelled) { finish('cancelled'); return; }
      if (result) { finish(result); return; }
      if (skipDown > 0) {
        const k = (performance.now() - skipDown) / 500;
        skipFill.style.width = `${Math.min(100, k * 100)}%`;
        if (k >= 1) { finish('skipped'); return; }
      } else skipFill.style.width = '0';
      clock.tick();
      if (stop?.state === 'wait') { need.tick(); if (need.done) good(); }
      if (stop?.state === 'good' && performance.now() - goodAt > 550) next();
      if (box) place();
      if (clock.frozen) return;
      if (stop?.state === 'armed' && stop.on === 'time' && lt() >= (stop.after || 0)) { trigger(); return; }
      if (inst && !finished) {
        mgInput.frame();
        try { const r = inst.update(dt, t); if (r) finished = true; } catch (e) { console.error('[lesson] update threw', e); finished = true; }
        mgInput.endFrame();
      }
      const lesT = lt();
      if (finished && !clock.frozen) { finish('done'); return; }
      if (!stop && lesT - doneAt > (L.tail ?? 1.2)) { finish('done'); return; }
      if (stop?.state === 'armed' && lesT - lastEvent > (L.maxWait ?? 25)) { finish('done'); }  // the demo never reached this stop
    }, 200);
  });
}

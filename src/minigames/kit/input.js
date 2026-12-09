// mg.input: the ONE input abstraction for minigames (humans and the autoplay bot feed the same thing).
//   primary   left mouse or Space        { down, pressed, released, t }   (t = beat-clock time of the last press)
//   secondary right mouse or R           same fields (F is the fps counter everywhere)
//   axis      { x, y }: held keys A/D, W/S (and arrows) as -1..1, plus the bot's setAxis()
//             { dx, dy }: mouse movement this frame in "screen widths" (pointer lock)
//   stepX/stepY  -1/0/1 on the frame A/D or W/S (arrows) is pressed (menus, choices)
//   hold      = primary.down
//   on('primary'|'primaryUp'|'secondary'|'secondaryUp'|'step', fn({ t, dir })) -> off   exact-time events
//   inject(kind, { at })  the bot schedules a press/release at beat time `at`; delivered when the clock
//             reaches it, with t = at exactly (deterministic judgements)
//   setAxis(x, y), moveMouse(dx, dy)   bot analog input
//   prompt(kind) -> HTML key glyphs ('primary' | 'secondary' | 'axis' | 'axisX' | 'axisY' | 'esc'), always
//             matching the bindings above
// Active only while a minigame runs (the runner calls begin()/end() and frame() each frame).
// Lesson hooks (kit/lesson.js): `capture` = fn(kind, info) receives the player's own inputs instead of
// the minigame (kinds primary, primaryUp, secondary, secondaryUp, step, key, keyUp, move); `gate` =
// fn(pending) -> false holds a bot injection back (the lesson freezes on it); `onBot` = fn(kind, a, b)
// sees the bot's analog input (setAxis / moveMouse). Times come from kit/timebase.js (the beat clock,
// or the lesson's held copy of it).
import { prefs } from '../../core/prefs.js';
import { tb } from './timebase.js';

const BIND = {
  primary: { keys: ['Space'], mouse: 0, glyph: ['LMB', 'Space'] },
  secondary: { keys: ['KeyR'], mouse: 2, glyph: ['RMB', 'R'] },
};
const AXIS_KEYS = { KeyA: [-1, 0], KeyD: [1, 0], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, 1], KeyS: [0, -1], ArrowUp: [0, 1], ArrowDown: [0, -1] };

const held = new Set();
const listeners = new Map();
let pending = [];          // bot injections, sorted by `at`
let mdx = 0, mdy = 0;      // mouse accumulators
let botAxis = null;
let installed = false;

const btn = () => ({ down: false, pressed: false, released: false, t: -1 });
export const mgInput = {
  active: false,
  primary: btn(), secondary: btn(),
  axis: { x: 0, y: 0, dx: 0, dy: 0 },
  stepX: 0, stepY: 0,
  get hold() { return this.primary.down; },
  on(kind, fn) {
    if (!listeners.has(kind)) listeners.set(kind, new Set());
    listeners.get(kind).add(fn);
    return () => listeners.get(kind)?.delete(fn);
  },
  capture: null, gate: null, onBot: null,
  inject(kind, { at = tb.clock.now(), dir = 0 } = {}) {
    pending.push({ kind, at, dir });
    pending.sort((a, b) => a.at - b.at);
  },
  setAxis(x = 0, y = 0) { botAxis = { x, y }; if (x || y) this.onBot?.('axis', x, y); },
  moveMouse(dx = 0, dy = 0) { mdx += dx; mdy += dy; if (dx || dy) this.onBot?.('mouse', dx, dy); },
  prompt(kind) {
    const k = (a) => a.map((g) => `<span class="mg-kbd">${g}</span>`).join('<span class="mg-or">or</span>');
    if (kind === 'primary' || kind === 'secondary') return k(BIND[kind].glyph);
    if (kind === 'axis') return `<span class="mg-kbd">Mouse</span><span class="mg-or">or</span><span class="mg-kbd">W</span><span class="mg-kbd">A</span><span class="mg-kbd">S</span><span class="mg-kbd">D</span>`;
    if (kind === 'axisX') return `<span class="mg-kbd">Mouse</span><span class="mg-or">or</span><span class="mg-kbd">A</span><span class="mg-kbd">D</span>`;
    if (kind === 'axisY') return `<span class="mg-kbd">Mouse</span><span class="mg-or">or</span><span class="mg-kbd">W</span><span class="mg-kbd">S</span>`;
    if (kind === 'esc') return '<span class="mg-kbd">Esc</span>';
    // gestures (kit/gesture.js): draw = hold primary + move the mouse (or W/A/S/D); circle = circle the mouse (or alternate A/D)
    if (kind === 'draw') return `${k(BIND.primary.glyph.slice(0, 1))}<span class="mg-or">+</span><span class="mg-kbd">Mouse</span>`;
    if (kind === 'circle') return `<span class="mg-kbd">Circle the mouse</span><span class="mg-or">or</span><span class="mg-kbd">A</span><span class="mg-kbd">D</span>`;
    return '';
  },
  // runner hooks
  begin() { install(); this.active = true; reset(); },
  end() { this.active = false; this.capture = this.gate = this.onBot = null; reset(); for (const s of listeners.values()) s.clear(); listeners.clear(); },
  frame() {
    if (!this.active) return;
    const now = tb.clock.now();
    while (pending.length && pending[0].at <= now) {
      if (this.gate && this.gate(pending[0]) === false) break;
      const p = pending.shift(); fire(p.kind, p.at, p.dir);
    }
    let x = 0, y = 0;
    for (const c of held) { const a = AXIS_KEYS[c]; if (a) { x += a[0]; y += a[1]; } }
    if (botAxis) { x += botAxis.x; y += botAxis.y; }
    this.axis.x = Math.max(-1, Math.min(1, x)); this.axis.y = Math.max(-1, Math.min(1, y));
    this.axis.dx = mdx; this.axis.dy = mdy; mdx = 0; mdy = 0;
  },
  // called after the minigame update: clear one-frame flags
  endFrame() { for (const b of [this.primary, this.secondary]) { b.pressed = false; b.released = false; } this.stepX = 0; this.stepY = 0; },
};

function reset() {
  pending = []; botAxis = null; mdx = mdy = 0; held.clear();
  mgInput.primary = btn(); mgInput.secondary = btn();
  Object.assign(mgInput.axis, { x: 0, y: 0, dx: 0, dy: 0 }); mgInput.stepX = mgInput.stepY = 0;
}

function emit(kind, payload) { for (const fn of [...(listeners.get(kind) || [])]) fn(payload); }

function fire(kind, t, dir = 0) {
  if (kind === 'primary' || kind === 'secondary') {
    const b = mgInput[kind]; if (b.down) return;
    b.down = true; b.pressed = true; b.t = t; emit(kind, { t });
  } else if (kind === 'primaryUp' || kind === 'secondaryUp') {
    const b = mgInput[kind.replace('Up', '')]; if (!b.down) return;
    b.down = false; b.released = true; emit(kind, { t });
  } else if (kind === 'step') {
    const [x, y] = dir; mgInput.stepX = x; mgInput.stepY = y; emit('step', { t, dir });
  }
}

// the player's own input while a lesson holds the controls: report it, do not play it
function capture(e, up = false) {
  const c = mgInput.capture;
  for (const k of ['primary', 'secondary']) if (BIND[k].keys.includes(e.code)) c(up ? k + 'Up' : k, {});
  const a = AXIS_KEYS[e.code];
  if (a && !up) c('step', { dir: a });
  c(up ? 'keyUp' : 'key', { code: e.code });
}

function install() {
  if (installed) return;
  installed = true;
  addEventListener('keydown', (e) => {
    if (!mgInput.active || e.repeat) return;
    if (mgInput.capture) { capture(e); return; }
    held.add(e.code);
    const t = tb.clock.inputTime(e.timeStamp);
    for (const k of ['primary', 'secondary']) if (BIND[k].keys.includes(e.code)) fire(k, t);
    const a = AXIS_KEYS[e.code]; if (a) fire('step', t, a);
  });
  addEventListener('keyup', (e) => {
    held.delete(e.code);
    if (!mgInput.active) return;
    if (mgInput.capture) { capture(e, true); return; }
    const t = tb.clock.inputTime(e.timeStamp);
    for (const k of ['primary', 'secondary']) if (BIND[k].keys.includes(e.code)) fire(k + 'Up', t);
  });
  addEventListener('mousedown', (e) => {
    if (!mgInput.active) return;
    if (mgInput.capture) { for (const k of ['primary', 'secondary']) if (BIND[k].mouse === e.button) mgInput.capture(k, {}); return; }
    const t = tb.clock.inputTime(e.timeStamp);
    for (const k of ['primary', 'secondary']) if (BIND[k].mouse === e.button) fire(k, t);
  });
  addEventListener('mouseup', (e) => {
    if (!mgInput.active) return;
    if (mgInput.capture) { for (const k of ['primary', 'secondary']) if (BIND[k].mouse === e.button) mgInput.capture(k + 'Up', {}); return; }
    const t = tb.clock.inputTime(e.timeStamp);
    for (const k of ['primary', 'secondary']) if (BIND[k].mouse === e.button) fire(k + 'Up', t);
  });
  addEventListener('contextmenu', (e) => { if (mgInput.active) e.preventDefault(); });
  addEventListener('mousemove', (e) => {
    if (!mgInput.active) return;
    if (mgInput.capture) { mgInput.capture('move', { dx: e.movementX || 0, dy: e.movementY || 0 }); return; }
    if (!document.pointerLockElement) return;
    const k = prefs.get('mouse'); // mouse speed pref (settings panel), applied per event
    mdx += (e.movementX * k) / Math.max(1, innerWidth); mdy += (e.movementY * k) / Math.max(1, innerHeight);
  });
  addEventListener('blur', () => held.clear());
}

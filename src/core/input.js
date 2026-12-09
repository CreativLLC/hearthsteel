// Keyboard + mouse state, pointer lock, and key bindings.
// Read held keys with input.down('KeyW'). Listen to presses on the bus: 'input:key' { code }.
// Mouse look deltas accumulate in input.look and are consumed by the player each frame.
import { events } from './events.js';

const held = new Set();
let canvas = null;

export const input = {
  look: { dx: 0, dy: 0 },
  locked: false,
  enabled: true,
  down: (code) => held.has(code),
  init(el) {
    canvas = el;
    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      if (isTyping(e)) return;
      held.add(e.code);
      events.emit('input:key', { code: e.code, shift: e.shiftKey, ctrl: e.ctrlKey });
      if (e.code === 'Escape') events.emit('ui:escape');
      if (['F2', 'Tab', 'Space'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => held.delete(e.code));
    addEventListener('blur', () => held.clear());
    canvas.addEventListener('click', () => { if (input.enabled && !input.locked) input.lock(); });
    document.addEventListener('pointerlockchange', () => {
      input.locked = document.pointerLockElement === canvas;
      events.emit('input:lock', input.locked);
      if (!input.locked) held.clear();
    });
    addEventListener('mousemove', (e) => {
      if (!input.locked) return;
      input.look.dx += e.movementX;
      input.look.dy += e.movementY;
    });
    addEventListener('mousedown', (e) => events.emit('input:mouse', { button: e.button, down: true }));
    addEventListener('mouseup', (e) => events.emit('input:mouse', { button: e.button, down: false }));
  },
  // Raw mouse: unadjustedMovement turns off OS pointer acceleration (Chromium). Firefox and older
  // browsers throw or reject on the option, so fall back to the plain request.
  lock() {
    if (!canvas?.requestPointerLock) return;
    const plain = () => { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* ignore */ } };
    try {
      const p = canvas.requestPointerLock({ unadjustedMovement: true });
      if (p?.catch) p.catch((e) => { if (e?.name !== 'SecurityError') plain(); });
    } catch { plain(); }
  },
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); },
  consumeLook() { const l = { ...input.look }; input.look.dx = 0; input.look.dy = 0; return l; },
  // Test hook support: simulate a held key.
  setKey(code, isDown) {
    if (isDown) { held.add(code); events.emit('input:key', { code }); } else held.delete(code);
  },
};

function isTyping(e) {
  const t = e.target;
  return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}

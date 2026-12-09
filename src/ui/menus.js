// Menu stack (Phase 8). Full-screen menus (title, pause, settings, controls, notes, credits) register
// here; one shows at a time and Back returns to the one below. While any menu is open the game input is
// off and the night is paused (flowTick checks menus.depth()). Opening the first menu from explore
// switches the fsm to 'menu'; closing the last one switches back.
//   menus.register(id, { show(data), hide() })   menus.open(id, data)   menus.back()   menus.clear()
//   menus.hideTop() / showTop(): another screen (the saves screen) covers the top menu for a while.
//   menus.flags: { photo, dev } set by photo mode and the dev menu (Esc routing in panels/pause.js).
import { events } from '../core/events.js';
import { input } from '../core/input.js';
import { url } from '../core/url.js';
import { state } from '../game/state.js';
import { fsm } from '../game/fsm.js';

const reg = {};
const stack = [];
let entered = false;

export const menus = {
  flags: { photo: false, dev: false },
  register(id, api) { reg[id] = api; },
  top: () => stack[stack.length - 1] || null,
  depth: () => stack.length,
  has: (id) => stack.includes(id),
  open(id, data) {
    const t = menus.top();
    if (t === id) return;
    if (t) reg[t]?.hide();
    if (!stack.length) enter();
    stack.push(id);
    reg[id]?.show(data);
    events.emit('sfx', { name: 'page-turn' });
    events.emit('menu:open', { id });
  },
  back() {
    const t = stack.pop();
    if (t) reg[t]?.hide();
    const n = menus.top();
    if (n) reg[n]?.show(); else leave();
    events.emit('menu:back', { id: t });
  },
  hideTop() { const t = menus.top(); if (t) reg[t]?.hide(); },
  showTop() { const t = menus.top(); if (t) reg[t]?.show(); },
  clear() { while (stack.length) reg[stack.pop()]?.hide(); leave(); },
};

function enter() {
  input.unlock();
  input.enabled = false;
  if (state.mode === 'explore') { fsm.go('menu'); entered = true; }
}
function leave() {
  if (entered && state.mode === 'menu') fsm.go('explore');
  entered = false;
  if (!url.shot) input.enabled = true;
  events.emit('menu:closed');
}

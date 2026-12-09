// Top-level mode machine: loading -> explore <-> station / menu; shot is a frozen mode.
// fsm.go(mode, data) runs exit/enter hooks and emits 'game:mode' { from, to, data }.
import { events } from '../core/events.js';
import { state } from './state.js';

const ALLOWED = {
  loading: ['explore', 'shot', 'menu'],
  explore: ['station', 'menu', 'shot'],
  station: ['explore', 'menu', 'station'],
  menu: ['explore', 'station'],
  shot: ['shot'],
};
const hooks = {};

export const fsm = {
  get mode() { return state.mode; },
  on(mode, { enter, exit } = {}) { hooks[mode] = { enter, exit }; },
  can(to) { return ALLOWED[state.mode]?.includes(to); },
  go(to, data) {
    const from = state.mode;
    if (from === to && to !== 'station') return true;
    if (!fsm.can(to)) { console.warn(`[fsm] blocked ${from} -> ${to}`); return false; }
    hooks[from]?.exit?.(to, data);
    state.mode = to;
    hooks[to]?.enter?.(from, data);
    events.emit('game:mode', { from, to, data });
    return true;
  },
};

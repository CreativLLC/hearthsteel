// Client speech: shows a line in the dialogue panel (ui/panels/dialogue.js), drives the speaker's talk
// animation (head bob per word, hand gestures), a soft tick per word, and waits for primary / E.
//   await say(clientId, text, { actor, auto, block, ms })
//     block (default true): resolves when the player advances (first press finishes the typing).
//     block false: shows the line for `ms` and resolves; no input needed (waiting lines, reactions).
//     auto (bots): resolves shortly after the line is typed.
// Needs mgInput to be active for the primary key (the order flow and minigames already are); E always works.
//   pickLine(clientId, kind, seed)  one of the client's lines (greet, wait, handover, delighted...)
import { events } from '../core/events.js';
import { mgInput } from '../minigames/kit/input.js';
import { ui } from '../ui/ui.js';
import { CLIENTS } from '../game/data/index.js';

let key = 0;
let speaking = null;

export function pickLine(clientId, kind, seed = 0) {
  const L = CLIENTS[clientId]?.lines?.[kind];
  if (!L?.length) return '';
  return L[Math.abs(Math.floor(seed)) % L.length];
}

export function say(clientId, text, { actor = null, auto = false, block = true, ms = 3200, instant = false } = {}) {
  const c = CLIENTS[clientId];
  if (!c || !text) return Promise.resolve();
  const k = ++key;
  const offs = [];
  if (speaking) speaking.cancel();
  return new Promise((resolve) => {
    let typed = false, done = false, timer = null;
    const finish = () => {
      if (done) return; done = true;
      offs.forEach((f) => f()); clearTimeout(timer);
      if (actor) actor.talking = false;
      if (speaking?.k === k) speaking = null;
      ui.set({ dialogue: null });
      resolve();
    };
    speaking = { k, cancel: finish };
    if (actor) actor.talking = true;
    offs.push(events.on('dialogue:word', ({ i }) => {
      actor?.wordPulse();
      if (i % 2 === 1) events.emit('sfx', { name: 'ui-tick', intensity: 0.35, pitch: 0.9 + ((i * 37) % 10) / 40 });
    }));
    offs.push(events.on('dialogue:typed', ({ key: kk }) => {
      if (kk !== k) return;
      typed = true;
      if (actor) actor.talking = false;
      if (auto) timer = setTimeout(finish, 250);
      else if (!block) timer = setTimeout(finish, ms);
    }));
    const advance = () => { if (!typed) events.emit('dialogue:skip'); else if (block) finish(); };
    if (block && !auto) {
      offs.push(mgInput.on('primary', advance));
      offs.push(events.on('input:key', ({ code }) => { if (code === 'KeyE') advance(); }));
      offs.push(events.on('ui:accept', advance));
    }
    ui.set({ dialogue: { key: k, id: clientId, name: c.name, tier: c.tier, portrait: c.portrait, text, instant, hint: block ? undefined : '' } });
  });
}

export function hush() { speaking?.cancel(); }

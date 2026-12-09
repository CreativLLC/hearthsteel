// Short messages (client arrived, "Too cold: reheat at the forge", saved...). events.emit('ui:toast', { text, ms }).
// Pop-ups QUEUE, they never stack: one toast at a time; it waits while a station view, the dialogue, the
// order card or the pay screen is up (they own the screen; ui/layout.js), and a queued message older than
// STALE seconds is dropped (it no longer tells the player what to do). Its clock only runs while shown.
const CSS = `
.hs-toasts { position: absolute; left: 50%; bottom: 24%; transform: translate(-50%, calc(-1 * var(--lift, 0px))); display: flex; flex-direction: column-reverse; align-items: center; gap: calc(var(--hs-u) * 0.5); }
.hs-toast { font-size: calc(var(--hs-u) * 1.15); transition: opacity 0.4s, transform 0.4s; animation: hs-toast-in 0.3s ease-out; }
.hs-toast.out { opacity: 0; transform: translateY(-30%); }
@keyframes hs-toast-in { from { opacity: 0; transform: translateY(40%); } to { opacity: 1; transform: none; } }
`;
const STALE = 9;
let box = null, cur = null, left = 0;
const queue = [];

export default {
  id: 'toast',
  mount(root, { events }) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    box = document.createElement('div'); box.className = 'hs-toasts'; root.appendChild(box);
    events.on('ui:toast', ({ text, ms = 2600 }) => {
      if (!text) return;
      if (cur?.text === text) { left = Math.max(left, ms / 1000); return; }
      for (let i = queue.length - 1; i >= 0; i--) if (queue[i].text === text) queue.splice(i, 1);
      queue.push({ text, ms, at: performance.now() });
      if (queue.length > 4) queue.shift();
    });
    events.on('save:written', ({ slot }) => { if (slot === 'auto') events.emit('ui:toast', { text: 'Progress saved', ms: 1800 }); });
  },
  update(dt, { state, ui }) {
    if (!box) return;
    const v = ui.view;
    const busy = state.mode !== 'explore' || v.dialogue || v.orderCard || v.pay;
    if (cur) {
      if (!busy && !box.classList.contains('hs-yield')) left -= dt;   // hidden or waiting: the clock stops
      if (left <= 0 || (busy && state.mode === 'station')) {
        const d = cur.el; cur = null; d.classList.add('out'); setTimeout(() => d.remove(), 450);
      }
      return;
    }
    while (queue.length && performance.now() - queue[0].at > STALE * 1000) queue.shift();
    if (busy || !queue.length || box.children.length) return;
    const q = queue.shift();
    const d = document.createElement('div'); d.className = 'hs-plate hs-toast'; d.textContent = q.text; box.appendChild(d);
    cur = { text: q.text, el: d }; left = q.ms / 1000;
  },
};

// Note track driven by the beat clock: notes scroll right-to-left into a hit line.
//   const tr = noteTrack({ notes: [{ beat, kind? 'main'|'alt' }], lookahead: 4 (beats), judge })
//   tr.press(t, kind?) -> judges the nearest open note of that kind (inside 2x window) or returns null
//   tr.update()  each frame: moves notes, auto-misses notes that passed the window
//   tr.done      true when every note is judged;  tr.next(t) -> next open note (bots aim at it)
//   tr.dispose()
import { el } from './style.js';
import { tb } from './timebase.js';
const beat = { get spb() { return tb.clock.spb; }, now: () => tb.clock.now(), timeOf: (n) => tb.clock.timeOf(n), beatAt: (t) => tb.clock.beatAt(t) };

export function noteTrack({ notes, lookahead = 4, judge, lineX = 0.18 }) {
  const root = el('mg-notes', `<div class="line" style="left:${lineX * 100}%"></div>`);
  const items = notes.map((n) => {
    const d = document.createElement('div'); d.className = `n ${n.kind === 'alt' ? 'alt' : ''}`; root.appendChild(d);
    return { ...n, time: beat.timeOf(n.beat), el: d, judged: false };
  });
  const win = () => judge.windowMs / 1000;
  const api = {
    items,
    get done() { return items.every((n) => n.judged); },
    next(t = beat.now()) { return items.find((n) => !n.judged && n.time + win() >= t) || null; },
    press(t, kind) {
      let best = null, bd = Infinity;
      for (const n of items) {
        if (n.judged || (kind && (n.kind || 'main') !== kind)) continue;
        const d = Math.abs(t - n.time);
        if (d < bd) { bd = d; best = n; }
      }
      if (!best || bd > win() * 2) return null;
      best.judged = true;
      const k = judge.hit(t - best.time, t);
      best.el.classList.add(k === 'miss' ? 'missed' : 'hit');
      return { note: best, kind: k };
    },
    update() {
      const now = beat.now();
      for (const n of items) {
        const x = lineX + ((n.time - now) / beat.spb / lookahead) * (1 - lineX);
        n.el.style.left = `${(x * 100).toFixed(2)}%`;
        n.el.style.display = x > 1.05 || x < -0.05 ? 'none' : '';
        if (!n.judged && now > n.time + win()) { n.judged = true; judge.miss(n.time); n.el.classList.add('missed'); }
      }
    },
    dispose() { root.remove(); },
  };
  api.update();
  return api;
}

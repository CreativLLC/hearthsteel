// Loading screen: the painted title art (public/ui/title_art.jpg) slowly settling, the HEARTHSTEEL
// wordmark, a progress bar (driven by 'load:progress', floored by elapsed time so it never stalls at 0)
// and one true smithing tip from the Smith's Notes (ui/tips.js).
import { events } from '../core/events.js';
import { tipFor } from './tips.js';

let el = null, bar = null, pct = null, shown = 0, timer = null;

export const loading = {
  show(root, { tipSeed } = {}) {
    el = document.createElement('div');
    el.className = 'hs-loading';
    el.style.setProperty('--hs-title-art', `url(${import.meta.env.BASE_URL}ui/title_art.jpg)`);
    el.innerHTML = `
      <div class="title">Hearthsteel</div>
      <div class="sub">the forge is warming</div>
      <div class="bar"><i></i></div>
      <div class="pct">0%</div>
      <div class="tip hs-parchment"><b>Smith's note</b>${tipFor(tipSeed)}</div>`;
    root.appendChild(el);
    bar = el.querySelector('.bar > i'); pct = el.querySelector('.pct');
    const t0 = performance.now();
    events.on('load:progress', ({ done, total }) => loading.setProgress(total ? done / total : 0));
    // most of the boot is world building + shader compiles that report no progress: creep toward 90%
    timer = setInterval(() => loading.setProgress(Math.min(0.9, (performance.now() - t0) / 9000)), 200);
  },
  setProgress(f) {
    if (!bar) return;
    const v = Math.max(shown, Math.max(0.03, Math.min(1, f)));
    shown = v;
    bar.style.width = `${Math.round(v * 100)}%`;
    if (pct) pct.textContent = `${Math.round(v * 100)}%`;
  },
  hide({ instant = false } = {}) {
    if (!el) return;
    clearInterval(timer);
    shown = 0.99; loading.setProgress(1);
    if (pct) pct.textContent = '100%';
    if (instant) { el.remove(); el = null; return; }
    el.classList.add('done');
    const node = el; el = null;
    setTimeout(() => node.remove(), 700);
  },
};

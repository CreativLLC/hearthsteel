// UI layout zones: one owner per screen area, priorities instead of one-off fixes.
// Every visible top-level UI box (children of #ui and of the kit layer .mg-layer) is a "panel" with a
// priority from PRIO (first matching class). Rules, applied every frame by ui.js:
//   1. Bottom-centre stack: the dialogue sits lowest; the use prompt and the toasts move up above it
//      (never under it). `--lift` (px) on .hs-prompt / .hs-toasts.
//   2. Minigame running (mode 'station'): its HUD owns the top and the centre; the order tracker shrinks
//      to a slim pill (class `slim`).
//   3. Floating panels (FLOAT: the lesson prompt, the minigame callout, world-pinned choice plates, the
//      heat bar) slide out of fixed panels: the smallest move (CSS `translate`, along the allowed axis)
//      that clears every obstacle and stays on screen.
//   4. Yielders (tracker, toasts, prompt, GOLD/NIGHT counters, gear, minigame key hint, guide marker
//      and arrow, impact label) step aside (visibility hidden, class `hs-yield`) while they touch a
//      visible panel of higher priority, and come back when it is gone. Modal cards (prio >= 100: settings,
//      step cards, order card, pay screen) own the screen: anything they touch steps aside.
//      Toasts also queue (ui/panels/toast.js).
//   overlaps() -> [{ a, b, area }] visible panels that still intersect (test hook __hs.ui.overlaps();
//   tools/playtest.mjs fails on any).
import { state } from '../game/state.js';

const PRIO = [
  ['hs-dev', 130], ['hs-title', 125], ['hs-settings', 120], ['hs-pause', 120], ['hs-controls', 120], ['hs-notes', 120], ['hs-credits', 120], ['hs-saves', 118], ['mg-card', 110], ['hs-shop', 100], ['hs-nightend', 100], ['hs-tierup', 85], ['hs-order', 100], ['hs-pay', 100], ['hs-say', 90], ['ls-box', 88], ['ls-turn', 87],
  ['mg-callout', 80], ['ls-banner', 75], ['mg-hint', 55], ['mg-', 70], ['af-', 70], ['wfx-', 70], ['rv', 70], ['hs-strike', 70], ['hs-heat', 70],
  ['hs-counter', 50], ['hs-prompt', 45], ['hs-toasts', 40], ['hs-track', 30], ['gd-', 20], ['hs-gear', 20],
];
const YIELD = ['hs-track', 'hs-toasts', 'hs-prompt', 'hs-counter', 'hs-gear', 'mg-hint', 'gd-marker', 'gd-arrow', 'wfx-label'];
const FLOAT = { 'ls-box': 'xy', 'mg-callout': 'y', 'mg-choice': 'xy', 'mg-wrap': 'y', 'hs-heat': 'up' };
const MODAL = 100;
const IGNORE = ['ttl-bg', 'hs-photo-help', 'hs-label', 'hs-crosshair', 'hs-fps', 'mg-judge', 'mg-combo', 'mg-float', 'ls-ring', 'hs-loading', 'mg-reveal', 'wfx-dmg', 'mg-layer-bg'];
const CONTAINERS = ['mg-layer'];
const STACK = ['hs-say', 'hs-prompt', 'hs-toasts'];   // bottom-centre, from the bottom up

const has = (el, list) => list.some((c) => el.classList.contains(c));
const prioOf = (el) => { for (const [c, p] of PRIO) for (const k of el.classList) if (k === c || (c.endsWith('-') && k.startsWith(c))) return p; return 60; };
const nameOf = (el) => [...el.classList].find((c) => c !== 'hs-plate' && c !== 'hs-parchment' && c !== 'hs-yield' && c !== 'interactive') || el.tagName.toLowerCase();
const visible = (el) => (el.checkVisibility ? el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : el.offsetParent !== null);
function rectOf(el) {
  const r = el.getBoundingClientRect();
  if (el.classList.contains('hs-toasts')) { // the container is as wide as its widest toast
    let u = null;
    for (const c of el.children) { if (c.classList.contains('out')) continue; const q = c.getBoundingClientRect(); u = u ? { left: Math.min(u.left, q.left), top: Math.min(u.top, q.top), right: Math.max(u.right, q.right), bottom: Math.max(u.bottom, q.bottom) } : { left: q.left, top: q.top, right: q.right, bottom: q.bottom }; }
    return u;
  }
  // children that stick out of the box (plates, labels hung above a gauge) belong to the panel
  const u = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
  for (const c of el.children) {
    const q = c.getBoundingClientRect();
    if (q.width < 2 || q.height < 2) continue;
    u.left = Math.min(u.left, q.left); u.top = Math.min(u.top, q.top); u.right = Math.max(u.right, q.right); u.bottom = Math.max(u.bottom, q.bottom);
  }
  return u;
}

let root = null;
export const layout = {
  init(r) { root = r; },
  // all panels, measured. ignoreYield: measure yielded ones too (their box still exists)
  panels({ withYielded = false } = {}) {
    const out = [];
    if (!root || root.classList.contains('hidden')) return out;
    const W = innerWidth, H = innerHeight;
    const visit = (parent, depth) => {
      for (const el of parent.children) {
        if (has(el, IGNORE) || el.tagName === 'STYLE') continue;
        if (has(el, CONTAINERS)) { visit(el, depth + 1); continue; }
        const yielded = el.classList.contains('hs-yield');
        if (yielded && !withYielded) continue;
        if (yielded) { if (getComputedStyle(el).display === 'none') continue; } else if (!visible(el)) continue;
        const r = rectOf(el);
        if (!r || r.right - r.left < 3 || r.bottom - r.top < 3) continue;
        if ((r.right - r.left) * (r.bottom - r.top) > 0.8 * W * H) { if (depth < 3) visit(el, depth + 1); continue; }
        const fl = Object.keys(FLOAT).find((c) => el.classList.contains(c));
        out.push({ el, name: nameOf(el), prio: prioOf(el), r, yields: has(el, YIELD), float: fl ? FLOAT[fl] : null });
      }
    };
    visit(root, 0);
    return out;
  },
  resolve() {
    if (!root) return;
    // rule 2: minigame HUD owns the top: slim tracker
    const track = root.querySelector('.hs-track');
    track?.classList.toggle('slim', state.mode === 'station');
    // rule 1: bottom-centre stack
    let ceiling = Infinity;
    for (const cls of STACK) {
      const el = root.querySelector(`.${cls}`);
      if (!el) continue;
      const lift = parseFloat(el.style.getPropertyValue('--lift')) || 0;
      const r = visible(el) || el.classList.contains('hs-yield') ? rectOf(el) : null;
      if (!r || r.bottom - r.top < 3) { if (lift) el.style.setProperty('--lift', '0px'); continue; }
      const nb = r.bottom + lift, nt = r.top + lift, gap = Math.max(6, innerHeight * 0.008);
      const want = cls === STACK[0] ? 0 : Math.max(0, nb + gap - ceiling);
      if (Math.abs(want - lift) > 0.5) el.style.setProperty('--lift', `${Math.round(want)}px`);
      ceiling = nt - want;
    }
    const all = layout.panels({ withYielded: true });
    // rule 3: floats slide out of the way (highest first; each settled float becomes an obstacle)
    const floats = all.filter((p) => p.float).sort((a, b) => b.prio - a.prio);
    const fixed = all.filter((p) => !p.float && !p.yields && !p.el.classList.contains('hs-yield'));
    const settled = [];
    for (const f of floats) {
      const obs = [...fixed.filter((o) => o.prio < MODAL || o.prio > f.prio), ...settled].map((o) => o.r);
      const cur = (f.el.style.translate || '0px 0px').split(' ').map((x) => parseFloat(x) || 0);
      const nat = { left: f.r.left - cur[0], right: f.r.right - cur[0], top: f.r.top - (cur[1] || 0), bottom: f.r.bottom - (cur[1] || 0) };
      const d = clearMove(nat, obs, f.float);
      if (Math.abs(d[0] - cur[0]) > 0.5 || Math.abs(d[1] - (cur[1] || 0)) > 0.5) f.el.style.translate = d[0] || d[1] ? `${Math.round(d[0])}px ${Math.round(d[1])}px` : '';
      f.r = shift(nat, d[0], d[1]);
      settled.push(f);
    }
    // rule 4: yielders step aside from higher-priority panels; everything steps aside from a modal
    const modal = all.filter((p) => p.prio >= MODAL && !p.el.classList.contains('hs-yield'));
    for (const p of all) if (!p.yields && p.prio < MODAL) {
      const hit = modal.some((m) => touch(p.r, m.r));
      if (hit !== p.el.classList.contains('hs-yield')) p.el.classList.toggle('hs-yield', hit);
    }
    const kept = all.filter((p) => !p.yields && !p.el.classList.contains('hs-yield'));
    for (const y of all.filter((p) => p.yields).sort((a, b) => b.prio - a.prio)) {
      const hit = kept.some((o) => o.el !== y.el && (o.prio >= y.prio || o.float) && touch(y.r, o.r));
      if (hit !== y.el.classList.contains('hs-yield')) y.el.classList.toggle('hs-yield', hit);
      if (!hit) kept.push(y);
    }
  },
  overlaps() {
    const ps = layout.panels(), out = [];
    for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i].r, b = ps[j].r;
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 2 && h > 2) out.push({ a: ps[i].name, b: ps[j].name, area: Math.round(w * h) });
    }
    return out;
  },
};
const shift = (r, dx, dy) => ({ left: r.left + dx, right: r.right + dx, top: r.top + dy, bottom: r.bottom + dy });
// smallest move of rect r (axis 'xy' | 'y' | 'up') that clears all obstacle rects and stays on screen
function clearMove(r, obs, axis) {
  const W = innerWidth, H = innerHeight, g = Math.max(6, W * 0.005);
  const onScreen = (q) => q.left >= 0 && q.right <= W && q.top >= 0 && q.bottom <= H;
  const free = (q) => !obs.some((o) => touch(q, o, 1));
  if (free(r)) return [0, 0];
  let best = null;
  const tryMove = (dx, dy, depth) => {
    const q = shift(r, dx, dy);
    if (!onScreen(q)) return;
    const cost = Math.hypot(dx, dy);
    if (best && cost >= best.cost) return;
    if (free(q)) { best = { dx, dy, cost }; return; }
    if (depth >= 3) return;
    for (const o of obs) if (touch(q, o, 1)) for (const [mx, my] of cands(q, o)) tryMove(dx + mx, dy + my, depth + 1);
  };
  const cands = (q, o) => {
    const c = [];
    if (axis !== 'up') c.push([0, o.bottom - q.top + g]);
    c.push([0, o.top - q.bottom - g]);
    if (axis === 'xy') c.push([o.right - q.left + g, 0], [o.left - q.right - g, 0]);
    return c;
  };
  tryMove(0, 0, 0);
  return best ? [best.dx, best.dy] : [0, 0];
}
function touch(a, b, m = 2) { return a.left < b.right + m && b.left < a.right + m && a.top < b.bottom + m && b.top < a.bottom + m; }

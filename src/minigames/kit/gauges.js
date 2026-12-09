// HUD gauges for minigames, all with show/set/hide:
//   ring   the STRIKE timing ring (ui panel strike-ring): ring.set(progress 0..1, label, x?, y?)
//   band   horizontal band gauge in the heat-bar frame (ui panel heat-bar): band.set({ value 0..1 (fill),
//          marker 0..1 (needle), bands: [{ from, to, color }] })
//   angle  vertical/angle gauge (brass arc, sweet-spot wedge, needle): angle(opts).set(value -1..1);
//          opts good/zones/ends/top, extra setGood/setLabel/setState/flash (see below)
//   hint   one line of key prompts at the bottom: hint(html)
import { ui } from '../../ui/ui.js';
import { el } from './style.js';

export const ring = {
  set(progress, label = 'Strike', x, y) { ui.set({ strike: { progress, label, x, y } }); },
  hide() { ui.set({ strike: null }); },
};

export const band = {
  set({ value = 0, marker = null, bands = [] } = {}) { ui.set({ heat: { value, marker, bands } }); },
  hide() { ui.set({ heat: null }); },
};

// Angle gauge: a half-circle brass dial; value -1..1 maps to -90..90 deg. sweet = [from, to] in the same units.
// Options (all optional, the defaults keep the old look): good = [from, to] (amber band around the
// sweet spot), zones = [{ from, to, color }] (painted face bands, e.g. a red steep end), ends =
// ['Flat', 'Steep'] (small end labels), top = true (big dial at the top centre, like docs/ref/8-grind.png).
// Extra calls: setGood([a, b]), setLabel(text), setState('' | 'live' | 'warn'), flash('perfect'|'good'|'miss').
export function angle({ label = 'Hold the Angle', sweet = [-0.15, 0.15], good = null, zones = [], ends = null, vertical = false, top = false } = {}) {
  const arcP = (r, a0, a1) => { const p = (a) => [r * Math.sin(a), -r * Math.cos(a)]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
  const toA = (v) => Math.max(-1, Math.min(1, v)) * Math.PI / 2;
  const zs = zones.map((z) => `<path d="${arcP(84, toA(z.from), toA(z.to))}" fill="none" stroke="${z.color}" stroke-width="20" opacity="0.9"/>`).join('');
  const ticks = Array.from({ length: 13 }, (_, i) => { const a = toA(-1 + i / 6); const r0 = i % 3 ? 99 : 96, r1 = 104;
    return `<line x1="${(r0 * Math.sin(a)).toFixed(1)}" y1="${(-r0 * Math.cos(a)).toFixed(1)}" x2="${(r1 * Math.sin(a)).toFixed(1)}" y2="${(-r1 * Math.cos(a)).toFixed(1)}" stroke="#3a2410" stroke-width="${i % 3 ? 1.5 : 2.5}"/>`; }).join('');
  const d = el(`mg-gauge${top ? ' top' : ''}`, `
    <svg viewBox="-118 -116 236 128">
      <defs><linearGradient id="mgBrass" x1="0" y1="-1" x2="0" y2="0.2" gradientUnits="objectBoundingBox">
        <stop offset="0" stop-color="#ffe7a0"/><stop offset="0.45" stop-color="#c9a24a"/><stop offset="1" stop-color="#6e5118"/></linearGradient>
        <radialGradient id="mgFace" cx="0" cy="0" r="100" gradientUnits="userSpaceOnUse"><stop offset="0.3" stop-color="#2a1a0e"/><stop offset="1" stop-color="#140b05"/></radialGradient></defs>
      <path d="M -108 6 A 108 108 0 0 1 108 6 L 92 6 L -92 6 Z" fill="url(#mgFace)"/>
      <path d="M -95 0 A 95 95 0 0 1 95 0" fill="none" stroke="#1a100a" stroke-width="26" stroke-linecap="butt"/>
      ${zs}
      <path class="gd" fill="none" stroke="#e0a040" stroke-width="20" opacity="0.75"/>
      <path class="sw" fill="none" stroke="${top ? '#7ee04a' : '#ffd56a'}" stroke-width="20" opacity="0.92"/>
      <path class="swg" fill="none" stroke="${top ? '#c8ff90' : '#fff1c4'}" stroke-width="3" opacity="0.9"/>
      <path d="M -108 0 A 108 108 0 0 1 108 0" fill="none" stroke="url(#mgBrass)" stroke-width="7"/>
      <path d="M -71 0 A 71 71 0 0 1 71 0" fill="none" stroke="url(#mgBrass)" stroke-width="4"/>
      ${ticks}
      <line x1="-112" y1="4" x2="112" y2="4" stroke="url(#mgBrass)" stroke-width="5" stroke-linecap="round"/>
      ${ends ? `<text x="-92" y="-6" class="end">${ends[0]}</text><text x="92" y="-6" class="end" text-anchor="end">${ends[1]}</text>` : ''}
      <g class="nd"><path d="M -4 0 L 0 -94 L 4 0 Z" fill="#fff1c4" stroke="#3a2410" stroke-width="1.5" stroke-linejoin="round"/>
        <circle r="11" fill="url(#mgBrass)" stroke="#3a2410" stroke-width="3"/><circle r="4" fill="#3a2410"/></g>
    </svg><div class="hs-plate lbl">${label}</div><div class="fl"></div>`);
  const sw = d.querySelector('.sw'), swg = d.querySelector('.swg'), gd = d.querySelector('.gd'), nd = d.querySelector('.nd'), lbl = d.querySelector('.lbl'), fl = d.querySelector('.fl');
  if (vertical) d.style.transform = 'translateX(-50%) rotate(-90deg)';
  const api = {
    el: d,
    setSweet([a, b]) { sw.setAttribute('d', arcP(84, toA(a), toA(b))); swg.setAttribute('d', arcP(95, toA(a), toA(b))); return api; },
    setGood(g) { if (g) { gd.setAttribute('d', arcP(84, toA(g[0]), toA(g[1]))); gd.style.display = ''; } else gd.style.display = 'none'; return api; },
    set(v) { nd.setAttribute('transform', `rotate(${(toA(v) * 180 / Math.PI).toFixed(2)})`); return api; },
    setLabel(t) { if (lbl.textContent !== t) lbl.textContent = t; return api; },
    setState(c = '') { d.classList.toggle('live', c === 'live'); d.classList.toggle('warn', c === 'warn'); return api; },
    flash(kind = 'perfect') { fl.className = 'fl'; void fl.offsetWidth; fl.className = `fl ${kind}`; return api; },
    hide() { d.remove(); },
  };
  api.setSweet(sweet).setGood(good).set(0);
  return api;
}

let hintEl = null;
export function hint(html) {
  if (!html) { hintEl?.remove(); hintEl = null; return; }
  if (!hintEl) hintEl = el('hs-plate mg-hint', '');
  hintEl.innerHTML = html;
}

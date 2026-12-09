// Shared look for the Phase 7 screens (shop, night end, saves, tier banner): the UI kit's brass frame
// (panel_brass.png 9-slice 64), parchment sheets, brass buttons, star rows. Not a panel (underscore).
const base = import.meta.env.BASE_URL;
export const U = (f) => `${base}ui/${f}`;
let injected = false;
export function injectKitCss() {
  if (injected) return; injected = true;
  const st = document.createElement('style');
  st.textContent = `
.pk-frame { border-style: solid; border-width: calc(var(--hs-u) * 2.2); border-image: url(${U('panel_brass.png')}) 64 fill / calc(var(--hs-u) * 2.2) stretch;
  filter: drop-shadow(0 calc(var(--hs-u) * 0.8) calc(var(--hs-u) * 1.8) rgba(0,0,0,0.85)); color: var(--hs-text); font-family: var(--hs-font); pointer-events: auto; }
.pk-sheet { background: radial-gradient(ellipse at 50% 35%, #f3e4c0 0%, var(--hs-parch) 55%, var(--hs-parch-lo) 100%); color: var(--hs-ink);
  box-shadow: inset 0 0 calc(var(--hs-u) * 2.4) rgba(110,70,20,0.5), 0 0 0 1px #6e5118; border-radius: 2px; }
.pk-kicker { text-align: center; font-size: calc(var(--hs-u) * 0.95); letter-spacing: 0.35em; text-transform: uppercase; color: #c9a24a; }
.pk-title { margin: 0; text-align: center; font-size: calc(var(--hs-u) * 2.3); font-variant: small-caps; letter-spacing: 0.05em; color: var(--hs-brass-hi); text-shadow: 0 2px 0 #000, 0 0 10px rgba(255,190,90,0.3); }
.pk-rule { height: calc(var(--hs-u) * 1.3); background: url(${U('divider.png')}) center / contain no-repeat; margin: calc(var(--hs-u) * 0.4) 0; }
.pk-btn { font-family: var(--hs-font); font-size: calc(var(--hs-u) * 1.1); font-variant: small-caps; letter-spacing: 0.06em; font-weight: 600; cursor: pointer; pointer-events: auto;
  color: #f6e8c6; text-shadow: 0 1px 0 #000; background: var(--hs-plate-bg); border: 2px solid var(--hs-brass); border-radius: 3px;
  box-shadow: inset 0 0 0 2px #120b06, inset 0 0 0 3px var(--hs-brass-lo), 0 2px 6px rgba(0,0,0,0.5); padding: calc(var(--hs-u) * 0.35) calc(var(--hs-u) * 1.2); white-space: nowrap; }
.pk-btn:hover:not([disabled]) { filter: brightness(1.2); }
.pk-btn[disabled] { cursor: default; opacity: 0.45; filter: grayscale(0.6); }
.pk-btn kbd { font-family: inherit; border: 1px solid var(--hs-brass); border-radius: 3px; padding: 0 0.35em; margin-right: 0.45em; font-size: 0.85em; }
.pk-btn.big { font-size: calc(var(--hs-u) * 1.5); padding: calc(var(--hs-u) * 0.5) calc(var(--hs-u) * 2.2); }
.pk-btn.warn { border-color: #b8442a; color: #ffd0b8; }
.pk-coin { display: inline-block; width: 1.1em; height: 1.1em; vertical-align: -0.2em; margin-left: 0.2em; background: url(${U('icon_coin.png')}) center / contain no-repeat; }
.pk-stars img { width: 1.3em; height: 1.3em; vertical-align: -0.25em; }
.pk-bar { height: calc(var(--hs-u) * 0.7); border-radius: 3px; background: rgba(60,35,10,0.3); box-shadow: inset 0 0 0 1px rgba(90,55,20,0.6); overflow: hidden; }
.pk-bar i { display: block; height: 100%; background: linear-gradient(90deg, #8a5a1a, #f3c25a); }
.pk-pips { display: inline-flex; gap: calc(var(--hs-u) * 0.25); }
.pk-pips i { width: calc(var(--hs-u) * 0.8); height: calc(var(--hs-u) * 0.8); transform: rotate(45deg); background: rgba(60,35,10,0.12); box-shadow: inset 0 0 0 1.5px rgba(110,81,24,0.7); }
.pk-pips i.on { background: linear-gradient(135deg, #fff0b0, #c9902a); box-shadow: 0 0 4px rgba(255,190,80,0.7), inset 0 0 0 1px #6e5118; }
`;
  document.head.appendChild(st);
}
export function stars(n, max = 5) {
  return `<span class="pk-stars">${Array.from({ length: max }, (_, i) => `<img src="${U('icon_star.png')}" alt="" style="${i < n ? '' : 'filter:grayscale(1) brightness(0.45);opacity:0.6'}">`).join('')}</span>`;
}
export function fmtTime(s) { const m = Math.floor((s || 0) / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`; }
// keep clicks inside a panel from reaching the canvas (pointer lock / station use)
export function swallow(el) { for (const ev of ['mousedown', 'pointerdown', 'click', 'mouseup']) el.addEventListener(ev, (e) => e.stopPropagation()); }

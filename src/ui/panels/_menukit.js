// Shared look for the Phase 8 menus (title, pause, controls, Smith's Notes, credits, dev menu): the brass
// frame + parchment of _pkit.js, a menu button column, a dim backdrop. Not a panel (underscore).
import { injectKitCss, U } from './_pkit.js';
export { U };

let injected = false;
export function injectMenuCss() {
  injectKitCss();
  if (injected) return; injected = true;
  const st = document.createElement('style');
  st.textContent = `
.mn-dim { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 50%, rgba(10,6,3,0.35) 0%, rgba(5,3,2,0.78) 100%); pointer-events: auto; }
.mn-col { display: flex; flex-direction: column; gap: calc(var(--hs-u) * 0.7); align-items: stretch; }
.mn-col .pk-btn { font-size: calc(var(--hs-u) * 1.45); padding: calc(var(--hs-u) * 0.55) calc(var(--hs-u) * 2); text-align: center; }
.mn-col .pk-btn.warn.armed { background: linear-gradient(180deg, #5a1a0c 0%, #2a0c06 100%); }
.hs-pause, .hs-controls, .hs-notes, .hs-credits { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 45; }
.hs-pause { width: calc(var(--hs-u) * 30); padding: calc(var(--hs-u) * 1.2) calc(var(--hs-u) * 2.2) calc(var(--hs-u) * 1.6); }
.mn-foot { text-align: center; font-size: calc(var(--hs-u) * 0.9); opacity: 0.75; margin-top: calc(var(--hs-u) * 0.8); }
.mn-dev { display: inline-block; margin-top: calc(var(--hs-u) * 0.4); font-size: calc(var(--hs-u) * 0.85); letter-spacing: 0.2em; color: #e0a060; }
.hs-wordmark { margin: 0; line-height: 1; text-align: center; }
`;
  document.head.appendChild(st);
}

// stop clicks inside a menu from reaching the canvas (pointer lock / station use)
export function swallowAll(el) { for (const ev of ['mousedown', 'pointerdown', 'click', 'mouseup', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: ev !== 'wheel' ? true : false }); }

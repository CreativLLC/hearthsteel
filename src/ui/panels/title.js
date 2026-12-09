// Title screen (Phase 8): the live workshop behind (fire, embers, snow through the door) with a slow
// camera drift past the forge, a dark left column with the HEARTHSTEEL wordmark and Continue / New Game /
// Load / Settings / Smith's Notes / Credits. Shown on a normal start (not in shots or ?bot runs unless
// ?title); a menu in the stack (ui/menus.js) that Esc never closes. The workshop music plays under it.
// Pause > Quit to title comes back here (events 'ui:title').
import * as THREE from 'three';
import { menus } from '../menus.js';
import { save } from '../../core/save.js';
import { url } from '../../core/url.js';
import { engine } from '../../core/engine.js';
import { music } from '../../audio/music.js';
import { injectMenuCss, swallowAll } from './_menukit.js';

const CSS = `
.hs-title { position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--hs-u) * 46); padding: calc(var(--hs-u) * 7) calc(var(--hs-u) * 4.5) calc(var(--hs-u) * 3);
  display: flex; flex-direction: column; pointer-events: auto; z-index: 35;
  background: linear-gradient(90deg, rgba(6,4,2,0.9) 0%, rgba(6,4,2,0.75) 55%, rgba(6,4,2,0) 100%); }
.hs-title .hs-wordmark { font-size: calc(var(--hs-u) * 4.6); text-align: left; letter-spacing: 0.1em; white-space: nowrap; }
.hs-title .tag { color: var(--hs-brass); font-size: calc(var(--hs-u) * 1.15); letter-spacing: 0.32em; font-variant: small-caps; margin: calc(var(--hs-u) * 0.9) 0 calc(var(--hs-u) * 1.2) calc(var(--hs-u) * 0.3); }
.hs-title .pk-rule { width: 80%; margin-bottom: calc(var(--hs-u) * 2.4); }
.hs-title .mn-col { width: calc(var(--hs-u) * 22); }
.hs-title .mn-col .pk-btn { text-align: left; padding-left: calc(var(--hs-u) * 1.6); }
.hs-title .foot { margin-top: auto; font-size: calc(var(--hs-u) * 0.9); color: #b89a66; opacity: 0.8; line-height: 1.5; }
.ttl-bg { position: absolute; inset: 0; pointer-events: auto; z-index: 30; background: radial-gradient(ellipse at 70% 45%, rgba(0,0,0,0) 30%, rgba(0,0,0,0.55) 100%); }
`;

let el = null, bg = null, armed = false, ui = null, prevView = null;
const cam = { t: 0 };
const A = new THREE.Vector3(), B = new THREE.Vector3();

export default {
  id: 'title',
  mount(root, ctx) {
    ui = ctx.ui;
    injectMenuCss();
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    bg = document.createElement('div'); bg.className = 'ttl-bg'; bg.style.display = 'none';
    el = document.createElement('div'); el.className = 'hs-title'; el.style.display = 'none';
    root.append(bg, el); swallowAll(el); swallowAll(bg);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      const a = b.dataset.a;
      if (a === 'new' && save.has('auto') && !armed) { armed = true; render(); return; }
      armed = false;
      if (a === 'continue') { leave(); ctx.events.emit('ui:saves', { action: 'continue' }); }
      else if (a === 'new') { leave(); ctx.events.emit('ui:saves', { action: 'new' }); }
      else if (a === 'load') { menus.hideTop(); ctx.events.emit('ui:saves', { action: 'open' }); }
      else menus.open(a);
    });
    menus.register('title', { show, hide });
    const want = !url.shot ? (!url.has('bot') || url.has('title')) : url.shot === 'title';
    if (want) ctx.events.once('ready', () => { if (url.shot) { show(); return; } menus.open('title'); });
    ctx.events.on('ui:title', () => { menus.clear(); menus.open('title'); });
    // a shot frames the room itself; the drift only runs in the live game
    engine.addSystem('title-cam', (dt, t, clock) => {
      if (!el || el.style.display === 'none' || url.shot) return;
      cam.t += clock.realDt;
      const k = cam.t * 0.035;
      A.set(1.1 + Math.sin(k) * 0.45, 1.55 + Math.sin(k * 0.7) * 0.08, 2.9 + Math.cos(k) * 0.25);
      B.set(-0.8 + Math.sin(k * 0.8) * 0.3, 1.0, -2.1);
      ctx.camera.position.copy(A); ctx.camera.lookAt(B);
    }, 450);
  },
};

function render() {
  const has = save.has('auto');
  el.innerHTML = `<h1 class="hs-wordmark">Hearthsteel</h1><div class="tag">a forge at the edge of winter</div><div class="pk-rule"></div>
    <div class="mn-col">
      <button class="pk-btn" data-a="continue" ${has ? '' : 'disabled'}>Continue</button>
      <button class="pk-btn ${armed ? 'warn armed' : ''}" data-a="new">${armed ? 'Start over? Click again' : 'New Game'}</button>
      <button class="pk-btn" data-a="load">Load</button>
      <button class="pk-btn" data-a="settings">Settings</button>
      <button class="pk-btn" data-a="notes">Smith's Notes</button>
      <button class="pk-btn" data-a="credits">Credits</button>
    </div>
    <div class="foot">Built by Claude (Anthropic) from a brief by Drew</div>`;
}
function show() {
  armed = false; render();
  el.style.display = bg.style.display = '';
  if (!prevView) { prevView = { counters: ui.view.counters, crosshair: ui.view.crosshair }; ui.set({ counters: false, crosshair: false, prompt: null }); }
  music.play('workshop');
}
// hidden under another menu (settings, notes...) the backdrop stays; once the title leaves the stack
// (a game starts or loads) the backdrop goes and the HUD comes back
function hide() {
  if (el) el.style.display = 'none';
  if (menus.has('title')) return;
  bg.style.display = 'none';
  if (prevView) { ui.set(prevView); prevView = null; }
}
function leave() { menus.clear(); }

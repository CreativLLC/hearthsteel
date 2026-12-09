// Pause menu + Controls page (Phase 8) and the one Esc router for the menus.
// Esc while walking (no order card, saves screen, shop or lesson up) opens the pause menu: Resume,
// Settings, Controls, Smith's Notes, Saved games, Credits, Quit to title. Esc in any menu goes back one
// step (the title is never closed by Esc). The night is paused while a menu is open (flowTick).
// The Controls page lists every key in the game; keep it in step with ARCHITECTURE "Keys".
import { menus } from '../menus.js';
import { url } from '../../core/url.js';
import { lessonActive } from '../../minigames/kit/lesson.js';
import { injectMenuCss, swallowAll } from './_menukit.js';

export const KEYS = [
  ['Walking', [['W A S D', 'Walk'], ['Shift', 'Run'], ['Mouse', 'Look (click the window to capture the mouse)'], ['E', 'Use the station in front of you'],
    ['Q', 'Let the apprentice do it (when hired)'], ['1 2 3', 'Switch between open orders'], ['Esc', 'Pause menu']]],
  ['At a station', [['Click / Space', 'Main action (strike, plunge, choose)'], ['Right-click / R', 'Second action (flip, water)'],
    ['A D / arrows', 'Steer, choose left or right'], ['Mouse', 'Aim, steer, trace'], ['Hold Tab', 'Skip a lesson'], ['Esc', 'Leave the station']]],
  ['Showcase', [['H', 'Hide or show all UI'], ['P', 'Photo mode'], ['F', 'Frame counter'], ['M', 'Mute'], ['F2', 'Dev menu'], ['Enter', 'Begin the night (shop)']]],
  ['Photo mode', [['W A S D', 'Fly'], ['Q / E', 'Down / up'], ['Mouse', 'Look (click to capture)'], ['Wheel', 'Field of view'], ['Shift', 'Fast'],
    ['[ / ]', 'Slow motion: 1x, 0.5x, 0.25x, 0.1x, paused'], ['P / Esc', 'Leave (the camera goes back exactly)']]],
];

const CSS = `
.hs-controls { width: calc(var(--hs-u) * 72); padding: calc(var(--hs-u) * 1) calc(var(--hs-u) * 1.8) calc(var(--hs-u) * 1.4); }
.hs-controls .grid { display: grid; grid-template-columns: 1fr 1fr; gap: calc(var(--hs-u) * 0.6) calc(var(--hs-u) * 2.2); padding: calc(var(--hs-u) * 1) calc(var(--hs-u) * 1.6); margin-top: calc(var(--hs-u) * 0.6); }
.hs-controls h3 { margin: 0 0 calc(var(--hs-u) * 0.3); font-size: calc(var(--hs-u) * 1.2); font-variant: small-caps; letter-spacing: 0.08em; color: #7a4a18; border-bottom: 1px solid rgba(90,55,20,0.35); }
.hs-controls .k { display: grid; grid-template-columns: calc(var(--hs-u) * 9.5) 1fr; gap: calc(var(--hs-u) * 0.6); font-size: calc(var(--hs-u) * 0.98); line-height: 1.45; color: #2a1405; }
.hs-controls .k b { font-weight: 700; color: #5a3010; white-space: nowrap; }
.hs-controls .ft { text-align: center; margin-top: calc(var(--hs-u) * 0.8); }
`;

let pauseEl = null, ctrlEl = null, armed = false, view = null;

export default {
  id: 'pause',
  mount(root, { events, state, ui }) {
    view = ui;
    injectMenuCss();
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    pauseEl = document.createElement('div'); pauseEl.className = 'hs-pause pk-frame'; pauseEl.style.display = 'none';
    ctrlEl = document.createElement('div'); ctrlEl.className = 'hs-controls pk-frame'; ctrlEl.style.display = 'none';
    ctrlEl.innerHTML = `<div class="pk-kicker">Every key in the forge</div><h2 class="pk-title">Controls</h2>
      <div class="grid pk-sheet">${KEYS.map(([h, rows]) => `<div><h3>${h}</h3>${rows.map(([k, t]) => `<div class="k"><b>${k}</b><span>${t}</span></div>`).join('')}</div>`).join('')}</div>
      <div class="ft"><button class="pk-btn" data-a="back">Back</button></div>`;
    root.append(pauseEl, ctrlEl); swallowAll(pauseEl); swallowAll(ctrlEl);
    const render = () => {
      const dev = window.__hs?.game?.devSession;
      pauseEl.innerHTML = `<div class="pk-kicker">Night ${state.night}</div><h2 class="pk-title">Paused</h2><div class="pk-rule"></div>
        <div class="mn-col">
          <button class="pk-btn" data-a="resume">Resume</button>
          <button class="pk-btn" data-a="settings">Settings</button>
          <button class="pk-btn" data-a="controls">Controls</button>
          <button class="pk-btn" data-a="notes">Smith's Notes</button>
          <button class="pk-btn" data-a="saves">Saved games</button>
          <button class="pk-btn" data-a="credits">Credits</button>
          <button class="pk-btn warn ${armed ? 'armed' : ''}" data-a="quit">${armed ? 'Open orders are lost. Quit?' : 'Quit to title'}</button>
        </div>
        <div class="mn-foot">Esc resumes${dev ? `<br><span class="mn-dev">${dev === 'showcase' ? 'SHOWCASE SESSION: NOT SAVED' : 'DEV SESSION: NOT SAVED'}</span>` : ''}</div>`;
    };
    pauseEl.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a !== 'quit') armed = false;
      if (a === 'resume') menus.back();
      else if (a === 'saves') { menus.hideTop(); events.emit('ui:saves', { action: 'open' }); }
      else if (a === 'quit') {
        const game = window.__hs?.game;
        if (!armed && game?.jobs?.length) { armed = true; render(); return; }
        armed = false; game?.abandon?.(); events.emit('ui:title');
      } else menus.open(a);
    });
    ctrlEl.addEventListener('click', (e) => { if (e.target.closest('[data-a=back]')) menus.back(); });
    menus.register('pause', { show: () => { render(); pauseEl.style.display = ''; }, hide: () => { pauseEl.style.display = 'none'; armed = false; } });
    menus.register('controls', { show: () => { ctrlEl.style.display = ''; }, hide: () => { ctrlEl.style.display = 'none'; } });

    // the Esc router
    events.on('ui:escape', () => {
      if (menus.flags.photo || menus.flags.dev || url.shot) return;
      const v = view.view;
      if (v.saves || v.orderCard || v.shop || v.nightEnd || v.pay) return;
      const t = menus.top();
      if (t) { if (t !== 'title') menus.back(); return; }
      if (state.mode === 'explore' && !lessonActive()) menus.open('pause');
    });
    if (window.__hs) window.__hs.menus = menus;   // test hook (playtest --showcase, shots)
    if (url.has('pause')) events.once('ready', () => setTimeout(() => menus.open('pause'), 200));
  },
};

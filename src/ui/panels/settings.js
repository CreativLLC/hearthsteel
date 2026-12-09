// Small settings panel (Phase 4): music + effects volume, mute (also the M key), mouse speed,
// invert Y, lessons on/off + "Show lessons again" (minigames/kit/lesson.js), quality preset. Phase 8: a menu in the
// stack (ui/menus.js), opened from the pause menu or the title; the gear plate opens the pause menu.
// Values live in localStorage (core/prefs.js; quality keeps its own key). Menus proper come later.
import { prefs } from '../../core/prefs.js';
import { input } from '../../core/input.js';
import { quality } from '../../core/quality.js';
import { audio } from '../../audio/audio.js';
import { resetLessons } from '../../minigames/kit/lesson.js';
import { menus } from '../menus.js';

const CSS = `
.hs-gear { position:absolute; right:calc(var(--hs-u)*1.2); bottom:calc(var(--hs-u)*1.2); cursor:pointer; pointer-events:auto;
  font-size:calc(var(--hs-u)*1.5); padding:calc(var(--hs-u)*0.2) calc(var(--hs-u)*0.7); opacity:.75; }
.hs-gear:hover { opacity:1; }
.hs-settings { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); width:calc(var(--hs-u)*30); pointer-events:auto;
  padding:calc(var(--hs-u)*1.6) calc(var(--hs-u)*2.2); font-family:var(--hs-font); font-size:calc(var(--hs-u)*1.05); border-radius:4px; z-index:50; }
.hs-settings h2 { margin:0 0 calc(var(--hs-u)*1) 0; text-align:center; font-size:calc(var(--hs-u)*1.6); letter-spacing:.08em; }
.hs-settings .row { display:grid; grid-template-columns: 38% 1fr 14%; align-items:center; gap:calc(var(--hs-u)*0.8); margin:calc(var(--hs-u)*0.55) 0; }
.hs-settings .val { text-align:right; font-variant-numeric:tabular-nums; }
.hs-settings input[type=range] { width:100%; accent-color:#8a5a1c; }
.hs-settings select { font-family:inherit; font-size:inherit; background:#f3e4c0; border:1px solid var(--hs-brass-lo); }
.hs-settings .foot { margin-top:calc(var(--hs-u)*1); text-align:center; font-size:.85em; opacity:.75; }
.hs-settings button { font-family:inherit; font-size:inherit; margin-top:calc(var(--hs-u)*0.6); padding:2px 14px; cursor:pointer;
  background:var(--hs-plate-bg); color:var(--hs-text); border:2px solid var(--hs-brass); border-radius:3px; }
`;

export default {
  id: 'settings',
  mount(root, { events, state, ui }) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const gear = document.createElement('div'); gear.className = 'hs-plate hs-gear'; gear.title = 'Settings (Esc)'; gear.textContent = '⚙'; gear.style.display = state.mode === 'explore' ? '' : 'none';
    const el = document.createElement('div'); el.className = 'hs-parchment hs-settings'; el.style.display = 'none';
    const pct = (v) => `${Math.round(v * 100)}%`;
    const rows = [
      { k: 'music', label: 'Music', min: 0, max: 1, step: 0.01, fmt: pct, set: (v) => audio.setMusicVolume(v) },
      { k: 'sfx', label: 'Effects', min: 0, max: 1, step: 0.01, fmt: pct, set: (v) => audio.setSfxVolume(v) },
      { k: 'mouse', label: 'Mouse speed', min: 0.2, max: 3, step: 0.05, fmt: (v) => `${v.toFixed(2)}x`, set: (v) => prefs.set({ mouse: v }) },
    ];
    el.innerHTML = `<h2>Settings</h2>${rows.map((r) => `<div class="row"><span>${r.label}</span><input type="range" data-k="${r.k}" min="${r.min}" max="${r.max}" step="${r.step}"><span class="val" data-v="${r.k}"></span></div>`).join('')}
      <div class="row"><span>Mute (M)</span><input type="checkbox" data-k="muted"><span></span></div>
      <div class="row"><span>Invert mouse Y</span><input type="checkbox" data-k="invertY"><span></span></div>
      <div class="row"><span>Lessons</span><input type="checkbox" data-k="lessons"><span></span></div>
      <div class="row"><span></span><button data-k="relearn" style="margin-top:0">Show lessons again</button><span></span></div>
      <div class="row"><span>Quality</span><select data-k="quality">${['low', 'medium', 'high', 'ultra'].map((q) => `<option value="${q}">${q[0].toUpperCase() + q.slice(1)}</option>`).join('')}</select><span></span></div>
      <div style="text-align:center"><button data-k="saves">Saved games</button> <button data-k="close">Back</button></div>
      <div class="foot">Esc goes back</div>`;
    root.append(gear, el);
    const q = (s) => el.querySelector(s);
    const refresh = () => {
      for (const r of rows) { const v = prefs.get(r.k); q(`input[data-k=${r.k}]`).value = v; q(`[data-v=${r.k}]`).textContent = r.fmt(v); }
      q('input[data-k=muted]').checked = !!audio.muted; q('input[data-k=invertY]').checked = !!prefs.get('invertY');
      q('input[data-k=lessons]').checked = prefs.get('lessons') !== false;
      q('select[data-k=quality]').value = quality.get().id;
    };
    for (const r of rows) q(`input[data-k=${r.k}]`).addEventListener('input', (e) => { r.set(+e.target.value); q(`[data-v=${r.k}]`).textContent = r.fmt(+e.target.value); });
    q('input[data-k=muted]').addEventListener('change', (e) => audio.mute(e.target.checked));
    q('input[data-k=invertY]').addEventListener('change', (e) => prefs.set({ invertY: e.target.checked }));
    q('input[data-k=lessons]').addEventListener('change', (e) => prefs.set({ lessons: e.target.checked }));
    q('button[data-k=relearn]').addEventListener('click', (e) => { e.stopPropagation(); resetLessons(); prefs.set({ lessons: true }); refresh(); e.target.textContent = 'Lessons will show again'; });
    q('select[data-k=quality]').addEventListener('change', (e) => quality.set(e.target.value));
    let open = false;
    const show = (on) => {
      if (on === open) return; open = on;
      el.style.display = on ? '' : 'none';
      if (on) refresh();
    };
    menus.register('settings', { show: () => show(true), hide: () => show(false) });
    q('button[data-k=close]').addEventListener('click', (e) => { e.stopPropagation(); menus.back(); });
    q('button[data-k=saves]').addEventListener('click', (e) => { e.stopPropagation(); menus.hideTop(); events.emit('ui:saves', { action: 'open' }); });
    gear.addEventListener('click', (e) => { e.stopPropagation(); if (!menus.depth() && state.mode === 'explore') menus.open('pause'); });
    for (const n of [el, gear]) for (const ev of ['mousedown', 'pointerdown', 'click']) n.addEventListener(ev, (e) => e.stopPropagation());
    events.on('audio:mute', () => { if (open) refresh(); });
    events.on('game:mode', ({ to }) => { gear.style.display = to === 'explore' ? '' : 'none'; });
    const qs = new URLSearchParams(location.search);
    if (qs.has('shot')) gear.style.display = 'none';
    if (qs.has('settings')) events.on('ready', () => setTimeout(() => menus.open('settings'), 300)); // dev: ?settings opens the panel
  },
};

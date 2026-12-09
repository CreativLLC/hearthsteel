// Small pinned order tracker while crafting (top right, under the NIGHT plate): weapon and client,
// a row of step pips with the current one named, and the four stat mini-bars.
// Drive with ui.set({ tracker: { weapon, element, client, steps: [{ id, name, done, current }], current, stats } }).
import { ELEMENTS, WEAPONS, STATS, STAT_ICONS } from '../../game/data/index.js';

const base = import.meta.env.BASE_URL;
const U = (f) => `${base}ui/${f}`;
const CSS = `
.hs-track { position: absolute; right: calc(var(--hs-u) * 1.2); top: calc(var(--hs-u) * 5.2); width: calc(var(--hs-u) * 19); padding: calc(var(--hs-u) * 0.9) calc(var(--hs-u) * 1.2);
  background: linear-gradient(180deg, rgba(43,30,20,0.92), rgba(23,15,9,0.92)); border: 2px solid var(--hs-brass);
  box-shadow: inset 0 0 0 2px #120b06, inset 0 0 0 3px var(--hs-brass-lo), var(--hs-shadow); color: var(--hs-text); font-size: calc(var(--hs-u) * 0.95); }
.hs-track .hd { display: flex; align-items: center; gap: calc(var(--hs-u) * 0.6); color: var(--hs-brass-hi); font-variant: small-caps; letter-spacing: 0.06em; font-weight: 600; font-size: calc(var(--hs-u) * 1.1); }
.hs-track .hd img { width: calc(var(--hs-u) * 1.8); height: calc(var(--hs-u) * 1.8); }
.hs-track .hd small { margin-left: auto; color: var(--hs-text); opacity: 0.7; font-weight: 400; font-variant: normal; letter-spacing: 0; }
.hs-track .pips { display: flex; gap: calc(var(--hs-u) * 0.3); margin: calc(var(--hs-u) * 0.7) 0 calc(var(--hs-u) * 0.4); }
.hs-track .pip { flex: 1; height: calc(var(--hs-u) * 0.65); border-radius: 2px; background: #2a1c12; box-shadow: inset 0 0 0 1px #6e5118; }
.hs-track .pip.done { background: linear-gradient(180deg, #f3d98a, #b8862a); }
.hs-track .pip.cur { background: #ff9a3a; box-shadow: 0 0 6px #ff8a20, inset 0 0 0 1px #ffd08a; animation: hs-pip 1.1s ease-in-out infinite alternate; }
@keyframes hs-pip { from { opacity: 0.55; } to { opacity: 1; } }
.hs-track .cur-name { font-size: calc(var(--hs-u) * 1.05); color: #fff0c8; }
.hs-track .cur-name b { color: var(--hs-brass); font-weight: 400; margin-right: 0.4em; font-variant: small-caps; }
.hs-track .stats { display: grid; grid-template-columns: auto 1fr; gap: calc(var(--hs-u) * 0.25) calc(var(--hs-u) * 0.5); align-items: center; margin-top: calc(var(--hs-u) * 0.6); }
.hs-track .stats img { width: calc(var(--hs-u) * 1.3); height: calc(var(--hs-u) * 1.3); }
.hs-track .bar { height: calc(var(--hs-u) * 0.5); border-radius: 2px; background: #1a110a; box-shadow: inset 0 0 0 1px #4a3410; overflow: hidden; }
.hs-track .bar i { display: block; height: 100%; background: linear-gradient(90deg, #8a5a1a, #f3c25a); transition: width 0.6s ease; }
.hs-track .bar.na i { background: none; }
/* rush: every open order, which one is in hand (key 1-3), patience / time left */
.hs-track .jobs { display: flex; flex-direction: column; gap: calc(var(--hs-u) * 0.3); margin-bottom: calc(var(--hs-u) * 0.6); }
.hs-track .job { display: grid; grid-template-columns: calc(var(--hs-u) * 1.4) calc(var(--hs-u) * 1.5) 1fr calc(var(--hs-u) * 4.2); gap: calc(var(--hs-u) * 0.45); align-items: center; font-size: calc(var(--hs-u) * 0.9); opacity: 0.8; }
.hs-track .job.hand { opacity: 1; color: #fff0c8; }
.hs-track .job kbd { font: inherit; font-size: 0.85em; text-align: center; border: 1px solid var(--hs-brass-lo); border-radius: 2px; color: var(--hs-brass-hi); }
.hs-track .job.hand kbd { background: var(--hs-brass); color: #1a0f06; }
.hs-track .job img { width: calc(var(--hs-u) * 1.4); height: calc(var(--hs-u) * 1.4); }
.hs-track .job .nm { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hs-track .job .nm small { opacity: 0.7; margin-left: 0.3em; }
.hs-track .pat { height: calc(var(--hs-u) * 0.45); border-radius: 2px; background: #1a110a; box-shadow: inset 0 0 0 1px #4a3410; overflow: hidden; }
.hs-track .pat i { display: block; height: 100%; background: linear-gradient(90deg, #6a8a3a, #c8d070); }
.hs-track .pat.mid i { background: linear-gradient(90deg, #a87a1a, #f3c25a); }
.hs-track .pat.low i { background: linear-gradient(90deg, #8a2a10, #e0603a); animation: hs-pip 0.6s ease-in-out infinite alternate; }
.hs-track .jobs + .hd { border-top: 1px solid rgba(201,162,74,0.35); padding-top: calc(var(--hs-u) * 0.5); }
.hs-track.slim .jobs { display: none; }
/* slim pill while a minigame owns the top of the screen (ui/layout.js) */
.hs-track.slim { width: auto; max-width: calc(var(--hs-u) * 17); padding: calc(var(--hs-u) * 0.35) calc(var(--hs-u) * 0.9); display: flex; align-items: center; gap: calc(var(--hs-u) * 0.6); opacity: 0.92; }
.hs-track.slim .pips, .hs-track.slim .stats, .hs-track.slim .hd small, .hs-track.slim .hd span { display: none; }
.hs-track.slim .hd img { width: calc(var(--hs-u) * 1.4); height: calc(var(--hs-u) * 1.4); }
.hs-track.slim .cur-name { font-size: calc(var(--hs-u) * 0.9); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
`;

let el = null, lastKey = '';

export default {
  id: 'order-tracker',
  mount(root, { events }) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.className = 'hs-track'; el.style.display = 'none'; root.appendChild(el);
    events.on('hud:update', (v) => render(v.tracker, v.counters));
  },
};

const short = (n) => n.replace(/^(Ser|Dame|Lady|Lord|Countess|Old) /, '').split(' ')[0];
function render(t, counters) {
  if (!t || counters === false) { el.style.display = 'none'; lastKey = ''; return; }
  const key = JSON.stringify(t);
  if (key === lastKey) return;
  lastKey = key;
  el.style.display = '';
  const PH = { waiting: 'waiting', offer: 'at the counter', crafting: '', handover: 'done: hand over', reveal: '' };
  const jobs = t.jobs ? `<div class="jobs">${t.jobs.map((j) => {
    const k = j.patience, cls = k < 0.25 ? 'low' : k < 0.55 ? 'mid' : '';
    return `<div class="job ${j.inHand ? 'hand' : ''}"><kbd>${j.key ?? '&middot;'}</kbd><img src="${U(WEAPONS[j.weapon].icon + '.png')}" alt=""><span class="nm">${short(j.client)}<small>${j.hot ? `fire ${j.hot} C` : j.inHand ? 'in hand' : PH[j.phase] ?? ''}</small></span><div class="pat ${cls}"><i style="width:${Math.round(k * 100)}%"></i></div></div>`;
  }).join('')}</div>` : '';
  if (!t.steps) { el.innerHTML = jobs; return; }
  const W = WEAPONS[t.weapon], E = t.element ? ELEMENTS[t.element] : null;
  const n = t.steps.findIndex((s) => s.current);
  el.innerHTML = `${jobs}
    <div class="hd"><img src="${U(W.icon + '.png')}" alt=""><span>${E ? E.label + ' ' : ''}${W.label}</span><small>${t.client}</small></div>
    <div class="pips">${t.steps.map((s) => `<div class="pip ${s.done ? 'done' : ''} ${s.current ? 'cur' : ''}" title="${s.name}"></div>`).join('')}</div>
    <div class="cur-name">${t.current ? `<b>${n + 1}/${t.steps.length}</b>${t.current}` : '<b>Done</b>Hand it over at the counter'}</div>
    <div class="stats">${STATS.map((s) => {
      const v = t.stats?.[s];
      return `<img src="${U(STAT_ICONS[s] + '.png')}" alt=""><div class="bar ${v == null ? 'na' : ''}"><i style="width:${Math.round((v ?? 0) * 100)}%"></i></div>`;
    }).join('')}</div>`;
}

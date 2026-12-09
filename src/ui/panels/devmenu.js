// Dev menu (Phase 8), F2: a compact mouse-driven panel for recording, usable while the game runs.
// Every change goes to the running session only: the first one marks it 'dev' (flow.devSession), and a
// dev or Showcase session never writes the player's save slots. The session is named only here, in the
// menu header (never on the HUD).
//   progress: client tier, start night N, +gold, unlock all upgrades + materials / reset them
//   order:    any client + weapon + element + steel, accepted at once (material step done)
//   steps:    jump the piece in hand to any step (earlier steps get good results + their look)
//   bot:      skill, "bot plays this step" (takes over the running minigame), autoplay every step
//   show:     reveal any weapon / element / grade, the test cut for the piece in hand
//   world:    time of night, snow;  lessons on/off, notes unlock, quality preset
import { input } from '../../core/input.js';
import { url } from '../../core/url.js';
import { prefs } from '../../core/prefs.js';
import { quality } from '../../core/quality.js';
import { fsm } from '../../game/fsm.js';
import { addGold } from '../../game/economy.js';
import { CLIENTS, CLIENT_IDS, TIERS, WEAPONS, STEPS, STEELS, ELEMENTS, GRADES, UPGRADES, MATERIAL_UNLOCKS } from '../../game/data/index.js';
import { preset } from '../../weapons/presets.js';
import { autoplayActive, activeMinigame } from '../../minigames/index.js';
import { menus } from '../menus.js';
import { unlockAllNotes } from './notes.js';
import { injectMenuCss, swallowAll } from './_menukit.js';

const CSS = `
.hs-dev { position: absolute; right: calc(var(--hs-u) * 1); top: calc(var(--hs-u) * 1); width: calc(var(--hs-u) * 27); max-height: calc(100vh - var(--hs-u) * 2); overflow-y: auto;
  z-index: 60; padding: calc(var(--hs-u) * 1.4) calc(var(--hs-u) * 1.5); font-size: calc(var(--hs-u) * 0.92); pointer-events: auto; }
.hs-dev .hd { display: flex; justify-content: space-between; align-items: baseline; }
.hs-dev .hd b { font-size: calc(var(--hs-u) * 1.25); font-variant: small-caps; letter-spacing: 0.1em; color: var(--hs-brass-hi); }
.hs-dev .sess { font-size: calc(var(--hs-u) * 0.8); letter-spacing: 0.15em; padding: 1px 6px; border: 1px solid; border-radius: 2px; }
.hs-dev .sess.normal { color: #9fd18a; } .hs-dev .sess.dev { color: #ffb070; } .hs-dev .sess.showcase { color: #8fd4ff; }
.hs-dev h4 { margin: calc(var(--hs-u) * 0.7) 0 calc(var(--hs-u) * 0.25); font-size: calc(var(--hs-u) * 0.85); letter-spacing: 0.25em; text-transform: uppercase; color: #c9a24a; border-bottom: 1px solid rgba(201,162,74,0.35); }
.hs-dev .r { display: flex; gap: calc(var(--hs-u) * 0.35); align-items: center; margin: calc(var(--hs-u) * 0.25) 0; flex-wrap: wrap; }
.hs-dev select, .hs-dev input[type=number] { font-family: var(--hs-font); font-size: inherit; background: #f3e4c0; color: #2a1405; border: 1px solid var(--hs-brass-lo); padding: 0 2px; min-width: 0; }
.hs-dev input[type=number] { width: 3.6em; }
.hs-dev input[type=range] { flex: 1; accent-color: #c9902a; }
.hs-dev button { font-family: var(--hs-font); font-size: inherit; cursor: pointer; color: #f6e8c6; background: var(--hs-plate-bg); border: 1px solid var(--hs-brass); border-radius: 2px; padding: 1px 7px; }
.hs-dev button:hover { filter: brightness(1.25); }
.hs-dev .msg { min-height: 1.3em; color: #ffd98a; font-style: italic; margin-top: calc(var(--hs-u) * 0.4); }
.hs-dev label { display: inline-flex; gap: 4px; align-items: center; }
`;

let el = null, open = false, wasEnabled = true, S = null, E = null, UI = null;
const G = () => window.__hs?.game;
const opts = (list, sel) => list.map(([v, t]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${t}</option>`).join('');

export default {
  id: 'devmenu',
  mount(root, { events, state, ui }) {
    S = state; E = events; UI = ui;
    injectMenuCss();
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.className = 'hs-dev pk-frame'; el.style.display = 'none';
    root.appendChild(el); swallowAll(el);
    for (const k of ['keydown', 'keyup']) el.addEventListener(k, (e) => { if (e.target.tagName === 'INPUT' && e.target.type === 'number') e.stopPropagation(); });
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) act(b.dataset.a); });
    el.addEventListener('input', (e) => {
      const k = e.target.dataset.k;
      if (k === 'tod' || k === 'snow') { G()?.devMark(); events.emit('world:look', { [k === 'tod' ? 'timeOfNight' : 'snow']: +e.target.value }); }
      if (k === 'skill') { el.querySelector('[data-v=skill]').textContent = (+e.target.value).toFixed(2); if (G()?.devAuto != null) G().devAuto = +e.target.value; }
    });
    el.addEventListener('change', (e) => {
      const k = e.target.dataset.k;
      if (k === 'lessons') prefs.set({ lessons: e.target.checked });
      if (k === 'auto') { G().devAuto = e.target.checked ? skill() : null; msg(e.target.checked ? 'The bot plays every step (normal pace)' : 'Autoplay off'); }
      if (k === 'quality') quality.set(e.target.value);
      if (k === 'client') { const c = CLIENTS[e.target.value]; const o = (c.orders || [c.order])[0]; setSel('weapon', o.weapon); setSel('element', o.element || 'none'); setSel('steel', o.steel || 'fine'); }
    });
    events.on('input:key', ({ code }) => { if (code === 'F2' && !url.shot) toggle(); });
    events.on('order:accept', () => { if (open) render(); });
    events.on('order:step', () => { if (open) refreshSteps(); });
    if (url.has('devmenu')) events.once('ready', () => setTimeout(() => toggle(true), 200));
    if (window.__hs) window.__hs.devmenu = { toggle, act, get open() { return open; } };
  },
};

function toggle(on = !open) {
  if (on === open) return;
  open = on; menus.flags.dev = on;
  el.style.display = on ? '' : 'none';
  if (on) { render(); wasEnabled = input.enabled; input.enabled = false; input.unlock(); }
  else if (!menus.depth()) input.enabled = url.shot ? false : wasEnabled || true;
}
const msg = (t) => { const m = el.querySelector('.msg'); if (m) m.textContent = t; };
const val = (k) => el.querySelector(`[data-k=${k}]`)?.value;
const setSel = (k, v) => { const s = el.querySelector(`[data-k=${k}]`); if (s) s.value = v; };
const skill = () => +(val('skill') ?? 0.9);

function render() {
  const g = G(), sess = g?.devSession || 'normal', active = g?.active;
  const c0 = CLIENT_IDS.find((id) => CLIENTS[id].tier === S.tier) || 'aldric', o0 = (CLIENTS[c0].orders || [CLIENTS[c0].order])[0];
  el.innerHTML = `<div class="hd"><b>Dev menu</b><span class="sess ${sess}">${sess === 'normal' ? 'NORMAL SESSION' : sess === 'showcase' ? 'SHOWCASE: NOT SAVED' : 'DEV SESSION: NOT SAVED'}</span></div>
    <h4>Progress</h4>
    <div class="r">Tier <select data-k="tier">${opts(Object.values(TIERS).map((t) => [t.id, t.label]), S.tier)}</select><button data-a="tier">Set</button>
      Night <input type="number" data-k="night" min="1" max="30" value="${S.night}"><button data-a="night">Start</button></div>
    <div class="r"><button data-a="gold100">+100 gold</button><button data-a="gold1000">+1000</button><button data-a="unlock">Unlock all</button><button data-a="relock">Reset</button></div>
    <h4>Start an order now</h4>
    <div class="r"><select data-k="client">${opts(CLIENT_IDS.map((id) => [id, `${CLIENTS[id].name} (${TIERS[CLIENTS[id].tier].label})`]), c0)}</select></div>
    <div class="r"><select data-k="weapon">${opts(Object.keys(WEAPONS).map((w) => [w, WEAPONS[w].label]), o0.weapon)}</select>
      <select data-k="element">${opts([...Object.values(ELEMENTS).map((e) => [e.id, e.label]), ['none', 'No element']], o0.element || 'none')}</select>
      <select data-k="steel">${opts(Object.values(STEELS).map((s) => [s.id, s.label]), o0.steel || 'fine')}</select><button data-a="order">Start</button></div>
    <h4>Piece in hand${active ? `: ${active.order.client.name.split(' ').slice(-1)[0]}'s ${WEAPONS[active.order.weapon].label.toLowerCase()}` : ' (none)'}</h4>
    <div class="r"><select data-k="step"></select><button data-a="jump">Jump to step</button><button data-a="test">Test cut</button></div>
    <h4>Bot</h4>
    <div class="r">Skill <input type="range" data-k="skill" min="0.3" max="1" step="0.01" value="${g?.devAuto ?? 0.9}"><span data-v="skill">${(g?.devAuto ?? 0.9).toFixed(2)}</span></div>
    <div class="r"><button data-a="botstep">Bot plays this step</button><label><input type="checkbox" data-k="auto" ${g?.devAuto != null ? 'checked' : ''}>Autoplay every step</label></div>
    <h4>Reveal</h4>
    <div class="r"><select data-k="rvw">${opts(Object.keys(WEAPONS).map((w) => [w, WEAPONS[w].label]), 'longsword')}</select>
      <select data-k="rve">${opts([...Object.values(ELEMENTS).map((e) => [e.id, e.label]), ['none', 'None']], 'frost')}</select>
      <select data-k="rvg">${opts(GRADES.map((x) => [x.id, x.label]), 'legendary')}</select><button data-a="reveal">Play</button></div>
    <h4>World</h4>
    <div class="r">Time of night <input type="range" data-k="tod" min="0" max="1" step="0.01" value="${S.timeOfNight}"></div>
    <div class="r">Snow <input type="range" data-k="snow" min="0" max="1" step="0.01" value="${S.snow}"></div>
    <div class="r"><label><input type="checkbox" data-k="lessons" ${prefs.get('lessons') !== false ? 'checked' : ''}>Lessons</label>
      <button data-a="notes">Unlock all notes</button>
      Quality <select data-k="quality">${opts(['low', 'medium', 'high', 'ultra'].map((q) => [q, q[0].toUpperCase() + q.slice(1)]), quality.get().id)}</select></div>
    <div class="msg"></div>
    <div class="r" style="justify-content:space-between;opacity:.75"><span>F2 closes &middot; H hides all UI &middot; P photo</span><button data-a="close">Close</button></div>`;
  refreshSteps();
}
function refreshSteps() {
  const s = el.querySelector('[data-k=step]'); if (!s) return;
  const j = G()?.active;
  if (!j) { s.innerHTML = '<option>(start an order first)</option>'; return; }
  const cur = G().currentStep(j);
  s.innerHTML = opts(WEAPONS[j.order.weapon].steps.filter((id) => !(STEPS[id].needsElement && !j.order.element)).map((id) => [id, `${STEPS[id].n}. ${STEPS[id].name}${id === cur ? ' (now)' : ''}`]), cur);
}

async function act(a) {
  const g = G(); if (!g) return;
  const busy = () => { if (g.busy || S.mode === 'station') { msg('Busy: finish or leave the current step first (Esc)'); return true; } return false; };
  switch (a) {
    case 'close': toggle(false); break;
    case 'tier': { const t = val('tier'); g.devMark(); S.tier = t; S.reputation = Math.max(S.reputation, TIERS[t].repMin); E.emit('hud:update', UI.view); msg(`Tier: ${TIERS[t].label} (reputation ${S.reputation}); next nights bring these clients`); break; }
    case 'night': {
      if (busy()) return;
      const n = Math.max(1, Math.min(30, Math.round(+val('night') || 1)));
      g.devMark(); g.abandon(); UI.set({ shop: null, nightEnd: null, saves: null });
      if (S.mode === 'menu' && !menus.depth()) fsm.go('explore');
      S.progress.roster = null; S.progress.served = [];
      g.startNight(n); msg(`Night ${n} started`); render(); break;
    }
    case 'gold100': case 'gold1000': g.devMark(); addGold(a === 'gold100' ? 100 : 1000, 'dev'); msg(`Gold: ${S.gold}`); break;
    case 'unlock':
      g.devMark();
      for (const u of UPGRADES) S.upgrades[u.id] = u.levels.length;
      for (const m of MATERIAL_UNLOCKS) S.inventory.unlocks[m.id] = 1;
      E.emit('upgrades:change', { upgrades: S.upgrades }); msg('Every upgrade at its top level, every material unlocked'); break;
    case 'relock': g.devMark(); S.upgrades = {}; S.inventory.unlocks = {}; E.emit('upgrades:change', { upgrades: S.upgrades }); msg('Upgrades and material unlocks reset'); break;
    case 'order': {
      if (busy()) return;
      if (menus.depth()) menus.clear();
      const ok = g.devStartOrder({ client: val('client'), weapon: val('weapon'), element: val('element'), steel: val('steel') });
      msg(ok ? 'Order accepted: the steel is in your tongs' : 'Could not start the order'); render(); break;
    }
    case 'jump': if (busy()) return; msg(g.devJump(val('step')) ? `Jumped to ${STEPS[val('step')]?.name || 'the step'}: go to the glowing station` : 'Start an order first (or finish the hand-over)'); refreshSteps(); break;
    case 'test': if (busy()) return; if (!g.active) { msg('Start an order first'); return; } toggle(false); await g.devTest(); break;
    case 'botstep': msg(activeMinigame() && autoplayActive(skill()) ? 'The bot has the hammer' : 'No step is running: use a station first, or tick Autoplay'); break;
    case 'reveal': {
      if (busy()) return;
      const gid = val('rvg'), q = { crude: 0.2, common: 0.45, fine: 0.7, superior: 0.85, masterwork: 1, legendary: 1 }[gid] ?? 1;
      const el2 = val('rve') === 'none' ? null : val('rve');
      const d = preset(val('rvw'), el2, { steel: q >= 1 ? 'master' : q > 0.6 ? 'fine' : 'common', quality: q, seed: 21 });
      d.overall = gid === 'legendary' ? 0.98 : q * 0.95; d.grade = gid;
      if (menus.depth()) menus.clear();
      toggle(false); await g.devReveal(d, gid); break;
    }
    case 'notes': unlockAllNotes(); msg('Every Smith\'s Notes page is open'); break;
    default: break;
  }
}

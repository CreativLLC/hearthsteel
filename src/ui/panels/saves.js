// Save slots screen: Autosave (written at every night end and after each order) + three manual slots.
// Each row: slot name, night, gold, client tier, play time, best piece (describeWeapon -> weaponName).
// Save here (manual slots; only between orders), Load, Delete (asks twice); New game (asks twice),
// the built-in Showcase row (Load = flow.loadShowcase, a fresh late-game state that is never saved),
// Continue (the autosave), Close. Opens with ui.set({ saves: { canSave, t } }) (shop, settings).
// Actions: events.emit('ui:saves', { action: 'save'|'load'|'delete'|'new'|'continue'|'close', slot, name }).
import { save } from '../../core/save.js';
import { TIERS, GRADES, GRADE_INDEX } from '../../game/data/index.js';
import { weaponName } from '../../weapons/reveal.js';
import { input } from '../../core/input.js';
import { injectKitCss, fmtTime, swallow } from './_pkit.js';

const CSS = `
.hs-saves { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: calc(var(--hs-u) * 74); padding: calc(var(--hs-u) * 0.8) calc(var(--hs-u) * 1.4) calc(var(--hs-u) * 1); z-index: 40; }
.hs-saves .list { padding: calc(var(--hs-u) * 0.8) calc(var(--hs-u) * 1.2); margin-top: calc(var(--hs-u) * 0.6); }
.hs-saves .slot { display: grid; grid-template-columns: calc(var(--hs-u) * 7) 1fr auto; gap: calc(var(--hs-u) * 1); align-items: center; padding: calc(var(--hs-u) * 0.55) 0; border-bottom: 1px solid rgba(90,55,20,0.3); min-height: calc(var(--hs-u) * 5); }
.hs-saves .slot:last-child { border-bottom: 0; }
.hs-saves .slot .id { font-variant: small-caps; font-weight: 700; font-size: calc(var(--hs-u) * 1.2); color: #7a4a18; }
.hs-saves .slot .nm { font-size: calc(var(--hs-u) * 1.25); font-weight: 700; color: #2a1405; }
.hs-saves .slot .nm input { font: inherit; width: 90%; background: rgba(255,250,235,0.6); border: 1px solid rgba(90,55,20,0.5); color: #2a1405; padding: 1px 4px; }
.hs-saves .slot .meta { font-size: calc(var(--hs-u) * 0.95); color: #4a2a0c; margin-top: 2px; }
.hs-saves .slot .empty { font-style: italic; color: #7a5a38; }
.hs-saves .slot .acts { display: flex; gap: calc(var(--hs-u) * 0.4); }
.hs-saves .slot .pk-btn { font-size: calc(var(--hs-u) * 0.95); padding: calc(var(--hs-u) * 0.25) calc(var(--hs-u) * 0.8); }
.hs-saves .ft { display: flex; justify-content: space-between; margin-top: calc(var(--hs-u) * 0.8); gap: calc(var(--hs-u) * 0.6); }
.hs-saves .note { text-align: center; font-size: calc(var(--hs-u) * 0.9); color: var(--hs-text); opacity: 0.8; margin-top: calc(var(--hs-u) * 0.4); }
`;

let el = null, cur = null, armed = null, ev = null;

export default {
  id: 'saves',
  mount(root, { events }) {
    ev = events;
    injectKitCss();
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.className = 'hs-saves pk-frame interactive'; el.style.display = 'none';
    root.appendChild(el); swallow(el);
    for (const k of ['keydown', 'keyup']) el.addEventListener(k, (e) => { if (e.target.tagName === 'INPUT') e.stopPropagation(); });
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      const { a, slot } = b.dataset;
      if ((a === 'delete' || a === 'new') && armed !== a + slot) { armed = a + slot; render(); return; }
      armed = null;
      const name = el.querySelector(`input[data-slot="${slot}"]`)?.value;
      events.emit('ui:saves', { action: a, slot, name });
      if (cur) render();
    });
    events.on('hud:update', (v) => { if (!!v.saves === !!cur && v.saves?.t === cur?.t) return; cur = v.saves || null; armed = null; el.style.display = cur ? '' : 'none'; if (cur) { input.unlock(); render(); } });
    events.on('save:written', () => { if (cur) render(); });
    events.on('ui:escape', () => { if (cur) setTimeout(() => events.emit('ui:saves', { action: 'close' }), 0); });
  },
};

function info(rec) {
  const d = rec.data || {};
  const H = d.progress?.history || [];
  const best = H.reduce((b, h) => (h.overall > (b?.overall ?? -1) ? h : b), null);
  const bestTxt = best ? `${best.piece ? weaponName(best.piece, best.grade) : best.weapon} (${GRADES[GRADE_INDEX[best.grade]]?.label ?? best.grade})` : 'no piece yet';
  return { name: d.slotName || rec.label || 'Saved game', meta: `Night ${d.night ?? 1} &middot; ${d.gold ?? 0} gold &middot; ${TIERS[d.tier]?.label ?? 'Villager'} clients &middot; ${fmtTime(d.playTime)} &middot; best: ${bestTxt}`, at: rec.at ? new Date(rec.at).toLocaleString() : '' };
}

function render() {
  const rows = save.list().filter((r) => r.slot !== 'showcase');
  el.innerHTML = `<div class="pk-kicker">Three slots, the autosave and the Showcase</div><h2 class="pk-title">Saved Games</h2>
    <div class="list pk-sheet">${rows.map((r) => {
      const man = r.slot !== 'auto', I = r.empty ? null : info(r);
      const nm = man && cur?.canSave ? `<input data-slot="${r.slot}" maxlength="28" value="${(I?.name || `Smithy ${r.slot}`).replace(/"/g, '')}">` : (I?.name || '');
      return `<div class="slot"><div class="id">${man ? `Slot ${r.slot}` : 'Autosave'}</div>
        <div>${r.empty ? `${man && cur?.canSave ? `<div class="nm">${nm}</div>` : ''}<div class="empty">Empty</div>` : `<div class="nm">${nm}</div><div class="meta">${I.meta}</div>`}</div>
        <div class="acts">${man ? `<button class="pk-btn" data-a="save" data-slot="${r.slot}" ${cur?.canSave ? '' : 'disabled title="Finish the open orders first"'}>Save here</button>` : ''}
          <button class="pk-btn" data-a="load" data-slot="${r.slot}" ${r.empty ? 'disabled' : ''}>Load</button>
          ${man ? `<button class="pk-btn warn" data-a="delete" data-slot="${r.slot}" ${r.empty ? 'disabled' : ''}>${armed === 'delete' + r.slot ? 'Really delete?' : 'Delete'}</button>` : ''}</div></div>`;
    }).join('')}
      <div class="slot"><div class="id">Showcase</div>
        <div><div class="nm">Showcase <span style="font-weight:400;font-size:.8em">(built in)</span></div><div class="meta">Night 9 &middot; noble and knight clients &middot; every upgrade &middot; a rack of masterwork and legendary pieces &middot; a rush of three rich orders. Starts fresh every time and is never saved.</div></div>
        <div class="acts"><button class="pk-btn" data-a="showcase" data-slot="showcase">Load</button></div></div></div>
    <div class="ft"><button class="pk-btn warn" data-a="new" data-slot="">${armed === 'new' ? 'Start over? Click again' : 'New game'}</button>
      <button class="pk-btn" data-a="continue" ${save.has('auto') ? '' : 'disabled'}>Continue (autosave)</button>
      <button class="pk-btn" data-a="close">Close</button></div>
    <div class="note">${window.__hs?.game?.devSession ? 'This is a dev or Showcase session: it is never saved, your slots stay as they are.' : cur?.canSave ? 'Saving keeps everything up to now.' : 'Manual saves are made between orders (the shop between nights is a good time).'}</div>`;
}

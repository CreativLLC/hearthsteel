// Smith's Notes (Phase 8): a parchment book. Left page: the contents (one tab per craft step, locked
// until the player first starts that step, plus "Grades and Stats" always open). Right page: the page.
// Text: ui/notes-data.js (the loading-screen tips come from the same lines). Unlocks live in prefs
// (notesSeen), like the lessons, so every save slot shares them. A first unlock shows a toast.
import { prefs } from '../../core/prefs.js';
import { menus } from '../menus.js';
import { url } from '../../core/url.js';
import { NOTE_PAGES, GRADES_PAGE, STAT_TEXT } from '../notes-data.js';
import { GRADES, STEELS, STAT_LABELS, STAT_ICONS } from '../../game/data/index.js';
import { injectMenuCss, swallowAll, U } from './_menukit.js';

const CSS = `
.hs-notes { width: calc(var(--hs-u) * 82); height: calc(var(--hs-u) * 46); padding: calc(var(--hs-u) * 0.6) calc(var(--hs-u) * 1.2) calc(var(--hs-u) * 1.2); display: flex; flex-direction: column; }
.hs-notes .book { flex: 1; display: grid; grid-template-columns: 34% 66%; min-height: 0; margin-top: calc(var(--hs-u) * 0.5);
  background: linear-gradient(90deg, rgba(0,0,0,0) 33%, rgba(80,45,10,0.35) 34%, rgba(0,0,0,0) 35.2%), radial-gradient(ellipse at 50% 35%, #f3e4c0 0%, var(--hs-parch) 55%, var(--hs-parch-lo) 100%);
  color: var(--hs-ink); box-shadow: inset 0 0 calc(var(--hs-u) * 2.4) rgba(110,70,20,0.5), 0 0 0 1px #6e5118; border-radius: 3px; }
.hs-notes .toc { padding: calc(var(--hs-u) * 1.2) calc(var(--hs-u) * 1.4); overflow: auto; }
.hs-notes .toc .h { font-variant: small-caps; letter-spacing: 0.12em; color: #7a4a18; font-size: calc(var(--hs-u) * 1.05); margin-bottom: calc(var(--hs-u) * 0.4); }
.hs-notes .tab { display: flex; align-items: baseline; gap: calc(var(--hs-u) * 0.6); width: 100%; text-align: left; background: none; border: 0; border-bottom: 1px dotted rgba(90,55,20,0.35);
  font-family: var(--hs-font); font-size: calc(var(--hs-u) * 1.08); color: #2a1405; padding: calc(var(--hs-u) * 0.32) calc(var(--hs-u) * 0.3); cursor: pointer; pointer-events: auto; }
.hs-notes .tab i { font-style: normal; color: #8a6a40; font-size: 0.8em; width: 1.6em; }
.hs-notes .tab.on { background: rgba(140,90,30,0.18); font-weight: 700; }
.hs-notes .tab.locked { color: #8a7458; font-style: italic; cursor: default; }
.hs-notes .pg { padding: calc(var(--hs-u) * 1.4) calc(var(--hs-u) * 2.6) calc(var(--hs-u) * 1.2) calc(var(--hs-u) * 2.4); overflow: auto; }
.hs-notes .pg .kick { font-size: calc(var(--hs-u) * 0.85); letter-spacing: 0.3em; text-transform: uppercase; color: #8a5a20; }
.hs-notes .pg h3 { margin: calc(var(--hs-u) * 0.2) 0 calc(var(--hs-u) * 0.8); font-size: calc(var(--hs-u) * 2.1); font-variant: small-caps; color: #4a2508; letter-spacing: 0.04em; }
.hs-notes .pg p { margin: 0 0 calc(var(--hs-u) * 0.8); font-size: calc(var(--hs-u) * 1.2); line-height: 1.5; }
.hs-notes .pg p:first-of-type::first-letter { float: left; font-size: 3.1em; line-height: 0.85; margin: 0.06em 0.08em 0 0; color: #7a2a0a; font-weight: 700; }
.hs-notes .pg table { border-collapse: collapse; width: 100%; font-size: calc(var(--hs-u) * 1.05); margin-bottom: calc(var(--hs-u) * 0.8); }
.hs-notes .pg td, .hs-notes .pg th { text-align: left; padding: calc(var(--hs-u) * 0.22) calc(var(--hs-u) * 0.5); border-bottom: 1px solid rgba(90,55,20,0.25); }
.hs-notes .pg th { font-variant: small-caps; color: #7a4a18; }
.hs-notes .pg .st { display: flex; gap: calc(var(--hs-u) * 0.7); align-items: flex-start; margin-bottom: calc(var(--hs-u) * 0.5); font-size: calc(var(--hs-u) * 1.08); line-height: 1.4; }
.hs-notes .pg .st img { width: calc(var(--hs-u) * 2); height: calc(var(--hs-u) * 2); flex: none; }
.hs-notes .sw { display: flex; gap: calc(var(--hs-u) * 0.5); margin-top: calc(var(--hs-u) * 0.4); }
.hs-notes .sw div { flex: 1; text-align: center; font-size: calc(var(--hs-u) * 0.88); line-height: 1.25; }
.hs-notes .sw i { display: block; height: calc(var(--hs-u) * 1.5); border-radius: 2px; box-shadow: inset 0 0 0 1px rgba(40,20,5,0.5), 0 1px 2px rgba(0,0,0,0.3); margin-bottom: 3px; }
.hs-notes .sw b { display: block; font-variant: small-caps; color: #4a2508; } .hs-notes .sw span { color: #6a4a28; }
.hs-notes .ft { display: flex; justify-content: space-between; align-items: center; margin-top: calc(var(--hs-u) * 0.7); font-size: calc(var(--hs-u) * 0.95); }
`;

let el = null, cur = 'grades', events = null;
const ALL = [...NOTE_PAGES, GRADES_PAGE];
const seen = () => prefs.get('notesSeen') || {};
const isOpen = (id) => id === 'grades' || !!seen()[id];

export function unlockAllNotes(on = true) { prefs.set({ notesSeen: on ? Object.fromEntries(NOTE_PAGES.map((p) => [p.id, 1])) : {} }); }

export default {
  id: 'notes',
  mount(root, ctx) {
    events = ctx.events;
    injectMenuCss();
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.className = 'hs-notes pk-frame'; el.style.display = 'none';
    root.appendChild(el); swallowAll(el);
    el.addEventListener('click', (e) => {
      const t = e.target.closest('[data-p]');
      if (t && isOpen(t.dataset.p)) { cur = t.dataset.p; render(); events.emit('sfx', { name: 'page-turn' }); return; }
      if (e.target.closest('[data-a=back]')) menus.back();
    });
    menus.register('notes', { show: () => { if (window.__hsNotesPage) { cur = window.__hsNotesPage; window.__hsNotesPage = null; } if (!isOpen(cur)) cur = 'grades'; render(); el.style.display = ''; }, hide: () => { el.style.display = 'none'; } });
    // a page opens the first time the player starts its step (bots too: harmless)
    events.on('step:start', ({ step }) => {
      if (!step || isOpen(step) || !NOTE_PAGES.some((p) => p.id === step)) return;
      prefs.set({ notesSeen: { ...seen(), [step]: 1 } });
      const p = NOTE_PAGES.find((x) => x.id === step);
      cur = step;
      setTimeout(() => events.emit('ui:toast', { text: `New page in Smith's Notes: ${p.title} (Esc > Smith's Notes)`, ms: 3400 }), 1200);
    });
    if (window.__hs) window.__hs.notes = { unlockAll: unlockAllNotes, page: (id) => { cur = id; if (el.style.display !== 'none') render(); } };
    if (url.has('notes')) events.once('ready', () => { unlockAllNotes(); cur = url.get('notes') || 'temper'; if (!isOpen(cur)) cur = 'temper'; setTimeout(() => (url.shot ? (render(), el.style.display = '') : menus.open('notes')), 200); });
  },
};

function render() {
  const s = seen(), n = NOTE_PAGES.filter((p) => s[p.id]).length;
  const toc = ALL.map((p, i) => {
    const open = isOpen(p.id);
    return `<button class="tab ${p.id === cur ? 'on' : ''} ${open ? '' : 'locked'}" data-p="${p.id}"><i>${i < NOTE_PAGES.length ? toRoman(i + 1) : '&#9733;'}</i>${open ? p.title : 'Not yet learned'}</button>`;
  }).join('');
  el.innerHTML = `<div class="pk-kicker">A smith's notebook</div><h2 class="pk-title">Smith's Notes</h2>
    <div class="book"><div class="toc"><div class="h">Contents</div>${toc}</div><div class="pg">${page(cur)}</div></div>
    <div class="ft"><span>${n} of ${NOTE_PAGES.length} pages learned. New pages open as you work each step.</span><button class="pk-btn" data-a="back">Back</button></div>`;
}

function page(id) {
  if (id === 'grades') {
    const rows = GRADES.map((g, i) => `<tr><td style="color:${g.color};text-shadow:0 1px 0 #0006;font-weight:700">${g.label}</td><td>${Math.round(g.min * 100)}${GRADES[i + 1] ? ` to ${Math.round(GRADES[i + 1].min * 100) - 1}` : ' and up'}</td><td>x${g.mult}</td><td>${'&#9733;'.repeat(g.stars)}</td></tr>`).join('');
    const cap = Object.values(STEELS).map((s) => `${s.label || s.id}: up to ${s.cap ? cap1(s.cap) : 'any grade'}`).join('; ');
    return `<div class="kick">${GRADES_PAGE.kicker}</div><h3>${GRADES_PAGE.title}</h3>
      <p>Every step is scored, and the scores feed four stats. The stats make the overall quality (0 to 100), and the overall makes the grade. The steel sets the ceiling: ${cap}.</p>
      <table><tr><th>Grade</th><th>Overall</th><th>Pay</th><th>Stars</th></tr>${rows}</table>
      ${Object.entries(STAT_TEXT).map(([k, t]) => `<div class="st"><img src="${U(STAT_ICONS[k] + '.png')}" alt=""><div><b>${STAT_LABELS[k]}</b>: ${t}</div></div>`).join('')}
      <p>Meeting the client's wish matters more than raw numbers: it adds a tip and a star.</p>`;
  }
  const p = NOTE_PAGES.find((x) => x.id === id);
  const sw = p.swatch ? `<div class="sw">${p.swatch.map(([n, c, t]) => `<div><i style="background:${c}"></i><b>${n}</b><span>${t}</span></div>`).join('')}</div>` : '';
  return `<div class="kick">${p.kicker}</div><h3>${p.title}</h3>${p.text.map((t) => `<p>${t}</p>`).join('')}${sw}`;
}
function cap1(c) { const g = [...GRADES].reverse().find((x) => x.id === c || x.min <= c); return g ? g.label : c; }
function toRoman(n) { return ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII'][n - 1] || n; }

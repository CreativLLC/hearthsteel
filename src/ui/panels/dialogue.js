// Speech panel (parchment and brass, small, like docs/ref/2-order.png): portrait at the left in a brass
// ring, name + tier plate, the line typed out quickly (one soft tick per word), a "continue" key glyph
// when the line is complete. Drive with ui.set({ dialogue: { key, id, name, tier, portrait, text, hint } })
// or { dialogue: null }. Emits dialogue:word { i, n }, dialogue:typed { key }; listens to dialogue:skip.
// The waiting logic (advance with primary / E) is src/characters/dialogue.js say().
import { TIERS } from '../../game/data/index.js';
import { mgInput } from '../../minigames/kit/input.js';
import { kitLayer } from '../../minigames/kit/style.js';

const base = import.meta.env.BASE_URL;
const U = (f) => `${base}ui/${f}`;
const CSS = `
.hs-say { position: absolute; left: 50%; bottom: calc(var(--hs-u) * 3.2); transform: translateX(-50%); width: calc(var(--hs-u) * 50); min-height: calc(var(--hs-u) * 9.6);
  padding: calc(var(--hs-u) * 1.7) calc(var(--hs-u) * 2.6) calc(var(--hs-u) * 1.5) calc(var(--hs-u) * 11.2); box-sizing: border-box; color: var(--hs-ink);
  background: url(${U('panel_parchment.png')}) center / 100% 100% no-repeat; filter: drop-shadow(0 calc(var(--hs-u) * 0.6) calc(var(--hs-u) * 1.2) rgba(0,0,0,0.7));
  animation: hs-say-in 0.28s cubic-bezier(.2,1.3,.4,1); }
.hs-say.out { animation: hs-say-out 0.2s ease-in forwards; }
@keyframes hs-say-in { from { opacity: 0; transform: translate(-50%, 18%) scale(0.97); } to { opacity: 1; transform: translateX(-50%); } }
@keyframes hs-say-out { to { opacity: 0; transform: translate(-50%, 10%); } }
.hs-say::before { content: ''; position: absolute; left: 3%; right: 3%; top: 4%; height: 3px; border-radius: 2px; opacity: 0.75;
  background: linear-gradient(90deg, transparent, var(--hs-brass) 15%, var(--hs-brass-hi) 50%, var(--hs-brass) 85%, transparent); }
.hs-say .pt { position: absolute; left: calc(var(--hs-u) * 1.2); top: 50%; transform: translateY(-50%); width: calc(var(--hs-u) * 8.6); height: calc(var(--hs-u) * 8.6);
  border-radius: 50%; overflow: hidden; background: radial-gradient(circle at 50% 38%, #5a4030 0%, #2a1a10 70%);
  box-shadow: 0 0 0 calc(var(--hs-u) * 0.3) var(--hs-brass), 0 0 0 calc(var(--hs-u) * 0.48) #3a2410, 0 0 0 calc(var(--hs-u) * 0.62) var(--hs-brass-lo), 0 4px 10px rgba(0,0,0,0.55); }
.hs-say .pt img { width: 100%; height: 100%; object-fit: cover; display: block; }
.hs-say .nm { position: absolute; left: calc(var(--hs-u) * 10.4); top: calc(var(--hs-u) * -1.5); padding: calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 1.4);
  background: var(--hs-plate-bg); border: 2px solid var(--hs-brass); box-shadow: inset 0 0 0 2px #120b06, inset 0 0 0 3px var(--hs-brass-lo), var(--hs-shadow);
  color: var(--hs-brass-hi); font-variant: small-caps; letter-spacing: 0.05em; font-size: calc(var(--hs-u) * 1.25); white-space: nowrap; }
.hs-say .nm small { color: var(--hs-text); opacity: 0.75; font-size: 0.78em; letter-spacing: 0.12em; margin-left: 0.6em; text-transform: uppercase; font-variant: normal; }
.hs-say .tx { font-size: calc(var(--hs-u) * 1.42); line-height: 1.42; font-style: italic; color: #2e1a08; min-height: 2.8em; }
.hs-say .tx .w { opacity: 0; transition: opacity 0.12s; } .hs-say .tx .w.on { opacity: 1; }
.hs-say .nx { position: absolute; right: calc(var(--hs-u) * 2); bottom: calc(var(--hs-u) * 0.7); font-size: calc(var(--hs-u) * 0.95); color: #5a3510; opacity: 0; transition: opacity 0.2s; }
.hs-say.typed .nx { opacity: 1; animation: hs-say-nx 1s ease-in-out infinite alternate; }
.hs-say .nx .mg-kbd { color: #fff4d6; }
@keyframes hs-say-nx { from { transform: translateX(0); } to { transform: translateX(3px); } }
`;

const WPS = 13; // words per second (quick, readable)
let el = null, events = null, cur = null, words = [], shown = 0, acc = 0, typed = false;

export default {
  id: 'dialogue',
  mount(root, ctx) {
    kitLayer();
    events = ctx.events;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.className = 'hs-say'; el.style.display = 'none'; root.appendChild(el);
    events.on('hud:update', (v) => render(v.dialogue));
    events.on('dialogue:skip', () => { if (cur && !typed) { shown = words.length; flush(); } });
  },
  update(dt) {
    if (!cur || typed) return;
    acc += dt * WPS;
    while (acc >= 1 && shown < words.length) { acc -= 1; shown++; events.emit('dialogue:word', { i: shown, n: words.length }); }
    flush();
  },
};

function flush() {
  const ws = el.querySelectorAll('.tx .w');
  ws.forEach((w, i) => w.classList.toggle('on', i < shown));
  if (shown >= words.length && !typed) { typed = true; el.classList.add('typed'); events.emit('dialogue:typed', { key: cur.key }); }
}

function render(d) {
  if (!d) {
    if (cur) { const e = el; e.classList.add('out'); cur = null; setTimeout(() => { if (!cur) { e.style.display = 'none'; e.classList.remove('out'); } }, 200); }
    return;
  }
  if (cur && cur.key === d.key) return;
  cur = d; typed = false; shown = d.instant ? 1e9 : 0; acc = 0.6;
  words = d.text.split(/\s+/).filter(Boolean);
  shown = Math.min(shown, words.length);
  el.classList.remove('out', 'typed');
  el.style.display = '';
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  el.innerHTML = `
    <div class="pt">${d.portrait ? `<img src="${d.portrait}" alt="" onerror="this.remove()">` : ''}</div>
    <div class="nm">${d.name}<small>${TIERS[d.tier]?.label ?? ''}</small></div>
    <div class="tx">${words.map((w) => `<span class="w">${w}</span>`).join(' ')}</div>
    <div class="nx">${d.hint ?? `${mgInput.prompt('primary')}<span class="mg-kbd">E</span>`} &#9656;</div>`;
  flush();
}

// Credits (Phase 8): CREDITS.md itself, imported as text at build time (vite ?raw), so the screen and
// the file can never differ; plus the line "Built by Claude (Anthropic) from a brief by Drew".
// A tiny markdown reader: # / ## headings, - and nested - lists, `code`, bare URLs as links.
import creditsMd from '../../../CREDITS.md?raw';
import { menus } from '../menus.js';
import { url } from '../../core/url.js';
import { injectMenuCss, swallowAll } from './_menukit.js';

const CSS = `
.hs-credits { width: calc(var(--hs-u) * 70); height: calc(var(--hs-u) * 48); padding: calc(var(--hs-u) * 0.6) calc(var(--hs-u) * 1.2) calc(var(--hs-u) * 1.2); display: flex; flex-direction: column; }
.hs-credits .by { text-align: center; font-size: calc(var(--hs-u) * 1.35); color: var(--hs-brass-hi); margin: calc(var(--hs-u) * 0.2) 0 calc(var(--hs-u) * 0.4); font-style: italic; }
.hs-credits .body { flex: 1; min-height: 0; overflow-y: auto; padding: calc(var(--hs-u) * 1.2) calc(var(--hs-u) * 2.2); font-size: calc(var(--hs-u) * 1.02); line-height: 1.5; pointer-events: auto; }
.hs-credits .body h2 { font-size: calc(var(--hs-u) * 1.5); font-variant: small-caps; color: #6a3a10; margin: calc(var(--hs-u) * 0.9) 0 calc(var(--hs-u) * 0.3); border-bottom: 1px solid rgba(90,55,20,0.35); }
.hs-credits .body h2:first-child { margin-top: 0; }
.hs-credits .body p { margin: 0 0 calc(var(--hs-u) * 0.5); }
.hs-credits .body ul { margin: 0 0 calc(var(--hs-u) * 0.4); padding-left: calc(var(--hs-u) * 1.6); }
.hs-credits .body li { margin-bottom: calc(var(--hs-u) * 0.25); }
.hs-credits .body code { font-family: inherit; font-size: 0.92em; background: rgba(120,80,30,0.14); padding: 0 0.25em; border-radius: 2px; }
.hs-credits .body a { color: #6a2a08; word-break: break-all; }
.hs-credits .ft { display: flex; justify-content: space-between; align-items: center; margin-top: calc(var(--hs-u) * 0.7); font-size: calc(var(--hs-u) * 0.9); }
`;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/(https?:\/\/[^\s)]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');

export function creditsHtml(md = creditsMd) {
  let out = '', depth = 0;
  const close = (to) => { while (depth > to) { out += '</li></ul>'; depth--; } };
  for (const raw of md.split('\n')) {
    if (!raw.trim()) continue;
    if (/^# /.test(raw)) continue;                  // the file title: the panel has its own
    const h = raw.match(/^##\s+(.*)/);
    if (h) { close(0); out += `<h2>${inline(h[1])}</h2>`; continue; }
    const li = raw.match(/^(\s*)-\s+(.*)/);
    if (li) {
      const d = Math.floor(li[1].length / 2) + 1;
      if (d > depth) { while (depth < d) { out += '<ul><li>'; depth++; } } else { close(d); out += '</li><li>'; }
      out += inline(li[2]);
      continue;
    }
    close(0); out += `<p>${inline(raw)}</p>`;
  }
  close(0);
  return out;
}

let el = null;
export default {
  id: 'credits',
  mount(root, { events }) {
    injectMenuCss();
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.className = 'hs-credits pk-frame'; el.style.display = 'none';
    el.innerHTML = `<div class="pk-kicker">Hearthsteel</div><h2 class="pk-title">Credits</h2><div class="by">Built by Claude (Anthropic) from a brief by Drew</div>
      <div class="body pk-sheet">${creditsHtml()}</div>
      <div class="ft"><span>The same list as CREDITS.md in the game folder.</span><button class="pk-btn" data-a="back">Back</button></div>`;
    root.appendChild(el); swallowAll(el);
    el.addEventListener('click', (e) => { if (e.target.closest('[data-a=back]')) menus.back(); });
    menus.register('credits', { show: () => { el.style.display = ''; el.querySelector('.body').scrollTop = 0; }, hide: () => { el.style.display = 'none'; } });
    if (url.has('credits')) events.once('ready', () => setTimeout(() => (url.shot ? (el.style.display = '') : menus.open('credits')), 200));
  },
};

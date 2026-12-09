// End-of-night summary card: a calm parchment card at dawn. Orders done (and clients who left), gold
// earned, reputation stars, tier progress, the best piece of the night. E / Space / Enter / the button
// continue to the shop (events 'ui:continue').
// Drive with ui.set({ nightEnd: { night, orders, left, gold, earned, stars, rep, tier, next {label, k}, best {name, grade, gradeId, client, price} } }).
import { GRADES, GRADE_INDEX } from '../../game/data/index.js';
import { injectKitCss, U, swallow } from './_pkit.js';

const CSS = `
.hs-nightend { position: absolute; left: 50%; top: 47%; transform: translate(-50%, -50%); width: calc(var(--hs-u) * 44); padding: calc(var(--hs-u) * 2.6) calc(var(--hs-u) * 3.2) calc(var(--hs-u) * 2);
  color: var(--hs-ink); background: url(${U('panel_parchment.png')}) center / 100% 100% no-repeat; pointer-events: auto;
  filter: drop-shadow(0 calc(var(--hs-u) * 0.8) calc(var(--hs-u) * 1.6) rgba(0,0,0,0.8)); animation: hs-ne-in 1.1s ease-out both; }
@keyframes hs-ne-in { from { opacity: 0; transform: translate(-50%, -47%); } to { opacity: 1; transform: translate(-50%, -50%); } }
.hs-nightend .kicker { text-align: center; font-size: calc(var(--hs-u) * 0.95); letter-spacing: 0.35em; text-transform: uppercase; color: #7a4a18; }
.hs-nightend h2 { margin: calc(var(--hs-u) * 0.2) 0 0; text-align: center; font-size: calc(var(--hs-u) * 2.4); font-variant: small-caps; color: #2a1405; }
.hs-nightend .sub { text-align: center; font-style: italic; color: #4a2a0c; font-size: calc(var(--hs-u) * 1.1); }
.hs-nightend .rule { height: calc(var(--hs-u) * 1.4); background: url(${U('divider.png')}) center / contain no-repeat; margin: calc(var(--hs-u) * 0.5) 0; }
.hs-nightend .rows { display: grid; grid-template-columns: 1fr auto; gap: calc(var(--hs-u) * 0.25) calc(var(--hs-u) * 2); font-size: calc(var(--hs-u) * 1.25); }
.hs-nightend .rows > span { border-bottom: 1px solid rgba(90,55,20,0.22); padding: calc(var(--hs-u) * 0.15) 0; }
.hs-nightend .rows b { text-align: right; font-variant-numeric: tabular-nums; border-bottom: 1px solid rgba(90,55,20,0.22); }
.hs-nightend .rows img { width: 1.15em; vertical-align: -0.2em; }
.hs-nightend .best { display: grid; grid-template-columns: calc(var(--hs-u) * 6) 1fr; gap: calc(var(--hs-u) * 1.2); align-items: center; margin-top: calc(var(--hs-u) * 0.6); }
.hs-nightend .best .stamp { width: calc(var(--hs-u) * 6); height: calc(var(--hs-u) * 6); background: url(${U('stamp_grade.png')}) center / contain no-repeat; display: flex; align-items: center; justify-content: center; transform: rotate(-7deg); }
.hs-nightend .best .stamp b { font-size: calc(var(--hs-u) * 2.2); color: #ffeec0; text-shadow: 0 2px 0 #3a1a00, 0 0 calc(var(--hs-u) * 0.6) var(--gc); }
.hs-nightend .best .nm { font-size: calc(var(--hs-u) * 1.35); font-variant: small-caps; font-weight: 700; color: #2a1405; }
.hs-nightend .best .cl { font-size: calc(var(--hs-u) * 1.0); font-style: italic; color: #4a2a0c; }
.hs-nightend .tier { margin-top: calc(var(--hs-u) * 0.8); font-size: calc(var(--hs-u) * 1.0); }
.hs-nightend .go { text-align: center; margin-top: calc(var(--hs-u) * 1.2); }
`;

let el = null, cur = null;

export default {
  id: 'night-end',
  mount(root, { events }) {
    injectKitCss();
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.className = 'hs-nightend interactive'; el.style.display = 'none';
    root.appendChild(el); swallow(el);
    el.addEventListener('click', (e) => { if (e.target.closest('[data-a=go]')) events.emit('ui:continue'); });
    events.on('hud:update', (v) => { if (v.nightEnd === cur) return; cur = v.nightEnd || null; el.style.display = cur ? '' : 'none'; if (cur) render(cur); });
  },
};

function render(n) {
  const g = n.best ? GRADES[GRADE_INDEX[n.best.gradeId]] : null;
  const star = `<img src="${U('icon_star.png')}" alt="">`;
  el.innerHTML = `
    <div class="kicker">Night ${n.night} is over</div><h2>Dawn over the forge</h2>
    <div class="sub">The fire settles to embers. The street is quiet under fresh snow.</div>
    <div class="rule"></div>
    <div class="rows">
      <span>Orders done</span><b>${n.orders}${n.left ? ` <small>(${n.left} left)</small>` : ''}</b>
      <span>Gold earned</span><b>+${n.earned} <span class="pk-coin"></span></b>
      <span>In the purse</span><b>${n.total} <span class="pk-coin"></span></b>
      <span>Reputation</span><b>+${Math.round(n.stars)} ${star}</b>
    </div>
    ${n.best ? `<div class="best"><div class="stamp" style="--gc:${g.color}"><b>${g.letter}</b></div><div><div class="nm">${n.best.name}</div><div class="cl">${g.label} &middot; for ${n.best.client} &middot; ${n.best.price} gold</div></div></div>` : ''}
    <div class="tier">${n.tier} clients &middot; ${Math.round(n.rep)} stars${n.next ? ` &middot; ${n.next.label}s at ${n.next.need}` : ''}
      ${n.next ? `<div class="pk-bar" style="margin-top:4px"><i style="width:${Math.round(n.next.k * 100)}%"></i></div>` : ''}</div>
    <div class="go"><button class="pk-btn big" data-a="go"><kbd>E</kbd> To the shop</button></div>`;
}

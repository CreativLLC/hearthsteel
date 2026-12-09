// Pay / result screen after the test cut: grade stamp, the client's reaction, the four stats, the wish,
// the price breakdown (base x grade x client tier + wish tip) with a coin tick-up, reputation stars.
// Drive with ui.set({ pay: { client, role, weapon, element, grade { label, letter, color, capped },
//   overall, stats, wish { text, met }, price { base, gradeMult, tierMult, subtotal, tip, total }, stars, reaction } }).
import { STATS, STAT_LABELS, STAT_ICONS, ELEMENTS } from '../../game/data/index.js';

import { kitLayer } from '../../minigames/kit/style.js';

const base = import.meta.env.BASE_URL;
const U = (f) => `${base}ui/${f}`;
const CSS = `
.hs-pay { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: calc(var(--hs-u) * 50); color: var(--hs-ink);
  padding: calc(var(--hs-u) * 2.8) calc(var(--hs-u) * 3.4) calc(var(--hs-u) * 2.2); background: url(${U('panel_parchment.png')}) center / 100% 100% no-repeat;
  filter: drop-shadow(0 calc(var(--hs-u) * 0.8) calc(var(--hs-u) * 1.6) rgba(0,0,0,0.8)); animation: hs-pay-in 0.45s cubic-bezier(.2,1.2,.4,1); }
@keyframes hs-pay-in { from { opacity: 0; transform: translate(-50%, -46%) scale(0.95); } to { opacity: 1; transform: translate(-50%, -50%); } }
.hs-pay .kicker { text-align: center; font-size: calc(var(--hs-u) * 0.95); letter-spacing: 0.35em; text-transform: uppercase; color: #7a4a18; }
.hs-pay h2 { margin: calc(var(--hs-u) * 0.2) 0 0; text-align: center; font-size: calc(var(--hs-u) * 2.4); font-variant: small-caps; letter-spacing: 0.05em; color: #2a1405; }
.hs-pay .quote { text-align: center; font-style: italic; font-size: calc(var(--hs-u) * 1.2); color: #4a2a0c; margin: calc(var(--hs-u) * 0.3) auto 0; max-width: 90%; line-height: 1.4; }
.hs-pay .rule { height: calc(var(--hs-u) * 1.5); background: url(${U('divider.png')}) center / contain no-repeat; margin: calc(var(--hs-u) * 0.6) 0; }
.hs-pay .cols { display: grid; grid-template-columns: calc(var(--hs-u) * 15) 1fr; gap: calc(var(--hs-u) * 2.6); align-items: center; }
.hs-pay .stamp { width: calc(var(--hs-u) * 13); height: calc(var(--hs-u) * 13); margin: 0 auto; background: url(${U('stamp_grade.png')}) center / contain no-repeat;
  display: flex; flex-direction: column; align-items: center; justify-content: center; transform: rotate(-7deg); animation: mg-stamp 0.5s 0.25s cubic-bezier(.3,1.8,.5,1) both; }
.hs-pay .stamp b { font-size: calc(var(--hs-u) * 4.2); line-height: 1; color: #ffeec0; text-shadow: 0 2px 0 #3a1a00, 0 0 calc(var(--hs-u) * 1) var(--gc); }
.hs-pay .stamp span { font-size: calc(var(--hs-u) * 0.95); font-variant: small-caps; letter-spacing: 0.04em; margin-top: calc(var(--hs-u) * 0.2); color: #f3d98a; text-shadow: 0 1px 0 #000; }
.hs-pay .capped { text-align: center; font-size: calc(var(--hs-u) * 0.9); font-style: italic; color: #7a3a10; margin-top: calc(var(--hs-u) * 0.4); }
.hs-pay .stars { display: flex; justify-content: center; gap: calc(var(--hs-u) * 0.2); margin-top: calc(var(--hs-u) * 0.6); }
.hs-pay .stars img { width: calc(var(--hs-u) * 2); height: calc(var(--hs-u) * 2); }
.hs-pay .stars img.off { filter: grayscale(1) brightness(0.45); opacity: 0.6; }
.hs-pay .stat { display: grid; grid-template-columns: calc(var(--hs-u) * 1.7) calc(var(--hs-u) * 10) 1fr calc(var(--hs-u) * 3); align-items: center; gap: calc(var(--hs-u) * 0.6); font-size: calc(var(--hs-u) * 1.05); }
.hs-pay .stat img { width: calc(var(--hs-u) * 1.6); height: calc(var(--hs-u) * 1.6); }
.hs-pay .stat .bar { height: calc(var(--hs-u) * 0.6); border-radius: 3px; background: rgba(60,35,10,0.25); box-shadow: inset 0 0 0 1px rgba(90,55,20,0.5); overflow: hidden; }
.hs-pay .stat .bar i { display: block; height: 100%; background: linear-gradient(90deg, #8a5a1a, #e0a83a); }
.hs-pay .stat .n { text-align: right; font-weight: 700; }
.hs-pay .wish { margin: calc(var(--hs-u) * 0.6) 0; font-size: calc(var(--hs-u) * 1.1); }
.hs-pay .wish .ok { color: #2f6a1a; font-weight: 700; } .hs-pay .wish .no { color: #9a2a10; font-weight: 700; }
.hs-pay table { width: 100%; border-collapse: collapse; font-size: calc(var(--hs-u) * 1.15); }
.hs-pay td { padding: calc(var(--hs-u) * 0.18) 0; border-bottom: 1px solid rgba(90,55,20,0.22); }
.hs-pay td:last-child { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
.hs-pay tr.total td { border-bottom: 0; border-top: 2px solid rgba(90,55,20,0.55); font-size: calc(var(--hs-u) * 1.7); padding-top: calc(var(--hs-u) * 0.4); font-variant: small-caps; }
.hs-pay tr.total img { width: calc(var(--hs-u) * 1.9); vertical-align: middle; margin-left: 0.3em; }
.hs-pay .go { margin-top: calc(var(--hs-u) * 1); text-align: center; font-size: calc(var(--hs-u) * 1.05); color: #5a3510; }
.hs-pay .go .mg-kbd { color: #fff4d6; }
`;

let el = null, lastKey = '', tick = null;

export default {
  id: 'pay-screen',
  mount(root, { events }) {
    kitLayer(); // shared key-glyph styles
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.className = 'hs-pay'; el.style.display = 'none'; root.appendChild(el);
    events.on('hud:update', (v) => render(v.pay));
  },
  update(dt) {
    if (!tick) return;
    tick.t += dt;
    const k = Math.min(1, Math.max(0, (tick.t - 0.6) / 1.2));
    const v = Math.round(tick.to * (1 - Math.pow(1 - k, 3)));
    if (v !== tick.shown) { tick.shown = v; tick.el.textContent = `${v} g`; }
    if (k >= 1) tick = null;
  },
};

function render(p) {
  if (!p) { el.style.display = 'none'; lastKey = ''; tick = null; return; }
  const key = JSON.stringify(p);
  if (key === lastKey) return;
  lastKey = key;
  el.style.display = '';
  const E = p.element ? ELEMENTS[p.element] : null;
  const pr = p.price;
  const stars = Array.from({ length: 5 }, (_, i) => `<img class="${i < p.stars ? '' : 'off'}" src="${U('icon_star.png')}" alt="">`).join('');
  const stats = STATS.filter((s) => p.stats[s] != null).map((s) => `<div class="stat"><img src="${U(STAT_ICONS[s] + '.png')}" alt=""><span>${STAT_LABELS[s]}</span><div class="bar"><i style="width:${Math.round(p.stats[s] * 100)}%"></i></div><span class="n">${Math.round(p.stats[s] * 100)}</span></div>`).join('');
  el.innerHTML = `
    <div class="kicker">Payment &middot; ${E ? E.label + ' ' : ''}${p.weapon}</div>
    <h2>${p.client}</h2>
    ${p.reaction ? `<div class="quote">&ldquo;${p.reaction}&rdquo;</div>` : ''}
    <div class="rule"></div>
    <div class="cols">
      <div><div class="stamp" style="--gc:${p.grade.color}"><b>${p.grade.letter}</b><span>${p.grade.label}</span></div>
        ${p.grade.capped ? '<div class="capped">Capped by the steel</div>' : ''}
        <div class="stars">${stars}</div></div>
      <div>${stats}
        <div class="wish">Wish: <i>${p.wish.text}</i> &nbsp; ${p.wish.met ? '<span class="ok">Met</span>' : '<span class="no">Not met</span>'}</div>
        <table>
          <tr><td>Order base</td><td>${pr.base} g</td></tr>
          <tr><td>Grade: ${p.grade.label}</td><td>&times; ${pr.gradeMult}</td></tr>
          <tr><td>Client tier</td><td>&times; ${pr.tierMult}</td></tr>
          <tr><td>Wish tip</td><td>${pr.tip ? '+ ' + pr.tip + ' g' : '&ndash;'}</td></tr>
          <tr class="total"><td>Total<img src="${U('icon_coin.png')}" alt=""></td><td class="tot">0 g</td></tr>
        </table></div>
    </div>
    <div class="go"><span class="mg-kbd">LMB</span><span class="mg-or">or</span><span class="mg-kbd">Space</span> take the payment</div>`;
  tick = { t: 0, to: pr.total, shown: -1, el: el.querySelector('.tot') };
  if (p.static) { tick.t = 9; }
}

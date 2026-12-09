// The order card at the counter (like docs/ref/2-order.png): parchment with brass medallion,
// portrait slot (placeholder until Phase 6), client name and story line, weapon, element, wish, pay.
// Drive with ui.set({ orderCard: orderCardData(order) }) or { orderCard: null }. Accept: primary / E.
import { ELEMENTS, WEAPONS, STEELS, TIERS } from '../../game/data/index.js';
import { mgInput } from '../../minigames/kit/input.js';

import { kitLayer } from '../../minigames/kit/style.js';

const base = import.meta.env.BASE_URL;
const U = (f) => `${base}ui/${f}`;
const CSS = `
.hs-order { position: absolute; right: 5%; top: 50%; transform: translateY(-50%) rotate(0.6deg); width: calc(var(--hs-u) * 31); color: var(--hs-ink);
  padding: calc(var(--hs-u) * 4.2) calc(var(--hs-u) * 3) calc(var(--hs-u) * 2.4); background: url(${U('panel_parchment.png')}) center / 100% 100% no-repeat;
  filter: drop-shadow(0 calc(var(--hs-u) * 0.8) calc(var(--hs-u) * 1.4) rgba(0,0,0,0.75)); animation: hs-order-in 0.45s cubic-bezier(.2,1.2,.4,1); }
@keyframes hs-order-in { from { opacity: 0; transform: translateY(-46%) rotate(3deg) scale(0.94); } to { opacity: 1; transform: translateY(-50%) rotate(0.6deg); } }
.hs-order::before, .hs-order::after { content: ''; position: absolute; left: 3%; right: 3%; height: 4px; border-radius: 2px;
  background: linear-gradient(90deg, transparent, var(--hs-brass) 15%, var(--hs-brass-hi) 50%, var(--hs-brass) 85%, transparent); opacity: 0.8; }
.hs-order::before { top: 2.2%; } .hs-order::after { bottom: 2.2%; }
.hs-order .medal { position: absolute; left: 50%; top: calc(var(--hs-u) * -2.6); width: calc(var(--hs-u) * 6); height: calc(var(--hs-u) * 6); transform: translateX(-50%);
  background: url(${U('medallion.png')}) center / contain no-repeat; display: flex; align-items: center; justify-content: center; }
.hs-order .medal img { width: 58%; height: 58%; }
.hs-order .tier { text-align: center; font-size: calc(var(--hs-u) * 0.9); letter-spacing: 0.35em; text-transform: uppercase; color: #7a4a18; }
.hs-order .who { display: flex; align-items: center; gap: calc(var(--hs-u) * 1.2); margin: calc(var(--hs-u) * 0.8) 0 calc(var(--hs-u) * 0.6); }
.hs-order .portrait { flex: none; width: calc(var(--hs-u) * 6.4); height: calc(var(--hs-u) * 6.4); border-radius: 50%; position: relative; overflow: hidden;
  background: radial-gradient(circle at 50% 38%, #5a4030 0%, #2a1a10 70%); box-shadow: 0 0 0 calc(var(--hs-u) * 0.25) var(--hs-brass), 0 0 0 calc(var(--hs-u) * 0.4) #3a2410, 0 3px 8px rgba(0,0,0,0.5); }
.hs-order .portrait img { width: 100%; height: 100%; object-fit: cover; }
.hs-order .portrait .sil { position: absolute; left: 50%; bottom: -12%; width: 70%; height: 88%; transform: translateX(-50%);
  background: radial-gradient(circle at 50% 26%, #1a100a 0 22%, transparent 23%), radial-gradient(ellipse at 50% 100%, #1a100a 0 55%, transparent 56%); opacity: 0.9; }
.hs-order .name { font-size: calc(var(--hs-u) * 2.1); font-weight: 700; font-variant: small-caps; letter-spacing: 0.04em; color: #2a1405; line-height: 1.05; }
.hs-order .role { font-size: calc(var(--hs-u) * 1.05); font-style: italic; color: #6a3a10; }
.hs-order .story { font-size: calc(var(--hs-u) * 1.12); font-style: italic; line-height: 1.42; color: #3a220c; }
.hs-order .rule { height: calc(var(--hs-u) * 1.5); background: url(${U('divider.png')}) center / contain no-repeat; margin: calc(var(--hs-u) * 0.7) 0 calc(var(--hs-u) * 0.4); }
.hs-order .row { display: flex; align-items: center; gap: calc(var(--hs-u) * 0.8); font-size: calc(var(--hs-u) * 1.2); padding: calc(var(--hs-u) * 0.32) 0; border-bottom: 1px solid rgba(90,55,20,0.2); }
.hs-order .row img { width: calc(var(--hs-u) * 2); height: calc(var(--hs-u) * 2); }
.hs-order .row .k { width: calc(var(--hs-u) * 7.5); flex: none; color: #6a3a10; font-variant: small-caps; letter-spacing: 0.06em; }
.hs-order .row .v { font-weight: 600; color: #2a1405; }
.hs-order .row.wish .v { font-style: italic; color: #5a1a08; }
.hs-order .pay { margin-top: calc(var(--hs-u) * 0.9); text-align: center; font-size: calc(var(--hs-u) * 1.7); font-variant: small-caps; letter-spacing: 0.08em; font-weight: 700; color: #2a1405; }
.hs-order .pay small { display: block; font-size: 0.6em; font-weight: 400; letter-spacing: 0.04em; font-variant: normal; color: #6a3a10; }
.hs-order .act { margin-top: calc(var(--hs-u) * 1.1); display: flex; justify-content: center; gap: calc(var(--hs-u) * 2); font-size: calc(var(--hs-u) * 1.1); color: #4a2c10; }
.hs-order .act .mg-kbd { color: #fff4d6; }
`;

let el = null, lastKey = '';

export default {
  id: 'order-card',
  mount(root, { events }) {
    kitLayer(); // shared key-glyph styles
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.className = 'hs-order'; el.style.display = 'none'; root.appendChild(el);
    events.on('hud:update', (v) => render(v.orderCard));
  },
};

function render(o) {
  if (!o) { el.style.display = 'none'; lastKey = ''; return; }
  const key = JSON.stringify(o);
  if (key === lastKey) return;
  lastKey = key;
  el.style.display = '';
  const W = WEAPONS[o.weapon], E = o.element ? ELEMENTS[o.element] : null;
  el.innerHTML = `
    <div class="medal"><img src="${U((E ? E.icon : W.icon) + '.png')}" alt=""></div>
    <div class="tier">${TIERS[o.tier]?.label ?? o.tier} &middot; Order</div>
    <div class="who"><div class="portrait">${o.portrait ? `<img src="${o.portrait}" alt="">` : '<div class="sil"></div>'}</div>
      <div><div class="name">${o.name}</div><div class="role">${o.role}</div></div></div>
    <div class="story">&ldquo;${o.story}&rdquo;</div>
    <div class="rule"></div>
    <div class="row"><img src="${U(W.icon + '.png')}" alt=""><span class="k">Weapon</span><span class="v">${E ? E.label + ' ' : ''}${W.label}</span></div>
    ${E ? `<div class="row"><img src="${U(E.icon + '.png')}" alt=""><span class="k">Element</span><span class="v">${E.label}</span></div>` : ''}
    <div class="row wish"><img src="${U('icon_star.png')}" alt=""><span class="k">Wish</span><span class="v">${o.wish}</span></div>
    <div class="row"><img src="${U('icon_hammer.png')}" alt=""><span class="k">Steel</span><span class="v">${STEELS[o.steel]?.label ?? o.steel} or better</span></div>
    <div class="row"><img src="${U('icon_coin.png')}" alt=""><span class="k">Deposit</span><span class="v">${o.budget} gold for materials</span></div>
    <div class="pay">Reward ${o.base} Gold<small>times the grade of your work</small></div>
    <div class="act"><span>${mgInput.prompt('primary')}<span class="mg-kbd">E</span> Accept</span><span>${mgInput.prompt('esc')} Not yet</span></div>`;
}

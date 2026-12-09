// Between-nights shop: full-screen brass-framed ledger with three tabs: Upgrades (10 upgrades, owned
// levels as pips, what the next level does, price, cannot-afford state), Materials (one-time unlocks +
// the per-order prices at the bench) and the Ledger (gold, reputation, tier progress, record).
// Footer: gold, Save game (opens the saves screen), "Begin night N".
// Drive with ui.set({ shop: { night } }) (flow.openShop). Actions go out as events.emit('ui:shop', { action: 'buy'|'begin'|'saves', kind, id }).
import { UPGRADES, MATERIAL_UNLOCKS } from '../../game/data/progression.js';
import { TIERS, STEELS, ORES, STEEL_ORDER, GRADES, GRADE_INDEX } from '../../game/data/index.js';
import { upgradeOffer, materialOffer, unlockedMaterials, TIER_ORDER } from '../../game/progression.js';
import { weaponName } from '../../weapons/reveal.js';
import { input } from '../../core/input.js';
import { injectKitCss, U, stars, fmtTime, swallow } from './_pkit.js';

const CSS = `
.hs-shop { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: calc(var(--hs-u) * 88); height: calc(var(--hs-u) * 49);
  display: flex; flex-direction: column; padding: calc(var(--hs-u) * 0.6) calc(var(--hs-u) * 1.4) calc(var(--hs-u) * 0.8); animation: hs-pay-in 0.4s ease-out; }
.hs-shop .hd { display: grid; grid-template-columns: 1fr auto 1fr; align-items: end; }
.hs-shop .hd .gold { justify-self: start; font-size: calc(var(--hs-u) * 1.5); color: #fff0c8; font-variant: small-caps; }
.hs-shop .hd .rep { justify-self: end; font-size: calc(var(--hs-u) * 1.15); color: var(--hs-text); text-align: right; }
.hs-shop .tabs { display: flex; justify-content: center; gap: calc(var(--hs-u) * 0.6); margin: calc(var(--hs-u) * 0.5) 0 calc(var(--hs-u) * 0.6); }
.hs-shop .tabs .pk-btn.on { color: #2a1405; background: linear-gradient(180deg, #f3d98a, #c9a24a); text-shadow: none; }
.hs-shop .body { flex: 1; min-height: 0; padding: calc(var(--hs-u) * 1.0) calc(var(--hs-u) * 1.4); overflow: hidden; }
.hs-shop .grid { display: grid; grid-template-columns: 1fr 1fr; gap: calc(var(--hs-u) * 0.55) calc(var(--hs-u) * 1.6); }
.hs-shop .item { display: grid; grid-template-columns: calc(var(--hs-u) * 3.2) 1fr auto; gap: calc(var(--hs-u) * 0.8); align-items: center; padding: calc(var(--hs-u) * 0.4) calc(var(--hs-u) * 0.6);
  border-bottom: 1px solid rgba(90,55,20,0.28); min-height: calc(var(--hs-u) * 5.2); }
.hs-shop .item img { width: calc(var(--hs-u) * 3); height: calc(var(--hs-u) * 3); filter: drop-shadow(0 1px 2px rgba(0,0,0,0.5)); }
.hs-shop .item .nm { font-size: calc(var(--hs-u) * 1.2); font-weight: 700; font-variant: small-caps; color: #2a1405; display: flex; gap: calc(var(--hs-u) * 0.8); align-items: center; }
.hs-shop .item .tx { font-size: calc(var(--hs-u) * 0.98); color: #4a2a0c; margin-top: calc(var(--hs-u) * 0.15); line-height: 1.25; }
.hs-shop .item .tx b { color: #7a4a18; font-weight: 600; }
.hs-shop .item.max .tx { color: #2f6a1a; font-style: italic; }
.hs-shop .item .pk-btn { min-width: calc(var(--hs-u) * 8); text-align: center; }
.hs-shop .item.poor .pk-btn { color: #e0a090; }
.hs-shop .item.poor .why { display: block; text-align: center; font-size: calc(var(--hs-u) * 0.8); color: #9a2a10; margin-top: 2px; }
.hs-shop .why { display: none; }
.hs-shop .mat-prices { margin-top: calc(var(--hs-u) * 1.2); font-size: calc(var(--hs-u) * 1.0); color: #4a2a0c; }
.hs-shop .mat-prices table { width: 100%; border-collapse: collapse; }
.hs-shop .mat-prices td { padding: calc(var(--hs-u) * 0.22) calc(var(--hs-u) * 0.4); border-bottom: 1px solid rgba(90,55,20,0.2); }
.hs-shop .mat-prices td.l { opacity: 0.55; font-style: italic; }
.hs-shop .ledger { display: grid; grid-template-columns: 1fr 1fr; gap: calc(var(--hs-u) * 1.2) calc(var(--hs-u) * 3); font-size: calc(var(--hs-u) * 1.15); }
.hs-shop .ledger .row { display: flex; justify-content: space-between; border-bottom: 1px solid rgba(90,55,20,0.25); padding: calc(var(--hs-u) * 0.25) 0; }
.hs-shop .ledger .row b { font-variant-numeric: tabular-nums; }
.hs-shop .ledger h3 { margin: 0 0 calc(var(--hs-u) * 0.4); font-variant: small-caps; color: #7a4a18; font-size: calc(var(--hs-u) * 1.3); }
.hs-shop .tiers { display: flex; gap: calc(var(--hs-u) * 0.5); margin: calc(var(--hs-u) * 0.4) 0; }
.hs-shop .tiers span { flex: 1; text-align: center; padding: calc(var(--hs-u) * 0.25); border: 1px solid rgba(90,55,20,0.5); font-variant: small-caps; font-size: calc(var(--hs-u) * 0.95); }
.hs-shop .tiers span.on { background: rgba(201,162,74,0.45); font-weight: 700; }
.hs-shop .ft { display: flex; align-items: center; justify-content: space-between; margin-top: calc(var(--hs-u) * 0.7); }
.hs-shop .ft .hint { font-size: calc(var(--hs-u) * 0.95); color: var(--hs-text); opacity: 0.75; }
`;

let el = null, tab = 'upgrades', cur = null, ctxRef = null;

export default {
  id: 'shop',
  mount(root, ctx) {
    ctxRef = ctx;
    injectKitCss();
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.className = 'hs-shop pk-frame interactive'; el.style.display = 'none';
    root.appendChild(el); swallow(el);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      const a = b.dataset.a;
      if (a === 'tab') { tab = b.dataset.id; render(); ctx.events.emit('sfx', { name: 'page-turn' }); return; }
      ctx.events.emit('ui:shop', { action: a, kind: b.dataset.kind, id: b.dataset.id });
    });
    const rerender = () => { if (cur) render(); };
    ctx.events.on('hud:update', (v) => { if (!!v.shop !== !!cur || (v.shop && v.shop.t !== cur?.t)) { cur = v.shop || null; el.style.display = cur ? '' : 'none'; if (cur) { tab = cur.tab || 'upgrades'; input.unlock(); render(); } } });
    ctx.events.on('gold:change', rerender);
    ctx.events.on('upgrades:change', rerender);
    ctx.events.on('input:key', ({ code }) => { if (cur && code === 'Enter') ctx.events.emit('ui:shop', { action: 'begin' }); });
  },
};

function render() {
  const s = ctxRef.state;
  const tierI = TIER_ORDER.indexOf(s.tier), nx = TIER_ORDER[tierI + 1];
  const tabs = [['upgrades', 'Upgrades'], ['materials', 'Materials'], ['ledger', 'Ledger']];
  el.innerHTML = `
    <div class="hd"><div class="gold">Gold&nbsp;<b>${s.gold}</b><span class="pk-coin"></span></div>
      <div><div class="pk-kicker">Between nights &middot; Night ${s.night} done</div><h2 class="pk-title">The Smith's Ledger</h2></div>
      <div class="rep">${TIERS[s.tier].label} clients &middot; ${Math.round(s.reputation)} stars${nx ? `<br><small>${Math.max(0, TIERS[nx].repMin - Math.round(s.reputation))} more for ${TIERS[nx].label}s</small>` : ''}</div></div>
    <div class="tabs">${tabs.map(([id, l]) => `<button class="pk-btn ${tab === id ? 'on' : ''}" data-a="tab" data-id="${id}">${l}</button>`).join('')}</div>
    <div class="body pk-sheet">${tab === 'upgrades' ? upgradesHtml(s) : tab === 'materials' ? materialsHtml(s) : ledgerHtml(s)}</div>
    <div class="ft"><button class="pk-btn" data-a="saves">Save game</button><span class="hint">Click to buy &middot; Enter begins the night</span>
      <button class="pk-btn big" data-a="begin">Begin night ${s.night + 1}</button></div>`;
}

function upgradesHtml(s) {
  return `<div class="grid">${UPGRADES.map((u) => {
    const o = upgradeOffer(s, u.id), max = !o.next;
    const pips = `<span class="pk-pips">${Array.from({ length: o.max }, (_, i) => `<i class="${i < o.level ? 'on' : ''}"></i>`).join('')}</span>`;
    return `<div class="item ${max ? 'max' : ''} ${!max && !o.afford ? 'poor' : ''}" data-up="${u.id}"><img src="${U(u.icon + '.png')}" alt="">
      <div><div class="nm">${u.label} ${pips}</div><div class="tx">${max ? 'Fully upgraded' : `<b>Next:</b> ${o.text}`}</div></div>
      <div>${max ? '' : `<button class="pk-btn" data-a="buy" data-kind="upgrade" data-id="${u.id}" ${o.afford ? '' : 'disabled'}>${o.cost}<span class="pk-coin"></span></button><span class="why">Need ${o.cost - s.gold} more</span>`}</div></div>`;
  }).join('')}</div>`;
}

function materialsHtml(s) {
  const un = unlockedMaterials(s.inventory);
  const cards = MATERIAL_UNLOCKS.map((m) => {
    const o = materialOffer(s, m.id);
    const btn = o.owned ? '<b style="color:#2f6a1a">Owned</b>' : !o.tierOk ? `<b style="color:#7a3a10">Needs ${TIERS[m.tier].label} clients</b>` : `<button class="pk-btn" data-a="buy" data-kind="material" data-id="${m.id}" ${o.afford ? '' : 'disabled'}>${m.cost}<span class="pk-coin"></span></button><span class="why">Need ${m.cost - s.gold} more</span>`;
    return `<div class="item ${o.owned ? 'max' : ''} ${!o.owned && o.tierOk && !o.afford ? 'poor' : ''}"><img src="${U(m.icon + '.png')}" alt=""><div><div class="nm">${m.label}</div><div class="tx">${m.note}</div></div><div>${btn}</div></div>`;
  }).join('');
  const rows = [...STEEL_ORDER.map((id) => [STEELS[id].label, `${STEELS[id].cost} g per order`, `up to ${GRADES[GRADE_INDEX[STEELS[id].cap]].label}`, !!un.steel[id]]),
    ...['frost', 'fire', 'lightning'].map((id) => [ORES[id].label, `${ORES[id].cost} g per order`, `${ORES[id].label.split(' ')[0]} runes`, !!un.ore[id]])];
  return `<div class="grid" style="grid-template-columns:1fr">${cards}</div>
    <div class="mat-prices"><table>${rows.map(([n, c, w, ok]) => `<tr><td>${n}</td><td>${c}</td><td>${w}</td><td class="${ok ? '' : 'l'}">${ok ? 'At the bench' : 'Locked'}</td></tr>`).join('')}</table>
    <div style="margin-top:calc(var(--hs-u)*0.6);font-style:italic">Each order's deposit pays for part of its steel and ore. Better steel raises the best grade a weapon can reach.</div></div>`;
}

function ledgerHtml(s) {
  const H = s.progress.history || [];
  const best = H.reduce((b, h) => (h.overall > (b?.overall ?? -1) ? h : b), null);
  const tierI = TIER_ORDER.indexOf(s.tier), nx = TIER_ORDER[tierI + 1];
  const k = nx ? Math.max(0, Math.min(1, (s.reputation - TIERS[s.tier].repMin) / (TIERS[nx].repMin - TIERS[s.tier].repMin))) : 1;
  const owned = UPGRADES.reduce((a, u) => a + (s.upgrades[u.id] || 0), 0), all = UPGRADES.reduce((a, u) => a + u.levels.length, 0);
  const wishes = H.filter((h) => h.wish).length;
  return `<div class="ledger">
    <div><h3>Reputation</h3>
      <div class="tiers">${TIER_ORDER.map((t, i) => `<span class="${i <= tierI ? 'on' : ''}">${TIERS[t].label}s</span>`).join('')}</div>
      <div class="pk-bar"><i style="width:${Math.round(k * 100)}%"></i></div>
      <div class="row"><span>Stars earned</span><b>${Math.round(s.reputation)}</b></div>
      <div class="row"><span>${nx ? `Next: ${TIERS[nx].label}s at` : 'All clients come to you'}</span><b>${nx ? TIERS[nx].repMin + ' stars' : ''}</b></div>
      <div class="row"><span>Wishes met</span><b>${wishes} of ${H.length}</b></div></div>
    <div><h3>The Forge</h3>
      <div class="row"><span>Gold</span><b>${s.gold}</b></div>
      <div class="row"><span>Gold earned</span><b>${Math.round(s.stats.goldEarned || 0)}</b></div>
      <div class="row"><span>Orders done</span><b>${H.length}</b></div>
      <div class="row"><span>Upgrades</span><b>${owned} of ${all}</b></div>
      <div class="row"><span>Nights worked</span><b>${s.night}</b></div>
      <div class="row"><span>Time at the forge</span><b>${fmtTime(s.playTime)}</b></div>
      <div class="row"><span>Best piece</span><b>${best ? `${best.piece ? weaponName(best.piece, best.grade) : best.weapon} (${GRADES[GRADE_INDEX[best.grade]].label})` : 'None yet'}</b></div></div>
  </div><div style="margin-top:calc(var(--hs-u)*1);text-align:center">${stars(Math.min(5, Math.round(H.slice(-3).reduce((a, h) => a + h.stars, 0) / Math.max(1, Math.min(3, H.length)))))}<div style="font-size:calc(var(--hs-u)*0.9);font-style:italic">your last orders</div></div>`;
}

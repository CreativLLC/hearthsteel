// Progression logic, pure (node-testable; tools/balance.mjs uses it): upgrade effects on the step
// tools, unlock flags, tiers by reputation, the night roster, shop purchases on a plain state object.
import { UPGRADES, UPGRADE_BY_ID, MATERIAL_UNLOCKS, START_UNLOCKED, NIGHT_PLAN, HELPERS, pick } from './data/progression.js';
import { TIERS, CLIENTS, CLIENTS_BY_TIER, STEEL_ORDER } from './data/index.js';
import { makeRng } from '../core/rng.js';

export const TIER_ORDER = ['villager', 'adventurer', 'knight', 'noble'];
const lv = (upgrades, id) => upgrades?.[id] || 0;

// tools for one step: { window, heat, power, speed, steady, fire, magnet, chisel, quenchOil, ... }
export function toolsFor(stepId, upgrades = {}) {
  const t = { window: 1, heat: 1, power: 1, speed: 1 };
  for (const u of UPGRADES) {
    const L = lv(upgrades, u.id); if (!L) continue;
    for (const key of [stepId, '*']) {
      const fx = u.fx[key]; if (!fx) continue;
      for (const [k, v] of Object.entries(fx)) {
        if (k.startsWith('add:')) { const n = k.slice(4); t[n] = (t[n] ?? 0) + v * L; }
        else t[k] = (t[k] ?? 1) * (1 + v * L);
      }
    }
  }
  return t;
}
// unlock flags the hilt parts read (hilt-silver, hilt-gold, hilt-gems) plus the raw levels
export function upgradeFlags(upgrades = {}) {
  const out = { ...upgrades };
  for (const u of UPGRADES) (u.flags || []).forEach((f, i) => { if (lv(upgrades, u.id) > i) out[f] = 1; });
  return out;
}
export function bonusOf(upgrades = {}) { const t = toolsFor('*', upgrades); return { tip: t.tip ?? 0, stars: t.stars ?? 0, apprentice: t.apprentice ?? 0 }; }

export function apprenticeSteps(upgrades = {}) { const L = lv(upgrades, 'apprentice'); return L ? HELPERS.apprentice.steps[L - 1] : []; }
export function isPractised(stepId, mastery = {}) { return (mastery[stepId] || 0) >= HELPERS.mastery.need; }

export function tierFor(rep) { let t = 'villager'; for (const id of TIER_ORDER) if (rep >= TIERS[id].repMin) t = id; return t; }
export function nextTier(tier) { const i = TIER_ORDER.indexOf(tier); return TIER_ORDER[i + 1] || null; }
export function unlockedTiers(tier) { return TIER_ORDER.slice(0, TIER_ORDER.indexOf(tier) + 1); }

// materials
export function unlockedMaterials(inv = {}) {
  const u = { steel: { ...START_UNLOCKED.steel }, ore: { ...START_UNLOCKED.ore } };
  for (const m of MATERIAL_UNLOCKS) if (inv.unlocks?.[m.id]) u[m.kind][m.key] = 1;
  return u;
}
export function bestSteel(want, unlocked) {
  let i = STEEL_ORDER.indexOf(want);
  while (i > 0 && !unlocked.steel?.[STEEL_ORDER[i]]) i--;
  return STEEL_ORDER[Math.max(0, i)];
}

// the night roster: client ids in arrival order. Night 1 always opens with Ylva (the first order).
export function nightRoster(n, { tier = 'villager', seed = 1, history = [] } = {}) {
  const count = pick(NIGHT_PLAN.clients, n);
  const rng = makeRng((seed * 7919 + n * 104729) >>> 0);
  const tiers = unlockedTiers(tier).reverse();          // newest first
  const out = [];
  if (n === 1 && history.length === 0) out.push('ylva');
  let guard = 0;
  while (out.length < count && guard++ < 100) {
    let r = rng(), ti = 0;
    for (; ti < tiers.length - 1; ti++) { const w = NIGHT_PLAN.tierWeights[Math.min(ti, NIGHT_PLAN.tierWeights.length - 1)]; if (r < w) break; r -= w; }
    const pool = CLIENTS_BY_TIER[tiers[Math.min(ti, tiers.length - 1)]].filter((id) => !out.includes(id));
    if (!pool.length) continue;
    out.push(pool[Math.floor(rng() * pool.length)]);
  }
  return out;
}
export const maxOpenFor = (n) => pick(NIGHT_PLAN.maxOpen, n);

// which of the client's orders: prefer ones whose ore is unlocked (index forced for the first order)
export function orderIndexFor(clientId, unlocked, seed) {
  const list = CLIENTS[clientId].orders;
  const ok = list.map((o, i) => (!o.element || unlocked.ore[o.element] ? i : -1)).filter((i) => i >= 0);
  const from = ok.length ? ok : list.map((_, i) => i);
  return from[((seed * 2654435761) >>> 0) % from.length];
}

// ---- shop (works on any { gold, upgrades, inventory, tier } object) ----
export function upgradeOffer(s, id) {
  const u = UPGRADE_BY_ID[id], L = lv(s.upgrades, id), next = u.levels[L] || null;
  return { id, label: u.label, icon: u.icon, level: L, max: u.levels.length, next, cost: next?.cost ?? null, text: next?.text ?? 'Fully upgraded', afford: !!next && s.gold >= next.cost, owned: u.levels.slice(0, L).map((x) => x.text) };
}
export function buyUpgrade(s, id) {
  const o = upgradeOffer(s, id);
  if (!o.next || !o.afford) return false;
  s.gold -= o.cost; s.upgrades[id] = o.level + 1;
  return true;
}
export function materialOffer(s, id) {
  const m = MATERIAL_UNLOCKS.find((x) => x.id === id);
  const owned = !!s.inventory?.unlocks?.[id];
  const tierOk = !m.tier || TIER_ORDER.indexOf(s.tier) >= TIER_ORDER.indexOf(m.tier);
  return { ...m, owned, tierOk, afford: !owned && tierOk && s.gold >= m.cost };
}
export function buyMaterial(s, id) {
  const o = materialOffer(s, id);
  if (!o.afford) return false;
  s.gold -= o.cost; s.inventory.unlocks = { ...(s.inventory.unlocks || {}), [id]: 1 };
  return true;
}
export function allOwned(s) {
  return UPGRADES.every((u) => lv(s.upgrades, u.id) >= u.levels.length) && MATERIAL_UNLOCKS.every((m) => s.inventory?.unlocks?.[m.id]);
}

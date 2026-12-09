// Progression tables (Phase 7): nights, reputation, upgrades, materials, rush, mastery. Every number
// here is tuned with tools/balance.mjs (headless runs of the real minigame models). Logic that reads
// these lives in game/progression.js (pure) and game/flow.js / game/night.js (live game).

// ---- nights ----
// clients per night (index = night - 1; the last value repeats), orders open at once, and the gap
// between arrivals (s) once a counter spot is free. Night look = hooks for the dev menu / world.
export const NIGHT_PLAN = {
  clients: [2, 2, 3, 3, 3, 4, 4, 4, 4, 5],
  maxOpen: [1, 1, 2, 2, 2, 2, 3],        // night 3 is the first with two orders at once
  arriveGap: [6, 22],                     // s after a spot frees up / after the previous arrival (rush nights)
  look(n) { return { timeOfNight: +(0.12 + ((n * 0.37) % 0.72)).toFixed(2), snow: +(0.25 + ((n * 0.53) % 0.75)).toFixed(2) }; },
  // who comes: the newest unlocked tier most often, then the one below, then the rest
  tierWeights: [0.5, 0.32, 0.18],
};
export const pick = (arr, n) => arr[Math.min(arr.length - 1, n - 1)];

// ---- reputation ----
// tier unlock thresholds (stars) and pay multipliers live in data/clients.js TIERS (repMin, mult).
// Decor and the wish add to the stars of each order (scoring.starsOf); late work takes some away.
export const REP = { lateStars: -1, leftStars: -1 };

// ---- materials (shop, Materials tab) ----
// start: common + fine steel, frost ore. Others are unlocked once for gold; each order still pays the
// per-use cost at the material bench (the deposit covers part of it).
export const MATERIAL_UNLOCKS = [
  { id: 'ore:fire', kind: 'ore', key: 'fire', label: 'Ember Ore', icon: 'icon_fire', cost: 70, note: 'Fire runes: flame on the edge' },
  { id: 'ore:lightning', kind: 'ore', key: 'lightning', label: 'Storm Ore', icon: 'icon_lightning', cost: 110, note: 'Lightning runes: arcs that crawl' },
  { id: 'steel:master', kind: 'steel', key: 'master', label: 'Masterwork Steel', icon: 'icon_star', cost: 600, tier: 'knight', note: 'Folded crucible steel: the only steel that can be Legendary' },
];
export const START_UNLOCKED = { steel: { common: 1, fine: 1 }, ore: { frost: 1 } };

// ---- upgrades (shop, Upgrades tab) ----
// levels[i] = { cost, text (what this level does, one line) }. fx = per-level effects on the step tools
// (multipliers: 1 + v x level; `add:` keys add v x level), see progression.toolsFor. look = what changes
// in the workshop (world/upgrade-looks.js).
export const UPGRADES = [
  { id: 'forge', label: 'Forge Hearth', icon: 'icon_fire', fx: { heat: { heat: 0.12 }, normalize: { heat: 0.1 }, harden: { heat: 0.1, fire: 0.08 }, temper: { heat: 0.08 } },
    levels: [{ cost: 80, text: 'Firebrick lining: steel heats 12% faster' }, { cost: 450, text: 'Deeper firepot: 24% faster, a wider hot spot' }, { cost: 2000, text: 'Bloom hearth: 36% faster, hottest fire' }] },
  { id: 'bellows', label: 'Bellows', icon: 'icon_bellows', fx: { heat: { window: 0.12 }, normalize: { window: 0.08 } },
    levels: [{ cost: 60, text: 'New leather: heat band 12% wider' }, { cost: 300, text: 'Double chamber: band 24% wider' }, { cost: 1600, text: 'Great bellows: band 36% wider, steady air' }] },
  { id: 'anvil', label: 'Anvil', icon: 'icon_anvil', fx: { forge: { window: 0.1, magnet: 0.15 }, fuller: { window: 0.1 } },
    levels: [{ cost: 100, text: 'Dressed face: strike window 10% wider' }, { cost: 540, text: 'Hardened face: 20% wider, blows find the mark' }, { cost: 2400, text: 'Swedish anvil: 30% wider' }] },
  { id: 'hammers', label: 'Hammers', icon: 'icon_hammer', fx: { forge: { power: 0.08 }, fuller: { steady: 0.12 } },
    levels: [{ cost: 70, text: 'Balanced cross-peen: 8% more work per blow' }, { cost: 340, text: 'Set of fullers: the groove tool wanders 24% less' }, { cost: 1800, text: 'Master\'s hammers: 24% more work per blow' }] },
  { id: 'quench', label: 'Quench Oils', icon: 'icon_oil', fx: { harden: { 'add:quenchOil': 0.3, window: 0.06 } },
    levels: [{ cost: 70, text: 'Rendered tallow: less warp in the quench' }, { cost: 320, text: 'Whale oil: much less warp and cracking' }, { cost: 1700, text: 'Secret blend: the quench barely kicks' }] },
  { id: 'whetstones', label: 'Whetstones', icon: 'icon_whetstone', fx: { grind: { window: 0.1, steady: 0.1 }, polish: { window: 0.1 } },
    levels: [{ cost: 60, text: 'Trued wheel: grinding angle 10% easier' }, { cost: 300, text: 'Fine stones: strokes 20% more forgiving' }, { cost: 1600, text: 'Natural stones: 30%, the edge gleams' }] },
  { id: 'chisels', label: 'Rune Chisels', icon: 'icon_chisel', fx: { enchant: { chisel: 0.12 } },
    levels: [{ cost: 90, text: 'Steel chisels: runes 12% more forgiving' }, { cost: 500, text: 'Silver-tipped: 24%, stronger enchant' }, { cost: 2200, text: 'Starmetal: 36%, runes blaze' }] },
  { id: 'hilt', label: 'Hilt Materials', icon: 'icon_hilt', fx: { hilt: { window: 0.05 } },
    levels: [{ cost: 120, text: 'Silver: silver guard and wire grip unlock' }, { cost: 600, text: 'Gold: the gilded guard unlocks' }, { cost: 2600, text: 'Gems: ore-gem pommels unlock' }],
    flags: ['hilt-silver', 'hilt-gold', 'hilt-gems'] },
  { id: 'decor', label: 'Workshop Decor', icon: 'icon_banner', fx: { '*': { 'add:tip': 0.06, 'add:stars': 0.25 } },
    levels: [{ cost: 80, text: 'Banners: clients tip 6% more' }, { cost: 360, text: 'Trophy rack: +12% tips, word spreads faster' }, { cost: 1800, text: 'Guild crest: +18% tips, +3/4 star an order' }] },
  { id: 'apprentice', label: 'Apprentice', icon: 'icon_apprentice', fx: { '*': { 'add:apprentice': 1 } },
    levels: [{ cost: 200, text: 'Hires Tam: works the bellows (Q at the forge: heating and reheats)' }, { cost: 1200, text: 'Tam learns more: also normalizes, and greets waiting clients' }] },
];
export const UPGRADE_BY_ID = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

// ---- the apprentice and practised steps (mastery) ----
// Apprentice: Q at the station does the step for you, instantly, at `skill` with a quality cap.
// Practised: after `need` scores >= `good` on a step, that step runs short (durationMul x `short`,
// forge notes x `density`) at full quality. Shown as a "Practised" seal on the step card.
export const HELPERS = {
  apprentice: { skill: 0.62, cap: 0.72, steps: [['heat'], ['heat', 'normalize']], patience: 0.75 },
  mastery: { need: 3, good: 0.75, short: 0.6, density: 0.7 },
};

// ---- rush and patience (chill) ----
// patience (s before a client gives up) = base x tier patience; greeting slows the drain.
// An accepted order never leaves: past its time it pays less and earns fewer stars.
export const RUSH = {
  waitS: 150,              // a waiting (not yet greeted) client
  greetedSlow: 0.35,       // drain x this once greeted / while their order is being made
  orderS: { dagger: 420, spear: 480, axe: 480, longsword: 600 },  // time for an accepted order before it is late
  latePay: [1, 0.85, 0.7], // pay x: on time, late, very late (2x the time)
  burnTemp: 1260,          // a blade left in the fire above this burns
  burnPerS: 0.04,          // burn flaw severity per second above burnTemp
  level: { perOrder: 0.3, perWaiting: 0.12, urgency: 0.2, cap: 0.7 },
};

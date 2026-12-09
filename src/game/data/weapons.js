// Weapon types. steps = the order of crafting steps (ids from steps.js). stepMul[step] =
// { dur, weight }: duration and stat-weight multipliers (a dagger is shorter work).
// statWeights = how much each stat counts toward the overall quality for this weapon.
export const WEAPONS = {
  dagger: {
    id: 'dagger', label: 'Dagger', icon: 'icon_dagger', playable: true, base: 40,
    steps: ['material', 'heat', 'forge', 'fuller', 'normalize', 'grind', 'harden', 'temper', 'enchant', 'polish', 'hilt', 'test'],
    stepMul: { forge: { dur: 0.7 }, fuller: { dur: 0.6, weight: 0.5 }, grind: { dur: 0.8 }, hilt: { dur: 0.8 } },
    statWeights: { sharpness: 0.35, balance: 0.2, toughness: 0.3, element: 0.15 },
    temper: 'gold', quench: 'oil', coolMul: 1.25,
  },
  longsword: {
    id: 'longsword', label: 'Longsword', icon: 'icon_longsword', playable: false, base: 120,
    steps: ['material', 'heat', 'forge', 'fuller', 'normalize', 'grind', 'harden', 'temper', 'enchant', 'polish', 'hilt', 'test'],
    stepMul: { forge: { dur: 1.4, weight: 1.3 }, fuller: { dur: 1.2, weight: 1.2 }, harden: { weight: 1.3 } },
    statWeights: { sharpness: 0.25, balance: 0.3, toughness: 0.3, element: 0.15 },
    temper: 'purple', quench: 'oil', coolMul: 0.9,
  },
  axe: {
    id: 'axe', label: 'Axe', icon: 'icon_axe', playable: false, base: 70,
    steps: ['material', 'heat', 'forge', 'normalize', 'grind', 'harden', 'temper', 'enchant', 'polish', 'hilt', 'test'],
    stepMul: { forge: { dur: 1.1, weight: 1.2 }, polish: { dur: 0.8 } },
    statWeights: { sharpness: 0.25, balance: 0.15, toughness: 0.45, element: 0.15 },
    temper: 'bronze', quench: 'water', coolMul: 0.8,
  },
  spear: {
    id: 'spear', label: 'Spear', icon: 'icon_spear', playable: false, base: 60,
    steps: ['material', 'heat', 'forge', 'normalize', 'grind', 'harden', 'temper', 'enchant', 'polish', 'hilt', 'test'],
    stepMul: { forge: { dur: 0.9 }, hilt: { dur: 0.7 } },
    statWeights: { sharpness: 0.35, balance: 0.3, toughness: 0.2, element: 0.15 },
    temper: 'purple', quench: 'oil', coolMul: 1.1,
  },
};

export function stepMul(weaponId, stepId) {
  const m = WEAPONS[weaponId]?.stepMul?.[stepId] || {};
  return { dur: m.dur ?? 1, weight: m.weight ?? 1 };
}

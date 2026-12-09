// Steel tiers (the quality ceiling) and magic ores (the element). Ids match the material bench
// item ids (setHighlight). cost = gold paid at the bench.
export const STEELS = {
  common: { id: 'common', label: 'Common Steel', cost: 8, cap: 'superior', note: 'Bloomery bar, slag streaks. Honest work.' },
  fine: { id: 'fine', label: 'Fine Steel', cost: 26, cap: 'masterwork', note: 'Clean, even carbon. Holds a keen edge.' },
  master: { id: 'master', label: 'Masterwork Steel', cost: 90, cap: 'legendary', note: 'Folded crucible steel. Only for the best.' },
};
export const STEEL_ORDER = ['common', 'fine', 'master'];

export const ELEMENTS = {
  frost: { id: 'frost', label: 'Frost', strike: 'Frost Strike', color: '#8fd4ff', glow: [0.55, 0.85, 1.0], icon: 'icon_frost' },
  fire: { id: 'fire', label: 'Fire', strike: 'Fire Strike', color: '#ff7a2a', glow: [1.0, 0.45, 0.12], icon: 'icon_fire' },
  lightning: { id: 'lightning', label: 'Lightning', strike: 'Storm Strike', color: '#e9f0ff', glow: [0.9, 0.93, 1.0], icon: 'icon_lightning' },
};

export const ORES = {
  none: { id: 'none', label: 'No Ore', element: null, cost: 0, power: 0 },
  frost: { id: 'frost', label: 'Frost Ore', element: 'frost', cost: 14, power: 1 },
  fire: { id: 'fire', label: 'Ember Ore', element: 'fire', cost: 14, power: 1 },
  lightning: { id: 'lightning', label: 'Storm Ore', element: 'lightning', cost: 18, power: 1 },
};
export const ORE_ORDER = ['frost', 'fire', 'lightning', 'none'];

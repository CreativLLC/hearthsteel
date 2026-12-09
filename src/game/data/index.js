// All game data tables (plain objects; extend them in later phases).
export * from './craft.js';
export * from './materials.js';
export * from './grades.js';
export * from './weapons.js';
export * from './steps.js';
export * from './clients.js';
export * from './tuning.js';
export * from './hilt.js';
export const STATS = ['sharpness', 'balance', 'toughness', 'element'];
export const STAT_LABELS = { sharpness: 'Sharpness', balance: 'Balance', toughness: 'Toughness', element: 'Element Power' };
export const STAT_ICONS = { sharpness: 'icon_sharpness', balance: 'icon_balance', toughness: 'icon_toughness', element: 'icon_power' };
export * from './progression.js';

// Shared mid-game state for the Phase 7 shots (shop, nightend, saves, rush): night 6, knight clients,
// a few upgrades owned, a short history with real-looking pieces (weapons/presets.js).
import { state } from '../../game/state.js';
import { preset } from '../../weapons/presets.js';

export function midGame() {
  Object.assign(state, { night: 6, gold: 742, reputation: 61, tier: 'knight', playTime: 5280,
    upgrades: { forge: 2, bellows: 1, anvil: 1, hammers: 2, quench: 1, whetstones: 1, decor: 1, apprentice: 1 } });
  state.inventory = { steel: {}, ore: {}, hilt: {}, unlocks: { 'ore:fire': 1 } };
  const piece = (type, element, grade, overall) => { let p = null; try { p = preset(type, element, { quality: overall }); } catch { p = null; } return { night: 5, client: 'dorn', weapon: type, element, grade, overall, price: 260, stars: 3, wish: true, piece: p && { ...p, grade } }; };
  state.progress = { nightClient: 0, roster: null, served: [], atShop: true,
    history: [piece('dagger', 'frost', 'fine', 0.6), piece('axe', 'fire', 'superior', 0.78), piece('longsword', 'frost', 'masterwork', 0.88), piece('spear', 'fire', 'superior', 0.74)] };
  state.stats = { ordersDone: 14, goldEarned: 3120, left: 1 };
}

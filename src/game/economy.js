// Gold. Prices are computed in scoring.js (priceOf); this only moves coins and tells the HUD.
import { state } from './state.js';
import { events } from '../core/events.js';

export function addGold(n, reason = '') {
  const before = state.gold;
  state.gold = Math.max(0, Math.round(state.gold + n));
  if (n > 0) state.stats.goldEarned += n;
  events.emit('gold:change', { gold: state.gold, from: before, delta: state.gold - before, reason });
}

export function canAfford(n) { return state.gold >= n; }

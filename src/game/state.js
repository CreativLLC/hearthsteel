// The one game-state object. All persistent progress lives here (and only here),
// so save/load is serialize()/hydrate(). Runtime-only data (meshes, timers) stays in modules.
// Change it through small functions in src/game/*.js, then emit an event (e.g. 'gold:change').
// The active order (state.order) is runtime only: saves happen between orders.
export const state = {
  mode: 'loading',      // mirrored from fsm (loading | explore | station | menu | shot)
  night: 1,
  timeOfNight: 0.25,    // 0 = dusk, 1 = dawn
  gold: 120,
  reputation: 0,        // total stars earned
  tier: 'villager',     // villager | adventurer | knight | noble
  upgrades: {},         // id -> level
  inventory: { steel: {}, ore: {}, hilt: {}, unlocks: {} }, // unlocks: shop-bought materials ('ore:fire', 'steel:master')
  // history: [{ night, client, weapon, grade, price, stars, wish, piece }]; roster/served: tonight's clients
  // (so a mid-night load resumes the night); atShop: saved at the night end (load opens the shop)
  progress: { nightClient: 0, history: [], roster: null, served: [], atShop: false },
  mastery: {},          // stepId -> times done well (progression: practised steps run short)
  playTime: 0,          // s played
  snow: 0.5,            // per-night snow amount (hook for the world / dev menu)
  orders: [],           // active orders this session (runtime; see orders.js)
  order: null,          // the order being worked (runtime)
  activeStation: null,  // station id while using one
  carried: null,        // 'workpiece' while the tongs hold it
  stats: { ordersDone: 0, goldEarned: 0, left: 0 },
  settings: { music: 0.7, sfx: 0.8, mouseSens: 1, latencyMs: 0 },
};

const PERSIST = ['night', 'timeOfNight', 'snow', 'gold', 'reputation', 'tier', 'upgrades', 'inventory', 'progress', 'mastery', 'playTime', 'stats', 'settings'];
export const DEFAULTS = structuredClone(Object.fromEntries(PERSIST.map((k) => [k, state[k]])));

export function serialize() {
  const out = {};
  for (const k of PERSIST) out[k] = structuredClone(state[k]);
  return out;
}

export function hydrate(data) {
  if (!data) return;
  for (const k of PERSIST) if (k in data) state[k] = structuredClone(data[k]);
}

export function resetState() { hydrate(DEFAULTS); state.orders = []; state.order = null; state.carried = null; }

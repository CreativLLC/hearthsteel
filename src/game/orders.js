// Orders: plain data built from a client (data/clients.js). Kept in state.orders while open.
// { id, clientId, client: { name, role, tier, story, portrait }, tier, weapon, element, base, budget,
//   steel (recommended), wish, status: 'waiting'|'offered'|'working'|'handover'|'done', seed }
import { state } from './state.js';
import { CLIENTS } from './data/index.js';

let nextId = 1;

// index: which of the client's orders (default: picked by the seed; the first order of a new game is 0)
export function createOrder(clientId, { seed = 1, index = null } = {}) {
  const order = createOrderData(clientId, index, seed, nextId++);
  state.orders.push(order);
  return order;
}
// pure order data (tools/balance.mjs uses it too)
export function createOrderData(clientId, index, seed = 1, id = 0) {
  const c = CLIENTS[clientId];
  if (!c) throw new Error(`unknown client ${clientId}`);
  const list = c.orders || [c.order];
  const pick = list[index ?? (((seed * 2654435761) >>> 0) % list.length)] || list[0];
  const { story, ...rest } = structuredClone(pick);
  return {
    id, clientId, status: 'waiting', seed: (seed * 7919 + (id + 1) * 104729) >>> 0,
    client: { id: clientId, name: c.name, role: c.role, tier: c.tier, story: story || c.story, portrait: c.portrait, personality: c.personality },
    tier: c.tier, ...rest,
  };
}

export function closeOrder(order) {
  const i = state.orders.indexOf(order);
  if (i >= 0) state.orders.splice(i, 1);
  order.status = 'done';
  state.stats.ordersDone++;
}

// The data the order card shows (also used by ?shot=order).
export function orderCardData(order, extra = {}) {
  return {
    clientId: order.clientId, name: order.client.name, role: order.client.role, tier: order.tier, story: order.client.story, portrait: order.client.portrait,
    weapon: order.weapon, element: order.element, wish: order.wish.text, base: order.base, budget: order.budget, steel: order.steel, ...extra,
  };
}

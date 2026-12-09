// The client side of the order flow: who stands at the counter and what they do.
//   order:arrive -> the client walks in through the door (Walking_A) to the client spot and faces the smith;
//   while waiting / crafting they idle and follow the player with head and eyes; now and then a waiting line
//   when the smith is near the counter; the test step borrows the actor (stage.toYard / stage.release);
//   order:paid -> they walk off. Built for up to 3 waiting clients (QUEUE spots) for the rush later.
//   stage.counter (actor at the counter or null), stage.ensureAtCounter(), stage.lookTarget
import * as THREE from 'three';
import { events } from '../core/events.js';
import { engine } from '../core/engine.js';
import { whenPack, spawnClient, removeClient, prewarmCharacters, setRimDirs, PLACE_LIGHT, COUNTER_REST } from './index.js';
import { say, pickLine } from './dialogue.js';
import { state } from '../game/state.js';

const DOOR_OUT = [5.6, 0.25], DOOR_IN = [4.15, 0.2];
const SMITH = [1.9, 1.95];            // where the smith stands at the counter (the client faces this)
// counter rim: warm from the forge (behind the smith, left), cold from the door behind the client
export const COUNTER_RIM = { warm: [-0.85, 0.4, -0.35], cold: [0.9, 0.25, -0.35] }; // look B: the warm key comes more from the front (the smith's side) so the face reads
export const YARD_RIM = { warm: [-1, 0.2, -0.3], cold: [0.5, 0.6, -0.6] };
// backlit at the counter (soft front fill, warm key on one cheek); the yard face a little brighter
PLACE_LIGHT.set(COUNTER_RIM.warm, { lit: 0.45, key: 1.35 }); // look B: face in the mid-tones (was a dark mask)
PLACE_LIGHT.set(YARD_RIM.warm, { lit: 0.6, key: 1.3 });
export const CLIENT_SPOT = COUNTER_REST.spot; // look B: right at the client-side edge, hands resting on the counter
// the smith's view of the client while talking / taking the order (waist up, eye line near the upper third,
// the open door and the snowy street on the right): used by flow.offer / handover and ?shot=counter
export const CLIENT_VIEW = { pos: [0.85, 1.72, 2.85], target: [3.62, 1.14, 1.36], fov: 34 }; // smith side, the counter lantern out of the line of sight

// Phase 7 queue (rush): up to 3 clients wait at once. Spot 0 = CLIENT_SPOT (the one the counter view
// frames); 1 and 2 stand beside it. stage.counter = the actor of the order the flow is dealing with
// (flow.focus, else the order in hand); ensureAtCounter() swaps that client onto spot 0.
export const QUEUE_SPOTS = [CLIENT_SPOT, [3.95, 2.05], [4.0, 0.42]];
const byOrder = new Map();   // order id -> actor
const focusOrder = () => stage.flow?.focus?.order || stage.flow?.order || null;

export const stage = {
  flow: null, camera: null, lookTarget: new THREE.Vector3(),
  get counter() { const o = focusOrder(); return (o && byOrder.get(o.id)) || (byOrder.size === 1 && !o ? [...byOrder.values()][0] : null); },
  set counter(a) { const o = focusOrder() || a?.order; if (!o) return; if (a) { a.order = o; byOrder.set(o.id, a); } else byOrder.delete(o.id); },
  get waiting() { return [...byOrder.values()]; },
  actorOf(order) { return byOrder.get(order?.id) || null; },
  spot() { return CLIENT_SPOT; },
  faceSmith(a) { a.faceToward(SMITH[0], SMITH[1]); },
  // put the order's client at the counter right now (shots, a greet before they finished walking)
  ensureAtCounter() {
    const a = stage.counter; if (!a) return;
    const sp = stage.spot();
    if ((a._spot ?? 0) !== 0) {   // someone else stands on the counter spot: swap places
      for (const b of byOrder.values()) if (b !== a && (b._spot ?? 0) === 0 && !b._inYard) { b._spot = a._spot; const q = QUEUE_SPOTS[b._spot]; b._walking = false; b.root.position.set(q[0], 0, q[1]); stage.faceSmith(b); }
      a._spot = 0;
    }
    if (a._walking || a.root.position.distanceToSquared(new THREE.Vector3(sp[0], 0, sp[1])) > 0.01) { a._walking = false; a.root.position.set(sp[0], 0, sp[1]); a.walkTo([sp], 5); }
    stage.faceSmith(a);
  },
};

let lastWait = 0, waitIdx = 0;

async function arrive(order, slot = 0) {
  await whenPack();
  if (!stage.flow?.jobs?.some((j) => j.order === order)) return;
  if (byOrder.has(order.id)) removeClient(byOrder.get(order.id));
  setRimDirs(COUNTER_RIM.warm, COUNTER_RIM.cold);
  const fast = stage.flow.autoplay != null;
  const taken = new Set([...byOrder.values()].map((b) => b._spot ?? 0));
  const si = taken.has(slot) ? [0, 1, 2].find((k) => !taken.has(k)) ?? slot : slot;
  const spot = QUEUE_SPOTS[si];
  const a = spawnClient(order.clientId, { pos: fast ? spot : DOOR_OUT, yaw: -Math.PI / 2 });
  a.order = order; a._spot = si;
  byOrder.set(order.id, a);
  if (fast) { stage.faceSmith(a); return; }
  a._walking = true;
  events.emit('sfx', { name: 'footstep', pos: { x: DOOR_IN[0], z: DOOR_IN[1] }, intensity: 0.6 });
  await a.walkTo([DOOR_IN, spot], 1.1);
  a._walking = false;
  // turn to the smith
  const y0 = a.root.rotation.y, y1 = Math.atan2(SMITH[0] - spot[0], SMITH[1] - spot[1]);
  let k = 0; const off = engine.addSystem(`client-turn-${a.id}`, (dt) => { k = Math.min(1, k + dt * 2.5); let d = y1 - y0; d = Math.atan2(Math.sin(d), Math.cos(d)); a.root.rotation.y = y0 + d * (k * k * (3 - 2 * k)); if (k >= 1) off(); }, 280);
}

function leave(a, path) {
  if (!a) return;
  a._leaving = true;
  a.lookAt(null);
  a.walkTo(path, 1.2).then(() => removeClient(a));
}

export function initClientStage({ camera, flow }) {
  stage.flow = flow; stage.camera = camera;
  events.once('ready', () => prewarmCharacters());
  events.on('order:arrive', ({ order, slot }) => { arrive(order, slot); });
  events.on('order:abandon', () => { for (const a of byOrder.values()) removeClient(a); byOrder.clear(); });
  // a client who waited too long walks out through the door
  events.on('order:leave', ({ order }) => { const a = byOrder.get(order.id); byOrder.delete(order.id); if (a) leave(a, [DOOR_IN, DOOR_OUT, [7, 0.6]]); });
  // leaving: from the yard after the test (the test step hands the actor back) or through the door
  events.on('order:paid', ({ order }) => {
    const a = byOrder.get(order.id); byOrder.delete(order.id);
    if (!a) return;
    if (a._inYard) { const p = a.root.position; leave(a, [[p.x + 0.6, p.z + 1.4], [p.x + 1.2, p.z + 2.8]]); }
    else leave(a, [DOOR_IN, DOOR_OUT, [7, 0.6]]);
  });
  // follow the player with head and eyes; a waiting line now and then when the smith comes near
  engine.addSystem('client-stage', (dt, t) => {
    stage.lookTarget.copy(camera.position);
    for (const b of byOrder.values()) if (!b._inYard && !b._leaving) b.lookAt(stage.lookTarget);
    const a = stage.counter || [...byOrder.values()][0]; if (!a || a._inYard) return;
    const ph = flow.phase;
    if (flow.autoplay != null || a._walking || state.mode !== 'explore' || !(ph === 'waiting' || ph === 'crafting')) return;
    const dx = camera.position.x - a.root.position.x, dz = camera.position.z - a.root.position.z;
    if (t - lastWait > 30 && dx * dx + dz * dz < 9) {
      lastWait = t;
      say(a.id, pickLine(a.id, ph === 'waiting' ? 'greet' : 'wait', waitIdx++), { actor: a, block: false, ms: 2600 });
    }
  }, 285);
}

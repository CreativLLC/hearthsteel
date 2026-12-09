// Builds the whole world in order: materials, room, outside, lighting, decor, stations, fx.
// Returns { scene, stations: [{ def, root }], ctx } for other modules.
import * as THREE from 'three';
import { initMaterials, mats } from './materials.js';
import { buildRoom } from './room.js';
import { buildOutside } from './outside.js';
import { buildLighting } from './lighting.js';
import { buildDecor } from './decor.js';
import { stations } from './stations/index.js';
import { addBox } from './colliders.js';
import { createSnow } from './fx/snow.js';
import { buildAtmosphere } from './fx/atmosphere.js';
import { rng } from '../core/rng.js';
import { engine } from '../core/engine.js';
import { quality } from '../core/quality.js';
import { events } from '../core/events.js';
import { renderer } from '../core/renderer.js';
import { state } from '../game/state.js';

export const scene = new THREE.Scene();
export const world = { scene, placed: [] };

export function buildWorld() {
  initMaterials();
  const ctx = {
    scene, mats, rng, quality, events, state,
    addSystem: (name, fn, order) => engine.addSystem(name, fn, order),
  };
  buildRoom(ctx);
  buildOutside(ctx);
  buildLighting(ctx);
  buildDecor(ctx);

  for (const def of stations.all()) {
    const root = def.build(ctx);
    if (!root) continue;
    root.userData.stationId = def.id;
    scene.add(root);
    if (def.collide !== false) {
      // Walk collider = the station's floor footprint only: parts that start above knee height
      // (levers, chains, lanterns, tool walls, overhead beams) do not block the floor. A station
      // can give its own world boxes as def.footprint [[minX, minZ, maxX, maxZ], ...].
      if (def.footprint) for (const f of def.footprint) addBox(f[0], f[1], f[2], f[3], def.id);
      else footprint(root, def.id);
    }
    world.placed.push({ def, root });
  }

  const snow = createSnow({ count: Math.round(2500 * quality.get().particles) });
  scene.add(snow);
  engine.addSystem('snow', (dt, t) => snow.userData.update(t, renderer.getPixelRatio()), 300);

  // Haze and distance fog are done by the post haze pass (fx/atmosphere.js), not scene.fog.
  buildAtmosphere(ctx);
  world.ctx = ctx;
  return world;
}

// Nearest station the player can use from (x, z), or null.
export function nearestStation(x, z) {
  let best = null, bd = Infinity;
  for (const { def } of world.placed) {
    const d = Math.hypot(def.pos[0] - x, def.pos[1] - z);
    if (d <= def.useRadius + 0.6 && d < bd) { bd = d; best = def; }
  }
  return best ? { id: best.id, label: best.label, distance: bd } : null;
}

const _fb = new THREE.Box3(), _fu = new THREE.Box3();
function footprint(root, id) {
  root.updateWorldMatrix(true, true);
  _fu.makeEmpty();
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noCollide || !o.visible) return;
    _fb.setFromObject(o);
    if (_fb.isEmpty() || _fb.min.y > 0.8) return;
    _fu.union(_fb);
  });
  if (_fu.isEmpty()) return;
  const p = 0.03;
  addBox(_fu.min.x - p, _fu.min.z - p, _fu.max.x + p, _fu.max.z + p, id);
}

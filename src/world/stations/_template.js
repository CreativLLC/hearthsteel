// Station contract (copy this file, rename it, drop the leading underscore).
// The world calls build(ctx) once; the returned Object3D is added to the scene and,
// unless collide === false, its bounding box becomes a walk collider.
//
// ctx = { scene, mats, rng, quality, addSystem(name, fn(dt, t), order), state, events }
import * as THREE from 'three';
import { box } from '../geo.js';

export default {
  id: 'example',          // unique, used by E-to-use, events and minigames (minigame.station)
  label: 'Example',       // HUD label text
  pos: [0, 0],            // [x, z] meters on the floor; the label floats above this
  labelY: 1.6,            // label anchor height (m)
  useRadius: 1.4,         // E works within this distance (m)
  collide: true,
  // Close camera used while the station is active (Phase 2): world positions.
  view: { pos: [0, 1.5, 1], target: [0, 0.9, 0], fov: 55 },
  build({ mats }) {
    const g = new THREE.Group();
    const m = box(0.5, 0.5, 0.5, mats.plank);
    m.position.y = 0.25;
    g.add(m);
    g.position.set(this.pos[0], 0, this.pos[1]);
    return g;
  },
};

// Walk collision: axis-aligned boxes on the floor plane (XZ, meters). The player is a circle.
// Add with addBox(minX, minZ, maxX, maxZ) or addObject(object3D, pad).
import * as THREE from 'three';

export const colliders = [];

export function addBox(minX, minZ, maxX, maxZ, tag = '') {
  colliders.push({ minX, minZ, maxX, maxZ, tag });
}

const _b = new THREE.Box3();
export function addObject(obj, pad = 0, tag = '') {
  obj.updateWorldMatrix(true, true);
  _b.setFromObject(obj);
  if (_b.isEmpty()) return;
  addBox(_b.min.x - pad, _b.min.z - pad, _b.max.x + pad, _b.max.z + pad, tag);
}

// Push a circle (x, z, radius) out of every box. Returns the corrected {x, z}.
export function resolveCircle(x, z, r) {
  for (let iter = 0; iter < 3; iter++) {
    let moved = false;
    for (const b of colliders) {
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      const dx = x - cx, dz = z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2), push = r - d;
        x += (dx / d) * push; z += (dz / d) * push;
      } else {
        // Center inside the box: leave by the nearest face.
        const opts = [[b.minX - r - x, 0], [b.maxX + r - x, 0], [0, b.minZ - r - z], [0, b.maxZ + r - z]];
        opts.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
        x += opts[0][0]; z += opts[0][1];
      }
      moved = true;
    }
    if (!moved) break;
  }
  return { x, z };
}

// Geometry helpers. box() gives world-scaled UVs (one texture tile per `tile` meters),
// so textures do not stretch on long walls. Every mesh casts and receives shadows by default.
import * as THREE from 'three';

export function box(w, h, d, mat, { tile = 1.5, cast = true, receive = true } = {}) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  // Face order: +x, -x, +y, -y, +z, -z (4 verts each).
  const spans = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, (uv.getX(k) * spans[f][0]) / tile, (uv.getY(k) * spans[f][1]) / tile);
    }
  }
  const m = new THREE.Mesh(g, mat);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

export function cyl(rTop, rBot, h, mat, seg = 16, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat);
  m.castShadow = cast; m.receiveShadow = receive;
  return m;
}

// Place helper: at(mesh, x, y, z) where y is the mesh's BOTTOM for boxes/cylinders built above.
export function at(mesh, x, yBottom, z) {
  mesh.geometry.computeBoundingBox();
  const bb = mesh.geometry.boundingBox;
  mesh.position.set(x, yBottom - bb.min.y, z);
  return mesh;
}

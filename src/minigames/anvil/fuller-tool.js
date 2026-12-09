// The top fuller (made in code): a short forged iron head with a round nose underneath (the nose runs
// along the blade), a mushroomed striking face on top and a long iron rod handle with a leather wrap
// at the end where the left glove holds it. Local frame: origin = the bottom of the nose, +X along
// the blade, +Y up, +Z toward the smith.
//   const ft = fullerTool(scene)  ft.group  ft.top (local)  ft.grip (local)  ft.handleDir (local)  ft.dispose()
import * as THREE from 'three';
import { makeIron } from '../../player/hands/tools.js';

export const SCALE = 1.55, SCALE_Y = 1.15;
export function fullerTool(scene) {
  const iron = makeIron({ name: 'fuller-iron', world: true, tint: 0x8a8580 });
  const hot = new THREE.MeshStandardMaterial({ color: 0x2a1a14, roughness: 0.6, metalness: 0.6, emissive: new THREE.Color(1.0, 0.28, 0.05), emissiveIntensity: 0.0 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x3a2416, roughness: 0.85, metalness: 0 });
  const g = new THREE.Group(); g.name = 'fuller-tool';
  const add = (geo, mat, pos, rot) => { const m = new THREE.Mesh(geo, mat); m.position.copy(pos); if (rot) m.quaternion.copy(rot); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const alongX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
  add(new THREE.CylinderGeometry(0.0105, 0.0105, 0.036, 18), hot, new THREE.Vector3(0, 0.0105, 0), alongX);              // round nose
  add(new THREE.CylinderGeometry(0.0175, 0.0135, 0.052, 8), iron, new THREE.Vector3(0, 0.042, 0));                        // body
  add(new THREE.CylinderGeometry(0.0205, 0.0185, 0.009, 14), iron, new THREE.Vector3(0, 0.072, 0));                       // struck face
  add(new THREE.BoxGeometry(0.03, 0.016, 0.02), iron, new THREE.Vector3(0, 0.02, 0));                                     // neck
  const H = new THREE.Vector3(-0.88, 0.16, 0.45).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), H);
  const base = new THREE.Vector3(0, 0.045, 0);
  add(new THREE.CylinderGeometry(0.0062, 0.0068, 0.3, 10), iron, base.clone().addScaledVector(H, 0.15), q);              // rod
  add(new THREE.CylinderGeometry(0.0098, 0.0098, 0.11, 12), leather, base.clone().addScaledVector(H, 0.245), q);          // wrap
  g.scale.set(SCALE, SCALE_Y, SCALE);   // viewmodel scale like the hammer and tongs (true size read as a toy); kept low so the hammer stays under the top of the view
  scene.add(g);
  g.traverse((o) => { if (o.isMesh) o.renderOrder = -4; });
  return {
    group: g, hotMat: hot,
    top: new THREE.Vector3(0, 0.0765, 0),
    grip: base.clone().addScaledVector(H, 0.245),
    handleDir: H,
    dispose() { g.removeFromParent(); g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); hot.dispose(); leather.dispose(); iron.dispose?.(); },
  };
}

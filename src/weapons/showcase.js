// Display table for finished weapons (dev catalogue shots; also usable as a smith's showcase):
// a low table under a dark wool cloth, weapons laid flat on it, a warm key + cool rim light.
//   const sc = showTable(scene, { pos: [x, z], w, d, lights })   sc.lay(weapon, [x, z] (table-local), yaw)
// Lights are added only when lights = true and must be added before the boot compile (dev shots).
import * as THREE from 'three';

export function showTable(scene, { pos = [0.4, 2.0], w = 1.8, d = 1.0, h = 0.74, lights = true } = {}) {
  const g = new THREE.Group(); g.name = 'weapon-showtable'; g.position.set(pos[0], 0, pos[1]);
  const wood = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.8 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), wood); top.position.y = h - 0.025; top.receiveShadow = true; g.add(top);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.07, h - 0.05, 0.07), wood); l.position.set(sx * (w / 2 - 0.08), (h - 0.05) / 2, sz * (d / 2 - 0.08)); l.castShadow = true; g.add(l); }
  // cloth: a slightly lumpy dark wool sheet that drapes over the front and back edges
  const cg = new THREE.PlaneGeometry(w + 0.04, d + 0.3, 90, 30); cg.rotateX(-Math.PI / 2);
  const p = cg.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), over = Math.max(0, Math.abs(z) - d / 2);
    p.setY(i, 0.002 - over * 1.6);
    if (over > 0) p.setZ(i, Math.sign(z) * (d / 2 + over * 0.25));
  }
  cg.computeVertexNormals();
  const cloth = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0x24262e, roughness: 0.97, metalness: 0, side: THREE.DoubleSide }));
  cloth.position.y = h; cloth.receiveShadow = false; g.add(cloth);
  scene.add(g);
  if (lights) {
    const key = new THREE.SpotLight(0xfff0e0, 6, 4.5, 0.8, 0.7, 2); key.position.set(pos[0] - 0.9, h + 1.7, pos[1] + 1.1); key.target.position.set(pos[0], h, pos[1]);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004;
    const rim = new THREE.DirectionalLight(0x8fb8ff, 3.5); rim.position.set(pos[0] + 1.5, h + 1.2, pos[1] - 2.0); rim.target.position.set(pos[0], h, pos[1]);
    scene.add(key, key.target, rim, rim.target);
  }
  const flat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)));
  return {
    group: g, top: h,
    // lay a finished weapon flat (blade toward +x) with its guard at table-local [x, z]
    lay(wpn, [x, z], yaw = 0, lift = 0.022) {
      const o = wpn.object;
      o.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)).multiply(flat);
      o.position.set(pos[0] + x, h + lift, pos[1] + z);
      scene.add(o);
      return o;
    },
  };
}

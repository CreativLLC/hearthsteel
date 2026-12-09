// Floating brass station labels, projected from 3D each frame (shown when ui.view.labels).
import * as THREE from 'three';
import { stations } from '../../world/stations/index.js';

const items = [];
const v = new THREE.Vector3();
// Per-shot pin overrides: setLabelPin('anvil', [x, y, z]) moves a plate for this page only (null resets).
const pins = new Map();
export function setLabelPin(id, at) {
  if (at) pins.set(id, at); else pins.delete(id);
  for (const it of items) if (it.def.id === id) it.pos.set(...(at || it.home));
}

export default {
  id: 'labels',
  mount(root) {
    for (const def of stations.all()) {
      const el = document.createElement('div');
      el.className = 'hs-plate hs-label';
      el.textContent = def.label;
      el.style.display = 'none';
      root.appendChild(el);
      // labelAt [x, y, z]: optional pin point when the station's use spot is not where its body reads best
      const at = def.labelAt || [def.pos[0], def.labelY, def.pos[1]];
      items.push({ def, el, home: at, pos: new THREE.Vector3(...(pins.get(def.id) || at)) });
    }
  },
  update(dt, { ui, camera }) {
    const show = ui.view.labels && ui.view.visible;
    const w = innerWidth, h = innerHeight;
    for (const it of items) {
      if (!show) { it.el.style.display = 'none'; continue; }
      v.copy(it.pos).applyMatrix4(camera.matrixWorldInverse);
      const behind = v.z > -0.2;
      v.copy(it.pos).project(camera);
      const off = behind || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05;
      it.el.style.display = off ? 'none' : '';
      if (!off) { it.el.style.left = `${((v.x + 1) / 2) * w}px`; it.el.style.top = `${((1 - v.y) / 2) * h}px`; }
    }
  },
};

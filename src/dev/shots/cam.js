// Free camera shot for close-up checks: ?shot=cam&cam=x,y,z,tx,ty,tz,fov[&lit=1][&t=12]
// lit=1 adds a neutral inspection fill light (judge shape and material, not mood).
import * as THREE from 'three';
import { url } from '../../core/url.js';

const v = (url.get('cam') || '0,1.6,2,0,1,0,55').split(',').map(Number);

export default {
  id: 'cam',
  camera: { pos: [v[0], v[1], v[2]], target: [v[3], v[4], v[5]], fov: v[6] || 55 },
  time: Number(url.get('t') || 12),
  seed: 77,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: url.has('labels'), crosshair: false, prompt: null },
  setup({ scene }) {
    if (url.has('stats')) {
      // Per-prop triangle / draw-call counts (Part E props), shown as text for the screenshot.
      const rows = []; let T = 0, C = 0;
      for (const o of scene.children) {
        const id = o.userData.stationId || (o.name === 'room-dressing' ? 'room-dressing' : null);
        if (!id) continue;
        let tris = 0, calls = 0;
        o.traverse((m) => { if (!m.isMesh) return; const g = m.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (m.isInstancedMesh ? m.count : 1); calls++; });
        rows.push(`${id}: ${Math.round(tris)} tris, ${calls} meshes`); T += tris; C += calls;
      }
      rows.push(`TOTAL: ${Math.round(T)} tris, ${C} meshes`);
      const d = document.createElement('pre');
      d.style.cssText = 'position:fixed;left:20px;top:20px;z-index:99;color:#fff;background:#000c;font:28px monospace;padding:12px';
      d.textContent = rows.join('\n');
      document.body.appendChild(d);
    }
    if (!url.has('lit')) return;
    const k = Number(url.get('lit')) || 1;
    scene.add(new THREE.HemisphereLight(0xfff4e8, 0x302820, 1.2 * k));
    const d = new THREE.DirectionalLight(0xffffff, 2.2 * k);
    d.position.set(v[0] + 1.5, v[1] + 2.5, v[2] + 1.0);
    d.target.position.set(v[3], v[4], v[5]);
    scene.add(d, d.target);
  },
};

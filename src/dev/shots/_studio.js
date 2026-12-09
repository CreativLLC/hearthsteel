// Character studio for dev shots: its own small scene (warm key, soft fill, cool rim, plain dark
// background, a code-made room environment for metal), rendered straight to the canvas (ACES) in a grid
// of cells, one client per cell. Used by ?shot=clients (full bodies) and ?shot=portrait (busts).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { renderer } from '../../core/renderer.js';
import { engine } from '../../core/engine.js';
import { assets } from '../../core/assets.js';
import { ui } from '../../ui/ui.js';
import { whenPack, spawnClient } from '../../characters/index.js';
import { updateRim } from '../../characters/material.js';

export function studio(ids, { cols, rows, frame }) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#17110d');
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
  const key = new THREE.DirectionalLight(new THREE.Color(1, 0.82, 0.64), 2.6); key.position.set(-2, 3, 3);
  const fill = new THREE.HemisphereLight(new THREE.Color(0.9, 0.8, 0.7), new THREE.Color(0.15, 0.1, 0.08), 0.7);
  const rim = new THREE.DirectionalLight(new THREE.Color(0.6, 0.72, 1), 2.2); rim.position.set(3, 2.5, -3);
  scene.add(key, fill, rim);
  const cam = new THREE.PerspectiveCamera(frame.fov, 1, 0.05, 50);
  const list = [];
  assets.track(whenPack().then(() => {
    for (const id of ids) { const a = spawnClient(id, { pos: [0, 0], yaw: frame.yaw ?? 0, scene }); a.root.visible = false; list.push(a); }
  }), 'studio clients');
  ui.set({ visible: false });
  engine.setRender(() => {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    const W = size.x / pr, H = size.y / pr, cw = W / cols, ch = H / rows;
    renderer.setRenderTarget(null);
    const tm = renderer.toneMapping, te = renderer.toneMappingExposure;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.setScissorTest(true);
    renderer.setClearColor(scene.background); renderer.clear();
    list.forEach((a, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      const x = c * cw, y = H - (r + 1) * ch;
      renderer.setViewport(x, y, cw, ch); renderer.setScissor(x, y, cw, ch);
      cam.aspect = cw / ch; cam.fov = frame.fov; cam.updateProjectionMatrix();
      const h = a.look.height;
      cam.position.set(...frame.pos(h)); cam.lookAt(...frame.target(h)); cam.updateMatrixWorld();
      updateRim(cam, { warm: new THREE.Vector3(-1, 0.3, 0.6).normalize(), cold: new THREE.Vector3(1, 0.3, -0.6).normalize() });
      for (const b of list) b.root.visible = b === a;
      renderer.render(scene, cam);
    });
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    renderer.toneMapping = tm; renderer.toneMappingExposure = te;
  });
  return list;
}

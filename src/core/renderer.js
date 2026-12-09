// WebGL2 renderer + main camera + resize. Tone mapping is done in the post stack,
// so the renderer itself stays linear (NoToneMapping).
import * as THREE from 'three';
import { quality } from './quality.js';
import { events } from './events.js';

export const renderer = new THREE.WebGLRenderer({
  antialias: false, // MSAA happens in the composer
  powerPreference: 'high-performance',
  stencil: false,
  depth: true,
  preserveDrawingBuffer: false,
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

export const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.05, 120);
camera.position.set(0, 1.65, 2);

export function mountRenderer(el) {
  el.appendChild(renderer.domElement);
  renderer.domElement.id = 'game-canvas';
  applySize();
  addEventListener('resize', applySize);
  events.on('quality:change', applySize);
}

export function applySize() {
  const q = quality.get();
  const pr = Math.min(devicePixelRatio || 1, q.maxPixelRatio) * q.renderScale;
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight, true);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  events.emit('render:resize', { width: innerWidth, height: innerHeight, pixelRatio: pr });
}

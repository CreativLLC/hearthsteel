// Shader warm-up: during the loading frames, render once everything the order flow shows later
// (hot workpiece, gloves + tongs, sparks, the test-cut burst and stand-in materials) so the first use
// in play does not hitch on shader compiles. Removed on 'ready'.
import * as THREE from 'three';
import { events } from '../core/events.js';
import { createWorkpiece } from '../workpiece/workpiece.js';
import { getSparks } from '../world/fx/sparks.js';
import { tongsPoseFromJaw } from '../player/hands/index.js';

export function warmup({ scene, camera, hands }) {
  const fwd = new THREE.Vector3(0, 0, -0.6).applyQuaternion(camera.quaternion).add(camera.position);
  const wp = createWorkpiece({ scene, shape: { type: 'dagger', drawOut: 0.5 }, heat: 950 });
  wp.attachTo({ pos: fwd.toArray(), yaw: 0 }, { u: 0.5 });
  hands.visible = true;
  hands.setGrip('left', 'tongs');
  const tp = tongsPoseFromJaw(fwd, new THREE.Vector3(0.3, -0.2, -0.9).normalize(), new THREE.Vector3(0, -1, 0));
  hands.setToolPose('tongs', tp.pos, tp.q);
  const sp = getSparks(scene);
  sp.burst(fwd, { quality: 0.3, heat: 0.5, seed: 1, count: 8 });
  const g = new THREE.Group();
  const pts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([fwd.x, fwd.y, fwd.z]), 3)),
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.01, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false;
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 4), new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.9 }));
  m.position.copy(fwd); m.castShadow = true;
  g.add(pts, m); scene.add(g);
  events.once('ready', () => {
    wp.dispose(); hands.hide('tongs'); hands.visible = false; sp.clear?.();   // keeps a ?shot='s protected burst (sparks.setProtect)
    g.removeFromParent(); pts.geometry.dispose(); pts.material.dispose(); m.geometry.dispose(); m.material.dispose();
  });
}

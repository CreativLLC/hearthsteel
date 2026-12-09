// Everything beyond the walls: the small fenced snowy yard right outside the door, snow drifts,
// a dusting of snow blown in over the door sill, and painted night backdrops (unlit, tinted) on
// gently curved panels: the village street behind the yard, the rooftops behind the window, a
// night sky cylinder behind both. If a backdrop image is missing, a code-made night gradient with
// a moon disc stands in.
import * as THREE from 'three';
import { YARD, ROOM, DOOR } from './layout.js';
import { addBox } from './colliders.js';
import { assets } from '../core/assets.js';
import { makeRng } from '../core/rng.js';
import { hewnBeam, roundedStone, bevelBox, mergeStatic, noise3 } from './arch/shapes.js';

const BD = import.meta.env.BASE_URL + 'backdrops/';
export const BACKDROP_TINT = new THREE.Color(0.5, 0.58, 0.85);

export function buildOutside({ scene, mats }) {
  const r = makeRng(5501);
  const g = new THREE.Group(); g.name = 'outside';
  scene.background = new THREE.Color(0x03060f);

  // ---- ground: snow, gently drifted, ends before the backdrop ----
  const gx0 = -20, gx1 = 22.2, gz0 = -13.2, gz1 = 26;
  const gg = new THREE.PlaneGeometry(gx1 - gx0, gz1 - gz0, 90, 90);
  gg.rotateX(-Math.PI / 2);
  gg.translate((gx0 + gx1) / 2, 0, (gz0 + gz1) / 2);
  const P = gg.attributes.position, UV = gg.attributes.uv;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i);
    UV.setXY(i, x, -z);
    const inside = x > ROOM.minX - 0.5 && x < ROOM.maxX + 0.45 && z > ROOM.minZ - 0.5 && z < ROOM.maxZ + 0.5;
    // Under the room the snow sinks well below the cobble grout plane (y -0.03): at -0.03 it was
    // coplanar with the grout and z-fought in every floor joint (the round 7 "floor flicker").
    const deep = x > ROOM.minX && x < ROOM.maxX - 0.2 && z > ROOM.minZ && z < ROOM.maxZ;
    let y = inside ? (deep ? -0.11 : -0.02) : 0.03 + noise3(x * 0.35, 0, z * 0.35) * 0.06;
    // drifts against the building's outer walls and the fence
    const dWall = Math.max(0, Math.min(Math.abs(x - (ROOM.maxX + ROOM.wallT)), 3));
    if (!inside && x > ROOM.maxX) y += Math.max(0, 0.35 - dWall * 0.25) * (Math.abs(z - DOOR.center) > 1.2 ? 1 : 0.15);
    const dF = Math.min(Math.abs(z - YARD.minZ), Math.abs(z - YARD.maxZ), Math.abs(x - YARD.maxX));
    if (!inside) y += Math.max(0, 0.18 - dF * 0.2) * (0.6 + 0.4 * noise3(x * 2, 1, z * 2));
    P.setY(i, y - 0.01);
  }
  gg.computeVertexNormals();
  const ground = new THREE.Mesh(gg, mats.snow);
  ground.receiveShadow = true; ground.name = 'ground';
  g.add(ground);

  // ---- yard fence: hewn posts + rails with snow caps ----
  const { minX, maxX, minZ, maxZ } = YARD;
  const F = [];
  const posts = [];
  for (let x = minX + 0.6; x <= maxX + 0.01; x += 1.4) posts.push([x, minZ], [x, maxZ]);
  for (let z = minZ + 1.4; z < maxZ - 0.1; z += 1.4) posts.push([maxX, z]);
  posts.push([maxX, maxZ]);
  for (const [x, z] of posts) {
    const h = 1.15 + r() * 0.12;
    F.push({ geo: hewnBeam(h, 0.13, 0.13, { rng: r, axis: 'y', wobble: 1.4 }), mat: mats.timberOut, pos: [x + r.range(-0.04, 0.04), h / 2 - 0.05, z], rot: [r.range(-0.04, 0.04), r() * 3, r.range(-0.05, 0.05)] });
    F.push({ geo: roundedStone(0.17, 0.07, 0.17, { rng: r, lump: 0.01, r: 0.03 }), mat: mats.snow, pos: [x, h - 0.03, z] });
  }
  const rail = (x0, z0, x1, z1, y) => {
    const len = Math.hypot(x1 - x0, z1 - z0) + 0.3;
    const yaw = -Math.atan2(z1 - z0, x1 - x0);
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    F.push({ geo: hewnBeam(len, 0.08, 0.1, { rng: r, axis: 'x', wobble: 1.6 }), mat: mats.timberOut, pos: [mx, y, mz], rot: [0, yaw, r.range(-0.03, 0.03)] });
    F.push({ geo: bevelBox(len * 0.96, 0.035, 0.09, { r: 0.016, grain: 'x' }), mat: mats.snow, pos: [mx, y + 0.065, mz], rot: [0, yaw, 0] });
  };
  const sideX = (z) => { const xs = posts.filter((p) => p[1] === z).map((p) => p[0]).sort((a, b) => a - b); for (let i = 0; i < xs.length - 1; i++) for (const y of [0.45, 0.9]) rail(xs[i], z, xs[i + 1], z, y); };
  sideX(minZ); sideX(maxZ);
  { const zs = posts.filter((p) => p[0] === maxX).map((p) => p[1]).sort((a, b) => a - b); for (let i = 0; i < zs.length - 1; i++) for (const y of [0.45, 0.9]) rail(maxX, zs[i], maxX, zs[i + 1], y); }
  // a few snow lumps in the yard
  for (let i = 0; i < 7; i++) {
    const x = r.range(minX + 0.5, maxX - 0.4), z = r.range(minZ + 0.3, maxZ - 0.3);
    if (Math.abs(z - DOOR.center) < 1.4 && x < minX + 2.5) continue;
    F.push({ geo: roundedStone(r.range(0.4, 1.1), r.range(0.12, 0.25), r.range(0.4, 0.9), { rng: r, lump: 0.03 }), mat: mats.snow, pos: [x, 0.0, z], rot: [0, r() * 3, 0] });
  }
  // snow blown in over the sill: a thin tongue on the floor just inside the door
  F.push({ geo: roundedStone(0.5, 0.1, 1.5, { rng: r, lump: 0.02, r: 0.045 }), mat: mats.snow, pos: [ROOM.maxX + ROOM.wallT + 0.25, 0.03, DOOR.center], rot: [0, 0, 0] });
  g.add(mergeStatic(F, { name: 'yard' }));
  addBox(minX, minZ - 0.1, maxX, minZ + 0.1, 'fence');
  addBox(minX, maxZ - 0.1, maxX, maxZ + 0.1, 'fence');
  addBox(maxX - 0.1, minZ, maxX + 0.1, maxZ, 'fence');

  // ---- backdrops ----
  // Door / yard: curved panel beyond the yard, facing -x.
  g.add(backdrop('door_village.jpg', { center: [23, 0, -13], facing: [-1, 0], width: 66, bottom: -11.5, radius: 55, horizon: 0.36 }));
  // Window: rooftops behind the back wall, facing +z.
  // shifted left + down so the painted moon sits in the window from the room's main views
  g.add(backdrop('window_village.jpg', { center: [-12.0, 0, -14], facing: [0, 1], width: 30, bottom: -11.5, radius: 45 }));
  // Sky: cylinder behind everything.
  g.add(skyCylinder());

  scene.add(g);
  return g;
}

// Curved unlit panel. Tries the painted image; on failure uses a code-made night gradient.
function backdrop(file, { center, facing, width, bottom, radius = 40, horizon = 0.4 }) {
  const h = width * (1729 / 3072);
  const seg = 24;
  const arc = width / radius;
  const geo = new THREE.PlaneGeometry(width, h, seg, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), a = (x / width) * arc;
    p.setX(i, Math.sin(a) * radius);
    p.setZ(i, radius - Math.cos(a) * radius);
  }
  geo.translate(0, h / 2 + bottom, 0);
  const mat = new THREE.MeshBasicMaterial({ color: BACKDROP_TINT, fog: false, depthWrite: true });
  mat.map = fallbackTexture(horizon);
  assets.track(new Promise((res) => {
    new THREE.TextureLoader().load(BD + file, (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      mat.map = t; mat.needsUpdate = true; res(t);
    }, undefined, () => { console.info(`[outside] backdrop ${file} missing, using gradient`); res(null); });
  }), 'backdrop ' + file);
  const m = new THREE.Mesh(geo, mat);
  // panel faces +z in local space (curving away at the edges); turn it to face `facing`
  m.rotation.y = Math.atan2(facing[0], facing[1]);
  m.position.set(...center);
  m.name = 'backdrop:' + file;
  return m;
}

function skyCylinder() {
  const geo = new THREE.CylinderGeometry(60, 60, 70, 48, 1, true);
  const mat = new THREE.MeshBasicMaterial({ color: BACKDROP_TINT.clone().multiplyScalar(0.8), side: THREE.BackSide, fog: false });
  mat.map = fallbackTexture(0.0);
  assets.track(new Promise((res) => {
    new THREE.TextureLoader().load(BD + 'sky_night.jpg', (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(3, 1);
      mat.map = t; mat.needsUpdate = true; res(t);
    }, undefined, () => res(null));
  }), 'backdrop sky');
  const m = new THREE.Mesh(geo, mat);
  m.position.set(0, 20, 0);
  m.name = 'sky';
  return m;
}

// Night gradient with a moon disc and a few stars (code-made fallback).
function fallbackTexture(horizon) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576;
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 0, 576);
  gr.addColorStop(0, '#060d26'); gr.addColorStop(0.6, '#1a2f5e'); gr.addColorStop(1, '#3a5590');
  x.fillStyle = gr; x.fillRect(0, 0, 1024, 576);
  const r = makeRng(77);
  for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`; x.fillRect(r() * 1024, r() * 576 * 0.7, 1.5, 1.5); }
  const mg = x.createRadialGradient(700, 110, 10, 700, 110, 90);
  mg.addColorStop(0, '#f4f8ff'); mg.addColorStop(0.35, '#e8f0ff'); mg.addColorStop(0.4, 'rgba(160,190,255,0.5)'); mg.addColorStop(1, 'rgba(60,90,160,0)');
  x.fillStyle = mg; x.fillRect(560, 0, 300, 260);
  if (horizon > 0) { x.fillStyle = '#c8d6f0'; x.fillRect(0, 576 * (1 - horizon), 1024, 576 * horizon); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

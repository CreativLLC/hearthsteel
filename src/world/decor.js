// Room dressing owned by the room/lighting pass: iron wall brackets with hanging lanterns
// (glowing glass + small warm unshadowed light), chains and hooks hanging from the tie beams.
import * as THREE from 'three';
import { noise1, makeRng } from '../core/rng.js';
import { bevelBox, chainLinks, mergeStatic } from './arch/shapes.js';
import { ROOF } from './room.js';
import { lights } from './lighting.js';

export const LANTERN_COLOR = new THREE.Color(1.0, 0.36, 0.11);
// Lantern spots: [x, y, z, wallNormalX, wallNormalZ] (normal = direction the bracket points).
// 'hang' = hangs on a chain from the tie beam above instead of a wall bracket.
export const LANTERNS = [
  { pos: [-3.45, 2.2, -3.5], n: [0, 1], light: false }, // back wall, left of the window (glow only: workbench lantern lights here)
  { pos: [3.45, 2.25, -3.5], n: [0, 1], light: false }, // back wall, right of the bellows (glow only: the bellows lantern lights here)
  { pos: [4.5, 2.25, -1.25], n: [-1, 0], i: 11 },    // right wall, beside the door
  { pos: [-4.5, 2.25, -0.5], n: [1, 0], i: 10 },       // left wall, at the front end of the weapon racks (glints on the blades)
  { pos: [-4.5, 2.1, 1.95], n: [1, 0], i: 7 }, // round 6: lit, the front-left corner was murky at eye height; // left wall, over the material bench (glow only: the bench has its own ore glow + the grindstone lantern)
  { pos: [0.1, 2.2, 4.5], n: [0, -1], i: 8 }, // round 6: wall now 1 m further back, its 4 m reach stops short of the anvil; // front wall, over the whetstone (glow only: it reached the anvil from behind the anvil camera and washed the hammer beige)
  { pos: [-2.4, 2.3, -0.7], hang: true, i: 9 },     // hanging over the quench trough
  { pos: [2.6, 1.95, -1.75], hang: true, i: 21 },   // hanging in front of the bellows: keys the side of the leather wedge
  { pos: [-1.85, 2.15, 0.3], hang: true, i: 17 },   // hanging over the grindstone (just out of the workshop frame): keys the wheel face + crank
];
// Practical light (per lantern): candela, cutoff distance.
export const LANTERN_LIGHT = { intensity: 11.0, distance: 4.0 }; // small warm pools, not a room fill

// Lantern glass: bright flame-yellow centre falling to deep amber at the panel edges (multiplied by
// the HDR glass colour), so lanterns read warm and coloured instead of a flat white box.
let glassTex = null;
export function lanternGlassMap() {
  if (glassTex) return glassTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 38, 2, 32, 34, 40);
  g.addColorStop(0, '#fffaf0'); g.addColorStop(0.22, '#ffd890'); g.addColorStop(0.55, '#d86818'); g.addColorStop(1, '#4a1402');   // final tune: hot core, falloff
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  glassTex = new THREE.CanvasTexture(c); glassTex.colorSpace = THREE.SRGBColorSpace;
  return glassTex;
}

export function buildDecor({ scene, mats, addSystem, quality }) {
  mats.glassGlow.map = lanternGlassMap(); mats.glassGlow.needsUpdate = true;
  const g = new THREE.Group(); g.name = 'decor';
  const r = makeRng(7301);

  // ---- lanterns ----
  const iron = [], glass = [];
  const lanternLights = [];
  const lanternGeo = makeLantern();
  for (const L of LANTERNS) {
    const [x, y, z] = L.pos;
    let hx = x, hz = z, hy = y; // lantern hang point
    if (L.hang) {
      const top = ROOF.tieY - 0.15;
      iron.push({ geo: chainLinks(top - y - 0.05, { link: 0.07, wire: 0.009 }), pos: [x, top, z] });
      hy = y;
    } else {
      const [nx, nz] = L.n;
      const yaw = Math.atan2(nx, nz);
      const arm = 0.36;
      // backplate, arm, diagonal brace, scroll tip
      iron.push({ geo: bevelBox(0.09, 0.26, 0.02, { r: 0.006, seg: 1 }), pos: [x + nx * 0.01, y + 0.42, z + nz * 0.01], rot: [0, yaw, 0] });
      iron.push({ geo: bevelBox(0.026, 0.026, arm, { r: 0.006, seg: 1 }), pos: [x + nx * arm / 2, y + 0.5, z + nz * arm / 2], rot: [0, yaw, 0] });
      const br = Math.hypot(arm * 0.7, 0.22);
      iron.push({ geo: bevelBox(0.018, 0.018, br, { r: 0.005, seg: 1 }), pos: [x + nx * arm * 0.35, y + 0.39, z + nz * arm * 0.35], rot: [-Math.atan2(0.22, arm * 0.7), yaw, 0], order: 'YXZ' });
      iron.push({ geo: new THREE.TorusGeometry(0.035, 0.007, 5, 12, Math.PI * 1.5), pos: [x + nx * (arm + 0.02), y + 0.535, z + nz * (arm + 0.02)], rot: [0, yaw + Math.PI / 2, 0] });
      hx = x + nx * (arm - 0.03); hz = z + nz * (arm - 0.03);
      iron.push({ geo: chainLinks(0.12, { link: 0.05, wire: 0.006 }), pos: [hx, y + 0.49, hz] });
      hy = y + 0.36; // lantern ring just under the short chain
    }
    const yaw = r() * Math.PI;
    iron.push({ geo: lanternGeo.iron, pos: [hx, hy, hz], rot: [0, yaw, 0] });
    glass.push({ geo: lanternGeo.glass, pos: [hx, hy, hz], rot: [0, yaw, 0] });
    if (L.light === false) continue; // glass glow only (keeps the light count down where pools overlap)
    const l = new THREE.PointLight(LANTERN_COLOR, L.i ?? LANTERN_LIGHT.intensity, LANTERN_LIGHT.distance, 2);
    l.position.set(hx, hy - 0.19, hz);
    g.add(l);
    lanternLights.push(l);
  }

  // ---- chains and hooks from the tie beams ----
  const hooks = [[-3.1, -2.3, 1.0], [3.6, -2.3, 0.6]]; // just two: the critic called the old forest of chains clutter
  for (const [x, z, len] of hooks) {
    const top = ROOF.tieY - 0.15;
    iron.push({ geo: chainLinks(len, { link: 0.075, wire: 0.01 }), pos: [x, top, z], rot: [0, r() * Math.PI, 0] });
    const hook = new THREE.TorusGeometry(0.05, 0.011, 6, 14, Math.PI * 1.3);
    iron.push({ geo: hook, pos: [x, top - len - 0.05, z], rot: [0, r() * Math.PI, Math.PI * 0.85] });
  }

  const merged = mergeStatic([
    ...iron.map((p) => ({ ...p, mat: mats.ironDark })),
    ...glass.map((p) => ({ ...p, mat: mats.glassGlow })),
  ], { name: 'ironwork' });
  merged.traverse((o) => { if (o.isMesh && o.material === mats.glassGlow) { o.castShadow = false; } });
  g.add(merged);

  addSystem('lantern-flicker', (dt, t) => {
    lanternLights.forEach((l, i) => { l.intensity = LANTERN_LIGHT.intensity * (0.88 + 0.12 * noise1(t * 5 + i * 13)) * lights.roomDim; });
    mats.glassGlow.color.setRGB(1.0, 0.64, 0.32).multiplyScalar(3.2 * (0.92 + 0.08 * noise1(t * 4.3)));
  }, 300);

  scene.add(g);
  return g;
}

// A small iron cage lantern: base plate, 4 corner posts, pyramid cap with ring. Origin = top ring.
export function makeLantern() {
  const parts = [];
  const H = 0.24, Wd = 0.13;
  parts.push({ geo: bevelBox(Wd + 0.03, 0.025, Wd + 0.03, { r: 0.006, seg: 1 }), pos: [0, -H - 0.06, 0] });
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    parts.push({ geo: bevelBox(0.012, H, 0.012, { r: 0.003, seg: 1 }), pos: [sx * Wd / 2, -H / 2 - 0.06, sz * Wd / 2] });
  }
  const cap = new THREE.ConeGeometry(Wd * 0.85, 0.08, 4); cap.rotateY(Math.PI / 4);
  parts.push({ geo: cap, pos: [0, -0.04, 0] });
  parts.push({ geo: new THREE.TorusGeometry(0.022, 0.005, 5, 10), pos: [0, 0.01, 0] });
  const ironG = mergeStatic(parts.map((p) => ({ ...p, mat: 'i' })), { name: 'l' }).children[0].geometry;
  const glassG = new THREE.BoxGeometry(Wd * 0.9, H * 0.85, Wd * 0.9).translate(0, -H / 2 - 0.06, 0);
  return { iron: ironG, glass: glassG };
}

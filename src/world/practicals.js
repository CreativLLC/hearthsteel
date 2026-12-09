// Station practicals: small motivated lights that give each work station its own warm pool, a key
// on the prop and a glint on its metal (the wall lanterns in decor.js cover the walls).
//  - counter: light inside the counter's own lantern (anchor `lantern`)
//  - rune bench: candle light (anchor `candle`)
//  - workbench, whetstone: a small cage lantern standing on the bench end (whetstone: glow only)
// Unshadowed point lights with a short cutoff. Built after the stations (from atmosphere.js) so the
// anchors exist, and before the first compile so the light count never changes at runtime.
import * as THREE from 'three';
import { noise1 } from '../core/rng.js';
import { mergeStatic } from './arch/shapes.js';
import { makeLantern, LANTERN_COLOR } from './decor.js';
import { pm } from './props/prop-materials.js';
import { lights } from './lighting.js';

export const CANDLE_COLOR = new THREE.Color(1.0, 0.64, 0.34);

const anchorsOf = (scene, id) => {
  let a = null;
  scene.traverse((o) => { if (!a && o.userData.stationId === id) a = o.userData.anchors; });
  return a;
};
const v3 = (p) => (p?.isVector3 ? p.clone() : p ? new THREE.Vector3(p[0], p[1], p[2]) : null);

export function buildPracticals({ scene, mats, addSystem }) {
  const g = new THREE.Group(); g.name = 'practicals';
  const list = []; // { light, base, seed }
  // counter lantern glass is a cylinder (radial map would smear around it): flat warm amber instead
  // final tune: hotter, brighter amber so the counter lantern blooms (the kit's UVs do not suit a gradient map)
  if (pm.lanternGlass) pm.lanternGlass.color.setRGB(1.0, 0.3, 0.05).multiplyScalar(1.3);
  const add = (pos, color, intensity, distance, seed) => {
    const l = new THREE.PointLight(color, intensity, distance, 2);
    l.position.copy(pos);
    g.add(l);
    list.push({ light: l, base: intensity, seed });
    return l;
  };

  // counter lantern (mesh is part of the counter station)
  const ca = anchorsOf(scene, 'counter');
  if (ca?.lantern) add(v3(ca.lantern).add(new THREE.Vector3(0, -0.01, 0)), LANTERN_COLOR, 4.5, 3.6, 1);

  // rune bench candle
  const ra = anchorsOf(scene, 'rune-bench');
  if (ra?.candle) add(v3(ra.candle).add(new THREE.Vector3(0, 0.04, 0)), CANDLE_COLOR, 1.6, 2.6, 2);

  // workbench: a standing cage lantern on the right end of the top
  const wa = anchorsOf(scene, 'workbench');
  if (wa?.top) {
    const top = v3(wa.top);
    const geo = makeLantern();
    const p = new THREE.Vector3(top.x + 0.6, top.y + 0.335, top.z - 0.14);
    const parts = [
      { geo: geo.iron, mat: mats.ironDark, pos: p.toArray(), rot: [0, 0.4, 0] },
      { geo: geo.glass, mat: mats.glassGlow, pos: p.toArray(), rot: [0, 0.4, 0] },
    ];
    const m = mergeStatic(parts, { name: 'workbench-lantern' });
    m.traverse((o) => { if (o.isMesh && o.material === mats.glassGlow) o.castShadow = false; });
    g.add(m);
    add(p.clone().add(new THREE.Vector3(-0.5, 0.85, 0.5)), LANTERN_COLOR, 9, 3.4, 3); // up and out in front of the tool wall: hammers + tongs read as a lit board, the bench top still gets the pool
  }

  // whetstone: a standing cage lantern on the left end of its bench
  const sa = anchorsOf(scene, 'whetstone');
  if (sa?.stone) {
    const st = v3(sa.stone);
    const geo = makeLantern();
    const p = new THREE.Vector3(st.x - 0.34, 0.84 + 0.335, st.z + 0.08);
    const m = mergeStatic([
      { geo: geo.iron, mat: mats.ironDark, pos: p.toArray(), rot: [0, -0.3, 0] },
      { geo: geo.glass, mat: mats.glassGlow, pos: p.toArray(), rot: [0, -0.3, 0] },
    ], { name: 'whetstone-lantern' });
    m.traverse((o) => { if (o.isMesh && o.material === mats.glassGlow) o.castShadow = false; });
    g.add(m);
    // glass glow only: the front-wall warm fill in lighting.js (roofFills[2], right above this bench)
    // lights the bench, and a light here reached the anvil from behind the anvil camera (beige hammer)
  }

  scene.add(g);
  addSystem('practicals-flicker', (dt, t) => {
    for (const it of list) it.light.intensity = it.base * (0.88 + 0.12 * noise1(t * (it.seed === 2 ? 9 : 5) + it.seed * 17)) * lights.roomDim;
  }, 300);
  return list.map((it) => it.light);
}

// Upgrades you can see in the workshop (Phase 7). Small props built ONCE at load from the shared world
// materials (programs already compiled; no new lights, no material changes), visible during the boot
// compile and then shown/hidden by upgrade level (visibility toggles only). `?upg=all` shows everything.
//   forge: firebrick stacks by the hearth | anvil: a swage block, then a hardy stake | hammers: hammers
//   on a wall rail | quench: oil casks by the trough | whetstones: spare stones on the whetstone bench |
//   chisels: chisels on the rune bench | hilt: silver / gold / gem stock on the workbench |
//   decor: banners, a shield trophy, a guild crest | apprentice: Tam's stool and apron by the bellows.
//   Bellows: no prop (the apprentice and the heat band show it).
import * as THREE from 'three';
import { box, cyl, at } from './geo.js';
import { mats } from './materials.js';
import { stations } from './stations/index.js';
import { events } from '../core/events.js';
import { url } from '../core/url.js';
import { state } from '../game/state.js';

const groups = {};   // id -> [Object3D per level]

function grp(id, level, ...meshes) {
  const g = new THREE.Group(); g.name = `upgrade-${id}-${level}`;
  for (const m of meshes) g.add(m);
  (groups[id] ||= [])[level - 1] = g;
  return g;
}
const anchor = (st, name) => stations.get(st)?.anchors?.[name];

function hammerProp(x, y, z, len = 0.42) {
  const h = cyl(0.014, 0.016, len, mats.timber, 8); h.position.set(x, y - len / 2, z);
  const head = box(0.11, 0.045, 0.045, mats.ironDark); head.position.set(x, y - len - 0.01, z);
  return [h, head];
}

export function initUpgradeLooks(scene) {
  const root = new THREE.Group(); root.name = 'upgrade-looks'; scene.add(root);
  const add = (g) => { root.add(g); return g; };
  // forge: firebrick stacks on the floor to the left of the hearth
  for (let L = 1; L <= 3; L++) {
    const ms = [];
    for (let i = 0; i < 2 + L; i++) { const b = at(box(0.23, 0.065, 0.11, mats.forgeBrick, { tile: 0.5 }), -0.55 - (L - 1) * 0.27, 0.065 * i, -3.0); b.rotation.y = (i % 2) * 0.35 - 0.1; ms.push(b); }
    add(grp('forge', L, ...ms));
  }
  // anvil: a swage block (L2) and a stake (L3) beside the anvil
  add(grp('anvil', 1));
  add(grp('anvil', 2, at(box(0.3, 0.12, 0.3, mats.ironDark), 1.15, 0, -0.75)));
  add(grp('anvil', 3, at(cyl(0.09, 0.12, 0.55, mats.stump), 1.25, 0, 0.1), at(box(0.12, 0.08, 0.08, mats.ironDark), 1.25, 0.55, 0.1)));
  // hammers on a rail on the back wall right of the workbench
  const rail = at(box(0.8, 0.04, 0.04, mats.timber), -0.25, 1.62, -3.27);
  for (let L = 1; L <= 3; L++) add(grp('hammers', L, ...(L === 1 ? [rail] : []), ...hammerProp(-0.52 + L * 0.2, 1.6, -3.24, 0.34 + L * 0.04)));
  // quench oils: casks by the trough
  const q = anchor('quench', 'surface') || [-2.55, 0.6, -1.65];
  for (let L = 1; L <= 3; L++) add(grp('quench', L, at(cyl(0.12 + L * 0.02, 0.12 + L * 0.02, 0.3 + L * 0.06, L === 2 ? mats.timber : mats.ironDark, 14), q[0] - 0.75, 0, q[2] - 0.55 + L * 0.34)));
  // whetstones: spare stones on the whetstone bench
  const w = anchor('whetstone', 'stone') || [0.6, 0.9, 4.1];
  for (let L = 1; L <= 3; L++) add(grp('whetstones', L, at(box(0.18, 0.04, 0.055, mats.grindstone), w[0] - 0.42 - L * 0.08, w[1] - 0.1, w[2] - 0.06 + (L % 2) * 0.03)));
  // rune chisels on the rune bench
  const r = anchor('rune-bench', 'work') || [-1.6, 0.9, 4.0];
  for (let L = 1; L <= 3; L++) { const c = cyl(0.007, 0.007, 0.17, mats.iron, 6); c.rotation.z = Math.PI / 2; c.position.set(r[0] + 0.34, r[1] + 0.008, r[2] - 0.12 + L * 0.05); add(grp('chisels', L, c)); }
  // hilt stock on the workbench: silver bar, gold bar, a gem pouch
  const t = anchor('workbench', 'top') || [-1.38, 0.9, -3.0];
  add(grp('hilt', 1, at(box(0.12, 0.025, 0.04, mats.iron), t[0] + 0.55, t[1], t[2] - 0.12)));
  add(grp('hilt', 2, at(box(0.12, 0.025, 0.04, mats.iron), t[0] + 0.55, t[1] + 0.025, t[2] - 0.12)));
  add(grp('hilt', 3, at(cyl(0.04, 0.05, 0.07, mats.leather, 10), t[0] + 0.72, t[1], t[2] - 0.1)));
  // decor: banners (L1), a shield trophy (L2), a guild crest (L3) on the left wall
  const X = -4.44;
  const banner = (z) => { const rod = cyl(0.012, 0.012, 0.66, mats.iron, 6); rod.rotation.x = Math.PI / 2; rod.position.set(X, 2.86, z); const c = box(0.02, 1.05, 0.56, mats.leather, { tile: 0.6 }); c.position.set(X + 0.01, 2.32, z); return [rod, c]; };
  add(grp('decor', 1, ...banner(0.35), ...banner(2.45)));
  const sh = cyl(0.34, 0.34, 0.04, mats.timber, 20); sh.rotation.z = Math.PI / 2; sh.position.set(X + 0.03, 2.2, 1.4);
  const boss = cyl(0.08, 0.08, 0.05, mats.iron, 12); boss.rotation.z = Math.PI / 2; boss.position.set(X + 0.05, 2.2, 1.4);
  const sp1 = cyl(0.012, 0.012, 1.3, mats.timber, 6); sp1.rotation.x = 0.8; sp1.position.set(X + 0.01, 2.2, 1.4);
  const sp2 = sp1.clone(); sp2.rotation.x = -0.8;
  add(grp('decor', 2, sh, boss, sp1, sp2));
  const plaque = box(0.04, 0.5, 0.42, mats.timber, { tile: 0.5 }); plaque.position.set(X + 0.02, 2.95, 1.4);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 24), mats.iron); ring.rotation.y = Math.PI / 2; ring.position.set(X + 0.05, 2.95, 1.4);
  add(grp('decor', 3, plaque, ring));
  // apprentice: Tam's stool by the bellows and his apron on a peg
  const stool = at(cyl(0.17, 0.15, 0.05, mats.timber, 14), 2.15, 0.45, -1.95);
  const legs = [0, 1, 2].map((i) => { const l = cyl(0.02, 0.025, 0.45, mats.timber, 6); l.position.set(2.15 + 0.1 * Math.cos(i * 2.09), 0.225, -1.95 + 0.1 * Math.sin(i * 2.09)); return l; });
  const apron = box(0.38, 0.62, 0.015, mats.leather, { tile: 0.6 }); apron.position.set(2.2, 1.45, -3.27);
  add(grp('apprentice', 1, stool, ...legs, apron));
  add(grp('apprentice', 2));
  // compile with the scene, then follow the upgrade levels
  root.visible = true;
  const apply = () => {
    const all = url.get('upg') === 'all';
    for (const [id, lv] of Object.entries(groups)) lv.forEach((g, i) => { if (g) g.visible = all || (state.upgrades[id] || 0) > i; });
  };
  events.once('ready', apply);
  events.on('upgrades:change', apply);
  events.on('shot:applied', () => setTimeout(apply, 0));
  return { apply, groups };
}

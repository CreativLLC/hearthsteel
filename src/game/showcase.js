// The built-in Showcase slot (Phase 8, for recording): a fixed late-game state that starts fresh every
// time it is loaded and is never saved (flow.devSession = 'showcase'):
//   night 9, noble clients (reputation 220), every upgrade at its top level, every material unlocked,
//   25 000 gold, a history of masterwork and legendary pieces of all four types and three elements
//   (they fill the weapon rack), and tonight a rush of three rich orders arriving within seconds.
// A showcase table in the front-right corner carries four more pieces while the session runs. It is built
// at boot (visible for the boot shader compile, then hidden); only visibility changes later, no lights.
//   showcaseState() -> plain state data for flow.loadData   initShowcaseTable(scene)
import * as THREE from 'three';
import { preset } from '../weapons/presets.js';
import { buildFinishedWeapon } from '../weapons/finished.js';
import { UPGRADES, MATERIAL_UNLOCKS } from './data/progression.js';
import { events } from '../core/events.js';
import { state } from './state.js';

export const SHOWCASE_ROSTER = ['seraphine', 'aldric', 'osric'];

const GOLD_PARTS = {
  longsword: { guard: 'gold-guard', grip: 'walnut-silver', pommel: 'gem-pommel' },
  dagger: { guard: 'silver-guard', grip: 'walnut-silver', pommel: 'gem-pommel' },
  axe: { guard: 'brass-guard', grip: 'oak', pommel: 'iron-wheel' },
  spear: { guard: 'silver-guard', grip: 'ash', pommel: 'iron-disc' },
};
// [type, element, grade, overall, seed]: the first four hang on the rack (best overall first)
const PIECES = [
  ['longsword', 'frost', 'legendary', 0.99, 21],
  ['axe', 'fire', 'legendary', 0.985, 33],
  ['spear', 'lightning', 'masterwork', 0.975, 45],
  ['longsword', 'fire', 'masterwork', 0.972, 52],
  ['longsword', 'lightning', 'legendary', 0.968, 61],
  ['dagger', 'frost', 'masterwork', 0.95, 72],
  ['dagger', 'fire', 'legendary', 0.948, 83],
  ['axe', 'frost', 'masterwork', 0.94, 94],
];
const CLIENT_OF = { longsword: 'aldric', axe: 'osric', spear: 'hamish', dagger: 'seraphine' };

function piece([type, element, grade, overall, seed], night) {
  const p = preset(type, element, { steel: 'master', quality: 1, seed, parts: GOLD_PARTS[type] });
  Object.assign(p, { grade, overall, stats: { sharpness: 0.96, balance: 0.95, toughness: 0.94, element: 0.97 } });
  return { night, client: CLIENT_OF[type], weapon: type, element, grade, overall, price: grade === 'legendary' ? 1480 : 1120, stars: 4, wish: true, late: false, piece: p };
}

export function showcaseState() {
  const upgrades = Object.fromEntries(UPGRADES.map((u) => [u.id, u.levels.length]));
  const unlocks = Object.fromEntries(MATERIAL_UNLOCKS.map((m) => [m.id, 1]));
  return {
    night: 9, timeOfNight: 0.45, snow: 0.85, gold: 25000, reputation: 220, tier: 'noble', upgrades,
    inventory: { steel: {}, ore: {}, hilt: {}, unlocks },
    progress: { nightClient: 0, history: PIECES.map((x, i) => piece(x, 2 + i)), roster: [...SHOWCASE_ROSTER], served: [], atShop: false },
    mastery: {}, playTime: 4 * 3600 + 1260, stats: { ordersDone: 38, goldEarned: 21400, left: 1 },
    settings: { ...state.settings },
    slotName: 'Showcase',
  };
}
export const showcasePieces = () => PIECES.slice(4).map((x) => piece(x, 8).piece);

// ---- the showcase table (front-right corner, by the door wall) ----
const TABLE = { pos: [3.0, 3.35], w: 1.5, d: 0.78, h: 0.78 };
const LAYOUT = [[-0.08, -0.22, 0.12], [-0.12, 0.02, -0.06], [-0.55, 0.24, 0.35], [0.2, 0.24, -0.25]]; // [x, z, yaw] guard spots

export function initShowcaseTable(scene) {
  const g = new THREE.Group(); g.name = 'showcase-table';
  g.position.set(TABLE.pos[0], 0, TABLE.pos[1]);
  const wood = new THREE.MeshStandardMaterial({ color: 0x3a2618, roughness: 0.8 });
  const { w, d, h } = TABLE;
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), wood); top.position.y = h - 0.025; top.receiveShadow = true; top.castShadow = true; g.add(top);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.07, h - 0.05, 0.07), wood); l.position.set(sx * (w / 2 - 0.08), (h - 0.05) / 2, sz * (d / 2 - 0.08)); l.castShadow = true; g.add(l); }
  const cg = new THREE.PlaneGeometry(w + 0.04, d + 0.3, 60, 20); cg.rotateX(-Math.PI / 2);
  const p = cg.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), over = Math.max(0, Math.abs(z) - d / 2); p.setY(i, 0.002 - over * 1.6); if (over > 0) p.setZ(i, Math.sign(z) * (d / 2 + over * 0.25)); }
  cg.computeVertexNormals();
  const cloth = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ color: 0x5a1f1c, roughness: 0.95, side: THREE.DoubleSide }));
  cloth.position.y = h; g.add(cloth);
  scene.add(g);
  const flat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)));
  let laid = [];
  const clear = () => { for (const wpn of laid) { wpn.object.parent?.remove(wpn.object); wpn.dispose?.(); } laid = []; };
  const fill = () => {
    clear();
    showcasePieces().forEach((desc, i) => {
      const [x, z, yaw] = LAYOUT[i];
      const wpn = buildFinishedWeapon(desc, { fxStrength: 0.6 });
      const o = wpn.object;
      o.quaternion.copy(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)).multiply(flat);
      o.position.set(x, h + 0.022, z);
      g.add(o); laid.push(wpn);
    });
  };
  const show = (on) => { g.visible = on; if (on && !laid.length) fill(); if (!on) clear(); };
  // visible for the boot compile, hidden once the game is ready unless the Showcase session is on
  events.once('ready', () => { if (!g.userData.keep) show(false); });
  events.on('session:change', ({ session }) => show(session === 'showcase'));
  g.userData.show = show;
  return g;
}

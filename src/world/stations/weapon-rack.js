// Weapon racks on the left wall: timber frame with pegged rails and four swords hanging point-down.
// Slots show the player's best finished pieces (state.progress.history[].piece, best overall first),
// the rest filled with preset weapons (weapons/presets.js PRESET_RACK): setSlot(i, object3D | null)
// (object origin = crossguard centre, blade along -Y, flat facing +X); setPiece(i, desc | null) builds
// a finished weapon (weapons/finished.js) and hangs it. Anchors: slots[] (world positions of the crossguards).
import * as THREE from 'three';
import { hewnBeam } from '../arch/shapes.js';
import { kit, bb, rivet } from '../props/shapes.js';
import { initPropMaterials, pm, worn } from '../props/prop-materials.js';
import { buildFinishedWeapon } from '../../weapons/finished.js';
import { PRESET_RACK } from '../../weapons/presets.js';
import { makeRng } from '../../core/rng.js';

const SLOTS = [-0.63, -0.21, 0.21, 0.63]; // local z
const GUARD_Y = 1.86;

export default {
  id: 'weapon-rack',
  label: 'Weapon Racks',
  pos: [-4.3, -1.6],
  labelY: 2.45,
  labelAt: [-4.2, 2.24, -1.6], // just above the rack's top beam
  useRadius: 1.4,
  view: { pos: [-3.0, 1.6, -1.6], target: [-4.4, 1.45, -1.6], fov: 55 },
  anchors: {},
  setSlot: null,
  build({ mats, events, state }) {
    initPropMaterials();
    const rng = makeRng(612);
    const g = new THREE.Group(); g.name = 'weapon-rack';
    const T = worn(mats.timber, 'wood', { lift: 1.25 });
    const k = kit();
    const x0 = -0.17; // local x of the wall face side (wall at world -4.5 => local -0.2)
    // frame: two uprights, top + bottom rails, peg rail under the guards, a blade foot rail
    for (const z of [-0.86, 0.86]) k.add(hewnBeam(2.2, 0.17, 0.16, { rng, axis: 'y' }), T, { pos: [x0 + 0.01, 1.1, z] });
    // backing boards: lighter planks behind the blades so the steel reads against wood, not the wall
    const PL = worn(mats.plank, 'wood');
    for (let i = 0; i < 6; i++) k.add(bb(0.03, 1.5, 0.275, { r: 0.006, grain: 'y' }), PL, { pos: [x0 - 0.04, 1.33, -0.69 + i * 0.277 + (rng() - 0.5) * 0.006] });
    // iron corner straps + rivets where rails meet the uprights
    for (const z of [-0.86, 0.86]) for (const y of [2.1, 0.78]) {
      k.add(bb(0.012, 0.16, 0.2, { r: 0.003 }), worn(mats.ironDark, 'iron'), { pos: [x0 + 0.1, y, z] });
      for (const dy of [-0.05, 0.05]) k.add(rivet(0.012), pm.brass, { pos: [x0 + 0.108, y + dy, z], rot: [0, 0, -Math.PI / 2] });
    }
    k.add(hewnBeam(2.1, 0.17, 0.14, { rng, axis: 'z' }), T, { pos: [x0 + 0.02, 2.12, 0] });
    k.add(hewnBeam(1.86, 0.09, 0.07, { rng, axis: 'z' }), T, { pos: [x0 + 0.03, GUARD_Y - 0.035, 0] });
    k.add(hewnBeam(1.86, 0.09, 0.08, { rng, axis: 'z' }), T, { pos: [x0 + 0.01, 0.78, 0] });
    k.add(hewnBeam(1.78, 0.06, 0.05, { rng, axis: 'z' }), T, { pos: [x0 + 0.04, 0.32, 0] });
    for (const z of SLOTS) {
      for (const s of [-1, 1]) k.add(new THREE.CylinderGeometry(0.011, 0.012, 0.08, 7).rotateZ(Math.PI / 2), T, { pos: [x0 + 0.1, GUARD_Y - 0.035, z + s * 0.04] });
      // notch block that holds the blade near the bottom rail
      k.add(bb(0.05, 0.05, 0.08, { r: 0.01 }), T, { pos: [x0 + 0.07, 0.78, z] });
      // leather loop from the top rail around the grip
      k.add(bb(0.006, 2.05 - GUARD_Y - 0.17, 0.028, { r: 0.002 }), mats.leather, { pos: [x0 + 0.075, (2.05 + GUARD_Y + 0.17) / 2, z] });
      k.add(new THREE.TorusGeometry(0.03, 0.006, 5, 14).scale(1, 0.55, 1).rotateX(Math.PI / 2), mats.leather, { pos: [x0 + 0.11, GUARD_Y + 0.15, z] });
      k.add(rivet(0.009), pm.brass, { pos: [x0 + 0.08, 2.03, z], rot: [0, 0, -Math.PI / 2] });
    }
    // small shield-plaque between the middle slots
    g.add(k.build('weapon-rack'));

    const holders = SLOTS.map((z, i) => {
      const h = new THREE.Group(); h.name = `weapon-slot-${i}`;
      h.position.set(x0 + 0.11, GUARD_Y, z);
      h.rotation.y = Math.PI / 2; // flat of the blade faces +X (into the room)
      g.add(h);
      return h;
    });
    const hung = [];
    this.setSlot = (i, obj) => {
      const h = holders[i]; if (!h) return;
      while (h.children.length) h.remove(h.children[0]);
      if (obj) h.add(obj);
    };
    // hang a finished weapon from its description: swords point down from the peg rail, the axe hangs
    // by its head, the spear stands point-up with its butt near the floor
    this.setPiece = (i, desc) => {
      hung[i]?.dispose(); hung[i] = null;
      if (!desc) { this.setSlot(i, null); return null; }
      const w = buildFinishedWeapon(desc, { fxStrength: 0.7 });
      const o = w.object;
      if (desc.type === 'spear') o.position.y = -0.42;
      else if (desc.type === 'axe') o.position.y = 0.03;
      else o.rotation.z = Math.PI;
      o.traverse((m) => { if (m.isMesh) m.receiveShadow = true; });
      hung[i] = w; this.setSlot(i, o);
      return w;
    };
    const refresh = () => {
      const pieces = (state?.progress?.history || []).filter((h) => h.piece).sort((a, b) => (b.overall ?? 0) - (a.overall ?? 0)).map((h) => h.piece);
      const fill = [...pieces.slice(0, SLOTS.length)];
      for (const p of PRESET_RACK) if (fill.length < 3) fill.push(p);
      const key = JSON.stringify(fill.map((d) => [d.type, d.seed, d.overall]));
      if (key === lastKey) return; lastKey = key;
      for (let i = 0; i < SLOTS.length; i++) this.setPiece(i, fill[i] || null);
    };
    let lastKey = '';
    refresh();
    events?.on?.('order:paid', () => setTimeout(refresh, 0));
    events?.on?.('ready', refresh);
    events?.on?.('night:start', refresh);
    g.userData.setPiece = this.setPiece;
    g.userData.refreshRack = refresh;

    g.position.set(this.pos[0], 0, this.pos[1]);
    const P = this.pos;
    this.anchors.slots = SLOTS.map((z) => [P[0] + x0 + 0.11, GUARD_Y, P[1] + z]);
    g.userData.anchors = this.anchors;
    g.userData.setSlot = this.setSlot;
    return g;
  },
};

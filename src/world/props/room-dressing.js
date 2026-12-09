// Set dressing spread around the room (not a station): coal heap + charcoal sacks, slack tub,
// barrels and crates, firewood, stool with jug and mug, broom, horseshoes on a nail, hanging hide,
// buckets. Built once (call buildRoomDressing(ctx) from a station build); adds its own colliders.
import * as THREE from 'three';
import { kit, bb, rock, tube } from './shapes.js';
import { initPropMaterials, pm, worn } from './prop-materials.js';
import { barrel, bucket, crate, sack, heap, woodStack, stool, broom, horseshoe, jug, mug, cask } from './dressing.js';
import { shovel, tongs, hammer } from './tools.js';
import { addBox } from '../colliders.js';
import { chainLinks } from '../arch/shapes.js';
import { ROOF } from '../room.js';
const ROOF_TIE = ROOF.tieY;
import { makeRng } from '../../core/rng.js';

let built = false;
export function buildRoomDressing({ scene, mats }) {
  if (built) return null; built = true;
  initPropMaterials();
  const rng = makeRng(4040);
  const m = {
    wood: worn(mats.plank, 'wood'), woodLight: mats.plank, dark: worn(mats.timber, 'wood', { lift: 1.2 }), iron: worn(mats.iron, 'iron'), ironDark: worn(mats.ironDark, 'iron'),
    rope: pm.rope, burlap: pm.burlap, straw: pm.straw, coal: pm.charcoalLump, pottery: pm.pottery,
    bark: pm.bark, end: pm.endgrain,
  };
  const GLAZE = new THREE.MeshStandardMaterial({ color: 0x1a4cb0, roughness: 0.18, envMapIntensity: 1.6, name: 'blueGlazeJug' });
  const k = kit();
  const box = (x, z, hx, hz, tag) => addBox(x - hx, z - hz, x + hx, z + hz, tag);

  // coal heap + charcoal sacks + a shovel stuck in it (right of the bellows, back wall side)
  k.at({ pos: [3.95, 0, -1.55] }, (kk) => heap(kk, { r: 0.42, h: 0.32, n: 90, lump: 0.055, rng }, pm.charcoalLump));
  k.at({ pos: [3.97, 0.08, -1.42], rot: [-0.35, 0.6, 0.15] }, (kk) => shovel(kk, { len: 1.0 }, { iron: mats.iron, wood: pm.woodLight }));
  k.at({ pos: [3.4, 0, -1.25], rot: [0, 0.4, 0] }, (kk) => sack(kk, { rng, s: 1.0, open: true }, m));
  k.at({ pos: [4.12, 0, -0.95], rot: [0, -0.5, 0.06] }, (kk) => sack(kk, { rng, s: 0.92 }, m));
  box(3.8, -1.35, 0.5, 0.55, 'coal');

  // slack tub (water for cooling tongs) by the forge's left front corner
  // (round 6: cut, it closed the walkway between the quench and the forge to the workbench)

  // barrels + crates near the front wall, between the whetstone and the counter
  k.at({ pos: [1.62, 0, 4.12], rot: [0, 0.3, 0] }, (kk) => barrel(kk, { rng }, m));
  k.at({ pos: [2.2, 0, 4.15], rot: [0, -0.15, 0] }, (kk) => crate(kk, { rng, w: 0.5, h: 0.45, d: 0.45 }, m));
  k.at({ pos: [2.22, 0.47, 4.17], rot: [0, 0.35, 0] }, (kk) => crate(kk, { rng, w: 0.38, h: 0.32, d: 0.36 }, m));
  k.at({ pos: [1.65, 0.8, 4.1], rot: [0, 0, 0] }, (kk) => mug(kk, {}, m));
  box(1.62, 4.12, 0.3, 0.3, 'barrel'); box(2.2, 4.15, 0.28, 0.28, 'crate');

  // firewood stack against the back wall, left of the window
  k.at({ pos: [-3.5, 0, -3.22] }, (kk) => woodStack(kk, { len: 1.0, rows: 5, depth: 0.42, rng }, m));
  box(-3.5, -3.22, 0.52, 0.24, 'wood');

  // stool by the workbench, jug and mug on it
  k.at({ pos: [-2.0, 0, -2.35], rot: [0, 0.5, 0] }, (kk) => stool(kk, { rng }, m));
  k.at({ pos: [-2.04, 0.472, -2.33] }, (kk) => jug(kk, {}, { ...m, pottery: GLAZE }));
  k.at({ pos: [-1.92, 0.472, -2.42], rot: [0, 1.2, 0] }, (kk) => mug(kk, {}, m));
  box(-2.0, -2.35, 0.2, 0.2, 'stool');

  // broom leaning on the right wall behind the counter
  k.at({ pos: [4.25, 0, 3.75], rot: [0, 0, -0.18] }, (kk) => broom(kk, { rng }, m));

  // horseshoes on a nail by the door (right wall, x = 4.5)
  k.add(new THREE.CylinderGeometry(0.006, 0.006, 0.08, 5).rotateZ(Math.PI / 2), mats.ironDark, { pos: [4.46, 1.75, -1.05] });
  for (let i = 0; i < 3; i++) k.at({ pos: [4.47 - i * 0.006, 1.7 - i * 0.012, -1.05 + (i - 1) * 0.018], rot: [0, Math.PI / 2, (i - 1) * 0.12] }, (kk) => horseshoe(kk, {}, m));

  // hanging hide on the front wall (left of the rune bench) on a pole with two cords
  {
    const hx = -2.85, hz = 4.46;
    const hide = new THREE.PlaneGeometry(0.95, 1.25, 16, 20);
    const P = hide.attributes.position;
    for (let i = 0; i < P.count; i++) {
      let x = P.getX(i), y = P.getY(i);
      const t = (0.625 - y) / 1.25;                    // 0 top .. 1 bottom
      const edge = 0.47 - Math.abs(x);
      const legs = (Math.abs(y) > 0.42 && Math.abs(x) > 0.3) ? 1 : 0;
      x *= 1 - 0.18 * Math.sin(t * Math.PI) - (legs ? 0 : 0);
      const wav = Math.sin(x * 9 + y * 3) * 0.012 + Math.sin(y * 13) * 0.006;
      P.setXYZ(i, x + Math.sin(y * 7) * 0.02 * t, y, -wav - 0.02 * t * t + (edge < 0.05 ? 0.008 : 0));
    }
    hide.computeVertexNormals();
    const hm = pm.hide.clone(); hm.side = THREE.DoubleSide; hm.name = 'hideDS';
    k.add(hide, hm, { pos: [hx, 1.55, hz - 0.03], rot: [0, Math.PI, 0] });
    k.add(new THREE.CylinderGeometry(0.02, 0.02, 1.15, 7).rotateZ(Math.PI / 2), mats.timber, { pos: [hx, 2.2, hz - 0.04] });
    for (const s of [-1, 1]) k.add(tube([[hx + s * 0.5, 2.2, hz - 0.04], [hx + s * 0.25, 2.42, hz - 0.01], [hx, 2.5, hz - 0.005]], 0.006, 8, 4), pm.rope);
    k.add(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 5).rotateX(Math.PI / 2), mats.ironDark, { pos: [hx, 2.5, hz - 0.02] });
  }

  // a water bucket by the grindstone, an oil cask near the material bench
  k.at({ pos: [-3.05, 0, 1.25], rot: [0, 0.8, 0] }, (kk) => bucket(kk, { R: 0.15, H: 0.32, rng, water: pm.liquid }, m));
  box(-3.05, 1.25, 0.17, 0.17, 'bucket');

  // left wall, back corner behind the weapon racks: a sack
  k.at({ pos: [-4.15, 0, -3.15], rot: [0, -0.3, 0.05] }, (kk) => sack(kk, { rng, s: 0.95 }, m));
  box(-4.15, -3.15, 0.3, 0.3, 'sack-left');
  // tool rail on the left wall above it: tongs and a sledge hanging on pegs
  k.add(bb(0.06, 0.08, 0.74, { r: 0.012, grain: 'z' }), m.dark, { pos: [-4.47, 1.75, -2.88] });
  for (const [z, j] of [[-3.0, 'wolf'], [-2.85, 'flat'], [-2.7, 'bolt']]) {
    k.add(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 5).rotateZ(Math.PI / 2), m.ironDark, { pos: [-4.42, 1.72, z] });
    k.at({ pos: [-4.43, 1.7, z], rot: [0, Math.PI / 2, Math.PI] }, (kk) => tongs(kk, { jaw: j, open: 0.02 }, { iron: m.ironDark, wood: pm.woodLight }));
  }
  k.at({ pos: [-4.42, 1.72, -3.16], rot: [0, Math.PI / 2, Math.PI] }, (kk) => hammer(kk, { kind: 'sledge', len: 0.7 }, { iron: m.ironDark, wood: pm.woodLight }));
  // small crate of sword blanks between the racks and the grindstone
  k.at({ pos: [-4.15, 0, -0.02], rot: [0, 0.2, 0] }, (kk) => crate(kk, { rng, w: 0.42, h: 0.36, d: 0.36 }, m));
  for (let i = 0; i < 4; i++) k.add(bb(0.04, 0.6, 0.008, { r: 0.002 }), m.iron, { pos: [-4.2 + i * 0.03, 0.55, -0.05 + (i % 2) * 0.04], rot: [0.1 * (i - 1.5), 0, 0.12 * (i - 1.5)] });
  box(-4.15, -0.02, 0.24, 0.22, 'crate-left');
  // back wall, under the window: two sacks and a basket of charcoal
  k.at({ pos: [-2.42, 0, -3.2], rot: [0, 0.8, 0] }, (kk) => sack(kk, { rng, s: 0.9, open: true }, m));
  k.at({ pos: [-2.74, 0, -3.25], rot: [0, -0.3, -0.05] }, (kk) => sack(kk, { rng, s: 0.85 }, m));
  box(-2.58, -3.22, 0.34, 0.22, 'sacks-back');

  // ---- frame-edge clutter (look pass 2): the room should read crowded, like a working shop ----
  // back right corner behind the bellows: barrel pair + crate stack
  k.at({ pos: [3.95, 0, -3.0], rot: [0, 0.5, 0] }, (kk) => barrel(kk, { rng }, m));
  k.at({ pos: [3.95, 0, -2.38], rot: [0, -0.4, 0] }, (kk) => barrel(kk, { rng, R: 0.24, H: 0.7 }, m));
  box(3.95, -2.7, 0.3, 0.6, 'barrels-back-right');
  // right wall between coal heap and door: crates stacked, a bucket on top
  k.at({ pos: [4.1, 0, -0.95], rot: [0, 0.1, 0] }, (kk) => crate(kk, { rng, w: 0.5, h: 0.48, d: 0.5 }, m));
  k.at({ pos: [4.12, 0.49, -0.97], rot: [0, -0.25, 0] }, (kk) => crate(kk, { rng, w: 0.4, h: 0.34, d: 0.38 }, m));
  box(4.1, -0.95, 0.28, 0.28, 'crates-right');
  // right foreground by the counter (frames the shot's right edge)
  // (kept clear of the client spot at [3.85, 1.2]: they sit in the corner behind the client side)
  k.at({ pos: [4.12, 0, 4.12], rot: [0, 0.9, 0] }, (kk) => barrel(kk, { rng }, m));
  k.at({ pos: [4.15, 0, 3.5], rot: [0, -0.2, 0] }, (kk) => crate(kk, { rng, w: 0.46, h: 0.4, d: 0.42 }, m));
  box(4.13, 3.8, 0.3, 0.6, 'barrel-counter');
  // left wall by the grindstone: barrel + sacks + bucket
  k.at({ pos: [-4.1, 0, 1.4], rot: [0, 0.3, 0] }, (kk) => barrel(kk, { rng, R: 0.26, H: 0.76 }, m));
  k.at({ pos: [-3.55, 0, 1.55], rot: [0, 1.2, 0.04] }, (kk) => sack(kk, { rng, s: 0.95 }, m));
  box(-3.85, 1.45, 0.42, 0.32, 'barrel-left');
  // between quench and workbench, against the back wall: firewood + bucket
  k.at({ pos: [-0.55, 0, -3.25], rot: [0, 0, 0] }, (kk) => bucket(kk, { R: 0.17, H: 0.34, rng }, m));
  // ---- open floor (look pass 3): props stand out in the room and overlap in depth, so the
  // workshop shot's floor reads as a busy shop, not an empty plaza ----
  // behind the anvil on the right, in front of the bellows: two barrels and a crate with a sack
  k.at({ pos: [-4.05, 0, 4.1], rot: [0, 0.4, 0] }, (kk) => barrel(kk, { rng, R: 0.26, H: 0.76 }, m));
  k.at({ pos: [-3.45, 0, 4.15], rot: [0, -0.3, 0] }, (kk) => barrel(kk, { rng, R: 0.23, H: 0.66 }, m));
  k.at({ pos: [-4.07, 0, 3.45], rot: [0, 0.25, 0] }, (kk) => crate(kk, { rng, w: 0.46, h: 0.4, d: 0.42 }, m));
  k.at({ pos: [-4.05, 0.4, 3.48], rot: [0, 0.9, 0.05] }, (kk) => sack(kk, { rng, s: 0.6 }, m));
  box(-3.75, 4.12, 0.6, 0.3, 'barrels-front-left'); box(-4.07, 3.45, 0.25, 0.23, 'crate-front-left');
  // left of the anvil: a stool with a hammer on it. (Look pass 4: the foreground barrels, coal
  // scuttle and stray bucket were cut: they were cropped by the workshop frame's bottom edge and
  // ate the lower third; the lit floor from the forge to the anvil stays clear.)
  k.at({ pos: [-2.55, 0, 4.15], rot: [0, -0.5, 0] }, (kk) => stool(kk, { rng }, m));
  k.at({ pos: [-2.53, 0.48, 4.16], rot: [0, 0.9, Math.PI / 2] }, (kk) => hammer(kk, { kind: 'cross', len: 0.34 }, { iron: m.ironDark, wood: pm.woodLight }));
  box(-2.55, 4.15, 0.2, 0.2, 'stool-front');

  // chains + hooks hanging from the tie beams
  for (const [x, z, len] of [[-0.6, -2.3, 0.75]]) {
    const ch = chainLinks(len, { link: 0.07, wire: 0.009 });
    k.add(ch, m.ironDark, { pos: [x, ROOF_TIE - 0.14, z] });
    k.add(new THREE.TorusGeometry(0.05, 0.009, 6, 14, Math.PI * 1.3), m.ironDark, { pos: [x, ROOF_TIE - 0.14 - len - 0.05, z], rot: [0, 0, Math.PI * 0.85] });
  }

  const g = k.build('room-dressing');
  scene.add(g);
  return g;
}

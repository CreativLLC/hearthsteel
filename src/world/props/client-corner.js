// Look B: dressing for everything the counter view (stage.CLIENT_VIEW) sees around the client, as real props
// that exist in play: the right wall by the door (notice board with pinned order slips, a shelf of jars, a tool
// rail with tongs, hammers and horseshoes, a cloak on a peg), the client side of the counter (coin pouch,
// folded cloth, small brass scale, a candle), and outside the door a snow drift on the threshold and a few
// cottages with warm lit windows in front of the village backdrop. No lights (emissive only), no colliders
// (wall items sit above head height or on the counter; the cottages stand beyond the yard fence).
//   buildClientCorner({ mats }) -> Group (add it to the scene, not to a station group: its box is not a collider)
import * as THREE from 'three';
import { kit, bb, lathe } from './shapes.js';
import { pm } from './prop-materials.js';
import { horseshoe, sack } from './dressing.js';
import { hammer, tongs, file } from './tools.js';
import { roundedStone } from '../arch/shapes.js';
import { makeRng } from '../../core/rng.js';
import { ROOM, DOOR } from '../layout.js';

const WALL_X = ROOM.maxX - 0.07;  // the stone faces stand a few cm proud of the wall plane
const TOP = 1.0;                  // counter top

let winMat = null;
// a cloak hanging from a peg: a gathered, folded sheet (open toward the wall)
function hangingCloak({ w = 0.34, h = 0.95, folds = 7, seed = 3 } = {}) {
  const g = new THREE.PlaneGeometry(1, 1, 18, 16);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const u = P.getX(i) + 0.5, v = 0.5 - P.getY(i);      // u across, v top -> hem
    const width = w * (0.25 + 0.75 * Math.min(1, v * 1.6));
    const a = (u - 0.5) * Math.PI * 0.9;
    const fold = Math.sin(u * folds * Math.PI * 2 + seed) * 0.018 * (0.3 + v);
    P.setXYZ(i, Math.sin(a) * width * 0.6, -v * h, Math.cos(a) * width * 0.35 + fold - 0.06);
  }
  g.computeVertexNormals();
  return g;
}
const windowMat = () => (winMat ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.52, 0.2).multiplyScalar(1.5), name: 'cottage-window' }));

export function buildClientCorner({ mats }) {
  const rng = makeRng(4711);
  const root = new THREE.Group(); root.name = 'client-corner';
  const m = { iron: mats.iron, ironDark: mats.ironDark, wood: mats.timber, timber: mats.timber, pottery: pm.pottery, leather: pm.grip || pm.hide };
  const k = kit();

  // ---- right wall, right of the door: notice board + shelf of jars ----
  // local frame turned so +z points into the room (-x world): items are built facing +z
  k.at({ pos: [WALL_X, 0, 0], rot: [0, -Math.PI / 2, 0] }, (w) => {
    // (after the turn: local x = world +z... wall-local x runs along the wall)
    const bz = 1.36; // board centre along the wall (world z)
    w.at({ pos: [bz, 1.74, 0.03] }, (b) => {
      b.add(bb(0.6, 0.46, 0.025, { r: 0.006, grain: 'x' }), mats.plank);
      for (const [x, y, ww, hh] of [[0, 0.24, 0.66, 0.045], [0, -0.24, 0.66, 0.045], [0.31, 0, 0.045, 0.5], [-0.31, 0, 0.045, 0.5]]) b.add(bb(ww, hh, 0.04, { r: 0.008 }), mats.timber, { pos: [x, y, 0.008] });
      const slips = [[-0.17, 0.09, 0.15, 0.19, 0.06], [0.02, 0.1, 0.14, 0.17, -0.05], [0.18, 0.07, 0.13, 0.2, 0.04], [-0.11, -0.12, 0.17, 0.12, -0.03], [0.12, -0.12, 0.15, 0.13, 0.08]];
      for (const [x, y, ww, hh, rz] of slips) {
        b.add(bb(ww, hh, 0.003, { r: 0.001, step: 0.03, deform: (p) => { p.z += Math.sin(p.x * 30 + p.y * 20) * 0.002; } }), pm.parchment, { pos: [x, y, 0.016], rot: [0, 0, rz] });
        b.add(new THREE.SphereGeometry(0.007, 6, 4), pm.brass, { pos: [x, y + hh / 2 - 0.018, 0.02] });
        for (let i = 0; i < 3; i++) b.add(bb(ww * (0.5 + 0.3 * ((i * 7) % 3) / 2), 0.006, 0.001), pm.ink, { pos: [x - ww * 0.08, y + hh * 0.2 - i * 0.03, 0.0185], rot: [0, 0, rz] });
      }
      b.add(bb(0.09, 0.012, 0.004), pm.redCloth, { pos: [-0.17, 0.0, 0.02], rot: [0, 0, 0.06] }); // a wax-sealed one
    });
    // shelf on two iron brackets, jars and a small sack on it
    w.at({ pos: [1.38, 2.22, 0.12] }, (s) => {
      s.add(bb(0.74, 0.035, 0.22, { r: 0.006, grain: 'x' }), mats.plank);
      for (const x of [-0.28, 0.28]) { s.add(bb(0.025, 0.2, 0.012), mats.ironDark, { pos: [x, -0.11, -0.09] }); s.add(bb(0.025, 0.012, 0.2), mats.ironDark, { pos: [x, -0.03, -0.0], rot: [-0.6, 0, 0] }); }
      const jar = (x, h, r, mat) => { s.add(lathe([[0.001, 0], [r * 0.8, 0], [r, h * 0.2], [r, h * 0.7], [r * 0.6, h * 0.88], [r * 0.62, h], [0.001, h]], 14), mat, { pos: [x, 0.018, 0] }); };
      jar(-0.27, 0.16, 0.055, pm.pottery); jar(-0.15, 0.11, 0.045, pm.pottery); jar(0.2, 0.19, 0.06, pm.pottery);
      s.add(bb(0.1, 0.012, 0.1), pm.parchment, { pos: [-0.15, 0.13, 0], rot: [0.1, 0, 0.05] }); // cloth cover
      s.at({ pos: [0.02, 0.02, 0], rot: [0, 0.4, 0] }, (q) => sack(q, { s: 0.42, rng }, { burlap: pm.hide, rope: mats.ironDark, ...m }));
    });
  });

  // ---- right wall, left of the door: tool rail with tongs, hammers, a rasp, horseshoes; a cloak on a peg ----
  k.at({ pos: [WALL_X, 0, 0], rot: [0, -Math.PI / 2, 0] }, (w) => {
    w.add(bb(1.0, 0.07, 0.06, { r: 0.01, grain: 'x' }), mats.timber, { pos: [-1.45, 1.98, 0.03] });
    for (let i = 0; i < 5; i++) w.add(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 5).rotateX(Math.PI / 2), mats.ironDark, { pos: [-1.07 - i * 0.19, 1.96, 0.08] });
    w.at({ pos: [-1.07, 1.93, 0.09], rot: [0, 0, Math.PI] }, (t) => tongs(t, { jaw: 'flat', open: 0.012 }, m));
    w.at({ pos: [-1.26, 1.92, 0.09], rot: [0, 0, Math.PI] }, (t) => hammer(t, { kind: 'cross' }, m));
    w.at({ pos: [-1.45, 1.92, 0.085], rot: [0, 0, Math.PI] }, (t) => file(t, { len: 0.3 }, m));
    w.at({ pos: [-1.64, 1.93, 0.09], rot: [0, 0, Math.PI] }, (t) => tongs(t, { jaw: 'bolt', open: 0.02 }, m));
    w.at({ pos: [-1.83, 1.92, 0.09], rot: [0, 0, Math.PI] }, (t) => hammer(t, { kind: 'ball' }, m));
    for (let i = 0; i < 4; i++) w.at({ pos: [-1.12 - i * 0.17, 1.6 + (i % 2) * 0.03, 0.03], rot: [Math.PI / 2, 0, (i - 1.5) * 0.12] }, (t) => horseshoe(t, {}, m));
    // cloak on a peg
    w.add(new THREE.CylinderGeometry(0.014, 0.012, 0.12, 6).rotateX(Math.PI / 2), mats.timber, { pos: [-2.2, 1.95, 0.06] });
  });
  const props = k.build('client-corner');
  root.add(props);
  const cloakMat = new THREE.MeshStandardMaterial({ color: 0x3e3226, roughness: 1, side: THREE.DoubleSide, name: 'peg-cloak' });
  const cl = new THREE.Mesh(hangingCloak({ w: 0.36, h: 0.95, folds: 7, seed: 3 }), cloakMat);
  cl.position.set(WALL_X - 0.1, 1.97, -2.2); cl.rotation.y = -Math.PI / 2; cl.castShadow = true; cl.receiveShadow = true;
  root.add(cl);

  // ---- the client side of the counter: coin pouch, folded cloth, brass scale, a candle ----
  const c = kit();
  c.at({ pos: [2.84, TOP, 1.27], rot: [0, 0.5, 0] }, (p) => {
    p.at({ pos: [0, 0, 0] }, (q) => sack(q, { s: 0.3, rng }, { burlap: pm.hide, rope: mats.ironDark, ...m }));
    p.add(new THREE.TorusGeometry(0.022, 0.006, 5, 12).rotateX(Math.PI / 2), mats.ironDark, { pos: [0, 0.085, 0] });
    for (let i = 0; i < 5; i++) p.add(new THREE.CylinderGeometry(0.014, 0.014, 0.003, 12), pm.coin, { pos: [0.08 + i * 0.022, 0.002 + (i % 2) * 0.003, 0.03 - i * 0.012], rot: [0.05 * i, 0, 0.08] });
  });
  // folded cloth: three layers with soft rounded folds
  c.at({ pos: [2.8, TOP, 0.86], rot: [0, 0.25, 0] }, (p) => {
    for (let i = 0; i < 3; i++) p.add(bb(0.24 - i * 0.01, 0.016, 0.17 - i * 0.008, { r: 0.008, step: 0.02, deform: (q) => { q.y += Math.sin(q.x * 18 + i) * 0.002; } }), pm.redCloth, { pos: [0, 0.008 + i * 0.015, 0] });
  });
  // small brass balance scale
  c.at({ pos: [2.5, TOP, 2.6], rot: [0, 0.3, 0] }, (p) => {
    p.add(lathe([[0.001, 0], [0.06, 0], [0.06, 0.012], [0.03, 0.02], [0.008, 0.03], [0.008, 0.001]], 16), pm.brass);
    p.add(new THREE.CylinderGeometry(0.007, 0.009, 0.2, 8), pm.brass, { pos: [0, 0.12, 0] });
    p.add(bb(0.26, 0.008, 0.008, { r: 0.002 }), pm.brass, { pos: [0, 0.22, 0], rot: [0, 0, 0.05] });
    for (const s of [-1, 1]) {
      const x = s * 0.125, y = 0.22 + s * 0.006;
      for (const a of [0, 2.1, 4.2]) p.add(new THREE.CylinderGeometry(0.0012, 0.0012, 0.12, 3), mats.ironDark, { pos: [x + Math.cos(a) * 0.022, y - 0.06, Math.sin(a) * 0.022], rot: [Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18] });
      p.add(lathe([[0.001, 0], [0.035, 0.004], [0.048, 0.016], [0.046, 0.018], [0.001, 0.006]], 16), pm.brass, { pos: [x, y - 0.125, 0] });
    }
  });
  // candle in a dish
  c.at({ pos: [2.62, TOP, 0.62] }, (p) => {
    p.add(lathe([[0.001, 0], [0.05, 0], [0.055, 0.012], [0.05, 0.014], [0.001, 0.006]], 14), pm.brass);
    p.add(new THREE.TorusGeometry(0.02, 0.004, 4, 10, Math.PI), pm.brass, { pos: [0.06, 0.012, 0], rot: [Math.PI / 2, 0, 0] });
    p.add(lathe([[0.001, 0], [0.018, 0], [0.018, 0.085], [0.014, 0.09], [0.001, 0.088]], 12), pm.wax, { pos: [0, 0.008, 0] });
    p.add(lathe([[0.004, 0], [0.006, 0.006], [0.0045, 0.018], [0.001, 0.03]], 8), pm.flame, { pos: [0, 0.1, 0] });
  });
  root.add(c.build('counter-dressing'));

  // ---- outside: threshold drift + cottages with warm windows (seen through the door) ----
  const o = kit();
  const dz = DOOR.center, half = DOOR.width / 2;
  for (const [z, s] of [[dz - half - 0.1, 1], [dz + half + 0.05, 0.85], [dz - 0.2, 0.6]]) o.add(roundedStone(0.55 * s, 0.22 * s, 0.7 * s, { rng, lump: 0.04, r: 0.08 }), mats.snow, { pos: [ROOM.maxX + 0.62, 0.02, z] });
  const cottage = (x, z, w, d, h, yaw, wins) => o.at({ pos: [x, 0, z], rot: [0, yaw, 0] }, (q) => {
    q.add(bb(w, h, d, { r: 0.05 }), mats.timberOut || mats.timber, { pos: [0, h / 2, 0] });
    const rise = d * 0.42, sl = Math.hypot(d / 2 + 0.3, rise), ang = Math.atan2(rise, d / 2 + 0.3);
    for (const s of [-1, 1]) {
      q.add(bb(w + 0.5, 0.12, sl, { r: 0.03 }), mats.roofDeck || mats.timber, { pos: [0, h + rise / 2, s * (d / 4 + 0.08)], rot: [s * ang, 0, 0] });
      q.add(bb(w + 0.55, 0.12, sl * 0.98, { r: 0.05 }), mats.snow, { pos: [0, h + rise / 2 + 0.11, s * (d / 4 + 0.1)], rot: [s * ang, 0, 0] });
    }
    q.add(bb(0.45, 1.2, 0.45, { r: 0.03 }), mats.stoneTrim || mats.timber, { pos: [w * 0.3, h + rise * 0.9, -d * 0.15] });
    for (const [wx, wy] of wins) {
      q.add(new THREE.PlaneGeometry(0.42, 0.5), windowMat(), { pos: [wx, wy, d / 2 + 0.012] });
      q.add(bb(0.52, 0.06, 0.06), mats.timber, { pos: [wx, wy - 0.28, d / 2 + 0.03] });
      q.add(bb(0.03, 0.5, 0.02), mats.timber, { pos: [wx, wy, d / 2 + 0.02] });
    }
  });
  // far enough that they sit low in the doorway with snow and sky above (seen from the counter view)
  cottage(20.5, -8.2, 3.6, 3.0, 2.3, -Math.PI / 2 - 0.25, [[-0.9, 1.25], [0.6, 1.25]]);
  cottage(21.2, -11.0, 4.0, 3.2, 2.5, -Math.PI / 2 - 0.5, [[-1.1, 1.3], [0.2, 1.3], [1.3, 1.3]]);
  cottage(17.6, -10.8, 3.0, 2.8, 2.1, -Math.PI / 2 + 0.2, [[-0.5, 1.2], [0.8, 1.2]]);
  cottage(16.5, -1.0, 3.0, 2.8, 2.1, -Math.PI / 2 + 0.1, [[-0.5, 1.2], [0.8, 1.2]]);
  const out = o.build('village-cottages');
  root.add(out);
  root.traverse((x) => { if (x.isMesh && x.material === winMat) x.castShadow = false; });
  return root;
}

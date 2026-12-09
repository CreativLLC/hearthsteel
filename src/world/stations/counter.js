// Shop counter by the door: heavy plank counter with a red cloth runner, ledger book, quill and
// inkwell, a lantern and a coin tray. Clients stand on the door side (+X), the smith on the room side.
// Anchors: clientSpot, card (where the order card / item is laid), coins, lantern.
import * as THREE from 'three';
import { hewnBeam, plankPanel } from '../arch/shapes.js';
import { kit, bb, lathe, tube, tagUV } from '../props/shapes.js';
import { initPropMaterials, pm, worn } from '../props/prop-materials.js';
import { mug, jug } from '../props/dressing.js';
import { makeRng } from '../../core/rng.js';
import { buildRoomDressing } from '../props/room-dressing.js';
import { buildClientCorner } from '../props/client-corner.js';

const L = 2.0, Dp = 0.72, H = 1.0; // long axis along Z, depth along X

export default {
  id: 'counter',
  label: 'Shop',
  pos: [2.7, 1.75],   // room-side end pokes into the workshop shot's right foreground
  labelY: 1.3,
  labelAt: [2.6, 1.42, 0.95], // over the room-side end (runner, ledger, lantern): the part the workshop shot sees
  useRadius: 1.5,
  clientSpot: [3.55, 0.65],
  view: { pos: [1.8, 1.62, 2.05], target: [4.1, 1.3, 0.05], fov: 55 },
  anchors: {},
  build({ mats, scene }) {
    initPropMaterials();
    buildRoomDressing({ scene, mats }); // room set dressing (not part of the counter collider)
    const rng = makeRng(5150);
    const g = new THREE.Group(); g.name = 'counter';
    const T = worn(mats.timber, 'wood', { lift: 1.2 }), PL = worn(mats.plank, 'wood');
    const k = kit();
    // posts + plank front (client side) + plank sides
    for (const sx of [-1, 1]) for (const sz of [-1, 0, 1]) k.add(hewnBeam(H - 0.08, 0.12, 0.12, { rng, axis: 'y' }), T, { pos: [sx * (Dp / 2 - 0.08), (H - 0.08) / 2, sz * (L / 2 - 0.08)] });
    const front = tagUV(plankPanel(L - 0.2, H - 0.2, 0.035, { rng, plankW: 0.2 }));
    front.rotateY(Math.PI / 2);
    k.add(front, PL, { pos: [Dp / 2 - 0.06, (H - 0.2) / 2 + 0.06, 0] });
    for (const s of [-1, 1]) { const side = tagUV(plankPanel(Dp - 0.2, H - 0.2, 0.035, { rng, plankW: 0.2 })); k.add(side, PL, { pos: [0, (H - 0.2) / 2 + 0.06, s * (L / 2 - 0.06)] }); }
    k.add(hewnBeam(L - 0.1, 0.1, 0.06, { rng, axis: 'z' }), T, { pos: [Dp / 2 - 0.05, 0.06, 0] });
    k.add(hewnBeam(L - 0.1, 0.08, 0.06, { rng, axis: 'z' }), T, { pos: [Dp / 2 - 0.04, H - 0.14, 0] });
    // smith-side shelf
    k.add(bb(Dp - 0.25, 0.03, L - 0.25, { r: 0.006, grain: 'z' }), PL, { pos: [-0.05, 0.42, 0] });
    // heavy top: two thick planks with iron straps at the ends
    for (let i = 0; i < 2; i++) k.add(bb((Dp + 0.08) / 2 - 0.006, 0.08, L + 0.1, { r: 0.014, grain: 'z', step: 0.4, deform: (p) => { p.y += Math.sin(p.z * 2.3 + i) * 0.003; } }), mats.workbench || PL, { pos: [-(Dp + 0.08) / 4 + i * (Dp + 0.08) / 2, H - 0.04, 0] });
    for (const s of [-1, 1]) k.add(bb(Dp + 0.1, 0.008, 0.06, { r: 0.002 }), mats.ironDark, { pos: [0, H + 0.004, s * (L / 2 - 0.05)] });
    // red runner: over the top and hanging down the client-side front
    const runW = 0.5, rz = -0.58; // runner, ledger, quill and lantern sit at the room-side (-Z) end
    k.add(bb(Dp + 0.06, 0.006, runW, { r: 0.002, step: 0.04 }), pm.redCloth, { pos: [0, H + 0.004, rz] });
    k.add(bb(0.006, 0.42, runW, { r: 0.002, step: 0.04, deform: (p) => { p.x += Math.sin(p.z * 25) * 0.006 * (0.5 - p.y / 0.42); } }), pm.redCloth, { pos: [Dp / 2 + 0.045, H - 0.21, rz] });
    for (let i = 0; i < 9; i++) k.add(new THREE.CylinderGeometry(0.004, 0.002, 0.04, 4), pm.gold, { pos: [Dp / 2 + 0.048, H - 0.44, rz - runW / 2 + 0.03 + i * (runW - 0.06) / 8] });
    // ...and down the smith side, so the room (and the workshop shot) sees a red accent
    k.add(bb(0.006, 0.34, runW, { r: 0.002, step: 0.04, deform: (p) => { p.x -= Math.sin(p.z * 23 + 1) * 0.006 * (0.5 - p.y / 0.34); } }), pm.redCloth, { pos: [-Dp / 2 - 0.045, H - 0.17, rz] });
    for (let i = 0; i < 9; i++) k.add(new THREE.CylinderGeometry(0.004, 0.002, 0.04, 4), pm.gold, { pos: [-Dp / 2 - 0.048, H - 0.36, rz - runW / 2 + 0.03 + i * (runW - 0.06) / 8] });
    k.add(bb(0.008, 0.02, runW, { r: 0.002 }), pm.gold, { pos: [-Dp / 2 - 0.05, H - 0.32, rz] });
    k.add(bb(0.008, 0.02, runW, { r: 0.002 }), pm.gold, { pos: [Dp / 2 + 0.05, H - 0.4, rz] });
    // ledger book (open) + a closed book
    const by = H + 0.008;
    k.at({ pos: [-0.05, by, -0.32], rot: [0, 0.2, 0] }, (kk) => {
      for (const s of [-1, 1]) {
        kk.add(bb(0.2, 0.014, 0.28, { r: 0.004 }), pm.book, { pos: [0, 0, s * 0.102], rot: [s * -0.05, 0, 0] });
        kk.add(bb(0.19, 0.022, 0.26, { r: 0.004, step: 0.03, deform: (p) => { p.y += (1 - Math.abs(p.z) / 0.13) * 0.008; } }), pm.parchment, { pos: [0, 0.016, s * 0.098], rot: [s * -0.06, 0, 0] });
      }
    });
    k.add(bb(0.2, 0.06, 0.27, { r: 0.008 }), pm.book, { pos: [-0.12, by + 0.03, 0.78], rot: [0, -0.15, 0] });
    k.add(bb(0.19, 0.05, 0.255, { r: 0.004 }), pm.parchment, { pos: [-0.115, by + 0.03, 0.78], rot: [0, -0.15, 0] });
    // inkwell + quill
    const ix = -0.2, iz = -0.02;
    k.add(lathe([[0.001, 0], [0.032, 0], [0.036, 0.015], [0.03, 0.045], [0.014, 0.05], [0.016, 0.062], [0.011, 0.062], [0.011, 0.05]], 14), pm.gold, { pos: [ix, by, iz] });
    k.add(new THREE.CircleGeometry(0.011, 10).rotateX(-Math.PI / 2), pm.ink, { pos: [ix, by + 0.058, iz] });
    {
      const qa = [ix, by + 0.03, iz], qb = [ix - 0.05, by + 0.27, iz + 0.07];
      k.add(tube([qa, [(qa[0] + qb[0]) / 2, (qa[1] + qb[1]) / 2, (qa[2] + qb[2]) / 2 + 0.005], qb], 0.002, 8, 4), pm.feather);
      const vane = new THREE.PlaneGeometry(0.045, 0.2, 1, 6);
      const vp = vane.attributes.position; for (let i = 0; i < vp.count; i++) { const y = vp.getY(i); vp.setX(i, vp.getX(i) * (1 - Math.abs(y / 0.1) ** 2 * 0.7) + 0.012); vp.setZ(i, Math.sin(y * 10) * 0.01); }
      vane.computeVertexNormals();
      k.add(vane, pm.feather, { pos: [ix - 0.035, by + 0.19, iz + 0.05], rot: [0.25, 0.5, 0.2] });
    }
    // coin tray with coins
    const cx = -0.12, cz = 0.32;
    k.add(lathe([[0.001, 0], [0.1, 0], [0.11, 0.018], [0.104, 0.02], [0.094, 0.006], [0.001, 0.006]], 24), pm.brass, { pos: [cx, by, cz] });
    for (let i = 0; i < 14; i++) {
      const a = rng() * 6.28, r = Math.sqrt(rng()) * 0.07;
      k.add(new THREE.CylinderGeometry(0.014, 0.014, 0.003, 12), pm.coin, { pos: [cx + Math.cos(a) * r, by + 0.008 + (i % 4) * 0.003, cz + Math.sin(a) * r], rot: [(rng() - 0.5) * 0.3, 0, (rng() - 0.5) * 0.3] });
    }
    for (let i = 0; i < 6; i++) k.add(new THREE.CylinderGeometry(0.014, 0.014, 0.003, 12), pm.coin, { pos: [cx + 0.15, by + 0.002 + i * 0.0032, cz + 0.06] });
    // lantern on the counter (smith side, far end)
    const lx = -0.15, lz = -0.82, ly = by;
    k.add(lathe([[0.001, 0], [0.07, 0], [0.07, 0.025], [0.06, 0.03], [0.001, 0.03]], 8), mats.ironDark, { pos: [lx, ly, lz] });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; k.add(bb(0.012, 0.2, 0.012, { r: 0.003 }), mats.ironDark, { pos: [lx + Math.cos(a) * 0.058, ly + 0.13, lz + Math.sin(a) * 0.058] }); }
    k.add(new THREE.ConeGeometry(0.085, 0.09, 8), mats.ironDark, { pos: [lx, ly + 0.28, lz] });
    k.add(new THREE.TorusGeometry(0.025, 0.005, 5, 12), mats.ironDark, { pos: [lx, ly + 0.345, lz] });
    k.add(new THREE.CylinderGeometry(0.052, 0.052, 0.19, 8), pm.lanternGlass, { pos: [lx, ly + 0.13, lz] });
    // a mug and a jug
    const dm = { wood: mats.plank, ironDark: mats.ironDark, pottery: pm.pottery };
    k.at({ pos: [-0.22, by, 0.55], rot: [0, 2.2, 0] }, (kk) => mug(kk, {}, dm));
    k.at({ pos: [-0.25, 0.435, 0.55] }, (kk) => jug(kk, {}, dm));
    g.add(k.build('counter'));
    scene?.add(buildClientCorner({ mats })); // look B: wall + counter dressing around the client, cottages outside (own module, no collider)

    g.position.set(this.pos[0], 0, this.pos[1]);
    const P = this.pos;
    Object.assign(this.anchors, {
      clientSpot: this.clientSpot,
      card: [P[0] + 0.12, H + 0.01, P[1] + 0.1],
      coins: [P[0] + cx, H + 0.02, P[1] + cz],
      lantern: [P[0] + lx, H + 0.15, P[1] + lz],
      ledger: [P[0] - 0.05, H + 0.03, P[1] - 0.32],
    });
    g.userData.anchors = this.anchors;
    return g;
  },
};

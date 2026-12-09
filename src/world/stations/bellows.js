// Great double bellows (about 2 m), right of the forge: three teardrop boards hinged at an iron-bound
// nozzle head, pleated leather chambers between them, brass rivet rows and iron straps, a stone
// counterweight on the top board. It rests on a heavy timber frame; a tall post carries the pump
// lever (room side), with a rope coil, a hanging grip and a counterweight block on the short arm.
// setPump(0..1): 0 = upper chamber full (lever up), 1 = pulled (lower chamber drops, leather folds).
// Anchors: handle (grip), nozzle (air outlet), tuyere, leverPivot.
import * as THREE from 'three';
import { hewnBeam, chainLinks } from '../arch/shapes.js';
import { kit, bb, tube, rivet, lathe, hoop, rock } from '../props/shapes.js';
import { initPropMaterials, pm, worn } from '../props/prop-materials.js';
import { makeRng } from '../../core/rng.js';

const X0 = -0.78, X1 = 1.06;          // nozzle end, back end (local x)
const MID_Y = 1.12;                   // middle (fixed) board
const BT = 0.08;                      // board thickness (thick riveted boards)
const HINGE_X = X0 + 0.05;
const ZL = 0.62;                      // frame side rails / lever line (room side +z)
// The boards hang level (TILT 0): from the workshop camera the bellows shows its side profile, a big
// wedge of dark pleated leather between a thick top and bottom board, joined at the nozzle head.
// (TILT rotates the boards about the nozzle axis if a view ever needs the top face.)
const TILT = 0;
const TILT_M = new THREE.Matrix4().makeTranslation(0, MID_Y, 0).multiply(new THREE.Matrix4().makeRotationX(TILT)).multiply(new THREE.Matrix4().makeTranslation(0, -MID_Y, 0));
const tiltPt = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(TILT_M);
const TUY = [0.6 + 1.15 + 0.02, 0.72, -2.9];
// The pull grip hangs on a rope from the lever's long end and stays level (group 'bellows-grip',
// origin at the lever end, unrotated): grip centre = (0, LEVER_GRIP.y, 0) in it, grip axis = world x.
export const LEVER_GRIP = { y: -1.24 };
const GRIP_Y = LEVER_GRIP.y;

function halfWidth(t) {
  if (t < 0.78) return 0.085 + 0.42 * Math.pow(t / 0.78, 0.8);
  const k = (t - 0.78) / 0.22;
  return 0.505 * Math.sqrt(Math.max(0, 1 - k * k * k * 0.985));
}
function outline(n = 64) {
  const pts = [];
  const half = n / 2;
  for (let i = 0; i <= half; i++) { const t = i / half; pts.push([X0 + t * (X1 - X0), halfWidth(t)]); }
  for (let i = half - 1; i > 0; i--) { const t = i / half; pts.push([X0 + t * (X1 - X0), -halfWidth(t)]); }
  return pts.map((p, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length], b = pts[(i + 1) % pts.length];
    let nx = b[1] - a[1], nz = -(b[0] - a[0]); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    return [p[0], p[1], nx, nz];
  });
}
const OUT = outline();

function boardGeo(inset = 0, t = BT) {
  const sh = new THREE.Shape();
  OUT.forEach(([x, z, nx, nz], i) => { const X = x - nx * inset, Z = z - nz * inset; if (i === 0) sh.moveTo(X, Z); else sh.lineTo(X, Z); });
  const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2, curveSegments: 4 });
  g.rotateX(Math.PI / 2);
  g.translate(0, t / 2, 0);
  g.computeVertexNormals();
  return g;
}

export default {
  id: 'bellows',
  label: 'Bellows',
  pos: [2.82, -2.8],
  labelY: 2.0,
  labelAt: [2.95, 1.72, -2.75], // on the top board
  useRadius: 1.5,
  view: { pos: [1.55, 1.62, -1.25], target: [2.55, 1.05, -2.95], fov: 58 },
  anchors: {},
  setPump: null,
  build({ mats }) {
    initPropMaterials();
    const rng = makeRng(777);
    const g = new THREE.Group(); g.name = 'bellows';
    const T = worn(mats.timber, 'wood', { lift: 1.2 }), IR = worn(mats.ironDark, 'iron'), BR = pm.brass;
    const BD = worn(mats.plank, 'wood', { lift: 0.62 }); // plank boards (the beam set's adze scallops read as clouds on a flat board)
    const k = kit();

    // ---- frame: four heavy posts up to the (tilted) trunnion pins, side rails, stretchers, sills ----
    const kt = kit(); // parts that tilt with the boards
    for (const x of [-0.5, 0.62]) for (const s of [-1, 1]) {
      const pin = tiltPt(x, MID_Y, s * ZL), ph = pin.y - 0.04;
      k.add(hewnBeam(ph, 0.17, 0.17, { rng, axis: 'y' }), T, { pos: [x, ph / 2, pin.z] });
      k.add(bb(0.2, 0.06, 0.2, { r: 0.01 }), IR, { pos: [x, ph + 0.01, pin.z] });
      for (const dy of [0.12, ph - 0.18]) k.add(bb(0.185, 0.04, 0.185, { r: 0.006 }), IR, { pos: [x, dy, pin.z] }); // iron post bands
      const t = (x - X0) / (X1 - X0), hw = halfWidth(t);
      kt.add(new THREE.CylinderGeometry(0.03, 0.03, ZL - hw + 0.06, 10).rotateX(Math.PI / 2), IR, { pos: [x, MID_Y, s * (hw + ZL) / 2 + s * 0.01] });
    }
    const zr = ZL * Math.cos(TILT);
    for (const z of [-zr, zr]) {
      k.add(hewnBeam(1.62, 0.15, 0.14, { rng, axis: 'x' }), T, { pos: [0.06, 0.62, z] });
      k.add(hewnBeam(1.4, 0.11, 0.11, { rng, axis: 'x' }), T, { pos: [0.06, 0.24, z] });
      k.add(hewnBeam(0.42, 0.1, 0.1, { rng, axis: 'x' }), T, { pos: [-0.36, 0.82, z], rot: [0, 0, 0.8] }); // knee brace
    }
    for (const x of [-0.5, 0.62]) k.add(hewnBeam(1.5, 0.14, 0.12, { rng, axis: 'z' }), T, { pos: [x, 0.06, 0] }); // floor sills
    // nozzle head: iron-bound wooden block where the boards meet
    k.add(bb(0.2, 0.3, 0.24, { r: 0.03 }), BD, { pos: [X0 - 0.02, MID_Y, 0] });
    for (const x of [X0 - 0.09, X0 + 0.05]) k.add(bb(0.035, 0.32, 0.26, { r: 0.008 }), IR, { pos: [x, MID_Y, 0] });
    for (const x of [X0 - 0.09, X0 + 0.05]) for (const y of [-0.11, 0.11]) for (const z of [-0.13, 0.13]) k.add(rivet(0.012), BR, { pos: [x, MID_Y + y, z * 1.02], rot: [Math.sign(z) * Math.PI / 2, 0, 0] });
    // iron nozzle with brass collars
    k.add(lathe([[0.1, 0], [0.09, 0.05], [0.055, 0.18], [0.038, 0.3], [0.034, 0.34]], 18), IR, { pos: [X0 - 0.11, MID_Y, 0], rot: [0, 0, Math.PI / 2] });
    for (const d of [0.02, 0.2]) k.add(hoop(0.09 - d * 0.18, 0.03, 0.008, 18), BR, { pos: [X0 - 0.13 - d, MID_Y, 0], rot: [0, 0, Math.PI / 2] });
    // pipe from the nozzle down into the forge tuyere
    const tuyLocal = [TUY[0] - this.pos[0], TUY[1], TUY[2] - this.pos[1]];
    const nzX = X0 - 0.45;
    k.add(tube([[nzX + 0.02, MID_Y, 0], [nzX - 0.04, MID_Y - 0.06, -0.02], [tuyLocal[0] + 0.03, tuyLocal[1] + 0.14, tuyLocal[2]], [tuyLocal[0], tuyLocal[1], tuyLocal[2]]], 0.034, 20, 10), IR);
    // middle board (fixed), brass rivet row
    kt.add(boardGeo(), BD, { pos: [0, MID_Y, 0] });
    const edgeRivets = (kk, y, flip, step = 2) => OUT.forEach(([x, z, nx, nz], i) => {
      if (i % step || x < X0 + 0.12) return;
      kk.add(rivet(0.011), BR, { pos: [x - nx * 0.035, y, z - nz * 0.035], rot: [flip ? Math.PI : 0, 0, 0] });
    });
    // lever post (room side, behind the back end), brace, rope coil
    const postX = X1 + 0.16, postH = 2.62;
    k.add(hewnBeam(postH, 0.17, 0.17, { rng, axis: 'y' }), T, { pos: [postX, postH / 2, ZL] });
    k.add(hewnBeam(0.75, 0.1, 0.1, { rng, axis: 'x' }), T, { pos: [postX - 0.27, 0.4, ZL], rot: [0, 0, -0.85] });
    k.add(hewnBeam(1.35, 0.12, 0.12, { rng, axis: 'z' }), T, { pos: [postX, 0.06, ZL - 0.55] });
    for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(0.105, 0.022, 7, 20), pm.rope, { pos: [postX, postH - 0.42 + i * 0.042, ZL], rot: [Math.PI / 2, 0, i * 0.5] });
    k.add(bb(0.2, 0.06, 0.2, { r: 0.015 }), IR, { pos: [postX, postH + 0.03, ZL] }); // post cap
    g.add(k.build('bellows-frame'));
    const tiltG = new THREE.Group(); tiltG.name = 'bellows-tilt';
    tiltG.position.set(0, MID_Y, 0); tiltG.rotation.x = TILT;
    const inner = new THREE.Group(); inner.position.set(0, -MID_Y, 0); tiltG.add(inner);
    inner.add(kt.build('bellows-board-mid'));
    g.add(tiltG);

    // ---- moving boards ----
    const mkBoard = (sign) => {
      const kb = kit();
      kb.add(boardGeo(), BD);
      const yS = sign * (BT / 2 + 0.006);
      // three iron straps fanning out from the head, cross straps
      for (const zf of [-0.62, 0, 0.62]) {
        const a = [X0 + 0.1, 0.0], b = [X1 - 0.12, zf * halfWidth(0.9)];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        kb.add(bb(len, 0.012, 0.05, { r: 0.004 }), IR, { pos: [(a[0] + b[0]) / 2, yS, (a[1] + b[1]) / 2], rot: [0, -ang, 0] });
        for (let i = 1; i < 7; i++) { const s = i / 7; kb.add(rivet(0.012), BR, { pos: [a[0] + (b[0] - a[0]) * s, yS + sign * 0.006, a[1] + (b[1] - a[1]) * s], rot: [sign < 0 ? Math.PI : 0, 0, 0] }); }
      }
      for (const x of [0.05, 0.62]) {
        const t = (x - X0) / (X1 - X0), hw = halfWidth(t);
        kb.add(bb(0.055, 0.012, hw * 2 - 0.02, { r: 0.004 }), IR, { pos: [x, yS + sign * 0.002, 0] });
      }
      edgeRivets(kb, yS - sign * 0.002, sign < 0);
      // brass rivet row along the board's side edge (the part the room sees)
      OUT.forEach(([x, z, nx, nz], i) => { if (i % 2 || x < X0 + 0.1) return;
        kb.add(rivet(0.013), BR, { pos: [x + nx * 0.008, 0, z + nz * 0.008], rot: [0, -Math.atan2(nz, nx), -Math.PI / 2] }); });
      // iron edge band round the board side
      for (const x of [0.05, 0.62]) { const t = (x - X0) / (X1 - X0), hw = halfWidth(t);
        for (const sz of [-1, 1]) kb.add(bb(0.06, BT + 0.03, 0.014, { r: 0.004 }), IR, { pos: [x, 0, sz * (hw + 0.004)] }); }
      if (sign > 0) {
        // stone counterweight lashed on the top board's back end + a bracket for the lever chain
        const st = rock(0.16, rng, { detail: 2, lump: 0.25, squash: [1.1, 0.6, 0.9] });
        kb.add(st, worn(mats.stoneTrim || mats.stoneForge, 'stone'), { pos: [0.72, BT / 2 + 0.08, -0.05] });
        kb.add(tube([[0.62, BT / 2, -0.2], [0.72, BT / 2 + 0.2, -0.05], [0.82, BT / 2, 0.15]], 0.012, 10, 5), pm.rope);
        kb.add(bb(0.06, 0.02, ZL - 0.25, { r: 0.006 }), IR, { pos: [0.55, yS + 0.01, (ZL + 0.25) / 2] });
        kb.add(new THREE.TorusGeometry(0.028, 0.007, 6, 12), IR, { pos: [0.55, yS + 0.04, ZL - 0.02], rot: [0, Math.PI / 2, 0] });
      }
      const grp = kb.build(sign > 0 ? 'bellows-top' : 'bellows-bottom');
      const pivot = new THREE.Group(); pivot.position.set(HINGE_X, 0, 0);
      grp.position.set(-HINGE_X, 0, 0);
      pivot.add(grp);
      return pivot;
    };
    const topB = mkBoard(1), botB = mkBoard(-1);
    topB.name = 'bellows-top-pivot'; botB.name = 'bellows-bottom-pivot';
    inner.add(topB, botB);

    // ---- leather chambers (rewritten by setPump): pleats fold deeper as a chamber closes ----
    const ROWS = 25, COLS = OUT.length;
    const lm = mats.leather.clone(); lm.side = THREE.DoubleSide; lm.name = 'bellowsLeather';
    lm.color = new THREE.Color(0x8c5636); // dark oiled leather: the biggest surface of the bellows
    const mkLeather = () => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ROWS * (COLS + 1) * 3), 3));
      const uv = new Float32Array(ROWS * (COLS + 1) * 2);
      let acc = 0;
      for (let c = 0; c <= COLS; c++) {
        if (c > 0) { const a = OUT[(c - 1) % COLS], b = OUT[c % COLS]; acc += Math.hypot(b[0] - a[0], b[1] - a[1]); }
        for (let r = 0; r < ROWS; r++) { uv[(r * (COLS + 1) + c) * 2] = acc; uv[(r * (COLS + 1) + c) * 2 + 1] = r / (ROWS - 1) * 0.45; }
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const idx = [];
      for (let r = 0; r < ROWS - 1; r++) for (let c = 0; c < COLS; c++) {
        const a = r * (COLS + 1) + c, b = a + 1, d = a + COLS + 1, e = d + 1;
        idx.push(a, d, b, b, d, e);
      }
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, lm);
      m.castShadow = m.receiveShadow = true;
      return m;
    };
    const leatherTop = mkLeather(), leatherBot = mkLeather();
    leatherTop.name = 'bellows-leather-top'; leatherBot.name = 'bellows-leather-bottom';
    inner.add(leatherTop, leatherBot);

    // ---- lever (room side), counterweight block on the short arm, hanging grip ----
    const leverPivot = new THREE.Group(); leverPivot.name = 'bellows-lever';
    leverPivot.position.set(postX, postH - 0.12, ZL + 0.12);
    const LL = 1.94; // long arm reaches over the bellows head so the grip hangs by the forge (heat minigame view)
    const kl = kit();
    kl.add(hewnBeam(LL + 0.45, 0.08, 0.1, { rng, axis: 'x' }), T, { pos: [-(LL - 0.45) / 2, 0, 0] });
    kl.add(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 10).rotateX(Math.PI / 2), IR, { pos: [0, 0, -0.08] });
    for (const x of [-LL + 0.05, 0.38]) kl.add(bb(0.04, 0.11, 0.12, { r: 0.006 }), IR, { pos: [x, 0, 0] });
    // counterweight: iron-banded stone block hanging from the short arm
    kl.add(tube([[0.35, -0.03, 0], [0.35, -0.3, 0]], 0.01, 4, 5), pm.rope);
    kl.add(bb(0.2, 0.22, 0.2, { r: 0.03 }), worn(mats.stoneTrim || mats.stoneForge, 'stone'), { pos: [0.35, -0.42, 0] });
    kl.add(bb(0.215, 0.035, 0.215, { r: 0.005 }), IR, { pos: [0.35, -0.36, 0] });
    // hanging rope + wooden grip at the long end
    // (rope long enough that the grip hangs at chest height; the grip runs along the lever so a hand
    // can take it overhand: the heat minigame pumps it, see minigames/forge/lever-hand.js)
    const kg = kit();
    kg.add(tube([[0, 0, 0], [-0.004, -0.5, 0.004], [0, GRIP_Y + 0.035, 0]], 0.012, 10, 6), pm.rope);
    kg.add(tube([[-0.14, GRIP_Y + 0.004, 0], [0, GRIP_Y + 0.04, 0], [0.14, GRIP_Y + 0.004, 0]], 0.008, 8, 5), pm.rope);
    kg.add(lathe([[0.024, -0.18], [0.032, -0.16], [0.03, 0], [0.032, 0.16], [0.024, 0.18]], 12), pm.woodLight, { pos: [0, GRIP_Y, 0], rot: [0, 0, Math.PI / 2] });
    const gripG = new THREE.Group(); gripG.name = 'bellows-grip';
    gripG.add(kg.build('bellows-grip-mesh'));
    g.add(gripG);
    leverPivot.add(kl.build('bellows-lever'));
    g.add(leverPivot);
    const chain = new THREE.Mesh(chainLinks(1.0, { link: 0.06, wire: 0.008 }), IR);
    chain.name = 'bellows-chain'; chain.castShadow = true;
    g.add(chain);

    const v = new THREE.Vector3(), w = new THREE.Vector3();
    const bottomOf = new THREE.Matrix4(), topOf = new THREE.Matrix4();
    const PLEATS = 4;
    const writeLeather = (mesh, mLow, mHigh) => {
      const P = mesh.geometry.attributes.position;
      for (let c = 0; c <= COLS; c++) {
        const [x, z, nx, nz] = OUT[c % COLS];
        const t = (x - X0) / (X1 - X0);
        for (let r = 0; r < ROWS; r++) {
          const s = r / (ROWS - 1);
          v.set(x - nx * 0.03, 0, z - nz * 0.03).applyMatrix4(mLow); w.set(x - nx * 0.03, 0, z - nz * 0.03).applyMatrix4(mHigh);
          const gap = Math.max(0, w.y - v.y);
          v.lerp(w, s);
          const squash = 1 - Math.min(1, gap / 0.5);
          const ramp = Math.min(1, t * 3.0);
          const tent = 1 - Math.abs(((s * PLEATS) % 1) * 2 - 1);        // 0 at creases, 1 mid-pleat
          const bulge = (Math.sin(Math.PI * s) * (0.02 + 0.03 * squash) + Math.pow(tent, 0.7) * (0.015 + 0.075 * squash)) * ramp;
          v.x += nx * bulge; v.z += nz * bulge;
          P.setXYZ(r * (COLS + 1) + c, v.x, v.y, v.z);
        }
      }
      P.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
    };

    const mTmp = new THREE.Matrix4();
    const midTop = new THREE.Matrix4().makeTranslation(0, MID_Y + BT / 2, 0);
    const midBot = new THREE.Matrix4().makeTranslation(0, MID_Y - BT / 2, 0);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
    this.setPump = (p) => {
      const pump = Math.max(0, Math.min(1, p));
      const aTop = 0.14 + 0.34 * (1 - pump);
      const aBot = -(0.05 + 0.2 * pump);
      topB.position.set(HINGE_X, MID_Y + BT, 0); topB.rotation.z = aTop;
      botB.position.set(HINGE_X, MID_Y - BT, 0); botB.rotation.z = aBot;
      topB.updateMatrix(); botB.updateMatrix();
      topOf.copy(topB.matrix).multiply(mTmp.makeTranslation(-HINGE_X, -BT / 2, 0));
      bottomOf.copy(botB.matrix).multiply(mTmp.makeTranslation(-HINGE_X, BT / 2, 0));
      writeLeather(leatherTop, midTop, topOf);
      writeLeather(leatherBot, bottomOf, midBot);
      // lever follows the top board's chain bracket
      const dx = postX - 0.55;
      leverPivot.rotation.z = -0.1 + 0.22 * pump; // pulled: long end down
      leverPivot.updateMatrix();
      a.set(-dx, -0.04, -0.12).applyMatrix4(leverPivot.matrix);
      b.set(0.55, BT / 2 + 0.04, ZL - 0.02).applyMatrix4(topOf).applyMatrix4(TILT_M);
      const len = a.distanceTo(b);
      chain.position.copy(a);
      chain.scale.set(1, len, 1);
      chain.quaternion.setFromUnitVectors(down, d.copy(b).sub(a).normalize());
      gripG.position.set(-LL + 0.05, -0.04, 0).applyMatrix4(leverPivot.matrix); // the rope hangs plumb from the lever end
    };
    this.setPump(0.0); // idle: upper chamber full, so the bellows reads as a fat wedge from the room

    g.position.set(this.pos[0], 0, this.pos[1]);
    g.updateMatrixWorld(true);
    const P = this.pos;
    const hp = gripG.position.clone().add(new THREE.Vector3(0, GRIP_Y, 0));
    Object.assign(this.anchors, {
      handle: [P[0] + hp.x, hp.y, P[1] + hp.z],
      nozzle: [P[0] + nzX, MID_Y, P[1]],
      tuyere: TUY,
      leverPivot: [P[0] + postX, postH - 0.12, P[1] + ZL + 0.12],
    });
    g.userData.anchors = this.anchors;
    g.userData.setPump = this.setPump;
    return g;
  },
};

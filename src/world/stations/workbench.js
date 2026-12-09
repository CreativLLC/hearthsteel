// Workbench (hilt assembly) against the back wall between the window and the forge, with the tool
// wall above it: plank backboard, peg rails, hammers (cross peen, ball peen, sledge), three tongs,
// a tool block with files, chisels and punches. Iron post vise on the front-left, two drawers.
// Hilt parts on the bench: crossguards, grip cores, leather strips, pommels, an unhilted blade.
// Anchors: top (bench top centre), assembly (where the hilt is built), vise (jaw centre), hilt (clear
// front-edge spot for the tang end in the hilt minigame).
import * as THREE from 'three';
import { hewnBeam, plankPanel } from '../arch/shapes.js';
import { kit, bb, lathe, rivet, tube, tagUV } from '../props/shapes.js';
import { initPropMaterials, pm, worn } from '../props/prop-materials.js';
import { hammer, tongs, file, chisel } from '../props/tools.js';
import { makeRng } from '../../core/rng.js';

const L = 1.55, D = 0.68, H = 0.9;

export function crossguard(k, mat, { len = 0.2 } = {}) {
  k.add(bb(len, 0.022, 0.03, { r: 0.008, step: 0.02, deform: (p) => { const t = Math.abs(p.x) / (len / 2); p.y *= 1 + 0.6 * t * t; p.z *= 1 - 0.3 * t; p.y += t * t * 0.012; } }), mat);
  k.add(bb(0.04, 0.03, 0.036, { r: 0.008 }), mat);
}
export function pommel(k, mat, { kind = 'disc' } = {}) {
  if (kind === 'disc') k.add(lathe([[0.001, -0.012], [0.025, -0.012], [0.032, -0.004], [0.032, 0.004], [0.025, 0.012], [0.001, 0.012]], 16).rotateX(Math.PI / 2), mat);
  else k.add(new THREE.SphereGeometry(0.025, 14, 10).scale(1, 1.2, 1), mat);
}

export default {
  id: 'workbench',
  label: 'Workbench',
  pos: [-1.38, -3.08],
  labelY: 2.35,
  labelAt: [-1.18, 2.58, -3.25], // just above the tool wall
  useRadius: 1.5,
  view: { pos: [-1.38, 1.55, -2.15], target: [-1.33, 0.92, -3.1], fov: 55 },
  anchors: {},
  build({ mats }) {
    initPropMaterials();
    const rng = makeRng(808);
    const g = new THREE.Group(); g.name = 'workbench';
    const T = worn(mats.timber, 'wood', { lift: 1.2 }), PL = worn(mats.plank, 'wood'), IR = worn(mats.iron, 'iron'), IRD = worn(mats.ironDark, 'iron');
    const tm = { iron: pm.ironTool, wood: pm.woodLight };
    const k = kit();
    const zc = 0.0; // bench centre (local z), back edge at -D/2 near the wall

    // ---- bench: thick plank top, hewn legs, stretchers, shelf ----
    const topT = 0.09;
    for (let i = 0; i < 3; i++) {
      const w = D / 3;
      k.add(bb(L, topT - (i === 1 ? 0.004 : 0), w - 0.006, { r: 0.012, grain: 'x', step: 0.3, deform: (p) => { p.y += Math.sin(p.x * 3 + i) * 0.002; } }), mats.workbench || PL, { pos: [0, H - topT / 2, -D / 2 + w / 2 + i * w] });
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(hewnBeam(H - topT, 0.11, 0.11, { rng, axis: 'y' }), T, { pos: [sx * (L / 2 - 0.1), (H - topT) / 2, sz * (D / 2 - 0.08)] });
    for (const sz of [-1, 1]) k.add(hewnBeam(L - 0.2, 0.08, 0.06, { rng, axis: 'x' }), T, { pos: [0, 0.2, sz * (D / 2 - 0.08)] });
    for (const sx of [-1, 1]) k.add(hewnBeam(D - 0.16, 0.08, 0.06, { rng, axis: 'z' }), T, { pos: [sx * (L / 2 - 0.1), 0.2, 0] });
    k.add(tagUV(plankPanel(L - 0.3, D - 0.22, 0.03, { rng, plankW: 0.22 }).rotateX(-Math.PI / 2)), PL, { pos: [0, 0.255, 0] });
    // apron + two drawers on the right
    k.add(bb(L - 0.24, 0.14, 0.025, { r: 0.006, grain: 'x' }), T, { pos: [0, H - topT - 0.07, D / 2 - 0.07] });
    for (const dx of [0.12, 0.45]) {
      k.add(bb(0.3, 0.1, 0.03, { r: 0.008, grain: 'x' }), PL, { pos: [dx, H - topT - 0.07, D / 2 - 0.05] });
      k.add(new THREE.TorusGeometry(0.018, 0.004, 5, 12), IRD, { pos: [dx, H - topT - 0.075, D / 2 - 0.03] });
      k.add(rivet(0.007), IRD, { pos: [dx, H - topT - 0.055, D / 2 - 0.033], rot: [Math.PI / 2, 0, 0] });
    }
    // iron corner straps on the top
    for (const sx of [-1, 1]) k.add(bb(0.06, 0.006, D + 0.01, { r: 0.002 }), IRD, { pos: [sx * (L / 2 - 0.05), H + 0.003, 0] });

    // ---- post vise, front-left ----
    {
      const vx = -L / 2 + 0.18, vz = D / 2 + 0.04;
      k.add(bb(0.045, H + 0.05, 0.035, { r: 0.008 }), IRD, { pos: [vx, (H + 0.05) / 2, vz] });                   // fixed leg
      k.add(bb(0.045, H - 0.05, 0.035, { r: 0.008 }), IRD, { pos: [vx, (H - 0.05) / 2 + 0.06, vz + 0.07], rot: [-0.04, 0, 0] }); // moving leg
      k.add(bb(0.14, 0.05, 0.035, { r: 0.008 }), IR, { pos: [vx, H + 0.06, vz] });                               // jaws
      k.add(bb(0.14, 0.05, 0.035, { r: 0.008 }), IR, { pos: [vx, H + 0.06, vz + 0.045] });
      k.add(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 8).rotateX(Math.PI / 2), IR, { pos: [vx, H - 0.08, vz + 0.08] }); // screw
      k.add(new THREE.CylinderGeometry(0.03, 0.03, 0.05, 10).rotateX(Math.PI / 2), IRD, { pos: [vx, H - 0.08, vz + 0.12] });
      k.add(new THREE.CylinderGeometry(0.009, 0.009, 0.32, 8).rotateZ(Math.PI / 2), IR, { pos: [vx, H - 0.08, vz + 0.135], rot: [0, 0, 0.35] }); // handle
      for (const s of [-1, 1]) k.add(new THREE.SphereGeometry(0.016, 8, 6), IR, { pos: [vx + s * 0.15, H - 0.08 + s * 0.055, vz + 0.135] });
      k.add(bb(0.05, 0.03, 0.12, { r: 0.006 }), IRD, { pos: [vx, H - 0.2, vz - 0.03] });                          // mounting bracket
      k.add(tube([[vx, 0.14, vz + 0.015], [vx + 0.02, 0.22, vz + 0.05], [vx, 0.3, vz + 0.07]], 0.008, 8, 5), IR);   // spring
    }

    // ---- tool wall: a big lit board of hammers and tongs right above the bench (clear of the window) ----
    const wz = -D / 2 + 0.02, bx0 = -L / 2 - 0.05, bw = L + 0.1 - 0.4; // keep clear of the window on the left
    const bcx = bx0 + 0.4 + bw / 2, R1 = 2.28, R2 = 1.6;
    k.add(tagUV(plankPanel(bw, 1.35, 0.03, { rng, plankW: 0.2 })), PL, { pos: [bcx, 1.82, wz - 0.01] });
    k.add(hewnBeam(bw + 0.12, 0.09, 0.08, { rng, axis: 'x' }), T, { pos: [bcx, 2.53, wz + 0.03] }); // header
    for (const sx of [-1, 1]) k.add(hewnBeam(1.45, 0.08, 0.07, { rng, axis: 'y' }), T, { pos: [bcx + sx * (bw / 2 + 0.02), 1.82, wz + 0.03] });
    for (const y of [R1, R2]) {
      k.add(hewnBeam(bw + 0.06, 0.05, 0.07, { rng, axis: 'x' }), T, { pos: [bcx, y, wz + 0.04] });
      for (let i = 0; i < 6; i++) k.add(rivet(0.01), IRD, { pos: [bcx - bw / 2 + 0.08 + i * (bw - 0.16) / 5, y + 0.012, wz + 0.077], rot: [Math.PI / 2, 0, 0] });
    }
    // hammers on pegs (heads up), big enough to read from across the room
    const kinds = ['cross', 'ball', 'cross', 'rounding', 'ball'];
    for (let i = 0; i < 5; i++) {
      const x = bcx - bw / 2 + 0.17 + i * 0.225;
      const len = 0.36 + (i % 3) * 0.04, sc = 1.4 - (i % 2) * 0.12;
      for (const s of [-1, 1]) k.add(new THREE.CylinderGeometry(0.01, 0.01, 0.08, 6).rotateX(Math.PI / 2), T, { pos: [x + s * 0.03, R1, wz + 0.1] });
      k.at({ pos: [x, R1 + 0.07 - len * sc, wz + 0.11], rot: [0, 0, (rng() - 0.5) * 0.04], scale: sc }, (kk) => hammer(kk, { kind: kinds[i], len }, tm));
    }
    // tongs on the lower rail (reins over the rail, jaws down) + files and chisels
    ['flat', 'wolf', 'bolt', 'flat'].forEach((jaw, i) => {
      const x = bcx - bw / 2 + 0.16 + i * 0.12;
      k.at({ pos: [x, R2 - 0.03, wz + 0.11], rot: [0.06, 0, (i - 1.5) * 0.03], scale: 1.45 }, (kk) => tongs(kk, { jaw, open: 0.01 }, tm));
    });
    for (let i = 0; i < 4; i++) {
      const x = bcx + 0.12 + i * 0.09;
      k.add(new THREE.CylinderGeometry(0.007, 0.007, 0.06, 6).rotateX(Math.PI / 2), T, { pos: [x, R2, wz + 0.1] });
      if (i < 2) k.at({ pos: [x, R2 + 0.02, wz + 0.115], rot: [0, 0, Math.PI] }, (kk) => file(kk, { len: 0.3 + i * 0.04 }, tm));
      else k.at({ pos: [x, R2 - 0.2, wz + 0.115], rot: [0, 0, 0] }, (kk) => chisel(kk, { kind: ['chisel', 'punch'][i - 2], len: 0.22 }, tm));
    }
    // sledge leaning against the right leg
    k.at({ pos: [L / 2 + 0.06, 0, D / 2 - 0.05], rot: [0.02, 0.3, -0.12] }, (kk) => hammer(kk, { kind: 'sledge' }, tm));

    // ---- tool block on the bench (punches + chisels standing) ----
    k.add(bb(0.24, 0.07, 0.09, { r: 0.012, grain: 'x' }), T, { pos: [0.48, H + 0.035, -D / 2 + 0.1] });
    for (let i = 0; i < 4; i++) k.at({ pos: [0.39 + i * 0.06, H + 0.02, -D / 2 + 0.1], rot: [(rng() - 0.5) * 0.15, 0, (rng() - 0.5) * 0.15] }, (kk) => chisel(kk, { kind: ['punch', 'chisel', 'punch', 'set'][i], len: 0.18 }, tm));

    // ---- hilt parts on the bench ----
    const hy = H + 0.002;
    k.at({ pos: [-0.25, hy + 0.012, 0.08], rot: [0, 0.25, 0] }, (kk) => crossguard(kk, pm.ironTool, { len: 0.24 }));
    k.at({ pos: [-0.02, hy + 0.012, 0.16], rot: [0, -0.4, 0] }, (kk) => crossguard(kk, pm.brass, { len: 0.17 }));
    k.at({ pos: [0.16, hy + 0.012, 0.1] }, (kk) => pommel(kk, pm.ironTool, { kind: 'disc' }));
    k.at({ pos: [0.24, hy + 0.025, 0.15] }, (kk) => pommel(kk, pm.brass, { kind: 'ball' }));
    // grip cores (octagonal wood)
    for (const [x, z, r] of [[-0.05, -0.04, 0.3], [0.05, -0.02, 0.1]]) k.add(new THREE.CylinderGeometry(0.016, 0.018, 0.13, 8).rotateZ(Math.PI / 2), pm.woodLight, { pos: [x, hy + 0.017, z], rot: [0, r, 0] });
    // leather strips: a coil and a loose strip
    for (let i = 0; i < 3; i++) k.add(new THREE.TorusGeometry(0.04 - i * 0.008, 0.0035, 3, 18).scale(1, 1, 4).rotateX(Math.PI / 2), pm.grip, { pos: [0.33, hy + 0.007, -0.05] });
    k.add(tube([[0.3, hy + 0.003, -0.01], [0.22, hy + 0.003, 0.05], [0.12, hy + 0.004, 0.02], [0.0, hy + 0.003, 0.06]], 0.003, 24, 3).scale(1, 1, 1), pm.grip);
    // an unhilted blade with its tang, lying on the left
    k.add(bb(0.6, 0.006, 0.042, { r: 0.002, deform: (p) => { const t = (p.x + 0.3) / 0.6; if (t > 0.85) p.z *= 1 - (t - 0.85) / 0.15 * 0.95; } }), pm.blade, { pos: [-0.38, hy + 0.003, -0.15], rot: [0, -0.12, 0] });
    k.add(bb(0.11, 0.008, 0.014, { r: 0.002 }), IRD, { pos: [-0.72, hy + 0.004, -0.11], rot: [0, -0.12, 0] });
    // small rivet tin + oil can
    k.add(lathe([[0.001, 0], [0.04, 0], [0.04, 0.03], [0.036, 0.03], [0.036, 0.004], [0.001, 0.004]], 14), IRD, { pos: [0.55, hy, 0.18] });
    for (let i = 0; i < 6; i++) k.add(new THREE.SphereGeometry(0.005, 5, 4), pm.brass, { pos: [0.55 + Math.cos(i) * 0.02, hy + 0.012, 0.18 + Math.sin(i) * 0.02] });

    g.add(k.build('workbench'));
    g.position.set(this.pos[0], 0, this.pos[1]);
    const P = this.pos;
    Object.assign(this.anchors, {
      top: [P[0], H, P[1]],
      assembly: [P[0] + 0.05, H + 0.02, P[1] + 0.12],     // where the player builds the hilt
      vise: [P[0] - L / 2 + 0.18, H + 0.09, P[1] + D / 2 + 0.06],
      hilt: [P[0] - 0.25, H + 0.004, P[1] + D / 2 - 0.075],   // clear strip along the front edge: tang end of the blade for the hilt step (blade runs +x)
    });
    g.userData.anchors = this.anchors;
    return g;
  },
};

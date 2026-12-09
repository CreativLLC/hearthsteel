// Quench trough: iron-banded plank trough with corner posts and a dark liquid surface (moving
// reflections, ripple pulses), a bucket and a small oil cask beside it.
// ripple(x, z, strength) starts a ring at a world point. Anchors: surface (centre), dip point.
import * as THREE from 'three';
import { hewnBeam } from '../arch/shapes.js';
import { kit, bb, rivet } from '../props/shapes.js';
import { initPropMaterials, pm, worn } from '../props/prop-materials.js';
import { bucket, cask } from '../props/dressing.js';
import { makeRng } from '../../core/rng.js';
import { clock } from '../../core/clock.js';

const L = 1.3, Wd = 0.62, H = 0.64, LIQ = 0.6; // brim-full, so the shiny surface reads from across the room

export default {
  id: 'quench',
  label: 'Quench',
  pos: [-2.55, -1.65],
  labelY: 1.0,
  labelAt: [-2.55, 0.8, -1.25], // just above the tub's front rim
  useRadius: 1.4,
  view: { pos: [-1.95, 1.5, -0.75], target: [-2.55, 0.6, -1.65], fov: 55 },
  anchors: {},
  ripple: null,
  build({ mats, addSystem }) {
    initPropMaterials();
    const rng = makeRng(55);
    const g = new THREE.Group(); g.name = 'quench';
    const T = worn(mats.timber, 'wood', { lift: 1.2 }), PL = worn(mats.plank, 'wood'), IR = worn(mats.ironDark, 'iron');
    const k = kit();
    // corner posts
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(hewnBeam(H + 0.04, 0.09, 0.09, { rng, axis: 'y' }), T, { pos: [sx * (L / 2 - 0.045), (H + 0.04) / 2, sz * (Wd / 2 - 0.045)] });
    // plank walls: 3 horizontal boards per side
    const nb = 3, bh = (H - 0.06) / nb;
    for (let i = 0; i < nb; i++) {
      const y = 0.05 + bh / 2 + i * bh;
      for (const s of [-1, 1]) {
        k.add(bb(L - 0.1, bh - 0.008, 0.045, { r: 0.008, grain: 'x' }), PL, { pos: [(rng() - 0.5) * 0.01, y, s * (Wd / 2 - 0.03)] });
        k.add(bb(0.045, bh - 0.008, Wd - 0.1, { r: 0.008, grain: 'z' }), PL, { pos: [s * (L / 2 - 0.03), y, 0] });
      }
    }
    k.add(bb(L - 0.08, 0.05, Wd - 0.08, { r: 0.006 }), PL, { pos: [0, 0.03, 0] });
    // top rim boards
    for (const s of [-1, 1]) {
      k.add(bb(L + 0.04, 0.04, 0.1, { r: 0.012, grain: 'x' }), T, { pos: [0, H + 0.02, s * (Wd / 2 - 0.03)] });
      k.add(bb(0.1, 0.04, Wd - 0.06, { r: 0.012, grain: 'z' }), T, { pos: [s * (L / 2 - 0.03), H + 0.02, 0] });
    }
    // iron bands wrapping the trough + rivets
    for (const y of [0.14, 0.48]) {
      for (const s of [-1, 1]) {
        k.add(bb(L + 0.012, 0.045, 0.008, { r: 0.002 }), IR, { pos: [0, y, s * (Wd / 2 + 0.002)] });
        k.add(bb(0.008, 0.045, Wd + 0.012, { r: 0.002 }), IR, { pos: [s * (L / 2 + 0.002), y, 0] });
        for (let i = 0; i < 6; i++) k.add(rivet(0.008), mats.iron, { pos: [-L / 2 + 0.1 + i * (L - 0.2) / 5, y, s * (Wd / 2 + 0.006)], rot: [s * Math.PI / 2, 0, 0] });
      }
    }
    // inner walls (dark, wet) so the liquid sits in a box
    const inner = new THREE.MeshStandardMaterial({ color: 0x15100c, roughness: 0.22 });
    // wet rim: a dark glossy band along the inner edge of the rim boards
    const wet = new THREE.MeshStandardMaterial({ color: 0x1c140e, roughness: 0.15, name: 'wetRim' });
    for (const s of [-1, 1]) {
      k.add(bb(L - 0.06, 0.004, 0.035, { r: 0.001 }), wet, { pos: [0, H + 0.041, s * (Wd / 2 - 0.065)] });
      k.add(bb(0.035, 0.004, Wd - 0.12, { r: 0.001 }), wet, { pos: [s * (L / 2 - 0.065), H + 0.041, 0] });
    }
    for (const s of [-1, 1]) {
      k.add(bb(L - 0.12, H - 0.06, 0.01, { r: 0 }), inner, { pos: [0, H / 2 + 0.02, s * (Wd / 2 - 0.058)] });
      k.add(bb(0.01, H - 0.06, Wd - 0.12, { r: 0 }), inner, { pos: [s * (L / 2 - 0.058), H / 2 + 0.02, 0] });
    }
    // bucket and oil cask beside it
    const dm = { wood: PL, woodLight: mats.plank, iron: mats.iron, ironDark: IR };
    k.at({ pos: [L / 2 + 0.28, 0, 0.18], rot: [0, 0.4, 0] }, (kk) => bucket(kk, { R: 0.15, H: 0.32, rng, water: pm.liquid }, dm));
    k.at({ pos: [L / 2 + 0.25, 0, -0.25], rot: [0, 1.3, 0] }, (kk) => cask(kk, { rng }, { wood: T, woodLight: PL, ironDark: IR }));
    g.add(k.build('quench-trough'));

    const liquid = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.12, Wd - 0.12), pm.liquid);
    liquid.rotation.x = -Math.PI / 2; liquid.position.y = LIQ; liquid.receiveShadow = true;
    liquid.name = 'quench-liquid';
    g.add(liquid);

    const u = pm.liquid.userData.u;
    let slot = 0;
    this.ripple = (x, z, strength = 1) => {
      const r = slot++ % 2 ? u.uRipple2 : u.uRipple;
      r.value.set(x, z, clock.t, strength);
    };
    addSystem('quench-liquid', (dt, t) => { u.uTime.value = t; }, 300);

    g.position.set(this.pos[0], 0, this.pos[1]);
    const P = this.pos;
    Object.assign(this.anchors, {
      surface: [P[0], LIQ, P[1]],
      dip: [P[0] + 0.2, LIQ, P[1]],
      size: [L - 0.12, Wd - 0.12],
    });
    g.userData.anchors = this.anchors;
    g.userData.ripple = this.ripple;
    return g;
  },
};

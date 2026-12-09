// Whetstone stand against the front wall: a sturdy little bench with a bench stone in a wooden
// holder, an oil pot, a rag and a leather strop. Anchor: stone (top of the stone, stroke direction X).
import * as THREE from 'three';
import { hewnBeam } from '../arch/shapes.js';
import { kit, bb, lathe } from '../props/shapes.js';
import { initPropMaterials, pm, worn } from '../props/prop-materials.js';
import { makeRng } from '../../core/rng.js';

const L = 0.9, D = 0.5, H = 0.84;

export default {
  id: 'whetstone',
  label: 'Whetstone',
  pos: [0.6, 4.15],
  labelY: 1.45,
  useRadius: 1.4,
  view: { pos: [0.6, 1.5, 3.35], target: [0.6, 0.86, 4.15], fov: 50 },
  anchors: {},
  build({ mats }) {
    initPropMaterials();
    const rng = makeRng(1618);
    const g = new THREE.Group(); g.name = 'whetstone';
    const T = worn(mats.timber, 'wood', { lift: 1.2 });
    const k = kit();
    const GLAZE = new THREE.MeshStandardMaterial({ color: 0x2c5a8a, roughness: 0.25, metalness: 0, name: 'blueGlaze' });
    const RAG = worn(pm.burlap, 'wood', { lift: 1.3 });
    // splayed-leg bench
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(hewnBeam(H - 0.08, 0.08, 0.08, { rng, axis: 'y' }), T, { pos: [sx * (L / 2 - 0.1), (H - 0.08) / 2, sz * (D / 2 - 0.08)], rot: [sz * -0.06, 0, sx * 0.06] });
    k.add(bb(L, 0.08, D, { r: 0.015, grain: 'x' }), mats.workbench || mats.plank, { pos: [0, H - 0.04, 0] });
    for (const sz of [-1, 1]) k.add(hewnBeam(L - 0.2, 0.05, 0.05, { rng, axis: 'x' }), T, { pos: [0, 0.2, sz * (D / 2 - 0.08)] });
    // carved stone holder: a long block with scooped sides and rounded, raised end cleats
    const hy = H;
    k.add(bb(0.46, 0.05, 0.12, { r: 0.012, step: 0.02, deform: (p) => { const t = Math.abs(p.x) / 0.23; p.z *= 1 - 0.18 * Math.cos(t * Math.PI / 2) * (p.y < 0.01 ? 0 : 1); } }), pm.woodLight, { pos: [0, hy + 0.025, -0.02] });
    for (const s of [-1, 1]) k.add(bb(0.035, 0.05, 0.12, { r: 0.016 }), pm.woodLight, { pos: [s * 0.2, hy + 0.06, -0.02] });
    // long whetstone, coarse and fine halves
    k.add(bb(0.18, 0.045, 0.065, { r: 0.006 }), worn(pm.whet, 'stone', { lift: 0.5 }), { pos: [-0.09, hy + 0.072, -0.02] });
    k.add(bb(0.18, 0.045, 0.065, { r: 0.006 }), worn(pm.whet, 'stone', { lift: 0.85 }), { pos: [0.09, hy + 0.072, -0.02] });
    // oil pot (glazed blue jug-pot with dark oil) and a rag draped over its lip
    k.add(lathe([[0.001, 0], [0.045, 0], [0.055, 0.04], [0.05, 0.08], [0.042, 0.09], [0.046, 0.1], [0.04, 0.1], [0.04, 0.09]], 18), GLAZE, { pos: [0.33, hy, 0.1] });
    k.add(new THREE.CircleGeometry(0.039, 16).rotateX(-Math.PI / 2), pm.liquid, { pos: [0.33, hy + 0.085, 0.1] });
    k.add(bb(0.15, 0.008, 0.1, { r: 0.003, step: 0.015, deform: (p) => { if (p.x < -0.02) p.y -= (p.x + 0.02) * (p.x + 0.02) * 9; p.y += Math.sin(p.z * 60) * 0.003; } }), RAG, { pos: [0.27, hy + 0.1, 0.1], rot: [0, 0.2, 0.15] });
    k.add(bb(0.14, 0.02, 0.1, { r: 0.008, step: 0.03, deform: (p) => { p.y += Math.sin(p.x * 40) * 0.006 + Math.cos(p.z * 50) * 0.004; } }), RAG, { pos: [0.36, hy + 0.01, -0.12], rot: [0, -0.5, 0] });
    // paddle strop: wooden paddle with handle, leather face
    k.at({ pos: [-0.24, hy, 0.13], rot: [0, 0.25, 0] }, (kk) => {
      kk.add(bb(0.3, 0.022, 0.07, { r: 0.006, grain: 'x' }), T, { pos: [0, 0.011, 0] });
      kk.add(lathe([[0.012, 0], [0.016, 0.02], [0.015, 0.1], [0.018, 0.115], [0.001, 0.12]], 10).rotateZ(Math.PI / 2), T, { pos: [-0.15, 0.011, 0] });
      kk.add(bb(0.27, 0.006, 0.062, { r: 0.002 }), mats.leather, { pos: [0.01, 0.025, 0] });
    });
    // (no prop dagger on the bench: the player's own blade is honed here; a second one read as a duplicate)
    // spare stones on the lower shelf
    k.add(bb(L - 0.25, 0.025, D - 0.2, { r: 0.006, grain: 'x' }), mats.plank, { pos: [0, 0.24, 0] });
    for (let i = 0; i < 3; i++) k.add(bb(0.2, 0.035, 0.06, { r: 0.008 }), i === 1 ? pm.sandstone : pm.whet, { pos: [-0.2 + i * 0.18, 0.27, (rng() - 0.5) * 0.1], rot: [0, (rng() - 0.5) * 0.5, 0] });
    g.add(k.build('whetstone'));
    g.position.set(this.pos[0], 0, this.pos[1]);
    const P = this.pos;
    this.anchors.stone = [P[0], hy + 0.095, P[1] - 0.02];   // top face of the stone
    this.anchors.strokeDir = [1, 0, 0];
    // leather face of the paddle strop (centre, top) and its long axis; oil pot surface
    const sa = 0.25, sx = -0.24 + Math.cos(sa) * 0.01, sz = 0.13 - Math.sin(sa) * 0.01;
    this.anchors.strop = [P[0] + sx, hy + 0.028, P[1] + sz];
    this.anchors.stropDir = [Math.cos(sa), 0, -Math.sin(sa)];
    this.anchors.oil = [P[0] + 0.33, hy + 0.085, P[1] + 0.1];
    g.userData.anchors = this.anchors;
    return g;
  },
};

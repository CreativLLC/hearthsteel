// Rune bench against the front wall: small stone-topped table with rune chisels, a little hammer,
// brass rune stencils, an open rune book and a candle. Anchors: work (stone top centre), candle flame.
import * as THREE from 'three';
import { hewnBeam } from '../arch/shapes.js';
import { kit, bb, lathe, tube, hoop } from '../props/shapes.js';
import { initPropMaterials, pm, worn } from '../props/prop-materials.js';
import { hammer, chisel } from '../props/tools.js';
import { makeRng } from '../../core/rng.js';

const L = 1.2, D = 0.62, H = 0.86; // front edge faces -Z (into the room)

// Rune glyph: a few straight strokes on a small plate (as thin dark or glowing bars).
export function runeStrokes(k, rng, mat, size = 0.07, y = 0) {
  const pts = [[0, -1], [0, 1], [-0.6, 0.4], [0.6, -0.2], [-0.5, -0.6], [0.55, 0.7]];
  const n = 3 + Math.floor(rng() * 2);
  k.add(bb(0.008, 0.003, size * 1.8, { r: 0.001 }), mat, { pos: [0, y, 0] });
  for (let i = 0; i < n; i++) {
    const a = pts[Math.floor(rng() * pts.length)], b = pts[Math.floor(rng() * pts.length)];
    const ax = a[0] * size, az = a[1] * size, bx = b[0] * size * 0.3, bz = b[1] * size * 0.3;
    const len = Math.hypot(bx - ax, bz - az); if (len < 0.01) continue;
    k.add(bb(0.007, 0.003, len, { r: 0.001 }), mat, { pos: [(ax + bx) / 2, y, (az + bz) / 2], rot: [0, Math.atan2(bx - ax, bz - az), 0] });
  }
}

export default {
  id: 'rune-bench',
  label: 'Rune Bench',
  pos: [-1.6, 4.1],
  labelY: 1.5,
  useRadius: 1.4,
  view: { pos: [-1.6, 1.55, 3.2], target: [-1.6, 0.86, 4.12], fov: 55 },
  anchors: {},
  setGlow: null,
  build({ mats }) {
    initPropMaterials();
    const rng = makeRng(2718);
    const g = new THREE.Group(); g.name = 'rune-bench';
    const T = worn(mats.timber, 'wood', { lift: 1.2 });
    const k = kit();
    const glass = new THREE.MeshStandardMaterial({ color: 0x9ab0b8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.45, name: 'loupeGlass' });
    const tm = { iron: pm.ironTool, wood: pm.woodLight };
    // legs + frame
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(hewnBeam(H - 0.1, 0.09, 0.09, { rng, axis: 'y' }), T, { pos: [sx * (L / 2 - 0.08), (H - 0.1) / 2, sz * (D / 2 - 0.08)] });
    for (const sz of [-1, 1]) k.add(hewnBeam(L - 0.1, 0.1, 0.06, { rng, axis: 'x' }), T, { pos: [0, H - 0.13, sz * (D / 2 - 0.07)] });
    for (const sz of [-1, 1]) k.add(hewnBeam(L - 0.2, 0.06, 0.05, { rng, axis: 'x' }), T, { pos: [0, 0.16, sz * (D / 2 - 0.08)] });
    // dark stone slab top
    const SLAB = worn(pm.stoneTop, 'stone', { lift: 0.42 });
    k.add(bb(L + 0.04, 0.1, D + 0.04, { r: 0.022, step: 0.08, deform: (p) => { p.y += Math.sin(p.x * 9 + p.z * 7) * 0.002; } }), SLAB, { pos: [0, H - 0.05, 0] });
    // tools: two rune chisels, a little hammer
    k.at({ pos: [0.28, H + 0.012, -0.12], rot: [0, 0.3, Math.PI / 2] }, (kk) => chisel(kk, { kind: 'chisel', len: 0.17 }, tm));
    k.at({ pos: [0.3, H + 0.012, -0.03], rot: [0, -0.2, Math.PI / 2] }, (kk) => chisel(kk, { kind: 'punch', len: 0.15 }, tm));
    k.at({ pos: [-0.3, H + 0.014, -0.14], rot: [Math.PI / 2, 0, 0.5] }, (kk) => hammer(kk, { kind: 'ball', len: 0.2 }, tm));
    // rack of fine chisels standing in a drilled block at the back
    k.add(bb(0.36, 0.06, 0.07, { r: 0.008, grain: 'x' }), T, { pos: [-0.12, H + 0.03, D / 2 - 0.08] });
    for (let i = 0; i < 7; i++) {
      const x = -0.27 + i * 0.05;
      k.at({ pos: [x, H + 0.04, D / 2 - 0.08], rot: [0.12 * (rng() - 0.5), 0, 0.1 * (rng() - 0.5)] }, (kk) => chisel(kk, { kind: i % 3 === 0 ? 'punch' : 'chisel', len: 0.12 + rng() * 0.05 }, tm));
    }
    // brass loupe on a little stand
    k.at({ pos: [0.18, H, -0.2], rot: [0, 0.4, 0] }, (kk) => {
      kk.add(lathe([[0.001, 0], [0.022, 0], [0.02, 0.008], [0.006, 0.01], [0.001, 0.01]], 14), pm.brass);
      kk.add(new THREE.CylinderGeometry(0.003, 0.003, 0.08, 6), pm.brass, { pos: [0, 0.045, 0] });
      kk.add(hoop(0.026, 0.014, 0.004, 22).rotateX(Math.PI / 2), pm.brass, { pos: [0, 0.105, 0], rot: [-0.5, 0, 0] });
      kk.add(new THREE.CylinderGeometry(0.026, 0.026, 0.004, 20).rotateX(Math.PI / 2), pm.lanternGlass ? glass : glass, { pos: [0, 0.105, 0], rot: [-0.5, 0, 0] });
    });
    // stencils: brass plates with rune strokes, one leaning on the wall
    for (let i = 0; i < 3; i++) {
      const px = -0.42 + i * 0.13, pz = 0.12 + (i % 2) * 0.03;
      k.at({ pos: [px, H + 0.004, pz], rot: [0, (rng() - 0.5) * 0.4, 0] }, (kk) => {
        kk.add(bb(0.11, 0.004, 0.11, { r: 0.002 }), pm.brass);
        runeStrokes(kk, rng, pm.ink, 0.035, 0.003);
      });
    }
    k.at({ pos: [0.05, H + 0.12, D / 2 - 0.05], rot: [-0.25, 0, 0] }, (kk) => {
      kk.add(bb(0.18, 0.2, 0.006, { r: 0.003 }), pm.brass);
      kk.at({ rot: [Math.PI / 2, 0, 0], pos: [0, 0, -0.004] }, (k3) => runeStrokes(k3, rng, pm.ink, 0.06, 0));
    });
    // open rune book
    k.at({ pos: [0.36, H + 0.01, 0.15], rot: [0, -0.35, 0] }, (kk) => {
      for (const s of [-1, 1]) {
        kk.add(bb(0.15, 0.012, 0.2, { r: 0.004 }), pm.book, { pos: [s * 0.076, 0, 0], rot: [0, 0, s * 0.06] });
        kk.add(bb(0.14, 0.02, 0.19, { r: 0.004, step: 0.03, deform: (p) => { p.y += (1 - Math.abs(p.x) / 0.07) * 0.006; } }), pm.parchment, { pos: [s * 0.072, 0.014, 0], rot: [0, 0, s * 0.08] });
      }
    });
    // candle on an iron dish, with wax drips
    const cx = -0.45, cz = 0.18;
    k.add(lathe([[0.001, 0], [0.06, 0], [0.065, 0.012], [0.055, 0.01], [0.001, 0.008]], 16), mats.ironDark, { pos: [cx, H, cz] });
    k.add(lathe([[0.001, 0], [0.024, 0], [0.024, 0.08], [0.021, 0.09], [0.012, 0.094], [0.001, 0.09]], 12), pm.wax, { pos: [cx, H + 0.01, cz] });
    for (let i = 0; i < 4; i++) { const a = i * 1.7; k.add(new THREE.CapsuleGeometry(0.004, 0.03 + i * 0.008, 3, 5), pm.wax, { pos: [cx + Math.cos(a) * 0.024, H + 0.07 - i * 0.008, cz + Math.sin(a) * 0.024] }); }
    k.add(new THREE.CylinderGeometry(0.0015, 0.0015, 0.012, 4), pm.ink, { pos: [cx, H + 0.106, cz] });
    k.add(lathe([[0.001, 0.004], [0.05, 0.004], [0.056, 0.0], [0.001, 0.0]], 18).scale(1.25, 1, 0.9), pm.wax, { pos: [cx + 0.02, H + 0.01, cz + 0.015] }); // wax pool spilling over the dish
    g.add(k.build('rune-bench'));
    // carved rune circle in the slab (can glow: setGlow 0..1)
    const glowM = new THREE.MeshStandardMaterial({ color: 0x0c0c12, roughness: 0.6, emissive: new THREE.Color(0.35, 0.7, 1.0), emissiveIntensity: 0.18, name: 'runeCircle' });
    const kr = kit();
    kr.add(new THREE.RingGeometry(0.115, 0.125, 64).rotateX(-Math.PI / 2), glowM);
    kr.add(new THREE.RingGeometry(0.072, 0.078, 48).rotateX(-Math.PI / 2), glowM);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      kr.at({ pos: [Math.cos(a) * 0.097, 0, Math.sin(a) * 0.097], rot: [0, -a, 0] }, (kk) => runeStrokes(kk, rng, glowM, 0.012, 0));
    }
    const circle = kr.build('rune-circle');
    circle.position.set(-0.02, H + 0.0015, -0.06);
    circle.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    g.add(circle);
    this.setGlow = (v) => { glowM.emissiveIntensity = 0.18 + 3.5 * Math.max(0, Math.min(1, v)); };
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6).scale(1, 2.4, 1), pm.flame);
    flame.position.set(cx, H + 0.128, cz); flame.name = 'rune-candle-flame';
    g.add(flame);

    g.position.set(this.pos[0], 0, this.pos[1]);
    const P = this.pos;
    Object.assign(this.anchors, {
      work: [P[0], H + 0.03, P[1] - 0.05],
      circle: [P[0] - 0.02, H + 0.002, P[1] - 0.06],
      candle: [P[0] + cx, H + 0.128, P[1] + cz],
    });
    g.userData.anchors = this.anchors;
    g.userData.setGlow = this.setGlow;
    return g;
  },
};

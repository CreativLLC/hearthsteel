// Straw training dummy in the fenced yard: post on a braced cross-foot, crossbar arms, bound straw
// body, sackcloth head, old kettle helm, snow on the shoulders. hit(strength 0..1, dirX, dirZ)
// sets off a damped wobble. Anchors: chest (strike point), head.
import * as THREE from 'three';
import { hewnBeam } from '../arch/shapes.js';
import { kit, bb, lathe, hoop, noise3 } from '../props/shapes.js';
import { initPropMaterials, pm, worn } from '../props/prop-materials.js';
import { YARD } from '../layout.js';
import { makeRng } from '../../core/rng.js';

const PIV = 0.32; // wobble pivot height (top of the foot braces)

function strawBundle(R, Hh, seed, { taper = 0.85 } = {}) {
  const prof = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; prof.push([R * (taper + (1 - taper) * Math.sin(Math.PI * t)) * (t === 0 || t === 1 ? 0.75 : 1), t * Hh]); }
  prof.unshift([0.001, 0]); prof.push([0.001, Hh]);
  const g = lathe(prof, 22);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const a = Math.atan2(z, x);
    const k = 1 + noise3(Math.cos(a) * 3 + seed, y * 4, Math.sin(a) * 3) * 0.08 + Math.sin(a * 23) * 0.015;
    P.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
}
// Sackcloth torso: shoulders wider than the waist, flattened front to back, pillowing between the
// rope bindings (pinched at bY), raised stitched side seams (angle 0 and PI).
function sackTorso(Hh, bY, seed) {
  const prof = [[0.001, 0]];
  const N = 24;
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = t * Hh;
    let r = 0.15 + 0.1 * Math.pow(Math.sin(Math.min(1, t / 0.85) * Math.PI / 2), 1.6);
    if (t > 0.86) r *= Math.cos((t - 0.86) / 0.14 * Math.PI / 2) * 0.62 + 0.38;
    if (t < 0.06) r *= 0.8 + 0.2 * t / 0.06;
    let pinch = 1;
    for (const b of bY) pinch = Math.min(pinch, 0.9 + 0.1 * Math.min(1, Math.abs(y - b) / 0.07));
    prof.push([r * pinch * (1 + 0.035 * Math.sin(Math.PI * ((y % 0.24) / 0.24))), y]);
  }
  prof.push([0.001, Hh]);
  const g = lathe(prof, 36);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const a = Math.atan2(z, x);
    const seam = Math.pow(Math.abs(Math.cos(a)), 40) * 0.012;
    const k = 1 + noise3(Math.cos(a) * 2.5 + seed, y * 5, Math.sin(a) * 2.5) * 0.07 + seam / Math.max(0.05, Math.hypot(x, z));
    P.setXYZ(i, x * k, y, z * k * 0.74);
  }
  g.computeVertexNormals();
  return g;
}
// Straw tuft: thin stalks fanning out of a point along +Y within a cone.
function strawTuft(rng, n = 22, len = 0.09, spread = 0.7) {
  const geos = [];
  for (let i = 0; i < n; i++) {
    const L = len * (0.5 + rng() * 0.8);
    const c = new THREE.CylinderGeometry(0.0015, 0.0025, L, 3, 1).toNonIndexed();
    c.translate(0, L / 2, 0);
    c.rotateZ((rng() - 0.5) * spread * 2); c.rotateY(rng() * Math.PI * 2);
    c.translate((rng() - 0.5) * 0.02, 0, (rng() - 0.5) * 0.02);
    geos.push(c);
  }
  return mergeGeos(geos);
}
function mergeGeos(geos) {
  const n = geos.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3); let o = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}
function snowCap(rx, rz, h) {
  const g = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  g.scale(rx, h, rz);
  return g;
}

export default {
  id: 'test-dummy',
  label: 'Test Dummy',
  pos: [YARD.dummy[0], YARD.dummy[2]],
  labelY: 2.1,
  useRadius: 2.0,
  view: { pos: [10.39, 1.4, 3.21], target: [7.42, 1.02, 2.01], fov: 44 }, // look B: = minigames/test.js yardView(dummy): across the swing, forge door behind
  anchors: {},
  hit: null,
  build({ mats, addSystem }) {
    initPropMaterials();
    const rng = makeRng(1111);
    const g = new THREE.Group(); g.name = 'test-dummy';
    const T = mats.timberOut || mats.timber;
    // fixed base: cross feet + braces + snow drifts
    const kb = kit();
    kb.add(hewnBeam(1.1, 0.1, 0.09, { rng, axis: 'x' }), T, { pos: [0, 0.045, 0] });
    kb.add(hewnBeam(1.1, 0.1, 0.09, { rng, axis: 'z' }), T, { pos: [0, 0.135, 0] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      kb.add(hewnBeam(0.5, 0.06, 0.06, { rng, axis: 'y' }), T, { pos: [Math.cos(a) * 0.17, 0.25, Math.sin(a) * 0.17], rot: [Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75] });
    }
    kb.add(bb(0.16, 0.14, 0.16, { r: 0.02 }), T, { pos: [0, 0.22, 0] });
    for (const [x, z, s] of [[0.42, 0.05, 1], [-0.1, 0.4, 0.8], [-0.35, -0.2, 0.9]]) kb.add(snowCap(0.18 * s, 0.12 * s, 0.05 * s), pm.snowCap, { pos: [x, 0.0, z] });
    kb.add(snowCap(0.05, 0.05, 0.02), pm.snowCap, { pos: [0.5, 0.09, 0] });
    kb.add(snowCap(0.05, 0.05, 0.02), pm.snowCap, { pos: [0, 0.18, 0.5] });
    g.add(kb.build('dummy-base'));

    // wobbling upper part
    const up = new THREE.Group(); up.name = 'dummy-upper'; up.position.y = PIV;
    const k = kit();
    const y0 = -PIV;
    k.add(hewnBeam(1.55, 0.08, 0.08, { rng, axis: 'y' }), T, { pos: [0, y0 + 0.2 + 0.775, 0] });
    k.add(hewnBeam(1.15, 0.07, 0.07, { rng, axis: 'x' }), T, { pos: [0, y0 + 1.42, 0] });
    // sackcloth torso, rope bindings, straw-stuffed arms on the crossbar
    const TB = 0.86, TH = 0.74, BIND = [0.1, 0.34, 0.58];
    const SACK = worn(pm.burlap, 'wood', { lift: 1.9 }); SACK.color.set(0x8c7c62); SACK.map = null; // the burlap albedo is too orange for weathered sackcloth; keep its weave normals
    k.add(sackTorso(TH, BIND, 3), SACK, { pos: [0, y0 + TB, 0] });
    const rAt = (y) => 0.15 + 0.1 * Math.pow(Math.sin(Math.min(1, y / TH / 0.85) * Math.PI / 2), 1.6);
    for (const b of BIND) k.add(hoop(rAt(b) * 0.9, 0.022, 0.011, 28), pm.rope, { pos: [0, y0 + TB + b, 0], scale: [1, 1, 0.76], rot: [(rng() - 0.5) * 0.08, 0, (rng() - 0.5) * 0.08] });
    // stitches across the side seams
    for (const sx of [-1, 1]) for (let y = 0.06; y < TH - 0.1; y += 0.045) {
      const t = y / TH, r = (0.15 + 0.1 * Math.pow(Math.sin(Math.min(1, t / 0.85) * Math.PI / 2), 1.6)) * 1.02 + 0.012;
      k.add(bb(0.008, 0.005, 0.03, { r: 0.002 }), pm.rope, { pos: [sx * r, y0 + TB + y, 0], rot: [0.5, 0, 0] });
    }
    for (const s of [-1, 1]) k.add(strawBundle(0.07, 0.36, 7 + s, { taper: 0.75 }).rotateZ(-s * Math.PI / 2), pm.straw, { pos: [s * 0.2, y0 + 1.42, 0] });
    for (const s of [-1, 1]) for (const x of [0.3, 0.48]) k.add(hoop(0.068, 0.022, 0.01, 12).rotateZ(Math.PI / 2), pm.rope, { pos: [s * x, y0 + 1.42, 0] });
    // straw poking out: arm ends, neck, two old cuts
    for (const s of [-1, 1]) k.add(strawTuft(rng, 26, 0.1, 0.5).rotateZ(-s * Math.PI / 2), pm.straw, { pos: [s * 0.55, y0 + 1.42, 0] });
    k.add(strawTuft(rng, 30, 0.07, 1.0), pm.straw, { pos: [0, y0 + TB + TH - 0.03, 0] });
    for (const [y, a, rz] of [[0.28, 0.5, 0.5], [0.47, -0.3, -0.6]]) {
      const r = 0.235;
      const px = Math.sin(a) * r, pz = Math.cos(a) * r * 0.74;
      k.add(bb(0.12, 0.012, 0.02, { r: 0.004 }), pm.ash, { pos: [px, y0 + TB + y, pz], rot: [0, a, rz] });
      k.add(strawTuft(rng, 14, 0.05, 0.6).rotateX(Math.PI / 2), pm.straw, { pos: [px, y0 + TB + y, pz - 0.005], rot: [0, a, 0] });
    }
    // sackcloth head tied at the neck
    const head = new THREE.SphereGeometry(0.14, 16, 12);
    const hp = head.attributes.position;
    for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i); const n = 1 + noise3(x * 12, y * 12, z * 12) * 0.06; hp.setXYZ(i, x * n, y * n * 1.1, z * n * 0.95); }
    head.computeVertexNormals();
    k.add(head, SACK, { pos: [0, y0 + 1.75, 0] });
    k.add(new THREE.ConeGeometry(0.08, 0.1, 10, 1, true), SACK, { pos: [0, y0 + 1.6, 0], rot: [Math.PI, 0, 0] });
    k.add(hoop(0.05, 0.022, 0.012, 12), pm.rope, { pos: [0, y0 + 1.6, 0] });
    // old kettle helm, slightly askew
    k.at({ pos: [0.01, y0 + 1.8, 0], rot: [0.12, 0, -0.18] }, (kk) => {
      const helm = lathe([[0.001, 0.13], [0.06, 0.125], [0.11, 0.09], [0.135, 0.03], [0.14, 0.0], [0.15, -0.005], [0.23, -0.03], [0.235, -0.045], [0.225, -0.04], [0.145, -0.02], [0.13, 0.0]], 28);
      { const hp2 = helm.attributes.position, dent = new THREE.Vector3(0.07, 0.09, 0.08).normalize();
        for (let i = 0; i < hp2.count; i++) { const v = new THREE.Vector3(hp2.getX(i), hp2.getY(i), hp2.getZ(i)); const d = v.clone().normalize().dot(dent); if (d > 0.9 && v.y > 0.02) v.multiplyScalar(1 - (d - 0.9) * 1.6); hp2.setXYZ(i, v.x, v.y, v.z); }
        helm.computeVertexNormals(); }
      kk.add(helm, worn(mats.ironDark, 'iron'));
      kk.add(hoop(0.141, 0.02, 0.006, 22), mats.iron, { pos: [0, 0.01, 0] });
      kk.add(snowCap(0.09, 0.09, 0.035), pm.snowCap, { pos: [0, 0.12, 0] });
      kk.add(snowCap(0.05, 0.07, 0.015), pm.snowCap, { pos: [0.17, -0.03, 0.04] });
    });
    // snow on the shoulders and arms
    for (const s of [-1, 1]) {
      k.add(snowCap(0.12, 0.09, 0.04), pm.snowCap, { pos: [s * 0.13, y0 + 1.555, 0] });
      k.add(snowCap(0.14, 0.06, 0.03), pm.snowCap, { pos: [s * 0.4, y0 + 1.48, 0] });
    }
    up.add(k.build('dummy-upper'));
    g.add(up);

    // damped wobble
    const st = { ax: 0, az: 0, vx: 0, vz: 0 };
    this.hit = (strength = 1, dirX = 1, dirZ = 0) => {
      const l = Math.hypot(dirX, dirZ) || 1;
      st.vz -= (dirX / l) * strength * 1.6; st.vx += (dirZ / l) * strength * 1.6;
    };
    addSystem('dummy-wobble', (dt) => {
      if (!dt) return;
      const kS = 60, c = 3.2;
      st.vx += (-kS * st.ax - c * st.vx) * dt; st.vz += (-kS * st.az - c * st.vz) * dt;
      st.ax += st.vx * dt; st.az += st.vz * dt;
      up.rotation.set(st.ax, 0, st.az);
    }, 300);

    g.position.set(this.pos[0], 0, this.pos[1]);
    g.rotation.y = -0.2; // look B: faces the client (who now stands on its +z side) and the yard camera three-quarter
    const P = this.pos;
    Object.assign(this.anchors, { chest: [P[0], 1.2, P[1]], head: [P[0], 1.82, P[1]] });
    g.userData.anchors = this.anchors;
    g.userData.hit = this.hit;
    return g;
  },
};

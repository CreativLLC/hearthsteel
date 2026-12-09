// Grindstone: a big thick sandstone wheel (0.9 m across) on a square iron axle held by wedges, in a
// heavy pegged timber trestle; crank on the room side; a water trough under the wheel wets its rim.
// setSpin(angle) turns the wheel + crank. Anchors: contact (top of the rim), axle, axis, radius, crank.
import * as THREE from 'three';
import { hewnBeam } from '../arch/shapes.js';
import { kit, bb, lathe, rivet } from '../props/shapes.js';
import { initPropMaterials, pm, worn } from '../props/prop-materials.js';
import { makeRng } from '../../core/rng.js';

const R = 0.45, TH = 0.16, AY = 0.8; // wheel radius, thickness, axle height
const SIDE = 0.24;                     // trestle sides at local x = +-SIDE (axle along local X)

// Neutral grey-buff sandstone: concentric wear rings on the faces, a darker wet band at the rim,
// pits on the rim. Object-space so the pattern turns with the wheel.
function wheelMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x4e4b46, roughness: 0.95, metalness: 0 });
  if (pm.sandstone.normalMap) { m.normalMap = pm.sandstone.normalMap; m.normalScale.set(1.4, 1.4); }
  m.name = 'grindWheel';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGwP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGwP = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGwP;
        float gw_h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float gw_n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(gw_h(i),gw_h(i+vec3(1,0,0)),f.x), mix(gw_h(i+vec3(0,1,0)),gw_h(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(gw_h(i+vec3(0,0,1)),gw_h(i+vec3(1,0,1)),f.x), mix(gw_h(i+vec3(0,1,1)),gw_h(i+vec3(1,1,1)),f.x),f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float r = length(vGwP.yz);
          float face = step(abs(vGwP.x), ${(TH / 2 - 0.004).toFixed(4)}) < 0.5 ? 1.0 : 0.0;
          float n = gw_n(vGwP * 14.0) * 0.6 + gw_n(vGwP * 55.0) * 0.4;
          // sandstone bedding: wavy strata across the wheel (not turned rings), coarse grain, pits
          float bed = vGwP.y * 46.0 + vGwP.z * 12.0 + gw_n(vGwP * 7.0) * 5.0;
          float strata = 0.5 + 0.5 * sin(bed) * sin(bed * 0.37 + 1.3);
          float grain = gw_n(vGwP * 160.0);
          float tone = (0.78 + 0.45 * (n - 0.5) + 0.3 * (grain - 0.5)) * (1.0 - 0.5 * smoothstep(0.5, 0.85, strata)) * (1.0 + 0.25 * smoothstep(0.3, 0.05, strata));
          float wet = smoothstep(${(R - 0.07).toFixed(3)}, ${(R - 0.015).toFixed(3)}, r);
          float pit = smoothstep(0.64, 0.8, gw_n(vGwP * 70.0)) * (1.0 - 0.5 * face);
          // chipped worn rim: dark bites along the face edge
          float rimE = face * smoothstep(${(R - 0.035).toFixed(3)}, ${(R - 0.005).toFixed(3)}, r);
          float chip = rimE * smoothstep(0.55, 0.7, gw_n(vec3(atan(vGwP.y, vGwP.z) * 9.0, r * 30.0, 2.0)));
          // rust stain bleeding from the iron axle
          float rust = face * (1.0 - smoothstep(0.08, 0.2 + 0.05 * n, r));
          diffuseColor.rgb *= tone * mix(1.0, 0.5, wet) * (1.0 - 0.55 * pit) * (1.0 - 0.6 * chip);
          diffuseColor.rgb *= vec3(0.94, 0.95, 1.0); // cool grey-buff, not cream
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.09, 0.04), rust * 0.6);
          gwWet = wet;
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.8, gwWet);')
      .replace('void main() {', 'float gwWet = 0.0;\nvoid main() {');
  };
  return m;
}

export default {
  id: 'grindstone',
  label: 'Grindstone',
  pos: [-2.3, 0.6],   // out on the floor, left foreground of the workshop shot (face toward the room); round 6: moved left so the anvil-grindstone path is 1.3 m+
  labelY: 1.35,
  useRadius: 1.4,
  view: { pos: [-1.3, 1.5, 1.35], target: [-2.3, 0.85, 0.55], fov: 55 },
  anchors: {},
  setSpin: null,
  build({ mats }) {
    initPropMaterials();
    const rng = makeRng(31);
    const g = new THREE.Group(); g.name = 'grindstone';
    const T = worn(mats.timber, 'wood', { lift: 1.25 }), IR = worn(mats.ironDark, 'iron'), PEG = pm.woodLight;
    const k = kit();
    // trestle sides: two splayed legs, cap beam under the bearing, sill, mid rail; pegged joints
    for (const sx of [-1, 1]) {
      const x = sx * SIDE;
      for (const sz of [-1, 1]) {
        const dz = 0.4, len = Math.hypot(dz, AY - 0.02);
        k.add(hewnBeam(len, 0.11, 0.1, { rng, axis: 'y' }), T, { pos: [x, (AY - 0.06) / 2 + 0.02, sz * dz / 2], rot: [-sz * Math.atan2(dz, AY - 0.02), 0, 0] });
      }
      k.add(hewnBeam(1.2, 0.12, 0.11, { rng, axis: 'z' }), T, { pos: [x, 0.055, 0] });           // sill
      k.add(hewnBeam(0.56, 0.08, 0.08, { rng, axis: 'z' }), T, { pos: [x, 0.42, 0] });           // mid rail
      k.add(bb(0.15, 0.13, 0.24, { r: 0.02, grain: 'z' }), T, { pos: [x, AY - 0.075, 0] });      // bearing block
      k.add(bb(0.16, 0.025, 0.07, { r: 0.005 }), IR, { pos: [x, AY + 0.01, 0] });                // bearing strap
      for (const z of [-0.1, 0.1]) k.add(rivet(0.011), mats.iron, { pos: [x, AY + 0.024, z * 0.5] });
      for (const [y, z] of [[0.42, 0.13], [0.42, -0.13], [0.055, 0.4], [0.055, -0.4], [AY - 0.07, 0.09], [AY - 0.07, -0.09]])
        k.add(new THREE.CylinderGeometry(0.014, 0.014, 0.135, 7).rotateZ(Math.PI / 2), PEG, { pos: [x, y, z] });
    }
    // spreaders between the sides (along X), pegged through
    for (const z of [-0.55, 0.55]) {
      k.add(hewnBeam(SIDE * 2 + 0.26, 0.1, 0.1, { rng, axis: 'x' }), T, { pos: [0, 0.14, z] });
      for (const s of [-1, 1]) k.add(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 7), PEG, { pos: [s * SIDE, 0.14, z] });
    }
    // water trough under the wheel (wheel dips into it)
    const tw = 0.32, tl = 0.98, ty = 0.1, th = 0.34;
    k.add(bb(tw, 0.03, tl, { r: 0.005 }), mats.plank, { pos: [0, ty, 0] });
    for (const s of [-1, 1]) {
      k.add(bb(0.035, th, tl, { r: 0.008, grain: 'z' }), worn(mats.plank, 'wood'), { pos: [s * (tw / 2 - 0.017), ty + th / 2, 0] });
      k.add(bb(tw, th, 0.035, { r: 0.008, grain: 'x' }), worn(mats.plank, 'wood'), { pos: [0, ty + th / 2, s * (tl / 2 - 0.017)] });
      k.add(bb(tw + 0.012, 0.03, 0.007, { r: 0.002 }), IR, { pos: [0, ty + th - 0.06, s * (tl / 2 + 0.003)] });
      k.add(bb(0.007, 0.03, tl + 0.012, { r: 0.002 }), IR, { pos: [s * (tw / 2 + 0.003), ty + th - 0.06, 0] });
    }
    k.add(new THREE.PlaneGeometry(tw - 0.07, tl - 0.07).rotateX(-Math.PI / 2), pm.liquid, { pos: [0, ty + th - 0.05, 0] });
    g.add(k.build('grindstone-frame'));

    // spinning assembly: wheel, square axle + wedges, crank
    const spin = new THREE.Group(); spin.name = 'grindstone-wheel'; spin.position.set(0, AY, 0);
    const ks = kit();
    // profile: faces with shallow wear grooves, rounded rim
    const prof = [[0.035, -TH / 2]];
    for (let i = 1; i <= 8; i++) { const r = 0.035 + (R - 0.05) * i / 8; prof.push([r, -TH / 2 + (i % 2 ? 0.0025 : 0)]); }
    prof.push([R - 0.02, -TH / 2 + 0.006], [R - 0.004, -TH / 2 + 0.025], [R, -TH / 4], [R + 0.002, 0], [R, TH / 4], [R - 0.004, TH / 2 - 0.025], [R - 0.02, TH / 2 - 0.006]);
    for (let i = 8; i >= 1; i--) { const r = 0.035 + (R - 0.05) * i / 8; prof.push([r, TH / 2 - (i % 2 ? 0.0025 : 0)]); }
    prof.push([0.035, TH / 2]);
    const wheel = lathe(prof, 72); wheel.userData.uvM = false;
    // pitted, slightly uneven rim
    const Pw = wheel.attributes.position;
    for (let i = 0; i < Pw.count; i++) {
      const x = Pw.getX(i), y = Pw.getY(i), z = Pw.getZ(i), r = Math.hypot(x, z);
      if (r < R - 0.03) continue;
      const a = Math.atan2(z, x);
      const d = 0.004 * Math.sin(a * 7 + y * 40) + 0.003 * Math.sin(a * 23 + 1.3) + (Math.sin(a * 61 + y * 300) > 0.92 ? -0.005 : 0);
      Pw.setXYZ(i, x * (1 + d / r), y, z * (1 + d / r));
    }
    wheel.computeVertexNormals();
    wheel.rotateZ(Math.PI / 2); // axis along X
    ks.add(wheel, wheelMaterial());
    // square iron axle through the wheel, wedges driven in on both faces, iron hub washers
    ks.add(bb(SIDE * 2 + 0.36, 0.05, 0.05, { r: 0.005 }), IR);
    for (const s of [-1, 1]) {
      ks.add(bb(0.012, 0.15, 0.15, { r: 0.004 }), IR, { pos: [s * (TH / 2 + 0.006), 0, 0], rot: [Math.PI / 4, 0, 0] });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        ks.add(bb(0.05, 0.022, 0.07, { r: 0.004 }), T, { pos: [s * (TH / 2 + 0.03), Math.cos(a) * 0.048, Math.sin(a) * 0.048], rot: [a, 0, 0.12 * s] });
      }
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; ks.add(rivet(0.01), mats.iron, { pos: [s * (TH / 2 + 0.013), Math.cos(a) * 0.075, Math.sin(a) * 0.075], rot: [0, 0, -s * Math.PI / 2] }); }
    }
    // crank on +X (room side)
    const cx = SIDE + 0.17;
    ks.add(bb(0.03, 0.26, 0.05, { r: 0.008 }), IR, { pos: [cx, -0.11, 0] });
    ks.add(lathe([[0.02, 0], [0.026, 0.02], [0.025, 0.13], [0.02, 0.15]], 12), pm.woodLight, { pos: [cx + 0.01, -0.22, 0], rot: [0, 0, -Math.PI / 2] });
    spin.add(ks.build('grindstone-spin'));
    g.add(spin);

    this.setSpin = (a) => { spin.rotation.x = a; };
    this.setSpin(0.4);

    g.position.set(this.pos[0], 0, this.pos[1]);
    const P = this.pos;
    Object.assign(this.anchors, {
      contact: [P[0], AY + R, P[1] + 0.04],
      axle: [P[0], AY, P[1]], axis: [1, 0, 0], radius: R,
      crank: [P[0] + SIDE + 0.3, AY - 0.22, P[1]],
      // water in the trough beside the wheel (between the wheel face and the trough wall, room side): dip spot
      trough: [P[0] + 0.11, 0.39, P[1] + 0.3], troughSize: [0.06, 0.8],
      // where the wheel runs toward: +z at the top of the rim (setSpin angle increases)
      spinDir: 1,
    });
    g.userData.anchors = this.anchors;
    g.userData.setSpin = this.setSpin;
    return g;
  },
};

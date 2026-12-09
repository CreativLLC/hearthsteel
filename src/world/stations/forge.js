// Forge: arched stone hearth on the back wall. Raised hearth table with a coal bed (one `heat`
// uniform drives the glow), voussoir arch with keystone, deep firebox, chimney breast to the roof,
// soot, poker + shovel leaning on the left, tongs rack on the left pier, tuyere inlet on the right.
// Fire light: owned by lighting.js when it exposes setFireLevel(); otherwise a local fallback light.
// Exposes: setHeat(0..1.3), anchors { fire, chimney, coalTop, tuyere, mouth }.
import * as THREE from 'three';
import { roundedStone, voussoirArch, mergeStatic } from '../arch/shapes.js';
import { kit, rock, bb, mat4, noise3 } from '../props/shapes.js';
import { initPropMaterials, pm } from '../props/prop-materials.js';
import { tongs, poker, shovel } from '../props/tools.js';
import { createFire } from '../fx/fire.js';
import { createEmbers } from '../fx/embers.js';
import { noise1, makeRng } from '../../core/rng.js';
import { renderer } from '../../core/renderer.js';
import * as lighting from '../lighting.js';

export const FIRE_COLOR = new THREE.Color(1.0, 0.46, 0.16);

// Local layout (origin = station pos on the floor; back wall at z = -0.75).
const W = 2.3, HB = 0.8, ZF = 0.55, ZB = -0.75;      // hearth width, height, front, back
const PIT = { x: 0.72, z0: -0.62, z1: 0.36 };          // coal pit (half width, back, front)
const SPRING = 1.32, SPAN = 1.46, RISE = 0.52, RING = 0.32, ZA = -0.18, DA = 0.52; // arch

export default {
  id: 'forge',
  label: 'Forge',
  pos: [0.6, -2.75],
  labelY: 2.55,
  labelAt: [0.6, 2.02, -2.25], // just above the arch keystone
  useRadius: 1.7,
  view: { pos: [0.6, 1.45, -1.2], target: [0.6, 1.0, -2.8], fov: 55 },
  anchors: {},
  setHeat: null,
  build({ mats, addSystem, quality, events }) {
    initPropMaterials();
    const rng = makeRng(4242);
    const g = new THREE.Group(); g.name = 'forge';
    const stone = mats.stoneForge, sootM = pm.mortar;
    const k = kit();
    const S = (w, h, d, pos, opts = {}) => k.add(roundedStone(w, h, d, { rng, lump: 0.016, r: Math.min(w, h, d) * (0.26 + rng() * 0.1), ...opts }), stone, { pos });

    // ---- hearth base: coursed rounded blocks on front + sides, dark core behind ----
    k.add(bb(W - 0.06, HB - 0.02, ZF - ZB - 0.04, { r: 0.01 }), sootM, { pos: [0, HB / 2, (ZF + ZB) / 2 - 0.02] });
    const courses = [0.24, 0.26, 0.22];
    let y = 0;
    courses.forEach((ch, ci) => {
      // front
      let x = -W / 2 + (ci % 2 ? 0.0 : 0.0);
      const lens = [];
      let rem = W;
      while (rem > 0.2) { const l = Math.min(rem, (ci % 2 ? 0.34 : 0.42) + rng() * 0.16); lens.push(l); rem -= l; }
      lens[lens.length - 1] += rem;
      for (const l of lens) { S(l - 0.016, ch - 0.016, 0.24, [x + l / 2, y + ch / 2, ZF - 0.12 + (rng() - 0.5) * 0.012]); x += l; }
      // sides
      for (const sx of [-1, 1]) {
        let z = ZF - 0.24;
        while (z > ZB + 0.05) { const l = Math.min(z - ZB, 0.36 + rng() * 0.14); S(0.22, ch - 0.016, l - 0.016, [sx * (W / 2 - 0.11), y + ch / 2, z - l / 2]); z -= l; }
      }
      y += ch;
    });
    // capstones around the pit: front lip + sides, thick slabs overhanging slightly
    const capH = 0.1, capY = HB + capH / 2 - 0.01;
    { let x = -W / 2 - 0.03; const n = 4; for (let i = 0; i < n; i++) { const l = (W + 0.06) / n; S(l - 0.012, capH, ZF - PIT.z1 + 0.04, [x + l / 2, capY, (ZF + PIT.z1) / 2 + 0.02], { r: 0.03 }); x += l; } }
    for (const sx of [-1, 1]) {
      const wSide = W / 2 - PIT.x + 0.03;
      let z = PIT.z1; while (z > ZB + 0.05) { const l = Math.min(z - ZB, 0.4); S(wSide - 0.012, capH, l - 0.012, [sx * (PIT.x + wSide / 2 - 0.0), capY, z - l / 2], { r: 0.03 }); z -= l; }
    }
    // pit floor (ash), slightly below the cap
    k.add(bb(PIT.x * 2 + 0.02, 0.06, PIT.z1 - PIT.z0, { r: 0.01 }), pm.ash, { pos: [0, HB - 0.01, (PIT.z0 + PIT.z1) / 2] });

    // ---- firebox piers (cheeks) ----
    const pierW = W / 2 - SPAN / 2; // 0.38
    for (const sx of [-1, 1]) {
      let yy = HB + capH - 0.01;
      const hs = [0.2, 0.22];
      hs.forEach((h, i) => {
        S(pierW - 0.014, h - 0.014, 0.32, [sx * (SPAN / 2 + pierW / 2), yy + h / 2, ZA + DA / 2 - 0.16 + (i % 2) * 0.02]);
        S(pierW - 0.014, h - 0.014, DA - 0.3, [sx * (SPAN / 2 + pierW / 2), yy + h / 2, ZB + (DA - 0.3) / 2 + 0.02]);
        yy += h;
      });
    }
    // firebox back wall + inner vault (sooty)
    k.add(bb(SPAN + 0.1, SPRING + RISE - HB + 0.1, 0.12, { r: 0.01 }), pm.fireboxGlow, { pos: [0, (HB + SPRING + RISE) / 2, ZB + 0.06] });
    const vault = new THREE.CylinderGeometry(SPAN / 2 + 0.02, SPAN / 2 + 0.02, ZA + DA / 2 - ZB - 0.08, 20, 1, true, -Math.PI / 2, Math.PI);
    vault.rotateX(-Math.PI / 2); // upper half: the firebox ceiling, tucked behind the arch face
    vault.scale(1, RISE / (SPAN / 2) * 1.05, 1);
    const vm = pm.fireboxGlow.clone(); vm.side = THREE.BackSide; vm.onBeforeCompile = pm.fireboxGlow.onBeforeCompile; vm.customProgramCacheKey = () => 'fireboxGlowBack';
    k.add(vault, vm, { pos: [0, SPRING - 0.02, (ZA + DA / 2 + ZB) / 2 - 0.04] });
    // firebox side walls inside the piers
    for (const sx of [-1, 1]) k.add(bb(0.04, SPRING - HB + 0.1, ZA + DA / 2 - ZB, { r: 0.005 }), pm.fireboxGlow, { pos: [sx * (SPAN / 2 + 0.01), (HB + SPRING) / 2 + 0.05, (ZA + DA / 2 + ZB) / 2] });

    // ---- arch ----
    const arch = voussoirArch({ span: SPAN, rise: RISE, ring: RING, depth: DA, count: 11, rng });
    k.add(arch, stone, { pos: [0, SPRING, ZA] });
    const R = arch.userData.R, cy = arch.userData.cy;
    const extr = (yy) => { const h = yy - SPRING - cy; const RR = R + RING; return h < RR ? Math.sqrt(RR * RR - h * h) : 0; };

    // ---- chimney breast: big courses tapering and leaning back to the ceiling ----
    const TOP = 3.42, yb0 = SPRING - 0.05;
    // a massive near-vertical hood: flares out above the arch, then rises almost straight to the roof
    const breast = (yy) => { const t = Math.max(0, (yy - yb0) / (TOP - yb0)); const f = Math.min(1, t * 3.5); return { half: W / 2 + 0.06 + f * 0.16 - t * 0.08, zf: ZA + DA / 2 + 0.02 + f * 0.1 - t * 0.12 }; };
    let yy = yb0, ci = 0;
    while (yy < TOP - 0.05) {
      const ch = Math.min(0.24 + rng() * 0.06, TOP - yy);
      const { half, zf } = breast(yy + ch / 2);
      const depth = 0.42;
      let x = -half;
      const off = ci % 2 ? 0.2 : 0;
      let first = true;
      while (x < half - 0.05) {
        const l = Math.min(half - x, (first && off ? 0.26 : 0.44 + rng() * 0.16)); first = false;
        const cx = x + l / 2, yc = yy + ch / 2;
        const ex = extr(yc);
        if (!(Math.abs(cx) + l * 0.15 < ex)) S(l - 0.016, ch - 0.016, depth, [cx, yc, zf - depth / 2 + (rng() - 0.5) * 0.02], { lump: 0.014 });
        x += l;
      }
      // side return stones so the breast reads as a solid mass
      for (const sx of [-1, 1]) S(depth * 0.9, ch - 0.016, Math.max(0.1, zf - depth - ZB), [sx * (half - depth * 0.45), yy + ch / 2, (zf - depth + ZB) / 2], { lump: 0.012 });
      const coreZ0 = ZB, coreZ1 = yy < SPRING + RISE + 0.08 ? ZB + 0.1 : zf - depth + 0.02; // keep the firebox open under the vault
      if (coreZ1 > coreZ0) k.add(bb(half * 2 - 0.1, ch, coreZ1 - coreZ0, { r: 0 }), sootM, { pos: [0, yy + ch / 2, (coreZ0 + coreZ1) / 2] });
      yy += ch; ci++;
    }
    // corbel ledge where the breast starts (above the piers, both sides of the arch)
    for (const sx of [-1, 1]) {
      S(pierW + 0.12, 0.09, DA + 0.08, [sx * (SPAN / 2 + pierW / 2 + 0.04), SPRING - 0.06, ZA + 0.04], { r: 0.025 });
    }
    // filler behind arch spandrels (hidden gaps)
    k.add(bb(W - 0.05, SPRING + RISE + RING - HB, 0.1, { r: 0 }), sootM, { pos: [0, (HB + SPRING + RISE + RING) / 2 + 0.05, ZB + 0.05] });

    // iron hood band with rivets across the breast
    {
      const yBand = 2.45; const { half, zf } = breast(yBand);
      k.add(bb(half * 2 + 0.03, 0.08, 0.018, { r: 0.004 }), mats.ironDark, { pos: [0, yBand, zf + 0.012], rot: [-0.13, 0, 0] });
      for (let i = 0; i < 9; i++) k.add(new THREE.SphereGeometry(0.011, 8, 4), mats.ironDark, { pos: [-half + 0.08 + (i * (half * 2 - 0.16)) / 8, yBand, zf + 0.02] });
    }

    // ---- tools: poker + shovel leaning on the left, tongs rack on the left pier ----
    const tm = { iron: mats.iron, wood: mats.timber };
    k.at({ pos: [-W / 2 - 0.08, 0, ZF - 0.12], rot: [0.12, 0, 0.16] }, (kk) => poker(kk, { len: 1.05 }, tm));
    k.at({ pos: [-W / 2 - 0.12, 0, ZF - 0.34], rot: [0.05, 0.4, 0.2] }, (kk) => shovel(kk, { len: 1.0 }, tm));
    {
      const rx = -(SPAN / 2 + pierW / 2), rz = ZA + DA / 2 + 0.05, ry = 1.36;
      k.add(bb(0.36, 0.025, 0.025, { r: 0.004 }), mats.iron, { pos: [rx, ry, rz] });
      for (const s of [-1, 1]) k.add(bb(0.02, 0.02, 0.07, { r: 0.003 }), mats.iron, { pos: [rx + s * 0.16, ry, rz - 0.035] });
      [['flat', -0.11], ['wolf', 0.0], ['bolt', 0.11]].forEach(([jaw, dx], i) => {
        k.at({ pos: [rx + dx, ry - 0.4, rz + 0.025], rot: [0.05, 0, (i - 1) * 0.04] }, (kk) => tongs(kk, { jaw }, tm));
      });
    }
    // tuyere inlet on the right side (bellows pipe ends here)
    k.add(new THREE.CylinderGeometry(0.06, 0.07, 0.06, 14).rotateZ(Math.PI / 2), mats.ironDark, { pos: [W / 2 + 0.02, HB - 0.08, -0.15] });

    g.add(k.build('forge-stone'));

    // soot smudge above the arch
    const soot = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.5), pm.soot);
    soot.position.set(0, SPRING + RISE + 0.55, ZA + DA / 2 + 0.02 - 0.1);
    soot.rotation.x = -0.12;
    soot.renderOrder = 2;
    g.add(soot);

    // ---- coal bed: instanced lumps heaped in the pit and into the firebox ----
    const lumpGeo = rock(0.06, makeRng(9), { detail: 0, lump: 0.2, squash: [1, 0.8, 1], facet: false }); // low-poly: 380 lumps
    lumpGeo.computeVertexNormals();
    const N = 380;
    const coal = new THREE.InstancedMesh(lumpGeo, pm.coal, N);
    coal.name = 'forge-coal';
    const aHot = new Float32Array(N), aSeed = new Float32Array(N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
    const FC = [0, ZA - 0.02]; // fire centre (x, z)
    let n = 0;
    for (let i = 0; i < 2000 && n < N; i++) {
      const x = (rng() * 2 - 1) * (PIT.x - 0.03), z = PIT.z0 + 0.02 + rng() * (PIT.z1 - PIT.z0 + 0.02);
      const dx = (x - FC[0]) / 0.62, dz = (z - FC[1]) / 0.55;
      const d = Math.sqrt(dx * dx + dz * dz);
      const mound = Math.max(0, 1 - d * d * 0.8) * 0.2;
      const layer = rng();
      const yy2 = HB + 0.035 + layer * mound;
      const s = 0.65 + rng() * 0.75;
      e.set(rng() * 6, rng() * 6, rng() * 6); q.setFromEuler(e); sv.set(s, s * (0.7 + rng() * 0.3), s);
      m4.compose(pv.set(x, yy2, z), q, sv);
      coal.setMatrixAt(n, m4);
      aHot[n] = Math.max(0, Math.min(1.25, 1.15 - d * 0.85 + (rng() - 0.5) * 0.35 - (layer < 0.3 ? 0.0 : 0)));
      aSeed[n] = rng();
      n++;
    }
    coal.count = n;
    lumpGeo.setAttribute('aHot', new THREE.InstancedBufferAttribute(aHot, 1));
    lumpGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 1));
    coal.castShadow = false; coal.receiveShadow = true;
    g.add(coal);

    // ---- fire + embers (fx owned by D; placed at the fire origin) ----
    const fireY = HB + 0.1;
    const fire = createFire({ scale: 1, intensity: 1 });
    fire.position.set(FC[0], fireY, FC[1]);
    g.add(fire);
    const embers = createEmbers({ origin: [FC[0], fireY + 0.05, FC[1]], count: Math.round(140 * quality.get().particles), spread: 0.9, rise: 1.6, size: 15, color: [8, 2.2, 0.35] });
    g.add(embers);

    // ---- fire light: lighting.js owns it if it can; else a local fallback ----
    const P = this.pos;
    const worldFire = [P[0] + FC[0], fireY + 0.25, P[1] + FC[1]];
    let light = null, inner = null;
    const lightingOwnsFire = typeof lighting.setFireLevel === 'function';
    if (!lightingOwnsFire) {
      light = new THREE.SpotLight(FIRE_COLOR, 60, 0, 1.3, 0.85, 2);
      light.position.set(0, HB + 0.5, ZF + 0.07);
      light.target.position.set(0, -0.6, 4.0);
      g.add(light.target);
      light.shadow.bias = -0.002; light.shadow.normalBias = 0.02;
      light.shadow.camera.near = 0.1; light.shadow.camera.far = 14;
      g.add(light);
      inner = new THREE.PointLight(FIRE_COLOR, 1.5, 1.6, 2);
      inner.position.set(0, HB + 0.3, ZA);
      g.add(inner);
      const applyQ = () => {
        const qq = quality.get();
        light.castShadow = qq.shadows && qq.fireShadows;
        light.shadow.mapSize.set(qq.shadowMapSize, qq.shadowMapSize);
        light.shadow.map?.dispose(); light.shadow.map = null;
      };
      applyQ();
      events.on('quality:change', applyQ);
    }

    let heat = 0.8;
    const u = pm.coal.userData.u;
    this.setHeat = (h) => {
      heat = Math.max(0, Math.min(1.3, h));
      u.uHeat.value = heat;
      if (lightingOwnsFire) lighting.setFireLevel(heat);
    };
    this.setHeat(heat);
    const base0 = light ? light.intensity : 0;
    addSystem('forge-flicker', (dt, t) => {
      u.uTime.value = t;
      if (light) {
        const f = 0.82 + 0.12 * noise1(t * 7.0) + 0.08 * noise1(t * 17.0 + 3.1) - 0.05 * noise1(t * 2.1 + 9);
        light.intensity = base0 * f * (0.4 + 0.75 * heat);
        inner.intensity = 1.5 * f;
        light.position.x = (noise1(t * 4.0 + 5) - 0.5) * 0.06;
      }
      fire.userData.update(t);
      embers.userData.update(t, renderer.getPixelRatio());
    }, 300);

    g.position.set(P[0], 0, P[1]);
    g.userData.light = light;
    const top = 3.4;
    Object.assign(this.anchors, {
      fire: worldFire,                                          // flame origin (centre of the coal mound)
      coalTop: [P[0] + FC[0], HB + 0.17, P[1] + FC[1]],         // where a blade rests in the coals
      mouth: [P[0], HB + 0.35, P[1] + ZA + DA / 2],             // front of the arch opening
      chimney: [P[0], top - 0.05, P[1] + ZA - 0.15],            // chimney mouth (smoke goes up here)
      tuyere: [P[0] + W / 2 + 0.02, 0.72, P[1] - 0.15],    // bellows pipe inlet (right side)
      blade: { pos: [P[0] + FC[0] + 0.05, HB + 0.16, P[1] + FC[1] + 0.25], dir: [0, 0, 1] },
    });
    g.userData.anchors = this.anchors;
    g.userData.setHeat = this.setHeat;
    return g;
  },
};

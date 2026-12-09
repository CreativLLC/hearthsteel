// Material bench by the left wall: heavy table with three steel billets (common, fine, masterwork)
// and a velvet tray of magic ore (frost, fire, lightning). setHighlight(id | null) brightens one.
// Ids: 'common' | 'fine' | 'master' | 'frost' | 'fire' | 'lightning'. Anchors: items[id] (world).
import * as THREE from 'three';
import { hewnBeam } from '../arch/shapes.js';
import { kit, bb, rock, rivet } from '../props/shapes.js';
import { initPropMaterials, pm, worn } from '../props/prop-materials.js';
import { crate, sack } from '../props/dressing.js';
import { makeRng } from '../../core/rng.js';

const L = 1.6, D = 0.78, H = 0.88; // table runs along Z against the wall; front faces +X

function crystalCluster(rng, n = 6, size = 0.08) {
  const geos = [];
  for (let i = 0; i < n; i++) {
    const h = size * (0.7 + rng() * 0.8) * (i === 0 ? 1.4 : 1);
    const r = size * (0.3 + rng() * 0.14);
    const c = new THREE.CylinderGeometry(r * 0.85, r, h, 6, 1);
    const tip = new THREE.ConeGeometry(r * 0.85, h * 0.35, 6); tip.translate(0, h / 2 + h * 0.175, 0);
    const parts = [c, tip].map((x) => x.toNonIndexed());
    const rz = (rng() - 0.5) * 0.9 * (i === 0 ? 0.2 : 1), rx = (rng() - 0.5) * 0.9 * (i === 0 ? 0.2 : 1);
    const ox = (rng() - 0.5) * size * 0.4, oz = (rng() - 0.5) * size * 0.4;
    for (const p of parts) {
      p.translate(0, h / 2, 0);
      p.rotateZ(rz); p.rotateX(rx);
      p.translate(ox, 0, oz);
      geos.push(p);
    }
  }
  return geos;
}

export default {
  id: 'material-bench',
  label: 'Materials',
  pos: [-3.95, 2.5],
  labelY: 1.5,
  useRadius: 1.4,
  view: { pos: [-3.05, 1.55, 2.5], target: [-4.05, 0.88, 2.5], fov: 55 },
  anchors: {},
  setHighlight: null,
  build({ mats, addSystem }) {
    initPropMaterials();
    const rng = makeRng(3131);
    const g = new THREE.Group(); g.name = 'material-bench';
    const T = mats.timber;
    const k = kit();
    // table
    const topT = 0.1;
    for (let i = 0; i < 3; i++) k.add(bb(D / 3 - 0.006, topT, L, { r: 0.014, grain: 'z' }), mats.workbench || mats.plank, { pos: [-D / 2 + D / 6 + i * D / 3, H - topT / 2, 0] });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(hewnBeam(H - topT, 0.12, 0.12, { rng, axis: 'y' }), T, { pos: [sx * (D / 2 - 0.09), (H - topT) / 2, sz * (L / 2 - 0.12)] });
    for (const sx of [-1, 1]) k.add(hewnBeam(L - 0.3, 0.09, 0.06, { rng, axis: 'z' }), T, { pos: [sx * (D / 2 - 0.09), 0.18, 0] });
    k.add(bb(0.04, 0.14, L - 0.3, { r: 0.008, grain: 'z' }), T, { pos: [D / 2 - 0.05, H - topT - 0.07, 0] });
    // iron studs on the apron (like the ref)
    for (const z of [-0.45, 0.45]) { k.add(bb(0.01, 0.09, 0.09, { r: 0.003 }), mats.ironDark, { pos: [D / 2 - 0.025, H - topT - 0.07, z] }); k.add(rivet(0.014), mats.iron, { pos: [D / 2 - 0.018, H - topT - 0.07, z], rot: [0, 0, -Math.PI / 2] }); }
    // a red cloth draped over the back corner
    k.add(bb(0.24, 0.03, 0.26, { r: 0.012, step: 0.03, deform: (p) => { p.y += Math.sin(p.z * 30 + p.x * 12) * 0.006; } }), pm.redCloth, { pos: [-0.25, H + 0.016, -0.02], rot: [0, 0.2, 0] });
    // crate of ore and a sack under the table, ore lumps scattered on the floor by them
    const dm = { wood: T, woodLight: mats.plank, ironDark: mats.ironDark, burlap: pm.burlap, rope: pm.rope, coal: pm.charcoalLump };
    k.at({ pos: [0.0, 0, -0.35], rot: [0, 0.1, 0] }, (kk) => crate(kk, { rng, w: 0.5, h: 0.4, d: 0.42 }, dm));
    k.at({ pos: [0.05, 0, 0.3], rot: [0, 0.7, 0] }, (kk) => sack(kk, { rng, s: 0.9, open: true }, dm));
    for (let i = 0; i < 5; i++) k.add(rock(0.05, rng, { detail: 0 }), pm.charcoalLump, { pos: [-0.05 + rng() * 0.3, 0.41 + rng() * 0.02, -0.45 + rng() * 0.25] });
    g.add(k.build('material-bench'));

    // ---- leather cloth with the three billets and brass tier tags ----
    const kc = kit();
    kc.add(bb(0.56, 0.008, 0.78, { r: 0.004, step: 0.04, deform: (p) => { if (p.x > 0.22) p.y -= (p.x - 0.22) * (p.x - 0.22) * 6; p.y += Math.sin(p.z * 23 + p.x * 9) * 0.0025; } }), pm.hide, { pos: [0.06, H + 0.005, -0.3] });
    for (const [i, txt] of ['MASTERWORK', 'FINE', 'COMMON'].entries()) {
      const z = -0.56 + i * 0.25;
      kc.add(bb(0.04, 0.006, 0.15, { r: 0.002 }), pm.brass, { pos: [0.25, H + 0.012, z], rot: [0, 0, 0.12] });
      for (const dz of [-0.065, 0.065]) kc.add(rivet(0.004), pm.brass, { pos: [0.252, H + 0.016, z + dz] });
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.03), tagMaterial(txt));
      tag.position.set(0.252, H + 0.0158, z); tag.rotation.set(-Math.PI / 2, 0, Math.PI / 2); tag.rotateX(-0.12);
      g.add(tag);
    }
    g.add(kc.build('material-cloth'));

    const items = {};
    const billet = (id, base, z, kind) => {
      const geo = bb(0.23, 0.075, 0.105, { r: kind === 'common' ? 0.014 : 0.006, step: 0.012, deform: (p) => {
        const top = (p.y + 0.0375) / 0.075;                 // ingot: top narrower than the base
        p.z *= 1 - 0.14 * top; p.x *= 1 - 0.05 * top;
        if (kind === 'common') p.addScaledVector(p.clone().normalize(), (Math.sin(p.x * 90 + p.z * 60) * Math.sin(p.z * 130 + p.y * 70)) * 0.0025);
      } });
      geo.computeVertexNormals();
      const mat = worn(base, 'iron', { amount: kind === 'common' ? 0.6 : 1 }).clone();
      mat.onBeforeCompile = worn(base, 'iron', { amount: kind === 'common' ? 0.6 : 1 }).onBeforeCompile;
      mat.customProgramCacheKey = worn(base, 'iron', { amount: kind === 'common' ? 0.6 : 1 }).customProgramCacheKey;
      if (kind !== 'common') { mat.map = null; mat.roughnessMap = null; } // the iron albedo map is near-black; ground steel is bright
      mat.emissive = new THREE.Color(1.0, 0.65, 0.3); mat.emissiveIntensity = 0;
      const m = new THREE.Mesh(geo, mat);
      m.name = `billet-${id}`; m.castShadow = m.receiveShadow = true;
      m.position.set(0.04, H + 0.047, z); m.rotation.y = (rng() - 0.5) * 0.12;
      g.add(m); items[id] = m;
    };
    billet('common', pm.billet.common, -0.06, 'common');
    billet('fine', pm.billet.fine, -0.31, 'fine');
    billet('master', pm.billet.master, -0.56, 'master');

    // ---- iron-bound ore chest lined with cloth, lid open ----
    const cz = 0.42, cw = 0.36, cl = 0.6, ch = 0.17, wt = 0.022, cy = H;
    const kb = kit();
    const W = worn(mats.workbench, 'wood', { lift: 1.1 });
    kb.add(bb(cw, 0.02, cl, { r: 0.004 }), W, { pos: [0, cy + 0.01, 0] });
    for (const s of [-1, 1]) {
      kb.add(bb(wt, ch, cl, { r: 0.005, grain: 'z' }), W, { pos: [s * (cw / 2 - wt / 2), cy + ch / 2, 0] });
      kb.add(bb(cw - 2 * wt, ch, wt, { r: 0.005, grain: 'x' }), W, { pos: [0, cy + ch / 2, s * (cl / 2 - wt / 2)] });
    }
    // iron bands around the box, brass corner caps
    for (const z of [-cl / 2 + 0.06, cl / 2 - 0.06]) {
      for (const s of [-1, 1]) kb.add(bb(0.004, ch + 0.004, 0.03, { r: 0.0015 }), worn(mats.ironDark, 'iron'), { pos: [s * (cw / 2 + 0.002), cy + ch / 2, z] });
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) kb.add(bb(0.035, 0.035, 0.035, { r: 0.006 }), pm.brass, { pos: [sx * (cw / 2 - 0.012), cy + ch - 0.012, sz * (cl / 2 - 0.012)] });
    kb.add(bb(0.012, 0.05, 0.05, { r: 0.003 }), pm.brass, { pos: [cw / 2 + 0.006, cy + ch - 0.035, 0] }); // hasp
    // cloth lining + two dividers
    kb.add(bb(cw - 2 * wt - 0.004, 0.03, cl - 2 * wt - 0.004, { r: 0.012 }), pm.velvet, { pos: [0, cy + 0.035, 0] });
    for (const s of [-1, 1]) kb.add(bb(cw - 2 * wt, ch * 0.7, 0.012, { r: 0.004 }), pm.velvet, { pos: [0, cy + ch * 0.35 + 0.02, s * (cl - 2 * wt) / 6] });
    // lid, hinged at the back (-x), leaning open
    kb.at({ pos: [-cw / 2, cy + ch, 0], rot: [0, 0, 1.95] }, (kk) => {
      kk.add(bb(cw, 0.03, cl, { r: 0.006, grain: 'z' }), W, { pos: [cw / 2, 0.015, 0] });
      kk.add(bb(cw - 0.03, 0.01, cl - 0.03, { r: 0.004 }), pm.velvet, { pos: [cw / 2, -0.004, 0] });
      for (const z of [-cl / 2 + 0.06, cl / 2 - 0.06]) kk.add(bb(cw + 0.004, 0.004, 0.03, { r: 0.0015 }), worn(mats.ironDark, 'iron'), { pos: [cw / 2, 0.032, z] });
    });
    const chest = kb.build('ore-chest');
    chest.position.set(0.02, 0, cz);
    g.add(chest);

    // ---- magic ore: rough rock chunks with glowing crystal veins breaking through ----
    const ores = {};
    const arcs = [];
    ['frost', 'fire', 'lightning'].forEach((el, i) => {
      const r = makeRng(900 + i);
      const om = oreMats(el);
      const grp = new THREE.Group(); grp.name = `ore-${el}`;
      const rk = new THREE.Mesh(rock(0.075, r, { detail: 2, lump: 0.4, squash: [1.15, 0.72, 1] }), om.crust);
      rk.castShadow = true; grp.add(rk);
      const shards = mergeFlat(crystalCluster(r, el === 'fire' ? 3 : 5, el === 'fire' ? 0.06 : 0.075));
      const cm = new THREE.Mesh(shards, om.crystal); cm.position.set(0.012, 0.02, -0.01); cm.rotation.set(0.25, 0, -0.35); grp.add(cm);
      if (el !== 'fire') {
        const cm2 = new THREE.Mesh(mergeFlat(crystalCluster(r, 3, 0.05)), om.crystal); cm2.position.set(-0.04, 0.0, 0.035); cm2.rotation.set(-0.5, 0, 0.7); grp.add(cm2);
      }
      if (el === 'lightning') {
        const am = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.0, 3.4) });
        for (let a = 0; a < 3; a++) {
          const pts = []; const ang = a * 2.1, rr = 0.06;
          for (let j = 0; j <= 5; j++) { const t = j / 5; pts.push(new THREE.Vector3(Math.cos(ang + t * 1.4) * rr * (1 + 0.2 * r()), 0.03 + t * 0.09 + (r() - 0.5) * 0.02, Math.sin(ang + t * 1.4) * rr * (1 + 0.2 * r()))); }
          const arc = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 10, 0.0018, 3), am);
          arc.visible = false; grp.add(arc); arcs.push(arc);
        }
      }
      grp.position.set(0.02, cy + 0.07, cz + (i - 1) * (cl - 2 * wt) / 3);
      grp.rotation.y = r() * 6;
      g.add(grp); items[el] = grp; ores[el] = om;
    });
    // one shared cheap light for the ore glow (no shadows)
    const oreLight = new THREE.PointLight(0x9fb0ff, 0.4, 1.4, 2);
    oreLight.position.set(0.15, cy + 0.3, cz);
    g.add(oreLight);
    let arcT = 0;
    addSystem?.('ore-arcs', (dt) => {
      arcT -= dt;
      if (arcT > 0) return;
      arcT = 0.05 + Math.random() * 0.12;
      for (const a of arcs) { a.visible = Math.random() < 0.35; if (a.visible) a.rotation.y = Math.random() * 6; }
    });

    this.setHighlight = (id) => {
      for (const [k2, o] of Object.entries(items)) {
        const on = k2 === id;
        if (o.isMesh) o.material.emissiveIntensity = on ? 0.25 : 0;
        else ores[k2].u.uGlow.value = on ? 2.0 : 1.0;
        o.scale.setScalar(on ? 1.08 : 1);
      }
    };

    g.position.set(this.pos[0], 0, this.pos[1]);
    const P = this.pos;
    this.anchors.items = {};
    for (const [id, o] of Object.entries(items)) this.anchors.items[id] = [P[0] + o.position.x, o.position.y, P[1] + o.position.z];
    this.anchors.orderPin = [P[0] - D / 2 - 0.15, 1.55, P[1]];   // spot on the wall for the pinned order card
    g.userData.anchors = this.anchors;
    g.userData.setHighlight = this.setHighlight;
    return g;
  },
};

function mergeFlat(geos) {
  const n = geos.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}

const ORE = {
  frost: { crust: 0x5a6672, vein: [0.45, 0.8, 1.0], crystal: 0x8fd0ff, rime: 1 },
  fire: { crust: 0x1c1512, vein: [1.0, 0.36, 0.05], crystal: 0xff8a40, rime: 0 },
  lightning: { crust: 0x2e2c38, vein: [0.78, 0.62, 1.0], crystal: 0xc8b4ff, rime: 0 },
};
// Crust: dark rock with glowing veins (HDR emissive so bloom catches them); frost gets white rime on
// the upward faces. Crystals: bright, faceted, emissive. Both share uGlow (setHighlight).
function oreMats(el) {
  const c = ORE[el];
  const u = { uGlow: { value: 1 }, uVein: { value: new THREE.Color(...c.vein) } };
  const crust = new THREE.MeshStandardMaterial({ color: c.crust, roughness: 0.88, metalness: 0.05 });
  crust.name = `ore-crust-${el}`;
  crust.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOp; varying vec3 vOn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp = position; vOn = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uGlow; uniform vec3 uVein; varying vec3 vOp; varying vec3 vOn;
        float oh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float on3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(oh(i),oh(i+vec3(1,0,0)),f.x), mix(oh(i+vec3(0,1,0)),oh(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(oh(i+vec3(0,0,1)),oh(i+vec3(1,0,1)),f.x), mix(oh(i+vec3(0,1,1)),oh(i+vec3(1,1,1)),f.x),f.y), f.z); }
        float oVein;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float n = on3(vOp * 38.0) * 0.65 + on3(vOp * 90.0) * 0.35;
          oVein = 1.0 - smoothstep(0.0, 0.045, abs(n - 0.5));
          diffuseColor.rgb *= 0.75 + 0.5 * on3(vOp * 160.0);
          ${c.rime ? 'float rime = smoothstep(0.15, 0.7, normalize(vOn).y) * smoothstep(0.25, 0.45, on3(vOp * 60.0)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.93, 1.0), rime);' : ''}
        }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uVein * oVein * 2.6 * uGlow;');
  };
  crust.customProgramCacheKey = () => 'ore-crust-' + el;
  const crystal = new THREE.MeshStandardMaterial({ color: c.crystal, roughness: 0.12, metalness: 0.1, flatShading: true, emissive: new THREE.Color(...c.vein), emissiveIntensity: 0.75 });
  crystal.name = `ore-crystal-${el}`;
  crystal.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float ndv = abs(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance *= (0.5 + 1.6 * ndv * ndv) * uGlow; }`);
  };
  crystal.customProgramCacheKey = () => 'ore-crystal-' + el;
  return { crust, crystal, u };
}

function tagMaterial(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 118;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 118);
  g.addColorStop(0, '#e2b866'); g.addColorStop(0.5, '#b88a3c'); g.addColorStop(1, '#8a6228');
  x.fillStyle = g; x.fillRect(0, 0, 512, 118);
  x.strokeStyle = '#5a3c14'; x.lineWidth = 6; x.strokeRect(8, 8, 496, 102);
  x.fillStyle = '#2a1a08'; x.font = 'bold 58px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 256, 62);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, metalness: 0.7 });
}

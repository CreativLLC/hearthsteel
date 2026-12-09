// Hilt meshes built in code, parametric by part id (data: game/data/hilt.js): crossguard, grip core
// (wood), pommel, the leather wrap spiral, the free end of the strip and the peened tang end.
// Children of the workpiece mesh (local frame: x along the length from the tang end, y thickness with
// the centre plane at maxHt, z across), so they travel with the blade to the reveal and the test cut.
//   const hm = hiltModel(gw)            one per workpiece (gw._hilt)
//   hm.setParts({ guard, grip, pommel }) part objects (or ids) -> rebuild the meshes
//   hm.slide(kind, k)                   0 = off the tang end (to the left), 1 = seated (assembly anim)
//   hm.setWrap(turns, angle, liveTension)  turns [{ tension, q }], angle (rad wound so far)
//   hm.strip(worldPoint | null)         free end of the strip from the wrap head to a point (the hand)
//   hm.setPeen(k)                       0 = straight tang end .. 1 = fully mushroomed
//   hm.headWorld(out), hm.gripWorld(s, out), hm.nubWorld(out)   world points for hands and camera
//   hm.dims                             { tangLen, gripX0, gripX1, R, PL, gl, maxHt }
// Workpiece owner: take over gw.hilt = { guard, grip, pommel (ids), weight, bp, cost, wrap: { q, turns }, peen }.
import * as THREE from 'three';
import { bb, lathe } from '../../world/props/shapes.js';
import { texSet } from '../../world/materials.js';
import { initPropMaterials, pm } from '../../world/props/prop-materials.js';
import { section, TYPES } from '../../workpiece/shape.js';
import { HILT_PARTS, HILT_WEAPON } from '../../game/data/hilt.js';

const byId = (kind, id) => (typeof id === 'string' ? HILT_PARTS[kind].find((p) => p.id === id) : id);
let MATS = null;
// Real surface detail from the generated texture sets (public/textures, manifest): every hilt part gets
// box-projected meter UVs (boxUV, scaled by the material's userData.uvK so the detail suits a hand-sized
// part) and the set's normal + roughness maps; leather and wood also take the albedo.
//   leather: leather set (pores, creases), rough 0.55..0.9, no metal
//   wood:    planks set (grain), satin oiled 0.5..0.75
//   metals:  iron set normal + roughness only (hammer/file marks, worn high spots) under each metal's
//            colour: iron 0.3..0.6 rough, brass / gold polished 0.2..0.4, silver 0.15..0.3
function pbrStd({ set, albedo = false, color, roughness, metalness, normal = 0.6, uvK = 1, ...rest }) {
  const t = texSet(set);
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, normalMap: t.normalMap, roughnessMap: t.roughnessMap, normalScale: new THREE.Vector2(normal, normal), ...rest });
  if (albedo) m.map = t.map;
  m.userData.uvK = uvK;
  return m;
}
// final tune: hilt metals take a soft overhead studio box in their reflection (shared uniform; finished
// pieces 0.22 like the blade's uStudio, the reveal raises it) so guards and pommels read as bright shaped
// metal instead of reflecting the dark room as a brown slab.
export const HILT_STUDIO = { value: 0.22 };
function studioMetal(m) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHiltStudio = HILT_STUDIO;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHiltStudio;')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        { vec3 rW = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
          float box = smoothstep(0.0, 0.6, rW.y) * 0.85 + 0.12;
          reflectedLight.indirectSpecular += diffuseColor.rgb * box * uHiltStudio * 0.9 * (1.0 - 0.6 * roughnessFactor); }`);
  };
  m.customProgramCacheKey = () => 'hiltMetal';
  return m;
}
function mats() {
  if (MATS) return MATS;
  initPropMaterials();
  const wood = (c) => pbrStd({ set: 'planks', albedo: true, color: c, roughness: 0.85, metalness: 0, normal: 0.9, uvK: 3, name: 'hilt-wood' });
  const haftWood = (c) => pbrStd({ set: 'planks', albedo: true, color: c, roughness: 0.82, metalness: 0, normal: 0.7, uvK: 2, name: 'hilt-haft' });
  const lea = (c) => pbrStd({ set: 'leather', albedo: true, color: c, roughness: 1.15, metalness: 0, normal: 1.1, uvK: 3, vertexColors: true, side: THREE.DoubleSide, name: 'hilt-leather' });
  const metal = (c, roughness, normal, extra = {}) => studioMetal(pbrStd({ set: 'iron', color: c, roughness, metalness: 1, normal, uvK: 14, ...extra }));
  MATS = {
    metal: {
      iron: metal(0xa6acb4, 0.7, 0.35, { envMapIntensity: 1.5, name: 'hilt-iron' }),
      brass: metal(0xc8963e, 0.62, 0.22, { emissive: 0x1a0d02, name: 'hilt-brass' }),
      gold: metal(0xe0b050, 0.55, 0.2, { emissive: 0x201000, name: 'hilt-gold' }),
      silver: metal(0xbfd0ec, 0.4, 0.2, { name: 'hilt-silver' }),   // cool tint: the warm room in its reflection otherwise reads as copper
    },
    wood: { ash: wood(0xe0c098), oak: wood(0xa07850), walnut: wood(0x6a4630) },
    haft: { ash: haftWood(0xb89a72), oak: haftWood(0x8a6440), walnut: haftWood(0x5a3a24), hickory: haftWood(0xa47a4c) },
    leather: { brown: lea(0xc08458), dark: lea(0x8a5432), black: lea(0x544038) },
    gem: new THREE.MeshStandardMaterial({ color: 0x406a90, roughness: 0.1, metalness: 0.1, emissive: new THREE.Color(0.35, 0.7, 1.0), emissiveIntensity: 0.6, name: 'hilt-gem' }),
  };
  return MATS;
}

// box-projected UVs in meters x k from the local position (dominant normal axis picks the plane)
export function boxUV(geo, k = 1) {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const P = geo.attributes.position, N = geo.attributes.normal, uv = new Float32Array(P.count * 2);
  for (let i = 0; i < P.count; i++) {
    const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i));
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const [a, b] = ax >= ay && ax >= az ? [z, y] : ay >= az ? [x, z] : [x, y];
    uv[i * 2] = a * k; uv[i * 2 + 1] = b * k;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// haft lengths (m) for the axe and spear (stylized, a little short so they frame well)
export const HAFT = { axe: 0.62, spear: 0.98 };
const GEM = {};
function gemFor(el) {
  if (GEM[el]) return GEM[el];
  const c = { frost: [0.45, 0.8, 1.0], fire: [1.0, 0.35, 0.08], lightning: [0.75, 0.68, 1.0] }[el] || [0.45, 0.8, 1.0];
  GEM[el] = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(...c).multiplyScalar(0.5), roughness: 0.06, metalness: 0, transmission: 0, clearcoat: 1, emissive: new THREE.Color(...c), emissiveIntensity: 0.9, name: `hilt-gem-${el}` });
  return GEM[el];
}

export function hiltModel(gw) {
  const gemMat = () => gemFor(gw.element || gw.runes?.element || 'frost');
  if (gw._hilt) return gw._hilt;
  const v = gw.visual, st = v.shape, T = TYPES[st.type] || TYPES.dagger;
  const W = HILT_WEAPON[st.type] || HILT_WEAPON.dagger, sc = W.scale;
  const M = mats();
  const sec = {};
  let maxHt = 0; for (let i = 0; i <= 120; i++) { section(st, i / 120, sec); maxHt = Math.max(maxHt, sec.ht); }
  // hilt-local frame (group): x runs from the butt (0) to the guard / collar (tangLen), y = cy is the
  // centre plane. Swords: the workpiece frame shifted back by `ext` (a longer grip than the tang).
  // Axe: x runs up the haft (workpiece +z) through the eye. Spear: x runs along the shaft into the socket.
  const kind = T.axe ? 'axe' : T.leaf ? 'spear' : 'sword';
  const ext = st.type === 'longsword' ? 0.075 : st.type === 'dagger' ? 0.012 : 0;
  let tangLen = T.tang[0] + ext;
  let gt = 0.014 + 0.006 * sc, gd = 0.02 + 0.008 * sc, gl = 0.07 + 0.09 * sc;
  let R = 0.0115 + 0.003 * sc, PR = 0.017 + 0.009 * sc, PL = PR * 0.95;
  let gripX0 = PL + 0.004, gripX1 = tangLen - gt * 0.5;
  let H = 0, Rz = 0.92;
  const group = new THREE.Group(); group.name = 'hilt';
  if (kind === 'axe') {
    H = HAFT.axe; const eyeHH = T.tang[1], top = eyeHH + 0.01;
    R = 0.019; Rz = 0.72; PR = 0.024; PL = 0.024; gt = 0.018;
    tangLen = H - 0.01 - 2 * eyeHH - gt * 0.6;
    gripX0 = PL + 0.006; gripX1 = gripX0 + 0.2;
    group.rotation.y = -Math.PI / 2; group.position.set(T.tang[0] * 0.5, 0, top - H);
  } else if (kind === 'spear') {
    H = HAFT.spear; const sockL = T.tang[0];
    R = 0.0145; Rz = 1; PR = 0.017; PL = 0.065; gt = 0.013;
    tangLen = H - sockL * 0.85 + 0.004;
    gripX0 = H * 0.42; gripX1 = H * 0.42 + 0.22;
    group.position.set(sockL * 0.85 - H, 0, 0);
  } else group.position.set(-ext, 0, 0);
  const dims = { tangLen, gripX0, gripX1, R, PL, PR, gl, gt, maxHt, kind, H, ext };
  v.mesh.add(group);
  const parts = { guard: new THREE.Group(), grip: new THREE.Group(), pommel: new THREE.Group() };
  for (const g of Object.values(parts)) group.add(g);
  const cy = maxHt;
  let pick = {}, wrapMesh = null, stripMesh = null, nub = null, wrapLea = M.leather.brown, peenK = 0;
  const clear = (g) => { for (const c of [...g.children]) { c.geometry?.dispose(); g.remove(c); } };
  const add = (g, geo, mat) => { if (mat.normalMap) boxUV(geo, mat.userData.uvK || 1); const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };

  function buildGuard(p) {
    clear(parts.guard); if (!p) return;
    const mat = M.metal[p.look.metal] || M.metal.iron, style = p.look.style;
    if (kind !== 'sword') {
      // axe: a metal collar (langet band) under the head; spear: a binding ring at the socket mouth
      const r0 = R * (kind === 'axe' ? 1.12 : 1.22), L = kind === 'axe' ? 0.03 : 0.022;
      const prof = style === 'lobed' ? [[r0, -L / 2], [r0 * 1.18, -L * 0.3], [r0 * 1.05, 0], [r0 * 1.18, L * 0.3], [r0, L / 2]]
        : style === 'swept' ? [[r0, -L / 2], [r0 * 1.12, -L * 0.2], [r0 * 1.12, L * 0.2], [r0, L / 2]]
        : [[r0, -L / 2], [r0 * 1.08, -L * 0.35], [r0 * 1.08, L * 0.35], [r0, L / 2]];
      const g = lathe(prof, 20).rotateZ(-Math.PI / 2); g.scale(1, 1, kind === 'axe' ? Rz * 1.05 : 1);
      add(parts.guard, g, mat);
      if (kind === 'axe') for (const sgn of [-1, 1]) add(parts.guard, bb(0.07, 0.003, 0.011, { r: 0.001 }), mat).position.set(-0.03, sgn * R * 1.02, 0);   // langets
      parts.guard.position.set(tangLen, cy, 0);
      return;
    }
    const geo = bb(gt, gd, gl, { r: Math.min(gt, gd) * 0.3, step: gl / 16, deform: (q) => {
      const t = Math.min(1, Math.abs(q.z) / (gl / 2));
      if (style === 'swept') { q.x += t * t * 0.022 * sc; q.y *= 1 - 0.25 * t; }
      else if (style === 'lobed') { const b = 1 + 0.7 * Math.pow(t, 5); q.y *= b; q.x *= b; }
      else { q.y *= 1 - 0.22 * t; q.x *= 1 - 0.15 * t; }
    } });
    add(parts.guard, geo, mat);
    add(parts.guard, bb(gt * 1.12, gd * 1.06, T.tang[1] * 2.7, { r: 0.003 }), mat);   // ecusson round the tang
    parts.guard.position.set(tangLen, cy, 0);
  }
  function buildGrip(p) {
    clear(parts.grip); if (!p) return;
    if (kind !== 'sword') {
      // the haft / shaft: hickory (axe) or ash (spear) by the part's wood, full length, oval for the axe
      const top = kind === 'axe' ? H : H - 0.002;
      const geo = new THREE.CylinderGeometry(R, R, top, 12, 24);
      const pa = geo.attributes.position;
      for (let i = 0; i < pa.count; i++) {
        const y = pa.getY(i) / top + 0.5;    // 0 butt .. 1 top
        let k = kind === 'axe' ? 1 + 0.18 * Math.exp(-Math.pow(y / 0.07, 2)) - 0.08 * Math.exp(-Math.pow((y - 0.55) / 0.25, 2)) : 1 - 0.12 * y;
        pa.setX(i, pa.getX(i) * k); pa.setZ(i, pa.getZ(i) * k * Rz);
      }
      geo.computeVertexNormals(); geo.rotateZ(-Math.PI / 2);
      const wood = kind === 'axe' ? (M.haft[p.look.wood === 'ash' ? 'hickory' : p.look.wood] || M.haft.hickory) : (M.haft[p.look.wood] || M.haft.ash);
      add(parts.grip, geo, wood);
      if (p.look.wire) for (const x of [gripX0 - 0.004, gripX1 + 0.004]) add(parts.grip, new THREE.TorusGeometry(R * 1.1, 0.0014, 5, 20).rotateY(Math.PI / 2).translate(x - top / 2, 0, 0), M.metal.silver);
      parts.grip.position.set(top / 2, cy, 0);
      wrapLea = M.leather[p.look.leather] || M.leather.brown;
      return;
    }
    const len = gripX1 - gripX0;
    const geo = new THREE.CylinderGeometry(R, R, len, 8, 8);
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) { const y = pa.getY(i) / (len / 2); const k = 1 + 0.08 * (1 - y * y); pa.setX(i, pa.getX(i) * k); pa.setZ(i, pa.getZ(i) * k * 0.92); }
    geo.computeVertexNormals(); geo.rotateZ(Math.PI / 2);
    add(parts.grip, geo, M.wood[p.look.wood] || M.wood.ash);
    if (p.look.wire) for (const x of [-0.45, 0.45]) add(parts.grip, new THREE.TorusGeometry(R * 1.12, 0.0012, 5, 20).rotateY(Math.PI / 2).translate(x * len, 0, 0), M.metal.silver);
    parts.grip.position.set((gripX0 + gripX1) / 2, cy, 0);
    wrapLea = M.leather[p.look.leather] || M.leather.brown;
  }
  function buildPommel(p) {
    clear(parts.pommel); if (!p) return;
    const mat = M.metal[p.look.metal] || M.metal.iron, s = p.look.style;
    if (kind !== 'sword') {
      // axe: a butt cap; spear: a butt spike (ferrule + point); the gem pommel sets the ore gem in the cap
      const prof = kind === 'spear'
        ? [[0.0005, -PL * 0.55], [R * 0.35, -PL * 0.3], [R * 0.9, 0.0], [R * 1.12, PL * 0.12], [R * 1.05, PL * 0.45], [R * 1.12, PL * 0.5], [R * 0.95, PL * 0.52], [0.0005, PL * 0.52]]
        : [[0.0005, -0.004], [R * 0.95, -0.004], [R * 1.18, 0.002], [R * 1.12, 0.016], [R * 1.22, 0.02], [R * 1.02, 0.024], [0.0005, 0.024]];
      const g = lathe(prof, 18).rotateZ(-Math.PI / 2); if (kind === 'axe') g.scale(1, 1, Rz);
      add(parts.pommel, g, mat);
      if (s === 'gem') { const gm = new THREE.OctahedronGeometry(R * 0.75, 0); gm.translate(kind === 'spear' ? PL * 0.2 : 0.004, 0, 0); add(parts.pommel, gm, gemMat()).position.set(kind === 'axe' ? 0.012 : 0, R * 0.5, R * 0.9); }
      parts.pommel.position.set(0.0015, cy, 0);
      nub = new THREE.Mesh(lathe([[0.0005, 0], [0.003, 0], [0.003, 0.002], [0.0005, 0.0026]], 8).rotateZ(Math.PI / 2), M.metal.iron);
      nub.position.set(kind === 'axe' ? H - 0.001 : 0.0015, cy, 0); if (kind === 'axe') nub.rotation.z = Math.PI; group.add(nub); setPeen(peenK);
      return;
    }
    const prof = s === 'wheel' ? [[0.0005, 0], [PR * 0.75, 0], [PR * 1.12, PL * 0.18], [PR * 0.98, PL * 0.5], [PR * 1.12, PL * 0.82], [PR * 0.75, PL], [0.0005, PL]]
      : s === 'pear' ? [[0.0005, 0], [PR * 0.55, 0], [PR * 0.9, PL * 0.3], [PR * 0.72, PL * 0.72], [PR * 0.42, PL], [0.0005, PL]]
      : s === 'gem' ? [[0.0005, PL * 0.35], [PR * 0.7, PL * 0.35], [PR * 0.85, PL * 0.6], [PR * 0.55, PL], [0.0005, PL]]
      : [[0.0005, 0], [PR * 0.62, 0], [PR, PL * 0.25], [PR, PL * 0.72], [PR * 0.6, PL], [0.0005, PL]];
    add(parts.pommel, lathe(prof, 24).rotateZ(-Math.PI / 2), mat);
    if (s === 'gem') { const g = new THREE.OctahedronGeometry(PR * 0.75, 0); g.scale(0.9, 1, 1); g.rotateZ(Math.PI / 2); g.translate(PL * 0.2, 0, 0); add(parts.pommel, g, gemMat()); }
    parts.pommel.position.set(0.0015, cy, 0);
    // the tang end that sticks out of the pommel (peened over at the end)
    nub = new THREE.Mesh(lathe([[0.0005, 0], [T.tang[1] * 0.75, 0], [T.tang[1] * 0.75, 0.005], [0.0005, 0.0062]], 12).rotateZ(Math.PI / 2), M.metal.iron);
    nub.position.set(0.0015, cy, 0); group.add(nub); setPeen(peenK);
  }
  function setPeen(k) {
    peenK = k; if (!nub) return;
    nub.scale.set(1 - 0.5 * k, 1 + 0.7 * k, 1 + 0.7 * k);   // x is along the tang (rotated lathe: lathe y -> -x)
  }

  // wrap spiral
  const basePitch = () => (gripX1 - gripX0) / Math.max(1, gw.hiltTurns || W.turns);
  function spiral(turns, angle, live = 0) {
    const pitch0 = basePitch(), w = pitch0 * 1.14;
    const step = Math.PI * 2 / 30;
    const P = [], N = [], C = [], U = [], I = [];
    let s = gripX1 - w * 0.5 - 0.0005;
    let prev = null;
    const n = Math.max(0, Math.floor(angle / step));
    for (let i = 0; i <= n; i++) {
      const th = Math.min(angle, i * step), k = Math.floor(th / (Math.PI * 2));
      const tn = k < turns.length ? turns[k].tension : live;
      const pitch = pitch0 * (1 - 0.5 * Math.max(-1, Math.min(1, tn)));
      if (prev != null) s -= pitch * (th - prev) / (Math.PI * 2);
      prev = th;
      const sc0 = Math.max(gripX0 + w * 0.5, s);
      const bunch = Math.max(0, tn) * 0.0016 * (0.6 + 0.4 * Math.sin(th * 3.7)), slack = Math.max(0, -tn) * 0.0005;
      const cz = Math.cos(th), sy = Math.sin(th);
      for (const e of [-1, 1]) {
        const x = sc0 + e * w * 0.5, yn = (x - (gripX0 + gripX1) / 2) / ((gripX1 - gripX0) / 2), kk = 1 + 0.08 * Math.max(0, 1 - yn * yn);
        const ry = R * kk + 0.0012 + bunch - slack, rz = R * kk * Rz + 0.0012 + bunch - slack;
        P.push(x, cy + ry * sy, rz * cz);
        N.push(0, sy, cz);
        const edge = 0.55; C.push(edge, edge * 0.92, edge * 0.85);
        U.push(th * R, (e + 1) * 0.5 * w);
      }
      // centre line row for the edge shading
      if (i > 0) { const b = (i - 1) * 2; I.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    // each turn is a rounded leather cord: 7 rows across the band, raised in the middle (bulge), normals
    // tilted with the profile (a highlight on the crown, dark seams between turns); dark edges, bright crown
    const g = new THREE.BufferGeometry();
    const rows = 7, Pp = [], Np = [], Cp = [], Up = [], Ip = [];
    const cnt = P.length / 6, Hc = Math.min(0.0022, w * 0.2), uvK = wrapLea.userData.uvK || 1;
    for (let i = 0; i < cnt; i++) {
      const a = i * 2, b = i * 2 + 1;
      const ny = N[a * 3 + 1], nz = N[a * 3 + 2];
      for (let r = 0; r < rows; r++) {
        const f = r / (rows - 1), prof = Math.sin(Math.PI * f), slope = Hc * Math.PI * Math.cos(Math.PI * f) / w;
        for (let c = 0; c < 3; c++) Pp.push(P[a * 3 + c] + (P[b * 3 + c] - P[a * 3 + c]) * f);
        const k = Pp.length - 3;
        Pp[k + 1] += ny * Hc * prof; Pp[k + 2] += nz * Hc * prof;
        const tn = new THREE.Vector3(-slope, ny, nz).normalize();
        Np.push(tn.x, tn.y, tn.z);
        const lum = 0.38 + 0.62 * Math.pow(prof, 0.6); Cp.push(lum, lum * 0.95, lum * 0.9);
        Up.push(U[a * 2] * uvK, f * w * uvK);
      }
      if (i > 0) for (let r = 0; r < rows - 1; r++) { const p0 = (i - 1) * rows + r, p1 = i * rows + r; Ip.push(p0, p1, p0 + 1, p0 + 1, p1, p1 + 1); }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Np, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(Cp, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Up, 2));
    g.setIndex(Ip);
    const th = angle;
    return { geo: g, head: new THREE.Vector3(Math.max(gripX0 + w * 0.5, s), cy + (R * 1.08 + 0.0014) * Math.sin(th), (R * 1.0 + 0.0014) * Math.cos(th)), w };
  }
  let head = new THREE.Vector3(gripX1, cy, R), bandW = 0.01;

  const api = {
    group, parts, dims,
    get pick() { return pick; },
    setParts(p) {
      const n = { guard: byId('guard', p.guard), grip: byId('grip', p.grip), pommel: byId('pommel', p.pommel) };
      if (n.guard !== pick.guard) buildGuard(n.guard);
      if (n.grip !== pick.grip) buildGrip(n.grip);
      if (n.pommel !== pick.pommel) buildPommel(n.pommel);
      pick = n;
    },
    slide(kind, k) {
      const g = parts[kind]; if (!g) return;
      const home = kind === 'guard' ? tangLen : kind === 'grip' ? (dims.H ? dims.H / 2 : (gripX0 + gripX1) / 2) : 0.0015;
      const off = (1 - k) * ((dims.H ? 0.25 : tangLen) * 0.9 + 0.06);
      g.position.x = home - off; g.visible = k > 0.001;
      if (kind === 'pommel' && nub) nub.visible = k > 0.999;
    },
    setWrap(turns, angle, live = 0) {
      if (wrapMesh) { wrapMesh.geometry.dispose(); group.remove(wrapMesh); wrapMesh = null; }
      if (angle <= 0.01) return;
      const r = spiral(turns, angle, live);
      head = r.head; bandW = r.w;
      wrapMesh = new THREE.Mesh(r.geo, wrapLea); wrapMesh.castShadow = true; wrapMesh.receiveShadow = true; group.add(wrapMesh);
    },
    strip(to) {
      if (stripMesh) { stripMesh.geometry.dispose(); group.remove(stripMesh); stripMesh = null; }
      if (!to) return;
      group.updateMatrixWorld(true);
      const b = group.worldToLocal(to.clone());
      const a = head.clone(), w = bandW * 0.8;
      // the strip faces the camera side: across = strip direction x (head -> local up/out)
      const sd = b.clone().sub(a).normalize(), out = new THREE.Vector3(0, a.y - cy, a.z).normalize();
      const ac = new THREE.Vector3().crossVectors(sd, out).normalize().multiplyScalar(w / 2);
      const P = [], C = [], U = [], I = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6, p = a.clone().lerp(b, t); p.y += Math.sin(t * Math.PI) * 0.006;
        P.push(p.x - ac.x, p.y - ac.y, p.z - ac.z, p.x + ac.x, p.y + ac.y, p.z + ac.z); C.push(0.8, 0.75, 0.7, 0.8, 0.75, 0.7); U.push(t * 0.2, 0, t * 0.2, w);
        if (i > 0) { const k = (i - 1) * 2; I.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      g.setIndex(I); g.computeVertexNormals();
      stripMesh = new THREE.Mesh(g, wrapLea); group.add(stripMesh);
    },
    setPeen,
    headWorld(out = new THREE.Vector3()) { group.updateMatrixWorld(true); return group.localToWorld(out.copy(head)); },
    gripWorld(s, out = new THREE.Vector3()) { group.updateMatrixWorld(true); return group.localToWorld(out.set(gripX0 + (gripX1 - gripX0) * s, cy, 0)); },
    nubWorld(out = new THREE.Vector3()) { group.updateMatrixWorld(true); return group.localToWorld(out.set(kind === 'axe' ? H + 0.004 : -0.004, cy, 0)); },
    // hilt-local point -> the workpiece group's frame (for the finished weapon's anchors)
    toBlade(x, out = new THREE.Vector3()) { out.set(x, cy, 0); group.updateMatrix(); out.applyMatrix4(group.matrix); return out; },
    dispose() {
      for (const g of Object.values(parts)) clear(g);
      if (wrapMesh) wrapMesh.geometry.dispose(); if (stripMesh) stripMesh.geometry.dispose(); nub?.geometry.dispose();
      group.removeFromParent(); gw._hilt = null;
    },
  };
  gw._hilt = api;
  return api;
}

// Rebuild the finished hilt from gw.hilt (e.g. after the visual was recreated).
export function ensureHilt(gw) {
  if (!gw?.visual || !gw.hilt?.guard) return null;
  if (gw._hilt) return gw._hilt;
  const hm = hiltModel(gw);
  hm.setParts(gw.hilt);
  hm.setWrap(gw.hilt.wrap?.turns || [], Math.PI * 2 * (gw.hilt.wrap?.turns?.length || 0));
  hm.setPeen(1);
  return hm;
}

// The finished weapon: blade from the workpiece state (same shader as the forge, fully polished) +
// the hilt parts from gw.hilt as real models (minigames/hilt/meshes.js) + the element look at rest.
//   const w = buildFinishedWeapon(gwOrDesc, { fx = true, glow = 1, scene = null })
//   w.object      root Group, weapon frame: origin = guard centre (axe: top of the haft in the eye,
//                 spear: socket mouth), blade / head along +Y, the flat faces +-Z (axe: the bit toward +X)
//   w.anchors     { guard, grip, tip, butt } (Vector3, weapon frame)   w.size (Vector3 bbox)  w.length
//   w.setRuneGlow(k)   rune glow k x the quality glow (0 dark .. 1 at rest .. 4+ flare)
//   w.setElementFx(on | 0..1)   cold mist / embers / arcs strength;  w.fx (burst(k) hook)
//   w.blade (the workpiece API), w.desc, w.update(dt, t), w.dispose()
// Runs its own small engine system (fx + nothing else); static otherwise.
import * as THREE from 'three';
import { createWorkpiece } from '../workpiece/workpiece.js';
import { section, lengthOf, TYPES } from '../workpiece/shape.js';
import { hiltModel } from '../minigames/hilt/meshes.js';
import { createElementFx } from './elementfx.js';
import { shapeSwordHilt } from './hiltparts.js';
import { describeWeapon, isDesc } from './describe.js';
import { engine } from '../core/engine.js';

let uid = 0;
const DEF_PARTS = {
  dagger: { guard: 'iron-bar', grip: 'ash', pommel: 'iron-disc' },
  longsword: { guard: 'iron-swept', grip: 'oak', pommel: 'iron-wheel' },
  axe: { guard: 'iron-bar', grip: 'ash', pommel: 'iron-disc' },
  spear: { guard: 'iron-bar', grip: 'ash', pommel: 'iron-disc' },
};

export function buildFinishedWeapon(src, { fx = true, glow = 1, fxStrength = 1 } = {}) {
  const d = isDesc(src) ? src : describeWeapon(src);
  const type = TYPES[d.type] ? d.type : 'longsword';
  const T = TYPES[type];
  const shape = { type, drawOut: 1, flip: 0, guard: 0, seed: d.seed || 7, ...d.shape, crisp: 1 };   // crisp: thin flat section, hard bevels
  if (d.fprof) shape.fprof = d.fprof;
  const blade = createWorkpiece({ scene: null, shape, heat: 20, light: false, isStatic: true });
  blade.setFullerProfile(d.fprof || null);
  blade.mesh.material.userData.u.uStudio.value = 0.22;
  blade.mesh.material.userData.u.uCrisp.value = 1;   // finished steel: a little overhead sheen everywhere
  blade.update(0);
  const F = d.finish || {};
  const full = (v) => new Array(24).fill(v);
  blade.setFinish({
    bevelGround: F.bevelGround?.[0] ? F.bevelGround : [full(1), full(1)],
    gouge: F.gouge?.[0] ? F.gouge : [full(0), full(0)],
    edgePolish: Math.max(0.4, F.edgePolish ?? 1), edgeGleam: F.edgeGleam ?? 0.8, edgeHeat: 0,
    flat: 1, oxide: F.temper ? 0.55 : 0, steel: d.steel || 'fine', bevelQ: F.bevelQ ?? 1, burn: F.burn ?? 0,
    crackU: F.crackU ?? -1, crackSev: 0.8,
    ...(F.temper ? { temper: F.temper } : {}),
  });
  const el = d.runes?.element || d.element || null;
  if (d.runes?.list?.length) blade.setRunes({ element: d.runes.element || el, list: d.runes.list, n: Math.max(...d.runes.list.map((r) => r.slot + 1)) });
  // hilt (the same models the hilt step built)
  const proxy = { visual: blade, element: el, runes: d.runes, hiltTurns: d.wrap?.n };
  const hm = hiltModel(proxy);
  hm.setParts(d.parts || DEF_PARTS[type]);
  shapeSwordHilt(hm, d.parts || DEF_PARTS[type]);   // shaped, chamfered guard + faceted pommel
  const n = d.wrap?.n || 8, wq = d.wrap?.q ?? 0.85;
  hm.setWrap(Array.from({ length: n }, (_, i) => ({ tension: (1 - wq) * 0.6 * Math.sin(i * 2.1 + (d.seed || 1)), q: wq })), Math.PI * 2 * n);
  hm.setPeen(1);
  hm.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  // frame: origin at the guard, blade along +Y, flat facing +-Z
  const L = lengthOf(shape), maxHt = hm.dims.maxHt, sec = {};
  const guardWp = type === 'axe' ? new THREE.Vector3(T.tang[0] * 0.5, maxHt, 0) : type === 'spear' ? new THREE.Vector3(0, maxHt, 0) : new THREE.Vector3(T.tang[0], maxHt, 0);
  const q = new THREE.Quaternion();
  const basis = new THREE.Matrix4();
  if (type === 'axe') basis.makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0));
  else basis.makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0));
  q.setFromRotationMatrix(basis);
  const object = new THREE.Group(); object.name = `finished-${type}-${uid}`;
  const orient = new THREE.Group(); orient.quaternion.copy(q); object.add(orient);
  blade.group.position.copy(guardWp).multiplyScalar(-1);
  orient.add(blade.group);
  blade.mesh.renderOrder = 0;
  blade.mesh.frustumCulled = true; blade.mesh.geometry.computeBoundingSphere();
  const toW = (p) => p.clone().sub(guardWp).applyQuaternion(q);
  section(shape, type === 'axe' ? 0.97 : 0.985, sec);
  const tipWp = type === 'axe' ? new THREE.Vector3(L * 0.99, maxHt, sec.oz) : new THREE.Vector3(L, maxHt, sec.oz);
  const gx = type === 'axe' ? hm.dims.gripX0 + 0.08 : type === 'spear' ? (hm.dims.gripX0 + hm.dims.gripX1) / 2 : (hm.dims.gripX0 + hm.dims.gripX1) / 2;
  const anchors = { guard: new THREE.Vector3(), grip: toW(hm.toBlade(gx)), tip: toW(tipWp), butt: toW(hm.toBlade(0)) };
  object.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());

  // edge samples for the element look (weapon frame): both edges of the blade, or the axe bit
  const edge = [];
  const heel = T.tang[0] / (T.tang[0] + T.blade[0]);
  if (type === 'axe') {
    section(shape, 0.985, sec);
    for (let i = 0; i <= 14; i++) { const c = -1 + 2 * i / 14; edge.push({ p: toW(new THREE.Vector3(L * 0.985 + 0.014 * (1 - c * c) - 0.058 * Math.pow((1 - c) / 2, 1.4), maxHt, sec.oz + sec.hw * c)), n: new THREE.Vector3(1, 0, 0) }); }
  } else {
    const s0 = type === 'spear' ? heel + 0.06 : heel + 0.03;
    for (let i = 0; i <= 18; i++) for (const sg of [-1, 1]) {
      const s = s0 + (0.99 - s0) * i / 18;
      section(shape, s, sec);
      edge.push({ p: toW(new THREE.Vector3(s * L, maxHt, sec.oz + sg * sec.hw * 0.97)), n: new THREE.Vector3(0, 0, sg).applyQuaternion(q) });
    }
  }
  const efx = fx && el ? createElementFx(el, edge, { seed: (d.seed || 1) * 3 + 1 }) : null;
  if (efx) { efx.strength = fxStrength; object.add(efx.object); }

  let glowK = glow;
  const api = {
    object, anchors, size, length: size.y, desc: d, type, element: el, blade, hilt: hm, fx: efx, edge,
    setRuneGlow(k) { glowK = k; blade.setRuneGlow(k); blade.setRime(el === 'frost' ? Math.min(1, 0.55 + 0.25 * k) : 0); return api; },
    setElementFx(on) { if (efx) efx.strength = on === true ? 1 : on === false ? 0 : +on; return api; },
    update(dt, t) { efx?.update(dt, t, object); },
    dispose() {
      engine.removeSystem(sys);
      efx?.dispose(); hm.dispose(); blade.dispose(); object.removeFromParent();
    },
  };
  api.setRuneGlow(glowK);
  const sys = `finished-weapon:${uid++}`;
  engine.addSystem(sys, (dt, t) => { if (object.parent) api.update(dt, t); }, 305);
  return api;
}

export { describeWeapon, isDesc };

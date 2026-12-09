// The workpiece: a parametric blade blank on a tang (shape.js) with per-segment heat (heat.js) and
// the hot-steel shader (material.js). Core system; minigames reshape it through this API:
//   const wp = createWorkpiece({ scene, shape, heat })
//   wp.setShape(patch, { instant })   morphs smoothly toward the new shape state
//   wp.setHeat(v)  number | fn(u) | array (C);  wp.heatAt(u);  wp.cool(dt)
//   wp.attachTo(anchor, { u, yaw })   anchor: Object3D (parent) | { pos:[x,y,z], yaw } | [x,y,z]
//   wp.strikeAt(u, strength)          flash + dent + small heat bump; returns the world point (sparks)
//   wp.pointAt(u, out) world point on the top face centre line;  wp.update(dt) (auto-registered)
//   wp.setFinish({ bevelGround, gouge, edgeHeat, edgePolish, edgeGleam, glintU, glintI, range })
//     surface finish after grind/polish, all optional (merged into the current finish):
//     bevelGround [faceTop, faceBottom] arrays 0..1 (any length, resampled over range), gouge same,
//     edgeHeat 0..1 (straw -> blue tint creeping in from the edge), edgePolish 0..1 (honed length
//     heel -> tip), edgeGleam 0..1 (its brightness), glintU (u of the travelling glint) + glintI,
//     range [u0, u1] (default: blade heel + 3 % .. 0.97). wp.setFinish(null) clears it. wp.finish = current.
// u runs 0 (tang end, held by the tongs) .. 1 (tip). Also casts the shared work light (fx/hotmetal).
import * as THREE from 'three';
//   Finished look (all in the same shader; minigames and src/weapons/ drive it):
//   wp.setFinish({ flat 0..1 (polished flats), steel 'common'|'fine'|'master', temper { grid, nu, na },
//     oxide 0..1, crackU (blade u 0..1, -1 none) + crackSev, burn 0..1 (pitting), bevelQ 0..1 (1 crisp) })
//   wp.setFullerProfile({ u0, u1, off[], depth[] } | null)   wandering fuller groove (geometry + satin)
//   wp.setRunes({ element, color, list: [{ slot, strokes, q }], n } | null, extra)  engraved runes
//   wp.setRuneLevels(levels[]) / wp.setRuneGlow(k) (k x the quality glow) / wp.setRime(k)
//   wp.runeSlots -> slot placement (workpiece/runes.js). Option isStatic: no per-frame system.
import { DEFAULT_SHAPE, section, surfT, edgeOf, lengthOf, roughness, TYPES } from './shape.js';
import { createHeat, NH } from './heat.js';
import { makeHotSteelMaterial, WP_TIME } from './material.js';
import { runeSlots, createRuneMask } from './runes.js';
import { oxideColor } from './oxide.js';
import { workLight, workGlow } from '../world/fx/hotmetal.js';
import { engine } from '../core/engine.js';

const NU = 150, NV = 26;
let uid = 0;

const STEEL_TIER = { common: 0, fine: 1, master: 2 };
const EL_ID = { frost: 0, fire: 1, lightning: 2 };
const EL_COL = { frost: [0.55, 0.85, 1.0], fire: [1.0, 0.42, 0.1], lightning: [0.82, 0.76, 1.0] };
let clockSys = false;

export function createWorkpiece({ scene, shape = {}, heat = 20, autoCool = false, light = true, isStatic = false } = {}) {
  if (!clockSys) { clockSys = true; engine.addSystem('workpiece-clock', (dt, t) => { WP_TIME.value = t; }, 309); }
  const target = { ...DEFAULT_SHAPE, ...shape };
  const cur = { ...target };
  const dent = new Float32Array(NU);
  const H = createHeat(20);
  H.set(heat);

  // geometry: NU rings of NV + 2 cap centres
  const nVert = NU * NV + 2;
  const pos = new Float32Array(nVert * 3), wp = new Float32Array(nVert * 4), sfa = new Float32Array(nVert * 3);
  const idx = [];
  for (let i = 0; i < NU - 1; i++) for (let j = 0; j < NV; j++) {
    const a = i * NV + j, b = i * NV + ((j + 1) % NV), c = (i + 1) * NV + j, d = (i + 1) * NV + ((j + 1) % NV);
    idx.push(a, c, b, b, c, d);
  }
  const c0 = NU * NV, c1 = c0 + 1;
  for (let j = 0; j < NV; j++) {
    idx.push(c0, j, (j + 1) % NV);
    const a = (NU - 1) * NV + j, b = (NU - 1) * NV + ((j + 1) % NV);
    idx.push(c1, b, a);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aWp', new THREE.BufferAttribute(wp, 4));
  geo.setAttribute('aSf', new THREE.BufferAttribute(sfa, 3));
  geo.setIndex(idx);

  const mat = makeHotSteelMaterial();
  // finish mask: 48 segments x 2 faces (r = ground, g = gouge)
  const FS = 48;
  const finData = new Uint8Array(FS * 2 * 4);
  const finTex = new THREE.DataTexture(finData, FS, 2, THREE.RGBAFormat);
  finTex.magFilter = finTex.minFilter = THREE.LinearFilter; finTex.needsUpdate = true;
  mat.userData.u.uFin.value = finTex;
  const resample = (arr, i) => { if (!arr || !arr.length) return 0; const f = (i / (FS - 1)) * (arr.length - 1), a = Math.floor(f), b = Math.min(arr.length - 1, a + 1); return (arr[a] || 0) + ((arr[b] || 0) - (arr[a] || 0)) * (f - a); };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'workpiece';
  mesh.castShadow = true; mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = -6;              // big foreground occluder: early depth
  const flipper = new THREE.Group(); flipper.add(mesh);   // rotates about the length axis to flip
  const group = new THREE.Group(); group.name = `workpiece-${uid++}`; group.add(flipper);
  scene?.add(group);

  const sec = {};
  const htAt = new Float32Array(NU);
  let maxHtG = 0;
  function rebuild() {
    const L = lengthOf(cur);
    let maxHt = 0;
    for (let i = 0; i < NU; i++) {
      const s = i / (NU - 1);
      section(cur, s, sec);
      const dn = dent[i];
      const hw = sec.hw * (1 + dn * 0.06), ht = sec.ht * (1 - dn * 0.18);
      htAt[i] = ht; maxHt = Math.max(maxHt, ht);
      const xb = sec.xb || 0;
      for (let j = 0; j < NV; j++) {
        const th = (j / NV) * Math.PI * 2;
        const c = Math.cos(th), sn = Math.sin(th);
        const side = sn >= 0 ? 1 : -1;
        const t = surfT(sec, c, sn);
        const k = (i * NV + j) * 3, k4 = (i * NV + j) * 4;
        const zr = hw * c * (1 + sec.asym * c);
        pos[k] = sec.x + xb * (0.014 * (1 - c * c) - 0.058 * Math.pow((1 - c) / 2, 1.4));   // axe bit: toe forward, beard swept back
        pos[k + 1] = side * ht * t;
        pos[k + 2] = sec.oz + zr;
        wp[k4] = s; wp[k4 + 1] = c; wp[k4 + 2] = side; wp[k4 + 3] = edgeOf(sec, c);
        sfa[k] = sec.x; sfa[k + 1] = zr; sfa[k + 2] = sec.fuller * Math.exp(-Math.pow((c - (sec.fo || 0)) / 0.17, 2)) * (1 - (sec.round || 0));
      }
    }
    // centre the section on y so the bottom rests on y = 0 (thickest point)
    for (let v = 0; v < NU * NV; v++) pos[v * 3 + 1] += maxHt;
    const r0 = 0, r1 = (NU - 1) * NV;
    for (const [ci, r] of [[c0, r0], [c1, r1]]) {
      let x = 0, y = 0, z = 0;
      for (let j = 0; j < NV; j++) { x += pos[(r + j) * 3]; y += pos[(r + j) * 3 + 1]; z += pos[(r + j) * 3 + 2]; }
      pos[ci * 3] = x / NV + (ci === c1 ? 0.0004 : -0.0004); pos[ci * 3 + 1] = y / NV; pos[ci * 3 + 2] = z / NV;
      wp[ci * 4] = ci === c1 ? 1 : 0; wp[ci * 4 + 1] = 0; wp[ci * 4 + 2] = 1; wp[ci * 4 + 3] = ci === c1 && cur.type === 'axe' ? 1 : 0;
      sfa[ci * 3] = pos[ci * 3]; sfa[ci * 3 + 1] = 0; sfa[ci * 3 + 2] = 0;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aWp.needsUpdate = true; geo.attributes.aSf.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    maxHtG = maxHt;
    mesh.position.set(0, -maxHt, 0);   // flip axis through the centre plane
    flipper.position.set(0, maxHt, 0);
    api.length = L;
    mat.userData.u.uLen.value = L;
    mat.userData.u.uMarks.value = roughness(cur);
    const T = TYPES[cur.type] || TYPES.longsword;
    mat.userData.u.uPolU.value = T.axe || T.leaf ? 0 : T.tang[0] / (T.tang[0] + T.blade[0]) * 0.985;
    if (runeState && runeKey !== `${L.toFixed(4)}|${cur.type}|${cur.point.toFixed(3)}`) paintRunes();
  }
  // ---- runes ----
  let runeState = null, runeMask = null, runeExtra = null, runeKey = '';
  function paintRunes() {
    const U = mat.userData.u;
    if (!runeState) { U.uRuneOn.value = 0; return; }
    runeMask = runeMask || createRuneMask();
    runeKey = `${lengthOf(cur).toFixed(4)}|${cur.type}|${cur.point.toFixed(3)}`;
    const n = Math.max(runeState.n || 0, ...runeState.list.map((r) => r.slot + 1), runeExtra ? runeExtra.slot + 1 : 0, 1);
    const R = runeSlots(cur, n);
    api.runeSlots = R;
    runeMask.paint(cur, runeState.list, R.slots, runeExtra);
    U.uRuneTex.value = runeMask.tex; U.uRuneZ.value = runeMask.zmax; U.uRuneOn.value = 1;
    for (let i = 0; i < 6; i++) U.uRuneX.value[i] = R.slots[i] ? R.slots[i].x : -9;
    U.uFinOn.value = 1;
  }

  let tempTex = null;
  const rgb = [0, 0, 0];
  function setTemper({ grid, nu = 24, na = 6 }) {
    if (!tempTex || tempTex.image.width !== na || tempTex.image.height !== nu) {
      tempTex?.dispose();
      tempTex = new THREE.DataTexture(new Uint8Array(nu * na * 4), na, nu, THREE.RGBAFormat);
      tempTex.magFilter = tempTex.minFilter = THREE.LinearFilter;
    }
    const d = tempTex.image.data;
    for (let i = 0; i < nu * na; i++) { oxideColor(grid[i], rgb); d[i * 4] = 255 * rgb[0]; d[i * 4 + 1] = 255 * rgb[1]; d[i * 4 + 2] = 255 * rgb[2]; d[i * 4 + 3] = 255; }
    tempTex.needsUpdate = true;
    mat.userData.u.uTemperTex.value = tempTex;
  }
  let dirty = true;
  const _v = new THREE.Vector3();
  const api = {
    group, mesh, heat: H, shape: cur, target, length: 0, autoCool,
    setShape(patch, { instant = false } = {}) {
      Object.assign(target, patch);
      if (instant || patch.type !== undefined) { Object.assign(cur, target); }
      dirty = true;
      return api;
    },
    setHeat(v) { H.set(v); return api; },
    finish: null,
    setFinish(f) {
      const U = mat.userData.u;
      if (f === null) { api.finish = null; U.uFinOn.value = 0; return api; }
      const F = api.finish = { bevelGround: null, gouge: null, edgeHeat: 0, edgePolish: 0, edgeGleam: 0, glintU: -1, glintI: 0, range: null, ...(api.finish || {}), ...f };
      for (let face = 0; face < 2; face++) for (let i = 0; i < FS; i++) {
        const k = (face * FS + i) * 4, cl = (v) => Math.round(255 * Math.max(0, Math.min(1, v)));
        finData[k] = cl(resample(F.bevelGround?.[face], i)); finData[k + 1] = cl(resample(F.gouge?.[face], i)); finData[k + 3] = 255;
      }
      finTex.needsUpdate = true;
      let r = F.range;
      if (!r) { const T = TYPES[cur.type] || TYPES.longsword; r = [T.tang[0] / (T.tang[0] + T.blade[0]) + 0.03, 0.97]; }
      U.uFinRange.value.set(r[0], r[1]);
      U.uEdgeFin.value.set(F.edgeHeat || 0, F.edgePolish || 0, F.edgeGleam || 0);
      U.uGlint.value.set(F.glintU ?? -1, F.glintI || 0);
      if (F.flat != null) U.uFlat.value = F.flat;
      if (F.oxide != null) U.uOxide.value = F.oxide;
      if (F.steel != null) U.uSteel.value = STEEL_TIER[F.steel] ?? (+F.steel || 1);
      if (F.bevelQ != null) U.uBevelQ.value = F.bevelQ;
      if (F.burn != null) U.uBurn.value = F.burn;
      if (F.crackU != null) { const T = TYPES[cur.type] || TYPES.longsword, h = T.tang[0] / (T.tang[0] + T.blade[0]); U.uCrack.value.set(F.crackU < 0 ? -1 : h + F.crackU * (1 - h), F.crackSev ?? 0.7); }
      if (f.temper && f.temper.grid) setTemper(f.temper);
      U.uFinOn.value = 1;
      return api;
    },
    setFullerProfile(fp) { target.fprof = cur.fprof = fp || null; dirty = true; return api; },
    runeSlots: null,
    get runes() { return runeState; },
    setRunes(r, extra = null) {
      const U = mat.userData.u;
      runeExtra = extra;
      if (!r) { runeState = null; U.uRuneOn.value = 0; return api; }
      runeState = { ...r, list: r.list || [] };
      const el = r.element || 'frost';
      U.uRuneEl.value = EL_ID[el] ?? 0;
      U.uRuneCol.value.setRGB(...(r.color || EL_COL[el] || EL_COL.frost));
      paintRunes();
      return api;
    },
    setRuneLevels(lv) { const a = mat.userData.u.uRuneLv.value; for (let i = 0; i < 6; i++) a[i] = lv[i] ?? 0; return api; },
    setRuneGlow(k = 1) {
      if (!runeState) return api;
      const a = mat.userData.u.uRuneLv.value; a.fill(0);
      for (const r of runeState.list) if (r.slot < 6) a[r.slot] = (0.25 + 1.1 * (r.q ?? 0.8)) * k;
      return api;
    },
    setRime(k) { mat.userData.u.uRime.value = k; return api; },
    heatAt(u) { return H.at(u); },
    cool(dt) { H.cool(dt, (u) => htAt[Math.round(u * (NU - 1))]); return api; },
    attachTo(anchor, { u = 0.5, yaw = 0, lift = 0 } = {}) {
      group.removeFromParent();
      if (anchor && anchor.isObject3D) { anchor.add(group); group.position.set(0, 0, 0); group.rotation.set(0, 0, 0); return api; }
      const p = Array.isArray(anchor) ? anchor : anchor.pos;
      const y = anchor.yaw ?? yaw;
      scene?.add(group);
      group.rotation.set(0, y, 0);
      group.position.set(p[0], p[1] + lift, p[2]);
      group.updateMatrixWorld(true);
      // shift so that point u sits on the anchor
      const L = lengthOf(cur);
      group.position.add(_v.set(-u * L, 0, 0).applyAxisAngle(Y, y));
      return api;
    },
    pointAt(u, out = new THREE.Vector3()) {
      const i = Math.round(Math.min(1, Math.max(0, u)) * (NU - 1));
      section(cur, u, sec);
      out.set(sec.x, maxHtG + htAt[i], sec.oz);
      group.updateMatrixWorld(true);
      return group.localToWorld(out);
    },
    strikeAt(u, strength = 1) {
      const fl = mat.userData.u.uFlash.value;
      fl.set(u, 2.5 + 5 * strength, 0.018);
      for (let i = 0; i < NU; i++) dent[i] = Math.min(1, dent[i] + 0.06 * strength * Math.exp(-Math.pow(((i / (NU - 1)) - u) / 0.03, 2)));
      H.add(u, 25 * strength, 0.05);
      dirty = true;
      return api.pointAt(u);
    },
    update(dt) {
      // morph toward the target shape (critically damped-ish, ~0.25 s)
      const k = 1 - Math.exp(-dt * 9);
      for (const key of ['drawOut', 'point', 'bevel', 'fuller', 'straightness', 'symmetry', 'flip']) {
        const d = target[key] - cur[key];
        if (Math.abs(d) > 1e-4) { cur[key] += d * k; dirty = true; } else if (d !== 0) { cur[key] = target[key]; dirty = true; }
      }
      if (target.marks !== cur.marks) { cur.marks = target.marks; dirty = true; }
      if (dirty) { rebuild(); dirty = false; }
      flipper.rotation.x = cur.flip * Math.PI;
      if (api.autoCool) api.cool(dt);
      const fl = mat.userData.u.uFlash.value;
      fl.y *= Math.exp(-dt * 7);
      mat.userData.u.uHot.value = H.max() > 430 || fl.y > 0.01 ? 1 : 0;
      mat.userData.u.uHeatCol.value.set(H.col);
      mat.userData.u.uTemp.value.set(H.T);
      if (light) {
        // light sits over the heat-weighted centre of the blade
        let sw = 0, su = 0;
        for (let i = 0; i < NH; i++) { const w = H.col[i * 3] + H.col[i * 3 + 1]; sw += w; su += w * (i / (NH - 1)); }
        const uc = sw > 0 ? su / sw : 0.5;
        // two lights either side of the work zone (not on it: the hammer head sits over the hot spot
        // and a light at a few cm would blow out its cheeks)
        api.pointAt(Math.max(0.1, uc - 0.2), workLight.pos); workLight.pos.y += 0.14;
        api.pointAt(Math.min(0.92, uc + 0.42), workLight.pos2); workLight.pos2.y += 0.08;
        const mean = H.mean();
        workLight.color.setRGB(1, 0.24 + 0.16 * Math.min(1, Math.max(0, (mean - 750) / 450)), 0.035 + 0.07 * Math.min(1, Math.max(0, (mean - 900) / 400)));
        workLight.glow = H.glow * Math.min(1, api.length / 0.5 + 0.3);
        if (group.visible) { api.pointAt(0.12, workGlow.uBladeA.value); api.pointAt(0.98, workGlow.uBladeB.value); }
      }
    },
    dispose() { if (!isStatic) engine.removeSystem(sysName); group.removeFromParent(); geo.dispose(); mat.dispose(); finTex.dispose(); tempTex?.dispose(); runeMask?.dispose(); },
  };
  const Y = new THREE.Vector3(0, 1, 0);
  if (light && scene) workLight.ensure(scene);
  const sysName = `workpiece:${group.name}`;
  if (!isStatic) engine.addSystem(sysName, (dt) => { api.update(dt); if (light) workLight.update(dt); }, 310);
  rebuild(); dirty = false;
  api.update(0);
  return api;
}

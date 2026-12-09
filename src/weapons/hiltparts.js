// Finished-weapon hilt metal (look pass A): replaces the hilt step's bent-bar crossguard and smooth
// lathe pommel of SWORDS with shaped, chamfered metal, keeping the same part material, size and place.
//   shapeSwordHilt(hm, parts)   hm = hiltModel(...) after setParts; parts = { guard, pommel } part objects
// Guard: a flat-faced plate seen from the blade's flat (langet tip into the blade, quillons tapering to
// flared, turned ends by style: bar / swept / lobed), extruded with a hard chamfer (faceted normals), plus
// a raised mid-panel on each face (two extra lines of light). Pommel: an eight-sided faceted knob with
// chamfered shoulders (every face flat). The gem pommel keeps its gem.
import * as THREE from 'three';
import { HILT_PARTS } from '../game/data/hilt.js';

const sizeOf = (mesh) => { mesh.geometry.computeBoundingBox(); return mesh.geometry.boundingBox.getSize(new THREE.Vector3()); };

// shape in (sx = along the guard, sy = along the blade, +sy toward the blade) -> hilt local (x = sy, y = sz, z = sx)
const TO_HILT = new THREE.Matrix4().set(0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1);

function guardShape(L, t, tangW, style, k = 1) {
  const curl = style === 'swept' ? 0.55 * t : style === 'lobed' ? 0.18 * t : 0.1 * t;
  const lobe = style === 'lobed' ? 1.5 : style === 'swept' ? 1.0 : 1.15;
  const ew = tangW * 1.7;           // ecusson half width
  const lang = t * 0.9 * k;         // langet tip into the blade
  const s = new THREE.Shape();
  const pts = [];
  // right half, from the langet tip clockwise round to the grip-side point
  pts.push([0, t / 2 + lang]);
  pts.push([ew, t / 2]);
  pts.push([L * 0.45, t * 0.3 + curl * 0.2]);
  pts.push([L * 0.86, t * 0.22 * lobe + curl * 0.75]);
  pts.push([L * 0.97, t * 0.34 * lobe + curl]);
  pts.push([L, t * 0.12 * lobe + curl * 0.9]);
  pts.push([L * 0.97, -t * 0.22 * lobe + curl * 0.6]);
  pts.push([L * 0.86, -t * 0.24 * lobe + curl * 0.45]);
  pts.push([L * 0.45, -t * 0.32 + curl * 0.1]);
  pts.push([ew, -t / 2]);
  pts.push([0, -t / 2 - lang * 0.45]);
  const all = [...pts, ...pts.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  all.forEach(([x, y], i) => (i ? s.lineTo(x * k, y) : s.moveTo(x * k, y)));
  s.closePath();
  return s;
}

function extrude(shape, depth, bevel) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.0005, depth - 2 * bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 1, curveSegments: 3, steps: 1 });
  g.translate(0, 0, -depth / 2 + bevel);
  g.applyMatrix4(TO_HILT);
  g.computeVertexNormals();   // non-indexed: one normal per face (hard chamfers)
  return g;
}

function facetedLathe(prof, sides) {
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), sides).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

const byId = (kind, id) => (typeof id === 'string' ? HILT_PARTS[kind].find((p) => p.id === id) : id);

export function shapeSwordHilt(hm, ids) {
  if (hm.dims.kind !== 'sword') return;
  const parts = { guard: byId('guard', ids?.guard), pommel: byId('pommel', ids?.pommel) };
  const G = hm.parts.guard, P = hm.parts.pommel;
  // ---- guard ----
  const old = G.children[0];
  if (old?.isMesh && parts?.guard) {
    const mat = old.material, sz = sizeOf(old);
    const ec = G.children[1]?.isMesh ? sizeOf(G.children[1]) : null;   // the ecusson box: gt x 1.12, gd x 1.06
    // look B: the guard sized to the blade: clearly wider than the blade, a bit heavier
    const t = (ec ? ec.x / 1.12 : sz.x) * 1.25, d = (ec ? ec.y / 1.06 : sz.y) * 1.15, L = sz.z / 2 * 1.55;
    const tangW = Math.min(L * 0.3, d * 0.45);
    for (const c of [...G.children]) { c.geometry?.dispose(); G.remove(c); }
    const style = parts.guard.look?.style || 'bar';
    const add = (geo) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; G.add(m); return m; };
    add(extrude(guardShape(L, t, tangW, style), d * 0.78, Math.min(0.0028, d * 0.12)));
    // raised mid-panel on both faces (a slimmer copy, a touch thicker)
    add(extrude(guardShape(L * 0.8, t * 0.42, tangW * 0.6, style, 1), d * 0.78 + 0.0026, 0.0011));
  }
  // ---- pommel ----
  const po = P.children[0];
  if (po?.isMesh && parts?.pommel) {
    const mat = po.material, sz = sizeOf(po);
    const PL = sz.x * 1.15, PR = Math.max(sz.y, sz.z) / 2 * 1.3; // look B: pommel sized to the longer guard
    const s = parts.pommel.look?.style || 'disc';
    const prof = s === 'pear'
      ? [[0.0005, 0], [PR * 0.5, 0], [PR * 0.62, PL * 0.1], [PR * 0.9, PL * 0.38], [PR * 0.86, PL * 0.6], [PR * 0.55, PL * 0.9], [PR * 0.32, PL], [0.0005, PL]]
      : s === 'gem'
        ? [[0.0005, PL * 0.3], [PR * 0.62, PL * 0.3], [PR * 0.86, PL * 0.48], [PR * 0.86, PL * 0.66], [PR * 0.55, PL], [0.0005, PL]]
        : s === 'wheel'
          ? [[0.0005, 0], [PR * 0.62, 0], [PR * 1.02, PL * 0.16], [PR * 1.06, PL * 0.3], [PR * 0.94, PL * 0.5], [PR * 1.06, PL * 0.7], [PR * 1.02, PL * 0.84], [PR * 0.62, PL], [0.0005, PL]]
          : [[0.0005, 0], [PR * 0.6, 0], [PR * 0.98, PL * 0.2], [PR, PL * 0.72], [PR * 0.62, PL], [0.0005, PL]];
    const geo = facetedLathe(prof, 8).rotateZ(-Math.PI / 2);
    geo.rotateX(Math.PI / 8);   // a flat facet faces the viewer of the blade's flat
    po.geometry.dispose(); po.geometry = geo;
  }
}

// Runes on the blade flat. The cuts are engraved into the workpiece shader (wp.setRunes: groove +
// element glow, per-slot levels); only the self-drawing guide glyph (show) is still a glowing ribbon
// (child of the workpiece mesh: x along the length from the tang end, z across, y = thickness).
//   const rg = runeGlow(gw, { element })       one per workpiece (kept on gw._runeGlow, persists after the step)
//   rg.slots                                    [{ u (whole-length 0..1), x (m), S (m per rune unit) }]
//   rg.toLocal(slot, rx, ry, out)               rune units -> mesh-local point on the steel
//   rg.toWorld(slot, rx, ry, out)               ... -> world point
//   rg.show(slot, runeId, { reveal 0..1, alpha }) the self-drawing guide glyph (one at a time); rg.hideShow()
//   rg.setCut(slot, strokes)                    the player's cut (rune-unit polylines) at a slot
//   rg.setCutLevel(slot, level, core)           glow of that cut (0 dark groove .. 1 steady .. 3+ flare)
//   rg.setLevel(k)                              all cuts at k x their quality glow (reveal / test cut)
//   rg.dispose()
// gw.runes = { element, color, list: [{ id, name, q, kind, slot, strokes }] } is what the finished
// weapon (src/weapons/) engraves.
import * as THREE from 'three';
import { section, surfT, lengthOf } from '../../workpiece/shape.js';
import { runeSlots } from '../../workpiece/runes.js';
import { RUNES, RUNE_COLOR } from './runesim.js';

const VS = /* glsl */`
attribute float aT; attribute float aE;
varying float vT; varying float vE;
void main() { vT = aT; vE = aE; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const FS = /* glsl */`
uniform vec3 uCol; uniform float uI, uReveal, uCore, uA;
varying float vT; varying float vE;
void main() {
  if (vT > uReveal) discard;
  float e = abs(vE);
  float soft = (1.0 - e * e);
  float core = 1.0 - smoothstep(0.12, 0.5, e);
  float head = smoothstep(0.06, 0.0, uReveal - vT) * step(uReveal, 0.999);
  vec3 c = uCol * 1.5 * soft * soft * (0.6 + 0.4 * core) + vec3(1.0, 0.97, 0.9) * core * (0.3 * uCore + 2.0 * head);
  gl_FragColor = vec4(c * uI * uA, 1.0);
}`;
function glowMat(col) {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(...col) }, uI: { value: 1 }, uReveal: { value: 1 }, uCore: { value: 0.3 }, uA: { value: 1 } },
    vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, toneMapped: false,
  });
}

export function runeGlow(gw, { element = gw.element || 'frost', n = 3 } = {}) {
  if (gw._runeGlow) return gw._runeGlow;
  const v = gw.visual;
  const st = v.shape;
  const group = new THREE.Group(); group.name = 'rune-glow';
  group.userData.noEnv = true;
  v.mesh.add(group);
  const col = RUNE_COLOR[element] || RUNE_COLOR.frost;
  const sec = {};
  let maxHt = 0; for (let i = 0; i <= 120; i++) { section(st, i / 120, sec); maxHt = Math.max(maxHt, sec.ht); }
  const total = lengthOf(st);
  const R = runeSlots(st, n), slots = R.slots, S = R.S;
  const W = Math.max(0.0011, S * 0.085);         // ribbon width (m)

  function toLocal(slot, rx, ry, out = new THREE.Vector3()) {
    const x = slot.x + (rx - 0.5) * slot.S, z = slot.oz + (ry - 0.75) * slot.S;
    const s = Math.max(0, Math.min(1, x / total));
    section(st, s, sec);
    const c = Math.max(-1, Math.min(1, (z - sec.oz) / Math.max(1e-4, sec.hw)));
    const y = maxHt + sec.ht * surfT(sec, c, 1) + 0.00045;
    return out.set(x, y, z);
  }
  function toWorld(slot, rx, ry, out = new THREE.Vector3()) {
    toLocal(slot, rx, ry, out); v.mesh.updateMatrixWorld(true); return v.mesh.localToWorld(out);
  }
  // quad-strip ribbons from rune-unit polylines; aT runs 0..1 over all strokes in order
  function ribbon(slot, polys, width) {
    let total = 0; for (const p of polys) for (let i = 1; i < p.length; i++) total += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    const P = [], A = [], E = [], I = [];
    let acc = 0; const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const poly of polys) {
      if (poly.length < 2) continue;
      // extend both ends a touch (round-ish caps)
      const pts = poly.map(([x, y]) => toLocal(slot, x, y, new THREE.Vector3()));
      const base = P.length / 3;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        a.copy(pts[Math.min(pts.length - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]); a.y = 0;
        if (a.lengthSq() < 1e-12) a.set(1, 0, 0);
        a.normalize(); b.set(-a.z, 0, a.x).multiplyScalar(width / 2);
        let q = p.clone();
        if (i === 0) q.addScaledVector(a, -width * 0.4); if (i === pts.length - 1) q.addScaledVector(a, width * 0.4);
        if (i > 0) acc += Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]);
        const t = total > 0 ? acc / total : 0;
        P.push(q.x + b.x, q.y, q.z + b.z, q.x - b.x, q.y, q.z - b.z); A.push(t, t); E.push(-1, 1);
        if (i > 0) { const k = base + (i - 1) * 2; I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(A, 1));
    g.setAttribute('aE', new THREE.Float32BufferAttribute(E, 1));
    g.setIndex(I);
    return g;
  }
  const mk = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.frustumCulled = false; m.userData.noEnv = true; m.castShadow = false; group.add(m); return m; };

  // the guide glyph (shown while memorising, then a ghost)
  const showMat = glowMat(col); showMat.uniforms.uCore.value = 0.5;
  let showMesh = null;
  // engraved cuts live in the workpiece shader
  const cuts = slots.map(() => ({ strokes: null, level: 0.0, core: 1, q: 1 }));
  const levels = new Array(6).fill(0);
  let levelK = 1;
  const engrave = () => {
    const list = [];
    cuts.forEach((c, i) => { if (c.strokes) list.push({ slot: i, strokes: c.strokes, q: c.q }); });
    v.setRunes({ element, color: col, list, n: slots.length });
  };
  const api = {
    group, slots, S, color: col, element,
    toLocal, toWorld,
    show(slot, runeId, { reveal = 1, alpha = 1 } = {}) {
      if (!showMesh || showMesh.userData.key !== `${slot.i}:${runeId}`) {
        if (showMesh) { showMesh.geometry.dispose(); group.remove(showMesh); }
        showMesh = mk(ribbon(slot, RUNES[runeId].strokes, W * 1.25), showMat, 13);
        showMesh.userData.key = `${slot.i}:${runeId}`;
      }
      showMesh.visible = alpha > 0.003;
      showMat.uniforms.uReveal.value = reveal; showMat.uniforms.uA.value = alpha;
      showMat.uniforms.uI.value = 2.2;
    },
    hideShow() { if (showMesh) showMesh.visible = false; },
    setCut(slot, strokes) {
      const c = cuts[slot.i];
      const polys = strokes.filter((s) => s.length >= 2).map((p) => p.map((q) => [q[0], q[1]]));
      c.strokes = polys.length ? polys : null;
      engrave();
      api.setCutLevel(slot, c.level, c.core);
    },
    setCutLevel(slot, level, core = 0.3) {
      const c = cuts[slot.i]; c.level = level; c.core = core;
      levels[slot.i] = c.strokes ? level * levelK * (1 + 0.25 * core) : 0;
      v.setRuneLevels(levels);
    },
    setQuality(slot, q) { cuts[slot.i].q = q; },
    // all cuts: steady glow by quality, x k (reveal / test cut can push it)
    setLevel(k = 1) {
      levelK = 1;
      for (const s of slots) { const c = cuts[s.i]; api.setCutLevel(s, (0.25 + 1.1 * c.q) * k, 0.25 + 0.3 * c.q); }
    },
    // dispose drops the guide only; keepRunes = false also clears the engraving (cancelled step)
    dispose(keepRunes = !!gw.runes) {
      for (const m of [...group.children]) m.geometry.dispose();
      showMat.dispose();
      if (!keepRunes) v.setRunes(null);
      group.removeFromParent(); gw._runeGlow = null;
    },
  };
  gw._runeGlow = api;
  return api;
}

// Rebuild the steady rune glow from gw.runes (e.g. after the visual was recreated).
export function ensureRuneGlow(gw) {
  if (!gw?.visual || !gw.runes?.list?.length) return null;
  if (gw._runeGlow) return gw._runeGlow;
  const rg = runeGlow(gw, { element: gw.runes.element, n: gw.runes.list.length });
  for (const r of gw.runes.list) { const s = rg.slots[r.slot]; rg.setQuality(s, r.q); rg.setCut(s, r.strokes); }
  rg.setLevel(1);
  return rg;
}

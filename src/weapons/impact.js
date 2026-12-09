// Test-cut impact on the straw dummy, per element (all pooled in weapons/vfx.js + the dummy overlay in
// weapons/dummyfx.js; no lights, no new materials at runtime):
//   FROST     ice shards bursting out and sticking on the dummy for a moment, a cold mist puff, frost
//             creeping over the sackcloth, glints
//   FIRE      a flame slash arc across the dummy, embers, a short burn glow (char + glowing cracks), smoke
//   LIGHTNING a bright forked arc into the dummy, a flash, small arcs crawling over it, sparks
//   none      wood chips and straw, a clean cut mark
// Poor work (power < 0.35): a dull thunk, few chips, a small number, a WEAK CUT label.
//   const im = testImpact({ scene, camera, dummy (Group), point, dir (swing, world), element, power 0..1,
//                           damage, seed, ui = true })
//   im.update(dt)  im.advance(sec) (shots)  im.dispose()   (the cut mark stays until the next hit)
import * as THREE from 'three';
import { getVfx, K } from './vfx.js';
import { dummyFx } from './dummyfx.js';
import { makeRng } from '../core/rng.js';
import { ELEMENTS } from '../game/data/index.js';
import { el as kitEl, uiUrl, kitLayer } from '../minigames/kit/style.js';

let dfx = null, dfxOwner = null;
function dummyOverlay(dummy) {
  if (dfx && dfxOwner === dummy) return dfx;
  dfx?.dispose(); dfx = dummyFx(dummy); dfxOwner = dummy;
  return dfx;
}

// surface points on the dummy near the hit, facing the swing (local to each mesh, so they wobble along)
function surfacePoints(dummy, P, dir, R = 0.26, max = 60, rng) {
  const out = [], v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  dummy.updateMatrixWorld(true);
  dummy.traverse((o) => {
    if (!o.isMesh || o.userData.fxShell || !o.geometry?.attributes?.normal) return;
    const pos = o.geometry.attributes.position, nor = o.geometry.attributes.normal;
    nm.getNormalMatrix(o.matrixWorld);
    const step = Math.max(1, Math.floor(pos.count / 1500));
    for (let i = 0; i < pos.count; i += step) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
      if (v.distanceTo(P) > R) continue;
      n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      if (n.dot(dir) > -0.05) continue;
      out.push({ mesh: o, local: new THREE.Vector3().fromBufferAttribute(pos, i), n: n.clone(), d: v.distanceTo(P) });
    }
  });
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.slice(0, max);
}

export function testImpact({ scene, camera, dummy, point, dir, element = null, power = 0.8, damage = 0, seed = 7, ui = true, still = false }) {
  const vfx = getVfx(scene);
  const rng = makeRng(seed * 13 + 1);
  const weak = power < 0.35;
  const el = weak && power < 0.2 ? null : element;
  const P = point.clone(), D = dir.clone().setY(0).normalize(), UP = new THREE.Vector3(0, 1, 0);
  const S = new THREE.Vector3().crossVectors(D, UP).normalize();   // sideways
  const q = Math.max(0.15, power), nK = weak ? 0.25 : 0.5 + 0.6 * q;
  const R = () => rng() - 0.5;
  const sp = (o) => vfx.spawn({ seed: rng() * 99, ...o });
  const pts = dummy ? surfacePoints(dummy, P, D, 0.28, 80, rng) : [];
  const ov = dummy ? dummyOverlay(dummy) : null;
  ov?.hit({ element: weak ? null : el, point: P, dir: D, power: q, cut: weak ? 0.35 : 0.55 + 0.45 * q });
  const v = new THREE.Vector3();
  // the moment of contact: a flash + a shock ring, in the element colour
  const C = el === 'frost' ? [0.3, 0.62, 1] : el === 'fire' ? [1, 0.5, 0.15] : el === 'lightning' ? [0.85, 0.8, 1] : [1, 0.88, 0.65];
  sp({ kind: K.GLOW, pos: P, size: (weak ? 0.25 : 0.45 + 0.35 * q), col: C, I: weak ? 0.6 : 1.4 + 0.8 * q, life: 0.3, fadeIn: 0.0, fadeOut: 0.9, grow: 1.6 });
  if (!weak) sp({ kind: K.RING, pos: P, size: 0.15, grow: 3.2 * q, col: C, I: 1.1, life: 0.45, fadeIn: 0.0, fadeOut: 0.9 });
  // sparks / spray along the swing
  const nSpark = Math.round((el ? 30 : 14) * nK);
  for (let i = 0; i < nSpark; i++) {
    const vel = v.copy(D).multiplyScalar(1.5 + 3 * rng()).addScaledVector(S, R() * 3.5).addScaledVector(UP, R() * 3 + 0.6);
    sp({ kind: K.STREAK, pos: P, vel, grav: 4, drag: 1.2, w: 0.006, h: 0.008, stretch: 0.035, col: el ? C : [1, 0.8, 0.5], I: 4, life: 0.3 + 0.4 * rng(), fadeIn: 0 });
  }
  let crawl = 0, crawlT = 0, smokeT = 0;
  if (el === 'frost') {
    const n = Math.round(64 * nK);
    for (let i = 0; i < n; i++) {   // shards bursting out
      const vel = v.copy(D).multiplyScalar(1.0 + 3.6 * rng()).addScaledVector(S, R() * 5).addScaledVector(UP, R() * 4 + 1.0).addScaledVector(D, -2.2 * (rng() < 0.35 ? 1 : 0));
      const big = rng() < 0.3;
      sp({ kind: K.SHARD, pos: P.clone().addScaledVector(S, R() * 0.15).addScaledVector(UP, R() * 0.2), vel, grav: 5.5, drag: 0.6, floor: 0.03,
        w: big ? 0.05 : 0.02 + 0.016 * rng(), h: big ? 0.2 : 0.07 + 0.07 * rng(), rot: rng() * 6.28, spin: R() * 10, col: [0.42, 0.7, 1.0], I: 0.9, a: 0.55, life: 1.0 + 0.8 * rng(), fadeIn: 0, fadeOut: 0.3 });
    }
    for (let i = 0; i < Math.min(pts.length, Math.round(40 * nK)); i++) {   // shards stuck in the dummy, pointing out
      const p = pts[i], tilt = Math.atan2(p.n.x, p.n.y) + R() * 0.8;
      sp({ kind: K.SHARD, follow: p.mesh, pos: p.local.clone(), w: 0.02 + 0.02 * rng(), h: 0.07 + 0.12 * rng() * (1 - p.d * 2), rot: tilt, col: [0.45, 0.72, 1.0], I: 0.8, a: 0.7, life: 2.4 + rng(), fadeIn: 0.05, fadeOut: 0.35 });
    }
    for (let i = 0; i < Math.round(12 * nK); i++) {   // cold mist puff
      sp({ kind: K.MIST, pos: P.clone().addScaledVector(S, R() * 0.2).addScaledVector(UP, R() * 0.2), vel: v.copy(D).multiplyScalar(0.3 * rng()).addScaledVector(S, R() * 0.6).addScaledVector(UP, R() * 0.3 - 0.05),
        drag: 1.4, size: 0.25 + 0.2 * rng(), grow: 0.5, col: [0.45, 0.62, 0.9], I: 0.2, a: 0.16, life: 1.6 + rng(), fadeIn: 0.05, fadeOut: 0.7, rot: rng() * 6, spin: R() * 0.6 });
    }
    for (let i = 0; i < Math.round(30 * nK); i++) sp({ kind: K.GLOW, pos: P.clone().addScaledVector(S, R() * 0.5).addScaledVector(UP, R() * 0.5).addScaledVector(D, R() * 0.3), vel: v.set(R() * 0.3, -0.1, R() * 0.3), size: 0.008 + 0.008 * rng(), col: [0.6, 0.85, 1], I: 5, life: 0.8 + rng(), flick: 0.9, delay: rng() * 0.12 });
  } else if (el === 'fire') {
    // flame slash arc: tongues along a diagonal arc across the dummy, sweeping in swing order
    const n = Math.round(22 * nK);
    for (let i = 0; i < n; i++) {
      const f = i / Math.max(1, n - 1), a = (f - 0.5) * 2.2;
      const pos = P.clone().addScaledVector(S, Math.sin(a) * 0.42).addScaledVector(UP, (f - 0.5) * -0.5 + Math.cos(a) * 0.08).addScaledVector(D, -0.05 + 0.1 * Math.cos(a));
      sp({ kind: K.FLAME, pos, vel: v.set(0, 0.5, 0).addScaledVector(D, 0.6), drag: 2, w: 0.09 + 0.08 * rng(), h: 0.2 + 0.16 * rng(), col: [1.0, 0.4, 0.08], I: 3.2, life: 0.45 + 0.25 * rng(), delay: f * 0.08, fadeIn: 0.03, fadeOut: 0.6 });
      sp({ kind: K.GLOW, pos, size: 0.12, col: [1, 0.45, 0.1], I: 2.5, life: 0.3, delay: f * 0.08, fadeIn: 0.02 });
    }
    for (let i = 0; i < Math.round(50 * nK); i++) {   // embers
      const vel = v.copy(D).multiplyScalar(0.5 + 2.2 * rng()).addScaledVector(S, R() * 2.5).addScaledVector(UP, 0.5 + 1.8 * rng());
      sp({ kind: K.STREAK, pos: P.clone().addScaledVector(S, R() * 0.3), vel, grav: -0.4, drag: 1.1, w: 0.005, h: 0.006, stretch: 0.03, col: [1, 0.45, 0.12], I: 8, life: 0.9 + 1.2 * rng(), flick: 0.5, fadeIn: 0 });
    }
    smokeT = 2.2;
  } else if (el === 'lightning') {
    // the bolt: from above-behind the swing into the dummy, forked, three flickers
    const A = P.clone().addScaledVector(D, -0.9).addScaledVector(UP, 0.55).addScaledVector(S, 0.2);
    for (const [dl, I] of [[0, 1], [0.05, 0.7], [0.12, 0.9]]) bolt(A, P.clone().addScaledVector(S, R() * 0.05), 12, 0.09, I, dl);
    for (let i = 0; i < 3; i++) bolt(P, P.clone().addScaledVector(D, 0.4 + 0.3 * rng()).addScaledVector(S, R() * 0.8).addScaledVector(UP, R() * 0.6), 7, 0.06, 0.7, 0.02 * i);
    sp({ kind: K.GLOW, pos: P, size: 1.2, col: [0.85, 0.85, 1], I: 2.5, life: 0.12, fadeIn: 0, fadeOut: 1 });
    crawl = 1.5;
  } else {
    // wood chips + straw + a puff of chaff
    for (let i = 0; i < Math.round((weak ? 8 : 26) * (weak ? 1 : nK)); i++) {
      const vel = v.copy(D).multiplyScalar(0.8 + 2.2 * rng()).addScaledVector(S, R() * 2.8).addScaledVector(UP, 0.6 + 1.8 * rng());
      const straw = rng() < 0.6;
      sp({ kind: K.CHIP, pos: P.clone().addScaledVector(S, R() * 0.1), vel, grav: straw ? 3 : 8, drag: straw ? 2.2 : 0.5, floor: 0.02,
        w: straw ? 0.003 : 0.012 + 0.008 * rng(), h: straw ? 0.05 + 0.04 * rng() : 0.008 + 0.006 * rng(), rot: rng() * 6.28, spin: R() * 18,
        col: straw ? [0.11, 0.085, 0.04] : [0.06, 0.04, 0.025], I: 1, a: 1, life: 1.4 + rng(), fadeIn: 0, fadeOut: 0.25 });
    }
    for (let i = 0; i < (weak ? 2 : 5); i++) sp({ kind: K.SMOKE, pos: P, vel: v.copy(D).multiplyScalar(0.3).addScaledVector(UP, 0.15).addScaledVector(S, R() * 0.4), drag: 1.5, size: 0.12, grow: 0.25, col: [0.05, 0.045, 0.04], I: 1, a: 0.3, life: 1.0, fadeIn: 0.05, fadeOut: 0.7, rot: rng() * 6 });
  }
  function bolt(a, b, n, amp, I, delay = 0, w = 0.012) {
    let p = a.clone();
    for (let i = 1; i <= n; i++) {
      const q2 = new THREE.Vector3().lerpVectors(a, b, i / n);
      if (i < n) q2.addScaledVector(S, R() * amp * 2).addScaledVector(UP, R() * amp * 2).addScaledVector(D, R() * amp);
      sp({ kind: K.SEG, pos: p, end: q2, w, col: [0.82, 0.78, 1.0], I: 7 * I, life: 0.16, delay, fadeIn: 0, fadeOut: 0.5 });
      if (i === Math.floor(n * 0.45) && amp > 0.05) bolt(q2, q2.clone().addScaledVector(UP, -0.25 - 0.2 * rng()).addScaledVector(S, R() * 0.4), 5, amp * 0.6, I * 0.6, delay, w * 0.6);
      p = q2;
    }
  }
  // UI: damage number + strike label
  let dmgEl = null, labEl = null, age = 0;
  if (ui) {
    injectCss();
    const E = el ? ELEMENTS[el] : null;
    dmgEl = kitEl(`wfx-dmg${weak ? ' weak' : ''}${still ? ' wfx-still' : ''}`, `${damage}`);
    dmgEl.style.setProperty('--c', E ? E.color : '#ffe2a0');
    const icon = E ? E.icon : weak ? 'icon_hammer' : 'icon_sharpness';
    const text = weak ? 'Weak Cut' : E ? E.strike : 'Clean Cut';
    labEl = kitEl(`wfx-label${weak ? ' weak' : ''}${still ? ' wfx-still' : ''}`, `<img src="${uiUrl(icon + '.png')}" alt=""><span>${text}</span>`);
  }
  const W = new THREE.Vector3();
  function placeUi() {
    if (!dmgEl) return;
    W.copy(P).addScaledVector(UP, 0.42 + age * 0.22).addScaledVector(S, -0.28).project(camera);
    dmgEl.style.left = `${((W.x + 1) / 2) * 100}%`; dmgEl.style.top = `${((1 - W.y) / 2) * 100}%`;
    dmgEl.style.opacity = Math.max(0, Math.min(1, 2.2 - age * 0.7));
    if (labEl) labEl.style.opacity = Math.max(0, Math.min(1, 2.6 - age * 0.8));
  }
  function tick(dt) {
    age += dt;
    ov?.update(dt);
    if (crawl > 0 && pts.length) {   // small arcs crawling over the dummy
      crawl -= dt; crawlT -= dt;
      if (crawlT <= 0) {
        crawlT = 0.05 + 0.05 * rng();
        const a = pts[Math.floor(rng() * pts.length)], b = pts[Math.floor(rng() * pts.length)];
        const A = a.mesh.localToWorld(a.local.clone()).addScaledVector(a.n, 0.01), B = b.mesh.localToWorld(b.local.clone()).addScaledVector(b.n, 0.01);
        if (A.distanceTo(B) < 0.3) bolt(A, B, 5, 0.025, 0.5 * Math.min(1, crawl), 0, 0.005);
      }
    }
    if (smokeT > 0) {
      smokeT -= dt;
      if (rng() < dt * 14) sp({ kind: K.SMOKE, pos: P.clone().addScaledVector(S, R() * 0.25).addScaledVector(UP, R() * 0.2), vel: v.set(R() * 0.1, 0.35 + 0.2 * rng(), R() * 0.1), drag: 0.5, size: 0.1, grow: 0.22, col: [0.04, 0.035, 0.03], I: 1, a: 0.35, life: 2.2, fadeIn: 0.3, fadeOut: 0.6, rot: rng() * 6, spin: R() * 0.5 });
    }
    placeUi();
  }
  placeUi();
  return {
    update: tick,
    advance(sec, dt = 1 / 60) { for (let t = 0; t < sec - 1e-6; t += dt) { const d = Math.min(dt, sec - t); tick(d); vfx.advance(d); } placeUi(); },
    get age() { return age; },
    dispose() { dmgEl?.remove(); labEl?.remove(); },
  };
}

let css = false;
function injectCss() {
  if (css) return; css = true; kitLayer();
  const st = document.createElement('style'); st.id = 'wfx-css';
  st.textContent = `
.wfx-dmg { position: absolute; transform: translate(-50%, -50%); font-size: calc(var(--hs-u) * 5.2); font-weight: 700; letter-spacing: 0.02em; color: var(--c);
  text-shadow: 0 0 calc(var(--hs-u) * 1.2) var(--c), 0 0 calc(var(--hs-u) * 0.3) rgba(255,255,255,0.6), 0 3px 0 #0a1020; animation: wfx-punch 0.5s cubic-bezier(.2,1.7,.4,1) both; }
.wfx-dmg.weak { font-size: calc(var(--hs-u) * 2.8); color: #c8b8a0; text-shadow: 0 2px 0 #000; }
@keyframes wfx-punch { from { transform: translate(-50%, -50%) scale(2.2); opacity: 0; } to { transform: translate(-50%, -50%) scale(1); opacity: 1; } }
.wfx-label { position: absolute; left: 77%; top: 15%; /* look B: up and right of the impact, clear of the client and the dummy in the side-on yard view */ transform: translate(-50%, -50%); display: flex; align-items: center; animation: wfx-in 0.3s ease-out both;
  filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.6) rgba(0,0,0,0.7)); }
@keyframes wfx-in { from { opacity: 0; transform: translate(-50%, -30%) scale(0.9); } to { opacity: 1; transform: translate(-50%, -50%); } }
.wfx-label img { position: relative; z-index: 2; width: calc(var(--hs-u) * 4.4); height: calc(var(--hs-u) * 4.4); padding: calc(var(--hs-u) * 1.1);
  background: url(${uiUrl('medallion.png')}) center / contain no-repeat; }
.wfx-label span { margin-left: calc(var(--hs-u) * -1.4); padding: calc(var(--hs-u) * 0.55) calc(var(--hs-u) * 3) calc(var(--hs-u) * 0.55) calc(var(--hs-u) * 2.6);
  border-style: solid; border-width: calc(var(--hs-u) * 0.42) calc(var(--hs-u) * 1.7); border-image: url(${uiUrl('banner_label.png')}) 16 64 16 64 fill / auto stretch;
  font-size: calc(var(--hs-u) * 2.1); font-variant: small-caps; letter-spacing: 0.06em; color: #f6e6c0; text-shadow: 0 1px 0 #000; white-space: nowrap; }
.wfx-label.weak { filter: grayscale(0.8) brightness(0.85); }
.wfx-still, .wfx-still * { animation-duration: 0s !important; animation-delay: 0s !important; }`;
  document.head.appendChild(st);
}

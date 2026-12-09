// The finished-weapon reveal (docs/ref/4-reveal.png): the room dims, the weapon rises over the anvil and
// turns slowly in a staged cool key + strong rim, a light shaft falls on it, the runes light one by one
// in the element colour (pulsing on the beat), the element effect blooms, then the grade lands: a soft
// light burst + a ring of motes, the grade stamp, the name banner, stat lines counting up, the stinger
// (flow emits order:reveal at onLand). Bigger grades = more light, more particles, a longer hold; a
// flawed piece gets a muted presentation (no burst, dim key, grey stamp; its bends show on the model).
//   const rv = createReveal({ scene, camera, fw, grade, stats, flaws, onLand })
//   rv.view (camera view for camMove)  rv.play()  rv.update(dt)  rv.seek(T)  rv.skip()  rv.done  rv.T
//   rv.peak (the hero frame time)  rv.duration  rv.dispose()
//   revealLights(scene)   the staged key spot (added once at boot by prewarm; intensity 0 otherwise)
//   weaponName(desc, gradeId)   generated name ("Frostbrand Longsword")
// Never adds or removes lights: the key spot is permanent, the rim borrows stationLamp; the room dims by
// intensity (fire level, ambient, spills).
import * as THREE from 'three';
import { getVfx, K, createShaft } from './vfx.js';
import { lights, setFireLevel, getFireLevel, setRoomDim } from '../world/lighting.js';
import { post } from '../core/post.js';
import { stationLamp } from '../minigames/kit/prewarm.js';
import { HILT_STUDIO } from '../minigames/hilt/meshes.js';
import { el as kitEl, uiUrl, kitLayer } from '../minigames/kit/style.js';
import { beat } from '../core/beat.js';
import { events } from '../core/events.js';
import { mgInput } from '../minigames/kit/input.js';
import { makeRng } from '../core/rng.js';
import { STATS, STAT_LABELS, STAT_ICONS, WEAPONS, ELEMENTS, GRADES, GRADE_INDEX } from '../game/data/index.js';

export const REVEAL_AT = new THREE.Vector3(0.3, 1.1, -0.12);   // over the anvil face
const BACK = new THREE.Vector3(-0.45, 0.2, 0.89).normalize();  // camera side: the forge sits left of frame
const EL_COL = { frost: [0.55, 0.8, 1.0], fire: [1.0, 0.45, 0.12], lightning: [0.8, 0.76, 1.0] };

let key = null;
export function revealLights(scene) {
  if (!key) {
    key = new THREE.SpotLight(0xdde8ff, 0, 3.0, 0.42, 0.7, 2); key.name = 'reveal-key'; key.castShadow = false;
    key.position.set(0, 10, 0); key.target.position.set(0, 0, 0);
  }
  if (scene && key.parent !== scene) { scene.add(key, key.target); }
  return key;
}

// ---- names ----
const PREFIX = {
  frost: ['Frostbrand', 'Rimefang', 'Winterbite', 'Hoarfrost', 'Icevein', 'Northmourn'],
  fire: ['Emberbrand', 'Cinderfang', 'Ashheart', 'Hearthflame', 'Coalbite', 'Sunforge'],
  lightning: ['Stormcaller', 'Thunderbite', 'Skyrend', 'Galebrand', 'Sparkfang', 'Stormwake'],
  none: ['Oathkeeper', 'Greywarden', 'Steadfast', 'Hearthguard', 'True North', 'Ironvow'],
};
const MID = { frost: ['Rimed', 'Frost-kissed', 'Winter'], fire: ['Ember', 'Smouldering', 'Flame-touched'], lightning: ['Storm', 'Crackling', 'Thunder-touched'], none: ['Keen', 'Tempered', 'Honest'] };
const LOW = { crude: ['Crude', 'Rough', 'Lumpen'], common: ['Plain', 'Serviceable', 'Workaday'] };
export function weaponName(d, gradeId = 'common') {
  const type = WEAPONS[d.type]?.label || 'Blade', el = d.element || d.runes?.element || 'none';
  const r = makeRng((d.seed || 7) * 31 + (GRADE_INDEX[gradeId] || 0));
  const pick = (a) => a[Math.floor(r() * a.length)];
  const gi = GRADE_INDEX[gradeId] ?? 1;
  if (gi >= 4) return `${pick(PREFIX[el] || PREFIX.none)} ${type}`;
  if (gi >= 2) return `${pick(MID[el] || MID.none)} ${type}`;
  return `${pick(LOW[gradeId] || LOW.common)} ${el !== 'none' ? `${ELEMENTS[el]?.label || ''} ` : ''}${type}`;
}
const STEEL = { common: 'Bloomery iron', fine: 'Fine steel', master: 'Damascus steel' };

// ---- the reveal ----
export function createReveal({ scene, camera, fw, grade, stats = {}, flaws = [], onLand = null, fast = false, shot = false }) {
  const gi = GRADE_INDEX[grade?.id] ?? 1;
  const flawed = gi <= 0 || flaws.length >= 2;
  const big = gi >= 4, el = fw.element || null;
  const col = el ? EL_COL[el] : [1.0, 0.86, 0.6];
  const rng = makeRng((fw.desc?.seed || 3) * 17 + 5);
  const vfx = getVfx(scene);
  const L = fw.length || 1;
  // staging: pivot over the anvil, the weapon diagonal (tip low-left, hilt high-right) facing the camera
  const pivot = new THREE.Group(); pivot.name = 'reveal-pivot';
  pivot.position.copy(REVEAL_AT);
  const holder = new THREE.Group(); pivot.add(holder);
  const yaw0 = Math.atan2(BACK.x, BACK.z);
  const o = fw.object;
  o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.setScalar(1);
  const tilt = fw.type === 'axe' ? Math.PI / 2 + 0.55 : Math.PI / 2 + 0.36;
  o.rotation.set(0, 0, tilt);
  const mid = new THREE.Vector3().addVectors(fw.anchors.tip, fw.anchors.butt).multiplyScalar(0.5).applyEuler(o.rotation);
  o.position.copy(mid).multiplyScalar(-1);
  holder.add(o);
  scene.add(pivot);
  // camera view: back along BACK by a distance that frames the weapon's diagonal at ~78 % of the width
  const fov = 40, aspect = (innerWidth || 16) / (innerHeight || 9);
  const across = L * Math.abs(Math.cos(tilt - Math.PI / 2)) + 0.05;
  const dist = Math.max(0.42, across / (0.76 * 2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect));
  const camPos = REVEAL_AT.clone().addScaledVector(BACK, dist);
  const target = REVEAL_AT.clone().add(new THREE.Vector3(0, -0.035 * dist, 0));
  const view = { pos: camPos.toArray(), target: target.toArray(), fov };

  // lights: key from above-front-right, the rim (stationLamp) behind-above in a cold tone
  const keyL = revealLights(scene);
  // closer + short reach (round 7): lights the weapon and the anvil, falls off before the wall behind
  keyL.position.copy(REVEAL_AT).add(new THREE.Vector3(0.55, 1.5, 0.35).normalize().multiplyScalar(1.2));
  keyL.distance = 1.9;
  keyL.target.position.copy(REVEAL_AT); keyL.target.updateMatrixWorld();
  keyL.color.set(el === 'fire' ? 0xffe6cc : el === 'frost' ? 0xe6ecf8 : el === 'lightning' ? 0xe0dcff : 0xe8ecf4);   // look A: the key carries the element's tint
  const rim = stationLamp(scene);
  const rim0 = { col: rim.color.clone(), dist: rim.distance, pos: rim.position.clone(), I: rim.intensity };
  rim.position.copy(REVEAL_AT).addScaledVector(BACK, -0.55).add(new THREE.Vector3(0.1, 0.45, 0));
  rim.color.setRGB(...(el ? col : [0.75, 0.85, 1.0])); rim.distance = 1.35; // short: rims the blade and throws the element colour on the anvil face, not the chimney wall behind
  const shaft = createShaft(scene);
  const sTop = REVEAL_AT.clone().add(new THREE.Vector3(0.75, 2.3, -0.55)), sBot = REVEAL_AT.clone().add(new THREE.Vector3(-0.08, -0.4, 0.05));
  // room dim (by intensity only)
  // round 7: about 1.75 stops down on the room (fire key / bounce / lanterns / practicals x0.3, ambient,
  // spills and haze likewise); the firebox glow and flames stay, so the forge is a warm glow behind.
  const hazeU = post.haze?.uniforms?.get('uDensity');
  const dim0 = { moon: lights.moon?.intensity ?? 0, fire: getFireLevel(), amb: lights.nightAmb?.intensity ?? 0, door: lights.doorSpill?.intensity ?? 0, win: lights.winSpill?.intensity ?? 0, haze: hazeU?.value ?? 0 };
  const setDim = (k) => {
    setFireLevel(dim0.fire * (1 - 0.12 * k));
    setRoomDim(1 - 0.7 * k);
    if (lights.nightAmb) lights.nightAmb.intensity = dim0.amb * (1 - 0.7 * k);
    if (lights.doorSpill) lights.doorSpill.intensity = dim0.door * (1 - 0.65 * k);
    if (lights.winSpill) lights.winSpill.intensity = dim0.win * (1 - 0.65 * k);
    if (hazeU) hazeU.value = dim0.haze * (1 - 0.7 * k);
    if (lights.moon) lights.moon.intensity = dim0.moon * (1 - 0.6 * k);
    post.setGradeSat?.(1 - 0.28 * k);
    post.setGradeCon?.(1 + 0.22 * k, 1 - k);   // final tune: deeper blacks and more contrast behind the weapon (reveal only)   // look A: the room behind goes quieter in colour; the weapon's emission carries the hue
  };

  // timeline (s)
  const runes = (fw.blade?.runes?.list || []).slice().sort((a, b) => a.slot - b.slot);
  const runeStep = 0.34;
  const tRunes = 0.75, tLand = Math.max(1.7, tRunes + runes.length * runeStep + 0.35);
  const hold = [1.9, 2.2, 2.6, 3.0, 3.6, 4.2][gi] ?? 2.4;
  const duration = tLand + hold;
  const peak = tLand + 0.5;
  const lightK = flawed ? 0.55 : 0.8 + 0.12 * gi;
  const partK = flawed ? 0.3 : 0.4 + 0.22 * gi;
  const edge = fw.edge || [];

  // UI
  const g = GRADES[gi] || GRADES[1];
  const name = weaponName(fw.desc || { type: fw.type, element: el }, g.id);
  const sub = `${STEEL[fw.desc?.steel] || 'Steel'}${el ? ` &middot; ${ELEMENTS[el].label}` : ''}`;
  injectCss();
  const root = kitEl(`rv${flawed ? ' flawed' : ''}${big ? ' big' : ''}${shot ? ' still' : ''}`, `
    <div class="rv-grade" style="--gc:${g.color}"><div class="rv-seal"><b>${g.letter}</b></div><div class="rv-gplate"><span>${g.label}</span></div></div>
    <div class="rv-name"><small>${sub}</small><div class="rv-banner"><span>${name}</span></div></div>
    <div class="rv-stats">${STATS.filter((s) => s !== 'element' || el).map((s) => `<div class="rv-stat" data-s="${s}"><img src="${uiUrl(STAT_ICONS[s] + '.png')}" alt=""><span>${STAT_LABELS[s]}</span><i><em></em></i><b>0</b></div>`).join('')}</div>
    <div class="rv-skip"></div>`);
  const statEls = [...root.querySelectorAll('.rv-stat')].map((e) => ({ e, s: e.dataset.s, b: e.querySelector('b'), bar: e.querySelector('em') }));

  let T = 0, playing = false, landed = false, done = false, lastRune = -1, emitAcc = 0, glintAcc = 0, arcAcc = 0;
  const v = new THREE.Vector3(), w = new THREE.Vector3();
  const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

  function edgeWorld(i, out) { const e = edge[i]; out.copy(e.p); o.localToWorld(out); return out; }
  function land() {
    landed = true;
    root.classList.add('landed');
    onLand?.();
    if (flawed) return;
    const s = 0.6 + 0.25 * gi;
    // look A: a small, quick flash and a few fine glints (big soft orbs swamped the blade)
    vfx.spawn({ kind: K.GLOW, pos: REVEAL_AT, size: 0.16 * s, col: [1, 0.95, 0.85], I: 0.55 + 0.15 * gi, life: 0.25, fadeIn: 0.02, fadeOut: 0.9, grow: 0.3 });
    const n = Math.round(6 + 4 * gi);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng() * 0.2, sp = 0.55 + 0.35 * rng();
      const gold = big && i % 2 === 0;
      vfx.spawn({ kind: K.GLOW, pos: v.set(REVEAL_AT.x + Math.cos(a) * 0.08, REVEAL_AT.y + (rng() - 0.5) * 0.04, REVEAL_AT.z + Math.sin(a) * 0.08),
        vel: w.set(Math.cos(a) * sp, 0.12 + rng() * 0.15, Math.sin(a) * sp), drag: 1.6, grav: -0.05, size: 0.0035 + 0.003 * rng(),
        col: gold ? [1, 0.78, 0.4] : (el ? col : [1, 0.9, 0.7]), I: 3.5 + 1.5 * rng(), life: 1.6 + rng() * 0.9, flick: 0.3, seed: rng() * 99 });
    }
    if (el === 'lightning') bolt(1.4);
  }
  function bolt(I = 1) {   // a forked arc from the tip down into the anvil face
    const a = v.copy(fw.anchors.tip); o.localToWorld(a);
    const b = new THREE.Vector3(a.x + 0.05, REVEAL_AT.y - 0.33, a.z + 0.02);
    jag(a, b, 9, 0.035, I, 0.18, 0.0035);
  }
  function jag(a, b, n, amp, I, life, w0 = 0.006) {
    let p = a.clone();
    for (let i = 1; i <= n; i++) {
      const q = new THREE.Vector3().lerpVectors(a, b, i / n);
      if (i < n) q.add(new THREE.Vector3((rng() - 0.5) * amp, (rng() - 0.5) * amp, (rng() - 0.5) * amp));
      vfx.spawn({ kind: K.SEG, pos: p, end: q, w: w0, col: [0.82, 0.78, 1.0], I: 4 * I, life, fadeIn: 0.0, fadeOut: 0.6, seed: rng() * 99 });
      if (i === Math.floor(n / 2) && amp > 0.02) jag(q, q.clone().add(new THREE.Vector3((rng() - 0.5) * 0.12, -0.08 - rng() * 0.06, (rng() - 0.5) * 0.06)), 4, amp * 0.6, I * 0.6, life, w0 * 0.7);
      p = q;
    }
  }
  // the element effect, continuous; k = strength
  function emit(dt, k) {
    if (!edge.length || k <= 0) return;
    emitAcc += dt * k * partK;
    const rate = el === 'frost' ? 9 : el === 'fire' ? 22 : el === 'lightning' ? 14 : 5;
    while (emitAcc > 1 / rate) {
      emitAcc -= 1 / rate;
      const i = Math.floor(rng() * edge.length); edgeWorld(i, v);
      const n = edge[i].n.clone().transformDirection(o.matrixWorld);
      if (el === 'frost') {
        vfx.spawn({ kind: K.MIST, pos: v.addScaledVector(n, 0.02), vel: w.copy(n).multiplyScalar(0.05).add(new THREE.Vector3(0, -0.035, 0)), drag: 0.4,
          size: 0.035 + 0.04 * rng(), grow: 0.02, col: [0.55, 0.72, 0.98], I: 0.05, a: 0.018, life: 2.4 + rng(), fadeIn: 0.5, fadeOut: 0.6, rot: rng() * 6, spin: (rng() - 0.5) * 0.3, seed: rng() * 99 });
        if (rng() < 0.5) vfx.spawn({ kind: K.GLOW, pos: edgeWorld(i, w), vel: n.clone().multiplyScalar(0.02).add(new THREE.Vector3(0, -0.02, 0)), size: 0.0022 + 0.002 * rng(), col: [0.7, 0.88, 1], I: 4.5, life: 0.9 + rng(), flick: 0.8, seed: rng() * 99 });
      } else if (el === 'fire') {
        vfx.spawn({ kind: K.FLAME, follow: o, pos: edge[i].p.clone().addScaledVector(edge[i].n, 0.006), w: 0.007 + 0.006 * rng(), h: 0.012 + 0.014 * rng(), col: [1.0, 0.3, 0.05], I: 0.9, life: 0.35 + 0.3 * rng(), fadeIn: 0.08, fadeOut: 0.6, seed: rng() * 99 });
        // look B: embers are small glowing motes (round, flickering), not streaks
        if (rng() < 0.5) vfx.spawn({ kind: K.GLOW, pos: edgeWorld(i, w), vel: new THREE.Vector3((rng() - 0.5) * 0.1, 0.18 + 0.22 * rng(), (rng() - 0.5) * 0.1), grav: -0.25, drag: 0.8, size: 0.0024 + 0.0018 * rng(), col: [1, 0.42, 0.1], I: 5, life: 0.9 + rng(), flick: 0.7, seed: rng() * 99 });
      } else if (el === 'lightning') {
        vfx.spawn({ kind: K.STREAK, pos: v, vel: n.clone().multiplyScalar(0.6 + rng()).add(new THREE.Vector3((rng() - 0.5), (rng() - 0.5), 0)), grav: 2, drag: 1, w: 0.0018, h: 0.0025, stretch: 0.03, col: [0.85, 0.8, 1], I: 7, life: 0.25 + 0.2 * rng(), seed: rng() * 99 });
      } else {
        vfx.spawn({ kind: K.GLOW, pos: v, vel: w.set(0, 0.04, 0), size: 0.005 + 0.005 * rng(), col: [1, 0.85, 0.6], I: 4, life: 1.2, flick: 0.6, seed: rng() * 99 });
      }
    }
    if (el === 'lightning') {
      arcAcc += dt * k * partK;
      if (arcAcc > 0.09) {
        arcAcc = 0;
        const i0 = Math.floor(rng() * edge.length), i1 = Math.min(edge.length - 1, i0 + 2 + Math.floor(rng() * 6));
        const a = edgeWorld(i0, new THREE.Vector3()), b = edgeWorld(i1, new THREE.Vector3());
        const n = edge[i0].n.clone().transformDirection(o.matrixWorld);
        jag(a, b.addScaledVector(n, 0.03 * rng()), 6, 0.025, 0.8 + 0.3 * gi / 5, 0.1, 0.0025);
      }
    }
    if (el === 'frost' || !el) {   // ice glints sitting on the steel
      glintAcc += dt * k * partK * 4;
      while (glintAcc > 1) { glintAcc -= 1; const i = Math.floor(rng() * edge.length); const e = edge[i];
        vfx.spawn({ kind: K.STREAK, follow: o, pos: e.p.clone().lerp(new THREE.Vector3(0, e.p.y, 0), rng() * 0.8), vel: new THREE.Vector3(0, 0, 0), w: 0.012, h: 0.0012, rot: 0.8, col: el ? [0.85, 0.95, 1] : [1, 0.95, 0.85], I: 7, life: 0.35, fadeIn: 0.1, fadeOut: 0.6, seed: rng() * 99 });
        vfx.spawn({ kind: K.STREAK, follow: o, pos: e.p.clone().lerp(new THREE.Vector3(0, e.p.y, 0), rng() * 0.8), vel: new THREE.Vector3(0, 0, 0), w: 0.0012, h: 0.012, rot: 0, col: el ? [0.85, 0.95, 1] : [1, 0.95, 0.85], I: 5, life: 0.3, fadeIn: 0.1, fadeOut: 0.6, seed: rng() * 99 });
      }
    }
  }

  function apply(dt) {
    const tIn = ease(T / 0.8);
    const outK = done ? 0 : 1;
    setDim(tIn * outK);
    // weapon: rise + slow turn into broadside, then keep turning gently
    const r = ease(T / 1.3);
    pivot.position.y = REVEAL_AT.y - 0.16 * (1 - r) + 0.006 * Math.sin(T * 1.7);
    pivot.rotation.y = yaw0 - 1.05 * (1 - ease(T / tLand)) + 0.035 * Math.max(0, T - tLand) + 0.03 * Math.sin(T * 0.6);
    pivot.updateMatrixWorld(true);
    // light: key + rim + shaft ramp in; spike at the landing
    const spike = landed && !flawed ? Math.exp(-(T - tLand) * 5) : 0;
    keyL.intensity = (14 * tIn + 30 * spike) * 0.7 * lightK * outK;
    rim.intensity = (6 * tIn + 10 * spike) * 1.6 * lightK * outK * (el === 'fire' ? 0.8 : 1);
    shaft.set(sTop, sBot, 0.06, 0.42, el === 'fire' ? [1.0, 0.82, 0.62] : [0.62, 0.74, 1.0], (0.16 + 0.05 * gi + 0.3 * spike) * 0.4 * tIn * outK * (flawed ? 0.5 : 1));
    shaft.tick(T);
    // runes one by one, then a pulse on every beat
    const bp = ((beat.now() / beat.spb) % 1 + 1) % 1, pulse = 1 + (flawed ? 0.1 : 0.35) * Math.exp(-bp * 5);
    const lv = new Array(6).fill(0);
    runes.forEach((rr, i) => {
      const t0 = tRunes + i * runeStep, k = Math.min(1, Math.max(0, (T - t0) / 0.16));
      if (k > 0 && i > lastRune) { lastRune = i; if (!shot) kitSfx('rune-node', { element: el || 'none', index: i }); }
      const flash = Math.exp(-Math.max(0, T - t0) * 6) * 1.4 * (k > 0 ? 1 : 0);
      const flick = flawed ? 0.65 + 0.35 * Math.sin(T * 23 + i * 7) : 1;
      lv[rr.slot] = (0.25 + 1.1 * (rr.q ?? 0.8)) * (k * (1.5 + 0.12 * gi) * pulse + flash) * flick * (landed ? 1 + 0.6 * spike : 1);
    });
    if (fw.blade?.setRuneLevels) fw.blade.setRuneLevels(lv);
    const su = fw.blade?.mesh?.material?.userData?.u?.uStudio; if (su) su.value = (0.22 + (flawed ? 0.3 : 0.58) * tIn) * outK + 0.22 * (1 - outK);
    HILT_STUDIO.value = (0.22 + (flawed ? 0.25 : 0.6) * tIn) * outK + 0.22 * (1 - outK);
    if (el === 'frost') fw.blade?.setRime(Math.min(1, 0.4 + 0.5 * ease((T - tRunes) / 1.5)));
    fw.setElementFx(0.4 + 0.8 * ease((T - tRunes) / 1.2));
    if (dt > 0) emit(dt, ease((T - tRunes + 0.3) / 1.0) * (1 + 1.5 * spike));
    // UI
    if (landed) {
      const k = Math.min(1, Math.max(0, (T - tLand - 0.45) / 1.0));
      for (const s of statEls) { const val = Math.round(100 * (stats[s.s] ?? 0) * (shot ? 1 : ease(k))); s.b.textContent = val; s.bar.style.width = `${val}%`; }
    }
  }
  function kitSfx(name, opts) { events.emit('sfx', { name, ...opts }); }

  const api = {
    view, pivot, peak, duration, name,
    get T() { return T; }, get done() { return done; },
    play() { playing = true; root.querySelector('.rv-skip').innerHTML = ''; return api; },
    update(dt) {
      if (!playing || done) return;
      const sc = fast ? 3 : 1;
      const prev = T; T += dt * sc;
      if (!landed && T >= tLand) land();
      if (T > 0.9 && prev <= 0.9 && !shot) root.querySelector('.rv-skip').innerHTML = `${kitPrompt()} skip`;
      apply(dt * sc);
      if (T >= duration) api.finish();
    },
    // jump to time T (shots): simulates the particles on the way so the frame looks lived-in
    seek(to, dt = 1 / 60) {
      playing = true;
      while (T < to - 1e-6) { const d = Math.min(dt, to - T); T += d; if (!landed && T >= tLand) land(); apply(d); vfx.advance(d); }
      apply(0); vfx.advance(0);
      return api;
    },
    skip() { if (T > 0.9) api.finish(); },
    get landed() { return landed; },
    finish() { if (done) return; if (!landed) land(); done = true; setDim(0); keyL.intensity = 0; rim.intensity = 0; shaft.set(sTop, sBot, 0, 0, null, 0); api.onDone?.(); },
    dispose() {
      if (!done) { done = true; }
      setDim(0); setFireLevel(dim0.fire);
      keyL.intensity = 0; rim.intensity = rim0.I; rim.color.copy(rim0.col); rim.distance = rim0.dist; rim.position.copy(rim0.pos);
      shaft.dispose(); root.remove();
      o.removeFromParent(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0);
      pivot.removeFromParent();
      fw.setRuneGlow(1); fw.setElementFx(1);
      const su = fw.blade?.mesh?.material?.userData?.u?.uStudio; if (su) su.value = 0.22; HILT_STUDIO.value = 0.22;
    },
  };
  return api;
}
function kitPrompt() { return mgInput.prompt?.('primary') || '<span class="rv-key">LMB</span>'; }

let css = false;
function injectCss() {
  if (css) return; css = true;
  kitLayer();
  const st = document.createElement('style'); st.id = 'rv-css';
  st.textContent = `
.rv { position: absolute; inset: 0; background: radial-gradient(ellipse 70% 62% at 50% 52%, transparent 40%, rgba(4,3,8,0.62) 100%); animation: rv-fade 0.8s ease-out both; }
@keyframes rv-fade { from { opacity: 0; } to { opacity: 1; } }
.rv-grade { position: absolute; left: calc(var(--hs-u) * 2.2); top: calc(var(--hs-u) * 2); display: flex; align-items: center; opacity: 0; }
.rv-seal { position: relative; z-index: 2; width: calc(var(--hs-u) * 9.5); height: calc(var(--hs-u) * 9.5); background: url(${uiUrl('stamp_grade.png')}) center / contain no-repeat;
  display: flex; align-items: center; justify-content: center; filter: drop-shadow(0 calc(var(--hs-u) * 0.4) calc(var(--hs-u) * 0.8) rgba(0,0,0,0.75)); }
.rv-seal b { font-size: calc(var(--hs-u) * 4.4); line-height: 1; color: #ffe9b0; text-shadow: 0 2px 0 #3a1a00, 0 0 calc(var(--hs-u) * 1.2) var(--gc); }
.rv-gplate { margin-left: calc(var(--hs-u) * -2.2); padding: calc(var(--hs-u) * 1.1) calc(var(--hs-u) * 3.2) calc(var(--hs-u) * 1.1) calc(var(--hs-u) * 3.4);
  background: url(${uiUrl('panel_parchment.png')}) center / 100% 100% no-repeat; filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.7) rgba(0,0,0,0.7)); }
.rv-gplate span { font-size: calc(var(--hs-u) * 2.7); font-variant: small-caps; letter-spacing: 0.06em; color: #2a1405; font-weight: 700; }
.rv.landed .rv-grade { animation: rv-stamp 0.55s cubic-bezier(.3,1.7,.5,1) both; }
@keyframes rv-stamp { 0% { opacity: 0; transform: scale(1.9) rotate(-8deg); } 60% { opacity: 1; } 100% { opacity: 1; transform: scale(1) rotate(-2deg); } }
.rv-name { position: absolute; left: 50%; bottom: calc(var(--hs-u) * 3.2); transform: translateX(-50%); text-align: center; opacity: 0; }
.rv-name small { display: block; font-size: calc(var(--hs-u) * 1.05); letter-spacing: 0.32em; text-transform: uppercase; color: var(--hs-brass-hi); text-shadow: 0 1px 2px #000; margin-bottom: calc(var(--hs-u) * 0.4); }
.rv-banner { display: inline-block; padding: calc(var(--hs-u) * 0.7) calc(var(--hs-u) * 4.2); border-style: solid; border-width: calc(var(--hs-u) * 0.55) calc(var(--hs-u) * 2.2);
  border-image: url(${uiUrl('banner_label.png')}) 16 64 16 64 fill / auto stretch; filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.8) rgba(0,0,0,0.8)); }
.rv-banner span { font-size: calc(var(--hs-u) * 2.5); font-variant: small-caps; letter-spacing: 0.06em; color: #f6e6c0; text-shadow: 0 2px 0 #000, 0 0 calc(var(--hs-u) * 1) rgba(255,200,120,0.25); white-space: nowrap; }
.rv.landed .rv-name { animation: rv-up 0.5s 0.25s ease-out both; }
@keyframes rv-up { from { opacity: 0; transform: translate(-50%, 30%); } to { opacity: 1; transform: translate(-50%, 0); } }
.rv-stats { position: absolute; right: calc(var(--hs-u) * 2.4); bottom: calc(var(--hs-u) * 3.4); width: calc(var(--hs-u) * 22); padding: calc(var(--hs-u) * 1) calc(var(--hs-u) * 1.4);
  background: linear-gradient(180deg, rgba(30,20,12,0.82), rgba(14,9,6,0.86)); border: 1px solid var(--hs-brass-lo); box-shadow: inset 0 0 0 1px #000, 0 4px 14px rgba(0,0,0,0.6); opacity: 0; }
.rv-stat { display: grid; grid-template-columns: calc(var(--hs-u) * 1.7) calc(var(--hs-u) * 8.6) 1fr calc(var(--hs-u) * 2.6); align-items: center; gap: calc(var(--hs-u) * 0.5); font-size: calc(var(--hs-u) * 1.05); color: var(--hs-text); line-height: 1.7; }
.rv-stat img { width: calc(var(--hs-u) * 1.6); height: calc(var(--hs-u) * 1.6); }
.rv-stat i { height: calc(var(--hs-u) * 0.5); background: rgba(255,230,180,0.12); box-shadow: inset 0 0 0 1px rgba(200,160,80,0.35); }
.rv-stat em { display: block; height: 100%; width: 0; background: linear-gradient(90deg, #8a5a1a, #f0c050); }
.rv-stat b { text-align: right; color: var(--hs-brass-hi); font-variant-numeric: tabular-nums; }
.rv.landed .rv-stats { animation: rv-fade 0.4s 0.4s ease-out both; }
.rv-skip { position: absolute; right: calc(var(--hs-u) * 2); top: calc(var(--hs-u) * 2); font-size: calc(var(--hs-u) * 1); color: rgba(241,225,187,0.6); letter-spacing: 0.1em; }
.rv-key { border: 1px solid rgba(241,225,187,0.5); border-radius: 3px; padding: 0 0.4em; margin-right: 0.3em; font-size: 0.85em; }
.rv.big .rv-seal { width: calc(var(--hs-u) * 11); height: calc(var(--hs-u) * 11); }
.rv.flawed { background: radial-gradient(ellipse 70% 62% at 50% 52%, transparent 30%, rgba(6,6,8,0.7) 100%); }
.rv.flawed .rv-seal, .rv.flawed .rv-gplate { filter: grayscale(0.85) brightness(0.8) drop-shadow(0 4px 8px rgba(0,0,0,0.7)); }
.rv.flawed .rv-banner span { color: #cfc2a6; }
.rv.still, .rv.still * { animation-duration: 0s !important; animation-delay: 0s !important; }`;
  document.head.appendChild(st);
}

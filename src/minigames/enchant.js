// Step 9 "Set the runes" at the rune bench: a MEMORY + DRAWING game (no beat timing).
// The cold, finished blade lies across the carved rune circle; the chunk of magic ore glows beside it
// and the right glove holds a fine rune chisel. For each rune of the order (3 for a dagger .. 5 for a
// longsword): the rune draws itself in light on the blade flat with its name, then fades to a faint
// ghost (gone at high difficulty: memory). Hold primary and move the mouse (or W/A/S/D) to cut it
// with the chisel tip, stroke by stroke, in any order; the cut glows with frost / embers / sparks and
// ticks as it crosses each node. When every stroke is cut (or secondary: set it now) the shape is
// judged: PERFECT / GOOD / MISS; a good rune flares, the bench circle glows brighter. A slow ore charge
// drains while tracing. Finish: the runes pulse along the blade, the ore crumbles into the cuts, the
// blade keeps a steady rune glow (gw.runes + gw._runeGlow, rune/glow.js).
// Model, scoring and bot: rune/runesim.js (pure, used by simulate()).
import * as THREE from 'three';
import { stationLamp } from './kit/prewarm.js';
import { benchGlow } from './rune/benchglow.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { stations } from '../world/stations/index.js';
import { kit as propKit, rock } from '../world/props/shapes.js';
import { initPropMaterials, pm } from '../world/props/prop-materials.js';
import { chisel as chiselProp } from '../world/props/tools.js';
import { makeRng } from '../core/rng.js';
import { ELEMENTS } from '../game/data/index.js';
import { RUNES, ENCHANT, enchantConfig, matchRune, strokeCover, createRuneBot, simulateEnchant, enchantResult, runeValue, RUNE_COLOR } from './rune/runesim.js';
import { runeGlow } from './rune/glow.js';
import { benchHands } from './bench/hands.js';
import { createMotes, sparkStream } from './bench/fx.js';
import { drawCursor } from './kit/gesture.js';
import { lessonAt as LA } from './kit/lesson.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => x * x * (3 - 2 * x);
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const station = () => stations.get('rune-bench');

// close views, all relative to the bench anchors (camera on the room side of the slab)
export function enchantView(p) {
  const W = V3((p?.station?.anchors?.work ? p.station : station()).anchors.work);
  return { pos: [W.x + 0.18, W.y + 0.36, W.z - 0.52], target: [W.x - 0.02, W.y + 0.02, W.z + 0.06], fov: 46 }; // look B: lower, the bench + wall in frame
}
// look B: ~48 deg instead of top-down, wider: the blade on the bench, the ore and the wall behind stay in frame.
// The pen works in rune space (mouse right = rune x, up = rune y), which still points right / up on screen.
const slotView = (P) => ({ pos: [P.x + 0.05, P.y + 0.3, P.z - 0.27], target: [P.x - 0.01, P.y, P.z + 0.03], fov: 36 });

export function oreChunk(element, seed) {
  initPropMaterials();
  const r = makeRng(seed);
  const g = new THREE.Group(); g.name = 'enchant-ore';
  const crust = new THREE.Mesh(rock(0.032, r, { detail: 2, lump: 0.45, squash: [1.2, 0.62, 1] }), pm.charcoalLump);
  crust.castShadow = true; g.add(crust);
  const geos = [];
  const n = element === 'fire' ? 4 : 6;
  for (let i = 0; i < n; i++) {
    const h = 0.042 * (0.6 + r() * 0.8) * (i === 0 ? 1.4 : 1), rad = 0.042 * (0.24 + r() * 0.1);
    const c = new THREE.CylinderGeometry(rad * 0.85, rad, h, 6, 1).toNonIndexed();
    const tip = new THREE.ConeGeometry(rad * 0.85, h * 0.35, 6).toNonIndexed(); tip.translate(0, h / 2 + h * 0.175, 0);
    for (const p of [c, tip]) { p.translate(0, h / 2, 0); p.rotateZ((r() - 0.5) * (i ? 1.1 : 0.3)); p.rotateX((r() - 0.5) * (i ? 1.1 : 0.3)); p.translate((r() - 0.5) * 0.03, 0.005, (r() - 0.5) * 0.03); p.deleteAttribute('uv'); geos.push(p); }
  }
  const col = RUNE_COLOR[element];
  const crystalMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(...col).multiplyScalar(0.12), roughness: 0.2, metalness: 0.1,
    emissive: new THREE.Color(...col), emissiveIntensity: 0.3, transparent: true, opacity: 0.92, name: 'enchant-ore-crystal' });
  const cm = new THREE.Mesh(mergeGeometries(geos), crystalMat); cm.position.y = 0.006; g.add(cm);
  // the shared station lamp (never add a light at runtime: that recompiles every material)
  const light = stationLamp(); light.color.setRGB(...col); light.intensity = 0;
  g.userData = { crystalMat, light, crust, cm };
  return g;
}

export default {
  id: 'enchant', step: 'enchant', station: 'rune-bench', title: 'Set the Runes',
  keys: [{ kind: 'draw', label: 'Hold and cut the rune' }, { kind: 'secondary', label: 'Set it now' }],
  lesson: { stops: [
    { on: 'primary', need: 'draw', pic: 'draw', text: 'Hold the button and trace the rune you just saw', at: LA.anchor('work') },
    { on: 'secondary', need: 'secondary', pic: 'rclick', text: 'Right-click to set the rune in the steel', at: LA.anchor('work') },
  ] },
  view: (p) => enchantView(p),
  create(ctx) {
    const { kit, input, beat, scene, camera } = ctx;
    let p, cfg, gw, v, st, rg, ore, chisel, tipDot, bh, motes, sparks, cursor, bot = null, botPlan = null, botT = 0, botPen = false;
    let i = 0, phase = 'intro', phT = 0, charge = 1, strokes = [], cur = null, cover = [], idleT = 0, drawnLen = 0, lastNode = -1;
    let benchG = null, runes = [], judgements = [], finished = false, hud = null, flareT = -1, flareSlot = null, glowLevel = 0.05, glowShown = 0.05, oreGone = false;
    let lastTip = new THREE.Vector3(), tipVel = 0, seed = 1, humT = 0, tilt = new THREE.Vector3();
    const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
    const id = () => cfg.runes[i];
    const rune = () => RUNES[id()];
    const slot = () => rg.slots[i];
    const el = () => cfg.element;
    const runeName = (r) => `<b>${r.name}</b><i>${r.meaning}</i>`;

    // ---- HUD ----
    function buildHud() {
      css();
      const E = ELEMENTS[el()] || ELEMENTS.frost;
      const d = kit.el('mg-rune', `
        <div class="rp hs-plate"><img src="${kit.uiUrl(E.icon + '.png')}" alt=""><span class="nm"></span><span class="st"></span></div>
        <div class="pips"></div><div class="sk"></div>`);
      d.style.setProperty('--rc', E.color);
      const ch = kit.el('mg-charge', `<div class="tube"><div class="fill"></div></div><div class="cap">Ore<br>charge</div>`);
      ch.style.setProperty('--rc', E.color);
      hud = { d, ch, nm: d.querySelector('.nm'), st: d.querySelector('.st'), pips: d.querySelector('.pips'), sk: d.querySelector('.sk'), fill: ch.querySelector('.fill'), key: '' };
    }
    function renderHud() {
      if (!hud) return;
      const r = rune();
      const stTxt = phase === 'show' ? 'Remember it' : phase === 'trace' ? 'Cut the rune' : phase === 'judge' ? '' : phase === 'finish' ? 'The runes take hold' : '';
      const pipH = cfg.runes.map((_, k) => `<i class="${runes[k]?.kind || (k === i && phase !== 'finish' ? 'cur' : '')}"></i>`).join('');
      const skH = phase === 'trace' ? r.strokes.map((_, k) => `<i class="${(cover[k] || 0) >= ENCHANT.doneCover ? 'on' : ''}"></i>`).join('') + `<span>${cover.filter((c) => c >= ENCHANT.doneCover).length} / ${r.strokes.length} strokes</span>` : '';
      const key = `${i}|${phase}|${pipH}|${skH}`;
      if (key !== hud.key) {
        hud.key = key;
        hud.nm.innerHTML = phase === 'finish' ? `<b>${cfg.runes.map((x) => RUNES[x].name).join(' &middot; ')}</b>` : runeName(r);
        hud.st.textContent = stTxt; hud.pips.innerHTML = pipH; hud.sk.innerHTML = skH;
      }
      hud.fill.style.height = `${(charge * 100).toFixed(1)}%`;
      hud.ch.classList.toggle('low', charge < 0.75);
    }

    // ---- chisel + hands ----
    function placeChisel(dt) {
      if (!chisel) return;
      const s = slot() || rg.slots[rg.slots.length - 1];
      const pen = phase === 'trace' && input.primary.down;
      rg.toWorld(s, cursor.x, cursor.y, tmp);
      // lean of the chisel: up, toward the camera and to the right, tilting with the motion
      camera.updateMatrixWorld();
      const right = tmp2.set(1, 0, 0).applyQuaternion(camera.quaternion); right.y = 0; right.normalize();
      const toCam = new THREE.Vector3().subVectors(camera.position, tmp); toCam.y = 0; toCam.normalize();
      const vel = new THREE.Vector3().subVectors(tmp, lastTip);
      if (dt > 0) { tilt.lerp(vel.multiplyScalar(-6 / Math.max(dt, 1 / 120)).clampLength(0, 0.35), 1 - Math.exp(-dt * 10)); tipVel = lastTip.distanceTo(tmp) / Math.max(dt, 1e-3); }
      lastTip.copy(tmp);
      const dir = new THREE.Vector3(0, 0.8, 0).addScaledVector(right, 0.6).addScaledVector(toCam, 1.0).add(tilt).normalize();
      const lift = pen ? 0 : phase === 'trace' ? 0.006 : 0.03;
      chisel.position.copy(tmp).addScaledVector(dir, lift);
      chisel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      chisel.updateMatrixWorld();
      tipDot.position.copy(tmp).y += 0.0004;
      tipDot.visible = phase === 'trace';
      tipDot.material.color.setRGB(...rg.color).multiplyScalar(pen ? 4 : 1.6);
      if (bh && ctx.hands?.visible) {
        const grip = chisel.position.clone().addScaledVector(dir, 0.17);
        const kn = right.clone().multiplyScalar(0.8).addScaledVector(toCam, -0.3).add(new THREE.Vector3(0, 0.25, 0)).normalize();
        bh.fist('right', { at: grip, along: dir, knuckles: kn });
      }
    }

    // ---- phases ----
    function beginRune() {
      phase = 'show'; phT = 0; strokes = []; cur = null; cover = rune().strokes.map(() => 0); drawnLen = 0; idleT = 0; botPlan = null;
      cursor.set(1.25, 0.2);
      rg.show(slot(), id(), { reveal: 0, alpha: 1 });
      kit.camMove.to(slotView(rg.toWorld(slot(), 0.5, 0.75)), 0.55);
      kit.sfx('rune-show', { rune: id(), element: el() });
    }
    function judgeRune() {
      if (phase !== 'trace') return;
      if (cur) { finishStroke(); }
      const m = matchRune(rune(), strokes, cfg.tol);
      runes.push({ id: id(), name: rune().name, q: m.q, kind: m.kind, slot: i, strokes: strokes.map((s) => s.map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)])) });
      judgements.push({ t: beat.now(), kind: m.kind });
      rg.setQuality(slot(), m.q);
      kit.popup(m.kind, { at: { x: 0.5, y: 0.3 }, text: m.kind === 'perfect' ? `Perfect: ${rune().name}` : m.kind === 'good' ? `Good: ${rune().name}` : 'Misshapen' });
      kit.sfx('rune-judge', { kind: m.kind, q: m.q, element: el() });
      kit.sfx('chisel-cut', { state: 'stop' });
      rg.hideShow();
      flareT = 0; flareSlot = slot();
      const good = runes.filter((r) => r.kind !== 'miss').reduce((a, r) => a + r.q, 0);
      glowLevel = 0.08 + 0.9 * good / cfg.n;
      if (m.kind !== 'miss') {
        kit.shake(m.kind === 'perfect' ? 0.35 : 0.18, 0.3);
        if (m.kind === 'perfect') kit.hitstop(0.06);
        burst(slot(), m.kind === 'perfect' ? 90 : 45);
        kit.sfx('rune-hum', { level: glowLevel, element: el() });
      } else { kit.shake(0.12, 0.2); }
      phase = 'judge'; phT = 0;
    }
    // the shared mote kinds are sized for the grindstone; rune chips are finer
    function advMotes(dt) {
      motes.advance(dt);
      const a = motes.points.geometry.attributes.aSize; const n = motes.points.geometry.drawRange.count;
      for (let k = 0; k < n; k++) a.array[k] *= 0.32;
    }
    function burst(s, n) {
      const P = rg.toWorld(s, 0.5, 0.75, new THREE.Vector3());
      motes.puff(P, n, { vel: [0, 0.55, 0], spread: 0.45, speed: 1, seed: seed++ * 31, jitter: rg.S * 1.2 });
      if (sparks && el() !== 'frost') sparks.emit(1 / 60, { origin: P, dir: new THREE.Vector3(0, 1, 0), rate: n * 50, heat: el() === 'fire' ? 0.8 : 1, white: el() === 'lightning' ? 1 : 0, speed: 3, quality: 0.6 });
    }
    function finishStroke() {
      if (cur && cur.length >= 2) strokes.push(cur);
      cur = null; lastNode = -1;
      kit.sfx('chisel-cut', { state: 'stop' });
    }
    function addPoint(x, y) {
      const last = cur[cur.length - 1];
      const d = Math.hypot(x - last[0], y - last[1]);
      if (d < 0.018) return false;
      cur.push([x, y]); drawnLen += d;
      // node tick when the cut crosses a grid node of the rune
      const nodes = rune().nodes;
      for (let k = 0; k < nodes.length; k++) if (k !== lastNode && Math.hypot(nodes[k][0] - x, nodes[k][1] - y) < 0.07) { lastNode = k; kit.sfx('rune-node', { element: el() }); nodeFlash(); }
      return true;
    }
    function nodeFlash() { const P = rg.toWorld(slot(), cursor.x, cursor.y, new THREE.Vector3()); motes.puff(P, 8, { vel: [0, 0.35, 0], spread: 0.35, seed: seed++ * 7, jitter: 0.002 }); }

    function traceStep(dt) {
      charge = Math.max(0, charge - cfg.drain * dt);
      const pen = input.primary.down;
      if (pen && !cur) { cur = [[cursor.x, cursor.y]]; kit.sfx('chisel-cut', { state: 'start', element: el() }); }
      if (!pen && cur) finishStroke();
      let changed = false;
      if (cur) changed = addPoint(cursor.x, cursor.y);
      if (changed) {
        rg.setCut(slot(), cur ? [...strokes, cur] : strokes);
        rg.setCutLevel(slot(), 1.4, 1.2);
        cover = strokeCover(rune(), cur ? [...strokes, cur] : strokes, cfg.tol);
        // cut particles at the tip: frost chips, embers, sparks
        const P = rg.toWorld(slot(), cursor.x, cursor.y, new THREE.Vector3());
        motes.puff(P, 2, { vel: [0, 0.3, 0], spread: 0.3, seed: seed++, jitter: 0.001 });
        if (sparks && el() !== 'frost' && (seed % 3 === 0)) sparks.emit(1 / 60, { origin: P, dir: new THREE.Vector3(0, 1, 0), rate: 300, heat: el() === 'fire' ? 0.75 : 1, white: el() === 'lightning' ? 1 : 0, speed: 1.6, quality: 0.5 });
      }
      // judged: everything cut and the pen lifted a moment, a scribble, or "set it now"
      const allCut = cover.length && cover.every((c) => c >= ENCHANT.doneCover);
      idleT = !pen && allCut ? idleT + dt : 0;
      if (idleT > 0.35 || drawnLen > rune().length * 2.4 || input.secondary.pressed) judgeRune();
    }

    function botStep(dt) {
      if (phase !== 'trace') { botPlan = null; return; }
      if (!botPlan) {
        const pl = bot.plan(id());
        // keyframes: [t, x, y, pen]
        const k = []; let t = pl.think, x = cursor.x, y = cursor.y;
        k.push([0, x, y, false], [t, x, y, false]);
        for (const s of pl.strokes) {
          const [sx, sy] = s.pts[0];
          t += 0.14 + Math.hypot(sx - x, sy - y) * 0.22; k.push([t, sx, sy, false]); t += 0.04; k.push([t, sx, sy, true]);
          let len = 0; for (let j = 1; j < s.pts.length; j++) len += Math.hypot(s.pts[j][0] - s.pts[j - 1][0], s.pts[j][1] - s.pts[j - 1][1]);
          let acc = 0;
          for (let j = 1; j < s.pts.length; j++) { acc += Math.hypot(s.pts[j][0] - s.pts[j - 1][0], s.pts[j][1] - s.pts[j - 1][1]); k.push([t + s.dur * acc / Math.max(1e-6, len), s.pts[j][0], s.pts[j][1], true]); }
          t += s.dur; k.push([t + 0.03, ...s.pts[s.pts.length - 1], false]); t += s.pause; x = s.pts[s.pts.length - 1][0]; y = s.pts[s.pts.length - 1][1];
        }
        k.push([t + 0.25, x, y, false]);
        botPlan = { k, end: t + 0.3, set: false }; botT = 0;
      }
      botT += dt;
      const k = botPlan.k; let j = 0; while (j < k.length - 2 && k[j + 1][0] <= botT) j++;
      const a = k[j], b = k[Math.min(k.length - 1, j + 1)], f = clamp01((botT - a[0]) / Math.max(1e-6, b[0] - a[0]));
      const pen = a[3] && b[3] ? true : a[3] && !b[3] ? f < 1 : false;
      cursor.botTo(input, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f);
      if (pen !== botPen) { input.inject(pen ? 'primary' : 'primaryUp', { at: beat.now() }); botPen = pen; }
      if (botT > botPlan.end && !botPlan.set) { botPlan.set = true; input.inject('secondary', { at: beat.now() }); input.inject('secondaryUp', { at: beat.now() + 0.05 }); }
    }

    function finish() {
      if (finished) return; finished = true;
      const r = enchantResult(cfg, runes, charge, judgements);
      gw.runes = { element: el(), color: rg.color, power: r.score, charge, list: runes };
      rg.setLevel(1);
      ctx.done({ score: r.score, judgements: r.judgements.map(({ t, kind }) => ({ t, kind })), flaws: [], stats: r.stats, extra: { notes: r.notes } });
    }

    function render(dt, t) {
      // guide glyph: draw in, hold, fade to the ghost
      if (phase === 'show') {
        const rev = clamp01(phT / (cfg.showT * 0.72));
        const fade = clamp01((phT - cfg.showT) / ENCHANT.fadeT);
        rg.show(slot(), id(), { reveal: ease(rev), alpha: 1 - (1 - cfg.ghost) * ease(fade) });
      } else if (phase === 'trace') {
        rg.show(slot(), id(), { reveal: 1, alpha: cfg.ghost * (0.85 + 0.15 * Math.sin(t * 2.2)) });
      }
      // judged rune: flare, then settle to its steady glow
      if (flareT >= 0 && flareSlot) {
        flareT += dt;
        const r = runes[runes.length - 1], q = r ? r.q : 0.5;
        const steady = 0.25 + 1.1 * q;
        const k = r?.kind === 'miss' ? 0.25 : Math.exp(-flareT * 3.2);
        rg.setCutLevel(flareSlot, steady + (r?.kind === 'miss' ? 0 : 4.5) * k, 0.25 + 2.2 * k);
        if (flareT > 1.4) flareT = -1;
      }
      // bench circle glow (eased) and the ore breathing
      glowShown += (glowLevel - glowShown) * (1 - Math.exp(-dt * 3));
      st.setGlow?.(0.08 * glowShown + 0.01 * Math.sin(t * 3.1));
      benchG?.set(glowShown, t);
      if (ore && !oreGone) {
        const u = ore.userData;
        u.crystalMat.emissiveIntensity = (0.28 + 0.07 * Math.sin(t * 2.3)) * (0.45 + 0.55 * charge);
        u.light.intensity = ore.visible ? 0.06 * (0.5 + 0.5 * charge) : 0;
      }
      placeChisel(dt);
      advMotes(dt);
      humT -= dt; if (humT <= 0) { humT = 0.5; kit.sfx('rune-hum', { level: glowShown, element: el(), state: 'tick' }); }
    }

    function finishAnim(dt) {
      // runes pulse in sequence along the blade, then the ore crumbles to dust that flows into the cuts
      const n = rg.slots.length;
      for (let k = 0; k < n; k++) {
        const r = runes[k]; if (!r) continue;
        const tk = phT - 0.25 - k * 0.28;
        const puls = tk > 0 ? Math.exp(-tk * 4) * (tk < 1.5 ? 1 : 0) : 0;
        if (tk > 0 && tk - dt <= 0) kit.sfx('rune-pulse', { i: k, element: el() });
        const late = clamp01((phT - 1.6) / 0.8);
        rg.setCutLevel(rg.slots[k], (0.25 + 1.1 * r.q) * (1 + 0.6 * late * Math.exp(-(phT - 1.6) * 1.2)) + 3.5 * puls, 0.25 + 1.5 * puls);
      }
      if (!oreGone && phT > 0.25 + n * 0.28) {
        oreGone = true;
        kit.sfx('ore-crumble', { element: el() });
        kit.shake(0.25, 0.4);
        const P = ore.getWorldPosition(new THREE.Vector3());
        const B = v.pointAt(0.55, new THREE.Vector3());
        const d = B.sub(P);
        motes.puff(P.add(new THREE.Vector3(0, 0.02, 0)), 140, { vel: [d.x * 2.4, 0.45, d.z * 2.4], spread: 0.35, speed: 1, seed: 77, jitter: 0.03 });
        ore.visible = false; ore.userData.light.intensity = 0;
        glowLevel = Math.min(1, glowLevel + 0.15);
      }
    }

    return {
      start(params) {
        p = params; gw = p.workpiece; v = gw.visual;
        st = p.station?.anchors?.work ? p.station : station();
        cfg = enchantConfig(p);
        gw.place('rune-bench', { yaw: Math.PI, u: 0.52 });
        gw.setTemp(Math.min(gw.temp, 40));
        cursor = drawCursor({ gain: 7.5, keyRate: 1.0, bounds: [-0.4, -0.4, 1.4, 1.9], x: 1.25, y: 0.2 });
        if (!v) return;
        gw._runeGlow?.dispose();
        rg = runeGlow(gw, { element: cfg.element, n: cfg.n });
        // the ore beside the blade, toward the wall
        const W = V3(st.anchors.work), C = V3(st.anchors.circle || st.anchors.work);
        benchG = benchGlow(scene, cfg.element, C);
        ore = oreChunk(cfg.element, p.seed * 13 + 5);
        const mid = v.pointAt(0.62, new THREE.Vector3());
        ore.position.set(mid.x - 0.03, C.y + 0.004, W.z + 0.13); ore.rotation.y = 0.6;
        ore.userData.light.position.copy(ore.position).add(new THREE.Vector3(0, 0.06, 0));
        scene.add(ore);
        // the fine chisel in the right glove + a bright tip point
        initPropMaterials();
        const kk = propKit(); chiselProp(kk, { kind: 'punch', len: 0.21 }, { iron: pm.ironTool, wood: pm.woodLight });
        chisel = new THREE.Group(); const cm = kk.build('rune-chisel'); cm.scale.set(0.55, 1, 0.55); chisel.add(cm); scene.add(chisel);
        tipDot = new THREE.Mesh(new THREE.SphereGeometry(rg.S * 0.07, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        tipDot.renderOrder = 14; tipDot.userData.noEnv = true; scene.add(tipDot);
        motes = createMotes(scene, 'dust', 360); motes.color(...rg.color.map((c) => c * 1.6));
        sparks = cfg.element === 'frost' ? null : sparkStream(scene); sparks?.seed(p.seed * 7 + 1);
        // the gloves are viewmodel-scale: at this close a fist on the chisel would fill the frame, so the
        // chisel is held from just off-screen (bottom right) and the gloves stay down
        bh = ctx.hands ? benchHands(ctx.hands, camera) : null;
        if (ctx.hands) ctx.hands.visible = false;
        buildHud();
        kit.hint(`${input.prompt('draw')} cut the rune &nbsp; ${input.prompt('secondary')} set it now`);
        phase = 'intro'; phT = 0;
        lastTip.copy(rg.toWorld(rg.slots[0], cursor.x, cursor.y));
        render(0, 0);
      },
      update(dt, t) {
        if (finished) return;
        dt = Math.min(dt, 0.05);
        if (!v) { finish(); return; }
        if (bot) botStep(dt);
        if (phase !== 'finish') cursor.update(dt, input);
        phT += dt;
        if (phase === 'intro' && phT > 0.5) beginRune();
        else if (phase === 'show' && phT > cfg.showT + ENCHANT.fadeT) { phase = 'trace'; phT = 0; kit.sfx('rune-fade'); }
        else if (phase === 'trace') traceStep(dt);
        else if (phase === 'judge' && phT > ENCHANT.judgeT) {
          if (i + 1 < cfg.n) { i++; beginRune(); }
          else { phase = 'finish'; phT = 0; kit.camMove.to(enchantView(p), 0.7); kit.sfx('rune-finish', { element: el() }); }
        } else if (phase === 'finish') {
          finishAnim(dt);
          if (phT > ENCHANT.finishT) { finish(); return; }
        }
        render(dt, t);
        renderHud();
      },
      autoplay(skill) { bot = createRuneBot(p.rng, skill); },
      dispose() {
        hud?.d.remove(); hud?.ch.remove(); kit.hint(null); benchG?.dispose(); benchG = null;
        bh?.dispose(); motes?.dispose();
        if (ore) { ore.userData.light.intensity = 0; ore.removeFromParent(); ore.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } }); ore.userData.crystalMat?.dispose(); }
        if (chisel) { chisel.removeFromParent(); chisel.traverse((o) => o.isMesh && o.geometry.dispose()); }
        if (tipDot) { tipDot.removeFromParent(); tipDot.geometry.dispose(); tipDot.material.dispose(); }
        kit.sfx('chisel-cut', { state: 'stop' });
        if (rg) { rg.hideShow(); if (!finished) { if (gw.runes) rg.setLevel(1); else rg.dispose(); } }
        st?.setGlow?.(gw?.runes ? 0.15 : 0);
        if (bot) { input.setAxis?.(0, 0); }
      },
      // dev shot: rune `rune` half cut by a steady hand, earlier runes set and glowing
      // dev: screen pixels of the rune unit vectors at the current slot (mouse-to-screen aspect check)
      _proj() {
        const o = rg.toWorld(slot(), 0.5, 0.75, new THREE.Vector3()).project(camera), x = rg.toWorld(slot(), 0.6, 0.75, new THREE.Vector3()).project(camera), y = rg.toWorld(slot(), 0.5, 0.85, new THREE.Vector3()).project(camera);
        const px = (a) => [a.x * innerWidth / 2, -a.y * innerHeight / 2];
        const [o2, x2, y2] = [px(o), px(x), px(y)];
        return { dx: [x2[0] - o2[0], x2[1] - o2[1]], dy: [y2[0] - o2[0], y2[1] - o2[1]] };
      },
      _pose({ rune: ri = 1, frac = 0.55, skill = 0.97 } = {}) {
        const b = createRuneBot(makeRng(11), skill);
        runes = []; judgements = [];
        for (let k = 0; k < ri; k++) {
          i = k; const pl = b.plan(id()); strokes = pl.strokes.map((s) => s.pts);
          const m = matchRune(rune(), strokes, cfg.tol);
          runes.push({ id: id(), name: rune().name, q: m.q, kind: m.kind, slot: k, strokes });
          rg.setQuality(slot(), m.q); rg.setCut(slot(), strokes); rg.setCutLevel(slot(), 0.25 + 1.1 * m.q, 0.4);
        }
        i = ri; phase = 'trace'; phT = 2;
        const pl = b.plan(id());
        const all = pl.strokes.map((s) => s.pts);
        const nPts = all.reduce((a, s) => a + s.length, 0), cutN = Math.round(nPts * frac);
        strokes = []; let left = cutN;
        for (const s of all) { if (left <= 0) break; const take = s.slice(0, Math.min(s.length, left)); left -= take.length; if (take.length >= 2) strokes.push(take); }
        const lastS = strokes[strokes.length - 1];
        cur = lastS ? strokes.pop() : null;
        cover = strokeCover(rune(), cur ? [...strokes, cur] : strokes, cfg.tol);
        rg.setCut(slot(), cur ? [...strokes, cur] : strokes); rg.setCutLevel(slot(), 1.5, 1.3);
        if (cur) cursor.set(...cur[cur.length - 1]);
        charge = 0.82;
        glowLevel = glowShown = 0.08 + 0.9 * runes.reduce((a, r) => a + r.q, 0) / cfg.n;
        benchG?.set(glowShown, 9.3);
        input.primary.down = true;
        const P = rg.toWorld(slot(), cursor.x, cursor.y, new THREE.Vector3());
        for (let k = 0; k < 30; k++) { motes.puff(P, 2, { vel: [0, 0.3, 0], spread: 0.3, seed: 500 + k, jitter: 0.001 }); advMotes(1 / 60); }
        motes.puff(rg.toWorld(rg.slots[ri - 1] || slot(), 0.5, 0.75, new THREE.Vector3()), 40, { vel: [0, 0.5, 0], spread: 0.4, seed: 9, jitter: rg.S });
        for (let k = 0; k < 12; k++) advMotes(1 / 60);
        render(0, 3.3);
        renderHud();
      },
      _slotView() { return slotView(rg.toWorld(slot(), 0.5, 0.75)); },
    };
  },
  simulate(params, skill) {
    const r = simulateEnchant(params, skill);
    if (params.workpiece) params.workpiece.runes = { element: enchantConfig({ ...params, rng: () => 0 }).element, power: r.score, charge: r.charge, list: r.runes.map((x, k) => ({ ...x, slot: k, strokes: [] })) };
    return { score: r.score, judgements: r.judgements, flaws: [], stats: r.stats, extra: { notes: r.notes, duration: r.duration } };
  },
};

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  const s = document.createElement('style'); s.id = 'mg-enchant-css';
  s.textContent = `
.mg-rune { position: absolute; left: 50%; top: calc(var(--hs-u) * 2.4); transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: calc(var(--hs-u) * 0.6);
  filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.6) rgba(0,0,0,0.75)); pointer-events: none; }
.mg-rune .rp { display: flex; align-items: center; gap: calc(var(--hs-u) * 1); padding: calc(var(--hs-u) * 0.5) calc(var(--hs-u) * 2.4) calc(var(--hs-u) * 0.5) calc(var(--hs-u) * 1.2); font-size: calc(var(--hs-u) * 1.5); white-space: nowrap; }
.mg-rune .rp img { width: calc(var(--hs-u) * 2.6); height: calc(var(--hs-u) * 2.6); filter: drop-shadow(0 0 calc(var(--hs-u) * 0.5) var(--rc)); }
.mg-rune .nm b { font-size: 1.35em; letter-spacing: 0.12em; color: #fff4d6; text-shadow: 0 0 calc(var(--hs-u) * 0.8) var(--rc), 0 1px 0 #000; font-variant: small-caps; }
.mg-rune .nm i { margin-left: calc(var(--hs-u) * 0.8); font-size: 0.85em; color: var(--hs-text); letter-spacing: 0.04em; }
.mg-rune .st { margin-left: calc(var(--hs-u) * 1.2); font-size: 0.72em; letter-spacing: 0.2em; text-transform: uppercase; color: var(--rc); text-shadow: 0 0 6px rgba(0,0,0,0.9); }
.mg-rune .pips, .mg-rune .sk { display: flex; gap: calc(var(--hs-u) * 0.55); align-items: center; }
.mg-rune .pips i { width: calc(var(--hs-u) * 1.5); height: calc(var(--hs-u) * 1.5); transform: rotate(45deg); background: #1a110a; box-shadow: 0 0 0 2px #6e5118; display: block; }
.mg-rune .pips i.cur { background: radial-gradient(circle, #fff, var(--rc)); box-shadow: 0 0 0 2px #c9a24a, 0 0 12px var(--rc); animation: th-blink 0.9s ease-in-out infinite; }
.mg-rune .pips i.perfect { background: radial-gradient(circle, #fff, var(--rc) 70%); box-shadow: 0 0 0 2px #ffe7a0, 0 0 14px var(--rc); }
.mg-rune .pips i.good { background: var(--rc); opacity: 0.75; box-shadow: 0 0 0 2px #c9a24a; }
.mg-rune .pips i.miss { background: #3a1a10; box-shadow: 0 0 0 2px #7a2a10; }
.mg-rune .sk i { width: calc(var(--hs-u) * 1.6); height: calc(var(--hs-u) * 0.35); border-radius: 999px; background: rgba(20,12,6,0.85); box-shadow: 0 0 0 1px #6e5118; display: block; transition: background 0.15s; }
.mg-rune .sk i.on { background: var(--rc); box-shadow: 0 0 0 1px #ffe7a0, 0 0 8px var(--rc); }
.mg-rune .sk span { margin-left: calc(var(--hs-u) * 0.5); font-size: calc(var(--hs-u) * 0.95); color: var(--hs-brass-hi); letter-spacing: 0.08em; font-variant: small-caps; text-shadow: 0 1px 0 #000; }
.mg-charge { position: absolute; left: calc(var(--hs-u) * 5); top: 30%; width: calc(var(--hs-u) * 3.2); height: calc(var(--hs-u) * 16); filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.5) rgba(0,0,0,0.75)); pointer-events: none; }
.mg-charge .tube { position: absolute; left: 22%; right: 22%; top: 0; bottom: calc(var(--hs-u) * 3.2); border-radius: 999px; background: #0c0806; box-shadow: 0 0 0 2px #c9a24a, 0 0 0 4px #2a1a0c, inset 0 0 6px #000; overflow: hidden; }
.mg-charge .fill { position: absolute; left: 0; right: 0; bottom: 0; border-radius: 999px; background: linear-gradient(0deg, rgba(255,255,255,0.15), var(--rc) 40%, #fff 100%); box-shadow: 0 0 12px var(--rc); transition: height 0.2s linear; }
.mg-charge .cap { position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); font-size: calc(var(--hs-u) * 0.85); letter-spacing: 0.12em; color: var(--hs-brass-hi); font-variant: small-caps; text-align: center; line-height: 1.1; text-shadow: 0 1px 0 #000; white-space: nowrap; }
.mg-charge.low .tube { box-shadow: 0 0 0 2px #ff9a40, 0 0 0 4px #2a1a0c, 0 0 10px #ff6a20; }`;
  document.head.appendChild(s);
}

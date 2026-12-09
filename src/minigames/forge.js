// Step 3 "Draw out the blade and form the point and edges" at the anvil: the key shot in motion
// (docs/ref/1-anvil.png). The hot bar lies along the anvil face, tongs in the left glove, hammer in the
// right, the forge fire behind. A composed note chart runs ALONG THE BLADE: glowing strike markers
// sit on the steel where the next blows land (faint further ahead, so the aim can move early); a big
// ring shrinks onto each one and meets it on its beat (no STRIKE dial in this step). Aim along the blade (mouse X or A/D; generous magnetism) and
// strike on the beat (primary): the hammer winds up with the beat and drops on your press, sparks fly,
// the glowing shape grows toward a faint golden outline of the finished blade. Three stages (DRAW OUT,
// POINT, BEVELS); each phrase ends on a FLIP (secondary): the tongs turn the blade over. The steel
// cools: under 800 C the heat bar turns dull red and "Too cold: reheat" shows; under 750 C blows risk a
// crack. Esc leaves to reheat; the progress stays in the game workpiece and the chart resumes at the
// phrase you were in. Combo chains add sparks and a pulse to the forge light; the final hero blow is
// a quarter second of slow motion, a big spark fan and the outline flashing complete.
// Model, chart, scoring and bot: anvil/forgesim.js (pure). Scene helpers: anvil/rig.js, marks.js, hud.js.
import * as THREE from 'three';
import { stations } from '../world/stations/index.js';
import { engine } from '../core/engine.js';
import { heatColorAt } from '../game/data/index.js';
import { section } from '../workpiece/shape.js';
import { forgeConfig, createForgeSim, forgeResult, createForgeBot, simulateForge, newWork, FORGE, STAGE_LABEL } from './anvil/forgesim.js';
import { ANVIL_VIEW, layOnAnvil, uOf, bladeFrame, anvilHands, anvilSparks, hammerDriver, tongsOn, heatProfile, DROP } from './anvil/rig.js';
import { ghostOutline } from './anvil/marks.js';
import { stageBar, comboMeter } from './anvil/hud.js';
import { events } from '../core/events.js';
import { landingMark } from './kit/landing.js';
import { lessonAt as LA } from './kit/lesson.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const HOT = [600, 1250];
const hf = (c) => clamp01((c - HOT[0]) / (HOT[1] - HOT[0]));
const STAGE_SUB = ['even blows from the shoulder toward the tip', 'tap tap TAP near the tip', 'alternate the edges'];
const SPARK_OFF = new THREE.Vector3(0, 0, 0.016);
const HIT_OFF = new THREE.Vector3(0.006, 0, -0.03);
const MAX_MARKS = 12;
const RING_BEATS = 2;      // the approach ring shrinks over the last 2 beats before its note
const FAINT_BEATS = 4.5;   // upcoming markers show faintly this far ahead
const POP_S = 0.34;
const MARK_R = { strike: 0.0115, accent: 0.0135, hero: 0.017, flip: 0.012 };   // target radius (m)

export default {
  id: 'forge', step: 'forge', station: 'anvil', title: 'Draw Out the Blade', holdHeat: true,
  keys: [{ kind: 'primary', label: 'Strike on the beat' }, { kind: 'axisX', label: 'Aim along the blade' }, { kind: 'secondary', label: 'Flip on cue' }],
  lesson: { tail: 1.0, stops: [
    { on: 'axis', need: 'axisX', pic: 'moveX', text: 'Move the mouse to aim. The small diamond is where the hammer lands.', at: 'inst' },
    { on: 'primary', need: 'primary', pic: 'click', text: 'Click when the ring closes on the mark', at: 'inst' },
    { on: 'secondary', need: 'secondary', pic: 'rclick', text: 'Right-click to flip the blade over', at: LA.blade(0.3) },
  ] },
  view: ANVIL_VIEW,
  create(ctx) {
    const { kit, input, beat, scene, camera, ui } = ctx;
    let p, cfg, gw, v, sim, W, bot = null, hammer = null, hp = null, ghost = null, marks = null, sparks = null, ah = null, forgeSt = null;
    let stageHud = null, combo = null, call = null, callKind = '', T0 = 0, offs = [], finished = false, endAt = -1, heroHit = false;
    let aimUb = 0.4, aimVis = 0.4, lastPress = -9, flipT = -9, baseY = 0, pulse = 0, ghostFlash = 0, simNow = 0, lastHud = '';
    let scheduled = new Set(), leaving = false, lastShape = '', stageShown = -1, frozen = false, landing = null;
    const faceP = new THREE.Vector3(), landP = new THREE.Vector3(), landN = new THREE.Vector3();
    const pops = [];                     // { note, at } hit pops for the markers
    const sysName = 'mg-forge-rig';
    const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), nrm = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), sec = {};
    const { across } = bladeFrame();

    const say = (kind, html, sub = '', cls = '') => {
      if (callKind === kind) return;
      call?.remove(); call = null; callKind = kind;
      if (kind) call = kit.callout(html, { cls, sub });
    };
    const L = () => v?.length ? v.length * (1 - uOf(v.shape, 0)) : cfg.bladeLen;
    // world point on the blade's top face at blade position ub, toward edge e (-1 near .. 1 far)
    function bladePt(ub, e, out) {
      const u = uOf(v.shape, ub);
      v.pointAt(u, out);
      if (e) { section(v.shape, u, sec); out.addScaledVector(across, -e * sec.hw * 0.5); }
      return out;
    }

    function shapeNow() {
      const P = W.prog;
      const patch = {
        drawOut: P[0], point: P[1], bevel: 0.15 + 0.2 * P[2],
        symmetry: +clamp01(0.84 + 0.16 * ((W.sym - 0.6) / 0.4)).toFixed(3), straightness: +clamp01(0.86 + 0.14 * ((W.straight - 0.6) / 0.4)).toFixed(3),
      };
      const key = JSON.stringify(patch);
      if (key !== lastShape) { lastShape = key; gw.setShape(patch); }
    }

    function popupFor(r) {
      const text = r.why && r.kind === 'miss' ? r.why : r.note?.k === 'h' && r.kind !== 'miss' ? 'Masterful' : undefined;
      kit.popup(r.kind, { at: { x: 0.5, y: 0.27 }, text });
    }

    // the blow lands (when the hammer face meets the steel: on the note's beat for an on-time press)
    function impact(r, ub, e) {
      if (!v) return;
      const kind = r?.kind ?? 'stray', T = sim.T;
      const q = kind === 'perfect' ? 1 : kind === 'good' ? 0.7 : 0.45;
      const isA = r?.note?.k === 'a', isH = r?.note?.k === 'h' && kind !== 'miss';
      const u = uOf(v.shape, ub);
      const heat = clamp01((T - 650) / 500);
      const P = v.strikeAt(u, kind === 'perfect' ? 0.3 : kind === 'good' ? 0.5 : 1.0);
      const fl = v.mesh.material.userData.u?.uFlash?.value;
      if (fl) fl.y = (2.5 + 5 * q * (isA ? 1.25 : 1) * (isH ? 1.6 : 1)) * (0.4 + 0.6 * heat);
      if (e) { section(v.shape, u, sec); P.addScaledVector(across, -e * sec.hw * 0.5); }
      P.add(SPARK_OFF);
      const comboK = 1 + 0.07 * Math.min(14, W.combo);
      const base = (90 + 190 * q * (0.35 + 0.65 * heat)) * comboK * (isA ? 1.4 : 1) * (isH ? 2.6 : 1);
      sparks.burst(P, { quality: q, heat, seed: (p.seed * 131 + W.js.length * 7 + Math.round(ub * 1000)) >>> 0, count: Math.round(base), flash: isH ? 1.6 : 1 });
      hp.hitU = u; hp.bump = (kind === 'miss' || kind === 'stray' ? 60 : 150) * (0.4 + 0.6 * heat);
      pulse = Math.min(1.4, pulse + (kind === 'perfect' ? 0.6 + 0.04 * Math.min(10, W.combo) : 0.35));
      kit.shake((0.18 + 0.22 * q + (isA ? 0.18 : 0)) * (isH ? 2.2 : 1), isH ? 0.5 : 0.2);
      const pitch = cfg.ring * (0.82 + 0.3 * clamp01((T - 700) / 450));
      // [audio] the hammer sound itself is scheduled in onStrike (strikeSound) on the beat clock
      if (T > 850) kit.sfx('scale-crackle', { amount: q * heat });
      if (isA) kit.sfx('phrase-ring', { combo: W.combo, pitch });
      if (r?.crack) { kit.popup('miss', { at: { x: 0.5, y: 0.36 }, text: 'Crack risk!' }); kit.sfx('steel-crack-tick', { severity: r.crack }); }
      if (kind === 'stray') { W.sym = Math.max(0.6, W.sym - 0.004); W.combo = 0; }
      shapeNow();
      if (isH) {
        heroHit = true; ghostFlash = 1.6;
        kit.slowmo(0.25, 0.25);
        kit.sfx('hero-strike', { weapon: p.weapon });
        // a second wide fan just after (the steel rings out)
        sparks.burst(P, { quality: 1, heat, seed: p.seed + 4242, count: 260, flash: 0.6, dir: new THREE.Vector3(0, 0.8, 0.4) });
      }
    }

    function onStrike(t) {
      if (finished || endAt >= 0) return;
      if (t - lastPress < 0.08) return;
      lastPress = t;
      const r = sim.press('s', t - T0, aimUb);
      const ub = aimVis, e = r?.note?.e ?? 0;
      if (r) { popupFor(r); if (r.kind !== 'miss') kit.sfx('swing', {}); }
      // one impact time for the sound, the visible hit and the sparks: an on-time press lands on its
      // note's beat (an early press waits, a late one lands at once); a miss / stray lands DROP after it
      const at = r?.note && r.kind !== 'miss' ? Math.max(T0 + r.note.t, t) : t + DROP;
      if (r?.note && r.kind !== 'miss') r.note.landAt = at - T0;
      strikeSound(r, at);
      const q = r ? (r.kind === 'perfect' ? 1 : r.kind === 'good' ? 0.7 : 0.45) : 0.4;
      if (hammer) hammer.swing(beat.now(), q, () => impact(r, ub, e), at);
      else if (r) impact(r, ub, e);
    }
    // [audio] hammer sound on the beat clock at the impact time `at` (beat-clock s; sample-exact when in
    // the future, else at once).
    function strikeSound(r, at) {
      const kind = r?.kind ?? 'stray', T = sim.T, isA = r?.note?.k === 'a', isH = r?.note?.k === 'h' && kind !== 'miss';
      const pitch = cfg.ring * (0.82 + 0.3 * clamp01((T - 700) / 450));
      kit.sfx(T < FORGE.stopT ? 'hammer-dull' : 'hammer-ring', { kind, heat: Math.round(T), weapon: p.weapon, pitch, accent: isA || isH, hero: isH, combo: W.combo, at });
    }
    function doFlip(kind) {
      flipT = beat.now();
      gw.setShape({ flip: W.faceFlip });
      kit.sfx('flip-clank', { kind });
      if (v) {
        const m = v.pointAt(uOf(v.shape, 0.4), tmpA).clone();
        sparks.burst(m, { quality: 0.25, heat: clamp01((sim.T - 650) / 500) * 0.6, seed: p.seed + W.flips * 17, count: 46, flash: 0, dir: new THREE.Vector3(0, -0.4, 0.2) });
      }
    }
    function onFlip(t) {
      if (finished || endAt >= 0) return;
      const r = sim.press('f', t - T0);
      if (!r) return;
      kit.popup(r.kind, { at: { x: 0.5, y: 0.27 }, text: r.kind === 'miss' ? r.why : 'Flip' });
      doFlip(r.kind);
    }

    function handleEvents(evs) {
      for (const e of evs) {
        if (e.type === 'judge' && !e.landed) {          // a note nobody played
          kit.popup('miss', { at: { x: 0.5, y: 0.27 }, text: e.note.k === 'f' ? 'Late flip' : undefined });
          if (e.note.k === 'f') doFlip('miss');
        } else if (e.type === 'phrase') {
          gw.work.forge = W;
          const remaining = sim.chart.phrases.filter((ph) => !ph.committed).length;
          if (bot && !W.done && bot.leave(sim.T, remaining)) leave('bot');
        }
        if (e.type === 'judge') {
          const at = e.kind !== 'miss' ? Math.max(simNow, e.note.landAt ?? e.note.t) : simNow;
          pops.push({ note: e.note, at, result: e.kind }); if (pops.length > 6) pops.shift();
        }
      }
    }

    function leave() {
      if (leaving) return; leaving = true;
      gw.work.forge = W;
      events.emit('ui:escape');   // the runner cancels the step: progress stays in gw.work
    }

    function finish() {
      if (finished) return; finished = true;
      const r = forgeResult(W, cfg);
      gw.setShape(r.shape);
      gw.work.forge = null;
      ctx.done({ score: r.score, judgements: W.js.map(({ t, kind }) => ({ t, kind })), flaws: r.flaws, stats: r.stats, extra: { notes: r.notes } });
    }

    // ---- per frame visuals (runs before the hands rig, order 148) ----
    function rigFrame(dt) {
      if (!sim || !v) return;
      const now = beat.now(), t = now - T0;
      // aim: magnetism toward the next strike marker near the aim (visual), the judge has the tolerance
      const n = sim.nextOf('s', t);
      let want = aimUb;
      if (n && n.t - t < 1.2 * cfg.spb) {
        const d = Math.abs(n.ub - aimUb) * L();
        if (d < cfg.magnet * 2.2) want = aimUb + (n.ub - aimUb) * 0.8 * clamp01(1.4 - d / (cfg.magnet * 2.2));
      }
      aimVis += (want - aimVis) * (dt > 0 ? 1 - Math.exp(-dt * 16) : 1);
      // hammer: wind up toward the next strike, drop on the press
      let windup = 0, amp = 1;
      if (n && !finished && endAt < 0) {
        const prev = sim.notes.filter((x) => x.k !== 'f' && x.t < n.t).pop();
        const gap = prev ? n.t - prev.t : 9;
        const Wd = Math.min(0.42, 0.78 * gap), tau = n.t - DROP - t;   // top of the lift DROP before the beat
        windup = tau > 0 ? clamp01(1 - tau / Wd) : clamp01(1 + tau / 0.15);
        amp = gap < 0.5 ? 0.45 : gap < 0.8 ? 0.8 : 1;
      }
      const e = n && n.t - t < cfg.spb ? n.e : 0;
      bladePt(aimVis, e, tmpA).add(HIT_OFF);
      if (!frozen) hammer.update(dt, now, { hf: tmpA, windup, amp });
      drawLanding(n, t, e, now);
      // flip: lift a little and twist the reins while the blade rolls over
      const fk = clamp01((now - flipT) / 0.45), s = fk < 1 ? Math.sin(Math.PI * fk) : 0;
      v.group.position.y = baseY + 0.028 * s;
      tongsOn(ctx.hands, v, { twist: 0.85 * s });
      // heat glow along the blade
      hp.T = sim.T; hp.bump *= dt > 0 ? Math.exp(-dt * 2.5) : 1; hp.apply();
      // forge light pulse on hits
      pulse *= dt > 0 ? Math.exp(-dt * 5) : 1;
      forgeSt?.setHeat?.(0.8 + 0.22 * pulse);
      // markers along the blade
      drawMarks(t);
      // ghost outline
      ghostFlash *= dt > 0 ? Math.exp(-dt * 1.6) : 1;
      ghost?.set({ intensity: 0.6 + 0.12 * Math.sin(now * 2.2), flash: ghostFlash * 0.5, t: now });
    }

    // landing line: from the hammer face to the exact point on the steel this blow would hit now
    function drawLanding(n, t, e, now) {
      if (!landing || !hammer) return;
      bladePt(aimVis, e, landP); landP.y += 0.0025;
      landN.copy(camera.position).sub(landP).normalize().multiplyScalar(0.3).add(up).normalize();
      const k = n ? kindOf(n) : 'strike';
      const inside = n && n.t - t < FAINT_BEATS * cfg.spb && Math.abs(n.ub - aimVis) * L() < MARK_R[k] * 1.15 ? 1 : 0;
      const busy = finished || endAt >= 0 || hammer.mode === 'drop';
      landing.set({ from: hammer.face(faceP), to: landP, normal: landN, inside, alpha: busy ? 0.35 : 1, t: now, camera });
    }
    // strike cue on the blade: faint markers ahead, an approach ring over the last RING_BEATS, pops
    function markPos(n, out) {
      if (n.k === 'f') v.pointAt(0.07, out); else bladePt(n.ub, n.e, out);
      out.y += 0.0025;
      nrm.copy(camera.position).sub(out).normalize().multiplyScalar(0.3).add(up).normalize();
      return out;
    }
    const kindOf = (n) => n.k === 'f' ? 'flip' : n.k === 'a' ? 'accent' : n.k === 'h' ? 'hero' : 'strike';
    function drawMarks(t) {
      let i = 0;
      const ringT = RING_BEATS * cfg.spb, faintT = FAINT_BEATS * cfg.spb, now = beat.now();
      const waiting = new Set(pops.filter((pp) => t < pp.at).map((pp) => pp.note));
      let firstRing = true;
      for (const n of sim.notes) {
        if (i >= MAX_MARKS) break;
        if (n.judged && !waiting.has(n)) continue;
        const dt = n.t - t;
        if (dt > faintT) break;
        if (dt < -cfg.goodMs / 1000 && !waiting.has(n)) continue;
        const k = kindOf(n);
        const close = clamp01(dt / ringT);
        const ring = dt <= ringT ? clamp01((ringT - dt) / (0.25 * cfg.spb)) : 0;
        // fade in at the far edge; faint until the ring starts; the next due note is brightest
        let alpha = clamp01((faintT - dt) / (0.6 * cfg.spb));
        alpha *= ring > 0 ? 0.55 + 0.45 * ring : 0.4;
        if (ring > 0 && firstRing) { firstRing = false; } else if (ring > 0) alpha *= 0.85;
        if (dt < 0) alpha *= clamp01(1 + dt / 0.13);
        markPos(n, tmpB);
        marks.set(i++, { pos: tmpB, normal: nrm, close, ring, alpha, kind: k, size: MARK_R[k], t: now });
      }
      for (const pp of pops) {
        if (i >= MAX_MARKS) break;
        const age = (t - pp.at) / POP_S;
        if (age >= 1 || age < 0) continue;
        const k = kindOf(pp.note);
        markPos(pp.note, tmpB);
        marks.set(i++, { pos: tmpB, normal: nrm, close: 0, ring: 0, alpha: 1, hit: Math.max(0.001, age), result: pp.result || 'perfect', kind: k, size: MARK_R[k], t: now });
      }
      for (; i < MAX_MARKS; i++) marks.hide(i);
    }

    function hud(t) {
      const T = sim.T, cold = T < FORGE.stopT;
      const key = `${Math.round(T)}|${cold}`;
      if (key !== lastHud) {
        lastHud = key;
        ui.set({ heat: { value: hf(T), bands: [{ from: hf(900), to: hf(1150) }], marker: hf(FORGE.stopT), state: cold ? 'cold' : '',
          text: `<b>${Math.round(T)}&deg;C</b> &middot; ${heatColorAt(T).label}` } });
      }
      const st = Math.min(2, sim.stageAt(t));
      stageHud.set(st, W.prog);
      combo.set(W.combo);
      // callouts: the one thing that matters now
      const ph = sim.chart.phrases.find((x) => !x.committed);
      if (T < FORGE.crackT) say('crack', 'Too cold! It will crack', `${input.prompt('esc')} leave to reheat at the forge`, 'warn');
      else if (cold) say('cold', 'Too cold: reheat', `${input.prompt('esc')} leave to reheat at the forge`, 'warn');
      else if (ph && ph.newStage && t < ph.t - 0.05 && ph.t - t < (FORGE.stageGap + 1) * cfg.spb) say(`stage${ph.stage}`, STAGE_LABEL[ph.stage], STAGE_SUB[ph.stage], 'calm');
      else if (endAt >= 0 && heroHit) say('formed', 'Blade formed', '', '');
      else say(null);
      if (ph && ph.stage !== stageShown && t >= ph.t - 0.05) { if (stageShown >= 0) stageHud.flash(); stageShown = ph.stage; }
    }

    function botFrame(t, dt) {
      // schedule presses a moment ahead (human timing error, lapses)
      for (const n of sim.notes) {
        if (n.t - t > 0.9) break;
        if (n.judged || scheduled.has(n)) continue;
        scheduled.add(n);
        const e = bot.pressErr();
        if (n.k !== 'f') n.botAim = n.ub + bot.aimErr() / L();
        if (e == null) continue;
        const at = T0 + n.t + e / 1000, kind = n.k === 'f' ? 'secondary' : 'primary';
        input.inject(kind, { at }); input.inject(`${kind}Up`, { at: at + 0.06 });
      }
      // aim: track the next strike marker's aim point like a hand on a mouse
      const n = sim.nextOf('s', t);
      if (n && n.botAim != null && n.t - t < 0.6) {
        const d = n.botAim - aimUb;
        input.moveMouse((d * Math.min(1, dt * 12)) / 2.2, 0);
      }
    }

    return {
      start(params) {
        p = params; gw = p.workpiece; v = gw.visual;
        gw.work = gw.work || {};
        const saved = gw.work.forge && !gw.work.forge.done ? gw.work.forge : null;
        cfg = forgeConfig(p); cfg.T0 = gw.temp;
        W = saved || newWork(gw.shape);
        if (saved) W.heats++;
        gw.work.forge = W;
        sim = createForgeSim(cfg, W);
        gw.held = true; gw.heatMode = 'manual';
        layOnAnvil(gw);
        if (v) {
          baseY = v.group.position.y;
          gw.setShape({ drawOut: W.prog[0], point: W.prog[1], flip: W.faceFlip }, { instant: true });
          forgeSt = stations.get('forge');
          sparks = anvilSparks(scene);
          if (ctx.hands) { ah = anvilHands(ctx.hands); hammer = hammerDriver(ctx.hands); }
          hp = heatProfile(v); hp.T = sim.T; hp.apply();
          ghost = ghostOutline(v, v.shape);
          marks = kit.worldMarks(scene, { max: MAX_MARKS });
          landing = landingMark(scene);
          aimUb = aimVis = sim.nextOf('s', 0)?.ub ?? 0.3;
          if (hammer) { tongsOn(ctx.hands, v); bladePt(aimVis, 0, tmpA).add(HIT_OFF); hammer.update(0, beat.now(), { hf: tmpA, snap: true }); ah.buckles(); }
          engine.addSystem(sysName, (dt) => rigFrame(dt), 148);
        }
        // chart beat 0 = the first bar line at least 2.5 beats away
        const now = beat.now();
        const b0 = Math.ceil((beat.position(now) + 2.5) / beat.beatsPerBar) * beat.beatsPerBar;
        T0 = beat.timeOf(b0);
        sim.t = now - T0; simNow = sim.t;
        stageHud = stageBar(STAGE_LABEL);
        combo = comboMeter();
        offs.push(input.on('primary', ({ t }) => onStrike(t)));
        offs.push(input.on('secondary', ({ t }) => onFlip(t)));
        kit.sfx('anvil-start', { weapon: p.weapon, resume: !!saved });
        if (saved) kit.popup('good', { at: { x: 0.5, y: 0.27 }, text: `Back to the ${STAGE_LABEL[Math.min(2, W.stage)].toLowerCase()}` });
        hud(sim.t);
      },
      update(dt, t) {
        if (finished) return;
        const now = beat.now(), st = now - T0;
        simNow = st;
        if (bot && !leaving) botFrame(st, dt);
        // aim input: mouse X (screen widths) and A/D
        aimUb = clamp01(aimUb + input.axis.dx * 2.2 + input.axis.x * 1.1 * Math.min(dt, 0.05));
        handleEvents(sim.advanceTo(st));
        if (finished || leaving) return;
        if (W.done && endAt < 0) endAt = now;
        if (endAt >= 0 && now - endAt > (heroHit ? FORGE.heroTail : 0.9)) { finish(); return; }
        // too cold to move at all: the smith puts it back in the fire
        if (sim.T < 690 && !W.done) { kit.popup('miss', { at: { x: 0.5, y: 0.27 }, text: 'Too cold to work' }); leave('cold'); return; }
        hud(st);
      },
      autoplay(skill) { bot = createForgeBot(p.rng, skill, cfg); },
      // lesson prompt anchor: the next strike marker on the blade (or the landing point)
      lessonAnchor() {
        if (!v || !sim) return null;
        const n = sim.nextOf('s', beat.now() - T0);
        return n ? markPos(n, new THREE.Vector3()) : landP.clone();
      },
      dispose() {
        engine.removeSystem(sysName);
        offs.forEach((f) => f()); offs = [];
        stageHud?.hide(); combo?.hide(); call?.remove(); kit.ring.hide(); kit.hint(null); ui.set({ heat: null });
        marks?.dispose(); landing?.dispose(); ghost?.dispose(); ah?.restore();
        forgeSt?.setHeat?.(0.8);
        if (v) v.group.position.y = baseY;
        if (gw) { gw.setTemp(sim?.T ?? gw.temp); gw.held = false; gw.heatMode = 'auto'; }
        input.setAxis?.(0, 0);
      },
      // dev shot: mid-phrase of the draw-out, a PERFECT just landed (sparks, markers, outline, combo)
      _pose({ stage = 0, phrase = 1, note = 3, prog = [0.62, 0, 0], combo: cb = 9, T = 1090, after = 0.03, lift = null, aimOff = 0 } = {}) {
        Object.assign(W, { stage, phrase, prog: prog.slice(), combo: cb, best: cb });
        sim = createForgeSim({ ...cfg, T0: T }, W);
        const ph = sim.chart.phrases[0];
        const strikes = ph.notes.filter((n) => n.k !== 'f');
        const hit = strikes[Math.min(note, strikes.length - 1)];
        for (const n of ph.notes) if (n.t < hit.t) { n.judged = true; n.kind = 'perfect'; }
        hit.judged = true; hit.kind = 'perfect';
        sim.T = T;
        const now = beat.now(); T0 = now - (hit.t + after); simNow = hit.t + after;
        aimUb = aimVis = hit.ub;
        gw.setShape({ drawOut: prog[0], point: prog[1], bevel: 0.15 + 0.2 * prog[2] }, { instant: true });
        v.update(0);
        const u = uOf(v.shape, hit.ub);
        hp.hitU = u; hp.bump = 150; hp.T = T; hp.apply();
        bladePt(hit.ub, hit.e, tmpA).add(HIT_OFF);
        hammer.pose(tmpA, 0); frozen = true;
        tongsOn(ctx.hands, v);
        // the previous blow's embers still skitter over the face, then this impact
        const P = v.strikeAt(u, 0.3).add(SPARK_OFF);
        const fl = v.mesh.material.userData.u?.uFlash?.value; if (fl) fl.y = 7;
        sparks.burst(P.clone().add(new THREE.Vector3(-0.05, 0, 0)), { quality: 0.8, heat: 0.9, seed: 97, flash: 0 });
        sparks.advance(0.42);
        sparks.burst(P, { quality: 1, heat: 0.95, seed: 11, count: Math.round(280 * (1 + 0.07 * cb)) });
        sparks.advance(0.05, { keepFlash: true });
        pops.push({ note: hit, at: hit.t, result: 'perfect' });
        drawMarks(simNow);
        if (lift != null) { // landing-line shot: the hammer wound up over the next mark, aim a touch off it
          const nx = strikes[Math.min(note + 1, strikes.length - 1)];
          aimUb = aimVis = nx.ub + aimOff;
          bladePt(aimVis, 0, tmpB).add(HIT_OFF); hammer.update(0, now, { hf: tmpB, windup: lift, amp: 1, snap: true });
        }
        ghost.set({ intensity: 0.65, flash: 0, t: now });
        // a still PERFECT (popups remove themselves after 0.8 s real time)
        const pj = kit.el('mg-judge perfect', 'Perfect'); pj.style.left = '50%'; pj.style.top = '27%'; pj.style.animation = 'none';
        hud(simNow);
        ctx.hands.update(0, now); ah.buckles();
      },
    };
  },
  simulate(params, skill) {
    const r = simulateForge(params, skill);
    if (params.workpiece?.setShape) params.workpiece.setShape(r.shape);
    return { score: r.score, judgements: r.judgements, flaws: r.flaws, stats: r.stats, extra: { notes: r.notes, duration: r.duration, heats: r.heats } };
  },
};

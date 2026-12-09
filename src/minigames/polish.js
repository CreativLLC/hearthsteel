// Step 10 "Polish and sharpen" at the whetstone bench. After tempering the edge is honed on an oiled
// stone in long even strokes from heel to tip at one constant angle, alternating sides: coarse stone,
// fine stone, then stropped on leather.
// One stroke per bar of the beat clock: press primary on the downbeat, sweep the contact marker
// (mouse X or A/D) so it follows the gold guide that crosses the stone in 3 beats, lift on beat 4;
// the hands flip the blade on the off-beat. Each stroke is judged on start timing, smoothness and end
// timing (PERFECT / GOOD / MISS); with every good stroke the edge line grows brighter from heel to
// tip; a combo counts PERFECT strokes; the last two strokes are on the strop. The finish holds the
// blade up to the fire light and a glint runs the whole edge. Model + bot: bench/polishsim.js.
import * as THREE from 'three';
import { stationLamp } from './kit/prewarm.js';
import { stations } from '../world/stations/index.js';
import { basisQ } from '../player/hands/index.js';
import { section, TYPES, lengthOf } from '../workpiece/shape.js';
import { polishConfig, evalStroke, polishResult, createPolishBot, simulatePolish, strokeDur, guideAt, POLISH } from './bench/polishsim.js';
import { benchHands } from './bench/hands.js';
import { createMotes } from './bench/fx.js';
import { strokeTrack } from './bench/hud.js';
import { finishOverlay } from './bench/finish.js';
import { lessonAt as LA } from './kit/lesson.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeIO = (x) => x * x * (3 - 2 * x);
const station = () => stations.get('whetstone');
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);

// close view across the bench toward the wall: the stone left-right, the oil pot left, the strop right.
// Framed by the blade length (p.workpiece.visual.length): the camera backs off along the same view
// line so the blade plus its sweep fits above the stroke HUD at 16:9 (the update pans along the
// blade with the stroke, PAN of the blade centre's travel).
const VIEW_DIR = new THREE.Vector3(-0.09, 0.86, -0.4).normalize();
const PAN = 0.55;
export function polishView(p) {
  const wp = p?.workpiece, L = Math.max(wp?.visual?.length || 0, wp?.shape ? lengthOf({ ...wp.shape, type: wp.shape.type || wp.weapon }) : 0) || 0.4, P = station().pos, fov = 50;
  const vis = Math.max(0.88, ((1 - PAN) * 0.5 * L + L + 0.12) / 0.8);   // visible height needed (m), HUD band below; dagger/axe/spear keep the close view
  const d = Math.max(0.78, Math.min(2.0, vis / (2 * Math.tan(fov * Math.PI / 360))));
  const T = new THREE.Vector3(P[0] + 0.04, 0.86, P[1] + 0.1).addScaledVector(DIR, 0.09 * vis);
  const C = T.clone().addScaledVector(VIEW_DIR, d);
  return { pos: C.toArray(), target: T.toArray(), fov };
}
// tang -> tip: the blade lies across the stone, tip toward the wall (a little left: world +x is
// screen left from the smith's side); the stroke sweeps it along the stone edge-first (screen right)
const DIR = new THREE.Vector3(0.3, 0, 1).normalize();
const EDGE = new THREE.Vector3().crossVectors(DIR, new THREE.Vector3(0, 1, 0)).normalize();   // local +Z: the leading edge
const HONE = 0.26;        // honing angle (rad): spine raised, the near edge on the stone
const SWEEP = 0.12;       // contact runs from +SWEEP to -SWEEP along the stone (screen left -> right)

export default {
  id: 'polish', step: 'polish', station: 'whetstone', title: 'Polish and Sharpen',
  keys: [{ kind: 'primary', label: 'Press on the downbeat, lift on 4' }, { kind: 'axisX', label: 'Follow the guide' }],
  lesson: { stops: [
    { on: 'primary', need: 'primary', pic: 'click', text: 'Press on the first beat to start a stroke', at: LA.anchor('stone') },
    { on: 'axis', need: 'axisX', pic: 'moveX', text: 'Move the mouse to follow the guide', at: LA.anchor('stone') },
    { on: 'primaryUp', need: 'release', pic: 'click', text: 'Let go on beat four to lift the blade', at: LA.anchor('stone') },
  ] },
  view: (p) => polishView(p),
  create(ctx) {
    const { kit, input, beat, scene, camera } = ctx;
    let p, cfg, gw, v, st, bh, track, judge, ov, dust, lamp = null, bot = null, offs = [];
    let T0 = 0, bar = 0, D = 0, strokes = [], cur = null, finished = false, endT = -1, flip0 = 0, u0 = 0.3;
    let marker = 0, combo = 0, polishLen = 0, gleam = 0, pulse = 0, presentK = 0, glintT = -1, lastBeat = -9, plan = null, planK = -1;
    let panU = 0, camD = new THREE.Vector3(), camLast = new THREE.Vector3(), stropK = 0, lift = 0.02, liftV = 0, gNow = 0, call = null, dustT = 0;
    const tmp = new THREE.Vector3(), sec = {};

    const Tk = (k) => T0 + k * bar;
    const stoneOf = (k) => cfg.stones[k] || 'fine';
    const faceOf = (k) => (flip0 + k) % 2;

    // blade transform: contact progress g (0 heel .. 1 tip) on the stone or strop, lifted by `h`
    function pose(g, h, onStrop, outP, outQ) {
      const a = st.anchors;
      const base = V(onStrop ? a.strop : a.stone), axis = V(onStrop ? a.stropDir : a.strokeDir);
      const S = base.addScaledVector(axis, SWEEP - 2 * SWEEP * g);
      const u = u0 + (0.92 - u0) * g;
      section(v.shape, u, sec);
      const Y = new THREE.Vector3(0, Math.cos(HONE), 0).addScaledVector(EDGE, -Math.sin(HONE));   // the leading edge down on the stone
      outQ.copy(basisQ(DIR, Y));
      outP.copy(S).add(new THREE.Vector3(0, h, 0)).sub(new THREE.Vector3(u * v.length, 0, sec.hw * 0.9).applyQuaternion(outQ));
      return u;
    }
    function present(k, outP, outQ) {
      const a = V(st.anchors.stone);
      const X = new THREE.Vector3(0.75, 0.55, 0.2).normalize();
      const toCam = camera.position.clone().sub(a).normalize();
      outQ.copy(basisQ(X, toCam.addScaledVector(new THREE.Vector3(1, 0, 0), -0.3)));
      outP.copy(a).add(new THREE.Vector3(-0.02, 0.16, -0.1)).sub(new THREE.Vector3(0.5 * v.length, 0, 0).applyQuaternion(outQ));
    }

    const pA = new THREE.Vector3(), qA = new THREE.Quaternion(), pB = new THREE.Vector3(), qB = new THREE.Quaternion();
    function placeHands(t, uC, pressK) {
      if (!bh) return;
      const q = v.group.quaternion;
      const dir = new THREE.Vector3(1, 0, 0).applyQuaternion(q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      const tang = v.pointAt(0.12, new THREE.Vector3());
      const toCam = camera.position.clone().sub(tang).normalize();
      bh.fist('right', { at: tang, along: dir, knuckles: up.clone().multiplyScalar(0.5).addScaledVector(toCam, 0.85).normalize() });
      const uL = 0.8;   // fingertips on the flat past the stone: the contact stays in view
      const at = v.pointAt(uL, new THREE.Vector3());
      const upW = up.clone().multiplyScalar(Math.cos(Math.PI * (v.shape.flip % 1)) >= 0 ? 1 : -1);
      if (upW.y < 0) upW.negate();
      at.addScaledVector(upW, -0.012 - 0.004 * pressK);
      // fingertips on the flat, pointing toward the tip and a little across the blade
      const across = new THREE.Vector3(0, 0, 1).applyQuaternion(q);   // toward the leading edge
      const fingers = dir.clone().multiplyScalar(0.55).add(across).addScaledVector(upW, -0.08).normalize();
      at.addScaledVector(across, -0.035);   // palm over the spine, fingertips press toward the edge
      bh.palm('left', { at, fingers, normal: upW.clone().negate() });
      bh.squeeze('left', pressK * 0.5);
    }

    function startStroke(k, t) {
      cur = { k, pressT: t, err: 0, cov: 0, startDone: true };
      marker = 0;
      const stone = stoneOf(k);
      kit.sfx(stone === 'strop' ? 'strop-stroke' : 'whet-stroke', { stone, phase: 'start', offsetMs: Math.round((t - Tk(k)) * 1000) });
    }
    function endStroke(t, held = false) {
      if (!cur) return;
      const k = cur.k;
      const r = evalStroke(cfg, { pressOff: cur.pressT - Tk(k), releaseOff: held ? null : t - (Tk(k) + D), err: cur.cov > 0 ? cur.err / cur.cov : 1, cover: cur.cov / D });
      record(k, r, t);
      cur = null;
    }
    function record(k, r, t) {
      strokes[k] = r;
      judge.add(r.kind, t);
      combo = r.kind === 'perfect' ? combo + 1 : 0;
      kit.popup(r.kind, { at: { x: 0.5, y: 0.3 }, text: r.text || undefined });
      track.flash(r.kind);
      const stone = stoneOf(k);
      kit.sfx(stone === 'strop' ? 'strop-stroke' : 'whet-stroke', { stone, phase: 'end', kind: r.kind });
      if (r.kind === 'perfect') { kit.shake(0.06 + 0.02 * Math.min(4, combo), 0.18); pulse = 1; if (combo >= 3) kit.sfx('polish-combo', { combo }); }
      if (r.kind === 'miss') kit.shake(0.12, 0.2);
      // the edge grows brighter from heel to tip with every good stroke
      const done = strokes.filter(Boolean);
      polishLen = Math.min(1, done.reduce((a, s) => a + s.value, 0) / cfg.n * 1.08);
      gleam = 0.25 + 0.75 * done.reduce((a, s) => a + s.value, 0) / done.length;
      if (k === cfg.n - 3) say('Now the strop', 'calm');
    }
    const say = (html, cls = '') => { call?.remove(); call = html ? kit.callout(html, { cls }) : null; if (html) setTimeout(() => { call?.remove(); call = null; }, 1400); };

    function finish() {
      if (finished) return; finished = true;
      const all = Array.from({ length: cfg.n }, (_, k) => strokes[k] || evalStroke(cfg, { pressOff: null }));
      const r = polishResult(cfg, all);
      gw.finish = { ...(gw.finish || {}), edgePolish: Math.max(polishLen, r.score), edgeGleam: 0.3 + 0.7 * r.score };
      ov?.sync?.();
      gw.setShape({ marks: Math.max(0, 0.4 - 0.4 * r.score), flip: Math.round(gw.shape.flip) % 2 });
      ctx.done({ score: r.score, judgements: judge.judgements.map(({ t, kind }) => ({ t, kind })), flaws: r.flaws, stats: r.stats, extra: { notes: r.notes } });
    }

    // the whole visual state at beat-clock time `now`; dt = 0 for shots
    function render(dt, now) {
      const b = (now - T0) / beat.spb;                 // beats since the first downbeat
      const k = Math.floor(b / POLISH.barBeats), inBar = b - k * POLISH.barBeats;
      const kk = Math.max(0, Math.min(cfg.n - 1, k));
      const ended = k >= cfg.n;
      const onStrop = stoneOf(kk) === 'strop' && !ended;
      stropK += ((onStrop ? 1 : 0) - stropK) * (dt > 0 ? 1 - Math.exp(-dt * 5) : 1);
      // stroke position: the player's marker while pressed, the return + flip on beat 4
      let g = 0, h = 0.022, flip = faceOf(Math.max(0, Math.min(cfg.n, k)));
      if (b < 0) { g = 0; h = 0.03; flip = faceOf(0); }
      else if (!ended && inBar < POLISH.strokeBeats) {
        g = cur ? marker : (strokes[kk] ? 1 : 0);
        h = cur ? -0.001 : 0.022;
        flip = faceOf(kk);
      } else if (!ended || inBar < POLISH.barBeats) {
        // off-beat: lift, swing back to the heel, flip with a flourish
        const f = easeIO(clamp01((inBar - POLISH.strokeBeats) / 0.9));
        g = 1 - f; h = 0.012 + 0.06 * Math.sin(Math.PI * f);
        flip = faceOf(kk) + (kk < cfg.n - 1 ? f : 0);
      }
      gNow = g;
      if (dt > 0) { liftV += (260 * (h - lift) - 2 * 0.75 * 16 * liftV) * dt; lift += liftV * dt; } else lift = h;
      const fl = flip % 2;
      if (Math.abs((v.shape.flip ?? 0) - fl) > 1e-4) gw.setShape({ flip: fl }, { instant: true });
      // blend stone <-> strop poses, then the finish
      let uC = pose(g, lift, false, pA, qA);
      if (stropK > 0.001) { uC = pose(g, lift, true, pB, qB); pA.lerp(pB, easeIO(stropK)); qA.slerp(qB, easeIO(stropK)); }
      if (presentK > 0) { present(presentK, pB, qB); pA.lerp(pB, easeIO(presentK)); qA.slerp(qB, easeIO(presentK)); }
      v.group.position.copy(pA); v.group.quaternion.copy(qA); v.group.updateMatrixWorld(true);
      placeHands(now, uC, cur ? 1 : 0);
      // edge: polish line + contact glint while stroking + the final running glint
      pulse *= dt > 0 ? Math.exp(-dt * 4) : 1;
      let glint = uC, gi = cur ? 0.35 : 0;
      if (glintT >= 0) { glint = u0 - 0.05 + (1.08 - u0) * clamp01(glintT / 0.75); gi = 1.6 * Math.sin(Math.PI * clamp01(glintT / 0.75)); }
      ov?.set({ polish: polishLen, gleam: gleam * (1 + 0.6 * pulse), glint, glintI: gi });
      ov?.update();
      // honing dust / oil mist at the contact
      if (cur && dt > 0) {
        dustT += dt * 40;
        while (dustT >= 1) { dustT -= 1; dust.puff(v.pointAt(uC, tmp).clone(), 1, { vel: [-0.3, 0.25, -0.1], spread: 0.25, speed: 0.5, seed: (Math.floor(now * 977) + Math.floor(dustT * 13)) >>> 0, jitter: 0.01 }); }
      }
      dust.advance(dt);
      // camera: drift toward the strop, lean in while stroking (position only)
      const sx = V(st.anchors.strop).x - V(st.anchors.stone).x;
      camD.set(sx * 0.55 * easeIO(stropK), -0.012 * (cur ? 1 : 0) + 0.05 * easeIO(presentK), 0.012 * (cur ? 1 : 0));
      panU += ((0.5 - uC) * (1 - presentK) - panU) * (dt > 0 ? 1 - Math.exp(-dt * 3.5) : 1);
      camD.addScaledVector(DIR, panU * v.length * PAN);
      camera.position.add(tmp.copy(camD).sub(camLast)); camLast.copy(camD);
      // HUD
      const beatIdx = b < 0 ? Math.floor(((b % 4) + 4) % 4) : Math.floor(inBar);
      track.set({ guide: b < 0 || ended ? 0 : guideAt(cfg, Tk(kk), now), marker: cur ? marker : g, pressed: !!cur, dir: 1, beat: ended ? -1 : beatIdx,
        stone: stoneOf(kk), stroke: Math.min(cfg.n - 1, Math.max(0, k)), n: cfg.n, showGuide: !ended && b >= 0 && inBar < POLISH.strokeBeats });
      if (Math.floor(b) !== lastBeat) { lastBeat = Math.floor(b); if (b >= -4 && !ended) kit.sfx('beat-tick', { beat: beatIdx, downbeat: beatIdx === 0 }); }
    }

    function botStep(now) {
      const b = (now - T0) / beat.spb, k = Math.round(b / POLISH.barBeats);
      if (k >= 0 && k < cfg.n && k !== planK && now > Tk(k) - 0.8 * beat.spb) {
        planK = k; plan = bot.plan(k);
        if (plan) {
          input.inject('primary', { at: Math.max(now + 0.001, Tk(k) + plan.press) });
          input.inject('primaryUp', { at: Tk(k) + D + plan.release });
        }
      }
      if (cur && plan && cur.k === planK) {
        const x = bot.track(plan, now - cur.pressT);
        input.moveMouse((x - marker) / 3.3, 0);
      }
    }

    return {
      start(params) {
        p = params; gw = p.workpiece; v = gw.visual;
        st = p.station?.anchors?.strop ? p.station : station();
        cfg = polishConfig({ ...p, beat });
        bar = POLISH.barBeats * beat.spb; D = strokeDur(cfg);
        const T = TYPES[p.weapon] || TYPES.dagger;
        u0 = T.tang[0] / (T.tang[0] + T.blade[0]) + 0.03;
        const n0 = Math.ceil(beat.position(beat.now()) / 4 + 1e-6) * 4 + POLISH.leadBeats;
        T0 = beat.timeOf(n0);
        gw.place('whetstone');
        gw.setTemp(Math.min(gw.temp, 30));
        flip0 = Math.round(gw.shape.flip ?? 0) % 2;
        judge = kit.createJudge({ windowMs: p.knobs.windowMs, popups: false });
        track = strokeTrack();
        dust = createMotes(scene, 'dust', 160);
        // the bench lantern's light while we work here (the practical is glow-only so it never reaches the anvil)
        const sa = V(st.anchors.stone);
        lamp = stationLamp(scene); lamp.intensity = 0.9;   // shared, always in the scene (no light-count change)
        lamp.position.set(sa.x - 0.3, sa.y + 0.3, sa.z + 0.02);
        ov = v ? finishOverlay(gw) : null;
        polishLen = gw.finish?.edgePolish ?? 0; gleam = 0.25;
        bh = ctx.hands ? benchHands(ctx.hands, camera) : null;
        bh?.forearm('left', 0.6, 0.5); bh?.forearm('right', 0.85, 0.35);
        offs.push(input.on('primary', ({ t }) => {
          if (cur || finished || endT >= 0) return;
          const k = Math.round((t - T0) / bar);
          if (k < 0 || k >= cfg.n || strokes[k]) return;
          if (t < Tk(k) - 0.9 * beat.spb || t > Tk(k) + 2 * beat.spb) return;
          startStroke(k, t);
        }));
        offs.push(input.on('primaryUp', ({ t }) => { if (cur) endStroke(t); }));
        kit.hint(`${input.prompt('primary')} press on the downbeat &nbsp; ${input.prompt('axisX')} follow the guide &nbsp; lift on 4`);
        kit.sfx('oil-dab');
        say('Coarse stone', 'calm');
        if (v) render(0, beat.now());
      },
      update(dt) {
        if (finished) return;
        dt = Math.min(dt, 0.05);
        const now = beat.now();
        if (bot) botStep(now);
        if (cur) {
          marker = clamp01(marker + input.axis.x * dt / D + input.axis.dx * 3.3);
          const k = cur.k, t0 = Tk(k);
          if (now >= t0 && now <= t0 + D) { cur.err += Math.abs(marker - guideAt(cfg, t0, now)) * dt; cur.cov += dt; }
          if (now > t0 + D + POLISH.relLate * beat.spb) endStroke(now, true);
        }
        // strokes nobody started
        for (let k = 0; k < cfg.n; k++) {
          if (strokes[k] || (cur && cur.k === k)) continue;
          if (now > Tk(k) + 2 * beat.spb) record(k, evalStroke(cfg, { pressOff: null }), Tk(k));
          else break;
        }
        // flip on the off-beat
        const b = (now - T0) / beat.spb;
        if (b > 0 && Math.floor(b) % 4 === 3 && Math.floor(b - dt / beat.spb) % 4 === 2 && Math.floor(b / 4) < cfg.n - 1) kit.sfx('blade-flip');
        // the finish: after the last stroke, hold it up to the fire, a glint runs the edge
        if (endT < 0 && strokes.filter(Boolean).length >= cfg.n && !cur) { endT = 0; kit.sfx('step-flourish'); }
        if (endT >= 0) {
          endT += dt;
          presentK = clamp01((endT - 0.15) / 0.7);
          if (endT > 0.85 && glintT < 0) { glintT = 0; kit.sfx('edge-ting'); kit.popup('perfect', { at: { x: 0.5, y: 0.3 }, text: 'Keen edge' }); kit.shake(0.18, 0.3); }
          if (glintT >= 0) glintT += dt;
          if (endT > POLISH.finishT + 0.2) { if (v) render(dt, now); finish(); return; }
        }
        if (v) render(dt, now);
      },
      autoplay(skill) { bot = createPolishBot(p.rng, skill, cfg); },
      dispose() {
        offs.forEach((f) => f()); offs = [];
        if (lamp) lamp.intensity = 0; track?.hide(); judge?.dispose(); kit.hint(null); call?.remove(); dust?.dispose(); bh?.dispose();
        camera.position.sub(camLast); camLast.set(0, 0, 0);
        if (p && !finished) gw.setShape({ flip: Math.round(gw.shape.flip) % 2 }, { instant: true });
      },
      // dev shot: `stroke` strokes already done by a skilled hand, mid-stroke `inBeat` beats into the next
      _pose({ stroke = 4, inBeat = 1.55, skill = 0.97 } = {}) {
        const b = createPolishBot(p.rng, skill, cfg);
        const now = Tk(stroke) + inBeat * beat.spb;
        for (let k = 0; k < stroke; k++) {
          const pl = b.plan(k) || { press: 0, release: 0, ph: 0, f: 3 };
          record(k, evalStroke(cfg, { pressOff: pl.press, releaseOff: pl.release, err: 0.02 + 0.01 * k % 3, cover: 1 }), Tk(k));
        }
        startStroke(stroke, Tk(stroke) + 0.01);
        marker = clamp01(guideAt(cfg, Tk(stroke), now) - 0.025);
        pulse = 0.6;
        // a few frames for springs and dust
        for (let i = 0; i < 40; i++) render(1 / 60, now);
        render(0, now);
      },
    };
  },
  simulate(params, skill) {
    const r = simulatePolish(params, skill);
    return { score: r.score, judgements: r.judgements, flaws: r.flaws, stats: r.stats, extra: { notes: r.notes, duration: r.duration } };
  },
};

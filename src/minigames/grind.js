// Step 6 "Rough grind the shape and bevels" at the grindstone (docs/ref/8-grind.png).
// The big wet sandstone wheel turns toward the smith; both gloves hold the bare blade (right fist on
// the tang, left palm pressing near the contact) flat-ish across the top of the rim. Hold primary to
// press the blade on the wheel: a thick stream of sparks sprays off the contact, water flicks off the
// wet rim, the bevel goes from dark forge scale to bright ground steel where the wheel has been. The
// blade angle drifts by itself and the wheel pulls it steeper the harder you lean on it: balance it
// with W/S or the mouse in the sweet spot of the HOLD THE ANGLE gauge. Too steep digs a gouge (white
// sparks, screech), too shallow only skates. The edge heats up: dip it in the trough (secondary)
// before it gets too hot to hold. Heel to tip on side A, flip (secondary), side B.
// Model, scoring and bot: bench/grindsim.js (pure, used by simulate()).
import * as THREE from 'three';
import { stations } from '../world/stations/index.js';
import { basisQ } from '../player/hands/index.js';
import { section } from '../workpiece/shape.js';
import { grindConfig, createGrindSim, grindResult, createGrindBot, simulateGrind, zoneOf, GRIND } from './bench/grindsim.js';
import { benchHands } from './bench/hands.js';
import { sparkStream, createMotes } from './bench/fx.js';
import { heatMeter, passBar } from './bench/hud.js';
import { finishOverlay } from './bench/finish.js';
import { lessonAt as LA } from './kit/lesson.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeIO = (x) => x * x * (3 - 2 * x);
const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const station = () => stations.get('grindstone');

// close view from the room side, over the right shoulder of the wheel, like the reference
export function grindView() {
  const P = station().pos;
  return { pos: [P[0] + 0.3, 1.56, P[1] + 0.64], target: [P[0] + 0.12, 1.04, P[1] - 0.4], fov: 60 };
}

const ROLL = (a) => 0.24 + 0.2 * a;          // blade tilt (rad) from the gauge value: spine up = steeper
const THETA_C = 0.12;                         // contact a little past the top, toward the smith
// tang -> tip: the blade crosses the rim on a diagonal, tip away to the left (hilt end near, right)
const DIR = new THREE.Vector3(-0.78, 0, -0.62).normalize();
const NEAR = new THREE.Vector3(-DIR.z, 0, DIR.x).multiplyScalar(-1);   // horizontal, toward the smith (+z)

export default {
  id: 'grind', step: 'grind', station: 'grindstone', title: 'Rough Grind',
  keys: [{ kind: 'primary', label: 'Hold to grind' }, { kind: 'axisY', label: 'Hold the angle' }, { kind: 'secondary', label: 'Dip / flip' }],
  lesson: { stops: [
    { on: 'primary', need: 'hold', pic: 'hold', text: 'Hold the button to press the blade to the wheel', at: LA.anchor('contact') },
    { on: 'axis', after: 0.4, need: 'axisY', pic: 'moveY', text: 'Move the mouse up or down to keep the needle in the green', at: LA.hud('.mg-gauge') },
    { on: 'secondary', need: 'secondary', pic: 'rclick', text: 'Right-click to cool it in the water, or to turn it over', at: LA.anchor('trough') },
  ] },
  view: () => grindView(),
  create(ctx) {
    const { kit, input, beat, scene, camera } = ctx;
    let p, cfg, sim, bot = null, judge, gauge, heatM, pass, bh, stream, water, steam, ov, st, A, R, gw, v;
    let spin = 0, omega = 0, faceUp0 = 0, lift = 0, liftV = 0, press = 0, dipK = 0, slideS = 0, presentK = 0, finished = false, doneT = -1;
    let lastKind = null, perfRun = 0, rumbleT = 0, flickT = 0, emitSeed = 1, call = null, camD = new THREE.Vector3(), camLast = new THREE.Vector3();
    let bevel0 = 0.35, steepWarn = false, noTouchT = 0;
    const qG = new THREE.Quaternion(), qD = new THREE.Quaternion(), pG = new THREE.Vector3(), pD = new THREE.Vector3();
    const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();

    const contact = () => tmp2.set(A.x, A.y + R * Math.cos(THETA_C), A.z + R * Math.sin(THETA_C) * st.anchors.spinDir);
    const tangent = () => new THREE.Vector3(0, -Math.sin(THETA_C), Math.cos(THETA_C) * st.anchors.spinDir).normalize();
    const say = (html, cls = 'warn', sub = '') => { call?.remove(); call = html ? kit.callout(html, { cls, sub }) : null; };

    // blade group transform so local point L sits on world point P, blade axis dir, face normal up
    function bladeXf(P, dir, up, L, outP, outQ) {
      outQ.copy(basisQ(dir, up));
      outP.copy(P).sub(L.clone().applyQuaternion(outQ));
    }
    // the grinding pose for the current sim state
    function grindPose(outP, outQ) {
      const u = sim.contactU, L = v.length;
      section(v.shape, u, sec);
      const roll = ROLL(sim.a) + (sim.h > 0.7 ? 0.03 * Math.sin(sim.t * 31) * (sim.h - 0.7) / 0.3 : 0);
      X.copy(DIR);
      Y.set(0, Math.cos(roll), 0).addScaledVector(NEAR, -Math.sin(roll));   // spine (far side) up, near edge down on the rim
      const C = contact().clone(); C.y += lift;
      bladeXf(C, X, Y, new THREE.Vector3(u * L, 0, -sec.hw * 0.78), outP, outQ);
    }
    // the dip pose: tip down into the trough beside the wheel
    function dipPose(outP, outQ) {
      const T = V(st.anchors.trough), L = v.length;
      X.set(-0.12, -0.93, 0.33).normalize();
      Y.set(0, 0.2, 1).normalize();
      bladeXf(new THREE.Vector3(T.x, T.y - 0.02, T.z), X, Y, new THREE.Vector3(0.9 * L, 0, 0), outP, outQ);
    }
    const sec = {};

    function placeBlade() {
      grindPose(pG, qG);
      let P = pG, Q = qG;
      if (dipK > 0) { dipPose(pD, qD); P = pG.clone().lerp(pD, easeIO(dipK)); Q = qG.clone().slerp(qD, easeIO(dipK)); }
      if (presentK > 0) {
        // the finish: lift it toward the light and show the ground face
        const k = easeIO(presentK);
        const C = contact();
        tmp.set(C.x + 0.12, C.y + 0.16, C.z + 0.12);
        const q2 = basisQ(new THREE.Vector3(-1, 0.25, -0.2).normalize(), new THREE.Vector3(0.3, 0.6, 0.75).normalize());
        P = P.clone().lerp(tmp.clone().sub(new THREE.Vector3(0.55 * v.length, 0, 0).applyQuaternion(q2)), k);
        Q = Q.clone().slerp(q2, k);
      }
      v.group.position.copy(P); v.group.quaternion.copy(Q);
      v.group.updateMatrixWorld(true);
    }
    function placeHands(t) {
      if (!bh) return;
      const q = v.group.quaternion;
      const dir = new THREE.Vector3(1, 0, 0).applyQuaternion(q), up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      const flipUp = v.shape.flip > 0.5 ? -1 : 1;
      // right fist on the tang
      const tang = v.pointAt(0.13, new THREE.Vector3());
      tang.addScaledVector(up, -0.004 * flipUp);
      const toCam = camera.position.clone().sub(tang).normalize();
      bh.fist('right', { at: tang, along: dir, knuckles: up.clone().multiplyScalar(0.55).addScaledVector(toCam, 0.8).normalize() });
      // left palm pressing near the contact, toward the tip
      const uL = Math.max(cfg.u0 - 0.02, sim.contactU - (0.12 + 0.03 * dipK) / Math.max(0.3, v.length));   // pressing just behind the contact
      const at = v.pointAt(uL, new THREE.Vector3());
      const upW = up.clone().multiplyScalar(flipUp);
      at.addScaledVector(upW, -0.012 - 0.003 * press);
      // palm across the blade, fingers over the spine (away from the smith), forearm from the lower left
      const fingers = new THREE.Vector3(-0.2, 0, -1).addScaledVector(dir, -dir.dot(new THREE.Vector3(0.35, 0, -1))).addScaledVector(upW, -0.12).normalize();
      bh.palm('left', { at, fingers, normal: upW.clone().negate() });
      bh.squeeze('left', press * 0.6 + 0.1 * Math.sin(t * 9) * Math.max(0, sim.h - 0.7));
    }

    function onEvents(evs) {
      for (const e of evs) {
        if (e.type === 'tick') {
          judge.add(e.kind, beat.now());
          gauge.flash(e.kind);
          kit.sfx('grind-tick', { kind: e.kind, zone: sim.zone });
          perfRun = e.kind === 'perfect' ? perfRun + 1 : 0;
          // popups on changes and every 4th perfect in a row (a tick every 0.45 s would spam)
          if (e.kind !== lastKind || (e.kind === 'perfect' && perfRun % 4 === 0) || e.text) {
            if (!(e.kind === 'miss' && e.text === 'Too steep')) kit.popup(e.kind, { at: { x: 0.5, y: 0.33 }, text: e.text || undefined });
            if (e.kind === 'perfect' && perfRun >= 4) kit.sfx('grind-streak', { run: perfRun });
          }
          lastKind = e.kind;
        } else if (e.type === 'gouge') {
          judge.add('miss', beat.now());
          kit.popup('miss', { at: { x: 0.5, y: 0.33 }, text: 'Gouge!' });
          kit.sfx('grind-screech', { severity: 1 });
          kit.shake(0.45, 0.3);
          gauge.flash('miss');
          stream.emit(1 / 60, { origin: contact(), dir: tangent().add(new THREE.Vector3(0, 0.5, 0)), rate: 9000, heat: 1, white: 1, speed: 8 });
          lastKind = 'miss'; perfRun = 0;
        } else if (e.type === 'zone') {
          if (e.zone === 'steep') { kit.sfx('grind-bite'); gauge.setState('warn'); }
          else if (e.zone === 'shallow') kit.sfx('grind-skate');
          else if (e.zone === 'sweet') { kit.sfx('grind-sweet'); }
          else if (e.zone === 'lift') kit.sfx('grind-lift');
          if (e.from === 'lift' && e.zone !== 'lift') kit.sfx('grind-contact', { zone: e.zone });
        } else if (e.type === 'dip') {
          kit.sfx('grind-lift');
          if (e.forced) { kit.popup('miss', { at: { x: 0.5, y: 0.33 }, text: 'Too hot to hold!' }); kit.sfx('too-hot'); kit.shake(0.3, 0.3); }
        } else if (e.type === 'dipDone') {
          kit.sfx('blade-out-of-water');
        } else if (e.type === 'sideDone') {
          kit.sfx('side-done', { side: e.side });
          kit.shake(0.22, 0.25);
          if (sim.phase === 'flipwait') {
            kit.popup('perfect', { at: { x: 0.5, y: 0.3 }, text: 'Side A ground' });
            say(`${input.prompt('secondary')} Flip it`, '', 'grind the other face');
          }
        } else if (e.type === 'flip') {
          say(null);
          kit.sfx('blade-flip');
          gw.setShape({ flip: faceUp0 ? 0 : 1 });
        } else if (e.type === 'done') {
          say(null);
          kit.popup('perfect', { at: { x: 0.5, y: 0.3 }, text: 'Bevels ground' });
          kit.sfx('step-flourish');
          kit.shake(0.3, 0.35);
          doneT = 0;
        }
      }
    }

    function hud() {
      gauge.set(sim.a);
      const z = sim.pressed ? sim.zone : zoneOf(cfg, sim.a);
      gauge.setState(z === 'sweet' && sim.pressed ? 'live' : z === 'steep' ? 'warn' : '');
      gauge.setLabel(sim.phase === 'flipwait' || sim.phase === 'flip' ? 'Flip the blade' : z === 'steep' && sim.pressed ? 'Too steep!' : z === 'shallow' && sim.pressed ? 'Skating: steeper' : 'Hold the Angle');
      heatM.set({ heat: sim.h, dipping: sim.phase === 'dip', warn: sim.h > 0.7 && sim.phase === 'grind' });
      const sA = faceUp0 ? 1 : 0;
      pass.set({ a: sim.P[0], b: sim.P[1], side: sim.side });
      // ground mask on the face that is up for each side
      ov.setMask(sA, sim.mask[0], sim.gougeMask[0]);
      ov.setMask(1 - sA, sim.mask[1], sim.gougeMask[1]);
      ov.set({ heat: Math.min(1, sim.h * 1.05) * 0.85 });
    }

    function render(dt, t) {
      // wheel: spins up at the start, sags a little under load
      const want = 5.6 * (1 - 0.12 * press) * (p.knobs?.speed ?? 1);
      omega += (want - omega) * (dt > 0 ? 1 - Math.exp(-dt * 2.5) : 1);
      spin += omega * dt * st.anchors.spinDir;
      st.setSpin?.(spin);
      // blade lift (spring): on the wheel while pressed, a little above when not
      const liftT = sim.phase === 'grind' && sim.pressed ? -0.0015 : sim.phase === 'flip' ? 0.09 * Math.sin(Math.PI * clamp01(sim.phaseT / GRIND.flipT)) : 0.014;
      if (dt > 0) { liftV += (220 * (liftT - lift) - 2 * 0.7 * 15 * liftV) * dt; lift += liftV * dt; } else lift = liftT;
      press += ((sim.pressed ? 1 : 0) - press) * (dt > 0 ? 1 - Math.exp(-dt * 12) : 1);
      dipK += ((sim.phase === 'dip' && sim.phaseT < GRIND.dipT - 0.28 ? 1 : 0) - dipK) * (dt > 0 ? 1 - Math.exp(-dt * 11) : 0);
      if (doneT >= 0) presentK = clamp01(doneT / 0.7);
      placeBlade();
      placeHands(t);
      // bevel shape grows with the work done
      const prog = (sim.P[0] + sim.P[1]) / 2;
      const bTarget = bevel0 + (Math.min(1, bevel0 + 0.55) - bevel0) * prog;
      if (Math.abs(v.shape.bevel - bTarget) > 0.004 && dt > 0) gw.setShape({ bevel: bTarget });
      ov.update();
      hud();
      // sparks: a thick stream off the contact while pressed (white when gouging, sparse when skating)
      const C = contact();
      if (sim.phase === 'grind' && sim.pressed && dt > 0) {
        const z = sim.zone;
        const rate = z === 'sweet' ? 760 : z === 'good' ? 520 : z === 'steep' ? 980 : 70;
        stream.emit(dt, { origin: C, dir: tangent().addScaledVector(new THREE.Vector3(0, 1, 0), z === 'steep' ? 0.15 : -0.05), rate, heat: 0.75 + 0.2 * sim.h, quality: 0.65, white: z === 'steep' ? 0.8 : 0, speed: z === 'shallow' ? 3 : 6.5 });
        rumbleT -= dt; if (rumbleT <= 0) { kit.shake(z === 'steep' ? 0.16 : 0.05, 0.12); rumbleT = 0.09; }
      }
      // water flicking off the wet rim, toward the smith and down
      if (dt > 0) {
        flickT += dt * omega * 9;
        while (flickT >= 1) {
          flickT -= 1; emitSeed = (emitSeed * 69069 + 1) >>> 0;
          const r = (emitSeed % 1000) / 1000, th = 0.25 + 0.9 * r, side = ((emitSeed >> 10) % 100) / 100 - 0.5;
          const o = new THREE.Vector3(A.x + side * 0.14, A.y + R * Math.cos(th), A.z + R * Math.sin(th) * st.anchors.spinDir);
          const tv = [0, -Math.sin(th) * omega * R * 0.55, Math.cos(th) * omega * R * 0.55 * st.anchors.spinDir];
          water.puff(o, 1, { vel: tv, spread: 0.12, speed: 1, seed: emitSeed, jitter: 0.004 });
        }
      }
      water.advance(dt); steam.advance(dt);
      // camera: lean in a touch while pressing, follow the dip down a little (position only: shake stays the kit's)
      const slideT = (sim.contactU - cfg.u0) * v.length * 0.55;
      slideS += (slideT - slideS) * (dt > 0 ? 1 - Math.exp(-dt * 2.2) : 1);
      camD.set(-DIR.x * slideS, -0.012 * press - 0.06 * easeIO(dipK), -DIR.z * slideS - 0.01 * press);
      camera.position.add(tmp.copy(camD).sub(camLast)); camLast.copy(camD);
    }

    function finish() {
      if (finished) return; finished = true;
      const r = grindResult(sim);
      // write the outcome into the game workpiece
      gw.setShape({ bevel: Math.min(1, 0.45 + 0.5 * r.score), symmetry: Math.min(1, gw.shape.symmetry + 0.06 * r.parts.even - 0.04 * r.parts.gouges) });
      const sA = faceUp0 ? 1 : 0;
      const ground = [null, null], gouge = [null, null];
      ground[sA] = Array.from(sim.mask[0]); ground[1 - sA] = Array.from(sim.mask[1]);
      gouge[sA] = Array.from(sim.gougeMask[0]); gouge[1 - sA] = Array.from(sim.gougeMask[1]);
      gw.finish = { ...(gw.finish || {}), bevelGround: ground, gouge };
      ov.sync?.();
      ctx.done({ score: r.score, judgements: sim.judgements.map(({ t, kind }) => ({ t, kind })), flaws: r.flaws, stats: r.stats, extra: { notes: r.notes } });
    }

    function botStep(dt) {
      const d = bot.decide(dt, sim);
      input.setAxis(0, d.axisY);
      const now = beat.now();
      if (d.press !== input.primary.down) input.inject(d.press ? 'primary' : 'primaryUp', { at: now });
      if (d.dip || d.flip) { input.inject('secondary', { at: now }); input.inject('secondaryUp', { at: now + 0.05 }); }
    }

    return {
      start(params) {
        p = params; gw = p.workpiece; v = gw.visual;
        st = p.station?.anchors?.axle ? p.station : station();
        A = V(st.anchors.axle); R = st.anchors.radius;
        cfg = grindConfig(p);
        sim = createGrindSim(cfg, p.rng);
        gw.place('grindstone');
        gw.setTemp(Math.min(gw.temp, 40));
        faceUp0 = (gw.shape.flip ?? 0) > 0.5 ? 1 : 0;
        bevel0 = gw.shape.bevel ?? 0.35;
        judge = kit.createJudge({ windowMs: p.knobs.windowMs, popups: false });
        gauge = kit.angle({ label: 'Hold the Angle', sweet: [-cfg.sweet, cfg.sweet], good: [-cfg.good, cfg.good], top: true, ends: ['flat', 'steep'],
          zones: [{ from: -1, to: -cfg.good, color: '#3a4a5a' }, { from: cfg.good, to: 1, color: '#8a1a0a' }] });
        heatM = heatMeter(); pass = passBar();
        stream = sparkStream(scene); stream.seed(p.seed * 31 + 7);
        water = createMotes(scene, 'water', 260); steam = createMotes(scene, 'steam', 90);
        ov = v ? finishOverlay(gw) : null;
        if (ov) ov.set({ heat: 0 });
        bh = ctx.hands ? benchHands(ctx.hands, camera) : null;
        bh?.forearm('left', 0.45, 0.75); bh?.forearm('right', 0.9, 0.3);
        kit.hint(`${input.prompt('primary')} hold to grind &nbsp; ${input.prompt('axisY')} angle &nbsp; ${input.prompt('secondary')} dip`);
        kit.sfx('grind-wheel', { state: 'start' });
        kit.sfx('water-flick', { state: 'start' });
        if (!v) return;
        render(0, 0);
      },
      update(dt, t) {
        if (finished) return;
        dt = Math.min(dt, 0.05);
        if (bot) botStep(dt);
        const inp = { press: input.primary.down, axisY: input.axis.y, mouseDy: input.axis.dy * (innerHeight / Math.max(1, innerWidth)),   // dy is in screen heights: same scale as dx (screen widths)
          dip: input.secondary.pressed && sim.phase === 'grind', flip: input.secondary.pressed && sim.phase === 'flipwait' };
        if (doneT < 0) {
          const pre = sim.phase, h0 = sim.h;
          const evs = sim.step(dt, inp);
          onEvents(evs);
          // the dip: hiss + steam the moment the edge meets the water
          if (sim.phase === 'dip' && sim.phaseT >= 0.24 && sim.phaseT - dt < 0.24) {
            const T = st.anchors.trough;
            kit.sfx('dip-hiss', { heat: h0 }); kit.sfx('steam-puff');
            steam.puff(new THREE.Vector3(T[0], T[1] + 0.03, T[2]), 10 + Math.round(30 * Math.max(0.2, h0)), { vel: [0, 0.6, 0.05], spread: 0.35, speed: 0.8, seed: p.seed + sim.dips * 7, jitter: 0.05 });
            water.puff(new THREE.Vector3(T[0], T[1] + 0.01, T[2]), 24, { vel: [0, 1.6, 0.2], spread: 0.6, speed: 1, seed: p.seed + sim.dips * 13, jitter: 0.03 });
            kit.shake(0.12, 0.2);
          }
          if (pre === 'grind' && sim.phase === 'grind' && !sim.pressed) noTouchT += dt; else noTouchT = 0;
        } else {
          doneT += dt;
          if (doneT > GRIND.finishT) { finish(); return; }
        }
        if (v) render(dt, t);
      },
      autoplay(skill) { bot = createGrindBot(p.rng, skill, cfg); },
      dispose() {
        gauge?.hide(); heatM?.hide(); pass?.hide(); judge?.dispose(); kit.hint(null); call?.remove();
        water?.dispose(); steam?.dispose(); bh?.dispose();
        if (input.setAxis) input.setAxis(0, 0);
        camera.position.sub(camLast); camLast.set(0, 0, 0);
        kit.sfx('grind-wheel', { state: 'stop' }); kit.sfx('water-flick', { state: 'stop' });
        if (p && !finished) gw.setTemp(Math.min(gw.temp, 40));
      },
      // dev shot: play the model with the bot up to time `t` (s) and freeze that frame
      _pose({ t = 5.0, skill = 0.97, sparks = 0.45 } = {}) {
        bot = createGrindBot(p.rng, skill, cfg);
        const dt = 1 / 60;
        while (sim.t < t && sim.phase !== 'done') {
          const d = bot.decide(dt, sim); const evs = sim.step(dt, d);
          for (const e of evs) if (e.type === 'tick' || e.type === 'gouge') judge.add(e.type === 'gouge' ? 'miss' : e.kind, sim.t);
          if (sim.phase === 'flip' && v) gw.setShape({ flip: faceUp0 ? 0 : 1 }, { instant: true });
        }
        bot = null;
        sim.pressed = true; sim.zone = zoneOf(cfg, sim.a);
        omega = 5.6; spin = t * 5.6; press = 1; lift = -0.0015;
        const prog = (sim.P[0] + sim.P[1]) / 2;
        gw.setShape({ bevel: bevel0 + (Math.min(1, bevel0 + 0.55) - bevel0) * prog }, { instant: true });
        v.update(0);
        render(0, t);
        // let the stream, the water and the springs run for a moment so the frame is mid-action
        const n = Math.round(sparks * 60);
        for (let k = 0; k < n; k++) { render(1 / 60, t + k / 60); stream.sparks.advance(1 / 60, { keepFlash: true }); }
        kit.popup('perfect', { at: { x: 0.5, y: 0.33 } });
      },
    };
  },
  simulate(params, skill) {
    const r = simulateGrind(params, skill);
    if (params.workpiece?.setShape) params.workpiece.setShape({ bevel: Math.min(1, 0.45 + 0.5 * r.score) });
    return { score: r.score, judgements: r.judgements.map(({ t, kind }) => ({ t, kind })), flaws: r.flaws, stats: r.stats, extra: { notes: r.notes, duration: r.duration } };
  },
};

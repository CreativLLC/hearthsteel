// Step 4 "Cut the fuller (the groove)" at the anvil (docs/ref/7-fuller.png). The hot blade lies on the
// anvil face; the left glove holds a round-nosed top fuller on it, the right swings the hammer onto
// the tool. A pale guide line runs down the blade's midline. A steady-hand steering game, not a timing
// game: the tool drifts sideways by itself (smooth noise, a little more toward the tip) and every blow
// kicks it; keep it on the line with mouse X or A/D (the diamond on the bottom gauge) and strike
// whenever it sits centred, at your own pace. Each blow is judged only on centring, sinks one section
// of groove where the tool stands, then the tool steps toward the tip. Off-centre blows make the
// groove wander (drawn on the steel) and cost Balance. The pressure: the steel keeps cooling. The finish: the tool comes off, the glove passes
// along the groove and a glint runs down the fuller.
// Model, scoring and bot: anvil/fullersim.js (pure). Scene: anvil/rig.js, marks.js, fuller-tool.js, hud.js.
import * as THREE from 'three';
import { engine } from '../core/engine.js';
import { heatColorAt } from '../game/data/index.js';
import { section } from '../workpiece/shape.js';
import { fullerConfig, createFullerSim, fullerResult, createFullerBot, simulateFuller, newFullerWork, blowU, FULLER } from './anvil/fullersim.js';
import { ANVIL_VIEW, layOnAnvil, uOf, bladeFrame, anvilSparks, hammerDriver, heatProfile } from './anvil/rig.js';
import { guideLine, grooveOverlay } from './anvil/marks.js';
import { centerGauge, heatStrip, comboMeter } from './anvil/hud.js';
import { fullerTool } from './anvil/fuller-tool.js';
import { benchHands } from './bench/hands.js';
import { events } from '../core/events.js';
import { lessonAt as LA } from './kit/lesson.js';

export const FULLER_VIEW = { pos: [0.44, 1.21, 0.47], target: [0.37, 0.79, -0.6], fov: 60 };
const BAND = 0.42;                 // allowed wander: fraction of the blade half width at |offset| = 1
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const eio = (x) => x * x * (3 - 2 * x);

export default {
  id: 'fuller', step: 'fuller', station: 'anvil', title: 'Cut the Fuller', holdHeat: true,
  keys: [{ kind: 'axisX', label: 'Steer the tool onto the line' }, { kind: 'primary', label: 'Strike when it is centred' }],
  lesson: { stops: [
    { on: 'axis', need: 'axisX', pic: 'moveX', text: 'Move the mouse to keep the tool on the line', at: LA.blade(0.5) },
    { on: 'primary', need: 'primary', pic: 'click', text: 'Click to strike while it sits on the line', at: LA.blade(0.5) },
  ] },
  view: FULLER_VIEW,
  create(ctx) {
    const { kit, input, beat, scene, camera } = ctx;
    let p, cfg, gw, v, sim, W, bot = null, hammer = null, hp = null, guide = null, groove = null, tool = null, bh = null, sparks = null;
    let gauge = null, heatS = null, combo = null, call = null, callKind = '', T0 = 0, offs = [], finished = false, leaving = false;
    let frozen = false, toolUb = 0.1, sink = 0, endT = -1, lastPress = -9, comboN = 0, scheduled = -1, glint = -1, savedR = null;
    const sysName = 'mg-fuller-rig';
    const { axis, across } = bladeFrame();
    const tA = new THREE.Vector3(), tB = new THREE.Vector3(), tC = new THREE.Vector3(), sec = {}, qT = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);

    const say = (kind, html, sub = '', cls = '') => {
      if (callKind === kind) return;
      call?.remove(); call = null; callKind = kind;
      if (kind) call = kit.callout(html, { cls, sub });
    };
    const cutsU = () => W.cuts.map((c) => ({ u: uOf(v.shape, c.u), off: c.off, depth: c.depth }));
    // world point on the top face at blade position ub, `off` gauge units off the midline
    function linePt(ub, off, out) {
      const u = uOf(v.shape, ub);
      v.pointAt(u, out); section(v.shape, u, sec);
      return out.addScaledVector(across, -off * BAND * sec.hw);
    }

    function impact(r) {
      if (!v) return;
      const q = r.kind === 'perfect' ? 1 : r.kind === 'good' ? 0.7 : 0.45, T = sim.T, heat = clamp01((T - 650) / 500);
      const u = uOf(v.shape, blowU(cfg, r.k));
      groove?.rebuild(cutsU(), BAND);
      sink = 1;
      const fl = v.mesh.material.userData.u?.uFlash?.value;
      v.strikeAt(u, 0.12);
      if (fl) fl.y = (2 + 3 * q) * (0.4 + 0.6 * heat);
      hp.hitU = u; hp.bump = 90 * q * (0.4 + 0.6 * heat);
      // sparks squirt out from under the nose, both sides of the tool
      linePt(blowU(cfg, r.k), sim.W.cuts[r.k]?.off ?? 0, tA); tA.y += 0.004;
      sparks.burst(tA, { quality: 0.6 * q, heat, seed: (p.seed * 71 + r.k * 13) >>> 0, count: Math.round(110 + 90 * q * (1 + 0.06 * Math.min(10, comboN))), flash: 0.6 });
      kit.shake(0.14 + 0.18 * q, 0.18);
      kit.sfx(T < 800 ? 'hammer-dull' : 'fuller-strike', { kind: r.kind, heat: Math.round(T), weapon: p.weapon, pitch: 0.7 * (0.85 + 0.3 * clamp01((T - 700) / 450)) });
      if (r.crack) { kit.popup('miss', { at: { x: 0.5, y: 0.36 }, text: 'Crack risk!' }); kit.sfx('steel-crack-tick', { severity: r.crack }); }
    }

    function onStrike(t) {
      if (finished || endT >= 0 || sim.done) return;
      if (t - lastPress < 0.1) return;
      lastPress = t;
      const r = sim.press();
      if (!r) return;
      sim.events.length = 0;
      judged(r);
      if (hammer) hammer.swing(beat.now(), r.kind === 'perfect' ? 1 : 0.7, () => impact(r)); else impact(r);
    }
    function judged(r) {
      comboN = r.kind === 'miss' ? 0 : comboN + 1;
      kit.popup(r.kind, { at: { x: 0.5, y: 0.27 }, text: r.kind === 'miss' ? r.why : r.kind === 'perfect' ? 'Dead centre' : 'Close' });
      gauge?.flash(r.kind);
      if (!r.landed) { groove?.rebuild(cutsU(), BAND); }
      else kit.sfx('tool-step', {});
      if (bot && bot.leave(sim.T, cfg.blows - W.k)) leave();
    }
    function leave() { if (leaving) return; leaving = true; gw.work.fuller = W; events.emit('ui:escape'); }   // the runner cancels the step: progress stays in gw.work

    function finish() {
      if (finished) return; finished = true;
      const r = fullerResult(W, cfg);
      gw.setShape({ fuller: r.fuller });
      groove?.set({ dark: 0.22, hot: 0, glintI: 0 });
      gw.work.fuller = null;
      ctx.done({ score: r.score, judgements: W.js.map(({ t, kind }) => ({ t, kind })), flaws: r.flaws, stats: r.stats, extra: { notes: r.notes } });
    }

    function rigFrame(dt) {
      if (!sim || !v) return;
      const now = beat.now(), t = now - T0;
      const heat = clamp01((sim.T - 650) / 500);
      hp.T = sim.T; hp.bump *= dt > 0 ? Math.exp(-dt * 2.5) : 1; hp.apply();
      // the tool slides to the current spot, stands off the line by the sim offset, tilts with the kick
      const wantUb = W.k < cfg.blows ? blowU(cfg, W.k) : FULLER.u1;
      toolUb += (wantUb - toolUb) * (dt > 0 ? 1 - Math.exp(-dt / (FULLER.stepT * 0.4)) : 1);
      sink *= dt > 0 ? Math.exp(-dt * 14) : 1;
      const lift = endT >= 0 ? eio(clamp01((now - endT) / 0.35)) * 0.12 : 0;
      linePt(toolUb, sim.off, tA);
      tA.y += -0.0022 * sink + lift;
      tool.group.position.copy(tA);
      qT.setFromAxisAngle(X, -0.18 * Math.max(-1, Math.min(1, sim.kv * 0.6)));
      tool.group.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-axis.z, axis.x)).multiply(qT);
      tool.group.visible = lift < 0.11;
      tool.group.updateMatrixWorld(true);
      tool.hotMat.emissiveIntensity = 0.25 + 1.2 * heat * (0.5 + 0.5 * sink);
      // hammer onto the tool's striking face; wind up toward each prompt
      tB.copy(tool.top).applyMatrix4(tool.group.matrixWorld);
      let windup = 0;
      if (!sim.done && endT < 0) windup = sim.ready ? 0.6 : 0;    // raised (a short lift: it stays under the top of the view) and waiting
      if (endT >= 0) tB.y += 0.05;
      if (!frozen) hammer?.update(dt, now, { hf: tB, windup, amp: 0.5 });
      // left glove: fist on the leather wrap; at the finish a flat pass along the groove
      if (bh) {
        if (endT < 0 || now - endT < 0.35) {
          tC.copy(tool.grip).applyMatrix4(tool.group.matrixWorld);
          const along = tool.handleDir.clone().transformDirection(tool.group.matrixWorld).negate();
          const toCam = camera.position.clone().sub(tC).normalize();
          bh.fist('left', { at: tC, along, knuckles: new THREE.Vector3(0, 1, 0).multiplyScalar(0.35).addScaledVector(toCam, 0.9).normalize() });
        } else {
          const k = eio(clamp01((now - endT - 0.35) / 0.9));
          linePt(FULLER.u0 + (FULLER.u1 - FULLER.u0) * k, 0, tC); tC.y += 0.03;
          const fingers = axis.clone().multiplyScalar(0.4).addScaledVector(across, -1).normalize();
          bh.palm('left', { at: tC, fingers, normal: new THREE.Vector3(0, -1, 0) });
        }
      }
      // guide line + groove
      guide?.set({ t: now, k: W.k / cfg.blows, a: endT >= 0 ? clamp01(1 - (now - endT) / 0.5) : 1 });
      if (endT >= 0) {
        const g = clamp01((now - endT - 1.2) / 0.8);
        glint = g > 0 && g < 1 ? g : -1;
        groove?.set({ hot: heat, glint: glint, glintI: glint >= 0 ? Math.sin(Math.PI * g) : 0 });
      } else groove?.set({ hot: heat });
    }

    function hud(t) {
      const T = sim.T, cold = T < 800;
      gauge.set({ off: sim.off, state: Math.abs(sim.off) <= cfg.sweet ? 'live' : Math.abs(sim.off) > cfg.good ? 'warn' : '', text: endT >= 0 ? 'Groove cut' : Math.abs(sim.off) > cfg.good ? 'Off the line!' : Math.abs(sim.off) <= cfg.sweet ? 'Strike!' : 'Steer to the line' });
      heatS.set({ T, cold });
      combo.set(comboN);
      if (T < 750) say('crack', 'Too cold! It will crack', `${input.prompt('esc')} leave to reheat at the forge`, 'warn');
      else if (cold) say('cold', 'Too cold: reheat', `${input.prompt('esc')} leave to reheat at the forge`, 'warn');
      else if (endT >= 0) say('done', 'Fuller cut', '', 'calm');
      else say(null);
    }

    return {
      start(params) {
        p = params; gw = p.workpiece; v = gw.visual;
        gw.work = gw.work || {};
        const saved = gw.work.fuller && !gw.work.fuller.done ? gw.work.fuller : null;
        cfg = fullerConfig(p); cfg.T0 = gw.temp;
        W = saved || newFullerWork();
        if (saved) W.heats++;
        gw.work.fuller = W;
        sim = createFullerSim(cfg, W, p.rng);
        gw.held = true; gw.heatMode = 'manual';
        layOnAnvil(gw, { back: p.weapon === 'longsword' ? 0.3 : 0.22 });
        if (v) {
          sparks = anvilSparks(scene);
          hp = heatProfile(v); hp.T = sim.T; hp.wide = 0.6; hp.apply();
          tool = fullerTool(scene);
          guide = guideLine(v, uOf(v.shape, FULLER.u0), uOf(v.shape, FULLER.u1));
          groove = gw._fullerGroove || grooveOverlay(v, { u0: uOf(v.shape, FULLER.u0 - 0.04), u1: uOf(v.shape, FULLER.u1 + 0.04) });
          gw._fullerGroove = groove;
          groove.set({ dark: 0.55 }); groove.rebuild(cutsU(), BAND);
          toolUb = blowU(cfg, W.k);
          if (ctx.hands) {
            const h = ctx.hands;
            bh = benchHands(h, camera);
            h.hammer.traverse((o) => { if (o.isMesh) o.visible = true; });
            h.setGrip('right', 'hammer'); h.snapGrips();
            savedR = { dev: h.right.dev, flex: h.right.flex, roll: h.right.roll };
            h.right.dev = 0.72; h.right.flex = -0.12; h.right.roll = 0.9;
            bh.forearm('left', 0.55, 0.35);
            hammer = hammerDriver(h, { flat: 0.3 });
          }
          rigFrame(0);
          if (ctx.hands) { ctx.hands.update(0, 0); ctx.hands.aimBuckle('right'); ctx.hands.aimBuckle('left', Math.PI * 0.85); }
          engine.addSystem(sysName, (dt) => rigFrame(dt), 148);
        }
        gauge = centerGauge({ sweet: cfg.sweet, good: cfg.good });
        heatS = heatStrip();
        combo = comboMeter({ x: 0.3, y: 0.42 });
        offs.push(input.on('primary', ({ t }) => onStrike(t)));
        kit.sfx('fuller-start', { weapon: p.weapon, resume: !!saved });
        hud(sim.t);
      },
      update(dt, t) {
        if (finished) return;
        const now = beat.now(), st = sim.t;
        dt = Math.max(0, Math.min(0.05, dt));
        if (bot && !sim.done) {
          input.setAxis(bot.steer(dt, sim.off), 0);
          if (bot.decide(dt, sim)) { input.inject('primary', { at: now }); input.inject('primaryUp', { at: now + 0.06 }); }
        }
        const evs = sim.step(dt, sim.done || endT >= 0 ? 0 : input.axis.x, sim.done || endT >= 0 ? 0 : input.axis.dx);
        for (const e of evs) if (e.type === 'blow') judged(e);
        if (leaving) return;
        if (sim.done && endT < 0) { endT = now; kit.sfx('hand-pass', {}); kit.shake(0.2, 0.25); if (bot) input.setAxis(0, 0); }
        if (endT >= 0 && now - endT > 1.2) { if (glint < 0 && now - endT > 1.25) kit.sfx('glint', {}); }
        if (endT >= 0 && now - endT > FULLER.finishT) { finish(); return; }
        if (sim.T < 690 && !sim.done) { kit.popup('miss', { at: { x: 0.5, y: 0.27 }, text: 'Too cold to work' }); leave(); return; }
        hud(st);
      },
      autoplay(skill) { bot = createFullerBot(p.rng, skill, cfg); },
      dispose() {
        engine.removeSystem(sysName);
        offs.forEach((f) => f()); offs = [];
        gauge?.hide(); heatS?.hide(); combo?.hide(); call?.remove(); kit.ring.hide(); kit.hint(null);
        guide?.dispose(); tool?.dispose();
        if (!finished) groove?.set({ hot: 0, glintI: 0 });
        if (bh) { bh.dispose(); if (savedR) Object.assign(ctx.hands.right, savedR); }
        if (gw) { gw.setTemp(sim?.T ?? gw.temp); gw.held = false; gw.heatMode = 'auto'; }
        input.setAxis?.(0, 0);
      },
      // dev shot: mid-groove, a PERFECT blow just landed on the tool
      _pose({ k = 3, off = 0.05, T = 1040 } = {}) {
        const offs0 = [0.04, -0.08, 0.1, 0.02, -0.05];
        for (let i = 0; i < k; i++) W.cuts.push({ u: blowU(cfg, i), off: offs0[i % 5], depth: 0.9 });
        W.k = k - 1; W.cuts.pop();
        sim = createFullerSim({ ...cfg, T0: T }, W, p.rng);
        sim.off = off; sim.T = T;
        const r = sim.blow(); sim.events.length = 0;
        sim.off = off;
        comboN = 6;
        toolUb = blowU(cfg, r.k);
        const now = beat.now();
        // tool stays on the struck spot for the frame
        W.k = r.k; rigFrame(0); W.k = r.k + 1;
        groove.rebuild(cutsU(), BAND);
        tB.copy(tool.top).applyMatrix4(tool.group.matrixWorld);
        hammer.pose(tB, 0); frozen = true;
        linePt(blowU(cfg, r.k), off, tA); tA.y += 0.004;
        sparks.burst(tA.clone().add(new THREE.Vector3(-0.07, 0, 0)), { quality: 0.6, heat: 0.9, seed: 31, flash: 0, count: 120 });
        sparks.advance(0.4);
        sparks.burst(tA, { quality: 0.9, heat: 0.95, seed: 7, count: 230 });
        sparks.advance(0.05, { keepFlash: true });
        hp.hitU = uOf(v.shape, blowU(cfg, r.k)); hp.bump = 90; hp.apply();
        const pj = kit.el('mg-judge perfect', 'Dead centre'); pj.style.left = '50%'; pj.style.top = '27%'; pj.style.animation = 'none';
        hud(sim.t);
        ctx.hands.update(0, now); ctx.hands.aimBuckle('right');
      },
    };
  },
  simulate(params, skill) {
    const r = simulateFuller(params, skill);
    if (params.workpiece?.setShape) params.workpiece.setShape({ fuller: r.fuller });
    return { score: r.score, judgements: r.judgements, flaws: r.flaws, stats: r.stats, extra: { notes: r.notes, duration: r.duration, heats: r.heats } };
  },
};

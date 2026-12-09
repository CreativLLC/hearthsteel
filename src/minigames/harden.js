// Step 7 "Harden: heat evenly, then quench". Spatial heat control, no timing ring. Three beats:
//  1. EVEN HEAT at the forge: the blade lies across the coal bed in the tongs; the fire has a hot spot
//     in the middle. Slide it in and out (mouse X or A/D) so every part reaches the hardening bracket
//     (just past non-magnetic, ~800-830 C) at the same time. The thin tip runs ahead, the heel by the
//     tongs lags. The heat map above shows one bar per part; all bars in the band = EVEN HEAT.
//  2. THE CHOICE: oil or water (two brass plaques, one true line each, the smith's tip below).
//  3. THE QUENCH at the trough: one press plunges it point first; steam bursts and boiling kick it
//     sideways, keep it plumb (mouse X or A/D) while the glow dies tip to tang. Crooked = warp,
//     wrong medium + bad luck (worse with uneven heat) = a crack. Lift: dark, wet, steaming.
// Model, scoring and bot: quench/hardsim.js (pure, used by simulate()).
import * as THREE from 'three';
import { stations } from '../world/stations/index.js';
import { QUENCH } from '../game/data/index.js';
import { basisQ } from '../player/hands/index.js';
import { hardenConfig, createHardenSim, hardenResult, createHardenBot, simulateHarden, NC, BED, cellB } from './quench/hardsim.js';
import { bladeInCoals, createEmbers } from './forge/scene.js';
import { createMotes } from './bench/fx.js';
import { bladeSkin, glowCard, heatMap, quenchChoice, heelU, tongsHold } from './quench/scene.js';
import { lessonAt as LA } from './kit/lesson.js';

const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const easeIO = (x) => x * x * (3 - 2 * x);
const coal = () => V3(stations.get('forge').anchors.coalTop);
const dip = () => V3(stations.get('quench').anchors.dip);

export function hardenView() { const C = coal(); return { pos: [C.x + 0.1, C.y + 0.95, C.z + 1.5], target: [C.x + 0.06, C.y + 0.02, C.z + 0.05], fov: 50 }; }
export function quenchView() { const D = dip(); return { pos: [D.x + 0.62, D.y + 0.6, D.z + 0.95], target: [D.x - 0.04, D.y + 0.2, D.z], fov: 50 }; }

export default {
  id: 'harden', step: 'harden', station: 'forge', title: 'Harden',
  keys: [{ kind: 'axisX', label: 'Slide it through the fire / keep it plumb' }, { kind: 'primary', label: 'Oil / plunge' }, { kind: 'secondary', label: 'Water' }],
  lesson: { stops: [
    { on: 'axis', need: 'axisX', pic: 'moveX', text: 'Move the mouse to slide it through the fire. Heat it evenly.', at: LA.blade(0.55) },
    { on: 'press', need: 'either', pic: 'either', text: 'Pick the quench: click for oil (gentle), right-click for water (fast, risky)', at: LA.hud('.mg-qc') },
    { on: 'primary', need: 'primary', pic: 'click', text: 'Click to plunge it in', at: LA.anchor('dip', { station: 'quench' }) },
    { on: 'axis', need: 'axisX', pic: 'moveX', text: 'Move against the wobble to keep it plumb', at: LA.anchor('dip', { station: 'quench', dy: 0.25 }) },
  ] },
  view: () => hardenView(),
  holdHeat: true,
  create(ctx) {
    const { kit, input, scene, camera } = ctx;
    let p, cfg, sim, bot = null, gw, v, blade, skin = null, hmap = null, choice = null, plumb = null, call = null, tongs = null;
    let embers, steam, drops, card, forge, quench, uH = 0.25, choiceSel = null, swingT = 0, liftT = 0, res = null, finished = false;
    let offs = [], fire = 0.9, steamT = 0, emberT = 0, rippleT = 0, plungeAt = null, wasEven = false, lastSet = 0, Tq = null, choiceOff = null;
    const qP = new THREE.Vector3(), qQ = new THREE.Quaternion(), fP = new THREE.Vector3(), fQ = new THREE.Quaternion(), tmp = new THREE.Vector3();
    const say = (html, cls = '', sub = '') => { call?.remove(); call = html ? kit.callout(html, { cls, sub }) : null; };

    // ---- blade poses ----
    const bedLeft = () => coal().x - BED / 2;
    function heatPose() {
      const C = coal();
      blade.place({ pos: [bedLeft() + sim.p, C.y + 0.05, C.z + 0.12], yaw: 0, u: 1, roll: 0.45, pitch: 0 });
    }
    // vertical, point down at the dip, tilted by theta in the screen plane; depth = how far the tip is under
    function quenchXf(theta, depth, outP, outQ) {
      const D = dip();
      const right = tmp.set(1, 0, 0).applyQuaternion(camera.quaternion); right.y = 0; right.normalize();
      const X = new THREE.Vector3(0, -Math.cos(theta), 0).addScaledVector(right, Math.sin(theta));
      const toCam = camera.position.clone().sub(D); toCam.y = 0; toCam.normalize();
      outQ.copy(basisQ(X, toCam));
      const tip = new THREE.Vector3(D.x, D.y - depth, D.z);
      outP.copy(tip).sub(new THREE.Vector3(v.length, 0, 0).applyQuaternion(outQ));
    }
    // tongs reach from the smith toward the tang: forward (away from the camera) and down
    const tongDir = () => { const f = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion); f.y = 0; f.normalize(); return f.multiplyScalar(0.75).add(new THREE.Vector3(0, -0.66, 0)).normalize(); };
    const setXf = (P, Q) => { v.group.position.copy(P); v.group.quaternion.copy(Q); v.group.updateMatrixWorld(true); };

    // ---- glow ----
    function heatProfile(T) {
      v?.setHeat((u) => {
        if (u < uH) return Math.max(250, T[0] - (uH - u) / uH * 420);
        const f = ((u - uH) / (1 - uH)) * NC - 0.5, i = Math.max(0, Math.min(NC - 2, Math.floor(f))), k = Math.max(0, Math.min(1, f - i));
        return T[i] + (T[i + 1] - T[i]) * k;
      });
      let m = 0; for (let i = 0; i < NC; i++) m += T[i]; gw.setTemp(m / NC);
    }
    // in the quench each part cools fast once the front has passed it; above the surface slowly
    function quenchTemps(dt) {
      if (!Tq) Tq = Float32Array.from(sim.pulled.T);
      for (let i = 0; i < NC; i++) {
        const under = sim.q.set[i];
        Tq[i] += ((under ? 70 : 380) - Tq[i]) * (1 - Math.exp(-dt * (under ? 3.2 : 0.25)));
      }
      return Tq;
    }

    function startQuench() {
      sim.startQuench();
      kit.sfx('quench-plunge', { medium: sim.medium }); kit.sfx('quench-hiss', { state: 'start', medium: sim.medium });
      kit.shake(0.3, 0.3);
      const D = dip();
      quench.ripple?.(D.x, D.z, 1.2);
      steam.puff(new THREE.Vector3(D.x, D.y + 0.02, D.z), 40, { vel: [0, 0.9, 0.05], spread: 0.3, speed: 0.8, seed: p.seed + 3, jitter: 0.06 });
      drops.puff(new THREE.Vector3(D.x, D.y + 0.01, D.z), 30, { vel: [0, 1.6, 0.1], spread: 0.7, speed: 1, seed: p.seed + 5, jitter: 0.03 });
      hmap?.hide(); hmap = null;   // the heat map was for the fire; the plumb gauge owns the top now
      plumb = kit.angle({ label: 'Keep it plumb', sweet: [-cfg.plumbSweet / cfg.plumbMax, cfg.plumbSweet / cfg.plumbMax], good: [-cfg.warpAt / cfg.plumbMax, cfg.warpAt / cfg.plumbMax], top: true, ends: ['', ''],
        zones: [{ from: -1, to: -cfg.warpAt / cfg.plumbMax, color: '#8a1a0a' }, { from: cfg.warpAt / cfg.plumbMax, to: 1, color: '#8a1a0a' }] });
      kit.hint(`${input.prompt('axisX')} keep it plumb against the steam`);
      say(null);
    }

    function choose(m) {
      if (sim.phase !== 'choice' || sim.phaseT < 0.35) return;
      sim.choose(m);
      choice?.select(m);
      kit.popup('good', { text: QUENCH[m].label, at: { x: 0.5, y: 0.26 } });
      kit.sfx('quench-choose', { medium: m });
      setTimeout(() => { choice?.hide(); choice = null; }, 380);
      choiceOff?.(); choiceOff = null;
      kit.hint(null);
      // swing to the trough
      swingT = 0;
      fP.copy(v ? v.group.position : fP); fQ.copy(v ? v.group.quaternion : fQ);
      kit.camMove.to(quenchView(), 0.85);
      kit.sfx('swing-to-trough');
    }

    function onHeatEvents(evs) {
      for (const e of evs) {
        if (e === 'even-start') { kit.sfx('heat-even'); }
        if (e === 'even' || e === 'time') {
          hmap?.set({ T: sim.pulled.T, even: e === 'even', title: e === 'even' ? 'Even heat!' : 'Out of time' });
          if (e === 'even') { kit.popup('perfect', { text: 'Even heat', at: { x: 0.5, y: 0.3 } }); kit.shake(0.25, 0.25); kit.sfx('step-flourish'); }
          else kit.popup('miss', { text: 'Quench it now', at: { x: 0.5, y: 0.3 } });
          openChoice();
        }
      }
    }
    function openChoice() {
      embers.puff(coal().toArray(), 30, { power: 1.1, seed: p.seed + 77, spread: 0.3 });
      kit.sfx('pull-steel');
      const tips = p.step?.quench?.tips || {};
      choice = quenchChoice({ tip: `<b>Smith's tip:</b> ${tips[cfg.right] || (cfg.right === 'water' ? 'Simple low-carbon steel needs water\'s bite.' : 'Good carbon steel hardens in oil, and oil forgives.')}` });
      choice.keys(`${input.prompt('primary')}`, `${input.prompt('secondary')}`);
      kit.hint(`${input.prompt('primary')} oil &nbsp; ${input.prompt('secondary')} water &nbsp; <span class="mg-kbd">A</span><span class="mg-kbd">D</span> pick`);
      say(null);
      choiceOff = input.on('step', ({ dir }) => { if (dir?.[0]) { choiceSel = dir[0] < 0 ? 'oil' : 'water'; choice?.select(choiceSel); kit.sfx('ui-tick'); } });
      if (bot) { const at = ctx.beat.now() + bot.choiceDelay(); const m = bot.choose(); input.inject(m === 'oil' ? 'primary' : 'secondary', { at }); input.inject(m === 'oil' ? 'primaryUp' : 'secondaryUp', { at: at + 0.08 }); }
    }

    function finishStep() {
      if (finished) return; finished = true;
      const r = res || hardenResult(sim, p.rng);
      ctx.done({ score: r.score, judgements: [
        { t: 0, kind: r.parts.even > 0.8 ? 'perfect' : r.parts.even > 0.5 ? 'good' : 'miss' },
        { t: 1, kind: r.parts.right ? 'perfect' : 'miss' },
        { t: 2, kind: r.parts.straight > 0.85 ? 'perfect' : r.parts.straight > 0.55 ? 'good' : 'miss' }],
      flaws: r.flaws, stats: r.stats, extra: { notes: r.notes } });
    }

    function applyResult() {
      res = hardenResult(sim, p.rng);
      gw.quench = sim.medium;
      if (res.bend > 0.02) gw.setShape({ straightness: Math.max(0.55, (gw.shape.straightness ?? 1) - Math.min(0.4, res.bend * 1.6)) });
      if (res.crackU != null) {
        if (v) { skin = gw._skin || bladeSkin(v); gw._skin = skin; skin.crack(uH + res.crackU * (1 - uH)); }
        gw.finish = { ...(gw.finish || {}), crackU: res.crackU };
        kit.sfx('quench-crack-tink'); kit.popup('miss', { text: 'Tink! A crack', at: { x: 0.5, y: 0.3 } }); kit.shake(0.35, 0.25);
      } else if (res.bend > 0.02) kit.popup('miss', { text: 'Warped', at: { x: 0.5, y: 0.3 } });
      else kit.popup('perfect', { text: 'Straight and hard', at: { x: 0.5, y: 0.3 } });
    }

    // ---- per-frame ----
    function renderHeat(dt, t) {
      heatPose();
      heatProfile(sim.T);
      tongs?.update(v, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0.35).normalize());
      const even = sim.nIn() === NC;
      hmap?.set({ T: sim.T, even, title: even ? 'Even heat!' : 'Even heat' });
      if (even && !wasEven) say('Even heat', 'calm');
      else if (!even && wasEven) say(null);
      wasEven = even;
      // the hot spot breathes; embers trickle from it
      fire += (0.72 + 0.05 * Math.sin(t * 2.3) - fire) * (dt > 0 ? 1 - Math.exp(-dt * 4) : 1);
      forge?.setHeat?.(fire);
      emberT += dt * 4; if (emberT > 1) { emberT = 0; embers.puff(coal().toArray(), 3, { power: 0.7, seed: (p.seed + Math.floor(t * 97)) >>> 0, spread: 0.18 }); }
      embers.advance(dt);
      const hot = sim.T.some((x) => x > cfg.bracket[1] + 40);
      if (hot && !call) say('Too hot: move it', 'warn');
      else if (!hot && call && !even) say(null);
    }

    function renderQuench(dt, t) {
      const q = sim.q, D = dip(), k = sim.phaseT / sim.quenchDur();
      // it goes in steadily point first: the waterline is the cooling front (glow dies tip -> tang)
      const bl = (v?.length ?? 0.5) * (1 - uH), sub = Math.min(0.46, bl * 0.92);
      const depth = -0.01 + (sub + 0.01) * clamp01(k / 0.85) + 0.025 * Math.min(1, k * 12);
      if (v) { quenchXf(q.theta, depth, qP, qQ); setXf(qP, qQ); }
      heatProfile(quenchTemps(dt));
      tongs?.update(v, tongDir(), new THREE.Vector3(0, 1, 0));
      plumb?.set(q.theta / cfg.plumbMax);
      const at = Math.abs(q.theta);
      plumb?.setState(at <= cfg.plumbSweet ? 'live' : at > cfg.warpAt ? 'warn' : '');
      plumb?.setLabel(at > cfg.warpAt ? 'Crooked!' : 'Keep it plumb');
      // steam columns + bubbling ripples, the liquid lit orange under the surface
      const hotK = Tq ? clamp01((Tq.reduce((a, b) => a + b, 0) / NC - 200) / 600) : 0;
      steamT += dt * (8 + 40 * hotK) * (sim.medium === 'water' ? 1.3 : 0.8);
      while (steamT >= 1) { steamT -= 1; const s = ((p.seed * 31 + Math.floor(t * 211)) % 100) / 100 - 0.5;
        steam.puff(new THREE.Vector3(D.x + s * 0.12, D.y + 0.015, D.z + s * 0.05), 1, { vel: [0, 0.7 + hotK, 0.04], spread: 0.18, speed: 0.9, seed: (p.seed + Math.floor(t * 300)) >>> 0, jitter: 0.03 }); }
      rippleT -= dt; if (rippleT <= 0) { rippleT = 0.22; quench.ripple?.(D.x + (Math.sin(t * 13) * 0.04), D.z + Math.cos(t * 7) * 0.03, 0.25 + 0.6 * hotK); }
      card.set(new THREE.Vector3(D.x, D.y + 0.004, D.z), (0.6 + 2.6 * hotK) * (sim.medium === 'oil' ? 1.25 : 1), t);
      steam.advance(dt); drops.advance(dt);
    }

    return {
      start(params) {
        p = params; gw = p.workpiece; v = gw.visual;
        v?.update(0);   // settle a pending shape morph so lengths are current
        cfg = hardenConfig(p);
        sim = createHardenSim(cfg, p.rng);
        forge = stations.get('forge'); quench = stations.get('quench');
        gw.place('forge');
        uH = heelU(gw.shape);
        blade = bladeInCoals(gw, { pos: coal().toArray(), yaw: 0, u: 1, glowGain: 3.2 });
        if (gw._skin) { gw._skin.polish(false); }
        embers = createEmbers(scene, 120);
        steam = createMotes(scene, 'steam', 240); drops = createMotes(scene, 'water', 160);
        card = glowCard(scene, { size: 0.42 });
        tongs = ctx.hands && v ? tongsHold(ctx.hands) : null;
        hmap = heatMap({ n: NC, bracket: cfg.bracket, lo: 640, hi: 900 });
        kit.hint(`${input.prompt('axisX')} slide it through the fire &nbsp; ${input.prompt('primary')} quench now`);
        kit.sfx('forge-start');
        offs.push(input.on('primary', () => {
          if (sim.phase === 'heat') { if (sim.canPull()) { sim.pull('player'); onHeatEvents(['time']); } }
          else if (sim.phase === 'choice') choose(choiceSel || 'oil');
          else if (sim.phase === 'plunge' && swingT > 0.85 && plungeAt == null) plungeAt = 0;
        }));
        offs.push(input.on('secondary', () => { if (sim.phase === 'choice') choose('water'); }));
        if (v) renderHeat(0, 0);
      },
      update(dt, t) {
        if (finished) return;
        dt = Math.min(dt, 0.05);
        if (sim.phase === 'heat') {
          if (bot) input.setAxis(bot.heat(dt, sim).axis, 0);
          onHeatEvents(sim.stepHeat(dt, { axis: input.axis.x, mouse: input.axis.dx }));
          if (v && sim.phase === 'heat') renderHeat(dt, t);
          else embers.advance(dt);
        } else if (sim.phase === 'choice') {
          sim.phaseT += dt; sim.t += dt;
          if (bot) input.setAxis(0, 0);
          embers.advance(dt);
          // the steel waits in the coals while you choose: it does not run away
        } else if (sim.phase === 'plunge') {
          sim.t += dt;
          swingT += dt;
          // carry the blade from the fire to above the trough while the camera swings
          if (v) { const k = easeIO(clamp01(swingT / 0.85)); quenchXf(0, -0.3, qP, qQ); setXf(fP.clone().lerp(qP, k), fQ.clone().slerp(qQ, k)); }
          if (v) tongs?.update(v, tongDir(), new THREE.Vector3(0, 1, 0));
          if (swingT > 0.85 && plungeAt == null && !call) {
            say('Plunge it in', '', `${input.prompt('primary')} point first`);
            kit.hint(`${input.prompt('primary')} plunge it in`);
            if (bot) { const at = ctx.beat.now() + bot.plungeDelay(); input.inject('primary', { at }); input.inject('primaryUp', { at: at + 0.08 }); }
          }
          if (plungeAt != null) startQuench();
          embers.advance(dt); steam.advance(dt);
        } else if (sim.phase === 'quench') {
          if (bot) input.setAxis(bot.quench(dt, sim).axis, 0);
          const evs = sim.stepQuench(dt, { axis: input.axis.x, mouse: input.axis.dx });
          for (const e of evs) {
            if (e.type === 'kick') {
              const D = dip();
              const side = e.side * 0.05;
              steam.puff(new THREE.Vector3(D.x - side, D.y + 0.02, D.z), Math.round(10 + 30 * e.mag), { vel: [-e.side * 0.3, 1.1, 0.05], spread: 0.25, speed: 1, seed: (p.seed + sim.q.kicks * 13) >>> 0, jitter: 0.03 });
              drops.puff(new THREE.Vector3(D.x - side, D.y + 0.01, D.z), Math.round(6 + 14 * e.mag), { vel: [-e.side * 0.4, 1.4, 0.1], spread: 0.5, speed: 1, seed: (p.seed + sim.q.kicks * 7) >>> 0, jitter: 0.02 });
              quench.ripple?.(D.x - side, D.z, 0.6 + e.mag);
              kit.shake(0.08 + 0.35 * e.mag, 0.2);
              kit.sfx('steam-burst', { side: e.side, power: e.mag, medium: sim.medium });
            } else if (e.type === 'set') {
              const bad = sim.q.warp[e.i] > cfg.warpAt;
              if (bad && e.i !== lastSet) { kit.popup('miss', { text: 'Crooked!', at: { x: 0.5, y: 0.34 } }); plumb?.flash('miss'); }
              lastSet = e.i;
              kit.sfx('quench-set', { part: e.i, bad });
            } else if (e.type === 'done') {
              kit.sfx('quench-hiss', { state: 'stop' });
              plumb?.hide(); plumb = null; kit.hint(null);
              applyResult();
              liftT = 0;
            }
          }
          if (v && sim.phase === 'quench') renderQuench(dt, t);
        } else if (sim.phase === 'lift') {
          liftT += dt;
          const D = dip(), k = easeIO(clamp01(liftT / 0.9));
          if (v) { quenchXf(sim.q.theta * (1 - k), 0.45 - 0.75 * k, qP, qQ); setXf(qP, qQ); tongs?.update(v, tongDir(), new THREE.Vector3(0, 1, 0)); }
          heatProfile(quenchTemps(dt).map((x) => Math.min(x, 90)));
          card.set(new THREE.Vector3(D.x, D.y + 0.004, D.z), Math.max(0, 0.6 - liftT), t);
          // steam peels off the wet blade, drips fall from the tip
          if (v && liftT < 1.3) {
            const tip = v.pointAt(0.98, tmp);
            if (Math.floor(liftT * 20) !== Math.floor((liftT - dt) * 20)) {
              steam.puff(v.pointAt(0.3 + 0.6 * ((liftT * 3.7) % 1), new THREE.Vector3()), 3, { vel: [0, 0.5, 0], spread: 0.12, speed: 0.7, seed: (p.seed + Math.floor(liftT * 100)) >>> 0, jitter: 0.02 });
              drops.puff(tip.clone(), 1, { vel: [0, -0.2, 0], spread: 0.05, speed: 1, seed: (p.seed + Math.floor(liftT * 57)) >>> 0, jitter: 0.005 });
            }
          }
          steam.advance(dt); drops.advance(dt);
          if (liftT > 1.5) finishStep();
        }
      },
      autoplay(skill) { bot = createHardenBot(p.rng, skill, cfg); },
      dispose() {
        choiceOff?.(); offs.forEach((f) => f()); offs = [];
        hmap?.hide(); choice?.hide(); plumb?.hide(); call?.remove(); kit.hint(null);
        input.setAxis?.(0, 0);
        embers?.dispose(); steam?.dispose(); drops?.dispose(); card?.dispose(); tongs?.dispose();
        blade?.restore();
        forge?.setHeat?.(0.8);
        kit.sfx('quench-hiss', { state: 'stop' });
        if (gw) gw.setTemp(sim && (sim.phase === 'lift' || finished) ? QUENCH[sim.medium || 'oil'].temp + 20 : gw.temp);
      },
      // dev shot: the quench moment. s = { k (0..1 of the quench), medium, theta }
      _pose(s = {}) {
        const dt = 1 / 60;
        bot = createHardenBot(p.rng, 0.95, cfg);
        if (s.phase === 'heat') {   // the even-heat beat at the forge, t seconds in
          while (sim.phase === 'heat' && sim.phaseT < (s.t ?? 6)) sim.stepHeat(dt, bot.heat(dt, sim));
          bot = null; renderHeat(0, s.t ?? 6); embers.puff(coal().toArray(), 24, { power: 0.8, seed: 5, spread: 0.2 }); embers.advance(0.5);
          return;
        }
        while (sim.phase === 'heat') sim.stepHeat(dt, bot.heat(dt, sim));
        sim.choose(s.medium || 'water'); sim.startQuench();
        camera.position.fromArray(quenchView().pos); camera.lookAt(...quenchView().target); camera.fov = quenchView().fov; camera.updateProjectionMatrix();
        hmap.hide(); hmap = null;
        plumb = kit.angle({ label: 'Keep it plumb', sweet: [-cfg.plumbSweet / cfg.plumbMax, cfg.plumbSweet / cfg.plumbMax], good: [-cfg.warpAt / cfg.plumbMax, cfg.warpAt / cfg.plumbMax], top: true, ends: ['', ''],
          zones: [{ from: -1, to: -cfg.warpAt / cfg.plumbMax, color: '#8a1a0a' }, { from: cfg.warpAt / cfg.plumbMax, to: 1, color: '#8a1a0a' }] });
        const D = dip();
        const n = Math.round((s.k ?? 0.3) * sim.quenchDur() * 60);
        for (let i = 0; i < n; i++) {
          const evs = sim.stepQuench(dt, bot.quench(dt, sim));
          for (const e of evs) if (e.type === 'kick') steam.puff(new THREE.Vector3(D.x - e.side * 0.05, D.y + 0.02, D.z), Math.round(10 + 30 * e.mag), { vel: [-e.side * 0.3, 1.1, 0.05], spread: 0.25, speed: 1, seed: 11 + i, jitter: 0.03 });
          if (i > n - 70) renderQuench(dt, i * dt);
          else quenchTemps(dt);
        }
        if (s.theta != null) sim.q.theta = s.theta;
        renderQuench(0, n * dt);
        kit.hint(`${input.prompt('axisX')} keep it plumb against the steam`);
      },
    };
  },
  simulate(params, skill) {
    const r = simulateHarden(params, skill);
    if (params.workpiece) { params.workpiece.quench = r.parts.choice; params.workpiece.setTemp?.(QUENCH[r.parts.choice || 'oil'].temp + 20); }
    return { score: r.score, judgements: r.judgements, flaws: r.flaws, stats: r.stats, extra: { notes: r.notes, duration: r.duration } };
  },
};

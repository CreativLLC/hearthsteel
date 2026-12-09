// Step 8 "Temper: draw the colours". Spatial heat control, no timing ring, no single stop moment.
// The hardened blade, polished bright, is held flat over LOW coals in the tongs. Mouse X / A-D moves it
// along (which part sits over the hottest coals), mouse Y / W-S brings the spine closer to the coals
// (stronger) or lifts it away (the creep stops). Heat enters at the spine and runs toward the edge and
// along the blade; oxide colours bloom on the bright steel (straw, gold, bronze, purple, blue) and never
// go back. Paint the wanted gradient (the strip top right: this weapon's bands), keep moving so the
// length is even, let the spine go far enough, lift away before the edge passes its colour, then set
// it down (primary). The colour still creeps a moment after you lift. Overshoot at the edge = soft
// edge, undershoot at the spine = brittle. Model, scoring and bot: quench/tempersim.js.
import * as THREE from 'three';
import { stations } from '../world/stations/index.js';
import { TEMPER_COLORS } from '../game/data/index.js';
import { temperConfig, createTemperSim, temperResult, createTemperBot, simulateTemper, NU, NA } from './quench/tempersim.js';
import { bladeInCoals, createEmbers, createShimmer } from './forge/scene.js';
import { bladeSkin, temperStrips, heelU, tongsHold } from './quench/scene.js';
import { lessonAt as LA } from './kit/lesson.js';

const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const coal = () => V3(stations.get('forge').anchors.coalTop);
// the low coals at the front of the bed, well out from under the flames
const spot = () => coal().add(new THREE.Vector3(0, -0.01, 0.34));
// look B: a lower three-quarter view from the smith's side: the blade over the glowing bed with the forge arch,
// the tongs and the gloved arm in frame (was a steep top-down close-up of the coals)
export function temperView() { const C = spot(); return { pos: [C.x + 0.3, C.y + 0.4, C.z + 0.9], target: [C.x - 0.04, C.y + 0.1, C.z - 0.12], fov: 52 }; }
const nearestColor = (T) => TEMPER_COLORS.reduce((a, c) => (Math.abs(c.c - T) < Math.abs(a.c - T) ? c : a), TEMPER_COLORS[0]);

export default {
  id: 'temper', step: 'temper', station: 'forge', title: 'Temper',
  keys: [{ kind: 'axisX', label: 'Move along the blade' }, { kind: 'axisY', label: 'Closer / lift away' }, { kind: 'primary', label: 'Set it down' }],
  lesson: { stops: [
    { on: 'axis', need: 'axis', pic: 'move', text: 'Move the mouse to bring the heat along the blade. Watch the colours run.', at: LA.blade(0.5) },
    { on: 'primary', need: 'primary', pic: 'click', text: 'Click to set it down when the colour is right', at: LA.hud('.mg-tstrip') },
  ] },
  view: () => temperView(),
  create(ctx) {
    const { kit, input, scene, camera } = ctx;
    let p, cfg, sim, bot = null, gw, v, blade, skin, strips, embers, shimmer, forge, tongs, call = null, callK = '';
    let uH = 0.25, hudT = 0, emberT = 0, lastStates = '', finished = false, doneT = -1, offs = [];
    const tmp = new THREE.Vector3();
    const say = (k, html, cls = '', sub = '') => { if (k === callK) return; callK = k; call?.remove(); call = html ? kit.callout(html, { cls, sub }) : null; };

    function pose() {
      const C = spot();
      const lift = 0.035 + sim.h * 0.17 + (doneT >= 0 ? 0.12 * clamp01(doneT / 0.8) : 0);
      blade.place({ pos: [C.x, C.y + lift, C.z], yaw: 0, u: uH + clamp01(sim.x) * (1 - uH), roll: 0.62, pitch: 0 });
      tongs?.update(v, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, -1, 0.5).normalize());
    }
    function glow() {
      // the steel never glows here (max ~330 C); keep the game temperature in step
      let m = 0; for (let i = 0; i < NU * NA; i++) m += sim.T[i];
      gw.setTemp(m / (NU * NA));
      v?.setHeat(40);
    }
    function hud(force = false) {
      const zs = sim.zoneStats();
      strips.set({ grid: sim.Tmax, zones: zs, match: sim.match(), x: sim.phase === 'play' && sim.h < 0.7 ? clamp01(sim.x) : null });
      const st = zs.map((z) => z.state).join();
      if (st !== lastStates && !force) {
        for (const z of zs) if (!lastStates.includes(`${z.id}:${z.state}`)) {
          if (z.state === 'right') { kit.popup('perfect', { text: `${z.label}: ${nearestColor(z.T).label.toLowerCase()}`, at: { x: 0.42, y: 0.3 } }); kit.sfx('temper-zone-right', { zone: z.id }); }
          if (z.state === 'far') { kit.popup('miss', { text: `${z.label} too far`, at: { x: 0.42, y: 0.3 } }); kit.sfx('temper-zone-over', { zone: z.id }); kit.shake(0.15, 0.2); }
        }
      }
      lastStates = zs.map((z) => `${z.id}:${z.state}`).join();
      // the one thing to do now
      const edge = zs.find((z) => z.id === 'edge');
      if (sim.phase !== 'play') say(null);
      else if (edge.err > -cfg.tol * 0.5 && sim.h < 0.6) say('lift', 'Lift it away!', 'warn', `${input.prompt('axisY')}`);
      else if (zs.every((z) => z.state === 'right') && sim.h >= 0.6) say('set', 'Set it down', '', `${input.prompt('primary')}`);
      else if (sim.h >= 0.6 && sim.match() < 0.4 && sim.t > 2) say('closer', 'Bring the spine to the coals', 'calm', `${input.prompt('axisY')}`);
      else say(null);
    }
    function finish() {
      if (finished) return; finished = true;
      const r = temperResult(sim);
      const edge = r.zones.find((z) => z.id === 'edge');
      gw.temperColor = nearestColor(edge.T + edge.err).id;
      gw.finish = { ...(gw.finish || {}), temper: { grid: Array.from(sim.Tmax), nu: NU, na: NA } };
      gw.setTemp(60);
      ctx.done({ score: r.score, judgements: r.zones.map((z, i) => ({ t: i, kind: z.state === 'right' ? 'perfect' : Math.abs(z.err) < cfg.tol * 2.5 ? 'good' : 'miss' })), flaws: r.flaws, stats: r.stats, extra: { notes: r.notes } });
    }

    return {
      start(params) {
        p = params; gw = p.workpiece; v = gw.visual;
        v?.update(0);   // settle a pending shape morph so lengths are current
        cfg = temperConfig(p);
        sim = createTemperSim(cfg);
        forge = stations.get('forge');
        forge?.setHeat?.(0.3);   // low coals
        gw.place('forge');
        uH = heelU(gw.shape);
        blade = bladeInCoals(gw, { pos: coal().toArray(), yaw: 0, u: 0.5, glowGain: 1 });
        if (v) { skin = gw._skin || bladeSkin(v, { nu: NU, na: NA }); gw._skin = skin; skin.setTemper(sim.Tmax); }
        embers = createEmbers(scene, 60);
        shimmer = createShimmer(scene, { w: 0.4, h: 0.25 });
        tongs = ctx.hands && v ? tongsHold(ctx.hands) : null;
        strips = temperStrips(cfg, { nu: NU, na: NA, shape: gw.shape });
        kit.hint(`${input.prompt('axisX')} along &nbsp; ${input.prompt('axisY')} closer / away &nbsp; ${input.prompt('primary')} set it down`);
        kit.sfx('forge-low');
        offs.push(input.on('primary', () => { if (sim.phase === 'play' && sim.t > 1) { sim.end('player'); kit.sfx('temper-set-down'); kit.hint(null); } }));
        if (v) { pose(); glow(); }
        hud(true);
      },
      update(dt, t) {
        if (finished) return;
        dt = Math.min(dt, 0.05);
        if (doneT >= 0) {
          doneT += dt;
          if (v) pose();
          embers.advance(dt);
          if (doneT > 0.9) finish();
          return;
        }
        let d = {};
        if (bot && sim.phase === 'play') { d = bot.step(dt, sim); input.setAxis(d.ax, d.ay); if (d.end) { input.inject('primary', { at: ctx.beat.now() }); input.inject('primaryUp', { at: ctx.beat.now() + 0.08 }); } }
        // mouse up (negative dy) = closer to the coals
        const evs = sim.step(dt, { ax: input.axis.x, ay: input.axis.y, mx: input.axis.dx, my: input.axis.dy * (innerHeight / Math.max(1, innerWidth)) });   // dy in screen widths, like dx
        for (const e of evs) {
          if (e === 'overshoot') { kit.popup('miss', { text: 'The colours ran away!', at: { x: 0.5, y: 0.3 } }); kit.sfx('temper-overrun'); kit.shake(0.3, 0.3); }
          if (e === 'done') { doneT = 0; kit.sfx('steel-set-down'); const r = temperResult(sim); kit.popup(r.score > 0.75 ? 'perfect' : r.score > 0.45 ? 'good' : 'miss', { text: `${Math.round(r.match * 100)}% match`, at: { x: 0.5, y: 0.3 } }); }
        }
        if (v) {
          pose(); glow();
          skin.setTemper(sim.Tmax);
          v.pointAt(uH + clamp01(sim.x) * (1 - uH), tmp);
          shimmer.set(tmp, camera, sim.phase === 'play' ? Math.pow(1 - sim.h, 2) * 0.9 : 0, t);
        }
        // the coals breathe; a few embers rise when the spine is close
        forge?.setHeat?.(0.28 + 0.03 * Math.sin(t * 1.3) + 0.04 * (1 - sim.h));
        emberT += dt * (0.5 + 2 * (1 - sim.h)); if (emberT > 1) { emberT = 0; embers.puff(spot().toArray(), 2, { power: 0.5, seed: (p.seed + Math.floor(t * 61)) >>> 0, spread: 0.2 }); }
        embers.advance(dt);
        hudT -= dt; if (hudT <= 0) { hudT = 1 / 15; hud(); }
        if (Math.floor(sim.t * 2) !== Math.floor((sim.t - dt) * 2) && sim.phase === 'play' && sim.h < 0.6) kit.sfx('temper-tick', { heat: 1 - sim.h });
      },
      autoplay(skill) { bot = createTemperBot(p.rng, skill, cfg); },
      dispose() {
        offs.forEach((f) => f()); offs = [];
        strips?.hide(); call?.remove(); kit.hint(null);
        input.setAxis?.(0, 0);
        embers?.dispose(); shimmer?.dispose(); tongs?.dispose(); blade?.restore();
        forge?.setHeat?.(0.8);
        if (gw && !finished) gw.setTemp(Math.min(gw.temp, 140));
      },
      // dev shot: bot-play to time t (s) and freeze (colours running, heat close)
      _pose({ t = 9, skill = 0.95 } = {}) {
        const b = createTemperBot(p.rng, skill, cfg), dt = 1 / 60;
        while (sim.t < t && sim.phase === 'play') { const d = b.step(dt, sim); sim.step(dt, d); }
        sim.h = Math.min(sim.h, 0.2);
        if (v) { pose(); glow(); skin.setTemper(sim.Tmax); v.pointAt(uH + clamp01(sim.x) * (1 - uH), tmp); shimmer.set(tmp, camera, 0.7, t); }
        embers.puff(spot().toArray(), 14, { power: 0.5, seed: 9, spread: 0.2 }); embers.advance(0.5);
        hud(true);
      },
    };
  },
  simulate(params, skill) {
    const r = simulateTemper(params, skill);
    if (params.workpiece) params.workpiece.setTemp?.(60);
    return { score: r.score, judgements: r.judgements, flaws: r.flaws, stats: r.stats, extra: { notes: r.notes, duration: r.duration } };
  },
};

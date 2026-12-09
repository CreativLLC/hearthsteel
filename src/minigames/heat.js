// Step 2 "Heat to forging heat" (and every reheat: params.reheat = { band, label, forStep }).
// At the bellows beside the forge: the right glove on the lever grip, the blade in the coals.
// Pump (primary) on the beat: the boards squeeze fast and refill slowly, air roars into the fire, it
// flares and throws embers, the steel's glow climbs (the middle in the coals first, the tang lags).
// Hold the needle in the forging band while the soak dial fills (pauses below the band, drains above
// it; white heat burns the steel and throws sparkler sparks), then PULL IT OUT (primary or
// secondary); the top of the band scores best. Off-beat pumps are jerky: more air, a heat spike.
// The model, scoring and bot live in forge/heatsim.js (pure, also used by simulate()).
import * as THREE from 'three';
import { stations } from '../world/stations/index.js';
import { engine } from '../core/engine.js';
import { getSparks } from '../world/fx/sparks.js';
import { heatColorAt } from '../game/data/index.js';
import { judge as judgeKind } from '../game/scoring.js';
import { heatConfig, createHeatSim, heatResult, createHeatBot, simulateHeat, pullQuality, pullKind } from './forge/heatsim.js';
import { bladeInCoals, createEmbers, leverHand } from './forge/scene.js';
import { lessonAt as LA } from './kit/lesson.js';

// close view: the fire on the left, the bellows in the middle, the lever grip at the right hand
export const HEAT_VIEW = { pos: [2.3, 1.7, -1.1], target: [0.8, 1.0, -2.7], fov: 62 };
// the blade lies across the coals: tang out over the front lip (front left), tip into the fire
export const BLADE_POSE = { pos: [0.52, 1.05, -2.86], yaw: 0.93, u: 0.6, roll: 0.6, pitch: -0.05 };
const FIRE_PT = [0.6, 1.0, -2.92];
export const HEAT_ZONES = [
  { to: 650, color: 'linear-gradient(90deg,#5a0a02,#8a1004)' }, { to: 800, color: 'linear-gradient(90deg,#9a1404,#c81a06)' },
  { to: 900, color: 'linear-gradient(90deg,#d42a08,#ec4a0c)' }, { to: 1000, color: 'linear-gradient(90deg,#f06010,#ff8a18)' },
  { to: 1150, color: 'linear-gradient(90deg,#ffa020,#ffc838)' }, { to: 1250, color: 'linear-gradient(90deg,#ffd860,#ffec9a)' },
  { to: 1400, color: 'linear-gradient(90deg,#fff4d0,#ffffff)' },
];
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeIO = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

export default {
  id: 'heat', step: 'heat', station: 'forge', title: 'Heat to Forging Heat',
  keys: [{ kind: 'primary', label: 'Pump on the beat' }, { kind: 'secondary', label: 'Pull it out' }],
  lesson: { stops: [
    { on: 'primary', need: 'primary', pic: 'click', text: 'Click to pump the bellows, on the beat', at: LA.anchor('handle', { station: 'bellows' }) },
    { on: 'primary', nth: 4, need: 'primary', pic: 'click', text: 'Keep pumping on the beat. The needle climbs to the gold band.', at: LA.hud('.mg-thermo') },
    { on: 'secondary', need: 'either', pic: 'rclick', text: 'It is hot enough. Pull it out!', at: LA.blade(0.75) },
  ] },
  view: HEAT_VIEW,
  create(ctx) {
    const { kit, input, beat, scene, camera } = ctx;
    let p, cfg, sim, judge, gauge, blade, lever, embers, sparks, forge, bellows;
    let offs = [], phase = 'play', bot = null, nextDecide = 0, pullAt = null, finished = false;
    let pumpT0 = -9, pumpFrom = 0, pumpPow = 1, pumpVal = 0, pullT = 0, pullRes = null, sparkleT = 0, emberT = 0;
    let call = null, callKind = '', wasZone = 'cold', firstBand = false, t0 = 0, lastPumpT = -9, fireLevel = 0.8;
    const sysName = 'mg-heat-lever';

    const say = (kind, html, sub = '') => {
      if (callKind === kind) return;
      call?.remove(); call = null; callKind = kind;
      if (kind) call = kit.callout(html, { cls: kind === 'pull' ? '' : kind === 'band' ? 'calm' : 'warn', sub });
    };

    function pumpCurve(age) {
      // anticipation (hand lifts), fast squeeze with a little overshoot, short hold, slow refill
      if (age < 0) return { v: pumpVal, lift: 0 };
      if (age < 0.05) return { v: pumpFrom, lift: 0.025 * Math.sin((age / 0.05) * Math.PI * 0.5) };
      if (age < 0.21) { const k = (age - 0.05) / 0.16; return { v: pumpFrom + (1 - pumpFrom) * easeOut(k), lift: 0.025 * (1 - k) }; }
      if (age < 0.3) { const k = (age - 0.21) / 0.09; return { v: 1, lift: -0.012 * Math.sin(k * Math.PI) }; }
      if (age < 0.8) return { v: 1 - easeIO((age - 0.3) / 0.5), lift: 0 };
      return { v: 0, lift: 0 };
    }

    function pump(t) {
      if (phase !== 'play' || sim.ready || t - lastPumpT < 0.12) return;
      lastPumpT = t;
      const off = beat.offset(t);
      const kind = judgeKind(off * 1000, cfg.windowMs);
      sim.pump(kind);
      judge.add(kind, t, Math.round(off * 1000));
      kit.popup(kind, { at: { x: 0.74, y: 0.3 }, text: kind === 'miss' ? 'Off beat' : undefined });
      gauge.flash(kind);
      pumpFrom = pumpVal; pumpT0 = beat.now(); pumpPow = kind === 'miss' ? 1.4 : 1;
      kit.sfx('bellows-pump', { kind, power: pumpPow });
      kit.sfx('fire-roar', { level: Math.min(1.5, sim.air) });
      // embers burst out of the coals with the blast (bigger when jerky)
      embers.puff(FIRE_PT, Math.round((14 + 14 * Math.min(1.5, sim.air)) * pumpPow), { power: 0.9 + 0.5 * Math.min(1.4, sim.air) * pumpPow, seed: (p.seed + sim.pumps.length * 31) >>> 0, spread: 0.26, dir: [-0.3, 0, 0.2] });
      if (kind === 'miss') { kit.shake(0.18, 0.2); kit.sfx('bellows-wheeze'); }
    }

    function pull(reason) {
      if (phase !== 'play') return;
      sim.pull(reason);
      phase = 'pulling'; pullT = 0;
      pullRes = heatResult(sim);
      const q = pullQuality(cfg, sim.pulled.T), kind = pullKind(q);
      judge.add(kind, beat.now(), null);
      say(null);
      const word = sim.pulled.T >= cfg.burn ? 'Burnt' : sim.pulled.T > cfg.band[1] ? 'Too hot' : sim.pulled.T < cfg.band[0] ? 'Too cold' : kind === 'perfect' ? 'Perfect heat' : 'Good heat';
      kit.popup(kind, { text: word });
      kit.sfx('pull-steel', { kind, temp: Math.round(sim.pulled.T) });
      kit.shake(kind === 'perfect' ? 0.35 : 0.2, 0.3);
      embers.puff(FIRE_PT, 40, { power: 1.2, seed: p.seed + 999, spread: 0.3 });
      kit.hint(null); kit.ring.hide();
    }

    function finish() {
      if (finished) return; finished = true;
      const r = pullRes || heatResult(sim);
      const notes = [...r.parts.notes];
      if (r.parts.burnSec > 0.2 && !r.flaws.some((f) => f.kind === 'burn')) notes.push('Touched white heat: it sparked, but did not burn');
      if (sim.pulled.T < cfg.band[0]) notes.push(`Pulled at ${r.parts.pullT} C: below forging heat`);
      else notes.push(`+ Pulled at ${r.parts.pullT} C (${heatColorAt(r.parts.pullT).label.toLowerCase()})`);
      ctx.done({ score: r.score, judgements: judge.judgements.map(({ t, kind }) => ({ t, kind })), flaws: r.flaws, stats: {}, extra: { notes, temp: r.parts.pullT } });
    }

    // visuals from the sim state; time t (s), dt real step (0 in shots)
    function render(dt, t, snap = false) {
      const T = sim.T, z = sim.zone();
      // glow: the middle in the coals at T, the tang lagging until the heat soaks through
      blade.glow(T, Math.min(1, sim.soak + (sim.inBandSec > 0 ? 0.2 : 0)), { flicker: 12 * Math.sin(t * 9.3) * Math.min(1, sim.air) });
      // fire flares with the air
      const want = Math.min(1.3, 0.66 + 0.42 * Math.min(1.3, sim.air) + 0.2 * sim.spike);
      fireLevel += (want - fireLevel) * (dt > 0 ? 1 - Math.exp(-dt * 10) : 1);
      forge?.setHeat?.(fireLevel);
      // sparkler sparks: warning at white heat, a shower when burning
      if (dt > 0 && T > cfg.white - 20) {
        sparkleT -= dt;
        if (sparkleT <= 0) {
          const burn = T >= cfg.burn;
          const pt = blade.visual?.pointAt(0.45 + 0.35 * Math.abs(Math.sin(t * 3.1)));
          if (pt) sparks.burst(pt, { quality: burn ? 0.7 : 0.35, heat: 1, seed: (p.seed + Math.floor(t * 50)) >>> 0, count: burn ? 70 : 22, flash: burn ? 0.35 : 0.12, dir: new THREE.Vector3(0, 1.4, 0) });
          sparkleT = burn ? 0.09 : 0.28;
          if (burn) kit.sfx('steel-burn', { temp: Math.round(T) });
        }
      }
      // a slow trickle of embers while the fire roars
      if (dt > 0) { emberT += dt * (0.5 + 3 * Math.min(1.2, sim.air)); if (emberT > 1) { emberT = 0; embers.puff(FIRE_PT, 2, { power: 0.7, seed: (p.seed + Math.floor(t * 97)) >>> 0, spread: 0.3 }); } }
      embers.advance(dt);
      // gauge
      const rate = sim.rate();
      const state = sim.ready ? 'ready' : z === 'burn' ? 'burn' : z === 'hot' ? 'hot' : 'ok';
      const title = sim.ready ? 'Pull it out' : z === 'burn' ? 'Burning!' : z === 'hot' ? 'Too hot' : z === 'band' ? (p.reheat ? p.reheat.label : 'Forging heat') : z === 'cold' ? 'Too cold' : 'Heating';
      gauge.set({ temp: T, target: cfg.band, soak: sim.soak, soakLabel: z === 'band' || sim.ready ? 'soak' : z === 'hot' || z === 'burn' ? 'drains' : 'paused',
        state, trend: Math.max(-1, Math.min(1, rate / 60)), title,
        readout: `<b>${Math.round(T)}&deg;C</b> &middot; ${heatColorAt(T).label}`, snap });
    }

    // lever + hand run before the hands rig (150) so the glove sits on the grip in the same frame
    function leverSys() {
      if (!sim) return;
      const age = beat.now() - pumpT0;
      const pc = phase === 'pulling' ? { v: Math.max(0, pumpVal - 0.05), lift: 0 } : pumpCurve(age);
      pumpVal = clamp01(pc.v);
      bellows?.setPump?.(pumpVal);
      lever.update(camera, { squeeze: age >= 0 && age < 0.3 ? 1 : 0.2, lift: pc.lift });
    }

    return {
      start(params) {
        p = params;
        cfg = heatConfig(p);
        sim = createHeatSim(cfg);
        forge = stations.get('forge'); bellows = stations.get('bellows');
        p.workpiece.place('forge');
        blade = bladeInCoals(p.workpiece, BLADE_POSE);
        lever = leverHand(ctx.hands, scene);
        embers = createEmbers(scene);
        sparks = getSparks(scene);
        judge = kit.createJudge({ windowMs: cfg.windowMs, popups: false });
        gauge = kit.thermo({ label: p.reheat ? `Reheat: ${p.reheat.label}` : 'Forging Heat', lo: 500, hi: 1400, zones: HEAT_ZONES });
        engine.addSystem(sysName, leverSys, 148);
        t0 = beat.now();
        offs.push(input.on('primary', ({ t }) => {
          if (phase !== 'play') return;
          if (sim.ready) { if (sim.t - sim.readyAt > 0.25) pull('player'); return; }
          pump(t);
        }));
        offs.push(input.on('secondary', () => pull('player')));
        kit.hint(`${input.prompt('primary')} pump on the beat &nbsp; ${input.prompt('secondary')} pull it out`);
        kit.sfx('forge-start');
        render(0, 0);
      },
      update(dt, t) {
        if (finished) return;
        if (phase === 'pulling') {
          pullT += dt;
          // lift the blade out of the coals toward the smith: a dip, a lift, a slide
          const k = pullT < 0.12 ? -0.3 * Math.sin((pullT / 0.12) * Math.PI) : easeOut(clamp01((pullT - 0.12) / 0.45));
          blade.place({ ...BLADE_POSE, pos: [BLADE_POSE.pos[0] - 0.09 * k, BLADE_POSE.pos[1] + 0.13 * Math.max(0, k) - 0.008 * Math.max(0, -k), BLADE_POSE.pos[2] + 0.12 * k] });
          fireLevel += (0.75 - fireLevel) * (1 - Math.exp(-dt * 3)); forge?.setHeat?.(fireLevel);
          embers.advance(dt);
          if (pullT > 1.0) finish();
          return;
        }
        const now = beat.now();
        // bot: decide each beat just before it lands; pull after its reaction time once ready
        if (bot && !sim.ready && now >= nextDecide) {
          const bt = beat.nextBeatTime(now);
          for (const off of bot.onBeat(sim)) { input.inject('primary', { at: bt + off }); input.inject('primaryUp', { at: bt + off + 0.08 }); }
          nextDecide = bt + 0.02 + beat.spb - 0.12;
        }
        sim.step(Math.min(dt, 0.05));
        const z = sim.zone();
        if (z !== wasZone) {
          if (z === 'band' && !firstBand) { firstBand = true; kit.popup('good', { text: p.reheat ? 'In the band' : 'Forging heat', at: { x: 0.5, y: 0.3 } }); kit.sfx('heat-band'); kit.shake(0.12, 0.2); }
          if (z === 'hot') kit.sfx('heat-too-hot');
          if (z === 'burn') { kit.sfx('steel-burn-start'); kit.shake(0.3, 0.3); }
          wasZone = z;
        }
        if (sim.ready && pullAt == null) {
          pullAt = now;
          kit.sfx('soak-done'); kit.shake(0.25, 0.25);
          if (bot) { const at = now + bot.pullDelay(); input.inject('secondary', { at }); input.inject('secondaryUp', { at: at + 0.08 }); }
        }
        // callouts: the one thing to do now
        if (sim.ready) say('pull', 'Pull it out!', `${input.prompt('primary')} or ${input.prompt('secondary')}`);
        else if (z === 'burn') say('burn', 'Burning! Ease off');
        else if (z === 'hot') say('hot', 'Too hot');
        else say(null);
        // beat dial next to the lever
        const prog = 1 - beat.timeToBeat(now) / beat.spb;
        if (!sim.ready) kit.ring.set(prog, z === 'hot' || z === 'burn' ? 'Ease off' : 'Pump', 0.86, 0.3); else kit.ring.hide();
        render(dt, t);
        if (sim.ready && sim.t - sim.readyAt > cfg.readyWait) pull('wait');
        if (sim.t > cfg.maxSec) pull('time');
      },
      autoplay(skill) { bot = createHeatBot(p.rng, skill, cfg); nextDecide = beat.now(); },
      dispose() {
        engine.removeSystem(sysName);
        offs.forEach((f) => f()); offs = [];
        judge?.dispose(); gauge?.hide(); kit.ring.hide(); kit.hint(null); call?.remove();
        embers?.dispose(); lever?.dispose(); blade?.restore();
        forge?.setHeat?.(0.8); bellows?.setPump?.(0);
        if (p && sim) p.workpiece.setTemp(sim.pulled?.T ?? sim.T);
      },
      // dev shots: put the game in a fixed state and draw it. s = { T, soak, air, pumpAge, embersAge }
      _pose(s) {
        Object.assign(sim, { T: s.T, soak: s.soak ?? 0, air: s.air ?? 0, inBandSec: s.soak ? 1 : 0, spike: 0 });
        pumpFrom = 0; pumpT0 = beat.now() - (s.pumpAge ?? 9);
        judge.add('perfect', 0, 0);
        embers.puff(FIRE_PT, 46, { power: 1.4, seed: 4242, spread: 0.26, dir: [-0.3, 0, 0.2] });
        embers.advance(s.embersAge ?? 0.35);
        fireLevel = s.fire ?? 1.25;
        render(0, s.time ?? 0, true);
        kit.ring.set(s.ring ?? 0.85, 'Pump', 0.86, 0.3);
        leverSys();
      },
    };
  },
  simulate(params, skill) {
    const r = simulateHeat(params, skill, 60 / (params.beat?.bpm || 84));
    params.workpiece?.setTemp?.(r.parts.pullT);
    return { score: r.score, judgements: r.judgements, flaws: r.flaws, stats: {}, extra: { duration: r.duration, notes: r.parts.notes } };
  },
};

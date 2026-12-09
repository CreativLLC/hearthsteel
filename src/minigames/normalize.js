// Step 5 "Normalize three times" at the forge. The blade lies tang-out in the coals; a small bar
// magnet with a red-painted end hangs on a thin chain from an iron arm beside it. While the steel is
// magnetic the magnet is pulled onto the blade (clicks, shivers as the pull weakens); at the Curie
// point (~770 C) it lets go and swings free. Pull the blade out (primary) just after that, in the
// thin sweet band on the gauge (a dial counts to the sweet moment once the magnet drops). The blade
// then air-cools on the hearth lip in a quick time-lapse (glow fades, ticks, heat shimmer) and goes
// back in. Three cycles, each a little cooler with a smaller window. Model + bot: forge/normsim.js.
import * as THREE from 'three';
import { stations } from '../world/stations/index.js';
import { heatColorAt } from '../game/data/index.js';
import { normConfig, tempAt, timeTo, cycleKind, cycleNote, overLimit, normResult, createNormBot, simulateNorm, NORM } from './forge/normsim.js';
import { bladeInCoals, createEmbers, createShimmer, createMagnet } from './forge/scene.js';
import { HEAT_ZONES } from './heat.js';
import { lessonAt as LA } from './kit/lesson.js';

export const NORM_VIEW = { pos: [1.0, 1.66, -1.25], target: [0.62, 0.98, -2.7], fov: 48 };
// tang toward the smith over the front lip, the body in the coals, the tip into the fire
const IN = { pos: [0.58, 1.07, -2.72], yaw: Math.PI / 2, u: 0.5, roll: 0.0, pitch: -0.05,
  inFire: (u) => { const t = Math.max(0, Math.min(1, (u - 0.02) / 0.2)); return t * t * (3 - 2 * t); } }; // thin stock: heats nearly evenly
// resting across the front lip of the hearth to cool in still air
const OUT = { pos: [0.66, 0.905, -2.3], yaw: Math.PI - 0.12, u: 0.5, roll: 0, pitch: 0 };
const MAG_U = 0.34;
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeIO = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;
const lerpPose = (a, b, t, arc = 0) => ({ pos: [lerp(a.pos[0], b.pos[0], t), lerp(a.pos[1], b.pos[1], t) + arc * Math.sin(Math.PI * t), lerp(a.pos[2], b.pos[2], t)],
  yaw: lerp(a.yaw, b.yaw, t), u: a.u, roll: lerp(a.roll, b.roll, t), pitch: lerp(a.pitch, b.pitch, t) });
// the pull falls off toward the Curie point; the magnet drops when it can no longer hold (~770 C)
const magnetism = (T, curie) => Math.pow(clamp01((curie + 9 - T) / 90), 1.2);

export default {
  id: 'normalize', step: 'normalize', station: 'forge', title: 'Normalize',
  keys: [{ kind: 'primary', label: 'Pull it out when the magnet lets go' }],
  lesson: { tail: 1.0, stops: [
    { on: 'primary', need: 'primary', pic: 'click', text: 'The magnet let go: it is hot enough. Click to pull it out.', at: LA.blade(0.8) },
  ] },
  view: NORM_VIEW,
  create(ctx) {
    const { kit, input, beat, scene, camera } = ctx;
    let p, cfg, gauge, blade, embers, shimmer, magnet, forge, bot = null;
    let offs = [], phase = 'heat', i = 0, T = 0, Tp = 0, pt = 0, tRelease = null, pulls = [], marks = [], finished = false, judgements = [];
    let call = null, tickT = 0, released = false, home = true, fireT = 0;
    const tmp = new THREE.Vector3();

    function magnetFor(gw) {
      const v = gw.visual;
      if (!v) return null;
      const B = v.pointAt(MAG_U);                       // top of the blade's centre line
      const side = new THREE.Vector3(1, 0, 0);           // the blade runs along -z: hang it on the +x side (lateral on screen)
      const contact = B.clone().addScaledVector(side, 0.026); contact.y += 0.004;
      const pivot = contact.clone().addScaledVector(side, 0.085); pivot.y += 0.36;
      const armTo = new THREE.Vector3(1.36, pivot.y, pivot.z);   // the forge's right pier
      return createMagnet(scene, { pivot, contact, armTo });
    }

    function startCycle() {
      phase = 'heat'; pt = 0; T = cfg.start; tRelease = null; released = false;
      gauge.set({ temp: T, snap: true, ...gaugeOpts() });
    }
    function gaugeOpts() {
      const c = cfg.centers[i], h = cfg.half[i];
      return { target: [c - h, c + h], sweet: [c - 0.4 * h, c + 0.4 * h], pips: { n: cfg.cycles, done: i, marks: marks.slice() } };
    }

    function pull(t, auto = false) {
      if (phase !== 'heat') return;
      const c = cfg.centers[i], h = cfg.half[i], d = T - c;
      const kind = auto ? 'miss' : cycleKind(d, h);
      pulls.push({ T, t: pt }); marks.push(kind);
      judgements.push({ t, kind });
      const note = auto ? 'Overheated' : cycleNote(cfg, i, T);
      kit.popup(kind, { text: note || (kind === 'perfect' ? 'Perfect' : 'Good') });
      gauge.flash(kind);
      kit.sfx('pull-steel', { kind, temp: Math.round(T) });
      kit.shake(kind === 'perfect' ? 0.3 : 0.15, 0.25);
      embers.puff([IN.pos[0], 1.02, IN.pos[2]], kind === 'perfect' ? 30 : 16, { power: 1.1, seed: p.seed + i * 17, spread: 0.18 });
      Tp = T; phase = 'lift'; pt = 0;
      kit.ring.hide(); call?.remove(); call = null;
    }

    function finish() {
      if (finished) return; finished = true;
      const r = normResult(cfg, pulls);
      const notes = pulls.map((P, k) => `Cycle ${k + 1}: ${Math.round(P.T)} C (target ${cfg.centers[k]}) ${cycleNote(cfg, k, P.T) || (Math.abs(P.T - cfg.centers[k]) <= cfg.half[k] * 0.4 ? '- spot on' : '- good')}`)
        .map((n) => (/spot on|good$/.test(n) ? '+ ' + n : n));
      ctx.done({ score: r.score, judgements, flaws: r.flaws, stats: {}, extra: { notes } });
    }

    function render(dt, t) {
      const gw = p.workpiece;
      blade.glow(T, phase === 'heat' ? 0.5 : 1, { flicker: phase === 'heat' ? 6 * Math.sin(t * 7.7) : 0 });
      const m = home ? magnetism(T, cfg.curie) : 0;
      const ev = magnet?.update(dt, m, t);
      if (ev === 'release' && !released && phase === 'heat') {
        released = true; tRelease = pt;
        kit.sfx('magnet-release'); kit.shake(0.1, 0.15);
        kit.popup('good', { text: 'The magnet lets go', at: { x: 0.5, y: 0.28 } });
        if (bot) { const at = beat.now() + bot.delay(i); input.inject('primary', { at }); input.inject('primaryUp', { at: at + 0.08 }); }
      } else if (ev === 'click') kit.sfx('magnet-click', { strength: m });
      // fire: a steady working fire with a slow breath
      fireT += dt;
      forge?.setHeat?.(0.5 + 0.04 * Math.sin(fireT * 1.7)); // a moderate fire: normalizing wants an even heat, and the cherry glow reads
      embers.advance(dt);
      // heat shimmer over the cooling blade
      if (gw.visual && phase !== 'heat') {
        gw.visual.pointAt(0.5, tmp);
        shimmer.set(tmp, camera, clamp01((T - 350) / 500), t);
      } else shimmer.set(tmp.set(0, -10, 0), camera, 0, t);
      const mag = home ? (m > 0.02 ? 'magnet sticks' : 'non-magnetic') : 'cooling in air';
      gauge.set({ temp: T, ...gaugeOpts(), state: phase === 'heat' && T > cfg.centers[i] + cfg.half[i] ? 'hot' : 'ok',
        title: phase === 'heat' ? (released ? 'Pull it out' : 'Watch the magnet') : phase === 'cool' ? 'Cooling in still air' : 'Normalize',
        trend: phase === 'heat' ? 0.6 : phase === 'cool' ? -0.8 : 0,
        readout: `<b>${Math.round(T)}&deg;C</b> &middot; ${heatColorAt(T).label} &middot; ${mag}` });
    }

    return {
      start(params) {
        p = params;
        cfg = normConfig(p);
        forge = stations.get('forge');
        p.workpiece.place('forge');
        blade = bladeInCoals(p.workpiece, IN);
        embers = createEmbers(scene, 120);
        shimmer = createShimmer(scene, { w: 0.7, h: 0.4 });
        magnet = magnetFor(p.workpiece);
        gauge = kit.thermo({ label: 'Normalize', lo: 300, hi: 1000, zones: HEAT_ZONES.filter((z) => z.to <= 1150).concat([]), marks: [{ at: cfg.curie, label: 'Curie 770 C: magnet lets go' }] });
        offs.push(input.on('primary', ({ t }) => pull(t)));
        kit.hint(`${input.prompt('primary')} pull it out just after the magnet lets go`);
        kit.sfx('forge-start');
        startCycle();
        render(0, 0);
      },
      update(dt, t) {
        if (finished) return;
        dt = Math.min(dt, 0.05);
        pt += dt;
        if (phase === 'heat') {
          T = tempAt(cfg, cfg.start, pt);
          if (released) {
            const tc = tRelease + timeTo(cfg, Math.max(cfg.start, tempAt(cfg, cfg.start, tRelease)), cfg.centers[i]); // the sweet moment
            kit.ring.set(clamp01((pt - tRelease) / Math.max(0.05, tc - tRelease)), 'Pull', 0.74, 0.36);
            if (!call && T > cfg.centers[i] + cfg.half[i]) call = kit.callout('Overheating!', { cls: 'warn' });
          }
          if (T >= overLimit(cfg, i)) pull(beat.now(), true);
        } else if (phase === 'lift') {
          // a small dip, lift out of the coals in an arc, lay it across the hearth lip
          const k = pt < 0.08 ? 0 : easeOut(clamp01((pt - 0.08) / (NORM.lift - 0.08)));
          blade.place(lerpPose(IN, OUT, k, 0.12));
          home = false;
          T = Tp - 15 * k;
          if (pt >= NORM.lift) { phase = 'cool'; pt = 0; tickT = 0; kit.sfx('steel-set-down'); }
        } else if (phase === 'cool') {
          // time-lapse air cool: the glow fades to black heat
          T = cfg.start + (Tp - cfg.start) * Math.exp(-pt * 1.5) - 30 * (pt / NORM.cool);
          tickT -= dt; if (tickT <= 0) { kit.sfx('steel-tick', { temp: Math.round(T) }); tickT = 0.35 + 0.1 * Math.sin(pt * 9); }
          if (pt >= NORM.cool) {
            T = cfg.start;
            i++;
            if (i >= cfg.cycles) { phase = 'done'; pt = 0; kit.popup('perfect', { text: 'Normalized', at: { x: 0.5, y: 0.3 } }); kit.sfx('step-flourish'); kit.shake(0.2, 0.3);
              gauge.set({ temp: T, target: null, pips: { n: cfg.cycles, done: cfg.cycles, marks: marks.slice() } }); }
            else { phase = 'back'; pt = 0; kit.sfx('steel-into-coals'); }
          }
        } else if (phase === 'back') {
          const k = easeIO(clamp01(pt / NORM.back));
          blade.place(lerpPose(OUT, IN, k, 0.08));
          if (pt >= NORM.back) { home = true; phase = 'gap'; pt = 0; embers.puff([IN.pos[0], 1.02, IN.pos[2]], 10, { power: 0.6, seed: p.seed + i * 5, spread: 0.15 }); }
        } else if (phase === 'gap') {
          if (pt >= NORM.gap) startCycle();
        } else if (phase === 'done') {
          if (pt > 0.9) { finish(); return; }
        }
        render(dt, t);
      },
      autoplay(skill) { bot = createNormBot(p.rng, skill, cfg); },
      dispose() {
        offs.forEach((f) => f()); offs = [];
        gauge?.hide(); kit.ring.hide(); kit.hint(null); call?.remove();
        embers?.dispose(); shimmer?.dispose(); magnet?.dispose(); blade?.restore();
        forge?.setHeat?.(0.8);
        if (p) p.workpiece.setTemp(phase === 'done' || finished ? 60 : T);
      },
      // dev shots: s = { cycle, T, released (s since release), marks }
      _pose(s) {
        i = s.cycle ?? 0; marks = s.marks || []; phase = 'heat';
        // run the magnet through the heat-up so its swing is a real moment, not a guess
        const tCurie = timeTo(cfg, cfg.start, cfg.curie);
        const tEnd = tCurie + (s.released ?? 0.2);
        magnet.set(magnet.thetaC, true);
        for (let tt = 0; tt < tEnd; tt += 1 / 120) magnet.update(1 / 120, magnetism(tempAt(cfg, cfg.start, tt), cfg.curie), tt);
        pt = tEnd; T = tempAt(cfg, cfg.start, pt); released = true; tRelease = tCurie;
        embers.puff([IN.pos[0], 1.02, IN.pos[2]], 24, { power: 0.8, seed: 99, spread: 0.2 });
        embers.advance(0.6);
        blade.glow(T, 0.5);
        gauge.set({ temp: T, snap: true, ...gaugeOpts(), title: 'Pull it out', trend: 0.6,
          readout: `<b>${Math.round(T)}&deg;C</b> &middot; ${heatColorAt(T).label} &middot; non-magnetic` });
        kit.ring.set(0.7, 'Pull', 0.74, 0.36);
        kit.popup('good', { text: 'The magnet lets go', at: { x: 0.5, y: 0.28 } });
        forge?.setHeat?.(0.5);
      },
    };
  },
  simulate(params, skill) {
    const r = simulateNorm(params, skill);
    params.workpiece?.setTemp?.(60);
    return { score: r.score, judgements: r.judgements, flaws: r.flaws, stats: {}, extra: { duration: r.duration } };
  },
};

// The game-side workpiece: one per order. Holds the craft data (steel, ore, per-step scores, flaws),
// the shape state and heat that drive the visual model (src/workpiece/), and where it is.
//   const gw = createGameWorkpiece(order, { scene })   (scene null = headless, no visual)
//   gw.steel / gw.ore / gw.element / gw.weapon
//   gw.scores[step], gw.stepStats[step], gw.flaws [{ kind: crack|warp|burn, step, cause, severity }]
//   gw.temp (C, game heat; the visual follows it while gw.heatMode === 'auto')
//   gw.shape { type, drawOut, point, bevel, fuller, straightness, symmetry, marks } -> gw.setShape(patch)
//   gw.loc: 'bench' | 'tongs' | 'fire' | 'anvil' | 'trough' | 'grindstone' | 'whetstone' | 'rune-bench'
//           | 'workbench' | 'counter' | 'client' | 'hidden'
//   gw.place(stationIdOr'tongs', { u, yaw, lift })  moves the visual (and sets loc)
//   gw.held = true while a minigame owns the heat (no automatic heating/cooling)
//   gw.addFlaw(kind, cause, severity, step), gw.craft() -> scoring input, gw.stats() -> live stats
//   gw.finish { bevelGround: [faceA, faceB] (0..1 per segment), gouge, edgePolish 0..1, edgeGleam 0..1 } (grind/polish)
import { createWorkpiece } from '../workpiece/workpiece.js';
import { stations } from '../world/stations/index.js';
import { engine } from '../core/engine.js';
import { events } from '../core/events.js';
import { WEAPONS, TEMPS, HEAT_RATES } from './data/index.js';
import { rollupStats } from './scoring.js';
import { carry } from './carry.js';

// station id -> loc name + how the blade lies there
const PLACES = {
  // a piece resting between steps while another order is in hand (rush): on the bench,
  // on the workbench, one spot per order (place('rack', { slot }))
  rack: { loc: 'rack', station: 'workbench', anchor: (a, slot = 0) => a.top && [a.top[0] - 0.42 + 0.3 * (slot % 3), a.top[1] + 0.01, a.top[2] + 0.12], yaw: 0, u: 0.5 },
  forge: { loc: 'fire', anchor: (a) => a.blade?.pos, yawOf: (a) => (a.blade ? Math.atan2(a.blade.dir[2], -a.blade.dir[0]) : Math.PI / 2), u: 0.72 },
  bellows: { same: 'forge' },
  anvil: { loc: 'anvil', anchor: (a) => a.face, yaw: 0.14, u: 0.45 },
  quench: { loc: 'trough', anchor: (a) => a.dip, yaw: 0.3, u: 0.55, lift: -0.015 },
  grindstone: { loc: 'grindstone', anchor: (a) => a.contact, yaw: Math.PI / 2, u: 0.6, lift: 0.004 },
  whetstone: { loc: 'whetstone', anchor: (a) => a.stone, yaw: 0, u: 0.5, lift: 0.006 },
  'rune-bench': { loc: 'rune-bench', anchor: (a) => a.work, yaw: 0, u: 0.5 },
  workbench: { loc: 'workbench', anchor: (a) => a.assembly, yaw: 0, u: 0.5 },
  'material-bench': { loc: 'bench', anchor: (a) => a.items?.fine && [a.items.fine[0] + 0.1, a.items.fine[1] + 0.06, a.items.fine[2]], yaw: Math.PI / 2, u: 0.5 },
  counter: { loc: 'counter', anchor: (a) => a.card, yaw: Math.PI / 2 + 0.4, u: 0.5 },
};

export function createGameWorkpiece(order, { scene = null } = {}) {
  const W = WEAPONS[order.weapon];
  const visual = scene ? createWorkpiece({ scene, shape: { type: order.weapon, drawOut: 0, point: 0, bevel: 0, fuller: 0, straightness: 1, symmetry: 1, marks: 0, seed: order.id * 7 + 3 }, heat: TEMPS.ambient }) : null;
  if (visual) visual.group.visible = false;
  const gw = {
    order, weapon: order.weapon, element: order.element || null,
    steel: null, ore: null,
    scores: {}, stepStats: {}, flaws: [],
    temp: TEMPS.ambient, maxTemp: TEMPS.ambient, held: false, heatMode: 'auto',
    shape: { type: order.weapon, drawOut: 0, point: 0, bevel: 0, fuller: 0, straightness: 1, symmetry: 1, marks: 0 },
    loc: 'bench', quench: W.quench, temperColor: null, hilt: null,
    // surface finish the workpiece shader does not draw yet (minigames/bench/finish.js renders it as an
    // overlay): ground bevel quality per face along the blade, gouges, honed-edge length and gleam
    finish: { bevelGround: null, gouge: null, edgePolish: 0, edgeGleam: 0 },
    visual,
    setShape(patch, opts) { Object.assign(gw.shape, patch); visual?.setShape(patch, opts); return gw; },
    setTemp(c) { gw.temp = c; gw.maxTemp = Math.max(gw.maxTemp, c); return gw; },
    addFlaw(kind, cause, severity = 0.5, step = null) {
      const f = { kind, cause, severity: Math.max(0, Math.min(1, severity)), step };
      gw.flaws.push(f);
      events.emit('workpiece:flaw', f);
      return f;
    },
    place(where, { u, yaw, lift, slot } = {}) {
      const prev = gw.loc;
      if (where === 'tongs') {
        gw.loc = 'tongs';
        if (visual) { visual.group.visible = true; carry.hold(visual); }
      } else if (where === 'hidden') {
        gw.loc = 'hidden'; if (prev === 'tongs') carry.release();
        if (visual) visual.group.visible = false;
      } else {
        let P = PLACES[where];
        if (P?.same) P = PLACES[P.same];
        if (prev === 'tongs') carry.release();
        gw.loc = P?.loc || where;
        const def = stations.get(P?.station || where);
        const a = def?.anchors || {};
        const pos = P?.anchor?.(a, slot);
        if (visual && pos) {
          visual.group.visible = true;
          visual.attachTo({ pos, yaw: yaw ?? (P.yawOf ? P.yawOf(a) : P.yaw) }, { u: u ?? P.u, lift: lift ?? P.lift ?? 0 });
        }
      }
      if (prev !== gw.loc) events.emit('workpiece:loc', { from: prev, to: gw.loc });
      return gw;
    },
    craft() { return { weapon: gw.weapon, element: gw.element, ore: gw.ore, steel: gw.steel, scores: gw.scores, stepStats: gw.stepStats, flaws: gw.flaws, hiltWeight: gw.hilt?.weight ?? null }; },
    stats() { return rollupStats(gw.craft()); },
    // heat model: Newton cooling in air, heating in the fire, fast quench in the trough
    tick(dt) {
      if (!dt) return;
      if (!gw.held) {
        const R = HEAT_RATES;
        if (gw.loc === 'fire') gw.temp += (TEMPS.forgeFire - gw.temp) * (1 - Math.exp(-R.heatFire * dt));
        else if (gw.loc === 'trough') gw.temp += (TEMPS.quenchOil - gw.temp) * (1 - Math.exp(-R.quench * dt));
        else if (gw.loc !== 'hidden') gw.temp += (TEMPS.ambient - gw.temp) * (1 - Math.exp(-R.coolAir * (W.coolMul ?? 1) * dt));
        gw.maxTemp = Math.max(gw.maxTemp, gw.temp);
      }
      if (visual && gw.heatMode === 'auto') {
        const T = gw.temp;
        visual.setHeat((u) => TEMPS.ambient + (T - TEMPS.ambient) * (0.82 + 0.18 * Math.min(1, u / 0.35)));
      }
    },
    dispose() {
      engine.removeSystem(sys);
      if (gw.loc === 'tongs') carry.release();
      visual?.dispose();
    },
  };
  const sys = `game-workpiece:${order.id}`;
  engine.addSystem(sys, (dt) => gw.tick(dt), 205);
  return gw;
}

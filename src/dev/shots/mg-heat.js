// The heat minigame mid-play (like docs/ref/5-bellows.png): the glove pulling the bellows lever, the
// fire flaring, embers flying, a longsword in the coals glowing yellow, the needle high in the
// forging band and the soak dial two thirds full.
import { createGameWorkpiece } from '../../game/workpiece.js';
import { getHands } from '../../player/hands/index.js';
import { camera } from '../../core/renderer.js';
import { beat } from '../../core/beat.js';
import { ui } from '../../ui/ui.js';
import { events } from '../../core/events.js';
import { kit, mgInput } from '../../minigames/kit/index.js';
import { makeRng } from '../../core/rng.js';
import heat, { HEAT_VIEW } from '../../minigames/heat.js';
import { url } from '../../core/url.js';

// shared by the minigame shots: a game workpiece + a live minigame instance in a fixed pose
export function shotMinigame(worldCtx, def, { weapon = 'longsword', shape = {}, temp = 900, params = {}, before = null } = {}) {
  const scene = worldCtx.scene;
  // &cam=x,y,z,tx,ty,tz,fov overrides the view (framing checks)
  if (url.get('cam')) { const c = url.get('cam').split(',').map(Number); camera.position.set(c[0], c[1], c[2]); camera.lookAt(c[3], c[4], c[5]); camera.fov = c[6] || camera.fov; camera.updateProjectionMatrix(); }
  const hands = getHands({ scene, camera });
  const gw = createGameWorkpiece({ id: 7, weapon, element: null }, { scene });
  gw.setShape({ drawOut: 1, point: 1, bevel: 0.35, ...shape }, { instant: true });
  gw.setTemp(temp);
  before?.(gw);   // optional: seed game-workpiece state before the minigame starts
  const ctx = { scene, camera, ui, events, beat, hands, player: null, kit, input: mgInput, sfx: kit.sfx, done: () => {} };
  const inst = def.create(ctx);
  inst.start({ weapon, weaponDef: null, stepId: def.step, step: null, knobs: { windowMs: 110, speed: 1, duration: 20, durationMul: 1 },
    tools: { window: 1, heat: 1, power: 1, speed: 1 }, beat, workpiece: gw, station: null, hands, rng: makeRng(5), seed: 5, order: null, ...params });
  return { inst, gw, hands };
}

export default {
  id: 'mg-heat',
  camera: HEAT_VIEW,
  time: 12.4,
  seed: 77,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const { inst, hands } = shotMinigame(ctx, heat, { temp: 900 });
    if (url.get('roll')) hands.right.roll = +url.get('roll');
    if (url.get('dev')) hands.right.dev = +url.get('dev');
    inst._pose({ T: +(url.get('temp') ?? 1060), soak: 0.64, air: 1.15, pumpAge: +(url.get('age') ?? 0.1), embersAge: 0.4, fire: +(url.get('fire') ?? 0.95), time: 12.4, ring: 0.9 });
  },
};

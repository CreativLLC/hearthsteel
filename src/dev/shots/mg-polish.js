// The polish minigame mid-stroke: a dagger on the oiled whetstone, both gloves on it, the contact
// marker riding the gold guide, the honed edge already gleaming from heel to past the middle,
// a PERFECT popup and a combo after four clean strokes. &stroke=, &beat= (beats into the stroke).
import polish, { polishView } from '../../minigames/polish.js';
import { shotMinigame } from './mg-heat.js';
import { url } from '../../core/url.js';
import { beat } from '../../core/beat.js';
import { camera } from '../../core/renderer.js';

export default {
  id: 'mg-polish',
  get camera() { return polishView(); },
  time: 20.0,
  seed: 43,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const weapon = url.get('weapon') || 'dagger';
    const { inst, gw } = shotMinigame(ctx, polish, { weapon, temp: 20, shape: { drawOut: 1, point: 1, bevel: 0.9, guard: 0.5, marks: 0.2 },
      params: { knobs: { windowMs: 110, speed: 1, duration: 14, durationMul: 1 }, beat }, before: (g) => {
        // a blade that came through a good grind: both bevels ground bright
        const q = Array.from({ length: 48 }, (_, i) => 0.85 + 0.12 * Math.sin(i * 1.7));
        g.finish = { bevelGround: [q, q.slice()], gouge: null, edgePolish: 0, edgeGleam: 0 };
      } });
    const pv = polishView({ workpiece: gw });
    camera.position.set(...pv.pos); camera.lookAt(...pv.target); camera.fov = pv.fov; camera.updateProjectionMatrix();
    inst._pose({ stroke: +(url.get('stroke') ?? 4), inBeat: +(url.get('beat') ?? 1.5) });
  },
};

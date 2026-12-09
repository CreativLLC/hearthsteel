// The enchant minigame mid-trace: a dagger across the rune circle, the first rune set and glowing,
// the second half cut by the chisel (glowing cut, faint ghost of the rest), the frost ore beside it,
// the bench circle lit. &weapon=, &el=frost|fire|lightning, &rune= (index being cut), &frac= (0..1 cut).
import enchant from '../../minigames/enchant.js';
import { shotMinigame } from './mg-heat.js';
import { url } from '../../core/url.js';
import { camera } from '../../core/renderer.js';

export default {
  id: 'mg-enchant',
  camera: { pos: [-1.6, 1.3, 3.7], target: [-1.6, 0.9, 4.05], fov: 46 },
  time: 9.3,
  seed: 41,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const weapon = url.get('weapon') || 'dagger';
    const element = url.get('el') || 'frost';
    const { inst, gw } = shotMinigame(ctx, enchant, { weapon, temp: 20, shape: { bevel: 0.85, fuller: weapon === 'longsword' ? 0.8 : 0, guard: 0.6 },
      before: (gw) => { gw.element = element; },
      params: { knobs: { windowMs: 120, speed: 1, duration: 16, durationMul: 1 } } });
    // look B: by the enchant step the blade has been ground and tempered: ground bevels, cleaned flats, a straw
    // temper tint at the edge (the shot used to show raw forge scale, which read as a noisy brown plank)
    const full = new Array(24).fill(0.92);
    gw.visual?.setFinish?.({ steel: 'fine', bevelGround: [full, full], flat: 0.55, edgeHeat: 0.25 });
    inst._pose({ rune: +(url.get('rune') ?? 1), frac: +(url.get('frac') ?? 0.55) });
    window.__mgInst = inst;
    if (!url.get('cam')) {
      const sv = inst._slotView();
      camera.position.set(...sv.pos); camera.lookAt(...sv.target); camera.fov = sv.fov; camera.updateProjectionMatrix();
      inst._pose({ rune: +(url.get('rune') ?? 1), frac: +(url.get('frac') ?? 0.55) });
    }
  },
};

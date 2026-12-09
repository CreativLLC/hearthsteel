// The hilt minigame mid-wrap (like docs/ref/10-hilt.png): guard, grip core and pommel on the tang,
// the leather spiral about half way up the grip, the free strip running to the right glove, the
// TENSION gauge in the green and the WRAP dial. &weapon=, &turns= (turns wound), &cam= framing.
import hilt from '../../minigames/hilt.js';
import { shotMinigame } from './mg-heat.js';
import { url } from '../../core/url.js';
import { camera } from '../../core/renderer.js';

export default {
  id: 'mg-hilt',
  camera: { pos: [-1.2, 1.3, -2.6], target: [-1.3, 0.92, -2.96], fov: 44 },
  time: 11.6,
  seed: 23,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const weapon = url.get('weapon') || 'dagger';
    const { inst } = shotMinigame(ctx, hilt, { weapon, temp: 20, shape: { bevel: 0.85, fuller: weapon === 'longsword' ? 0.8 : 0, guard: 0.6 },
      params: { knobs: { windowMs: 120, speed: 1, duration: 16, durationMul: 1 }, order: { wish: { text: 'Must not snap in the cold' } } } });
    if (!url.get('cam')) {
      const wv = inst._wrapView();
      camera.position.set(...wv.pos); camera.lookAt(...wv.target); camera.fov = wv.fov; camera.updateProjectionMatrix();
    }
    inst._pose({ turns: +(url.get('turns') ?? 4.5) });
  },
};

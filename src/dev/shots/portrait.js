// Clean bust portraits for tools/portrait.sh: warm studio light, plain dark background, head and
// shoulders, three-quarter view. ?shot=portrait&client=<id> (one) or &client=all (4 x 3 grid, cropped later).
import { url } from '../../core/url.js';
import { CLIENT_IDS } from '../../game/data/index.js';
import { studio } from './_studio.js';

export default {
  id: 'portrait',
  camera: { pos: [0, 1.65, 3], target: [0, 1, 0], fov: 40 },
  time: 10.0,
  seed: 1,
  state: {},
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup() {
    const c = url.get('client') || 'all';
    const ids = c === 'all' ? CLIENT_IDS : [c];
    const cols = ids.length > 1 ? 4 : 1;
    studio(ids, { cols, rows: Math.ceil(ids.length / cols), frame: { fov: 24, yaw: 0.55, pos: (h) => [0.08, h * 0.86, 1.75], target: (h) => [0, h * 0.82, 0] } });
  },
};

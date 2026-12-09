// All 12 clients full-body in the character studio (contact sheet: 6 x 2). &ids=a,b to pick.
import { url } from '../../core/url.js';
import { CLIENT_IDS } from '../../game/data/index.js';
import { studio } from './_studio.js';

export default {
  id: 'clients',
  camera: { pos: [0, 1.65, 3], target: [0, 1, 0], fov: 40 },
  time: 10.0,
  seed: 1,
  state: {},
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup() {
    const ids = (url.get('ids') || CLIENT_IDS.join(',')).split(',');
    studio(ids, { cols: 6, rows: Math.ceil(ids.length / 6), frame: { fov: 30, yaw: 0.45, pos: (h) => [0.25, h * 0.6, 4.2], target: (h) => [0, h * 0.5, 0] } });
  },
};

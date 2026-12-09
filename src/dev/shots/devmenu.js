// Dev menu (F2) open over the workshop: the room from the workshop shot, mid-game state.
import { events } from '../../core/events.js';
import { midGame } from './_p7.js';
export default { id: 'devmenu', camera: { pos: [0.85, 1.8, 3.95], target: [0.3, 0.9, -1.6], fov: 62 }, time: 12.0, seed: 805, hud: { counters: true },
  setup() { midGame(); events.once('ready', () => window.__hs?.devmenu?.toggle(true)); } };

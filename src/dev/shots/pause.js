// Pause menu over the workshop (mid-game state from _p7).
import { TITLE_CAM, menuShot } from './_p8.js';
export default { id: 'pause', camera: TITLE_CAM, time: 14.0, seed: 802, hud: { counters: true }, setup() { menuShot('pause'); } };

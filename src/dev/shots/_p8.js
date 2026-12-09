// Shared bits for the Phase 8 menu shots (title, pause, notes, credits, devmenu): the live workshop
// from the title camera, a mid-game state, and "open this menu once the game is ready".
import { events } from '../../core/events.js';
import { menus } from '../../ui/menus.js';
import { midGame } from './_p7.js';

export const TITLE_CAM = { pos: [1.1, 1.55, 3.15], target: [-0.8, 1.0, -2.1], fov: 55 };
export function menuShot(id, { before } = {}) {
  midGame();
  events.once('ready', () => { before?.(); menus.open(id); });
}

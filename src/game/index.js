// Game entry: wires the order flow, carrying, the minigame runner context and the beat clock.
// main.js calls initGame() after the world and player exist (before any ?shot is applied).
import { engine } from '../core/engine.js';
import { events } from '../core/events.js';
import { beat } from '../core/beat.js';
import { save } from '../core/save.js';
import { url } from '../core/url.js';
import { state } from './state.js';
import { flow, flowTick } from './flow.js';
import { carry } from './carry.js';
import { setMinigameContext } from '../minigames/index.js';
import { ui } from '../ui/ui.js';
import { warmup } from './warmup.js';
import { initCharacters } from '../characters/index.js';
import { initClientStage } from '../characters/stage.js';
import { initUpgradeLooks } from '../world/upgrade-looks.js';
import { initShowcaseTable } from './showcase.js';
import { initNightLook } from '../world/night-look.js';

export function initGame({ scene, camera, player, shot = false }) {
  const hands = carry.init({ scene, camera });
  setMinigameContext({ scene, camera, ui, events, beat, hands, player });
  flow.init({ scene, camera, player, hands });
  initUpgradeLooks(scene);   // upgrade props in the workshop (visibility by level)
  initShowcaseTable(scene);  // the Showcase slot's table (hidden unless that session runs)
  initNightLook(scene);      // time of night + snow per night (and from the dev menu)
  initCharacters({ scene, camera });   // loads the character pack in the background
  if (!shot) initClientStage({ scene, camera, flow });
  engine.addSystem('flow', (dt, t, clock) => flowTick(clock.realDt), 210);
  beat.deterministic = url.has('bot');
  beat.latency = (state.settings.latencyMs || 0) / 1000;
  beat.start(84);
  if (!shot) warmup({ scene, camera, hands });
  // a normal start continues the auto-save (or starts a new game); shots and bot runs drive it themselves
  // Phase 8: a normal start shows the title screen (ui/panels/title.js); Continue / New Game / Load start
  // the game from there. Shots and bot runs drive the game themselves (?title shows it anyway).
  return { flow, hands };
}
export { flow };

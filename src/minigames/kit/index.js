// The minigame kit: import { kit } from './kit/index.js' (also handed to every minigame as ctx.kit).
export { mgInput } from './input.js';
import { mgInput } from './input.js';
import { popup, createJudge, sfx } from './feedback.js';
import { ring, band, angle, hint } from './gauges.js';
import { noteTrack } from './notes.js';
import { introCard, resultCard } from './cards.js';
import { camMove, shake } from './camera.js';
import { createBot } from './bot.js';
import { timingStub } from './stub.js';
import { el, uiUrl } from './style.js';
import { thermo, callout } from './thermo.js';
import { slowmo, hitstop } from './time.js';
import { worldMarks } from './worldmarks.js';
import { drawCursor, circleMeter } from './gesture.js';

export const kit = {
  input: mgInput, popup, createJudge, sfx, ring, band, angle, hint, noteTrack,
  introCard, resultCard, camMove, shake, createBot, timingStub, el, uiUrl, thermo, callout, slowmo, hitstop, worldMarks,
  drawCursor, circleMeter,
};
export { popup, createJudge, sfx, ring, band, angle, hint, noteTrack, introCard, resultCard, camMove, shake, createBot, timingStub, el, uiUrl, thermo, callout, slowmo, hitstop, worldMarks, drawCursor, circleMeter };

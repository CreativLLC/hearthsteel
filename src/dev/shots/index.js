// Shot registry: every *.js here (except index.js and _*.js) is a ?shot= preset.
import { createRegistry } from '../../core/registry.js';

export const shots = createRegistry('shot').addModules(
  import.meta.glob(['./*.js', '!./index.js', '!./_*.js'], { eager: true }),
);
// touched for the no-HMR glob (Phase 8 shots)

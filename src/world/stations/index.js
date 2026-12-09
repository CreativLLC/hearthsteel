// Station registry. Every *.js file in this folder (except index.js and files starting with _)
// is a station. See _template.js for the contract.
import { createRegistry } from '../../core/registry.js';

export const stations = createRegistry('station').addModules(
  import.meta.glob(['./*.js', '!./index.js', '!./_*.js'], { eager: true }),
);

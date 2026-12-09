// Short, true smithing tips for loading screens. They come from the Smith's Notes pages
// (ui/notes-data.js) so the book and the loading screen never disagree.
import { TIPS } from './notes-data.js';
export { TIPS };

export function tipFor(seed = Date.now()) {
  return TIPS[Math.abs(Math.floor(seed)) % TIPS.length];
}

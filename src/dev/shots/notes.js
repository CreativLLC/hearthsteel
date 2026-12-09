// Smith's Notes open on a page (&page=<id>, default temper), every page unlocked.
import { TITLE_CAM, menuShot } from './_p8.js';
import { unlockAllNotes } from '../../ui/panels/notes.js';
export default { id: 'notes', camera: TITLE_CAM, time: 14.0, seed: 803, hud: { counters: true },
  setup() { menuShot('notes', { before: () => { unlockAllNotes(); window.__hsNotesPage = new URLSearchParams(location.search).get('page') || 'temper'; } }); } };

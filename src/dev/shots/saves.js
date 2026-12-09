// The save slots screen (Phase 7): writes three example saves first (slot 3 empty).
import { ui } from '../../ui/ui.js';
import { save } from '../../core/save.js';
import { serialize, state } from '../../game/state.js';
import { midGame } from './_p7.js';

export default {
  id: 'saves',
  camera: { pos: [0.4, 1.7, 3.2], target: [0.3, 1.1, -2.5], fov: 58 },
  time: 24.0,
  seed: 709,
  state: {},
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup() {
    midGame();
    const d = serialize();
    save.write('auto', d, 'Night 6');
    save.write('1', { ...d, slotName: 'Frost and fire' }, 'Frost and fire');
    save.write('2', { ...d, slotName: 'Before the nobles', night: 3, gold: 214, tier: 'adventurer', playTime: 2210, progress: { ...d.progress, history: d.progress.history.slice(0, 2) } }, 'Before the nobles');
    save.clear('3');
    void state;
    ui.set({ saves: { canSave: true, t: 1 } });
  },
};

// Rush (Phase 7): two clients waiting at the counter for their weapons, both orders in the tracker
// (one in hand, one left in the fire), the use prompt with the apprentice (Q). Workshop view toward the counter.
import * as THREE from 'three';
import { assets } from '../../core/assets.js';
import { url } from '../../core/url.js';
import { ui } from '../../ui/ui.js';
import { whenPack, spawnClient, setRimDirs } from '../../characters/index.js';
import { stage, COUNTER_RIM, QUEUE_SPOTS } from '../../characters/stage.js';
import { midGame } from './_p7.js';
import { STEPS } from '../../game/data/index.js';

const CAM = { pos: [0.2, 1.66, 0.7], target: [3.6, 1.15, 1.45], fov: 60 };
export default {
  id: 'rush',
  camera: CAM,
  time: 22.0,
  seed: 710,
  state: {},
  hud: { counters: true, labels: false, crosshair: true, prompt: 'Reheat to forging heat (Corva\'s order) <span class="alt"><kbd>Q</kbd>Tam reheats it</span>' },
  setup() {
    midGame();
    const steps = ['material', 'heat', 'forge', 'fuller', 'normalize', 'grind', 'harden', 'temper', 'enchant', 'polish', 'hilt', 'test'];
    ui.set({ tracker: {
      weapon: 'longsword', element: 'frost', client: 'Ser Aldric Penhallow', wish: 'Must not shatter in the cold',
      steps: steps.map((id, i) => ({ id, name: STEPS[id].name, done: i < 5, current: i === 5 })), current: STEPS.grind.name,
      stats: { sharpness: 0.62, balance: 0.71, toughness: 0.68, element: 0.5 }, flaws: 0,
      jobs: [
        { key: 1, client: 'Ser Aldric Penhallow', weapon: 'longsword', element: 'frost', phase: 'crafting', patience: 0.62, inHand: true },
        { key: 2, client: 'Dame Corva Tallis', weapon: 'axe', element: 'frost', phase: 'crafting', patience: 0.34, inHand: false, hot: 1185 },
      ] } });
    setRimDirs(COUNTER_RIM.warm, COUNTER_RIM.cold);
    assets.track(whenPack().then(() => {
      (url.has('three') ? ['aldric', 'corva', 'osric'] : ['aldric', 'corva']).forEach((id, i) => {   // &three: a third client (perf check)
        const sp = QUEUE_SPOTS[i];
        const a = spawnClient(id, { pos: sp });
        stage.faceSmith(a);
        a.lookAt(new THREE.Vector3(...CAM.pos));
        a.update(1 / 30, 22); a.update(1, 22.5);
      });
    }), 'rush clients');
  },
};

// The forge (draw-out) minigame mid-phrase, a PERFECT just landed (docs/ref/1-anvil.png in motion):
// sparks, strike markers on the blade, the golden ghost outline, combo, heat bar, stage bar.
// &stage=0|1|2 &note=n (which strike of the phrase just landed) &weapon=dagger|longsword
// &lift=0..1 &aimoff=ub: hammer wound up over the next mark with the landing line (guide-forge-line)
import forge from '../../minigames/forge.js';
import { ANVIL_VIEW } from '../../minigames/anvil/rig.js';
import { shotMinigame } from './mg-heat.js';
import { url } from '../../core/url.js';
import { getSparks } from '../../world/fx/sparks.js';

export default {
  id: 'mg-forge',
  camera: ANVIL_VIEW,
  time: 7.3,
  seed: 101,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const weapon = url.get('weapon') || 'longsword';
    const stage = +(url.get('stage') ?? 0);
    const prog = stage === 0 ? [0.45, 0, 0] : stage === 1 ? [1, 0.5, 0] : [1, 1, 0.5];
    const { inst } = shotMinigame(ctx, forge, { weapon, temp: 1090, shape: { drawOut: prog[0], point: prog[1], bevel: 0.15, fuller: 0 } });
    inst._pose({ stage, phrase: stage === 0 ? 1 : 0, note: +(url.get('note') ?? 3), prog, combo: 9, T: +(url.get('temp') ?? 1090), after: +(url.get('after') ?? 0.03), lift: url.has('lift') ? +url.get('lift') : null, aimOff: +(url.get('aimoff') ?? 0) });
    // look A: take the frame a beat later (~0.06 s after the blow) so the burst is in the air, not a clump under the flash
    getSparks(ctx.scene).advance(+(url.get('spark') ?? 0.012), { keepFlash: true });
  },
};

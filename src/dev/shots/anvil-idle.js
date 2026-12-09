// Model check for the first-person hands: same view as ?shot=anvil, hands at rest, hammer raised,
// no sparks, no HUD.
import anvil, { setupShot } from './anvil.js';

export default {
  ...anvil,
  id: 'anvil-idle',
  setup(ctx) { setupShot(ctx, { phase: -0.6, sparks: false, hud: false }); },
};

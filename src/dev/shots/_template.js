// Shot contract (copy, rename without the underscore; then ?shot=<id> works).
// A shot is a deterministic frame: fixed camera, frozen clock, fixed seed, fixed game + HUD state.
export default {
  id: 'example',
  camera: { pos: [0, 1.65, 2], target: [0, 1, 0], fov: 60 },
  time: 12.0,                       // frozen clock.t (drives flicker, embers, snow)
  seed: 1234,                       // global rng seed
  state: { gold: 100, night: 1 },   // merged into game state
  hud: { counters: true, labels: false, crosshair: false, prompt: null },
  // Optional: add temporary props / poses. ctx = world ctx (scene, mats, ...).
  setup(ctx) {},
};

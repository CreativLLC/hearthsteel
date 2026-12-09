// Applies a ?shot= preset: fixed seed, frozen clock, game + HUD state, fixed camera.
// Must run after the world is built and before the first rendered frame.
import { shots } from './shots/index.js';
import { getSparks } from '../world/fx/sparks.js';
import { clock } from '../core/clock.js';
import { reseed } from '../core/rng.js';
import { events } from '../core/events.js';
import { state } from '../game/state.js';
import { ui } from '../ui/ui.js';

export function applyShot(id, { camera, worldCtx }) {
  const def = shots.get(id);
  if (!def) {
    console.warn(`[shot] unknown shot "${id}". Known: ${shots.ids().join(', ')}`);
    return null;
  }
  reseed(def.seed ?? 1);
  clock.freezeAt(def.time ?? 10);
  Object.assign(state, def.state || {});
  ui.set({ visible: true, counters: false, labels: false, crosshair: false, prompt: null, fps: false, ...(def.hud || {}) });
  const c = def.camera;
  camera.fov = c.fov ?? 60;
  camera.position.set(...c.pos);
  camera.lookAt(...c.target);
  camera.updateProjectionMatrix();
  const sparks = getSparks(worldCtx.scene); sparks.setProtect(true);   // the shot's bursts survive the boot clean-ups
  def.setup?.(worldCtx);
  sparks.setProtect(false);
  events.emit('shot:applied', def);
  return def;
}

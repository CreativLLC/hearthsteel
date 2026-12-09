// First-person at the anvil, like docs/ref/1-anvil.png: the glowing blade along the anvil face,
// tongs in the left glove, the hammer caught at the moment of impact with a full spark burst,
// forge fire behind on the right, window + racks behind on the left, STRIKE dial + heat bar.
// Model checks: &inspect=x,y,z,tx,ty,tz,fov (camera in rig space, hands frozen) [&lit].
import { setupAnvilWork } from '../../player/hands/anvil-work.js';
import { url } from '../../core/url.js';

export function setupShot(ctx, opts) {
  const inspect = url.get('inspect') ? url.get('inspect').split(',').map(Number) : null;
  const tune = url.get('ltune') ? Object.fromEntries(url.get('ltune').split(',').map((kv) => kv.split(':')).map(([k, v]) => [k, +v])) : null;
  const w = setupAnvilWork({ ...ctx, inspect, inspectLit: url.has('lit'), tune, tdir: url.get('tdir') ? url.get('tdir').split(',').map(Number) : null }, opts);
  if (url.has('nohands')) w.hands.visible = false;     // perf check: cost of the viewmodel
  if (url.has('noblade')) w.wp.group.visible = false;
  return w;
}

export default {
  id: 'anvil',
  camera: { pos: [0.42, 1.16, 0.42], target: [0.35, 0.8, -0.6], fov: 65 },
  time: 7.3,
  seed: 101,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) { setupShot(ctx, { phase: 0, sparks: !url.has('nosparks') }); },
};

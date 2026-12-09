// Main loop. Modules register systems: engine.addSystem('name', fn(dt, t, clock), order).
// Lower order runs first. Suggested bands: 0 input, 100 player, 200 game, 300 world/fx,
// 400 camera, 500 ui. Rendering always runs last.
import { clock } from './clock.js';
import { events } from './events.js';

const systems = [];
let renderFn = null;
let running = false;
const fpsSamples = [];

export const engine = {
  fps: 0,
  addSystem(name, fn, order = 300) {
    systems.push({ name, fn, order });
    systems.sort((a, b) => a.order - b.order);
    return () => engine.removeSystem(name);
  },
  removeSystem(name) {
    const i = systems.findIndex((s) => s.name === name);
    if (i >= 0) systems.splice(i, 1);
  },
  setRender(fn) { renderFn = fn; },
  start() {
    if (running) return;
    running = true;
    const loop = (now) => {
      if (!running) return;
      requestAnimationFrame(loop);
      clock.tick(now);
      trackFps(clock.realDt);
      for (const s of systems) {
        try { s.fn(clock.dt, clock.t, clock); } catch (e) { console.error(`[engine] system "${s.name}" threw`, e); }
      }
      renderFn?.(clock.dt, clock.t);
      events.emit('engine:frame', clock.frame);
    };
    requestAnimationFrame(loop);
  },
  stop() { running = false; },
};

function trackFps(dt) {
  if (dt <= 0) return;
  fpsSamples.push(dt);
  if (fpsSamples.length > 60) fpsSamples.shift();
  const avg = fpsSamples.reduce((a, b) => a + b, 0) / fpsSamples.length;
  engine.fps = Math.round(1 / avg);
}

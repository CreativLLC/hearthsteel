// UI root. Mounts every panel in src/ui/panels/ (Phase 8: + menus) and owns the HUD view-state (ui.view),
// which panels read. Change it with ui.set({...}) -> emits 'hud:update' with the full view.
// Keys: H hides all UI, F toggles the fps counter.
import './styles.css';
import { createRegistry } from '../core/registry.js';
import { events } from '../core/events.js';
import { engine } from '../core/engine.js';
import { layout } from './layout.js';

export const panels = createRegistry('panel').addModules(
  import.meta.glob(['./panels/*.js', '!./panels/_*.js'], { eager: true }),
);

export const ui = {
  root: null,
  layout,          // zones + overlaps() (src/ui/layout.js)
  view: {
    visible: true,     // H toggles
    counters: true,    // GOLD / NIGHT plates
    labels: false,     // floating station labels
    crosshair: true,
    prompt: null,      // string or null ("Use Anvil")
    fps: false,        // F toggles
  },
  set(patch) {
    Object.assign(ui.view, patch);
    ui.root?.classList.toggle('hidden', !ui.view.visible);
    events.emit('hud:update', ui.view);
  },
  init(root, ctx) {
    ui.root = root;
    for (const p of panels.all()) p.mount(root, ctx);
    layout.init(root);
    engine.addSystem('ui', (dt, t, clock) => { for (const p of panels.all()) p.update?.(clock.realDt, ctx); layout.resolve(); }, 500);
    events.on('input:key', ({ code }) => {
      if (code === 'KeyH') ui.set({ visible: !ui.view.visible });
      if (code === 'KeyF') ui.set({ fps: !ui.view.fps }); // everywhere (the station second action is RMB / R)
    });
    ui.set({});
  },
};

// Panel contract (copy, rename without the underscore). Panels are plain DOM inside #ui.
// mount(root, ctx) once; update(realDt, ctx) every frame (optional, keep it cheap).
// Read ui.view for HUD flags; listen on the event bus for game changes.
// ctx = { camera, state, events, ui, player }
export default {
  id: 'example-panel',
  mount(root, { events }) {
    const el = document.createElement('div');
    el.className = 'hs-plate';
    el.style.cssText = 'position:absolute;left:50%;top:10%;display:none';
    root.appendChild(el);
    events.on('hud:update', (v) => { el.style.display = v.example ? '' : 'none'; });
  },
};

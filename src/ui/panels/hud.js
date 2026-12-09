// Core HUD: GOLD and NIGHT plates, crosshair, use prompt, fps counter (F: fps, frame ms, GPU ms, resolution scale).
import { engine } from '../../core/engine.js';
import { quality } from '../../core/quality.js';

let gold, night, cross, prompt, fps;

export default {
  id: 'hud',
  mount(root, { events, state, ui }) {
    const mk = (cls, html) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; root.appendChild(d); return d; };
    gold = mk('hs-plate hs-counter left', '<span class="ico coin"></span><span>Gold</span><span class="num"></span>');
    night = mk('hs-plate hs-counter right', '<span class="ico">&#x263E;</span><span>Night</span><span class="num"></span>');
    cross = mk('hs-crosshair', '');
    prompt = mk('hs-plate hs-prompt', '');
    const st = document.createElement('style'); st.textContent = '.hs-prompt .alt { margin-left: 1.2em; opacity: 0.85; } .hs-prompt .alt kbd { margin-right: 0.3em; }'; document.head.appendChild(st);
    fps = mk('hs-fps', '');
    const refresh = () => {
      const v = ui.view;
      gold.querySelector('.num').textContent = state.gold;
      night.querySelector('.num').textContent = state.night;
      gold.style.display = night.style.display = v.counters ? '' : 'none';
      cross.style.display = v.crosshair && state.mode === 'explore' ? '' : 'none';
      prompt.style.display = v.prompt ? '' : 'none';
      if (v.prompt) prompt.innerHTML = `<kbd>E</kbd>${v.prompt}`;
      fps.style.display = v.fps ? '' : 'none';
    };
    events.on('hud:update', refresh);
    events.on('gold:change', refresh);
    events.on('game:mode', refresh);
    events.on('night:change', refresh);
    events.on('station:near', (s) => ui.set({ prompt: s && state.mode === 'explore' ? `Use ${s.label}` : null }));
    refresh();
  },
  update(dt, { ui }) {
    // F: fps, frame ms, GPU ms (EXT_disjoint_timer_query_webgl2 when the browser has it), resolution scale
    if (ui.view.fps) {
      const g = window.__hs?.gpuMs, q = quality.get(), sc = (q.renderScale ?? 1) * (quality.dyn?.scale ?? 1);
      fps.textContent = `${engine.fps} fps · ${engine.fps ? (1000 / engine.fps).toFixed(1) : '-'} ms · GPU ${g != null ? g.toFixed(1) + ' ms' : 'n/a'} · res ${Math.round(sc * 100)}%`;
    }
  },
};

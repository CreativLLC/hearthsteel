// Dev flag &report=1 (Phase 9, for browsers we cannot drive, e.g. headless Firefox --screenshot):
// draws a plain text box on the frame with the browser, WebGL renderer, ready + load time, fps, GPU ms
// and every console error / uncaught error / failed shader compile (three.js logs those with
// console.error), so the screenshot itself proves the result. It also holds the page's load event
// (an <img> from the dev server's /__hold, vite.config.js) so `firefox --screenshot` waits for the game.
// Imported first in main.js; does nothing without the flag.
const on = typeof location !== 'undefined' && /[?&]report\b/.test(location.search);
const errs = [];
if (on) {
  const add = (s) => { errs.push(String(s).slice(0, 220)); };
  const ce = console.error.bind(console);
  console.error = (...a) => { add(a.map((x) => (x && x.message) || x).join(' ')); ce(...a); };
  addEventListener('error', (e) => add(`uncaught: ${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`));
  addEventListener('unhandledrejection', (e) => add(`rejection: ${e.reason?.message || e.reason}`));
  const hold = +(location.search.match(/[?&]hold=(\d+)/)?.[1] ?? 16000);
  const img = new Image(); img.src = `/__hold?ms=${hold}`; img.style.display = 'none';
  document.documentElement.appendChild(img);
  const box = document.createElement('pre');
  box.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99999;margin:0;padding:8px 10px;max-width:60vw;white-space:pre-wrap;'
    + 'font:15px/1.35 monospace;color:#fff;background:rgba(0,0,0,0.82);border:2px solid #fc0;pointer-events:none';
  const gl = (() => { try { const c = document.createElement('canvas').getContext('webgl2'); const d = c?.getExtension('WEBGL_debug_renderer_info');
    return c ? `${d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER)} | timer ${c.getExtension('EXT_disjoint_timer_query_webgl2') ? 'yes' : 'no'}` : 'NO WEBGL2'; } catch (e) { return `webgl2 failed: ${e.message}`; } })();
  const ua = navigator.userAgent.match(/(Firefox|Chrome)\/[\d.]+/)?.[0] || navigator.userAgent;
  let n = 0, t0 = performance.now(), fps = 0;
  const draw = () => {
    n++; const t = performance.now(); if (t - t0 >= 1000) { fps = Math.round(n * 1000 / (t - t0)); n = 0; t0 = t; }
    const hs = window.__hs;
    box.textContent = [`REPORT ${ua}`, `webgl2: ${gl}`, `ready: ${!!window.__hsReady}  load: ${hs?.loadMs ?? '-'} ms  fps: ${fps}  gpu: ${hs?.gpuMs != null ? hs.gpuMs.toFixed(2) + ' ms' : 'n/a'}`,
      `errors: ${errs.length}`, ...errs.slice(0, 8).map((e) => ` - ${e}`)].join('\n');
    if (!box.isConnected && document.body) document.body.appendChild(box);
    requestAnimationFrame(draw);
  };
  requestAnimationFrame(draw);
}
export const report = { on, errs };

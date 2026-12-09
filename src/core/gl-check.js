// Runs before anything builds the WebGLRenderer (imported early in main.js). If this browser cannot make
// a WebGL2 context (Firefox with hardware acceleration or WebGL off, a blocked driver, headless Firefox),
// show a plain message instead of a blank page, then stop the boot.
let ok = false;
try { const c = document.createElement('canvas'); ok = !!c.getContext('webgl2'); c.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { ok = false; }
if (!ok) {
  const d = document.createElement('div');
  d.style.cssText = 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#120b06;color:#f1e1bb;'
    + 'font:20px/1.5 Georgia,serif;text-align:center;padding:2em';
  d.innerHTML = '<div><div style="font-size:42px;letter-spacing:.12em;color:#d9b25c;margin-bottom:.5em">HEARTHSTEEL</div>'
    + 'This browser could not start WebGL2, which the game needs.<br>Turn on hardware acceleration (Firefox: Settings &gt; General &gt; Performance;'
    + ' Chromium: Settings &gt; System), check that WebGL is not disabled, then reload.</div>';
  document.body.appendChild(d);
  throw new Error('WebGL2 is not available in this browser');
}
export const glOk = ok;

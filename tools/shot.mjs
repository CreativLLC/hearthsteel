// Screenshot a page with the real GPU (headless Chromium + Vulkan; tested on this PC: RX 7900 XT, 60 fps).
// Prefer tools/shot.sh (dev server + one-browser lock + VRAM check). Direct use:
//   node tools/shot.mjs <url> <out.png> [--w 2560 --h 1440] [--timeout 30000] [--settle 500] [--soft] [--uncapped] [--eval js] [--then js out2.png]...
// --uncapped removes the 60 fps cap (real headroom in "fps"); "gpuMs" = GPU frame time when the
// browser exposes EXT_disjoint_timer_query_webgl2; --eval runs JS in the page and returns it as "eval".
// Waits for window.__hsReady (falls back to a fixed wait if the page never sets it).
// --soft = software renderer (use when tools/vram.sh says LOW). Prints one JSON line.
import { chromium } from 'playwright';
const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const [url, out] = a;
if (!url || !out) { console.error('usage: node tools/shot.mjs <url> <out.png> [--w W --h H --timeout MS --settle MS --soft]'); process.exit(1); }
const soft = a.includes('--soft');
// --uncapped: no vsync / frame cap, so the fps number shows real headroom (default is capped at 60).
const uncapped = a.includes('--uncapped');
const args = soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'];
if (uncapped) args.push('--disable-frame-rate-limit', '--disable-gpu-vsync');
const timeout = +opt('--timeout', 30000);
const t0 = Date.now();
let b;
const result = { out, url, soft };
try {
  b = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args });
  const p = await b.newPage({ viewport: { width: +opt('--w', 2560), height: +opt('--h', 1440) } });
  const errors = [], warnings = [];
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
    else if (m.type() === 'warning') warnings.push(m.text());
  });
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(url, { waitUntil: 'load', timeout: 60000 });
  let ready = true;
  try {
    await p.waitForFunction(() => window.__hsReady === true || window.__hsError, null, { timeout, polling: 100 });
  } catch { ready = false; }
  result.ready = ready;
  result.loadMs = await p.evaluate(() => window.__hs?.loadMs ?? null);
  result.loadSteps = await p.evaluate(() => window.__hs?.loadSteps ?? null);
  const bootError = await p.evaluate(() => window.__hsError || null);
  if (bootError) errors.push(`boot: ${bootError}`);
  await p.waitForTimeout(+opt('--settle', 500));
  result.fps = await p.evaluate(() => new Promise((r) => { let n = 0; const s = performance.now(); const f = () => { n++; if (performance.now() - s < 2000) requestAnimationFrame(f); else r(Math.round(n / ((performance.now() - s) / 1000))); }; requestAnimationFrame(f); }));
  result.gpuMs = await p.evaluate(() => (window.__hs && window.__hs.gpuMs != null) ? +window.__hs.gpuMs.toFixed(2) : null);
  result.gpu = await p.evaluate(() => {
    const c = document.createElement('canvas').getContext('webgl2');
    const d = c?.getExtension('WEBGL_debug_renderer_info');
    return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : null;
  });
  const ev = opt('--eval', null);
  if (ev) result.eval = await p.evaluate((code) => { try { return (0, eval)(code); } catch (e) { return 'eval error: ' + e; } }, ev);
  await p.screenshot({ path: out });
  // --then "<js>" <out2.png> (repeatable): run js in the page (may return a promise), wait 3 frames,
  // screenshot again. Same page, same browser: frame pairs for flicker / motion checks.
  for (let i = 0; i < a.length; i++) if (a[i] === '--then') {
    await p.evaluate((code) => (0, eval)(code), a[i + 1]);
    await p.evaluate(() => new Promise((r) => { let n = 0; const f = () => (++n >= 3 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }));
    await p.screenshot({ path: a[i + 2] });
  }
  result.errors = errors.slice(0, 10);
  result.warnings = warnings.slice(0, 5);
} catch (e) {
  result.errors = [...(result.errors || []), String(e)];
} finally {
  if (b) await b.close();
  result.ms = Date.now() - t0;
  console.log(JSON.stringify(result));
}

// Playtest bot: plays one full order (the villager dagger) through the real game in headless Chromium.
//   node tools/playtest.mjs [--skill 0.9] [--seed 7] [--weapon longsword|axe|spear] [--w 2560 --h 1440] [--stuck 45] [--minfps 50] [--soft]
//     [--lessons] [--snap <step>:<stopIndex|play>:<out.png>]...
//   --lessons: every step first runs its guided lesson (kit/lesson.js) and the bot performs each asked
//   input through real DOM events (off by default: bots skip lessons). --snap saves a frame at a lesson
//   stop (step:0) or 2.5 s into the scored attempt (step:play). The UI overlap check
//   (__hs.ui.overlaps(), ui/layout.js) runs through the whole order: any overlap seen on two samples in
//   a row is an error.
//   npm run playtest -- --skill 0.4   (--url http://127.0.0.1:4173/ to test a vite preview build, away from HMR reloads)
// Starts a new game (?bot: deterministic beat clock, no auto-start), accepts the order at the counter,
// then for every step teleports to the station the game asks for, presses E, and lets each minigame's
// autoplay(skill) play. Hand-over, reveal, test cut, pay. Checks the auto-save was written.
// Fails (exit 1) on any console error, a stuck state (no game progress for --stuck s), or fps under
// --minfps (frame cap on). Prints one JSON summary. Takes shots/.browser.lock like tools/shot.sh and
// checks tools/vram.sh (LOW -> software renderer).
import { chromium } from 'playwright';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };

// one browser at a time: re-run ourselves under the shared flock
if (!process.env.HS_BROWSER_LOCKED) {
  execFileSync('bash', ['-c', 'mkdir -p shots && tools/dev.sh start >/dev/null'], { cwd: ROOT, stdio: 'inherit' });
  const r = spawnSync('flock', ['-w', '900', path.join(ROOT, 'shots/.browser.lock'), process.execPath, fileURLToPath(import.meta.url), ...a],
    { cwd: ROOT, stdio: 'inherit', env: { ...process.env, HS_BROWSER_LOCKED: '1' } });
  process.exit(r.status ?? 1);
}

const skill = +opt('--skill', 0.9);
const weapon = opt('--weapon', null);
const seed = +opt('--seed', 7);
const W = +opt('--w', 2560), H = +opt('--h', 1440);
const stuckS = +opt('--stuck', 45);
const minFpsReq = +opt('--minfps', 50);
const lessons = a.includes('--lessons');
// --nights N (Phase 7 exit test): play N whole nights in a row (orders, night end, shop with a purchase,
// one save + load at the first shop, a rush night with two orders open at once, one manual switch 1-3)
const nightsN = +opt('--nights', 0);
// --showcase (Phase 8): title > Load > the built-in Showcase slot, dev menu open/close + start an order
// through it, H, P (fly, slow motion, leave: camera back exactly), F, Esc pause > notes > credits, and
// the three player slots + the autosave must be byte-for-byte unchanged afterwards
const showcaseMode = a.includes('--showcase');
const snaps = a.flatMap((x, i) => (x === '--snap' ? [a[i + 1]] : [])).map((sp) => { const [step, stop, out] = sp.split(':'); return { step, stop, out, done: false }; });
let soft = a.includes('--soft');
try { if (/LOW/.test(execFileSync(path.join(ROOT, 'tools/vram.sh')).toString())) { soft = true; console.error('VRAM LOW: software renderer (fps check skipped)'); } } catch { /* ignore */ }
const args = soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  : ['--use-angle=vulkan', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'];

const t0 = Date.now();
const summary = { ok: false, nights: [], maxOpen: 0, switched: false, saveLoad: false, purchases: 0, lessons, overlaps: [], lessonStops: 0, skill, seed, weapon: weapon || 'default', viewport: `${W}x${H}`, steps: [], grade: null, overall: null, price: null, stars: null, wish: null, flaws: [], blocked: [], reheats: 0, saved: false, timeS: 0, minFps: null, errors: [] };
let browser, failure = null;
const fail = (msg) => { if (!failure) failure = msg; };

try {
  browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('console', (m) => { if (m.type() === 'error') { summary.errors.push(m.text()); fail(`console error: ${m.text()}`); } });
  page.on('pageerror', (e) => { summary.errors.push(String(e)); fail(`page error: ${e}`); });
  await page.goto(`${opt('--url', 'http://127.0.0.1:5173/')}?bot&seed=${seed}${showcaseMode ? '&title' : ''}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__hsReady === true || window.__hsError, null, { timeout: 60000, polling: 100 });
  const bootErr = await page.evaluate(() => window.__hsError || null);
  if (bootErr) throw new Error(`boot: ${bootErr}`);
  if (showcaseMode) await runShowcase(page);
  if (!showcaseMode) {

  await page.evaluate(({ skill, seed, weapon, lessons, snapping }) => { const A = window.__hs.actions; A.clearSaves(); A.autoplay(skill); A.lessons(lessons, snapping ? 1.4 : 0.55); if (weapon) A.forceWeapon(weapon); A.newGame(seed); }, { skill, seed, weapon, lessons, snapping: snaps.length > 0 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__hs.actions.perfReset());

  const S = () => page.evaluate(() => {
    const hs = window.__hs, g = hs.game;
    const st = hs.state;
    return { phase: g.phase, busy: g.busy, mode: hs.mode, next: g.nextAction(), near: hs.player.near?.id ?? null, temp: g.gw ? Math.round(g.gw.temp) : null, log: hs.log.length, hist: st.progress.history.length,
      night: st.night, gold: st.gold, rep: st.reputation, tier: st.tier, open: g.jobs.filter((j) => j.phase !== 'waiting' && j.phase !== 'done').length, withGw: g.jobs.filter((j) => j.gw && j.phase === 'crafting').length,
      t: Math.round(st.playTime), upg: Object.values(st.upgrades).reduce((x, y) => x + y, 0) + Object.keys(st.inventory.unlocks || {}).length };
  });
  let last = await S(), lastSig = '', lastProgress = Date.now(), prevOv = new Set(), playSeen = {};
  const ovSeen = new Map();
  while (!failure) {
    const s = await S();
    // UI overlap check: a pair seen on two samples in a row is an error (one-frame transitions are not)
    const ov = await page.evaluate(() => window.__hs.ui.overlaps());
    const now = new Set(ov.map((o) => `${o.a} x ${o.b}`));
    for (const k of now) if (prevOv.has(k) && !ovSeen.has(k)) { ovSeen.set(k, s.phase + '/' + s.mode); summary.overlaps.push(`${k} (${s.phase}, ${s.mode})`); }
    prevOv = now;
    // snaps
    for (const sn of snaps) {
      if (sn.done) continue;
      const st = await page.evaluate(() => { const hs = window.__hs; const ev = hs.log.filter((e) => e.name === 'step:start').pop(); return { stops: hs.lesson.stops, active: !!hs.lesson.cfg.active, step: ev?.step, startT: ev?.t, mode: hs.mode, now: Math.round(performance.now()) }; });
      if (sn.stop === 'play') {
        if (st.mode === 'station' && st.step === sn.step && !st.active) { playSeen[sn.step] = playSeen[sn.step] || Date.now(); if (Date.now() - playSeen[sn.step] > 2500) { await page.screenshot({ path: sn.out }); sn.done = true; } }
      } else if (st.stops.some((x) => x.step === sn.step && String(x.stop) === sn.stop)) { await page.waitForTimeout(450); await page.screenshot({ path: sn.out }); sn.done = true; }
    }
    const sig = `${s.phase}|${s.busy}|${s.mode}|${s.log}|${s.next?.step}|${s.temp}`;
    if (sig !== lastSig) { lastSig = sig; lastProgress = Date.now(); }
    if (Date.now() - lastProgress > stuckS * 1000) { fail(`stuck for ${stuckS}s in phase ${s.phase} (mode ${s.mode}, next ${JSON.stringify(s.next)})`); break; }
    if (nightsN) {
      summary.maxOpen = Math.max(summary.maxOpen, s.open);
      if (s.phase === 'shop') {
        const rec = summary.nights.find((x) => x.night === s.night);
        if (!rec) {
          summary.nights.push({ night: s.night, gold: s.gold, rep: s.rep, tier: s.tier, orders: s.hist, playS: s.t, owned: s.upg });
          if (s.night === 1 && !summary.saveLoad) {
            // hold the bot's shop, buy one thing by hand, save to slot 1, load it back, then let it run
            summary.saveLoad = await page.evaluate(async () => {
              const g = window.__hs.game; g.holdShop = true;
              await new Promise((r) => setTimeout(r, 400));
              const btn = document.querySelector('.hs-shop button[data-a=buy]:not([disabled])');
              if (btn) btn.click();
              const goldBefore = window.__hs.state.gold, ok = g.saveSlot(1, 'Playtest');
              window.__hs.state.gold += 999;   // dirty the live state: the load must bring it back
              const loaded = g.loadSlot(1);
              g.holdShop = false;
              const back = window.__hs.state.gold === goldBefore;
              g.botShop(); setTimeout(() => g.beginNight(), 600);
              window.__hs._sl = { ok, loaded, back, btn: !!btn, goldBefore, gold: window.__hs.state.gold };
              return ok && loaded && back && !!btn;
            });
            if (!summary.saveLoad) fail('save/load at the first shop failed: ' + JSON.stringify(await page.evaluate(() => window.__hs._sl)));
          }
        }
        if (summary.nights.length >= nightsN) break;
        await page.waitForTimeout(200); continue;
      }
      // one manual switch with the number keys while two pieces are open
      if (!summary.switched && s.withGw >= 2 && s.mode === 'explore' && !s.busy) {
        await page.keyboard.press('Digit2'); await page.waitForTimeout(250);
        summary.switched = await page.evaluate(() => window.__hs.game.active === window.__hs.game.jobs.filter((j) => j.gw)[1]);
      }
    } else if (s.hist >= 1 && (s.phase === 'paid' || s.phase === 'waiting' || s.phase === 'nightEnd' || s.phase === 'night')) break;
    if (s.busy || s.mode !== 'explore' || !['waiting', 'crafting', 'handover'].includes(s.phase)) { await page.waitForTimeout(150); continue; }
    if (s.next?.wait) { await page.waitForTimeout(400); continue; } // too hot: let it cool
    const st = s.next?.station;
    if (!st) { await page.waitForTimeout(200); continue; }
    if (s.next.reheat) summary.reheats++;
    await page.evaluate((id) => window.__hs.actions.goNear(id), st);
    await page.waitForTimeout(120);
    const near = await page.evaluate(() => window.__hs.player.near?.id ?? null);
    if (near !== st && !(st === 'forge' && near === 'bellows')) { fail(`teleported to ${st} but the nearest station is ${near}`); break; }
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(250);
    last = s;
  }

  // collect results
  const res = await page.evaluate(() => {
    const hs = window.__hs;
    return { log: hs.log, verdict: hs.actions.verdict(), save: hs.actions.readSave('auto'), perf: { min: hs.perf.minFps, windows: hs.perf.windows, low: hs.perf.low, worst: hs.perf.worst, dynMin: hs.perf.dynMin, long: hs.perf.long, loaf: hs.perf.loaf }, hist: hs.state.progress.history, gold: hs.state.gold, audio: { ctx: hs.audio?.ctx?.state ?? null, sfxPlayed: hs.sfx?.eng?.played ?? 0, lateRenders: hs.sfx?.eng?.lateRenders ?? null, prerendered: `${hs.sfx?.prerendered}/${hs.sfx?.total}`, prerenderMs: Math.round(hs.sfx?.prerenderMs ?? 0) } };
  });
  for (const e of res.log) {
    if (e.name === 'order:step') summary.steps.push({ step: e.step, score: e.score == null ? null : +e.score.toFixed(2) });
    if (e.name === 'step:blocked') summary.blocked.push(e.reason);
    if (e.name === 'workpiece:flaw') summary.flaws.push(`${e.kind}: ${e.cause}`);
  }
  const testEnd = res.log.find((e) => e.name === 'step:end' && e.step === 'test');
  if (testEnd) summary.steps.push({ step: 'test', score: testEnd.score == null ? null : +testEnd.score.toFixed(2) });
  if (res.verdict) {
    summary.grade = res.verdict.grade.label + (res.verdict.grade.capped ? ' (capped by steel)' : '');
    summary.overall = +res.verdict.overall.toFixed(3);
    summary.price = res.verdict.price;
    summary.stars = res.verdict.stars;
    summary.wish = res.verdict.wishMet;
    summary.stats = Object.fromEntries(Object.entries(res.verdict.stats).map(([k, v]) => [k, v == null ? null : +v.toFixed(2)]));
  }
  summary.goldEnd = res.gold;
  summary.lessonStops = await page.evaluate(() => window.__hs.lesson.stops.length);
  if (!failure && summary.overlaps.length) fail(`UI overlap: ${summary.overlaps.join('; ')}`);
  if (!failure && lessons && summary.lessonStops < 10) fail(`only ${summary.lessonStops} lesson stops ran`);
  summary.saved = !!(res.save && res.save.data?.progress?.history?.length >= 1);
  summary.audio = res.audio;
  summary.minFps = res.perf.min === null || !isFinite(res.perf.min) ? null : Math.round(res.perf.min);
  summary.fpsWindows = res.perf.windows.length;
  summary.fpsLow = res.perf.low;
  summary.worstFrame = res.perf.worst; summary.dynMin = res.perf.dynMin; summary.longFrames = res.perf.long; summary.loaf = res.perf.loaf;
  if (!failure && res.hist.length < 1) fail('order did not complete');
  if (nightsN) {
    summary.purchases = await page.evaluate(() => Object.values(window.__hs.state.upgrades).reduce((x, y) => x + y, 0) + Object.keys(window.__hs.state.inventory.unlocks || {}).length);
    if (!failure && summary.nights.length < nightsN) fail(`only ${summary.nights.length} of ${nightsN} nights finished`);
    if (!failure && summary.purchases < 1) fail('nothing was bought in the shop');
    if (!failure && summary.maxOpen < 2) fail('no night had two orders open at once');
    summary.events = res.log.filter((e) => /^(order:(arrive|accept|paid|leave|switch)|night|shop|tier)/.test(e.name)).map((e) => e.name).join(' ');
    summary.history = res.hist.map((h) => `${h.night}:${h.client}/${h.weapon}/${h.grade}/${h.price}g/${h.stars}*`);
  }
  if (!failure && !summary.saved) fail('auto-save was not written');
  if (!failure && !soft && summary.minFps != null && summary.minFps < minFpsReq) fail(`fps dropped to ${summary.minFps} (< ${minFpsReq})`);
}
} catch (e) {
  fail(String(e));
} finally {
  if (browser) await browser.close();
  summary.timeS = Math.round((Date.now() - t0) / 100) / 10;
  summary.ok = !failure;
  if (failure) summary.failure = failure;
  console.log(JSON.stringify(summary));
  process.exit(failure ? 1 : 0);
}

async function runShowcase(page) {
  const sc = summary.showcase = { steps: [] };
  const ok = (name, v, extra) => { sc.steps.push(`${v ? 'ok' : 'FAIL'} ${name}${extra ? ' ' + extra : ''}`); if (!v) fail(`showcase: ${name} ${extra || ''}`); return v; };
  const vis = (sel) => page.evaluate((q) => { const e = document.querySelector(q); return !!e && e.checkVisibility?.({ visibilityProperty: true }) && getComputedStyle(e).display !== 'none'; }, sel);
  const ovs = [];
  const sample = async (where) => { const o = await page.evaluate(() => window.__hs.ui.overlaps()); for (const x of o) ovs.push(`${x.a} x ${x.b} (${where})`); };
  const slots = () => page.evaluate(() => ['auto', '1', '2', '3'].map((k) => localStorage.getItem('hearthsteel.save.' + k)));
  // a real player slot to protect: write slot 2 with a known game if it is empty
  await page.evaluate(() => { if (!localStorage.getItem('hearthsteel.save.2')) { const g = window.__hs.game; g.newGame({ seed: 5 }); g.saveSlot(2, 'Playtest guard'); g.abandon(); } });
  const before = await slots();
  await page.evaluate(() => window.__hs.events.emit('ui:title'));
  await page.waitForTimeout(400);
  ok('title shown', await vis('.hs-title'));
  await sample('title');
  await page.click('.hs-title [data-a=load]'); await page.waitForTimeout(300);
  ok('saves screen from title', await vis('.hs-saves'));
  await sample('saves');
  await page.click('.hs-saves [data-a=showcase]'); await page.waitForTimeout(1500);
  const st = await page.evaluate(() => { const h = window.__hs, s = h.state; return { tier: s.tier, gold: s.gold, night: s.night, hist: s.progress.history.length, sess: h.game.devSession, mode: h.mode, ups: Object.values(s.upgrades).reduce((a, b) => a + b, 0), title: !!document.querySelector('.hs-title') && document.querySelector('.hs-title').style.display !== 'none' }; });
  ok('showcase loaded', st.tier === 'noble' && st.gold >= 25000 && st.hist >= 8 && st.sess === 'showcase' && st.mode === 'explore' && !st.title, JSON.stringify(st));
  await page.waitForTimeout(6000);
  const arrivals = await page.evaluate(() => window.__hs.game.jobs.length);
  ok('rush of rich clients arriving', arrivals >= 2, `jobs=${arrivals}`);
  await page.evaluate(() => window.__hs.actions.perfReset());
  await sample('showcase night');
  // dev menu: F2, start an order, F2
  await page.keyboard.press('F2'); await page.waitForTimeout(250);
  ok('dev menu opens (F2)', await vis('.hs-dev'));
  await sample('dev menu');
  await page.selectOption('.hs-dev [data-k=client]', 'aldric');
  await page.selectOption('.hs-dev [data-k=weapon]', 'longsword');
  await page.selectOption('.hs-dev [data-k=element]', 'lightning');
  await page.click('.hs-dev [data-a=order]'); await page.waitForTimeout(400);
  const ord = await page.evaluate(() => { const a = window.__hs.game.active; return a ? { w: a.order.weapon, e: a.order.element, step: window.__hs.game.currentStep(a) } : null; });
  ok('order started through the dev menu', ord && ord.w === 'longsword' && ord.e === 'lightning', JSON.stringify(ord));
  await page.selectOption('.hs-dev [data-k=step]', 'polish');
  await page.click('.hs-dev [data-a=jump]'); await page.waitForTimeout(300);
  ok('jump to a step', await page.evaluate(() => window.__hs.game.currentStep(window.__hs.game.active) === 'polish'));
  await page.keyboard.press('F2'); await page.waitForTimeout(200);
  ok('dev menu closes (F2)', !(await vis('.hs-dev')));
  // H
  await page.keyboard.press('KeyH'); await page.waitForTimeout(150);
  const hid = await page.evaluate(() => document.getElementById('ui').classList.contains('hidden'));
  await page.keyboard.press('KeyH'); await page.waitForTimeout(150);
  ok('H hides and shows the UI', hid && !(await page.evaluate(() => document.getElementById('ui').classList.contains('hidden'))));
  // P: fly, slow motion, leave
  const cam = () => page.evaluate(() => { const c = window.__hs.ctx.camera; return [c.position.x, c.position.y, c.position.z, c.quaternion.x, c.quaternion.y, c.quaternion.z, c.quaternion.w, c.fov].map((v) => +v.toFixed(5)); });
  await page.waitForTimeout(200);
  const c0 = await cam();
  await page.keyboard.press('KeyP'); await page.waitForTimeout(150);
  ok('P enters photo mode', await page.evaluate(() => window.__hs.photo?.active === true && document.getElementById('ui').classList.contains('hidden')));
  await page.keyboard.down('KeyW'); await page.waitForTimeout(500); await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyE'); await page.waitForTimeout(250); await page.keyboard.up('KeyE');
  const c1 = await cam();
  ok('photo camera flies', Math.hypot(c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]) > 0.3);
  const playerMoved = await page.evaluate(() => window.__hs.player);
  const rates = await page.evaluate(async () => [await window.__hs.actions.beatRate(0), await window.__hs.actions.beatRate(2), await window.__hs.actions.beatRate(4)]);
  ok('slow motion slows the beat clock (minigames, hands, notes): 1x / 0.25x / paused', Math.abs(rates[0] - 1) < 0.15 && Math.abs(rates[1] - 0.25) < 0.08 && Math.abs(rates[2]) < 0.02, JSON.stringify(rates));
  await page.keyboard.press('BracketLeft'); await page.keyboard.press('BracketLeft'); await page.waitForTimeout(100);
  ok('slow motion 0.25x', await page.evaluate(() => window.__hs.photo.speed === 0.25));
  await page.keyboard.press('BracketLeft'); await page.keyboard.press('BracketLeft'); await page.waitForTimeout(100);
  ok('pause in photo mode', await page.evaluate(() => window.__hs.photo.speed === 0));
  await page.keyboard.press('KeyP'); await page.waitForTimeout(50);
  const c2 = await cam();
  ok('leaving restores the camera exactly', c2.every((v, i) => Math.abs(v - c0[i]) < 1e-3), JSON.stringify({ c0, c2 }));
  ok('time back to 1x, UI back', await page.evaluate(() => !window.__hs.photo.active && !document.getElementById('ui').classList.contains('hidden')));
  void playerMoved;
  // F
  await page.keyboard.press('KeyF'); await page.waitForTimeout(400);
  const fpsTxt = await page.evaluate(() => { const e = document.querySelector('.hs-fps'); return e && e.style.display !== 'none' ? e.textContent : null; });
  await page.keyboard.press('KeyF'); await page.waitForTimeout(100);
  ok('F fps counter', !!fpsTxt && /fps/.test(fpsTxt) && /res/.test(fpsTxt), fpsTxt || '');
  // Esc: pause > notes > back > credits > back > resume
  await page.keyboard.press('Escape'); await page.waitForTimeout(250);
  ok('Esc opens the pause menu', await vis('.hs-pause') && (await page.evaluate(() => window.__hs.mode)) === 'menu');
  await sample('pause');
  await page.click('.hs-pause [data-a=controls]'); await page.waitForTimeout(200);
  ok('controls page', await vis('.hs-controls')); await sample('controls');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.click('.hs-pause [data-a=notes]'); await page.waitForTimeout(250);
  ok('notes open', await vis('.hs-notes'));
  await sample('notes');
  await page.click('.hs-notes [data-a=back]'); await page.waitForTimeout(200);
  await page.click('.hs-pause [data-a=credits]'); await page.waitForTimeout(250);
  const cr = await page.evaluate(() => document.querySelector('.hs-credits')?.textContent || '');
  ok('credits open with the CREDITS.md list', /KayKit/.test(cr) && /Built by Claude \(Anthropic\) from a brief by Drew/.test(cr) && /three 0\./.test(cr));
  await sample('credits');
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  await page.click('.hs-pause [data-a=resume]'); await page.waitForTimeout(250);
  ok('resume', (await page.evaluate(() => window.__hs.mode)) === 'explore' && !(await vis('.hs-pause')));
  // the dev menu's Test cut: every step of the piece in hand filled in, then the test cut and the pay;
  // a showcase session must not write any save when the order is paid
  await page.evaluate(() => window.__hs.actions.autoplay(0.9));
  await page.keyboard.press('F2'); await page.waitForTimeout(250);
  await page.click('.hs-dev [data-a=test]');
  for (let i = 0; i < 120; i++) { if (await page.evaluate(() => window.__hs.log.some((e) => e.name === 'order:paid'))) break; await page.waitForTimeout(250); if (i % 4 === 0) await sample('test cut'); }
  ok('an order paid in the showcase session', await page.evaluate(() => window.__hs.log.some((e) => e.name === 'order:paid')));
  const after = await slots();
  ok('player slots + autosave unchanged', after.every((v, i) => v === before[i]), after.map((v, i) => (v === before[i] ? '=' : '!')).join(''));
  sc.overlaps = [...new Set(ovs)];
  if (sc.overlaps.length) { summary.overlaps.push(...sc.overlaps); fail(`UI overlap: ${sc.overlaps.join('; ')}`); }
  const perf = await page.evaluate(() => window.__hs.perf.minFps);
  summary.minFps = isFinite(perf) ? Math.round(perf) : null;
  Object.assign(summary, await page.evaluate(() => ({ worstFrame: window.__hs.perf.worst, dynMin: window.__hs.perf.dynMin, fpsLow: window.__hs.perf.low, longFrames: window.__hs.perf.long, loaf: window.__hs.perf.loaf })));
  if (!soft && summary.minFps != null && summary.minFps < minFpsReq) fail(`fps dropped to ${summary.minFps} (< ${minFpsReq})`);
  summary.saved = true;
}

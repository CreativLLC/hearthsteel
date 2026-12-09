// Boot: loading screen -> renderer -> world -> player/ui/post -> optional ?shot -> ready.
import './dev/report.js'; // first: &report=1 error/fps box (dev, Firefox screenshot checks)
import './core/gl-check.js'; // no WebGL2: a plain message instead of a blank page
import { renderer, camera, mountRenderer } from './core/renderer.js';
import { post } from './core/post.js';
import { engine } from './core/engine.js';
import { input } from './core/input.js';
import { events } from './core/events.js';
import { assets } from './core/assets.js';
import { url } from './core/url.js';
import { beat } from './core/beat.js';
import { buildWorld, scene } from './world/world.js';
import { initPlayer, player } from './player/controller.js';
import { state } from './game/state.js';
import { fsm } from './game/fsm.js';
import { ui } from './ui/ui.js';
import { loading } from './ui/loading.js';
import { audio } from './audio/audio.js';
import { applyShot } from './dev/shot-runner.js';
import { installTestHook } from './dev/testhook.js';
import { initGame } from './game/index.js';
import { prewarmMinigames } from './minigames/kit/prewarm.js';

const t0 = performance.now();
const uiRoot = document.getElementById('ui');
const hs = installTestHook();
loading.show(uiRoot, { tipSeed: url.shot ? 0 : Date.now() / 1000 });

async function boot() {
  mountRenderer(document.getElementById('app'));
  input.init(renderer.domElement);
  const world = buildWorld();
  const tWorld = performance.now();
  const T = {}; const mark = (k) => { T[k] = Math.round(performance.now() - t0); };
  initPlayer(camera);
  mark('player');
  post.init(scene, camera);
  mark('post');
  ui.init(uiRoot, { camera, state, events, ui, player });
  mark('ui');
  audio.init();
  mark('audio');
  engine.setRender((dt) => post.render(dt));

  // Game core: order flow, carrying, minigame runner context, beat clock.
  const game = initGame({ scene, camera, player, shot: !!url.shot });
  mark('game');
  // Shared context handed to minigames and later systems.
  hs.ctx = { ...world.ctx, camera, ui, beat, player, hands: game.hands };
  hs.game = game.flow;

  const shot = url.shot ? applyShot(url.shot, { camera, worldCtx: world.ctx }) : null;
  if (shot) input.enabled = false;
  mark('shot');

  await assets.whenIdle();
  const tAssets = performance.now();
  // build one of every minigame material (and the work lights) so no step compiles shaders mid-play
  const unwarm = prewarmMinigames(scene, camera);
  await renderer.compileAsync(scene, camera).catch(() => {});
  unwarm();
  const tCompile = performance.now();
  engine.start();
  await frames(6);

  if (shot) {
    fsm.go('shot');
    loading.hide({ instant: true });
  } else {
    fsm.go('explore');
    loading.hide();
  }
  hs.loadMs = Math.round(performance.now() - t0);
  hs.loadSteps = { world: Math.round(tWorld - t0), assets: Math.round(tAssets - tWorld), compile: Math.round(tCompile - tAssets), at: T };
  console.info(`[hearthsteel] ready in ${hs.loadMs} ms (shot=${url.shot || '-'})`);
  await frames(2);
  window.__hsReady = true;
  events.emit('ready', { loadMs: hs.loadMs });
}

// Esc in a station is handled by the minigame runner / order flow (camera eases back first).

function frames(n) {
  return new Promise((r) => {
    let k = 0;
    const off = events.on('engine:frame', () => { if (++k >= n) { off(); r(); } });
  });
}

boot().catch((e) => {
  console.error('[hearthsteel] boot failed', e);
  window.__hsError = String(e);
});

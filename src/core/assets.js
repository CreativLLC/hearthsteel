// Load tracker. Anything the first frame needs (textures, GLBs, generated maps) goes
// through assets.track(promise, label) so the loading screen and window.__hsReady wait for it.
// Use assets.texture(url) for image textures (sRGB for color maps by default).
import * as THREE from 'three';
import { events } from './events.js';

const pending = new Set();
let total = 0, done = 0;
const texLoader = new THREE.TextureLoader();
const texCache = new Map();

export const assets = {
  track(promise, label = 'asset') {
    total++;
    pending.add(label);
    events.emit('load:progress', assets.progress());
    return Promise.resolve(promise).then(
      (v) => { finish(label); return v; },
      (e) => { console.warn(`[assets] failed: ${label}`, e); finish(label); return null; },
    );
  },
  texture(path, { srgb = true, repeat = null, anisotropy = 8 } = {}) {
    const key = `${path}|${srgb}`;
    if (texCache.has(key)) return texCache.get(key);
    const tex = new THREE.Texture();
    const p = new Promise((res, rej) => texLoader.load(path, (t) => {
      tex.image = t.image;
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      if (repeat) tex.repeat.set(repeat[0], repeat[1]);
      tex.anisotropy = anisotropy;
      tex.needsUpdate = true;
      res(tex);
    }, undefined, rej));
    assets.track(p, path);
    texCache.set(key, tex);
    return tex;
  },
  progress() { return { done, total, pending: [...pending] }; },
  idle() { return pending.size === 0; },
  // Resolves when nothing is pending (checks again after a tick, so chained loads count).
  async whenIdle() {
    for (;;) {
      if (pending.size === 0) {
        await new Promise((r) => setTimeout(r, 50));
        if (pending.size === 0) return;
      }
      await new Promise((r) => events.once('load:progress', r));
    }
  },
};

function finish(label) {
  pending.delete(label);
  done++;
  events.emit('load:progress', assets.progress());
}

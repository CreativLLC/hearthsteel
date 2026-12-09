// Quality presets. Read the active one with quality.get(); react to changes on 'quality:change'.
// Order of priority: ?q= in the URL, then localStorage, then the default (ultra).
import { events } from './events.js';
import { url } from './url.js';

export const PRESETS = {
  low: {
    id: 'low', renderScale: 0.6, msaa: 0, maxPixelRatio: 1,
    shadows: true, shadowMapSize: 512, fireShadows: false,
    ao: false, aoHalfRes: true, aoSamples: 8, denoiseSamples: 4,
    bloom: true, bloomLevels: 4, grain: false, particles: 0.4, haze: true, hazeSteps: 8,
  },
  medium: {
    id: 'medium', renderScale: 0.8, msaa: 0, maxPixelRatio: 1,
    shadows: true, shadowMapSize: 1024, fireShadows: true,
    ao: true, aoHalfRes: true, aoSamples: 8, denoiseSamples: 4,
    bloom: true, bloomLevels: 5, grain: true, particles: 0.7, haze: true, hazeSteps: 12,
  },
  high: {
    id: 'high', renderScale: 1, msaa: 4, maxPixelRatio: 1.5,
    shadows: true, shadowMapSize: 1024, fireShadows: true,
    ao: true, aoHalfRes: true, aoSamples: 12, denoiseSamples: 6,
    bloom: true, bloomLevels: 6, grain: true, particles: 1, haze: true, hazeSteps: 16,
  },
  ultra: {
    id: 'ultra', renderScale: 1, msaa: 4, maxPixelRatio: 2,
    shadows: true, shadowMapSize: 2048, fireShadows: true,
    ao: true, aoHalfRes: true, aoSamples: 12, denoiseSamples: 6,
    bloom: true, bloomLevels: 7, grain: true, particles: 1, haze: true, hazeSteps: 12,
  },
};

const KEY = 'hearthsteel.quality';
let current = PRESETS[url.quality] || PRESETS[safeStored()] || PRESETS.ultra;

function safeStored() { try { return localStorage.getItem(KEY); } catch { return null; } }

// Dynamic resolution safety net: off unless frame time stays bad. EMA of the real frame time;
// above BAD ms for 2 s -> drop the render scale one step (min 0.6); below GOOD ms for 5 s -> raise
// it back. Never active in ?shot= frames (deterministic). post.js applies the scale.
const DYN = { BAD: 1000 / 50, GOOD: 1000 / 75, step: 0.1, min: 0.6 };
const dyn = { scale: 1, ema: 16.7, last: 0, badFor: 0, goodFor: 0, enabled: !url.shot };

export const quality = {
  get: () => current,
  dyn,
  frameTick(now) {
    if (!dyn.enabled) return;
    const dt = dyn.last ? now - dyn.last : 16.7;
    dyn.last = now;
    if (dt > 250) return; // tab switch / hitch, ignore
    dyn.ema += (dt - dyn.ema) * 0.05;
    const s = dt / 1000;
    if (dyn.ema > DYN.BAD) { dyn.badFor += s; dyn.goodFor = 0; } else if (dyn.ema < DYN.GOOD) { dyn.goodFor += s; dyn.badFor = 0; } else { dyn.badFor = 0; dyn.goodFor = 0; }
    let next = dyn.scale;
    if (dyn.badFor > 2 && dyn.scale > DYN.min) next = Math.max(DYN.min, dyn.scale - DYN.step);
    else if (dyn.goodFor > 5 && dyn.scale < 1) next = Math.min(1, dyn.scale + DYN.step);
    if (next !== dyn.scale) {
      dyn.scale = +next.toFixed(2); dyn.badFor = 0; dyn.goodFor = 0;
      events.emit('quality:dynscale', { scale: dyn.scale });
    }
  },
  set(id) {
    if (!PRESETS[id] || id === current.id) return;
    current = PRESETS[id];
    try { localStorage.setItem(KEY, id); } catch { /* private mode */ }
    events.emit('quality:change', current);
  },
};

// Player preferences kept in localStorage (not in save slots): volumes, mute, mouse speed, invert Y,
// lessons (on/off) + lessonsSeen { stepId: 1 } (minigames/kit/lesson.js).
// prefs.get(key), prefs.set({ key: value }) -> saves + emits 'prefs:change' { key, value }.
import { events } from './events.js';

const KEY = 'hs.prefs';
const DEFAULTS = { music: 0.7, sfx: 0.8, muted: false, mouse: 0.7, invertY: false, lessons: true, lessonsSeen: {} };
let data = { ...DEFAULTS };
try { Object.assign(data, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private mode or bad json: defaults */ }

export const prefs = {
  DEFAULTS,
  get: (k) => data[k],
  all: () => ({ ...data }),
  set(patch) {
    for (const [k, v] of Object.entries(patch)) { if (data[k] === v) continue; data[k] = v; events.emit('prefs:change', { key: k, value: v }); }
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ }
  },
};

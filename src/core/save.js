// localStorage saves, versioned. Slots: 'auto' (after each order), '1', '2', '3' (manual, menus in
// Phase 8) and 'showcase' (reserved: the late-game recording save).
// Record: { v, at, slot, label, data }. Old records are migrated step by step through
// save.migrations[v] (fn(data) -> data for version v+1) on read.
import { events } from './events.js';

const PREFIX = 'hearthsteel.save.';
export const SAVE_VERSION = 3;
export const SLOTS = ['auto', '1', '2', '3', 'showcase'];

// v1 (Phase 0 stub) -> v2: adds progress (client index, history) and reputation stars
const migrations = {
  1: (d) => ({ ...d, progress: d.progress || { nightClient: 0, history: [] }, reputation: d.reputation || 0 }),
  // v2 (one auto-save, fixed night lists) -> v3 (Phase 7 progression): mastery, play time, material
  // unlocks, the night roster. A v2 save made mid-night resumes at the shop after that night.
  2: (d) => ({
    ...d, mastery: d.mastery || {}, playTime: d.playTime || 0, snow: d.snow ?? 0.5,
    inventory: { steel: {}, ore: {}, hilt: {}, ...(d.inventory || {}), unlocks: d.inventory?.unlocks || {} },
    stats: { ordersDone: 0, goldEarned: 0, left: 0, ...(d.stats || {}) },
    progress: { ...(d.progress || {}), history: d.progress?.history || [], roster: null, served: [], atShop: (d.progress?.nightClient || 0) > 0 },
  }),
};

export const save = {
  migrations,
  write(slot, data, label = '') {
    if (!SLOTS.includes(slot)) throw new Error(`[save] unknown slot ${slot}`);
    const rec = { v: SAVE_VERSION, at: Date.now(), slot, label, data };
    try {
      localStorage.setItem(PREFIX + slot, JSON.stringify(rec));
      events.emit('save:written', { slot, at: rec.at });
      return true;
    } catch (e) {
      console.warn('[save] write failed', e);
      return false;
    }
  },
  read(slot) {
    try {
      const raw = localStorage.getItem(PREFIX + slot);
      if (!raw) return null;
      const rec = JSON.parse(raw);
      while (rec.v < SAVE_VERSION) {
        const m = migrations[rec.v];
        if (!m) return null;
        rec.data = m(rec.data); rec.v++;
      }
      return rec.v === SAVE_VERSION ? rec : null;
    } catch { return null; }
  },
  has(slot) { return save.read(slot) != null; },
  clear(slot) { try { localStorage.removeItem(PREFIX + slot); } catch { /* ignore */ } },
  list() { return SLOTS.map((slot) => { const r = save.read(slot); return { slot, at: r?.at ?? null, label: r?.label ?? '', empty: !r, data: r?.data ?? null }; }); },
};

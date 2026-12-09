// Global event bus. Names are 'area:verb' (see docs/ARCHITECTURE.md for the list).
const handlers = new Map();

export const events = {
  on(name, fn) {
    if (!handlers.has(name)) handlers.set(name, new Set());
    handlers.get(name).add(fn);
    return () => events.off(name, fn);
  },
  once(name, fn) {
    const off = events.on(name, (p) => { off(); fn(p); });
    return off;
  },
  off(name, fn) { handlers.get(name)?.delete(fn); },
  emit(name, payload) {
    const set = handlers.get(name);
    if (!set) return;
    for (const fn of [...set]) {
      try { fn(payload); } catch (e) { console.error(`[events] handler for "${name}" threw`, e); }
    }
  },
};

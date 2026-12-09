// Tiny keyed registry. Feed it the result of import.meta.glob(..., { eager: true })
// so a new station / minigame / shot / panel is added by dropping in a file.
export function createRegistry(kind) {
  const items = new Map();
  return {
    kind,
    add(def) {
      if (!def || !def.id) throw new Error(`[${kind}] definition needs an id`);
      if (items.has(def.id)) throw new Error(`[${kind}] duplicate id "${def.id}"`);
      items.set(def.id, def);
      return def;
    },
    addModules(mods) {
      for (const path of Object.keys(mods).sort()) {
        const def = mods[path].default;
        if (def) this.add(def);
      }
      return this;
    },
    get(id) { return items.get(id); },
    has(id) { return items.has(id); },
    all() { return [...items.values()]; },
    ids() { return [...items.keys()]; },
  };
}

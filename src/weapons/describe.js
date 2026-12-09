// A finished weapon as plain data (save games, the weapon rack): small, JSON-safe, rebuildable with
// buildFinishedWeapon(desc). Arrays are rounded and resampled so a description stays a few KB.
//   describeWeapon(gw, verdict?) -> desc        isDesc(x)
// desc = { v: 1, type, element, steel, seed, grade, overall, stats, flaws: [{ kind, severity }],
//   shape { point, bevel, fuller, straightness, symmetry, marks }, fprof { u0, u1, off[], depth[] } | null,
//   finish { bevelGround [2][24], gouge [2][24], edgePolish, edgeGleam, temper { grid (24 x 6 C), nu, na } | null,
//            crackU, bevelQ, burn }, runes { element, list: [{ slot, q, strokes }] } | null,
//   parts { guard, grip, pommel }, wrap { n, q } }
const r2 = (x) => Math.round(x * 100) / 100;
const r3 = (x) => Math.round(x * 1000) / 1000;
function resample(a, n) {
  if (!a || !a.length) return null;
  return Array.from({ length: n }, (_, i) => { const f = (i / (n - 1)) * (a.length - 1), k = Math.floor(f), j = Math.min(a.length - 1, k + 1); return r2((a[k] || 0) + ((a[j] || 0) - (a[k] || 0)) * (f - k)); });
}
export const isDesc = (x) => !!x && x.v === 1 && typeof x.type === 'string' && !x.visual && !x.order;

export function describeWeapon(gw, verdict = null) {
  const sh = gw.shape || {}, f = gw.finish || {};
  const vs = gw.visual?.shape;
  const fp = vs?.fprof || gw.fprof || null;
  const sev = (k) => Math.max(0, ...gw.flaws.filter((x) => x.kind === k).map((x) => x.severity || 0.5));
  const grind = gw.scores?.grind ?? 0.75, polish = gw.scores?.polish ?? 0.75;
  const stats = verdict?.stats || (gw.stats ? gw.stats() : {});
  return {
    v: 1, type: gw.weapon, element: gw.element || gw.runes?.element || null, steel: gw.steel || 'fine',
    seed: (gw.order?.seed ?? gw.seed ?? 7) % 100000,
    grade: verdict?.grade?.id || null, overall: verdict ? r3(verdict.overall) : null,
    stats: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, v == null ? null : r2(v)])),
    flaws: gw.flaws.map((x) => ({ kind: x.kind, severity: r2(x.severity ?? 0.5) })),
    shape: { point: r3(sh.point ?? 1), bevel: r3(sh.bevel ?? 0.9), fuller: r3(sh.fuller ?? 0), straightness: r3(sh.straightness ?? 1), symmetry: r3(sh.symmetry ?? 1), marks: r3(sh.marks ?? 0.1) },
    fprof: fp ? { u0: r3(fp.u0), u1: r3(fp.u1), off: resample(fp.off, 32), depth: resample(fp.depth, 32) } : null,
    finish: {
      bevelGround: f.bevelGround ? [resample(f.bevelGround[0], 24), resample(f.bevelGround[1], 24)] : null,
      gouge: f.gouge ? [resample(f.gouge[0], 24), resample(f.gouge[1], 24)] : null,
      edgePolish: r2(f.edgePolish ?? 0), edgeGleam: r2(f.edgeGleam ?? 0),
      temper: f.temper?.grid ? { grid: Array.from(f.temper.grid, (t) => Math.round(t)), nu: f.temper.nu, na: f.temper.na } : null,
      crackU: f.crackU ?? (gw.flaws.some((x) => x.kind === 'crack') ? 0.55 : -1),
      bevelQ: r2(Math.max(0, Math.min(1, 0.25 + 0.75 * grind))), polishQ: r2(polish), burn: r2(sev('burn')),
    },
    runes: gw.runes?.list?.length ? { element: gw.runes.element, list: gw.runes.list.map((x) => ({ slot: x.slot, q: r2(x.q ?? 0.8), strokes: (x.strokes || []).map((p) => p.map(([a, b]) => [r3(a), r3(b)])) })) } : null,
    parts: gw.hilt ? { guard: gw.hilt.guard, grip: gw.hilt.grip, pommel: gw.hilt.pommel } : null,
    wrap: gw.hilt?.wrap ? { n: gw.hilt.wrap.turns?.length || 8, q: r2(gw.hilt.wrap.q ?? 0.8) } : null,
  };
}

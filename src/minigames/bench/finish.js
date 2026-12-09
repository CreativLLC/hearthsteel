// The blade's surface finish (gw.finish: ground bevels, gouges, honed edge) for the grind and polish
// steps. It used to be an overlay mesh; now it is a thin adapter onto the workpiece shader
// (wp.setFinish, src/workpiece/), so it stays on the visual for good with no extra draw calls.
//   const ov = finishOverlay(gw)   (null headless)
//   ov.setMask(face, q[], gouge[])  face 0 = top (+y)        ov.set({ heat, polish, gleam, glint, glintI })
//   ov.sync() pushes gw.finish        ov.update() no-op        ov.dispose() no-op (the finish stays)
const live = new WeakMap();

export function finishOverlay(gw) {
  const v = gw.visual;
  if (!v) return null;
  let ov = live.get(v);
  if (ov) return ov;
  const masks = [null, null], gouges = [null, null];
  ov = {
    setMask(face, q, gouge) {
      masks[face] = Array.from(q || []); gouges[face] = gouge ? Array.from(gouge) : null;
      v.setFinish({ bevelGround: [masks[0] || [], masks[1] || []], gouge: [gouges[0] || [], gouges[1] || []] });
    },
    set({ heat, polish, gleam, glint, glintI } = {}) {
      const f = {};
      if (heat != null) f.edgeHeat = heat;
      if (polish != null) f.edgePolish = polish;
      if (gleam != null) f.edgeGleam = gleam;
      if (glint != null) f.glintU = glint;
      if (glintI != null) f.glintI = glintI;
      v.setFinish(f);
    },
    sync() {
      const f = gw.finish || {};
      if (f.bevelGround) for (const face of [0, 1]) ov.setMask(face, f.bevelGround[face], f.gouge?.[face]);
      ov.set({ polish: f.edgePolish || 0, gleam: f.edgeGleam || 0 });
      if (f.edgePolish > 0 && f.temper) v.setFinish({ oxide: 0.55 });   // the final polish takes the temper colours down to a soft film
    },
    setRange(a, b) { v.setFinish({ range: [a, b] }); },
    update() {},
    dispose() {},
  };
  ov.sync();
  live.set(v, ov);
  return ov;
}

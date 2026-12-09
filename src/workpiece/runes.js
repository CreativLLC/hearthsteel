// Rune placement and the rune mask the blade shader engraves (one per workpiece).
//   runeSlots(shape, n)  -> { slots: [{ i, u (whole length), x (m), oz, S }], S, total }
//   createRuneMask()     -> { tex, paint(shape, list, slots), zmax }   (CanvasTexture, r = groove, g = halo)
// Rune strokes are rune-unit polylines (rx, ry); a slot maps them to x = slot.x + (rx - 0.5) S,
// z = slot.oz + (ry - 0.75) S (the same mapping rune/glow.js uses for the live guide).
import * as THREE from 'three';
import { section, lengthOf, TYPES } from './shape.js';

const SPAN = { longsword: [0.06, 0.6], axe: [0.22, 0.7], spear: [0.2, 0.6], dagger: [0.12, 0.7] };

export function runeSlots(st, n = 3) {
  const T = TYPES[st.type] || TYPES.dagger, sec = {};
  const total = lengthOf(st);
  const tangU = T.tang[0] / (T.tang[0] + T.blade[0]);
  const span = SPAN[st.type] || SPAN.dagger;
  const slots = [];
  let hwMin = Infinity;
  for (let i = 0; i < n; i++) {
    const ub = span[0] + (i + 0.5) * (span[1] - span[0]) / n;
    const u = tangU + ub * (1 - tangU);
    section(st, u, sec); hwMin = Math.min(hwMin, sec.hw);
    slots.push({ i, u, x: u * total, oz: sec.oz });
  }
  const pitch = (span[1] - span[0]) * (1 - tangU) * total / n;
  const S = st.type === 'axe' ? Math.min(hwMin * 0.9, pitch * 0.95) : Math.min(2 * hwMin * 0.64 / 1.5, pitch * 0.78);
  for (const s of slots) s.S = S;
  return { slots, S, total };
}

const CW = 1024, CH = 128;
export function createRuneMask() {
  const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
  const g = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true; tex.anisotropy = 4;
  const sec = {};
  const api = {
    tex, zmax: 0.05,
    // list: [{ strokes, slot }] (slot index into slots); extra: an in-progress stroke set { slot, strokes }
    paint(st, list, slots, extra = null) {
      const total = lengthOf(st);
      let zmax = 0.01;
      for (let i = 0; i <= 60; i++) { section(st, i / 60, sec); zmax = Math.max(zmax, sec.hw + Math.abs(sec.oz)); }
      api.zmax = zmax;
      g.globalCompositeOperation = 'source-over'; g.filter = 'none';
      g.fillStyle = '#000'; g.fillRect(0, 0, CW, CH);
      const items = [...(list || [])]; if (extra) items.push(extra);
      const px = (x) => (x / total) * CW, py = (z) => (z / (2 * zmax) + 0.5) * CH;
      const draw = (style, wM, blur) => {
        g.filter = blur > 0 ? `blur(${blur}px)` : 'none';
        g.strokeStyle = style; g.lineCap = 'round'; g.lineJoin = 'round';
        for (const r of items) {
          const s = slots[r.slot]; if (!s || !r.strokes) continue;
          g.lineWidth = Math.max(1.2, (wM * s.S / total) * CW);
          for (const poly of r.strokes) {
            if (!poly || poly.length < 2) continue;
            g.beginPath();
            poly.forEach(([rx, ry], k) => { const X = px(s.x + (rx - 0.5) * s.S), Y = py((s.oz || 0) + (ry - 0.75) * s.S); if (k) g.lineTo(X, Y); else g.moveTo(X, Y); });
            g.stroke();
          }
        }
      };
      draw('rgb(0,255,0)', 0.17, 2.5);   // look A: a tight inner halo
      g.globalCompositeOperation = 'lighter';
      draw('rgb(255,0,0)', 0.06, 0.25);   // narrow, sharp engraved cut
      g.globalCompositeOperation = 'source-over'; g.filter = 'none';
      tex.needsUpdate = true;
    },
    dispose() { tex.dispose(); },
  };
  return api;
}

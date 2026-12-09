// Per-client palette: the pack texture is an 8 x 4 atlas of flat gradient cells (README), so a client's
// look = repaint some cells. Each body names its cells by slot (skin, hair, main, trim...); a client gives
// slot -> colour. The cell keeps its own light-to-dark gradient (luminance ratio x the new colour).
// Every cell is then toned for the dark forge: a little less saturation, no near-white values.
// Also builds the matching metalness/roughness map (plate and buckles metal, wool rough, skin satin).
import * as THREE from 'three';

const N = 512, CW = N / 8, CH = N / 4; // working canvas (cells 64 x 128)

// cell keys are "col,row" (row 0 = top of the image)
export const SLOTS = {
  Knight: { skin: ['0,0'], hair: ['1,0'], plate: ['3,0', '7,0', '2,1', '3,1'], leather: ['6,0', '5,0', '5,1'], dark: ['4,0', '7,1'], main: ['0,1'], trim: ['1,1'], gold: ['4,1'] },
  Barbarian: { skin: ['0,0'], hair: ['1,0'], leather: ['6,0', '5,1'], fur: ['2,1', '0,2'], main: ['0,1', '1,1', '2,2'], pants: ['3,2'], trim: ['7,0', '6,1'], dark: ['7,1', '7,2', '4,1'], plate: ['3,0', '3,1'], gold: ['1,2'] },
  Mage: { skin: ['0,0', '7,2'], hair: ['1,0'], main: ['0,1', '1,1'], trim: ['5,0'], cape: ['2,1', '1,2'], dark: ['7,1'], sash: ['2,2'], boots: ['3,2'], plate: ['3,0', '4,0'], leather: ['6,0', '5,1'] },
  Rogue: { skin: ['0,0'], hair: ['1,0'], main: ['0,1'], second: ['1,1', '1,2'], leather: ['6,0', '6,1', '4,2'], leather2: ['5,0', '5,1', '3,2'], sleeves: ['5,2'], pants: ['3,2'], dark: ['7,1', '6,2'], plate: ['3,0', '2,1', '3,1'] },
};
SLOTS.Rogue_Hooded = SLOTS.Rogue;
const METAL = ['plate', 'gold'];
const CLASS_OF = { skin: 0.1, hair: 0.85, plate: 0.7, gold: 0.7, leather: 0.5, leather2: 0.5, boots: 0.5, fur: 0.85 };
const ROUGH = { skin: 0.62, hair: 0.7, plate: 0.38, gold: 0.32, leather: 0.62, leather2: 0.66, fur: 0.95, dark: 0.8 };

const cache = new Map();
// colours as written (sRGB 0..1), no linear conversion: they are painted into an sRGB texture
const hex = (c) => { const n = parseInt(c.slice(1), 16); return { r: (n >> 16 & 255) / 255, g: (n >> 8 & 255) / 255, b: (n & 255) / 255 }; };

function cellRect(key) { const [c, r] = key.split(',').map(Number); return [c * CW, r * CH]; }

export function clientTextures(body, atlas, colors = {}, key = '') {
  const ck = `${body}|${key}`;
  if (cache.has(ck)) return cache.get(ck);
  const cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.drawImage(atlas, 0, 0, N, N);
  const img = g.getImageData(0, 0, N, N), d = img.data;
  const slots = SLOTS[body] || {};
  // recolor the named cells
  for (const [slot, col] of Object.entries(colors)) {
    const cells = slots[slot]; if (!cells || col == null) continue;
    const C = hex(col); // sRGB 0..1 as written
    for (const cell of cells) {
      const [x0, y0] = cellRect(cell);
      const mid = ((y0 + CH / 2) * N + x0 + Math.floor(CW / 3)) * 4;
      const L0 = Math.max(8, 0.3 * d[mid] + 0.59 * d[mid + 1] + 0.11 * d[mid + 2]);
      for (let y = y0; y < y0 + CH; y++) for (let x = x0; x < x0 + CW; x++) {
        const i = (y * N + x) * 4;
        const k = Math.min(1.35, (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / L0);
        d[i] = C.r * 255 * k; d[i + 1] = C.g * 255 * k; d[i + 2] = C.b * 255 * k;
      }
    }
  }
  // tone everything for the forge: -18% saturation, cap the highs
  for (let i = 0; i < d.length; i += 4) {
    const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    for (let c = 0; c < 3; c++) d[i + c] = Math.min(214, l + (d[i + c] - l) * 0.82);
  }
  g.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(cv);
  map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  // metalness (b) / roughness (g) map, per cell
  const mv = document.createElement('canvas'); mv.width = 8; mv.height = 4;
  const mg = mv.getContext('2d');
  mg.fillStyle = `rgb(${Math.round(0.3 * 255)}, ${Math.round(0.84 * 255)}, 0)`; mg.fillRect(0, 0, 8, 4);
  for (const [slot, cells] of Object.entries(slots)) {
    const metal = METAL.includes(slot) && !(colors.plateCloth && slot === 'plate');
    const r = ROUGH[slot] ?? 0.84;
    const cls = CLASS_OF[slot] ?? 0.3; // R = material class (material.js CLASS)
    for (const cell of cells) { const [c, rr] = cell.split(',').map(Number); mg.fillStyle = `rgb(${Math.round(cls * 255)}, ${Math.round(r * 255)}, ${metal ? 230 : 0})`; mg.fillRect(c, rr, 1, 1); }
  }
  mg.fillStyle = `rgb(255, ${Math.round(0.2 * 255)}, 0)`; mg.fillRect(2, 0, 1, 1); // eyes
  const mr = new THREE.CanvasTexture(mv);
  mr.flipY = false; mr.magFilter = THREE.NearestFilter; mr.minFilter = THREE.NearestFilter; mr.generateMipmaps = false;
  const out = { map, mr };
  cache.set(ck, out);
  return out;
}

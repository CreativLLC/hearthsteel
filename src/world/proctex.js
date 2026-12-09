// Small procedural canvas textures for the blockout (stone blocks, flagstones, wood grain).
// Phase 1 swaps these for the processed textures in public/textures/ via setMaps() in materials.js.
import * as THREE from 'three';
import { makeRng } from '../core/rng.js';

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function toTex(c, srgb = true, repeat = [1, 1]) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  return t;
}

function speckle(g, size, r, n, alpha) {
  for (let i = 0; i < n; i++) {
    const v = Math.floor(r() * 255);
    g.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    g.fillRect(r() * size, r() * size, 1 + r() * 3, 1 + r() * 3);
  }
}

// Running-bond stone blocks. rows per tile, grey-brown base.
export function stoneBlocks({ seed = 3, size = 512, rows = 4, cols = 3, base = [92, 78, 68] } = {}) {
  const r = makeRng(seed);
  const [c, g] = canvas(size);
  g.fillStyle = '#2a2420'; g.fillRect(0, 0, size, size);
  const rh = size / rows, cw = size / cols, m = 5;
  for (let y = 0; y < rows; y++) {
    const off = (y % 2) * cw * 0.5;
    for (let x = -1; x <= cols; x++) {
      const k = 0.7 + r() * 0.45;
      g.fillStyle = `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`;
      const x0 = x * cw + off + m + r() * 4, y0 = y * rh + m + r() * 3;
      roundRect(g, x0, y0, cw - 2 * m - r() * 6, rh - 2 * m - r() * 5, 10);
    }
  }
  speckle(g, size, r, 6000, 0.08);
  return toTex(c);
}

// Irregular flagstones for the floor.
export function flagstones({ seed = 7, size = 512, n = 6, base = [96, 84, 74] } = {}) {
  const r = makeRng(seed);
  const [c, g] = canvas(size);
  g.fillStyle = '#1c1714'; g.fillRect(0, 0, size, size);
  const cell = size / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = 0.65 + r() * 0.5;
    g.fillStyle = `rgb(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0})`;
    const j = () => (r() - 0.5) * cell * 0.12;
    g.beginPath();
    const x0 = x * cell + 4, y0 = y * cell + 4, s = cell - 8;
    g.moveTo(x0 + j(), y0 + j()); g.lineTo(x0 + s + j(), y0 + j());
    g.lineTo(x0 + s + j(), y0 + s + j()); g.lineTo(x0 + j(), y0 + s + j());
    g.closePath(); g.fill();
  }
  speckle(g, size, r, 8000, 0.07);
  return toTex(c);
}

// Dark timber grain along U.
export function woodGrain({ seed = 11, size = 256, base = [92, 60, 38] } = {}) {
  const r = makeRng(seed);
  const [c, g] = canvas(size);
  g.fillStyle = `rgb(${base.join(',')})`; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 140; i++) {
    const y = r() * size, k = 0.6 + r() * 0.6;
    g.strokeStyle = `rgba(${base[0] * k | 0},${base[1] * k | 0},${base[2] * k | 0},0.55)`;
    g.lineWidth = 1 + r() * 3;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= size; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3);
    g.stroke();
  }
  speckle(g, size, r, 1500, 0.06);
  return toTex(c);
}

function roundRect(g, x, y, w, h, rad) {
  g.beginPath();
  g.moveTo(x + rad, y); g.arcTo(x + w, y, x + w, y + h, rad); g.arcTo(x + w, y + h, x, y + h, rad);
  g.arcTo(x, y + h, x, y, rad); g.arcTo(x, y, x + w, y, rad); g.closePath(); g.fill();
}

// Rounded cobblestones (tileable Voronoi): returns { normalMap, roughnessMap } where the
// roughness map packs G = roughness (glossy tops, rough dusty joints), B = stone height (0 joint .. 1 top).
// cells = cobbles per tile side. Strong rounded profile so fire glints sit on the stone tops.
export function cobbleMaps({ seed = 17, size = 1536, cells = 8, strength = 7 } = {}) {
  const r = makeRng(seed);
  const pts = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    pts.push({ x: (i + 0.15 + r() * 0.7) / cells, y: (j + 0.15 + r() * 0.7) / cells, h: 0.75 + r() * 0.25, c: r(), tx: (r() - 0.5) * 0.5, ty: (r() - 0.5) * 0.5 });
  }
  const H = new Float32Array(size * size), T = new Float32Array(size * size);
  const cs = 1 / cells;
  const vn = (x, y, f, s) => { // tileable value noise
    const X = x * f, Y = y * f, xi = Math.floor(X), yi = Math.floor(Y), xf = X - xi, yf = Y - yi;
    const hh = (a, b) => { a = ((a % f) + f) % f; b = ((b % f) + f) % f; const v = Math.sin(a * 127.1 + b * 311.7 + s) * 43758.5453; return v - Math.floor(v); };
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return (hh(xi, yi) * (1 - u) + hh(xi + 1, yi) * u) * (1 - v) + (hh(xi, yi + 1) * (1 - u) + hh(xi + 1, yi + 1) * u) * v;
  };
  for (let py = 0; py < size; py++) {
    const y = py / size;
    for (let px = 0; px < size; px++) {
      const x = px / size;
      // warp the lookup a little so cell edges are not straight lines
      const wx = x + (vn(x, y, 10, 1) - 0.5) * 0.035 + (vn(x, y, 31, 4) - 0.5) * 0.008, wy = y + (vn(x, y, 10, 7) - 0.5) * 0.035 + (vn(x, y, 31, 9) - 0.5) * 0.008;
      const ci = Math.floor(wx * cells), cj = Math.floor(wy * cells);
      let d1 = 9, d2 = 9, best = null;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        let i = ci + di, j = cj + dj, ox = 0, oy = 0;
        if (i < 0) { i += cells; ox = -1; } else if (i >= cells) { i -= cells; ox = 1; }
        if (j < 0) { j += cells; oy = -1; } else if (j >= cells) { j -= cells; oy = 1; }
        const p = pts[j * cells + i];
        const dx = p.x + ox - wx, dy = p.y + oy - wy;
        const d = dx * dx + dy * dy;
        if (d < d1) { d2 = d1; d1 = d; best = { p, dx, dy }; } else if (d < d2) d2 = d;
      }
      const e = (Math.sqrt(d2) - Math.sqrt(d1)) / cs; // edge distance in cell units (0 at joints)
      const t = Math.min(1, e / 0.2);
      const dc = Math.sqrt(d1) / cs;                                    // distance from the stone centre, cells
      let h = Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t))) * (1 - 0.55 * dc * dc); // shoulder x dome
      h = h * best.p.h + (best.dx * best.p.tx + best.dy * best.p.ty) * cells * 0.25 * t; // per-stone tilt
      h += (vn(x, y, 24, 3) - 0.5) * 0.12 * t + (vn(x, y, 64, 5) - 0.5) * 0.05 * t;   // surface pitting
      H[py * size + px] = Math.max(0, h) * (e < 0.05 ? e / 0.05 * 0.35 : 1);
      T[py * size + px] = best.p.c;
    }
  }
  const [cn, gn] = canvas(size), [cr, gr] = canvas(size);
  const ni = gn.createImageData(size, size), ri = gr.createImageData(size, size);
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * 0.5 * strength * (size / 512);
    const dy = (at(x, y + 1) - at(x, y - 1)) * 0.5 * strength * (size / 512);
    let nx = -dx, ny = dy, nz = 1; // canvas y down -> +v up
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const k = (y * size + x) * 4;
    ni.data[k] = (nx * 0.5 + 0.5) * 255; ni.data[k + 1] = (ny * 0.5 + 0.5) * 255; ni.data[k + 2] = (nz * 0.5 + 0.5) * 255; ni.data[k + 3] = 255;
    const h = Math.min(1, at(x, y));
    const rough = 0.95 - 0.5 * Math.pow(h, 1.5);
    ri.data[k] = T[y * size + x] * 255; ri.data[k + 1] = rough * 255; ri.data[k + 2] = h * 255; ri.data[k + 3] = 255;
  }
  gn.putImageData(ni, 0, 0); gr.putImageData(ri, 0, 0);
  const normalMap = toTex(cn, false); normalMap.anisotropy = 16;
  const roughnessMap = toTex(cr, false);
  return { normalMap, roughnessMap };
}

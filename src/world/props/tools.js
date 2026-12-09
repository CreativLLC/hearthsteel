// Smithing hand tools, added into a kit at the current transform.
// Conventions: each tool's origin is where it hangs or stands; see each function.
import * as THREE from 'three';
import { bb, lathe, tube, rivet } from './shapes.js';

const HANDLE = (len, r0 = 0.014, r1 = 0.017) => lathe([
  [0.001, 0], [r1 * 0.9, 0.002], [r1, 0.02], [r1 * 0.97, len * 0.3], [r0, len * 0.75], [r0 * 0.92, len - 0.01], [r0 * 0.6, len],
], 10);

// Hammer, handle bottom at origin, handle along +Y, head on top (striking faces along X).
// kind: 'cross' | 'ball' | 'sledge' | 'rounding'
export function hammer(k, { kind = 'cross', len = null } = {}, m) {
  const L = len ?? (kind === 'sledge' ? 0.78 : 0.36);
  const hr = kind === 'sledge' ? 0.021 : 0.014;
  k.add(HANDLE(L, hr, hr * 1.2), m.wood);
  const hy = L - 0.015;
  if (kind === 'sledge') {
    k.add(bb(0.2, 0.07, 0.07, { r: 0.01, seg: 2 }), m.iron, { pos: [0, hy, 0] });
    k.add(bb(0.03, 0.08, 0.08, { r: 0.008 }), m.iron, { pos: [0.1, hy, 0] });
    k.add(bb(0.03, 0.08, 0.08, { r: 0.008 }), m.iron, { pos: [-0.1, hy, 0] });
  } else if (kind === 'ball') {
    k.add(bb(0.075, 0.032, 0.032, { r: 0.006 }), m.iron, { pos: [0.015, hy, 0] });
    k.add(new THREE.CylinderGeometry(0.019, 0.017, 0.03, 12).rotateZ(Math.PI / 2), m.iron, { pos: [0.065, hy, 0] });
    k.add(new THREE.SphereGeometry(0.02, 12, 8), m.iron, { pos: [-0.04, hy, 0] });
  } else {
    // cross peen: square face one side, wedge peen the other
    k.add(bb(0.07, 0.038, 0.038, { r: 0.006 }), m.iron, { pos: [0.02, hy, 0] });
    k.add(bb(0.02, 0.044, 0.044, { r: 0.005 }), m.iron, { pos: [0.06, hy, 0] });
    const peen = bb(0.06, 0.036, 0.036, { r: 0.004, deform: (p) => { const t = Math.max(0, -p.x / 0.03); p.z *= 1 - 0.75 * t; } });
    k.add(peen, m.iron, { pos: [-0.04, hy, 0] });
  }
}

// Tongs hanging: pivot rivet at origin, reins up (+Y, length ~0.42), jaws down (-Y).
// jaw: 'flat' | 'wolf' | 'bolt'
export function tongs(k, { jaw = 'flat', open = 0.02 } = {}, m) {
  const r = 0.0065;
  for (const s of [-1, 1]) {
    k.add(tube([[s * 0.006, 0.005, 0], [s * (0.012 + open * 0.3), 0.15, 0.002], [s * (0.016 + open * 0.5), 0.33, 0], [s * 0.012, 0.42, -0.004]], r, 16, 6), m.iron);
    if (jaw === 'flat') k.add(tube([[s * 0.006, 0.0, 0], [s * 0.012, -0.05, 0.004], [s * 0.004, -0.11, 0.006]], r * 1.25, 10, 6), m.iron);
    else if (jaw === 'wolf') k.add(tube([[s * 0.006, 0, 0], [s * 0.03, -0.045, 0], [s * 0.018, -0.09, 0], [s * 0.004, -0.12, 0.002]], r * 1.15, 12, 6), m.iron);
    else k.add(tube([[s * 0.006, 0, 0], [s * 0.04, -0.04, 0], [s * 0.035, -0.08, 0], [s * 0.012, -0.1, 0.002]], r * 1.3, 12, 6), m.iron);
  }
  k.add(new THREE.CylinderGeometry(0.014, 0.014, 0.024, 10).rotateX(Math.PI / 2), m.iron);
  k.add(rivet(0.007), m.iron, { pos: [0, 0, 0.012], rot: [Math.PI / 2, 0, 0] });
}

// File: tang end at origin, blade along +Y.
export function file(k, { len = 0.3 } = {}, m) {
  k.add(HANDLE(0.1, 0.012, 0.014), m.wood);
  k.add(bb(0.026, len - 0.1, 0.006, { r: 0.002, deform: (p) => { const t = (p.y + (len - 0.1) / 2) / (len - 0.1); p.x *= 1 - 0.45 * t * t; } }), m.iron, { pos: [0, 0.1 + (len - 0.1) / 2, 0] });
}

// Chisel / punch: bottom tip at origin, along +Y. kind: 'chisel' | 'punch' | 'set'
export function chisel(k, { kind = 'chisel', len = 0.2 } = {}, m) {
  const body = new THREE.CylinderGeometry(0.011, 0.012, len - 0.04, 8);
  k.add(body, m.iron, { pos: [0, 0.04 + (len - 0.04) / 2, 0] });
  k.add(new THREE.CylinderGeometry(0.013, 0.012, 0.012, 8), m.iron, { pos: [0, len - 0.004, 0] }); // mushroomed head
  if (kind === 'chisel') k.add(bb(0.026, 0.04, 0.012, { r: 0.002, deform: (p) => { const t = 1 - (p.y + 0.02) / 0.04; p.z *= 1 - 0.85 * t; p.x *= 1 + 0.1 * t; } }), m.iron, { pos: [0, 0.02, 0] });
  else if (kind === 'punch') k.add(new THREE.CylinderGeometry(0.011, 0.003, 0.04, 8), m.iron, { pos: [0, 0.02, 0] });
  else k.add(new THREE.CylinderGeometry(0.011, 0.016, 0.04, 8), m.iron, { pos: [0, 0.02, 0] });
}

// Poker: bottom tip at origin, standing along +Y (len), ring handle on top.
export function poker(k, { len = 1.0 } = {}, m) {
  k.add(tube([[0.05, 0.0, 0], [0.02, 0.04, 0], [0, 0.09, 0], [0, len - 0.06, 0]], 0.008, 14, 6), m.iron);
  k.add(new THREE.TorusGeometry(0.04, 0.008, 6, 16), m.iron, { pos: [0, len - 0.02, 0] });
}

// Coal shovel: blade on the floor at origin, handle along +Y.
export function shovel(k, { len = 0.95 } = {}, m) {
  k.add(bb(0.16, 0.2, 0.008, { r: 0.003, deform: (p) => { p.z += Math.pow(Math.abs(p.x) / 0.08, 3) * 0.035; } }), m.iron, { pos: [0, 0.1, 0] });
  k.add(tube([[0, 0.18, 0.004], [0, 0.3, 0.008], [0, len - 0.12, 0.01]], 0.009, 8, 6), m.iron);
  k.add(HANDLE(0.14, 0.014, 0.016), m.wood, { pos: [0, len - 0.14, 0.01] });
}

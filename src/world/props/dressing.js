// Set-dressing props added into a kit at the current transform. Origin = on the floor, centred.
// m = { wood, woodLight, iron, ironDark, rope, burlap, straw, coal, pottery, ... } (see stations).
import * as THREE from 'three';
import { hewnBeam } from '../arch/shapes.js';
import { bb, lathe, hoop, rivet, rock, tube, noise3 } from './shapes.js';

// Barrel profile radius at height fraction t (0..1): bulged middle.
const bulge = (R, t) => R * (0.86 + 0.14 * Math.sin(Math.PI * t));

// Staved barrel: radius R (belly), height H. n staves with small gaps and offsets.
export function barrel(k, { R = 0.27, H = 0.8, n = 16, rng, lid = true, hoops = 4 } = {}, m) {
  const gap = 0.012;
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * Math.PI * 2, len = (Math.PI * 2) / n - gap;
    const dr = (rng() - 0.5) * 0.006, dy = (rng() - 0.5) * 0.008;
    const prof = [];
    for (let j = 0; j <= 8; j++) { const t = j / 8; prof.push([bulge(R, t) + dr, t * H + dy]); }
    const th = 0.022;
    const loop = [...prof, [prof[8][0] - th, H + dy], ...[...prof].reverse().map(([r, y]) => [r - th, y]), [prof[0][0], dy]];
    k.add(lathe(loop, 3, { phi: t0, len }), m.wood);
  }
  if (lid) k.add(new THREE.CylinderGeometry(bulge(R, 0.98) - 0.02, bulge(R, 0.98) - 0.02, 0.02, 24), m.woodLight ?? m.wood, { pos: [0, H - 0.035, 0] });
  const hs = hoops === 4 ? [0.07, 0.25, 0.75, 0.93] : [0.12, 0.88];
  for (const t of hs) k.add(hoop(bulge(R, t) + 0.002, 0.035, 0.005, 32), m.ironDark, { pos: [0, t * H, 0] });
}

// Bucket: tapered staves, two hoops, iron bail handle.
export function bucket(k, { R = 0.15, H = 0.3, rng, water = null } = {}, m) {
  const n = 12, gap = 0.01;
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * Math.PI * 2, len = (Math.PI * 2) / n - gap, th = 0.015;
    const dy = (rng() - 0.5) * 0.01;
    const loop = [[R * 0.82, 0], [R, H + dy], [R - th, H + dy], [R * 0.82 - th, 0.02]];
    k.add(lathe(loop, 2, { phi: t0, len }), m.wood);
  }
  k.add(new THREE.CylinderGeometry(R * 0.82 - 0.01, R * 0.82 - 0.01, 0.02, 16), m.wood, { pos: [0, 0.02, 0] });
  for (const t of [0.15, 0.8]) k.add(hoop(R * (0.82 + 0.18 * t) + 0.002, 0.025, 0.004, 24), m.ironDark, { pos: [0, t * H, 0] });
  if (water) k.add(new THREE.CircleGeometry(R * 0.96, 20).rotateX(-Math.PI / 2), water, { pos: [0, H * 0.8, 0] });
  const pts = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; pts.push([Math.cos(a) * R, H + Math.sin(a) * R * 0.9, 0]); }
  k.add(tube(pts, 0.005, 16, 5), m.iron, { rot: [0, 0, 0] });
}

// Wooden crate: frame + slats.
export function crate(k, { w = 0.55, h = 0.45, d = 0.45, rng } = {}, m) {
  const t = 0.022;
  k.add(bb(w - 0.04, h - 0.04, d - 0.04, { r: 0.005 }), m.dark ?? m.wood, { pos: [0, h / 2, 0] });
  const slats = 3;
  for (const s of [-1, 1]) for (let i = 0; i < slats; i++) {
    const sh = (h - 0.02) / slats - 0.012;
    k.add(bb(w - 0.08, sh, t, { r: 0.004, grain: 'x' }), m.woodLight ?? m.wood, { pos: [(rng() - 0.5) * 0.005, 0.01 + sh / 2 + i * (sh + 0.012), s * (d / 2 - t / 2)] });
    k.add(bb(t, sh, d - 0.08, { r: 0.004, grain: 'z' }), m.woodLight ?? m.wood, { pos: [s * (w / 2 - t / 2), 0.01 + sh / 2 + i * (sh + 0.012), 0] });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(bb(0.05, h, 0.05, { r: 0.006 }), m.wood, { pos: [sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02)] });
  for (let i = 0; i < 4; i++) k.add(bb((w - 0.02) / 4 - 0.01, 0.022, d - 0.02, { r: 0.004, grain: 'z' }), m.woodLight ?? m.wood, { pos: [-w / 2 + 0.01 + (i + 0.5) * ((w - 0.02) / 4), h + 0.011, 0] });
}

// Sack: lumpy filled burlap with a tied neck. Origin on the floor.
export function sack(k, { s = 1, rng, open = false } = {}, m) {
  const g = new THREE.SphereGeometry(0.22, 18, 14);
  const P = g.attributes.position; const seed = rng() * 50;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const ty = (y + 0.22) / 0.44;
    const pinch = ty > 0.78 ? 1 - (ty - 0.78) * 2.6 : 1;
    const flat = y < -0.12 ? 0.6 : 1;
    x *= 0.95 * pinch * (1 + 0.15 * (1 - ty)); z *= 0.8 * pinch * (1 + 0.15 * (1 - ty)); y = y < -0.12 ? -0.12 - (y + 0.12) * 0.25 : y * 1.55;
    const n = noise3(x * 9 + seed, y * 9, z * 9) * 0.02 * flat;
    P.setXYZ(i, x * (1 + n * 4), y, z * (1 + n * 4));
  }
  g.computeVertexNormals();
  k.add(g, m.burlap, { pos: [0, 0.15 * s, 0], scale: s });
  if (open) k.add(rock(0.09 * s, rng, { detail: 1 }), m.coal, { pos: [0, 0.45 * s, 0] });
  else {
    k.add(new THREE.TorusGeometry(0.035 * s, 0.01 * s, 5, 12).rotateX(Math.PI / 2), m.rope, { pos: [0, 0.46 * s, 0] });
    k.add(new THREE.ConeGeometry(0.06 * s, 0.1 * s, 8), m.burlap, { pos: [0, 0.52 * s, 0], rot: [0, 0, 0.3] });
  }
}

// Heap of lumps (coal / charcoal) on the floor.
export function heap(k, { r = 0.5, h = 0.3, n = 60, lump = 0.05, rng } = {}, mat) {
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * r;
    const y = Math.max(0, (1 - (d / r) ** 2)) * h * (0.6 + rng() * 0.4);
    k.add(rock(lump * (0.6 + rng() * 0.8), rng, { detail: 0 }), mat, { pos: [Math.cos(a) * d, y + lump * 0.4, Math.sin(a) * d], rot: [rng() * 6, rng() * 6, rng() * 6] });
  }
}

// Firewood stack along X: rows of split logs.
export function woodStack(k, { len = 1.0, rows = 4, depth = 0.45, rng } = {}, m) {
  const r = 0.06;
  for (let row = 0; row < rows; row++) {
    const nLogs = Math.floor(len / (r * 2.05)) - (row % 2);
    for (let i = 0; i < nLogs; i++) {
      const x = -len / 2 + r + (row % 2) * r + i * r * 2.05;
      const rr = r * (0.8 + rng() * 0.3);
      const log = new THREE.CylinderGeometry(rr, rr * 1.04, depth * (0.9 + rng() * 0.2), 7, 1);
      log.rotateY(rng() * 3);
      k.add(log, m.bark, { pos: [x + (rng() - 0.5) * 0.01, rr + row * r * 1.75, (rng() - 0.5) * 0.04], rot: [Math.PI / 2, 0, 0] });
      k.add(new THREE.CircleGeometry(rr * 0.92, 7), m.end, { pos: [x, rr + row * r * 1.75, depth / 2 + 0.003], rot: [0, 0, rng()] });
    }
  }
}

// Three-legged stool. Top at ~0.45.
export function stool(k, { rng } = {}, m) {
  k.add(lathe([[0.17, 0], [0.18, 0.01], [0.18, 0.04], [0.16, 0.05], [0.001, 0.052]], 20), m.wood, { pos: [0, 0.42, 0] });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.3;
    k.add(new THREE.CylinderGeometry(0.018, 0.022, 0.46, 7), m.wood, { pos: [Math.cos(a) * 0.12, 0.215, Math.sin(a) * 0.12], rot: [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25] });
  }
}

// Broom leaning: bottom at origin, handle up +Y (tilt it with k.at).
export function broom(k, { rng } = {}, m) {
  k.add(new THREE.CylinderGeometry(0.014, 0.016, 1.25, 7), m.wood, { pos: [0, 0.8, 0] });
  const head = lathe([[0.1, 0], [0.11, 0.05], [0.07, 0.2], [0.03, 0.27], [0.016, 0.3]], 12);
  head.scale(1, 1, 0.45);
  k.add(head, m.straw, { pos: [0, 0, 0] });
  k.add(hoop(0.038, 0.02, 0.006, 10), m.rope, { pos: [0, 0.22, 0], scale: [1, 1, 0.6] });
}

export function horseshoe(k, {} = {}, m) {
  const g = new THREE.TorusGeometry(0.055, 0.009, 5, 14, Math.PI * 1.45);
  g.rotateZ(-Math.PI * 0.225 + Math.PI);
  g.scale(1, 1.1, 1.6);
  k.add(g, m.ironDark);
}

// Jug and mug (pottery / wood).
export function jug(k, {} = {}, m) {
  k.add(lathe([[0.001, 0], [0.06, 0.002], [0.085, 0.06], [0.08, 0.14], [0.045, 0.2], [0.04, 0.24], [0.048, 0.26], [0.04, 0.262]], 16), m.pottery);
  k.add(new THREE.TorusGeometry(0.045, 0.01, 5, 10, Math.PI), m.pottery, { pos: [0.07, 0.17, 0], rot: [0, 0, -Math.PI / 2] });
}
export function mug(k, {} = {}, m) {
  k.add(lathe([[0.001, 0], [0.04, 0.001], [0.042, 0.09], [0.036, 0.095], [0.035, 0.01]], 14), m.wood);
  k.add(hoop(0.043, 0.012, 0.003, 14), m.ironDark, { pos: [0, 0.07, 0] });
  k.add(new THREE.TorusGeometry(0.028, 0.008, 5, 10, Math.PI), m.wood, { pos: [0.042, 0.05, 0], rot: [0, 0, -Math.PI / 2] });
}

// Small oil cask lying on a cradle. Origin on the floor.
export function cask(k, { rng } = {}, m) {
  k.at({ pos: [0, 0.17, -0.18], rot: [Math.PI / 2, 0, 0] }, (kk) => barrel(kk, { R: 0.15, H: 0.36, n: 12, rng, hoops: 2 }, m));
  for (const z of [-0.11, 0.11]) k.add(bb(0.3, 0.06, 0.05, { r: 0.008, grain: 'x', deform: (p) => { if (p.y > 0 && Math.abs(p.x) < 0.11) p.y -= 0.03 * (1 - (p.x / 0.11) ** 2); } }), m.wood, { pos: [0, 0.03, z] });
  k.add(new THREE.CylinderGeometry(0.018, 0.02, 0.04, 8).rotateX(Math.PI / 2), m.wood, { pos: [0, 0.26, 0.17] });
}

export { hewnBeam, rivet };

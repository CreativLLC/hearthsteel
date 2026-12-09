// Simple, well-shaped longsword: diamond-section tapered blade with a fuller, crossguard, wrapped grip,
// pommel. Origin = centre of the crossguard; blade along -Y (point down), grip along +Y.
import * as THREE from 'three';
import { kit, bb, lathe } from './shapes.js';

export function swordParts(k, { blade = 0.82, width = 0.05, guard = 0.2, grip = 0.17, style = 0 } = {}, m) {
  // blade: bevel box with diamond section + taper to the point + a shallow fuller
  const geo = bb(width, blade, 0.012, { r: 0.002, step: 0.012, smooth: true, deform: (p) => {
    const t = (blade / 2 - p.y) / blade;           // 0 at guard, 1 at point
    const taper = t < 0.82 ? 1 - 0.25 * t : (1 - 0.25 * 0.82) * Math.max(0.02, (1 - t) / 0.18);
    p.x *= taper;
    const edge = Math.abs(p.x) / (width / 2 * taper + 1e-5);
    p.z *= Math.max(0.12, 1 - edge * 0.85);       // thin toward the edges (diamond)
    if (t < 0.68 && edge < 0.2) p.z *= 0.45 + 0.55 * Math.pow(edge / 0.2, 2); // fuller groove
  } });
  // uv = (edge 0..1 across, t 0..1 along) for the blade material (edge line, fuller); kept as is (bb tags uv)
  { const P = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const t = Math.min(1, Math.max(0, (blade / 2 - P.getY(i)) / blade));
      const taper = t < 0.82 ? 1 - 0.25 * t : (1 - 0.25 * 0.82) * Math.max(0.02, (1 - t) / 0.18);
      uv.setXY(i, Math.min(1, Math.abs(P.getX(i)) / (width / 2 * taper + 1e-5)), t);
    } }
  k.add(geo, m.blade, { pos: [0, -blade / 2 - 0.012, 0] });
  // crossguard
  const gq = style === 1 ? 0.35 : 0.0;
  k.add(bb(guard, 0.024, 0.03, { r: 0.008, step: 0.02, deform: (p) => { const t = Math.abs(p.x) / (guard / 2); p.y += t * t * 0.02 * (style === 1 ? -1 : 1) + gq * 0; p.z *= 1 - 0.25 * t; } }), m.guard);
  k.add(bb(0.036, 0.036, 0.038, { r: 0.01 }), m.guard, { pos: [0, 0, 0] });
  // grip: core + leather wraps
  k.add(new THREE.CylinderGeometry(0.0145, 0.016, grip, 8), m.grip, { pos: [0, 0.012 + grip / 2, 0] });
  for (let i = 0; i < 7; i++) k.add(new THREE.TorusGeometry(0.0155, 0.0032, 4, 10).rotateX(Math.PI / 2), m.grip, { pos: [0, 0.03 + i * (grip - 0.03) / 7, 0], rot: [0.15, 0, 0] });
  // pommel
  if (style === 2) k.add(new THREE.SphereGeometry(0.026, 12, 8).scale(1, 1.15, 1), m.guard, { pos: [0, grip + 0.035, 0] });
  else k.add(lathe([[0.001, -0.014], [0.026, -0.014], [0.033, -0.004], [0.033, 0.004], [0.026, 0.014], [0.001, 0.014]], 14).rotateX(Math.PI / 2), m.guard, { pos: [0, grip + 0.03, 0] });
}

export function buildSword(opts, m, name = 'sword') {
  const k = kit();
  swordParts(k, opts, m);
  return k.build(name);
}

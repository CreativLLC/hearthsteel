// Anvil: London-pattern anvil (SDF mesh) on a banded end-grain oak stump, centre of the room.
// Anchors (world): face (strike point, centre of the face), horn tip, hardy hole, pritchel hole.
import * as THREE from 'three';
import { kit, lathe, hoop, rivet, tube, noise3, mat4 } from '../props/shapes.js';
import { initPropMaterials, pm } from '../props/prop-materials.js';
import { buildAnvilGeometry, ANVIL } from '../props/anvil-model.js';
import { anvilSteel } from '../props/anvil-steel.js';

const S = 1.2;                       // chunky, slightly exaggerated anvil

// Worn forged band iron: dark, but the top edges and rivet heads catch the fire as bright worn
// steel so the bands read from across the room.
let _band = null;
function bandIron() {
  if (_band) return _band;
  const m = new THREE.MeshStandardMaterial({ color: 0x4a4540, metalness: 0.75, roughness: 0.5, name: 'stump-band' });
  m.envMapIntensity = 0.7;
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 wn = inverseTransformDirection(normal, viewMatrix);
  float edge = smoothstep(0.35, 0.9, wn.y);                    // upper edges of the bands, rivet tops
  float ndv = max(dot(normal, normalize(vViewPosition)), 0.0);
  totalEmissiveRadiance += vec3(1.0, 0.5, 0.2) * (edge * 0.09 + pow(max(0.0, 1.0 - ndv), 3.0) * 0.03) + diffuseColor.rgb * vec3(0.14, 0.08, 0.05); }`);
  };
  m.customProgramCacheKey = () => 'stump-band';
  return (_band = m);
}
const STUMP_H = 0.865 - 0.32 * S;    // keeps the face at 0.865

function stumpRadius(a, y, r) {
  return r * (1 + noise3(Math.cos(a) * 2.2, y * 3.5, Math.sin(a) * 2.2) * 0.045 + noise3(Math.cos(a) * 7, y, Math.sin(a) * 7) * 0.012);
}
function wobbleRadial(g) {
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    const r = Math.hypot(x, z); if (r < 1e-4) continue;
    const a = Math.atan2(z, x);
    const k = stumpRadius(a, y, 1);
    P.setXYZ(i, x * k, y, z * k);
  }
  g.computeVertexNormals();
  return g;
}

export default {
  id: 'anvil',
  label: 'Anvil',
  pos: [0.3, -0.1],
  labelY: 1.2,
  labelAt: [0.27, 1.2, -0.1],         // just above the anvil body (the stump is offset under it)
  useRadius: 1.4,
  view: { pos: [0.3, 1.55, 0.65], target: [0.3, 0.85, -0.25], fov: 58 },
  anchors: {},
  build({ mats }) {
    initPropMaterials();
    const g = new THREE.Group(); g.name = 'anvil';
    const k = kit();
    // Stump: a heavy hewn oak block (a touch wider at the foot) held by three forged iron bands.
    const side = wobbleRadial(lathe([[0.392, 0], [0.386, 0.03], [0.372, 0.16], [0.36, STUMP_H - 0.09], [0.354, STUMP_H - 0.025], [0.338, STUMP_H]], 44));
    k.add(side, pm.bark);
    const top = new THREE.CircleGeometry(0.341, 44); top.rotateX(-Math.PI / 2); top.translate(0, STUMP_H - 0.002, 0);
    wobbleRadial(top);
    const tp = top.attributes.position; // slight dish + checks
    for (let i = 0; i < tp.count; i++) tp.setY(i, tp.getY(i) + noise3(tp.getX(i) * 9, 1, tp.getZ(i) * 9) * 0.003);
    top.computeVertexNormals();
    k.add(top, pm.endgrain);
    const band = bandIron();
    for (const [y, R, h] of [[0.075, 0.384, 0.062], [STUMP_H * 0.5, 0.368, 0.05], [STUMP_H - 0.07, 0.358, 0.062]]) {
      k.add(hoop(R, h, 0.011, 56), band, { pos: [0, y, 0] });
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + y * 3;
        k.add(rivet(0.0105), band, { pos: [Math.cos(a) * (R + 0.011), y, Math.sin(a) * (R + 0.011)], rot: [0, -a, -Math.PI / 2] });
      }
    }
    // Anvil sits on the stump; staples bent over the feet.
    const ax = 0.065 * S; // shift so the anvil is centred on the stump (body centre ~x 0.03)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const fx = -ax + (0.03 + sx * 0.165) * S, fz = sz * 0.12 * S;
      k.add(tube([[fx, STUMP_H - 0.02, fz + sz * 0.035], [fx, STUMP_H + 0.03, fz + sz * 0.03], [fx, STUMP_H + 0.045, fz + sz * 0.005]], 0.006, 8, 5), bandIron());
    }
    g.add(k.build('anvil-stump'));

    const anvil = new THREE.Mesh(buildAnvilGeometry(), anvilSteel());
    anvil.name = 'anvil-body';
    anvil.castShadow = anvil.receiveShadow = true;
    anvil.renderOrder = -5;   // foreground occluder in the anvil views: early depth
    anvil.position.set(-ax, STUMP_H, 0); anvil.scale.setScalar(S);
    g.add(anvil);

    g.position.set(this.pos[0], 0, this.pos[1]);
    const wx = this.pos[0] - ax, wz = this.pos[1], fy = STUMP_H + ANVIL.faceY * S;
    Object.assign(this.anchors, {
      face: [wx + 0.11 * S, fy, wz],                 // strike point (centre of the face)
      faceTop: fy,
      faceSpan: [wx + ANVIL.faceX[0] * S, wx + ANVIL.faceX[1] * S],
      hornTip: [wx + ANVIL.hornTipX * S, STUMP_H + 0.27 * S, wz],
      hardy: [wx + ANVIL.hardyX * S, fy, wz],
      pritchel: [wx + ANVIL.pritchelX * S, fy, wz],
    });
    g.userData.anchors = this.anchors;
    return g;
  },
};

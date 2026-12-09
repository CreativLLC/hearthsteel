// Shared materials, by name. Stations, props and room parts use mats.<name>; never create
// one-off materials for common surfaces.
// Textures: the generated PBR sets in public/textures (manifest.json). UVs are expected in METERS
// (arch/shapes.js helpers do that); repeat = 1 / worldSize, so the texture tiles at its real size.
// Shader patch (arch/surface.js): anti-tiling, macro variation, soot near the forge, floor edge grime.
import * as THREE from 'three';
import { assets } from '../core/assets.js';
import { patchSurface } from './arch/surface.js';
import manifest from '../../public/textures/manifest.json';

const std = (o) => new THREE.MeshStandardMaterial(o);

export const mats = {};
export const texSets = {};

// Load one PBR set: { map, normalMap, roughnessMap } sharing one repeat (1 / worldSize).
// Per-set scale overrides (texture world size in meters) where the manifest size reads wrong.
const WORLD_SIZE = { flagstone: 3.6 };
export function texSet(name) {
  if (texSets[name]) return texSets[name];
  const m = manifest[name];
  const rep = 1 / (WORLD_SIZE[name] ?? m.worldSize);
  const base = import.meta.env.BASE_URL;
  const map = assets.texture(base + m.albedo, { srgb: true, repeat: [rep, rep], anisotropy: 16 });
  const normalMap = assets.texture(base + m.normal, { srgb: false, repeat: [rep, rep], anisotropy: 16 });
  const roughnessMap = assets.texture(base + m.rough, { srgb: false, repeat: [rep, rep], anisotropy: 8 });
  return (texSets[name] = { map, normalMap, roughnessMap, worldSize: m.worldSize });
}

function pbr(set, { normal = 1, rough = 1, color = 0xffffff, metal = 0, ...rest } = {}) {
  const t = texSet(set);
  return std({
    map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap,
    normalScale: new THREE.Vector2(normal, normal), roughness: rough, metalness: metal,
    color, ...rest,
  });
}

export function initMaterials() {
  Object.assign(mats, {
    // Stone and timber sets are tex-process "struct" sets: height from the joints, AO baked into the
    // albedo, rough map = R stone id / G roughness / B height (heightB). Roughness is baked with
    // meaning (joints dusty, tops smoother), so the remap stays near 1:1 and sets each class's response.
    stoneWall: patchSurface(pbr('block_wall', { normal: 1.3, color: 0xae9484 }),
      { macro: 0.22, soot: 0.6, heightB: true, rough: [0.08, 1.0, 1.0] }),
    stoneFloor: floorMaterial(),
    cobbleGeo: stoneGeoMaterial('floor'),
    wallBlockGeo: stoneGeoMaterial('wall'),
    // dark dirt / mortar between the real-geometry stones (gaps read dark by occlusion and colour)
    grout: patchSurface(std({ color: 0x241a14, roughness: 1 }), { macro: 0.35, macroScale: 1.2 }),
    // round 7: lighter sandy lime mortar (thin recessed joints read as mortar, not a black void)
    mortar: patchSurface(std({ color: 0x48413b, roughness: 1 }), { macro: 0.35, macroScale: 1.6, soot: 0.6 }),
    stoneForge: patchSurface(pbr('block_wall', { normal: 1.45, color: 0xa48c7c }),
      { macro: 0.2, soot: 0.85, heightB: true, rough: [0.08, 1.0, 1.0] }),
    stoneTrim: patchSurface(pbr('block_wall', { normal: 0.9, color: 0xb69c8a }),
      { noTile: false, macro: 0.25, soot: 0.5, heightB: true, rough: [0.05, 1.0, 1.0] }),
    forgeBrick: patchSurface(pbr('forge_brick', { normal: 1.0 }), { noTile: true, macro: 0.2, soot: 0.8, heightB: true, rough: [0.05, 1.0, 1.0] }),
    // timber: matte, long grain, lighter worn edges come from worn(); iron straps glint
    timber: patchSurface(pbr('beam', { normal: 1.0, color: 0xa88a72 }),
      { macro: 0.25, macroScale: 0.8, soot: 0.55, rough: [0.1, 1.0, 1.0] }),
    plank: patchSurface(pbr('planks', { normal: 1.0, color: 0xe2cdb8 }),
      { noTile: true, macro: 0.2, soot: 0.4, rough: [0.05, 1.0, 1.0] }),
    roofDeck: patchSurface(pbr('planks', { normal: 1.0, color: 0xa88a72 }),
      { noTile: true, macro: 0.3, soot: 0.8, rough: [0.15, 1.0, 1.0] }),
    workbench: patchSurface(pbr('workbench', { normal: 1.0 }), { macro: 0.18, soot: 0.3, rough: [0.0, 1.0, 1.0] }),
    stump: patchSurface(pbr('beam', { normal: 1.0, color: 0xa89890 }), { macro: 0.2, soot: 0.3, rough: [0.1, 1.0, 1.0] }),
    // iron / steel: dark with sharp bright speculars
    iron: patchSurface(pbr('iron', { normal: 0.6, metal: 0.92, color: 0xa09a96, envMapIntensity: 1.8 }), { rough: [0.2, 0.52, 1.0], macro: 0.15 }),
    ironDark: patchSurface(pbr('iron', { normal: 0.6, metal: 0.9, color: 0x5e5854, envMapIntensity: 1.6 }), { rough: [0.26, 0.58, 1.0] }),
    // leather: soft broad sheen
    leather: patchSurface(pbr('leather', { normal: 0.8 }), { rough: [0.38, 0.62, 1.0] }),
    parchment: patchSurface(pbr('parchment', { normal: 0.6 }), { rough: [0.8, 0.95, 1.0] }),
    water: std({ color: 0x0a1418, roughness: 0.06, metalness: 0.0 }),
    straw: std({ color: 0x9c7c40, roughness: 0.95 }),
    snow: patchSurface(pbr('snow', { normal: 1.0, color: 0x7c90c8 }),
      { noTile: true, macro: 0.08, macroScale: 0.2, rough: [0.45, 0.85, 1.0], skyAmb: [0.010, 0.016, 0.034] }),
    grindstone: patchSurface(pbr('stone_wall', { normal: 0.6, color: 0xb4aa98 }), { macro: 0.2, rough: [0.8, 0.98, 1.0] }),
    coal: std({ color: 0x111010, roughness: 0.9, emissive: new THREE.Color(1.0, 0.22, 0.03), emissiveIntensity: 1.2 }),
    coalHot: std({ color: 0x1a1210, roughness: 0.9, emissive: new THREE.Color(1.0, 0.3, 0.05), emissiveIntensity: 2.6 }),
    outsideDark: std({ color: 0x0c1220, roughness: 1 }),
    // Outside timber (fence): same wood, lit by the night sky.
    timberOut: patchSurface(pbr('beam', { normal: 1.2, color: 0x8a7a70 }), { macro: 0.25, skyAmb: [0.006, 0.009, 0.02] }),
    glassGlow: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.24, 0.03).multiplyScalar(1.7) }),
  });
  for (const [k, m] of Object.entries(mats)) if (m.isMaterial) m.name = k;
  return mats;
}

// Floor: generated small worn flagstones (cobble_floor, ~0.3 m stones, tile 1.9 m, thin grout). Matte with a soft
// satin sheen on the stone tops near the fire (sheen); the joints are dark and dusty-rough.
function floorMaterial() {
  const m = pbr('cobble_floor', { normal: 0.85, color: 0x6c5a54, envMapIntensity: 0.9 });
  return patchSurface(m, { macro: 0.4, macroScale: 0.35, soot: 0.3, edge: 0.8, heightB: true, sheen: 0.12, rough: [0.42, 1.0, 1.0] });
}

// Real-geometry stones (arch/stones.js): per-vertex tint (color) x the luminance of a joint-free
// stone detail map (sandstone, projected in meters with a per-stone offset), plus aStone =
// (top roughness, ring 0 base .. 1 crown). kind 'floor': dusty dark gaps, worn lighter bevels, ash
// near the forge, satin tops that take wet-looking fire glints; kind 'wall': matte, soot from patchSurface.
function stoneGeoMaterial(kind) {
  const m = pbr('sandstone', { normal: kind === 'floor' ? 1.1 : 1.6, vertexColors: true, envMapIntensity: kind === 'floor' ? 0.5 : 0.3 });
  const o = kind === 'floor' ? { macro: 0.3, macroScale: 0.5, soot: 0.3 } : { macro: 0.22, soot: 0.8 };
  patchSurface(m, o);
  const inner = m.onBeforeCompile;
  m.customProgramCacheKey = () => 'stoneGeo:' + kind + JSON.stringify(o);
  m.onBeforeCompile = (sh, r) => {
    inner(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aStone;\nvarying vec2 vStone;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStone = aStone;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vStone;')
      .replace('#include <color_fragment>', `
        { float hsL = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
          diffuseColor.rgb = vec3(clamp(hsL / 0.42, 0.35, 1.7)); }
        #include <color_fragment>
        { float ring = vStone.y;
          float n2 = hsFbm(vHsW.xz * 5.1 + vHsW.y * 3.0);
          diffuseColor.rgb *= 0.5 + 0.95 * hsFbm(vHsW.xz * 7.3 + vHsW.zy * 4.1 + 1.7);
          ${kind === 'floor' ? `
          // worn lighter bevel band, dusty dark base where the stone meets the grout
          diffuseColor.rgb *= 1.0 + 0.22 * smoothstep(0.35, 0.7, ring) * (1.0 - smoothstep(0.85, 1.0, ring));
          vec3 dirt = vec3(0.05, 0.038, 0.03) * (0.7 + 0.6 * n2);
          diffuseColor.rgb = mix(diffuseColor.rgb, dirt, (1.0 - smoothstep(0.05, 0.5, ring)) * 0.85);
          float dF = length((vHsW.xz - uHsForge.xz) * vec2(0.8, 1.1));
          float ash = smoothstep(1.7, 0.5, dF) * smoothstep(0.35, 0.75, hsFbm(vHsW.xz * 2.3 + 2.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.09, 0.085, 0.08), ash * 0.6);
          // final tune: soot + scale dust round the anvil, broken by noise; the far floor falls off a little
          float dA = length(vHsW.xz - vec2(0.3, -0.1));
          float sootA = smoothstep(1.3, 0.3, dA) * smoothstep(0.3, 0.7, hsFbm(vHsW.xz * 3.1 + 6.0));
          diffuseColor.rgb *= 1.0 - 0.4 * sootA;
          diffuseColor.rgb *= mix(0.92, 0.68, smoothstep(2.0, 6.5, dF)) * (0.88 + 0.24 * hsFbm(vHsW.xz * 0.8 + 3.0));
          ` : `
          diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(0.0, 0.5, ring));
          // final tune: grime along the floor line, soot plumes above the wall lanterns (decor.js LANTERNS 0..5),
          // a faint neutral pull so no stone reads as a clean pastel
          diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(0.0, 0.6, vHsW.y + 0.2 * n2 - 0.1));
          { float lp = 0.0;
            vec3 LP[6]; LP[0] = vec3(-3.45, 2.2, -3.5); LP[1] = vec3(3.45, 2.25, -3.5); LP[2] = vec3(4.5, 2.25, -1.25);
            LP[3] = vec3(-4.5, 2.25, -0.5); LP[4] = vec3(-4.5, 2.1, 1.95); LP[5] = vec3(0.1, 2.2, 4.5);
            for (int i = 0; i < 6; i++) { vec3 d = vHsW - LP[i]; float h = max(length(d.xz) - 0.3, 0.0);
              lp += smoothstep(-0.1, 0.2, d.y) * exp(-max(d.y, 0.0) * 0.7) * exp(-(h / (0.22 + 0.12 * max(d.y, 0.0))) * (h / (0.22 + 0.12 * max(d.y, 0.0)))); }
            diffuseColor.rgb *= 1.0 - 0.55 * clamp(lp, 0.0, 1.0) * (0.6 + 0.4 * n2); }
          { float gl = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(gl) * vec3(1.08, 0.98, 0.9), 0.6); }
          `}
        }`)
      .replace('#include <lights_physical_fragment>', `
        { float ring = vStone.y;
          ${kind === 'floor' ? `
          float top = smoothstep(0.55, 0.95, ring);
          roughnessFactor = mix(0.95, vStone.x, top);
          float hsF = smoothstep(4.5, 1.0, length((vHsW.xz - uHsForge.xz) * vec2(0.8, 1.0)));
          roughnessFactor *= mix(1.0, 0.93, hsF * top);
          roughnessFactor = mix(roughnessFactor, 0.98, smoothstep(0.5, 0.8, hsFbm(vHsW.xz * 1.3 + 9.0)) * 0.6);
          // small worn, slightly glossy patches (foot traffic) instead of an even sheen
          roughnessFactor = mix(roughnessFactor, 0.48, smoothstep(0.68, 0.8, hsFbm(vHsW.xz * 2.4 + 5.0)) * top * 0.85);
          ` : `
          roughnessFactor = mix(1.0, vStone.x, smoothstep(0.4, 0.9, ring));
          `}
        }
        #include <lights_physical_fragment>`);
  };
  m.needsUpdate = true;
  return m;
}

// Swap maps later: setMaps('stoneWall', { map, normalMap, roughnessMap, repeat: [2,2] }).
export function setMaps(name, { repeat, ...maps }) {
  const m = mats[name];
  if (!m) return console.warn(`[materials] unknown material ${name}`);
  for (const [k, tex] of Object.entries(maps)) {
    if (repeat && tex?.repeat) tex.repeat.set(repeat[0], repeat[1]);
    m[k] = tex;
  }
  m.needsUpdate = true;
}

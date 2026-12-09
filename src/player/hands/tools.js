// Hand tools from code: a forging hammer (faceted hand-forged head, polished struck face, scale on
// the cheeks, worn hickory handle with grain, wedge) and blacksmith tongs (two reins, rivet boss,
// flat jaws; open/close). SDF meshes with baked wear/scale attributes and small custom shaders.
import * as THREE from 'three';
import manifest from '../../../public/textures/manifest.json';
import { assets } from '../../core/assets.js';
import { handLight } from './leather.js';
import { workGlow } from '../../world/fx/hotmetal.js';

const base = import.meta.env.BASE_URL;
const tx = (name, kind, srgb) => assets.texture(base + manifest[name][kind], { srgb, anisotropy: 8 });

// ---------- materials ----------
// Forged iron: triplanar iron texture; aWear (polish 0..1) makes bright smooth steel, aScale
// (0..1) makes dark blue-black flaky mill scale. Warm fill shared with the gloves.
// world: true adds world-space light from the hot blade (workGlow), a cold sky sheen on upward
// faces (window side) and the forge's orange on faces turned to the fire; darker gunmetal base.
export function makeIron({ name = 'tool-iron', tint = 0x8f8a86, texScale = 1 / 0.12, world = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: tint, metalness: 0.85, roughness: 0.6, name });
  const u = {
    uIronMap: { value: tx('iron', 'albedo', true) }, uIronRough: { value: tx('iron', 'rough', false) }, uTS: { value: texScale },
    uForgePos: { value: new THREE.Vector3(0.6, 1.0, -2.6) },
    ...handLight, uWarmPos: workGlow.uWarmPos, uWarmCol: workGlow.uWarmCol, uBladeA: workGlow.uBladeA, uBladeB: workGlow.uBladeB,
  };
  if (world) m.defines = { IRON_WORLD: 1 };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aWear; attribute float aScale; varying float vWear; varying float vScale; varying vec3 vRP; varying vec3 vRN; varying vec3 vIWP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vWear = aWear; vScale = aScale; vRP = position; vRN = normal;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vIWP = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uIronMap, uIronRough; uniform float uTS; uniform vec3 uFill, uFillDir, uRim, uFireDir, uFireCol, uCoolDir, uCoolCol;
uniform vec3 uWarmPos, uWarmCol, uBladeA, uBladeB, uForgePos;
varying float vWear; varying float vScale; varying vec3 vRP; varying vec3 vRN; varying vec3 vIWP;
float ih(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float in3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(ih(i),ih(i+vec3(1,0,0)),f.x), mix(ih(i+vec3(0,1,0)),ih(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(ih(i+vec3(0,0,1)),ih(i+vec3(1,0,1)),f.x), mix(ih(i+vec3(0,1,1)),ih(i+vec3(1,1,1)),f.x),f.y), f.z); }
vec4 itri(sampler2D t, vec3 p, vec3 n){ vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  return texture2D(t, p.yz * uTS) * w.x + texture2D(t, p.zx * uTS) * w.y + texture2D(t, p.xy * uTS) * w.z; }
vec3 iBump(vec3 sp, vec3 sn, vec2 dH, float fd){ vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dH.x * r1 + dH.y * r2); vec3 nb = abs(det) * sn - g; return dot(nb, nb) > 1e-20 ? normalize(nb) : sn; }
float iH; float iWear; float iScale;`)
      .replace('#include <map_fragment>', `
vec4 ia = itri(uIronMap, vRP, vRN);
float fl = in3(vRP * 420.0);
float flakes = smoothstep(0.45, 0.62, in3(vRP * 160.0) * 0.7 + fl * 0.3);
iScale = clamp(vScale * (0.55 + 0.6 * flakes), 0.0, 1.0);
iWear = clamp(vWear * (0.8 + 0.4 * in3(vRP * 90.0)), 0.0, 1.0);
iH = (dot(ia.rgb, vec3(0.33)) - 0.4) * 0.0003 * (1.0 - iWear) + flakes * vScale * 0.00025 - in3(vRP * 55.0) * iWear * 0.00012;
vec3 ic = vec3(0.085, 0.083, 0.088) * (0.6 + 0.8 * clamp(dot(ia.rgb, vec3(0.333)) / 0.12, 0.0, 1.0)) / max(diffuseColor.rgb, vec3(0.05));
ic = mix(ic, (vec3(0.022, 0.021, 0.024) + fl * 0.015) / max(diffuseColor.rgb, vec3(0.05)), iScale * 0.9);
ic = mix(ic, vec3(0.62, 0.61, 0.6) / max(diffuseColor.rgb, vec3(0.05)), smoothstep(0.25, 0.9, iWear) * 0.85);
#ifdef IRON_WORLD
ic = vec3(dot(ic * diffuseColor.rgb, vec3(0.333))) * mix(0.3, 0.95, smoothstep(0.25, 0.9, iWear)) * mix(vec3(0.9, 0.96, 1.08), vec3(1.0), iWear) / max(diffuseColor.rgb, vec3(0.05));   // neutral dark gunmetal (the texture is warm)
#endif
diffuseColor.rgb *= ic;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(mix(0.55 + itri(uIronRough, vRP, vRN).r * 0.35, 0.18, iWear) + iScale * 0.15, 0.12, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = mix(0.92, 0.35, iScale);
#ifdef IRON_WORLD
metalnessFactor = mix(0.82, 0.95, smoothstep(0.3, 0.9, iWear)) * (1.0 - 0.3 * iScale);
roughnessFactor = clamp(roughnessFactor + 0.06 * (1.0 - iWear), 0.12, 1.0);
#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = iBump(-vViewPosition, normal, vec2(dFdx(iH), dFdy(iH)), faceDirection);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 V = normalize(vViewPosition);
  float rim = pow(max(0.0, 1.0 - max(dot(normal, V), 0.0)), 3.0);
  totalEmissiveRadiance += diffuseColor.rgb * uFill * ((max(dot(normal, uFillDir), 0.0)) * (max(dot(normal, uFillDir), 0.0))) * 0.12 + uRim * rim * 0.3;
  // broad warm room/fire bounce so the head never goes to a flat black silhouette
#ifdef IRON_WORLD
  { vec3 wn = inverseTransformDirection(normal, viewMatrix);
    vec3 Vw = normalize(cameraPosition - vIWP);
    // the hot blade: closest point on its line lights faces turned to it (underside, struck face)
    vec3 ab = uBladeB - uBladeA; float tb = clamp(dot(vIWP - uBladeA, ab) / max(dot(ab, ab), 1e-5), 0.0, 1.0);
    vec3 bp = uBladeA + ab * tb; vec3 toB = bp - vIWP; float db = length(toB); vec3 lb = toB / max(db, 1e-4);
    vec3 toW = uWarmPos - vIWP; float dw = length(toW); vec3 lw = toW / max(dw, 1e-4);
    float fb = 1.0 / (1.0 + db * db * 70.0), fw = 1.0 / (1.0 + dw * dw * 30.0);
    float nb = max(dot(wn, lb), 0.0), nw = max(dot(wn, lw), 0.0);
    vec3 glow = uWarmCol * vec3(1.0, 0.5, 0.3);
    totalEmissiveRadiance += glow * (fb * nb * 2.2 + fw * nw * 1.0) * (diffuseColor.rgb * 2.0 + 0.015 + 0.12 * iWear);
    // the glowing bar is a big area light right under the head: wrapped, falls off over ~8 cm
    // of height, so the lower head, its chamfers and the struck face's rim go orange
    float hb = max(vIWP.y - bp.y, 0.0);
    float area = exp(-hb / 0.07) * exp(-((length(toB.xz) / 0.12) * (length(toB.xz) / 0.12)));
    float wrapB = clamp((dot(wn, lb) + 0.6) / 1.6, 0.0, 1.0);
    totalEmissiveRadiance += glow * area * wrapB * (diffuseColor.rgb * 3.0 + 0.04 + 0.35 * iWear) * 1.4;
    float sb = pow(max(dot(reflect(-Vw, wn), lb), 0.0), 18.0);
    totalEmissiveRadiance += glow * fb * sb * (0.15 + 0.6 * iWear);
    // cold window/sky sheen on the top faces, warm forge on the side that faces the fire
    totalEmissiveRadiance += vec3(0.045, 0.065, 0.11) * smoothstep(0.2, 0.95, wn.y) * (0.5 + 0.9 * iWear) * (1.0 - 0.5 * iScale);
    vec3 toF = normalize(uForgePos - vIWP);
    totalEmissiveRadiance += vec3(1.0, 0.36, 0.1) * ((max(dot(wn, toF), 0.0)) * (max(dot(wn, toF), 0.0))) * (diffuseColor.rgb * 0.9 + 0.03 + 0.12 * iWear);
    // warm sheen on the worn chamfer facets and arrises from the fire and the strike (grazing)
    float graze = ((1.0 - max(dot(wn, Vw), 0.0)) * (1.0 - max(dot(wn, Vw), 0.0)));
    totalEmissiveRadiance += vec3(1.0, 0.45, 0.16) * smoothstep(0.3, 0.8, iWear) * (0.03 + 0.09 * graze) * (1.0 - iScale * 0.6);
    totalEmissiveRadiance += diffuseColor.rgb * vec3(0.06, 0.04, 0.035); }
#else
  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.5, 0.3, 0.18) * (0.25 + 0.75 * clamp(dot(normal, uFireDir) * 0.5 + 0.5, 0.0, 1.0)) * (1.0 - iScale * 0.5);
#endif
  totalEmissiveRadiance += uFill * pow(max(dot(normal, normalize(uFillDir + V)), 0.0), 40.0) * iWear * 0.4;
  float fr = ((1.0 - max(dot(normal, V), 0.0)) * (1.0 - max(dot(normal, V), 0.0))) * max(dot(normal, uFireDir), 0.0);
  totalEmissiveRadiance += uFireCol * fr * (0.15 + 1.2 * smoothstep(0.4, 0.9, iWear)) * (1.0 - iScale * 0.6) * 0.6;
  totalEmissiveRadiance += uCoolCol * 1.5 * pow(max(0.0, 1.0 - max(dot(normal, V), 0.0)), 4.0) * smoothstep(0.0, 0.6, dot(normal, uCoolDir)); }`);
  };
  m.customProgramCacheKey = () => name + (world ? ':w' : '');
  return m;
}

// Hickory: planks texture mapped along the handle (u = length), darker, oiled grip.
export function makeHickory() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0, name: 'hickory' });
  const u = { uWoodMap: { value: tx('planks', 'albedo', true) }, uWoodN: { value: tx('planks', 'normal', false) }, ...handLight };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 aWoodUV; attribute float aGrip; varying vec2 vWUV; varying float vGrip; varying vec3 vHP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vWUV = aWoodUV; vGrip = aGrip; vHP = position;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uWoodMap, uWoodN; uniform vec3 uFill, uFillDir, uRim, uFireDir, uFireCol, uCoolDir, uCoolCol; varying vec2 vWUV; varying float vGrip; varying vec3 vHP;
float wh3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(wh3(i),wh3(i+vec3(1,0,0)),f.x), mix(wh3(i+vec3(0,1,0)),wh3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(wh3(i+vec3(0,0,1)),wh3(i+vec3(1,0,1)),f.x), mix(wh3(i+vec3(0,1,1)),wh3(i+vec3(1,1,1)),f.x),f.y), f.z); }
vec3 wBump(vec3 sp, vec3 sn, vec2 dH, float fd){ vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dH.x * r1 + dH.y * r2); vec3 nb = abs(det) * sn - g; return dot(nb, nb) > 1e-20 ? normalize(nb) : sn; }
float wH;`)
      .replace('#include <map_fragment>', `
// dry ash/hickory from the rest position: long grain lines along the handle (x), growth rings
// warped by low noise, dark stains, dents; end grain at the butt. No texture seams.
vec3 hp = vHP;
float warp = wn3(vec3(hp.x * 6.0, hp.y * 40.0, hp.z * 40.0)) * 2.0 + wn3(vec3(hp.x * 30.0, hp.y * 150.0, hp.z * 150.0)) * 0.4;
float ringC = length(hp.yz + vec2(0.02, -0.03)) * 380.0 + warp * 2.0;
float ring = smoothstep(0.55, 0.95, abs(fract(ringC) * 2.0 - 1.0));
ring = mix(0.3, ring, 1.0 - smoothstep(0.25, 0.6, fwidth(ringC)));
float fib = wn3(vec3(hp.x * 25.0, hp.y * 700.0, hp.z * 700.0));
float stain = smoothstep(0.55, 0.8, wn3(hp * vec3(18.0, 60.0, 60.0) + 4.0));
float dent = smoothstep(0.8, 0.9, wn3(hp * vec3(90.0, 220.0, 220.0) + 2.0));
float wl = 0.45 + 0.25 * fib;
vec3 wc = mix(vec3(0.26, 0.15, 0.075), vec3(0.15, 0.08, 0.04), ring * 0.8);
wc *= 0.8 + 0.35 * fib;
wc = mix(wc, vec3(0.08, 0.05, 0.03), stain * 0.55 + dent * 0.3);
wc *= mix(1.0, 0.62, vGrip);
wH = -ring * 0.00008 + (fib - 0.5) * 0.00006 - dent * 0.00025;
diffuseColor.rgb *= wc;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.82, 0.62, vGrip) + stain * 0.05;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = wBump(-vViewPosition, normal, vec2(dFdx(wH), dFdy(wH)), faceDirection);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 V = normalize(vViewPosition); float rim = pow(max(0.0, 1.0 - max(dot(normal, V), 0.0)), 3.0);
  totalEmissiveRadiance += diffuseColor.rgb * uFill * ((max(dot(normal, uFillDir), 0.0)) * (max(dot(normal, uFillDir), 0.0))) * 0.3 + uRim * rim * 0.3;
  float fr = ((1.0 - max(dot(normal, V), 0.0)) * (1.0 - max(dot(normal, V), 0.0))) * max(dot(normal, uFireDir), 0.0);
  totalEmissiveRadiance += uFireCol * fr * diffuseColor.rgb * 0.8 + diffuseColor.rgb * uFill * 0.05;
  totalEmissiveRadiance += uCoolCol * pow(max(0.0, 1.0 - max(dot(normal, V), 0.0)), 4.0) * smoothstep(0.0, 0.6, dot(normal, uCoolDir)); }`);
  };
  m.customProgramCacheKey = () => 'hickory';
  return m;
}

import { HAMMER, TONGS } from './tools-geo.js';
export { HAMMER, TONGS, buildHammer, buildTongsHalf, buildRivet } from './tools-geo.js';

// Assembled tongs: { group, setOpen(0..1) }. setOpen(0) = jaws closed on stock of `stock` m.
export function makeTongs(iron, { half, rivet }) {
  const g = new THREE.Group(); g.name = 'tongs';
  const a = new THREE.Mesh(half, iron), b = new THREE.Mesh(half, iron);
  b.rotation.x = Math.PI;
  const pa = new THREE.Group(), pb = new THREE.Group();
  pa.add(a); pb.add(b);
  const rv = new THREE.Mesh(rivet, iron);
  g.add(pa, pb, rv);
  for (const m of [a, b, rv]) { m.castShadow = false; m.receiveShadow = true; }   // shadow off: unseen under the reins, saves a shadow pass draw
  g.userData.setOpen = (o) => { pa.rotation.z = o * 0.22; pb.rotation.z = -o * 0.22; };
  return g;
}

export function makeHammer(iron, wood, { headGeo, woodGeo }) {
  const g = new THREE.Group(); g.name = 'hammer';
  const h = new THREE.Mesh(headGeo, iron), w = new THREE.Mesh(woodGeo, wood);
  h.castShadow = w.castShadow = true; h.receiveShadow = w.receiveShadow = true;
  g.add(h, w);
  return g;
}

// Character materials: standard PBR (sensible roughness, metal only on plate and buckles) plus a soft
// two-colour rim so the warm forge side and the cold door side read on the silhouettes, and a snow
// dusting on up-facing surfaces (they came in from the snow; per client `snow` 0..1).
// One program for every body (customProgramCacheKey) and one for every accessory; the rim directions are
// shared uniforms, updated once a frame in view space (updateRim(camera)).
import * as THREE from 'three';

// world directions from a character toward the light sources (forge at the back wall, door at +x)
const WARM_DIR = new THREE.Vector3(-0.75, 0.25, -0.62).normalize();
const COLD_DIR = new THREE.Vector3(0.9, 0.25, -0.2).normalize();
// Shared lighting terms for every character material. The figure is shaped in the shader: the scene lights
// are scaled by uLit (the counter lantern must not light faces flat), then a warm wrapped key from the
// forge side, a strong cold rim from the door side and a darker fill. No lights are added.
export const RIM = {
  uWarmDir: { value: new THREE.Vector3() }, uColdDir: { value: new THREE.Vector3() }, uUpV: { value: new THREE.Vector3(0, 1, 0) },
  uWarmCol: { value: new THREE.Color(1.0, 0.5, 0.2).multiplyScalar(0.55) },
  uColdCol: { value: new THREE.Color(0.32, 0.52, 1.0).multiplyScalar(3.0) },
  uKeyCol: { value: new THREE.Color(1.0, 0.62, 0.34).multiplyScalar(0.95) },
  uLit: { value: 0.22 },
};
const tmp = new THREE.Vector3();
export function updateRim(camera, { warm = WARM_DIR, cold = COLD_DIR } = {}) {
  const m = camera.matrixWorldInverse;
  RIM.uWarmDir.value.copy(warm).transformDirection(m);
  RIM.uColdDir.value.copy(cold).transformDirection(m);
  RIM.uUpV.value.copy(tmp.set(0, 1, 0)).transformDirection(m);
}
export function setRimColors(warm, cold) { if (warm) RIM.uWarmCol.value.copy(warm); if (cold) RIM.uColdCol.value.copy(cold); }
export function setCharLight({ lit, key } = {}) { if (lit != null) RIM.uLit.value = lit; if (key != null) RIM.uKeyCol.value.setRGB(1.0, 0.62, 0.34).multiplyScalar(key); }

// material classes (body: the R channel of the per-client metal/rough map; accessories: uniform)
export const CLASS = { none: 0.0, skin: 0.1, cloth: 0.3, leather: 0.5, metal: 0.7, fur: 0.85, eye: 1.0 };

const GLSL = /* glsl */`
uniform vec3 uWarmDir, uColdDir, uUpV, uWarmCol, uColdCol, uKeyCol, uSkin; uniform float uSnow, uLit, uClass, uBlink;
varying vec3 vObjPos;
float hsH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float hsN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hsH(i), hsH(i + vec3(1,0,0)), f.x), mix(hsH(i + vec3(0,1,0)), hsH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hsH(i + vec3(0,0,1)), hsH(i + vec3(1,0,1)), f.x), mix(hsH(i + vec3(0,1,1)), hsH(i + vec3(1,1,1)), f.x), f.y), f.z); }
// height of the fine surface detail per material class (object space, so no UVs are needed)
// fade a detail octave out before it gets smaller than ~3 px (no aliasing, no checkerboard)
float hsF(float freq, float fw) { return 1.0 - smoothstep(0.08, 0.3, fw * freq); }
float hsDetail(vec3 p, float c) {
  float fw = length(fwidth(p)); // before any branch (derivatives need uniform control flow)
  if (c < 0.05 || c > 0.95) return 0.0;
  if (c < 0.2) return 0.25 * hsN(p * 70.0) * hsF(70.0, fw);                                  // skin pores
  if (c < 0.4) { // wool: soft irregular weave (warped threads, low contrast) + slubs
    vec3 q = p + 0.012 * vec3(hsN(p * 30.0), hsN(p * 31.0 + 7.0), hsN(p * 29.0 + 3.0));
    float w = 0.5 + 0.5 * sin(q.y * 150.0 + 2.0 * hsN(q * 40.0)) * sin(q.x * 150.0 + q.z * 150.0);
    return 0.35 * w * hsF(150.0, fw) + 0.4 * hsN(p * 38.0) * hsF(38.0, fw) + 0.25 * hsN(p * 9.0); }
  if (c < 0.6) return 0.6 * hsN(p * 95.0) * hsF(95.0, fw) + 0.4 * hsN(p * 14.0);             // leather grain + creases
  if (c < 0.8) return 0.35 * hsN(p * vec3(18.0, 260.0, 18.0)) * hsF(260.0, fw) + 0.4 * hsN(p * 22.0); // brushed, hammered metal
  return hsN(p * 130.0) * 0.7 * hsF(130.0, fw) + hsN(p * 30.0) * 0.3;                         // fur fibre
}
vec3 hsBump(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy) {
  vec3 vSigmaX = dFdx(surf_pos), vSigmaY = dFdy(surf_pos), vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}`;

function patch(mat, key, { snow = 0, cls = CLASS.cloth, body = false } = {}) {
  mat.userData.snow = { value: snow };
  mat.userData.cls = { value: cls };
  mat.userData.blink = { value: 0 };
  mat.userData.skin = { value: new THREE.Color(0.8, 0.6, 0.5) };
  if (body) mat.defines = { ...(mat.defines || {}), HS_BODY: '' };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, RIM, { uSnow: mat.userData.snow, uClass: mat.userData.cls, uBlink: mat.userData.blink, uSkin: mat.userData.skin });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#ifdef HS_BODY
  float hsC = texture2D(roughnessMap, vRoughnessMapUv).r;
#else
  float hsC = uClass;
#endif
#ifdef HS_BODY
  bool hsEye = hsC > 0.95 && vObjPos.y > 1.6 && abs(vObjPos.x) < 0.42; // eye cell, head only (buckles and the T-posed arms' dark cells share it: their catchlight was the hot star on the shoulder)
#else
  bool hsEye = false;
#endif
  bool hsSkin = hsC > 0.05 && hsC < 0.2;
  if (hsEye) { diffuseColor.rgb = mix(diffuseColor.rgb, uSkin * 0.75, uBlink); roughnessFactor = mix(0.12, 0.6, uBlink); }
  if (hsSkin) roughnessFactor = min(roughnessFactor, 0.5);
  float hsD = hsDetail(vObjPos, hsC);
  roughnessFactor = clamp(roughnessFactor * (0.82 + 0.4 * hsD), 0.04, 1.0);
  if (!gl_FrontFacing) diffuseColor.rgb *= 0.55;   // cloth panels: darker back face
{ // snow dust on top-facing surfaces (geometry normal, view space)
  float up = dot(normalize(vNormal), uUpV);
  float s = uSnow * smoothstep(0.75, 0.98, up);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.45 + vec3(0.3, 0.33, 0.37), s * 0.75); // a dusting, toned to the garment
  roughnessFactor = mix(roughnessFactor, 0.9, s);
}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float amp = hsC < 0.2 ? 0.25 : hsC < 0.4 ? 1.0 : hsC < 0.6 ? 0.8 : hsC < 0.8 ? 0.45 : 1.6;
  vec2 dH = vec2(dFdx(hsD), dFdy(hsD)) * amp * 0.0009; // hsD is a 0..1 height; ~1 mm of real relief
  if (hsD > 0.0) normal = hsBump(-vViewPosition, normal, dH); }`)
      .replace('#include <opaque_fragment>', `{
  vec3 nV = normalize(normal), vV = normalize(vViewPosition);
  vec3 alb = diffuseColor.rgb;
  outgoingLight *= uLit;
  float kd = dot(nV, uWarmDir);
  float wrapK = saturate((kd + 0.05) / 1.05);
  float metalK = hsC > 0.6 && hsC < 0.8 ? 0.45 : 1.0;
  outgoingLight += alb * uKeyCol * wrapK * wrapK * metalK;
  if (hsSkin) outgoingLight += alb * uKeyCol * vec3(0.4, 0.1, 0.04) * exp(-kd * kd * 18.0); // warm soft terminator
  if (hsC > 0.8 && hsC < 0.95) outgoingLight += alb * uKeyCol * 0.5 * pow(1.0 - saturate(dot(nV, vV)), 2.0); // fur sheen
  float fr = pow(1.0 - saturate(dot(nV, vV)), 2.0);
  vec3 tint = mix(vec3(1.0), alb, 0.45);
  fr *= 1.0 - 0.75 * smoothstep(0.45, 0.9, dot(nV, uUpV)); // no hot strips on up-facing cuffs and hems
  if (hsC > 0.2 && hsC < 0.4) fr *= 0.5; // look B: wool stays matte (big cloth panels went pale grey in the door rim)
  outgoingLight += fr * tint * (uWarmCol * smoothstep(-0.1, 0.8, kd) + uColdCol * smoothstep(-0.45, 0.5, dot(nV, uColdDir)));
  if (hsEye) outgoingLight += (1.0 - uBlink) * (vec3(2.2, 1.9, 1.6) * pow(max(dot(nV, normalize(vec3(-0.35, 0.45, 1.0))), 0.0), 90.0) + vec3(0.18) * pow(max(dot(nV, vV), 0.0), 30.0)); // catchlight
}
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// the skinned body material (one per client: its own palette)
export function bodyMaterial({ map, mr, snow = 0, skin = null }) {
  const m = new THREE.MeshStandardMaterial({ map, roughnessMap: mr, metalnessMap: mr, roughness: 1, metalness: 1, envMapIntensity: 0.35 }); // look B: matte cloth, no env hot spots
  m.name = 'char-body';
  patch(m, 'hs-char-body', { snow, body: true });
  if (skin) m.userData.skin.value.set(skin);
  return m;
}

// accessory materials, shared by colour + kind
const accCache = new Map();
const KIND = {
  wool: { roughness: 0.92, metalness: 0 }, leather: { roughness: 0.6, metalness: 0 }, fur: { roughness: 1, metalness: 0 },
  metal: { roughness: 0.35, metalness: 0.9, envMapIntensity: 0.8 }, gold: { roughness: 0.28, metalness: 1, envMapIntensity: 1.0 },
  gem: { roughness: 0.12, metalness: 0.1, envMapIntensity: 1.4 }, wood: { roughness: 0.75, metalness: 0 }, snow: { roughness: 0.95, metalness: 0 },
  linen: { roughness: 0.85, metalness: 0 }, skin: { roughness: 0.55, metalness: 0 }, hair: { roughness: 0.7, metalness: 0 },
};
export function accMaterial(kind, color, { snow = 0, map = null } = {}) {
  const k = `${kind}|${color}|${snow}|${map ? map.uuid : ''}`;
  if (accCache.has(k)) return accCache.get(k);
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...(KIND[kind] || KIND.wool), map, side: THREE.DoubleSide });
  if (kind === 'gem') m.emissive = new THREE.Color(color).multiplyScalar(0.25);
  m.name = `char-acc-${kind}`;
  const cls = { wool: CLASS.cloth, linen: CLASS.cloth, leather: CLASS.leather, wood: CLASS.leather, fur: CLASS.fur, metal: CLASS.metal, gold: CLASS.metal, skin: CLASS.skin, hair: CLASS.fur }[kind] ?? CLASS.none;
  patch(m, map ? 'hs-char-acc-map' : 'hs-char-acc', { snow, cls });
  accCache.set(k, m);
  return m;
}

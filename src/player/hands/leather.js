// Leather (and cloth) material for the first-person gloves, bracers and sleeves.
// MeshStandardMaterial patched with:
//  - triplanar albedo/roughness from the generated texture set in rest (bind) space, so skinned
//    meshes need no UVs and the grain sticks to the glove;
//  - a height field turned into normals with screen-space derivatives (no tangents): leather
//    grain, seam grooves with puffed welts, stitches (thread colour), joint creases;
//  - per-vertex detail: aDet = (seamDist m, seamArc m, convexity -1..1, grime 0..1),
//    aFold = (crease axis xyz, strength), aKind = stitch style (0 none, 1 running, 2 cross/whip);
//  - edge wear (lighter, smoother on convex knuckles), grime in creases, a camera-space warm fill
//    and rim term so hands read in the shot (hands are attached to the camera).
import * as THREE from 'three';
import manifest from '../../../public/textures/manifest.json';
import { assets } from '../../core/assets.js';

const base = import.meta.env.BASE_URL;
function tex(name, kind, srgb) {
  const e = manifest[name];
  if (!e) return null;
  return assets.texture(base + e[kind], { srgb, anisotropy: 8 });
}

// One shared uniform block so the hot workpiece can light all leather at once.
export const handLight = {
  uFill: { value: new THREE.Color(1.0, 0.5, 0.2).multiplyScalar(0.0) },
  uFillDir: { value: new THREE.Vector3(0.2, -0.3, 0.93).normalize() }, // view space, from the anvil below-front
  uRim: { value: new THREE.Color(1.0, 0.42, 0.14).multiplyScalar(0.12) },
  // forge fire behind, upper right (view space): orange rim on edges facing it
  uFireDir: { value: new THREE.Vector3(0.55, 0.35, -0.75).normalize() },
  uFireCol: { value: new THREE.Color(1.0, 0.38, 0.1).multiplyScalar(1.2) },
  // cold moonlight from the window side (upper left, view space): a thin blue rim on shadow edges
  uCoolDir: { value: new THREE.Vector3(-0.75, 0.45, -0.5).normalize() },
  uCoolCol: { value: new THREE.Color(0.32, 0.5, 1.0).multiplyScalar(0.05) },
};

export function makeLeather({
  set = 'leather', tint = 0xffffff, texScale = 1 / 0.22, rough = [0.8, 0.95], wearCol = 0xd29a66,
  thread = 0xc79a62, grain = 0.00032, wearAmt = 1, name = 'glove-leather', skinning = false, sheen = 0.0, bright = 2.4,
} = {}) {
  const map = tex(set, 'albedo', true), rmap = tex(set, 'rough', false);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, name });
  m.userData.u = {
    uMapL: { value: map }, uRoughL: { value: rmap }, uTexS: { value: texScale },
    uTint: { value: (Array.isArray(tint) ? new THREE.Color().setRGB(...tint) : new THREE.Color(tint)).multiplyScalar(bright) }, uWearCol: { value: new THREE.Color(wearCol) },
    uThread: { value: new THREE.Color(thread) }, uRough: { value: new THREE.Vector2(...rough) },
    uGrain: { value: grain }, uWearAmt: { value: wearAmt }, uSheen: { value: sheen },
    ...handLight,
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aDet; attribute vec4 aFold; attribute float aKind;
varying vec3 vRest; varying vec3 vRestN; varying vec4 vDet; varying vec4 vFold; varying float vKind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vRest = position; vRestN = normal; vDet = aDet; vFold = aFold; vKind = aKind;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uMapL; uniform sampler2D uRoughL; uniform float uTexS; uniform vec3 uTint, uWearCol, uThread;
uniform vec2 uRough; uniform float uGrain, uWearAmt, uSheen; uniform vec3 uFill, uFillDir, uRim, uFireDir, uFireCol, uCoolDir, uCoolCol;
varying vec3 vRest; varying vec3 vRestN; varying vec4 vDet; varying vec4 vFold; varying float vKind;
float lh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float ln3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(lh(i),lh(i+vec3(1,0,0)),f.x), mix(lh(i+vec3(0,1,0)),lh(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(lh(i+vec3(0,0,1)),lh(i+vec3(1,0,1)),f.x), mix(lh(i+vec3(0,1,1)),lh(i+vec3(1,1,1)),f.x),f.y), f.z); }
vec4 triT(sampler2D t, vec3 p, vec3 n){
  vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x + w.y + w.z);
  return texture2D(t, p.yz * uTexS) * w.x + texture2D(t, p.zx * uTexS + 0.37) * w.y + texture2D(t, p.xy * uTexS + 0.71) * w.z;
}
vec3 hsBump(vec3 sp, vec3 sn, vec2 dH, float fd){
  vec3 sx = dFdx(sp), sy = dFdy(sp);
  vec3 r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd;
  vec3 g = sign(det) * (dH.x * r1 + dH.y * r2);
  vec3 nb = abs(det) * sn - g; return dot(nb, nb) > 1e-20 ? normalize(nb) : sn;
}
float gStitch; float gWear; float gCrease; float gGrime; float gH; vec3 gAlb; float gRough;
void leatherEval(){
  vec4 a = triT(uMapL, vRest, vRestN);
  float lum = dot(a.rgb, vec3(0.3, 0.55, 0.15));
  float sd = abs(vDet.x), s = vDet.y;
  // macro mottling (oiled / dry patches): colour only, never bump (bumped low noise reads as clay)
  float mac = ln3(vRest * 52.0);
  float h = 0.0;
  // fine pore grain only (~1 mm), low strength, faded out before it can alias
  float px = length(fwidth(vRest));
  float poreF = 1.0 - smoothstep(0.0005, 0.0013, px);
  if (poreF > 0.0) h -= smoothstep(0.55, 0.85, ln3(vRest * 900.0)) * 0.00002 * poreF * (uGrain / 0.0004);
  // seam groove + welts
  // a clear raised seam: narrow sunk line in the middle, a fat welt (the folded leather edges) beside it
  float groove = 1.0 - smoothstep(0.0002, 0.0007, sd);
  float welt = smoothstep(0.0003, 0.0011, sd) * (1.0 - smoothstep(0.0018, 0.0042, sd));
  h += -groove * 0.0004 + welt * 0.00075;
  // stitches
  float st = 0.0;
  if (vKind > 0.5 && vKind < 1.5) {          // running stitch: two rows beside the seam
    float sid = floor(s / 0.0046);
    float jr = lh(vec3(sid, 3.7, 1.1));
    float row = 1.0 - smoothstep(0.00028, 0.00055, abs(sd - 0.0019 - (jr - 0.5) * 0.0006));
    float ph = fract(s / 0.0046) + (jr - 0.5) * 0.18;
    float len = 0.5 + 0.2 * lh(vec3(sid, 9.1, 2.3));
    st = row * smoothstep(0.06, 0.14, ph) * (1.0 - smoothstep(len - 0.08, len, ph)) * step(0.12, lh(vec3(sid, 1.3, 5.9)));
    st *= 1.0 - smoothstep(0.0005, 0.0012, fwidth(s));
  } else if (vKind > 1.5) {                   // whip / cross stitch over an edge (big, like the ref cuffs)
    float ph = fract(s / 0.0085 + vDet.x * 45.0);
    float bar = smoothstep(0.08, 0.2, ph) * (1.0 - smoothstep(0.42, 0.56, ph));
    float wid = floor(s / 0.0085 + vDet.x * 45.0);
    st = bar * (1.0 - smoothstep(0.0036 + 0.0012 * lh(vec3(wid, 2.0, 7.0)), 0.0052, sd)) * step(0.08, lh(vec3(wid, 4.0, 1.0)));
    st *= 1.0 - smoothstep(0.0008, 0.002, fwidth(s));
    float hole = (1.0 - smoothstep(0.0, 0.0008, abs(sd - 0.0052))) * (1.0 - bar);
    h -= hole * 0.0003;
  }
  h += st * 0.0005;
  // joint creases (across the finger axis), broken up by noise
  float fs = vFold.w;
  if (fs > 0.01) {
    // compression creases: 2-3 crisp folds across the joint, slightly wavy, strongest at the joint
    float ph = dot(vRest, vFold.xyz) * 760.0 + ln3(vRest * 120.0) * 2.0;
    float crAA = 1.0 - smoothstep(0.25, 0.9, fwidth(ph));          // no crawling lines when small
    float cr = pow(max(0.0, 1.0 - abs(sin(ph * 0.5))), 6.0) * smoothstep(0.2, 0.75, fs) * crAA;
    float pad = ((max(0.0, sin(ph * 0.5 + 1.57))) * (max(0.0, sin(ph * 0.5 + 1.57)))) * smoothstep(0.2, 0.75, fs) * crAA;
    h += -cr * 0.0007 + pad * 0.00012;
    gGrime = cr * fs * 0.9;
    gCrease = pad * fs;
  } else { gGrime = 0.0; gCrease = 0.0; }
  float conv = vDet.z;
  // scuffed wear: knuckles, convex high points, the seam welts and the crease pads
  gWear = clamp((smoothstep(0.2, 0.85, conv + (mac - 0.5) * 0.35) + welt * 0.55 + gCrease * 0.5) * uWearAmt, 0.0, 1.0);
  float soot = vDet.w;   // baked: soot toward the fingertips, darker palm side
  gGrime = clamp(gGrime + smoothstep(-0.1, -0.7, conv) * 0.5 + groove * 0.4, 0.0, 1.0);
  vec3 alb = a.rgb * uTint * (0.86 + 0.28 * mac);
  alb = mix(alb, uWearCol * (0.8 + 0.4 * lum), gWear * 0.6);
  alb *= (1.0 - gGrime * 0.7) * (1.0 - soot * 0.72);
  alb = mix(alb, uThread * (0.6 + 0.4 * lum) * (1.0 - gGrime * 0.5), st * 0.6);
  gAlb = alb; gStitch = st; gH = h;
  float rTex = clamp(1.0 - lum * 1.4 + 0.2, 0.0, 1.0);
  gRough = mix(uRough.x, uRough.y, rTex) - gWear * 0.22 + gGrime * 0.1 + soot * 0.08 + st * 0.05;
}`)
      .replace('#include <map_fragment>', `leatherEval(); diffuseColor.rgb *= gAlb;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(gRough, 0.25, 1.0);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = hsBump(-vViewPosition, normal, vec2(dFdx(gH), dFdy(gH)), faceDirection);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 V = normalize(vViewPosition);
  float fillT = max(dot(normal, uFillDir), 0.0);
  float rim = pow(max(0.0, 1.0 - max(dot(normal, V), 0.0)), 3.0) * smoothstep(-0.2, 0.6, normal.y + 0.3);
  float ndv = max(dot(normal, V), 0.0);
  totalEmissiveRadiance += diffuseColor.rgb * (uFill * (0.2 + 0.5 * fillT) + uRim * rim * 1.5);
  // broad soft warm bounce from the room / fire (diffuse only), shadow side stays darker
  totalEmissiveRadiance += diffuseColor.rgb * vec3(0.16, 0.085, 0.045) * (0.35 + 0.65 * clamp(dot(normal, normalize(uFireDir + vec3(0.0, 0.6, 0.9))) * 0.5 + 0.5, 0.0, 1.0));
  float fr = pow(max(0.0, 1.0 - ndv), 1.6) * smoothstep(-0.1, 0.7, dot(normal, uFireDir));
  totalEmissiveRadiance += uFireCol * fr * diffuseColor.rgb * 1.3;
  float cr2 = pow(max(0.0, 1.0 - ndv), 4.0) * smoothstep(0.0, 0.6, dot(normal, uCoolDir));
  totalEmissiveRadiance += uCoolCol * cr2 * (1.0 - gGrime * 0.5);
  // broad soft sheen (oiled, worn leather) on the high points: fire behind + the hot work below
  vec3 hF = normalize(uFireDir + V), hW = normalize(uFillDir + V);
  float shF = pow(max(dot(normal, hF), 0.0), 6.0), shW = pow(max(dot(normal, hW), 0.0), 5.0);
  totalEmissiveRadiance += uSheen * (0.25 + gWear) * (1.0 - gGrime * 0.6) * (uFireCol * shF * 0.10 + uFill * shW * 0.12); }`);
  };
  m.customProgramCacheKey = () => name;
  if (skinning) m.userData.skinned = true;
  return m;
}

// Detail baking lives in detail.js (pure geometry code, also runs in the meshing worker).
export { ensureDetail, bakeDetail } from './detail.js';

// The one blade material, billet to finished piece: per-segment black-body emission (HDR, blooms),
// flaky oxide scale that darkens the glow as the steel cools, hammer-mark dimples (fade as the work
// improves), a local white-hot flash where the hammer lands; cold: dark forge scale, ground bevels,
// gouges, polished flats by steel tier (rough iron / bright steel / pattern-welded damascus), temper
// oxide colours (24 x 6 grid, spine -> edge), the fuller satin, a quench-crack hairline, burnt
// pitting, the honed edge line and its glint, and engraved runes that glow in the element colour
// (frost rime, fire flicker + shimmer, lightning crawl). The heat block runs only while hot (uHot).
import * as THREE from 'three';
import { NH } from './heat.js';

// shared clock for every blade (rune pulse, rime, arcs): set by the workpiece system each frame
export const WP_TIME = { value: 0 };
const blank = (() => { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; })();

export function makeHotSteelMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.4, name: 'workpiece' });
  const u = {
    uHeatCol: { value: new Float32Array(NH * 3) },
    uTemp: { value: new Float32Array(NH) },
    uMarks: { value: 0.8 },
    uFlash: { value: new THREE.Vector3(0.5, 0, 0.02) }, // (u, amount, width in u)
    uLen: { value: 0.5 },
    uDim: { value: 1 },
    // surface finish (workpiece.setFinish): mask texture 48 x 2 (row 0 = top face, row 1 = bottom;
    // r = bevel ground 0..1, g = gouge), range in u, edge (heat tint, polish length, gleam), glint (u, I)
    uFin: { value: null }, uFinOn: { value: 0 }, uFinRange: { value: new THREE.Vector2(0.2, 0.97) },
    uEdgeFin: { value: new THREE.Vector3(0, 0, 0) }, uGlint: { value: new THREE.Vector2(-1, 0) },
    uHot: { value: 1 },
    // finished look: polished flats 0..1, steel tier 0 common / 1 fine / 2 master, temper oxide grid
    // (x = a spine..edge, y = blade heel..tip) and its strength, polish start u, bevel quality (1 crisp
    // .. 0 wavy and dull), crack (u, severity), burnt pitting 0..1
    uFlat: { value: 0 }, uSteel: { value: 1 }, uTemperTex: { value: blank }, uOxide: { value: 0 }, uPolU: { value: 0.2 },
    uBevelQ: { value: 1 }, uCrack: { value: new THREE.Vector2(-1, 0) }, uBurn: { value: 0 },
    // studio softbox: a cool overhead reflection lobe on polished steel (finished pieces 0.35, the reveal ~1)
    uStudio: { value: 0 },
    // finished piece (look A): faceted normals (hard bevel lines from the crisp section in shape.js) + brushed steel
    uCrisp: { value: 0 },
    // runes: mask (r = groove, g = halo) in (x / len, zrel / (2 zmax) + 0.5), colour, element 0/1/2,
    // per-slot glow levels at slot x (m), rime 0..1
    uRuneTex: { value: blank }, uRuneOn: { value: 0 }, uRuneCol: { value: new THREE.Color(0.55, 0.85, 1) }, uRuneEl: { value: 0 },
    uRuneZ: { value: 0.05 }, uRuneLv: { value: new Float32Array(6) }, uRuneX: { value: new Float32Array(6).fill(-9) }, uRime: { value: 0 },
    uTime: WP_TIME,
  };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 aWp; attribute vec3 aSf; varying vec4 vWp; varying vec3 vSf;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vWp = aWp; vSf = aSf;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
#define NH ${NH}
uniform sampler2D uFin; uniform float uFinOn; uniform vec2 uFinRange; uniform vec3 uEdgeFin; uniform vec2 uGlint;
float finG; float finScr; float finEdge; float finGouge;
uniform vec3 uHeatCol[NH]; uniform float uTemp[NH]; uniform float uMarks; uniform vec3 uFlash; uniform float uLen; uniform float uDim;
uniform float uHot, uFlat, uSteel, uOxide, uPolU, uBevelQ, uBurn, uStudio, uCrisp; uniform sampler2D uTemperTex; uniform vec2 uCrack;
uniform sampler2D uRuneTex; uniform float uRuneOn, uRuneEl, uRuneZ, uRime, uTime; uniform vec3 uRuneCol; uniform float uRuneLv[6]; uniform float uRuneX[6];
varying vec4 vWp; // (u along 0..1, c across -1..1, face side -1/1, edge proximity 0..1)
varying vec3 vSf; // (x m, z across from the centre line m, fuller groove 0..1)
float polK; float polR; float rimeK; vec2 runeM; float crackK; float pitK; float dmK;
float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 wh2(vec2 p){ return vec2(wh(p), wh(p + 17.3)); }
float wn(vec2 x){ vec2 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(wh(i), wh(i+vec2(1,0)), f.x), mix(wh(i+vec2(0,1)), wh(i+vec2(1,1)), f.x), f.y); }
// Voronoi: x = F1 distance, y = cell id hash
vec2 vor(vec2 p){ vec2 i = floor(p), f = fract(p); float md = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y); vec2 o = wh2(i + g);
    vec2 r = g + o - f; float d = dot(r, r); if (d < md) { md = d; id = wh(i + g + 3.1); } }
  return vec2(sqrt(md), id); }
vec3 wpBump(vec3 sp, vec3 sn, vec2 dH, float fd){ vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dH.x * r1 + dH.y * r2); vec3 nb = abs(det) * sn - g; return dot(nb, nb) > 1e-20 ? normalize(nb) : sn; }
vec3 heatCol(float u){ float f = clamp(u, 0.0, 1.0) * float(NH - 1); int i = int(floor(f)); int k = min(NH - 1, i + 1);
  return mix(uHeatCol[i], uHeatCol[k], f - float(i)); }
float tempAt(float u){ float f = clamp(u, 0.0, 1.0) * float(NH - 1); int i = int(floor(f)); int k = min(NH - 1, i + 1);
  return mix(uTemp[i], uTemp[k], f - float(i)); }
float wpH; float wpScale; float wpT;`)
      .replace('#include <map_fragment>', `
vec2 P = vec2(vWp.x * uLen, vWp.y * 0.03 + vWp.z * 0.37);   // meters-ish surface coords
wpT = tempAt(vWp.x);
// hammer marks: overlapping shallow round dimples
vec2 hv = vor(P / 0.011);
float dimple = smoothstep(0.0, 0.75, hv.x);
float marks = uMarks * (0.6 + 0.4 * hv.y);
// oxide scale (cheap: the emission pass draws the real flakes): noise islands, coarser when cooler
float flake = smoothstep(0.4, 0.75, wn(P * 380.0) * 0.6 + wn(P * 110.0 + 3.0) * 0.4);
float crack = smoothstep(0.78, 0.9, wn(P * 240.0 + 5.0));
float cool = smoothstep(900.0, 650.0, wpT);
wpScale = clamp(flake * (0.25 + 0.55 * cool) + crack * 0.35, 0.0, 1.0);
wpH = (dimple - 1.0) * marks * 0.00045 + flake * cool * 0.00012 - crack * 0.00006;
vec3 cold = mix(vec3(0.11, 0.107, 0.11), vec3(0.03, 0.029, 0.035), 0.5 + 0.4 * smoothstep(0.1, 0.75, wpScale));   // dark blue-black forge scale
float hotDark = smoothstep(450.0, 700.0, wpT);
diffuseColor.rgb *= mix(cold, vec3(0.035, 0.028, 0.026), hotDark);
// ground bevels (bright, scratched across the blade) vs the dark forge scale; gouges; temper tint
finG = 0.0; finScr = 0.5; finEdge = 0.0; finGouge = 0.0; polK = 0.0; polR = 0.2; rimeK = 0.0; runeM = vec2(0.0); crackK = 0.0; pitK = 0.0; dmK = 0.0;
float edP = vWp.w;
if (uFinOn > 0.5) {
  float fu = (vWp.x - uFinRange.x) / max(1e-3, uFinRange.y - uFinRange.x);
  float inR = step(0.0, fu) * step(fu, 1.0);
  vec4 mk = texture2D(uFin, vec2(clamp(fu, 0.0, 1.0), vWp.z > 0.0 ? 0.25 : 0.75));
  float q = mk.r * inR;
  float acF = edP;
  float bx = clamp((acF - 0.42) / 0.58, 0.0, 1.0);             // 0 inner end of the bevel, 1 the edge
  float rag = wh(vec2(floor(vWp.x * uLen * 900.0), 1.0)) * 0.25;
  float wav = (1.0 - uBevelQ) * (0.22 * sin(vWp.x * uLen * 55.0 + 1.3 * sin(vWp.x * uLen * 13.0)) + 0.2 * (wn(vec2(vWp.x * uLen * 40.0, vWp.z * 3.0)) - 0.5));
  float edge0 = 1.0 - q * 1.25 + rag * (1.0 - q) + wav * q;
  finG = step(0.02, q) * step(0.42, acF) * smoothstep(edge0 - 0.015, edge0 + 0.015, bx);
  finScr = wh(vec2(floor(vWp.x * uLen * 2600.0), 2.0)) * 0.5 + wh(vec2(floor(vWp.x * uLen * 7100.0), 3.0)) * 0.5;
  finGouge = mk.g * inR * smoothstep(0.35, 0.95, bx);
  vec3 ground = vec3(0.62, 0.64, 0.68) * (0.74 + 0.26 * q + 0.09 * (finScr - 0.5)) * (1.0 - 0.75 * finGouge);
  float ht = uEdgeFin.x * smoothstep(1.0 - 0.6 * uEdgeFin.x, 1.0, bx);
  ground *= mix(vec3(1.0), mix(vec3(1.0, 0.78, 0.4), vec3(0.35, 0.45, 0.9), smoothstep(0.55, 1.0, ht)), smoothstep(0.05, 0.4, ht));
  diffuseColor.rgb = mix(diffuseColor.rgb, ground, finG);
  wpH *= 1.0 - finG * 0.85;
  wpScale *= 1.0 - finG;
  finEdge = step(0.0, fu) * smoothstep(uEdgeFin.y + 0.015, uEdgeFin.y - 0.015, fu) * smoothstep(0.9, 1.0, acF);
  // ---- polished steel (flats after the temper / polish, and the finished piece) ----
  polK = uFlat * smoothstep(uPolU - 0.01, uPolU + 0.01, vWp.x);
  if (polK > 0.001) {
    vec2 Q = vec2(vSf.x, vSf.y);
    // steel tier: common = grey bloomery iron with slag streaks, fine = clean bright, master = damascus
    float slag = (1.0 - smoothstep(0.0, 0.8, uSteel)) * smoothstep(0.62, 0.9, wn(vec2(Q.x * 60.0, Q.y * 700.0))) * 0.35;
    vec2 wq = Q * vec2(1.0, 1.0) + vec2(0.0, 0.004 * (wn(Q * 60.0) - 0.5) + 0.0025 * (wn(Q * 170.0 + 4.0) - 0.5) + 0.0016 * sin(Q.x * 95.0));
    float dam = 0.5 + 0.5 * sin(wq.y * 1150.0 + 9.0 * wn(wq * 38.0) + 2.0 * sin(wq.x * 210.0));
    dmK = smoothstep(1.3, 2.0, uSteel);
    vec3 steel = mix(vec3(0.5, 0.5, 0.5), vec3(0.64, 0.68, 0.74), smoothstep(0.0, 1.0, uSteel)) * (1.0 - slag);
    steel *= mix(1.0, 0.74 + 0.36 * dam, dmK);
    float lng = wh(vec2(floor(vWp.y * 260.0 + vWp.z * 7.0), 5.0));     // fine polish lines along the blade
    // brushed steel (look A): fine lengthwise streaks, broken up along the blade
    float brush = 0.55 * wh(vec2(floor(vSf.y * 2600.0), 6.0)) + 0.45 * wn(vec2(vSf.y * 900.0, vSf.x * 6.0));
    steel *= 0.96 + 0.06 * lng + 0.05 * uCrisp * (brush - 0.5);
    // temper oxide (thin film over the polish): soft bands by the peak temperature
    float tu = clamp((vWp.x - uPolU) / max(1e-3, 0.985 - uPolU), 0.0, 1.0);
    vec3 ox = texture2D(uTemperTex, vec2(clamp(edP, 0.02, 0.98), tu)).rgb;
    float film = clamp(distance(ox, vec3(0.80, 0.80, 0.78)) * 3.0, 0.0, 1.0) * uOxide;
    steel = mix(steel, ox * mix(1.0, 0.8 + 0.3 * dam, dmK), film);
    // fuller: a satin channel
    steel *= 1.0 - 0.16 * vSf.z;
    // bevel vs flat: the grind line between them (wavy when the grind was poor)
    float bl = uCrisp > 0.5 ? 0.568 : 0.54;   // the crisp section's bevel line (shape.js CRISP_B)
    float bevelA = smoothstep(bl - 0.02 + wav, bl + 0.02 + wav, edP) * step(0.001, edP);
    steel *= 1.0 + 0.07 * bevelA - 0.25 * (1.0 - 0.6 * uCrisp) * exp(-(((edP - bl - wav) / 0.012) * ((edP - bl - wav) / 0.012))) * step(0.001, edP);
    diffuseColor.rgb = mix(diffuseColor.rgb, steel, polK);
    polR = mix(mix(0.3, 0.16, smoothstep(0.0, 1.0, uSteel)), 0.13, dmK) + 0.05 * (dam - 0.5) * dmK + 0.06 * vSf.z + 0.03 * bevelA + 0.14 * (1.0 - uBevelQ) + 0.08 * film;
    polR += uCrisp * (0.07 + 0.12 * (brush - 0.5));   // brushed, not a mirror
    wpH *= 1.0 - polK * 0.92;
    wpScale *= 1.0 - polK;
  }
  // gouges stay dark through the polish
  diffuseColor.rgb *= 1.0 - 0.75 * finGouge * polK;
  // quench crack: a jagged dark hairline in from the edge
  if (uCrack.x > 0.0) {
    float off = (wh(vec2(floor(edP * 14.0), 4.0)) - 0.5) * 0.004 + edP * 0.006;
    crackK = (1.0 - smoothstep(0.0006, 0.0018, abs(vWp.x * uLen - uCrack.x * uLen - off))) * smoothstep(1.0 - 0.75 * uCrack.y - 0.05, 1.0 - 0.75 * uCrack.y, edP);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.008), crackK);
  }
  // burnt steel: a scatter of small pits
  if (uBurn > 0.0) {
    vec2 pv = vor(P / 0.0028);
    pitK = (1.0 - smoothstep(0.12, 0.32, pv.x)) * step(1.0 - uBurn * 0.55, pv.y) * smoothstep(0.25, 0.6, wn(P * 18.0) + uBurn * 0.3);
    diffuseColor.rgb *= 1.0 - 0.7 * pitK;
    wpH -= pitK * 0.00012;
  }
  // runes: engraved grooves (+ frost rime creeping out of them)
  if (uRuneOn > 0.5) {
    vec2 ruv = vec2(vSf.x / uLen, vSf.y / (2.0 * uRuneZ) + 0.5);
    runeM = texture2D(uRuneTex, ruv).rg;
    diffuseColor.rgb *= 1.0 - 0.8 * runeM.r;
    wpH -= runeM.r * 0.00035;
    if (uRuneEl < 0.5 && uRime > 0.0) {
      float rn = wn(P * 520.0) * 0.6 + wn(P * 150.0 + 2.0) * 0.4;
      float src = runeM.g * 1.3 + smoothstep(0.88, 1.0, edP) * 0.9;
      rimeK = smoothstep(0.55, 0.85, src * uRime + rn * 0.55 - 0.25) * uRime;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.88, 0.96) * (0.8 + 0.3 * rn), rimeK * 0.85);
    }
  }
}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.55, 0.85, clamp(wpScale + smoothstep(400.0, 700.0, wpT), 0.0, 1.0));
roughnessFactor = mix(roughnessFactor, clamp(0.24 + 0.2 * (finScr - 0.5) + 0.3 * finGouge, 0.12, 0.6), finG);
roughnessFactor = mix(roughnessFactor, clamp(polR + 0.03 * (finScr - 0.5) * finG + 0.3 * finGouge, 0.08, 0.7), polK);
roughnessFactor = mix(roughnessFactor, 0.9, max(crackK, pitK * 0.7)); roughnessFactor = mix(roughnessFactor, 0.6, rimeK); roughnessFactor = mix(roughnessFactor, 0.5, runeM.r * 0.6);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = mix(0.5, 0.2, clamp(wpScale + smoothstep(400.0, 700.0, wpT), 0.0, 1.0));   // forge scale: an oxide skin, not bare metal
metalnessFactor = mix(metalnessFactor, 1.0, max(finG, polK));
metalnessFactor = mix(metalnessFactor, 0.0, max(crackK, rimeK * 0.8));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (uCrisp > 0.5) { vec3 fdx = dFdx(vViewPosition), fdy = dFdy(vViewPosition); vec3 fn = normalize(cross(fdx, fdy)); normal = dot(fn, normal) < 0.0 ? -fn : fn; }   // faceted: hard bevel lines
normal = wpBump(-vViewPosition, normal, vec2(dFdx(wpH), dFdy(wpH)), faceDirection);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
{ // glowing steel: its own radiance dominates; reflections and lit diffuse fade out as it heats
  float hk = smoothstep(560.0, 860.0, wpT);
  reflectedLight.directSpecular *= 1.0 - 0.92 * hk; reflectedLight.indirectSpecular *= 1.0 - 0.95 * hk;
  reflectedLight.directDiffuse *= 1.0 - 0.8 * hk; reflectedLight.indirectDiffuse *= 1.0 - 0.8 * hk;
  // polished steel: the warm room in its reflection is cooled and desaturated so it reads as steel, not copper
  // (bright ground bevels too; warm direct light on steel keeps only a hint of its hue)
  float stK = max(polK, finG * 0.85);
  vec3 rs = reflectedLight.indirectSpecular; float rl = dot(rs, vec3(0.3, 0.5, 0.2));
  reflectedLight.indirectSpecular = mix(rs, vec3(rl) * mix(vec3(0.78, 0.94, 1.25), vec3(1.0, 0.99, 0.97), uCrisp), stK);   // finished: near-neutral steel grey, not a blue band
  vec3 ds = reflectedLight.directSpecular; float dl = dot(ds, vec3(0.3, 0.5, 0.2));
  reflectedLight.directSpecular = mix(ds, vec3(dl) * mix(vec3(0.9, 0.98, 1.14), vec3(1.0, 0.99, 0.97), uCrisp), 0.92 * stK);
  { // look B: the fuller of a finished blade reflects neutral grey (it caught the cold rim as a blue band down the blade)
    float fz = uCrisp * smoothstep(0.15, 0.6, vSf.z);
    reflectedLight.directSpecular = mix(reflectedLight.directSpecular, vec3(dot(reflectedLight.directSpecular, vec3(0.3, 0.5, 0.2))) * 0.8, fz);
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(dot(reflectedLight.indirectSpecular, vec3(0.3, 0.5, 0.2))) * 0.85, fz);
  }
  if (uStudio > 0.0) { // cool overhead softbox in the reflection: polished steel reads silver, not dark navy
    vec3 rW = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
    vec3 rV = reflect(-normalize(vViewPosition), normal);
    float box = smoothstep(-0.05, 0.45, rW.y) * (0.55 + 0.45 * smoothstep(0.35, 0.85, rW.y)) + (0.16 + 0.34 * uCrisp) * smoothstep(0.5, 0.98, rV.z) * (0.7 + 0.3 * smoothstep(-0.3, 0.4, rV.y));   // final tune: crisp flats get more of the frontal card (a dark flat went navy in the grade)   // + a soft frontal fill (a card near the viewer)
    float strk = uCrisp > 0.5 ? 0.7 + 0.6 * wh(vec2(floor(vSf.y * 1800.0), 8.0)) : 1.0;   // brushed: the softbox breaks into streaks
    reflectedLight.indirectSpecular += mix(vec3(0.62, 0.72, 0.86), vec3(0.8, 0.8, 0.8), uCrisp) * box * strk * (1.0 - 0.45 * uCrisp) * uStudio * stK * (1.0 - 0.8 * roughnessFactor) * (1.0 - hk);
  } }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float ac = vWp.w;
vec3 Vv = normalize(vViewPosition);
if (uHot > 0.5) { // temperature field: segment heat, a hotter thick core along the ridge, cooler thin edges
  float Tl = wpT - 60.0 * ac * ac - 80.0 * pow(max(0.0, ac), 4.0) - 150.0 * smoothstep(0.84, 1.0, ac) + 40.0 * (1.0 - ac) * smoothstep(850.0, 1050.0, wpT);
  Tl += 95.0 * exp(-((ac / 0.16) * (ac / 0.16))) * smoothstep(0.1, 0.2, vWp.x) + 70.0 * exp(-((ac / 0.025) * (ac / 0.025))) * smoothstep(0.12, 0.2, vWp.x);  // yellow core + crisp ridge line
  Tl += (wn(P * 28.0) - 0.5) * 90.0 + (wn(P * 90.0 + 3.0) - 0.5) * 45.0;         // broad heat mottling
  // forge scale: flaky islands (~1.5 cm warped discs) on 15..30 % of the surface, more where the
  // steel is cooler; each flake is darker (the oxide skin insulates and radiates less) with a thin
  // bright rim where it lifts and fresh steel shows
  float coolK = smoothstep(1050.0, 720.0, Tl);
  vec2 sq = P / 0.0075 + vec2(wn(P * 55.0), wn(P * 55.0 + 7.0)) * 1.5 + vec2(wn(P * 190.0), wn(P * 190.0 + 3.0)) * 0.35;   // torn, irregular flakes
  vec2 ov = vor(sq);
  float cover = mix(0.02, 0.1, coolK);   // final tune: fine, sparse flakes, mostly where the steel is cooler
  float sel = step(1.0 - cover, ov.y);
  float rad = 0.34 + 0.16 * fract(ov.y * 13.7) + (wn(P * 260.0) - 0.5) * 0.22;
  float flakeI = (1.0 - smoothstep(rad - 0.14, rad, ov.x)) * sel;
  float flakeRim = exp(-(((ov.x - rad) / 0.03) * ((ov.x - rad) / 0.03))) * sel * smoothstep(0.35, 0.65, wn(P * 140.0 + 2.0));   // rim only where the flake lifts
  float crackL = (1.0 - smoothstep(0.0, 0.05, abs(wn(P * 160.0 + ov.y * 5.0) - 0.5))) * flakeI;  // fine cracks in the flake
  float facet = (1.0 - dimple) * marks;
  float du = (vWp.x - uFlash.x) * uLen;                    // meters from the strike along the blade
  float nearHit = exp(-du * du / (0.09 * 0.09));
  float Te = Tl - flakeI * mix(60.0, 130.0, coolK) + crackL * 30.0 + flakeRim * mix(50.0, 80.0, coolK)
           + facet * (40.0 + 140.0 * nearHit) - 30.0 * (1.0 - facet) * marks;
  // fuller groove (vSf.z): the thinner floor loses heat to the tool and reads darker; its lips glow
  Te += -220.0 * smoothstep(0.2, 0.75, vSf.z) + 50.0 * smoothstep(0.03, 0.2, vSf.z) * (1.0 - smoothstep(0.25, 0.55, vSf.z));
  wpScale = max(wpScale, flakeI * 0.8);
  // small dark flecks of stuck scale (only a sprinkle)
  float fleck = smoothstep(0.9, 0.96, wn(P * 220.0 + 11.0)) * smoothstep(0.66, 0.82, wn(P * 40.0 + 5.0));
  Te -= fleck * mix(50.0, 110.0, coolK) * (0.3 + 0.7 * coolK);
  float fq = (vWp.x - uFlash.x) / uFlash.z; float fl = uFlash.y * exp(-fq * fq) * exp(-ac * ac * 1.5);
  Te += min(fl, 8.0) * 14.0;
  Te += 14.0 * sin(uTime * 9.0 + P.x * 70.0 + 3.0 * wn(P * 40.0 + uTime * 0.6)) * smoothstep(800.0, 1000.0, Tl);   // faint heat shimmer
  // strong saturated black-body ramp (C): black-red -> blood red -> cherry -> orange-red -> orange
  // -> yellow-orange -> yellow -> white. Low in green below yellow on purpose: ACES lifts bright
  // orange toward yellow, so only the strike core is allowed to reach yellow-white.
  vec3 c;
  if (Te < 640.0) c = mix(vec3(0.0), vec3(0.3, 0.004, 0.0), smoothstep(470.0, 640.0, Te));
  else if (Te < 760.0) c = mix(vec3(0.3, 0.004, 0.0), vec3(1.0, 0.025, 0.0), (Te - 640.0) / 120.0);
  else if (Te < 900.0) c = mix(vec3(1.0, 0.025, 0.0), vec3(1.0, 0.075, 0.004), (Te - 760.0) / 140.0);
  else if (Te < 1010.0) c = mix(vec3(1.0, 0.075, 0.004), vec3(1.0, 0.17, 0.014), (Te - 900.0) / 110.0);
  else if (Te < 1110.0) c = mix(vec3(1.0, 0.17, 0.014), vec3(1.0, 0.32, 0.045), (Te - 1010.0) / 100.0);
  else if (Te < 1240.0) c = mix(vec3(1.0, 0.32, 0.045), vec3(1.0, 0.56, 0.17), (Te - 1110.0) / 130.0);
  else c = mix(vec3(1.0, 0.56, 0.17), vec3(1.0, 0.86, 0.62), clamp((Te - 1240.0) / 160.0, 0.0, 1.0));
  // radiance: steep (Stefan-Boltzmann-ish), strong HDR at forging heat so bloom wraps the blade
  float I = pow(max(0.0, Te - 480.0) / 560.0, 2.7) * 2.3;   // look A: steep, so the piece reads as a gradient (dull red ends, orange body, yellow core), not one slab
  float face = 0.62 + 0.5 * sqrt(max(dot(normal, Vv), 0.0));   // the two bevel faces read apart
  I *= 1.0 - 0.7 * smoothstep(0.25, 0.8, vSf.z);               // fuller floor: a shadowed channel even when white-hot
  // uDim: public glow gain (minigames boost it); compressed above 1 so boosts never blow out
  float dimK = uDim > 1.0 ? sqrt(uDim) : uDim;
  float rimG = (1.0 - abs(dot(normal, Vv))); rimG *= rimG;   // final tune: soft glow outline at grazing angles
  totalEmissiveRadiance += c * I * (face + 0.45 * rimG) * dimK + vec3(1.0, 0.9, 0.7) * min(fl, 8.0) * 0.06;
}
// honed edge: a thin bright line heel -> tip (edgePolish), and the travelling glint
if (uFinOn > 0.5) {
  float spec = 0.55 + 0.45 * pow(max(0.0, 1.0 - abs(dot(normal, Vv))), 1.5);
  float gd = (vWp.x - uGlint.x) * uLen;
  float gl = uGlint.y * exp(-gd * gd / 0.0004) * smoothstep(0.9, 1.0, ac);
  totalEmissiveRadiance += vec3(0.86, 0.94, 1.0) * finEdge * uEdgeFin.z * spec * 2.2 + vec3(0.95, 0.98, 1.0) * gl * 14.0;
  // finished steel: a crisp cool edge highlight (grazing angles brighten it) so the silhouette reads as honed steel
  totalEmissiveRadiance += vec3(0.62, 0.78, 1.0) * uFlat * smoothstep(0.94, 0.995, ac) * (0.12 + 0.55 * ((1.0 - abs(dot(normal, Vv))) * (1.0 - abs(dot(normal, Vv))))) * uEdgeFin.z * (1.0 - uCrisp);
  // finished (crisp): a thin bright line along the honed edge, steady from any angle
  totalEmissiveRadiance += vec3(0.85, 0.92, 1.0) * uCrisp * uFlat * smoothstep(0.97, 0.995, ac) * (0.22 + 0.5 * (1.0 - abs(dot(normal, Vv)))) * uEdgeFin.z;
  // temper film reads by its own hue even in orange firelight (a small lift)
  if (polK > 0.001 && uOxide > 0.0) {
    float tu = clamp((vWp.x - uPolU) / max(1e-3, 0.985 - uPolU), 0.0, 1.0);
    vec3 ox = texture2D(uTemperTex, vec2(clamp(ac, 0.02, 0.98), tu)).rgb;
    float film = clamp(distance(ox, vec3(0.80, 0.80, 0.78)) * 3.0, 0.0, 1.0) * uOxide * polK;
    totalEmissiveRadiance += ox * ox * film * 0.3;
  }
  // rune glow: the element colour in the groove + a soft halo, an inner pulse running along the blade
  if (uRuneOn > 0.5) {
    float lv = 0.0, bd = 9.0;
    for (int i = 0; i < 6; i++) { float dd = abs(vSf.x - uRuneX[i]); if (dd < bd) { bd = dd; lv = uRuneLv[i]; } }
    lv = lv / (1.0 + 0.3 * lv);   // look A: flares compress, so runes stay crisp cuts instead of blooming blobs
    if (lv > 0.001) {
      vec2 ruv = vec2(vSf.x / uLen, vSf.y / (2.0 * uRuneZ) + 0.5);
      if (uRuneEl > 0.5 && uRuneEl < 1.5) ruv += vec2(0.0012 * sin(uTime * 11.0 + vSf.y * 380.0), 0.01 * sin(uTime * 7.0 + vSf.x * 240.0)) * 0.6;   // heat shimmer
      vec2 rm = texture2D(uRuneTex, ruv).rg;
      float pulse = 0.72 + 0.28 * sin(uTime * 2.4 - vSf.x * 42.0);
      vec3 col = uRuneCol;
      float core = rm.r * rm.r;
      vec3 e;
      if (uRuneEl < 0.5) {            // frost: steady pale blue-white
        e = col * (rm.r * 1.7 + rm.g * 0.22) * pulse + vec3(0.8, 0.93, 1.0) * core * 0.12;
        e += vec3(0.7, 0.85, 1.0) * rimeK * 0.12 * (0.5 + 0.5 * sin(uTime * 3.0 + vSf.x * 300.0));
      } else if (uRuneEl < 1.5) {     // fire: ember flicker, deep red halo
        float fk = 0.65 + 0.35 * wn(vec2(vSf.x * 90.0 - uTime * 3.5, uTime * 4.0));
        e = (col * rm.r * 1.6 + vec3(1.0, 0.18, 0.03) * rm.g * 0.45) * fk * pulse + vec3(1.0, 0.75, 0.35) * core * 0.6 * fk;
      } else {                        // lightning: white-violet, tiny bright crawlers
        float cr = pow(max(0.0, wn(vec2(vSf.x * 300.0 - uTime * 28.0, vSf.y * 300.0 + uTime * 9.0))), 6.0) * 6.0;
        float fl2 = 0.8 + 0.4 * step(0.86, wh(vec2(floor(uTime * 14.0), 9.0)));
        e = (col * (rm.r * 1.4 + rm.g * 0.3) + vec3(0.95, 0.9, 1.0) * rm.r * cr) * fl2 * pulse + vec3(1.0) * core * 0.6;
      }
      totalEmissiveRadiance += e * lv;
    }
  }
}`);
  };
  m.customProgramCacheKey = () => 'workpiece';
  return m;
}

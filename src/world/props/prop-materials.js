// Materials for props that the shared set (world/materials.js) does not cover.
// pm.<name> after initPropMaterials(). Shader-driven ones expose uniforms:
//   pm.coal.userData.u     { uHeat, uTime }            coal bed glow (dark crust, orange cracks, white core)
//   pm.liquid.userData.u   { uTime, uRipple, uRipple2 } quench surface (ripple: x, z, startTime, strength)
//   pm.ore[el].userData.u  { uGlow }                    frost / fire / lightning crystal glow
// Textures come from public/textures (manifest) with meter UVs: repeat = 1 / worldSize.
import * as THREE from 'three';
import manifest from '../../../public/textures/manifest.json';
import { assets } from '../../core/assets.js';
import { LANTERNS } from '../decor.js';
const LIQ_LIGHTS = 10;

export const pm = {};
const loader = new THREE.TextureLoader();

function tex(path, srgb, rep) {
  const t = new THREE.Texture();
  assets.track(new Promise((res) => loader.load(path, (img) => {
    t.image = img.image; t.needsUpdate = true; res(t);
  }, undefined, () => res(null))), path);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  t.anisotropy = 8;
  return t;
}

// Standard material with the manifest texture set `name` (if it exists), else plain color.
function pbr(name, { color = 0xffffff, fb = null, roughness = 1, metalness = 0, scale = 1, normal = 1, noRough = false, ...rest } = {}) {
  const e = manifest[name];
  const m = new THREE.MeshStandardMaterial({ color: e || fb === null ? color : fb, roughness, metalness, ...rest });
  if (e) {
    const rep = 1 / (e.worldSize * scale);
    m.map = tex(e.albedo, true, rep);
    m.normalMap = tex(e.normal, false, rep);
    m.normalScale.set(normal, normal);
    if (!noRough) m.roughnessMap = tex(e.rough, false, rep);
  }
  m.name = name;
  return m;
}

const NOISE_GLSL = /* glsl */`
float hs_h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hs_n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hs_h(i+vec3(0,0,0)),hs_h(i+vec3(1,0,0)),f.x), mix(hs_h(i+vec3(0,1,0)),hs_h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hs_h(i+vec3(0,0,1)),hs_h(i+vec3(1,0,1)),f.x), mix(hs_h(i+vec3(0,1,1)),hs_h(i+vec3(1,1,1)),f.x),f.y), f.z); }
float hs_fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * hs_n(p); p *= 2.03; a *= 0.5; } return s; }
`;

export function initPropMaterials() {
  if (pm.ready) return pm;
  Object.assign(pm, {
    // --- metals ---
    steel: anvilSteel(),
    ironTool: pbr('iron', { color: 0x9a948e, roughness: 0.72, metalness: 0.8 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc89a48, roughness: 0.32, metalness: 0.9, emissive: 0x1a0d02 }),
    blade: pbr('iron', { color: 0xe8eaee, roughness: 0.3, metalness: 0.85, scale: 2, normal: 0.08 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xe0b050, roughness: 0.25, metalness: 1, emissive: 0x201000 }),
    coin: new THREE.MeshStandardMaterial({ color: 0xe8b850, roughness: 0.3, metalness: 1, emissive: 0x2a1500 }),
    // --- stone / earth ---
    sandstone: pbr('sandstone', { fb: 0x8a7e6c, color: 0x5e5c5a, roughness: 1, scale: 0.6 }),
    stoneTop: pbr('sandstone', { color: 0x8a8e94, roughness: 0.9, scale: 0.7 }),
    whet: new THREE.MeshStandardMaterial({ color: 0x55606a, roughness: 0.55 }),
    // --- organics ---
    endgrain: pbr('endgrain', { fb: 0x5a3c26, color: 0xffffff, roughness: 1, scale: 0.55 }),
    straw: pbr('straw', { fb: 0xa08040, color: 0xc8b490, roughness: 1, scale: 0.6 }),
    burlap: pbr('burlap', { fb: 0x7a6448, color: 0x9a8a78, roughness: 1, scale: 0.4 }),
    rope: pbr('rope', { fb: 0x9a8460, color: 0xd0b890, roughness: 1, scale: 0.25 }),
    redCloth: pbr('red_cloth', { fb: 0x6a1010, color: 0xd01c1c, roughness: 1, scale: 0.5 }),
    velvet: new THREE.MeshStandardMaterial({ color: 0x1a1640, roughness: 0.95 }),
    parchment: pbr('parchment', { color: 0xf0e0c0, roughness: 0.9 }),
    book: pbr('leather', { color: 0x7a2a1a, roughness: 0.8 }),
    wax: new THREE.MeshStandardMaterial({ color: 0xeadcc0, roughness: 0.55, emissive: 0x2a1000 }),
    ink: new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.15 }),
    feather: new THREE.MeshStandardMaterial({ color: 0xece4d4, roughness: 0.9, side: THREE.DoubleSide }),
    ash: new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 1 }),
    mortar: new THREE.MeshStandardMaterial({ color: 0x1c1714, roughness: 1 }),
    firebrick: pbr('forge_brick', { color: 0x4a4240, roughness: 1, scale: 0.6 }),
    charcoalLump: new THREE.MeshStandardMaterial({ color: 0x141312, roughness: 0.7 }),
    woodLight: pbr('planks', { color: 0xd8b088, roughness: 1, scale: 0.6 }),
    bark: pbr('beam', { color: 0x806048, roughness: 1, scale: 0.7 }),
    hide: pbr('leather', { color: 0x9a7048, roughness: 0.95, scale: 1.6 }),
    grip: pbr('leather', { color: 0x5a3420, roughness: 0.75, scale: 0.3 }),
    pottery: new THREE.MeshStandardMaterial({ color: 0x6a4228, roughness: 0.85 }),
    snowCap: new THREE.MeshStandardMaterial({ color: 0xe8f0ff, roughness: 0.75 }),
    // --- lights (emissive, bloom) ---
    flame: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.62, 0.22).multiplyScalar(6), toneMapped: false }),
    lanternGlass: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.4, 0.1).multiplyScalar(1.7) }),
    // --- shader-driven ---
    fireboxGlow: fireboxGlow(),
    coal: coalMaterial(),
    liquid: liquidMaterial(),
    ore: { frost: oreMaterial(0x16405e, [0.2, 0.65, 1.0]), fire: oreMaterial(0x5a1404, [1.0, 0.32, 0.04]), lightning: oreMaterial(0x2c2058, [0.6, 0.45, 1.0]) },
    billet: {
      common: pbr('iron', { color: 0x9a8678, roughness: 0.9, metalness: 0.25, scale: 0.5, normal: 1.4 }),
      fine: pbr('iron', { color: 0xbfc0c6, roughness: 0.34, metalness: 0.72, scale: 0.6, normal: 0.35 }),
      master: damascus(),
    },
    soot: sootDecal(),
  });
  for (const [k, m] of Object.entries(pm)) if (m?.isMaterial && !m.name) m.name = `prop-${k}`;
  pm.ready = true;
  for (const m of Object.values(pm.billet)) m.envMapIntensity = 2.2; // iron map is dark; let the env lift them
  pm.blade.envMapIntensity = 3.2;
  pm.blade.map = null; pm.blade.color.set(0xb8bcc4); pm.blade.metalness = 0.7; // iron albedo map read as black on blades
  pm.swordBlade = swordBlade();
  pm.ironTool.envMapIntensity = 2.2;
  pm.steel.envMapIntensity = 1.6;
  return pm;
}

// Anvil steel (Part F owns this): the face and worn edges are dark, smooth, heavy steel (flattened
// normal map, fine scratches along the face, small dings), not a bright mirror; the body is dark
// pitted iron; grime in the creases.
function anvilSteel() {
  const m = pbr('iron', { color: 0x9a948e, roughness: 1, metalness: 0.75, scale: 0.7, normal: 0.8 });
  m.name = 'anvilSteel';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float wear;\nattribute float grime;\nvarying float vWear;\nvarying float vGrime;\nvarying vec3 vLP;\nvarying vec3 vLN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = wear; vGrime = grime; vLP = position; vLN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vWear;\nvarying float vGrime;\nvarying vec3 vLP;\nvarying vec3 vLN;\n${NOISE_GLSL}
        float avFace; float avH;
        vec3 avBump(vec3 sp, vec3 sn, vec2 dH, float fd){ vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, sn), r2 = cross(sn, sx);
          float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dH.x * r1 + dH.y * r2); vec3 nb = abs(det) * sn - g; return dot(nb, nb) > 1e-20 ? normalize(nb) : sn; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          avFace = smoothstep(0.9, 0.98, vLN.y) * smoothstep(0.4, 0.65, vWear);
          float sc = hs_n(vec3(vLP.x * 18.0, vLP.z * 1400.0, 1.0)) * hs_n(vec3(vLP.x * 6.0, vLP.z * 90.0, 4.0));
          float sc2 = hs_n(vec3((vLP.x + vLP.z) * 900.0, (vLP.x - vLP.z) * 14.0, 7.0));
          float scr = smoothstep(0.42, 0.62, sc) + smoothstep(0.78, 0.9, sc2) * 0.6;
          float ding = smoothstep(0.8, 0.9, hs_n(vLP * 160.0)) * smoothstep(0.45, 0.7, hs_n(vLP * 23.0));
          avH = (scr * 0.00004 - ding * 0.0003) * avFace;
          vec3 base = diffuseColor.rgb * 0.6;
          vec3 worn = vec3(0.24, 0.235, 0.23) * (0.9 + 0.25 * scr) * (1.0 - ding * 0.35);
          diffuseColor.rgb = mix(base, worn, clamp(vWear * 0.85, 0.0, 1.0));
          diffuseColor.rgb *= 1.0 - vGrime * 0.7;
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor * 0.95, 0.32, vWear);
        roughnessFactor = mix(roughnessFactor, 0.24 + 0.14 * hs_n(vLP * vec3(9.0, 40.0, 300.0)), avFace);
        roughnessFactor = mix(roughnessFactor, 1.0, vGrime * 0.6);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(0.45, 0.8, clamp(vWear, 0.0, 1.0));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mix(normal, nonPerturbedNormal, clamp(vWear * 1.1, 0.0, 0.92)));
        normal = avBump(-vViewPosition, normal, vec2(dFdx(avH), dFdy(avH)), faceDirection);`);
  };
  m.customProgramCacheKey = () => 'anvilSteel2';
  return m;
}

function coalMaterial() {
  const u = { uHeat: { value: 0.75 }, uTime: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ color: 0x131111, roughness: 1, metalness: 0.0, emissive: 0xffffff, envMapIntensity: 0.1 }); // look B: darker, no grey facet sheen
  m.name = 'coalBed';
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aHot;\nattribute float aSeed;\nvarying float vHot;\nvarying float vSeed;\nvarying vec3 vLoc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHot = aHot; vSeed = aSeed; vLoc = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uHeat;\nuniform float uTime;\nvarying float vHot;\nvarying float vSeed;\nvarying vec3 vLoc;\n${NOISE_GLSL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 p = vLoc * 22.0 + vSeed * 13.0;
          float n = hs_fbm(p);
          float crack = 1.0 - smoothstep(0.0, 0.09, abs(n - 0.5));          // thin glowing veins
          float flick = 0.8 + 0.35 * hs_n(vec3(vSeed * 7.0, uTime * 1.7, 0.0)) + 0.1 * sin(uTime * 9.0 + vSeed * 30.0);
          float heat = clamp(uHeat * vHot * flick, 0.0, 1.4);
          float core = smoothstep(0.55, 1.1, heat);
          // dark crust on top of each lump (faces up and out), glowing in the cracks and underneath
          float crust = smoothstep(0.15, 0.85, hs_fbm(p * 0.45 + 3.0)) * (0.55 + 0.45 * smoothstep(-0.2, 0.8, normalize(vLoc).y));
          // look B: the cracks and the deep bed keep glowing on low coals (temper): an ember floor under the crust
          float ember = clamp(max(uHeat, 0.6) * vHot * flick, 0.0, 1.2);
          float deep = smoothstep(0.3, -0.6, normalize(vLoc).y);
          float t = clamp(max(heat * (0.18 + 1.0 * crack), ember * (0.12 + 0.75 * crack + 0.35 * deep)) * (1.0 - 0.75 * crust) + core * (0.45 + 0.35 * n) * (1.0 - 0.6 * crust), 0.0, 1.35);
          vec3 c1 = vec3(0.3, 0.02, 0.0), c2 = vec3(1.0, 0.2, 0.02), c3 = vec3(1.0, 0.5, 0.12), c4 = vec3(1.0, 0.76, 0.38);
          vec3 col = t < 0.4 ? mix(vec3(0.0), c1, t / 0.4) : t < 0.8 ? mix(c1, c2, (t - 0.4) / 0.4) : t < 1.15 ? mix(c2, c3, (t - 0.8) / 0.35) : mix(c3, c4, (t - 1.15) / 0.2);
          totalEmissiveRadiance = col * (0.25 + 3.2 * t * t);
          diffuseColor.rgb *= 1.0 - 0.6 * clamp(t, 0.0, 1.0);
        }`);
  };
  m.customProgramCacheKey = () => 'coalBed';
  return m;
}

// Firebox walls: sooty brick that glows hot near the coals (shares the coal uHeat uniform).
function fireboxGlow() {
  const m = pbr('forge_brick', { color: 0x3a3230, roughness: 1, scale: 0.6 });
  m.name = 'fireboxGlow';
  m.onBeforeCompile = (s) => {
    s.uniforms.uHeat = pm.coal?.userData.u.uHeat || { value: 0.8 };
    s.uniforms.uTime = pm.coal?.userData.u.uTime || { value: 0 };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP2;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP2 = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uHeat; uniform float uTime; varying vec3 vWP2;\n${NOISE_GLSL}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float h = clamp((vWP2.y - 0.8) / 0.9, 0.0, 1.0);
          float n = hs_fbm(vWP2 * 6.0 + vec3(0.0, -uTime * 0.25, 0.0));
          float g = (1.0 - h) * (1.0 - h) * smoothstep(0.25, 0.85, n) * uHeat;
          totalEmissiveRadiance += vec3(1.0, 0.2, 0.03) * g * 0.55;
        }`);
  };
  m.customProgramCacheKey = () => 'fireboxGlow';
  return m;
}

function liquidMaterial() {
  const u = {
    uTime: { value: 0 },
    uRipple: { value: new THREE.Vector4(0, 0, -100, 0) },
    uRipple2: { value: new THREE.Vector4(0, 0, -100, 0) },
    uWarmDir: { value: new THREE.Vector3(0.85, 0.3, -0.4).normalize() },
    // reflected lights: xyz + apparent size (m); fire mouth first, then the lanterns
    uLiqL: { value: [new THREE.Vector4(0.6, 1.0, -2.75, 0.32), ...LANTERNS.slice(0, LIQ_LIGHTS - 1).map((l) => new THREE.Vector4(l.pos[0] + (l.n ? l.n[0] * 0.15 : 0), l.pos[1] - (l.hang ? 0.15 : 0), l.pos[2] + (l.n ? l.n[1] * 0.15 : 0), 0.045))] },
    uLiqC: { value: [new THREE.Color(7, 2.2, 0.45), ...LANTERNS.slice(0, LIQ_LIGHTS - 1).map(() => new THREE.Color(5, 3.0, 1.1))] },
  };
  while (u.uLiqL.value.length < LIQ_LIGHTS) { u.uLiqL.value.push(new THREE.Vector4(0, -50, 0, 0.01)); u.uLiqC.value.push(new THREE.Color(0, 0, 0)); }
  const m = new THREE.MeshStandardMaterial({ color: 0x0a1a26, roughness: 0.05, metalness: 0.0, envMapIntensity: 1.4 });
  m.name = 'quenchLiquid';
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform vec4 uRipple; uniform vec4 uRipple2; uniform vec3 uWarmDir; varying vec3 vWP;
        uniform vec4 uLiqL[${LIQ_LIGHTS}]; uniform vec3 uLiqC[${LIQ_LIGHTS}];
        float hs_wave(vec2 p){
          float h = 0.0;
          h += sin(dot(p, vec2(0.8, 0.6)) * 9.0 + uTime * 0.9) * 0.0012;
          h += sin(dot(p, vec2(-0.5, 0.9)) * 14.0 + uTime * 1.3) * 0.0008;
          h += sin(dot(p, vec2(0.95, -0.3)) * 23.0 - uTime * 1.7) * 0.0004;
          for (int k = 0; k < 2; k++) {
            vec4 r = k == 0 ? uRipple : uRipple2;
            float age = uTime - r.z;
            if (age > 0.0 && age < 4.0) {
              float d = length(p - r.xy);
              float front = age * 0.45;
              float env = exp(-age * 1.1) * exp(-(((d - front) * 9.0) * ((d - front) * 9.0))) ;
              h += sin((d - front) * 60.0) * env * r.w * 0.006;
            }
          }
          return h;
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 wp = vWP.xz; float e = 0.004;
        float hx = (hs_wave(wp + vec2(e, 0.0)) - hs_wave(wp - vec2(e, 0.0))) / (2.0 * e);
        float hz = (hs_wave(wp + vec2(0.0, e)) - hs_wave(wp - vec2(0.0, e))) / (2.0 * e);
        vec3 nW = normalize(vec3(-hx, 1.0, -hz));
        normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // Fake mirror: the fire mouth and every lantern reflect as soft/sharp spots at their real
          // positions (ripples bend R so they wobble); the rest stays near-black oil/water.
          vec3 V = normalize(vWP - cameraPosition);
          vec3 nW2 = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          vec3 R = reflect(V, nW2);
          float fres = 0.04 + 0.96 * pow(max(0.0, 1.0 - max(dot(-V, nW2), 0.0)), 5.0);
          vec3 acc = vec3(0.0);
          for (int i = 0; i < ${LIQ_LIGHTS}; i++) {
            vec4 L = uLiqL[i];
            vec3 d = L.xyz - vWP; float dist = length(d); d /= dist;
            float s = L.w / dist;
            float c = max(dot(R, d), 0.0);
            float lobe = exp(-(1.0 - c) / (s * s * 0.5));
            acc += uLiqC[i] * (lobe + 0.04 * exp(-(1.0 - c) / (s * s * 8.0)));
          }
          float ceil = smoothstep(0.2, 1.0, R.y);
          // moonlit window on the back wall: a soft cold lobe, so the water reads blue-silver
          { vec3 d = vec3(-2.4, 1.85, -3.6) - vWP; float dist = length(d); d /= dist;
            float s = 0.4 / dist; float c = max(dot(R, d), 0.0);
            acc += vec3(0.1, 0.24, 0.75) * exp(-(1.0 - c) / (s * s * 0.5)); }
          // fire-lit smoke and timber overhead: a broad warm sheen
          vec3 env = acc + vec3(0.16, 0.07, 0.03) * ceil + vec3(0.06, 0.025, 0.01) * (1.0 - ceil) * smoothstep(-0.05, 0.15, R.y) + vec3(0.02, 0.02, 0.03); // + fire-lit walls at the horizon
          totalEmissiveRadiance += env * (0.25 + 0.75 * fres);
        }`);  };
  m.customProgramCacheKey = () => 'quenchLiquid';
  return m;
}

function oreMaterial(color, glow) {
  const u = { uGlow: { value: 1.0 }, uGlowCol: { value: new THREE.Color(...glow) } };
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.12, metalness: 0.2, envMapIntensity: 2.5, transparent: false, flatShading: true });
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow; uniform vec3 uGlowCol;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float ndv = abs(dot(normalize(vViewPosition), normal));
          float inner = pow(max(0.0, ndv), 1.5);           // facing faces glow from within
          float rim = pow(max(0.0, 1.0 - ndv), 3.0);
          totalEmissiveRadiance += uGlowCol * (0.08 + 1.1 * inner * inner + 0.7 * rim) * uGlow;
        }`);
  };
  m.customProgramCacheKey = () => 'ore' + color;
  return m;
}

function damascus() {
  const m = pbr('iron', { color: 0xf0f0f4, roughness: 0.3, metalness: 0.72, scale: 0.6, normal: 0.3 });
  m.color.set(0xc4c4ca);
  m.name = 'damascus';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLoc;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLoc = position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLoc;\n${NOISE_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float w = sin(vLoc.x * 240.0 + hs_fbm(vLoc * 30.0) * 7.0 + vLoc.z * 90.0 + vLoc.y * 160.0);
        diffuseColor.rgb *= 0.45 + 0.55 * smoothstep(-0.2, 0.35, w);`);
  };
  m.customProgramCacheKey = () => 'damascus';
  return m;
}

// Radial soot smudge (alpha-blended dark decal).
function sootDecal() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(128, 150, 10, 128, 140, 128);
  g.addColorStop(0, 'rgba(0,0,0,0.85)'); g.addColorStop(0.55, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  // streaks going up
  for (let i = 0; i < 40; i++) {
    const px = 60 + ((i * 97) % 136), w = 4 + (i % 5) * 3;
    const lg = x.createLinearGradient(0, 256, 0, 0);
    lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(0.5, 'rgba(0,0,0,0.12)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = lg; x.fillRect(px, 0, w, 256);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2 });
}

// Edge wear: a clone of `base` (shared or prop material) whose convex edges read lighter (worn timber)
// or as bright bare metal (iron), so shapes hold up in low light. Curvature comes from screen
// derivatives of the normal divided by those of the position (per meter, so it does not depend on
// distance), broken up by world-space noise. The base material's own shader patch is kept.
const wornCache = new Map();
export function worn(base, kind = 'wood', { lift = 1, amount = 1 } = {}) {
  const key = `${base.uuid}|${kind}|${lift}|${amount}`;
  if (wornCache.has(key)) return wornCache.get(key);
  const m = base.clone();
  m.color.multiplyScalar(lift);
  m.name = `${base.name || 'mat'}-worn-${kind}`;
  const prev = base.onBeforeCompile, prevKey = base.customProgramCacheKey?.bind(base);
  m.userData = { ...base.userData };
  m.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|worn-' + kind + amount;
  const A = amount.toFixed(3);
  const apply = kind === 'iron'
    ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.66, 0.64, 0.62), ewE);
       metalnessFactor = mix(metalnessFactor, 1.0, ewE); roughnessFactor = mix(roughnessFactor, 0.28, ewE);`
    : kind === 'stone'
      ? `diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.45 + 0.03, ewE);`
      : `diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.75 + vec3(0.035, 0.024, 0.012), ewE);
         roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.8, ewE);`;
  m.onBeforeCompile = (s, r) => {
    if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(m, s, r);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vEwW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 ewP = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            ewP = instanceMatrix * ewP;
          #endif
          vEwW = (modelMatrix * ewP).xyz; }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vEwW;
        float ew_h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float ew_n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
          return mix(mix(mix(ew_h(i),ew_h(i+vec3(1,0,0)),f.x), mix(ew_h(i+vec3(0,1,0)),ew_h(i+vec3(1,1,0)),f.x),f.y),
                     mix(mix(ew_h(i+vec3(0,0,1)),ew_h(i+vec3(1,0,1)),f.x), mix(ew_h(i+vec3(0,1,1)),ew_h(i+vec3(1,1,1)),f.x),f.y), f.z); }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        {
          vec3 ewN = normalize(vNormal);
          float ewC = length(fwidth(ewN)) / max(length(fwidth(vViewPosition)), 1e-5);
          float ewNoise = ew_n(vEwW * 9.0) * 0.6 + ew_n(vEwW * 37.0) * 0.4;
          float ewE = smoothstep(6.0, 40.0, ewC) * smoothstep(0.3, 0.62, ewNoise) * ${A};
          ${apply}
        }`);
  };
  wornCache.set(key, m);
  return m;
}

// Finished sword blade: polished steel, a bright ground edge line, a darker satin fuller, fine
// lengthwise polish scratches. Needs the sword geometry's uv = (edge 0..1 across, t 0..1 along).
function swordBlade() {
  const m = new THREE.MeshStandardMaterial({ color: 0x8e949e, roughness: 0.3, metalness: 0.82, envMapIntensity: 1.8 });
  m.name = 'swordBlade';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSb;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSb = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vSb;\n${NOISE_GLSL}\nfloat sbEdge; float sbFull;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        sbEdge = smoothstep(0.72, 0.9, vSb.x);
        sbFull = (1.0 - smoothstep(0.1, 0.2, vSb.x)) * (1.0 - smoothstep(0.62, 0.7, vSb.y));
        float scr = hs_n(vec3(vSb.x * 400.0, vSb.y * 6.0, 0.0));
        diffuseColor.rgb *= (0.9 + 0.15 * scr) * mix(1.0, 0.45, sbFull);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95, 0.96, 1.0), sbEdge);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.45, sbFull), 0.12, sbEdge);')
      ;
  };
  m.customProgramCacheKey = () => 'swordBlade';
  return m;
}

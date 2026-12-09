// Shader patch for shared surfaces (onBeforeCompile): anti-tiling, world-space macro variation,
// soot near the forge, grime at the floor edges, roughness remap (glossy cobble tops).
// patchSurface(material, opts). opts:
//   noTile: true          two-sample offset blend driven by smooth noise (IQ "texture variation")
//   macro: 0.25           large-scale albedo variation strength (world space, ~2 m blobs)
//   macroScale: 0.45      1 / blob size in meters
//   soot: 0.6             darkening near the forge mouth and high up (upper walls, roof)
//   edge: 0.5             floor only: darker, dustier band along the walls
//   rough: [lo, hi, g]    remap texture roughness g-channel: lo + (hi-lo) * pow(r, g)
//   gloss: 0.0            floor: extra smoothness on the tops of stones (bright albedo = top)
//   heightB: true        joints/tops come from the roughness map's B channel (tex-process struct sets:
//                         R stone id, G roughness, B height), not albedo; R gives a per-stone value shift
//   sheen: 0.4           stone tops get smoother (satin) near the forge (floor)
//   joints: 0.5         darken low-albedo areas (mortar joints / gaps) to this factor
//   tint: [r,g,b]         multiply albedo (linear)
//   skyAmb: [r,g,b]       constant cold ambient added (outside surfaces under the night sky)
//   cobble: true          floor: per-stone tint/value, a few worn glossy stones, dust + ash, dark joints
import * as THREE from 'three';
import { ROOM } from '../layout.js';

export const SURF = {
  forge: new THREE.Vector3(0.6, 1.1, -2.9), // forge mouth, world space
};

const COMMON = /* glsl */`
varying vec3 vHsW;
uniform vec3 uHsForge;
float hsHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hsVN(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hsHash(i), hsHash(i + vec2(1, 0)), u.x), mix(hsHash(i + vec2(0, 1)), hsHash(i + vec2(1, 1)), u.x), u.y);
}
float hsFbm(vec2 p) { return hsVN(p) * 0.6 + hsVN(p * 2.13 + 7.1) * 0.3 + hsVN(p * 4.7 + 3.3) * 0.1; }
bool hsSkip = false;
float hsStoneRough = -1.0;
vec4 hsRC = vec4(-1.0); // heightB: the rough map sample, reused by the roughness chunk
vec2 hsOffA = vec2(0.0), hsOffB = vec2(0.0); float hsW = 0.0; vec2 hsDx = vec2(0.0), hsDy = vec2(0.0);
vec4 hsSample(sampler2D s, vec2 uv) {
#ifdef HS_NOTILE
  if (hsSkip) return texture2D(s, uv);
  vec4 a = textureGrad(s, uv + hsOffA, hsDx, hsDy);
  vec4 b = textureGrad(s, uv + hsOffB, hsDx, hsDy);
  return mix(a, b, hsW);
#else
  return texture2D(s, uv);
#endif
}
`;

export function patchSurface(mat, opts = {}) {
  const o = { cobble: false, heightB: false, sheen: 0, joints: 0, noTile: false, macro: 0, macroScale: 0.45, soot: 0, edge: 0, rough: null, gloss: 0, tint: null, skyAmb: null, ...opts };
  const key = JSON.stringify(o);
  mat.userData.surf = o;
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uHsForge = { value: SURF.forge };
    sh.uniforms.uHsRoom = { value: new THREE.Vector4(ROOM.minX, ROOM.maxX, ROOM.minZ, ROOM.maxZ) };
    if (o.noTile) sh.defines = { ...(sh.defines || {}), HS_NOTILE: '' };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHsW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 hsWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          hsWp = instanceMatrix * hsWp;
        #endif
        vHsW = (modelMatrix * hsWp).xyz;`);

    const f = (v) => v.toFixed(4);
    let pre = `
      #if defined(USE_MAP)
        { vec2 uv0 = vMapUv;
          hsDx = dFdx(uv0); hsDy = dFdy(uv0);
          float k = hsVN(uv0 * 0.9 + 0.37) * 6.0;
          float ia = floor(k), fr = fract(k);
          hsOffA = sin(vec2(3.0, 7.0) * ia); hsOffB = sin(vec2(3.0, 7.0) * (ia + 1.0));
          hsW = smoothstep(0.25, 0.75, fr); }
      #endif
      #ifdef USE_MAP
        vec4 sampledDiffuseColor = hsSample(map, vMapUv);
        diffuseColor *= sampledDiffuseColor;
      #endif
      float hsMacro = hsFbm(vHsW.xz * ${f(o.macroScale)} + vHsW.y * ${f(o.macroScale * 0.7)});
      float hsTop = 0.0;
      #ifdef USE_MAP
        hsTop = smoothstep(0.026, 0.05, dot(sampledDiffuseColor.rgb, vec3(0.3, 0.55, 0.15)));
      #endif
    `;
    if (o.heightB) pre += `
      #ifdef USE_ROUGHNESSMAP
        { vec4 hsC = hsSample(roughnessMap, vRoughnessMapUv); hsRC = hsC;
          hsTop = smoothstep(0.1, 0.55, hsC.b);
          diffuseColor.rgb *= mix(vec3(0.82, 0.8, 0.84), vec3(1.12, 1.06, 0.98), hsC.r); }
      #endif
    `;
    if (o.joints) pre += `diffuseColor.rgb *= mix(${f(o.joints)}, 1.0, hsTop);\n`;
    if (o.cobble) pre += `
      #ifdef USE_ROUGHNESSMAP
      { // per-stone look (R = stone id): value + hue spread, a few worn glossy stones, dust and ash
        float id = texture2D(roughnessMap, vRoughnessMapUv).r;
        float h1 = fract(id * 7.31 + 0.17), h2 = fract(id * 13.7 + 0.53), h3 = fract(id * 29.1 + 0.71);
        vec3 tintA = vec3(0.86, 0.78, 0.72), tintB = vec3(1.1, 0.92, 0.78), tintC = vec3(0.56, 0.48, 0.44);
        vec3 st = mix(tintA, tintB, smoothstep(0.3, 0.9, h1));
        st = mix(st, tintC, step(0.78, h2));
        diffuseColor.rgb *= st * (0.75 + 0.45 * h3);
        float wet = step(0.68, h1) * (0.6 + 0.4 * h2);
        float n1 = hsFbm(vHsW.xz * 0.9 + 4.0), n2 = hsFbm(vHsW.xz * 3.7 + 1.3);
        float dust = smoothstep(0.45, 0.8, n1) * (0.55 + 0.45 * n2);
        // ash spill in front of the forge
        float dF = length((vHsW.xz - uHsForge.xz) * vec2(0.8, 1.2));
        float ash = smoothstep(1.9, 0.6, dF) * (0.5 + 0.5 * n2);
        float grime = clamp(dust * 0.6 + ash * 0.7 + (1.0 - hsTop) * 0.8, 0.0, 1.0);
        vec3 dustCol = vec3(dot(diffuseColor.rgb, vec3(0.33)) * 1.05 + 0.012);
        diffuseColor.rgb = mix(diffuseColor.rgb, dustCol, clamp(dust * 0.55 + ash * 0.6, 0.0, 0.85) * hsTop);
        diffuseColor.rgb *= mix(1.0, 0.45, (1.0 - hsTop) * 0.8);
        hsStoneRough = mix(mix(0.86, 0.36, wet), 0.98, grime * 0.85);
      }
      #endif
    `;
    if (o.tint) pre += `diffuseColor.rgb *= vec3(${o.tint.map(f).join(',')});\n`;
    if (o.macro) pre += `diffuseColor.rgb *= 1.0 + (hsMacro - 0.5) * ${f(o.macro * 2)} * vec3(1.0, 0.97, 0.94);\n`;
    if (o.soot) pre += `{
        float dF = length((vHsW - uHsForge) * vec3(1.0, 0.7, 1.4));
        float soot = smoothstep(2.6, 0.4, dF) * 0.55 + smoothstep(2.2, 4.6, vHsW.y) * 0.5;
        soot *= ${f(o.soot)} * (0.65 + 0.7 * hsFbm(vHsW.xy * 1.7 + vHsW.zz));
        diffuseColor.rgb *= 1.0 - clamp(soot, 0.0, 0.85);
      }\n`;
    if (o.edge) pre += `{
        float dW = min(min(vHsW.x - uHsRoom.x, uHsRoom.y - vHsW.x), min(vHsW.z - uHsRoom.z, uHsRoom.w - vHsW.z));
        float e = smoothstep(0.9, 0.05, dW) * ${f(o.edge)} * (0.6 + 0.8 * hsFbm(vHsW.xz * 2.3));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.55, 0.5, 0.46), clamp(e, 0.0, 1.0));
      }\n`;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uHsRoom;\n' + COMMON)
      .replace('#include <map_fragment>', pre);

    // Roughness: remap + glossy tops.
    if (o.rough || o.gloss) {
      const [lo, hi, g] = o.rough || [0, 1, 1];
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        #ifdef USE_ROUGHNESSMAP
          float hsR = ${o.heightB ? 'hsRC.g' : 'hsSample(roughnessMap, vRoughnessMapUv).g'};
          roughnessFactor = ${f(lo)} + ${f(hi - lo)} * pow(max(0.0, hsR), ${f(g)});
        #endif
        roughnessFactor = mix(roughnessFactor, roughnessFactor * ${f(1 - o.gloss)}, hsTop);
        if (hsStoneRough >= 0.0) roughnessFactor = mix(0.95, hsStoneRough, hsTop);
        ${o.sheen ? `{ float hsF = smoothstep(4.2, 0.9, length((vHsW.xz - uHsForge.xz) * vec2(0.8, 1.0)));
          roughnessFactor = mix(roughnessFactor, roughnessFactor * ${f(1 - o.sheen)}, hsF * hsTop); }` : ''}
      `);
    } else {
      sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        #ifdef USE_ROUGHNESSMAP
          roughnessFactor *= hsSample(roughnessMap, vRoughnessMapUv).g;
        #endif
      `);
    }
    sh.fragmentShader = sh.fragmentShader.replace(
      'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
      `vec3 mapN = hsSample( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;`,
    );
    if (o.skyAmb) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(${o.skyAmb.map(f).join(',')});`);
    }
  };
  mat.needsUpdate = true;
  return mat;
}

// Anvil steel (owned by the hands/workpiece side): gunmetal, never a black silhouette.
//  - body: dark cast steel with pits, low-ish metalness so it takes diffuse light, grime in creases;
//  - face + worn edges (vertex `wear`): bright satin steel, high metalness, low roughness, fine
//    scratches, dings, a few dark scale flakes and chalk ticks on the face;
//  - fake lights from the shared work glow (workGlow in fx/hotmetal.js): a wrapped warm fill from the
//    hot blade, a soft orange pool + streak reflection on the face under the blade line, a warm
//    rim on worn edges; plus a faint cool violet floor on the shadow sides and a raking fire term.
// Geometry: src/world/props/anvil-model.js (attributes wear, grime, uv in meters).
import * as THREE from 'three';
import manifest from '../../../public/textures/manifest.json';
import { assets } from '../../core/assets.js';
import { workGlow } from '../fx/hotmetal.js';

const base = import.meta.env.BASE_URL;

export function anvilSteel() {
  const e = manifest.iron;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.4, name: 'anvilSteel' });
  m.envMapIntensity = 0.45;
  const u = {
    uIronA: { value: e ? assets.texture(base + e.albedo, { srgb: true }) : null },
    uFirePos: { value: new THREE.Vector3(0.6, 1.0, -2.6) },
    uFireCol: { value: new THREE.Color(1.0, 0.42, 0.12).multiplyScalar(0.55) },
    ...workGlow,
  };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
attribute float wear; attribute float grime;
varying float vWear; varying float vGrime; varying vec3 vLP; varying vec3 vLN; varying vec3 vWPos; varying vec2 vAUv; attribute vec2 aAUv;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vWear = wear; vGrime = grime; vLP = position; vLN = normal; vAUv = aAUv;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uIronA; uniform vec3 uFirePos, uFireCol, uWarmPos, uWarmCol, uBladeA, uBladeB;
varying float vWear; varying float vGrime; varying vec3 vLP; varying vec3 vLN; varying vec3 vWPos; varying vec2 vAUv;
float av_h(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float av_n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(av_h(i),av_h(i+vec3(1,0,0)),f.x), mix(av_h(i+vec3(0,1,0)),av_h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(av_h(i+vec3(0,0,1)),av_h(i+vec3(1,0,1)),f.x), mix(av_h(i+vec3(0,1,1)),av_h(i+vec3(1,1,1)),f.x),f.y), f.z); }
vec3 avBump(vec3 sp, vec3 sn, vec2 dH, float fd){ vec3 sx = dFdx(sp), sy = dFdy(sp); vec3 r1 = cross(sy, sn), r2 = cross(sn, sx);
  float det = dot(sx, r1) * fd; vec3 g = sign(det) * (dH.x * r1 + dH.y * r2); vec3 nb = abs(det) * sn - g; return dot(nb, nb) > 1e-20 ? normalize(nb) : sn; }
float avFace, avH, avW, avFlake, avChalk, avPit, avIl, avSc; vec3 avAlb;`)
      .replace('#include <map_fragment>', `
{
  vec3 ia = texture2D(uIronA, vAUv * 2.6).rgb;
  float il = dot(ia, vec3(0.333)); avIl = il;
  avFace = smoothstep(0.9, 0.98, vLN.y) * smoothstep(0.4, 0.65, vWear);
  avW = clamp(vWear, 0.0, 1.0);
  // face: long scratches along the face, dings, dark scale flakes, two chalk ticks
  float sc = av_n(vec3(vLP.x * 18.0, vLP.z * 1400.0, 1.0)) * av_n(vec3(vLP.x * 6.0, vLP.z * 90.0, 4.0));
  float scr = smoothstep(0.42, 0.62, sc); avSc = sc;
  float ding = smoothstep(0.86, 0.94, av_n(vLP * 160.0)) * smoothstep(0.6, 0.8, av_n(vLP * 23.0)) * 0.6;
  avFlake = smoothstep(0.74, 0.8, av_n(vLP * vec3(140.0, 1.0, 140.0) + 3.0)) * smoothstep(0.62, 0.8, av_n(vLP * 30.0 + 9.0)) * avFace;
  vec2 c1 = vLP.xz - vec2(0.02, 0.035), c2 = vLP.xz - vec2(0.27, -0.03);
  avChalk = (1.0 - smoothstep(0.0012, 0.0024, abs(c1.y + c1.x * 0.35 + sin(c1.x * 90.0) * 0.002))) * step(abs(c1.x), 0.035)
          + (1.0 - smoothstep(0.0012, 0.0024, abs(c2.x - c2.y * 0.2))) * step(abs(c2.y), 0.025);
  avChalk *= avFace * (0.5 + 0.5 * av_n(vLP * 400.0));
  // body: cast pits
  avPit = smoothstep(0.68, 0.9, av_n(vLP * 420.0)) * 0.7 * (1.0 - avFace) * (1.0 - avW);
  avH = (scr * 0.00004 - ding * 0.0003) * avFace - avPit * 0.00028 + (il - 0.35) * 0.00025 * (1.0 - avW);
  vec3 body = vec3(0.105, 0.1, 0.098) * (0.55 + 1.3 * il) * (1.0 - avPit * 0.3);
  vec3 worn = vec3(0.44, 0.43, 0.42) * (0.85 + 0.3 * scr) * (1.0 - ding * 0.35);   // final tune: bright worn steel, neutral
  // forge scale + scars on the body: dark flaky patches and pale scratch scars (final tune)
  float bsc = smoothstep(0.5, 0.62, av_n(vLP * 22.0 + 1.0)) * smoothstep(0.3, 0.6, av_n(vLP * 90.0 + 5.0)) * (1.0 - avFace) * (1.0 - avW);
  float scar = smoothstep(0.8, 0.86, av_n(vec3(vLP.x * 9.0 + vLP.y * 30.0, vLP.y * 300.0, vLP.z * 9.0))) * (1.0 - avFace);
  body = mix(body, vec3(0.04, 0.037, 0.036), bsc * 0.85);
  body = mix(body, vec3(0.2, 0.195, 0.19), scar * 0.6);
  avAlb = mix(body, worn, smoothstep(0.15, 0.9, avW));
  avAlb = mix(avAlb, vec3(0.13, 0.126, 0.122) * (0.7 + 0.6 * scr), avFace);
  avAlb = mix(avAlb, vec3(0.03, 0.028, 0.03), avFlake * 0.9);
  avAlb = mix(avAlb, vec3(0.55, 0.53, 0.5), clamp(avChalk, 0.0, 1.0) * 0.55);
  avAlb *= 1.0 - vGrime * 0.6;
  diffuseColor.rgb *= avAlb;
}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(0.62 + 0.25 * (1.0 - avIl), 0.34, avW);
roughnessFactor = mix(roughnessFactor, 0.3 + 0.3 * avSc, avFace);
roughnessFactor = mix(roughnessFactor, 0.85, max(avFlake, clamp(avChalk, 0.0, 1.0)));
roughnessFactor = mix(roughnessFactor, 0.95, vGrime * 0.6);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = mix(mix(0.3, 0.92, smoothstep(0.15, 0.9, avW)), 0.8, avFace) * (1.0 - 0.7 * max(avFlake, clamp(avChalk, 0.0, 1.0)));`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = avBump(-vViewPosition, normal, vec2(dFdx(avH), dFdy(avH)), faceDirection);`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  // dark hammered face: the room's broad reflections stay low, the work light's spec too
  reflectedLight.indirectSpecular *= mix(1.0, 0.55, avFace);
  reflectedLight.directSpecular *= mix(1.0, 0.5, avFace);
  reflectedLight.directDiffuse *= mix(1.0, 0.55, avFace);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 wn = inverseTransformDirection(normal, viewMatrix);
  vec3 V = normalize(cameraPosition - vWPos);
  float ndv = max(dot(wn, V), 0.0);
  vec3 dif = avAlb * (1.0 - vGrime * 0.3);
  // wrapped warm fill from the hot blade (the work glow)
  vec3 wp = mix(uWarmPos, cameraPosition, 0.3);
  vec3 toW = wp - vWPos; float dw = length(toW);
  float wrap = clamp((dot(wn, toW / dw) + 0.8) / 1.8, 0.0, 1.0);
  float fall = 1.0 / (1.0 + dw * dw * 18.0);
  totalEmissiveRadiance += uWarmCol * fall * wrap * (dif * 1.1 + 0.012 * avW * (1.0 - avFace));
  // pool + streak reflection under the blade line on the face
  vec3 ab = uBladeB - uBladeA; vec3 ap = vWPos - uBladeA;
  float t = clamp(dot(ap.xz, ab.xz) / max(dot(ab.xz, ab.xz), 1e-5), 0.0, 1.0);
  float d = length(ap.xz - ab.xz * t);
  float top = smoothstep(0.6, 0.95, wn.y);
  float pool = exp(-((d / 0.05) * (d / 0.05))) * top;              // tight pool right under the blade
  float streak = exp(-((max(d - 0.01, 0.0) / 0.016) * (max(d - 0.01, 0.0) / 0.016))) * top * (0.4 + 0.6 * avFace);
  // wet-looking reflection: the streak brightens where the eye sees the blade mirrored
  vec3 Rv = reflect(-V, wn); float mirror = ((max(0.0, 1.0 - abs(Rv.y) * 0.9)) * (max(0.0, 1.0 - abs(Rv.y) * 0.9)));
  vec3 hot = uWarmCol * vec3(1.0, 0.62, 0.4);
  totalEmissiveRadiance += hot * (pool * (dif * 1.2 + 0.018 + 0.02 * avW) * (1.0 - avFlake * 0.7) + streak * (0.2 + 0.4 * mirror) * (0.5 + avW));
  // hot orange edge highlight along the top edges of the face/horn near the blade
  // sharp hot highlights along the worn arrises (near face edge, horn top): the blade mirrored in them
  float edge = smoothstep(0.55, 0.92, vWear) * (1.0 - top) * smoothstep(0.05, 0.55, wn.y);
  // the arris round the face (normal between up and out, right at the face height): always a hot line
  float arris = smoothstep(0.2, 0.45, wn.y) * (1.0 - smoothstep(0.86, 0.97, wn.y)) * smoothstep(0.296, 0.31, vLP.y) * step(-0.15, vLP.x);
  edge = max(edge, arris);
  vec3 toBl = normalize(vec3(uBladeA.x + ab.x * t, uBladeA.y + ab.y * t, uBladeA.z + ab.z * t) - vWPos);
  float eSpec = pow(max(dot(reflect(-V, wn), toBl), 0.0), 10.0);
  totalEmissiveRadiance += hot * edge * exp(-((d / 0.4) * (d / 0.4))) * (0.28 + 1.8 * eSpec);
  // horn: a hot specular streak along its upper curve (the blade mirrored in the polished horn)
  float horn = (1.0 - smoothstep(-0.2, -0.15, vLP.x)) * smoothstep(0.55, 0.85, wn.y) * smoothstep(0.3, 0.7, vWear);
  totalEmissiveRadiance += hot * horn * (0.05 + 1.2 * eSpec) * exp(-((d / 0.5) * (d / 0.5)));
  // fire raking across the body from the forge, bright worn edges catch it
  vec3 toF = normalize(uFirePos - vWPos);
  float rake = pow(max(dot(wn, toF), 0.0), 1.5);
  totalEmissiveRadiance += uFireCol * rake * (dif * 0.45 + avW * 0.1);
  float rim = pow(max(0.0, 1.0 - ndv), 3.0) * avW;
  totalEmissiveRadiance += uWarmCol * rim * fall * 0.18 + uFireCol * rim * 0.12;
  // shadow sides fall to a cool violet-brown, not black
  totalEmissiveRadiance += dif * vec3(0.028, 0.024, 0.04) * (0.6 + 0.4 * wn.y);
  // soft warm room fill so the body's form reads from across the room (camera-facing sides)
  totalEmissiveRadiance += dif * vec3(0.125, 0.105, 0.092) * (0.35 + 0.65 * ndv) + avW * vec3(0.012, 0.008, 0.006) * ((1.0 - ndv) * (1.0 - ndv));
}`);
  };
  m.customProgramCacheKey = () => 'anvilSteel5';
  return m;
}

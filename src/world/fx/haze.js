// Volumetric haze + moonlight shafts as one post effect (runs in HDR, before bloom + tone mapping).
// Per pixel: reconstruct the world-space view ray from depth, then
//  - warm room haze: ambient in-scatter over the in-room part of the ray,
//  - point lights (forge + lanterns): closed-form in-scatter integral of 1/r^2 along the ray
//    (no marching), so every flame gets a soft glowing halo in the haze,
//  - moon shafts: ray-march the in-room segment (N jittered samples) and test each sample against
//    the moon's real shadow map, so shafts take the exact shape of the window, its bars, the door
//    and anything standing in the light,
//  - cold outdoor haze over the part of the ray outside the room.
import * as THREE from 'three';
import { Effect, EffectAttribute, BlendFunction } from 'postprocessing';
import { ROOM, WINDOW, DOOR } from '../layout.js';

const MAXL = 8;

const frag = /* glsl */`
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform vec3 uRoomMin;
uniform vec3 uRoomMax;
uniform float uDensity;
uniform vec3 uAmbient;
uniform vec3 uOutColor;
uniform float uOutDensity;
uniform vec4 uPL[${MAXL}];
uniform vec4 uPLc[${MAXL}]; // rgb, w = reach (m): halo only within ~reach of the light
uniform int uPLn;
uniform highp sampler2DShadow uMoonShadow;
uniform mat4 uMoonMatrix;
uniform vec3 uMoonDir;
uniform vec3 uMoonColor;
uniform float uMoonOn;
uniform float uSteps;
uniform float uTime;
uniform float uDbg;
uniform sampler2D uShaftTex;

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

vec2 boxHit(vec3 ro, vec3 rd, vec3 bmin, vec3 bmax) {
  vec3 inv = 1.0 / rd;
  vec3 t0 = (bmin - ro) * inv, t1 = (bmax - ro) * inv;
  vec3 tmin = min(t0, t1), tmax = max(t0, t1);
  return vec2(max(max(tmin.x, tmin.y), tmin.z), min(min(tmax.x, tmax.y), tmax.z));
}

float hazeNoise(vec3 p) {
  // cheap animated low-frequency density variation
  return 0.75 + 0.25 * sin(p.x * 1.3 + uTime * 0.21) * sin(p.z * 1.1 - uTime * 0.17 + p.y * 0.9);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  bool sky = depth >= 0.99999;
  vec4 ndc = vec4(uv * 2.0 - 1.0, (sky ? 0.9 : depth) * 2.0 - 1.0, 1.0);
  vec4 vp = uInvProj * ndc; vp /= vp.w;
  vec3 wp = (uCamWorld * vec4(vp.xyz, 1.0)).xyz;
  vec3 ro = uCamPos;
  vec3 d = wp - ro;
  float dist = length(d);
  vec3 rd = d / dist;
  if (sky) dist = 80.0;

  // in-room segment
  vec2 hb = boxHit(ro, rd, uRoomMin, uRoomMax);
  float tIn0 = max(hb.x, 0.0), tIn1 = min(hb.y, dist);
  float segIn = max(tIn1 - tIn0, 0.0);
  float segOut = max(dist - max(hb.y, 0.0), 0.0);
  if (hb.y < 0.0 || hb.x > hb.y) { segIn = 0.0; segOut = dist; }

  vec3 scatter = vec3(0.0);
  vec3 dbgV = vec3(segIn / 10.0, segOut / 80.0, 0.0);
  // ambient warm haze (height falloff: denser low and near the roof smoke layer)
  vec3 mid = ro + rd * (tIn0 + segIn * 0.5);
  float hF = 0.8 + 0.5 * smoothstep(2.8, 5.0, mid.y);
  scatter += uAmbient * uDensity * segIn * hF * hazeNoise(mid);

  // point lights, analytic
  for (int i = 0; i < ${MAXL}; i++) {
    if (i >= uPLn) break;
    vec3 L = uPL[i].xyz;
    vec3 oc = L - ro;
    float b = dot(oc, rd);
    float h2 = max(dot(oc, oc) - b * b, 0.0) + uPL[i].w * uPL[i].w;
    float h = max(sqrt(h2), 1e-4); // NaN guard: a ray through a zero-radius light divided by 0
    float s0 = tIn0, s1 = tIn1;
    if (s1 <= s0) continue;
    float I = (atan((s1 - b) / h) - atan((s0 - b) / h)) / h;
    // local halo, not a room veil: fade by the ray's closest approach to the light
    float R = uPLc[i].w;
    scatter += uPLc[i].rgb * I * uDensity * exp(-h2 / max(R * R, 1e-6));
  }

  // moon shafts: marched at half resolution (shaftFrag) and blurred; added here
  if (uMoonOn > 0.5) scatter += texture2D(uShaftTex, uv).rgb;

  float Tin = exp(-uDensity * segIn * 0.25);
  float Tout = exp(-uOutDensity * segOut);
  vec3 outScatter = uOutColor * (1.0 - Tout);
  vec3 col = inputColor.rgb * Tin * Tout + outScatter * Tin + scatter;
  outputColor = vec4(col, inputColor.a);
  if (uDbg > 0.5) {
    vec4 sc = uMoonMatrix * vec4(wp, 1.0); vec3 s = sc.xyz / sc.w;
    float lit = texture(uMoonShadow, vec3(s.xy, s.z - 0.002));
    outputColor = vec4(uDbg > 2.5 ? texture2D(uShaftTex, uv).rgb : uDbg > 1.5 ? vec3(fract(s.xy * 10.0), s.z) : vec3(lit), 1.0);
  }
}
`;

// Half-res moon shaft march. Reads the scene depth (non-packed depth texture from the composer).
const quadVert = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const M = 0.08; // margin around the openings (m)
const shaftFrag = /* glsl */`
precision highp float;
#define WIN_Z ${(ROOM.minZ - 0.2).toFixed(3)}
#define WIN_A vec2(${(WINDOW.center - WINDOW.width / 2 - M).toFixed(3)}, ${(WINDOW.center + WINDOW.width / 2 + M).toFixed(3)})
#define WIN_B vec2(${(WINDOW.sill - M).toFixed(3)}, ${(WINDOW.sill + WINDOW.height + M).toFixed(3)})
#define DOOR_X ${(ROOM.maxX + 0.2).toFixed(3)}
#define DOOR_A vec2(${(-M).toFixed(3)}, ${(DOOR.height + 0.4).toFixed(3)})
#define DOOR_B vec2(${(DOOR.center - DOOR.width / 2 - M).toFixed(3)}, ${(DOOR.center + DOOR.width / 2 + M).toFixed(3)})
#include <packing>
varying vec2 vUv;
uniform highp sampler2D uDepth;
uniform mat4 uInvProj, uCamWorld;
uniform vec3 uCamPos, uRoomMin, uRoomMax, uMoonDir, uMoonColor;
uniform highp sampler2DShadow uMoonShadow;
uniform mat4 uMoonMatrix;
uniform float uSteps, uDensity, uTime;
float hazeNoise(vec3 p) { return 0.75 + 0.25 * sin(p.x * 1.3 + uTime * 0.21) * sin(p.z * 1.1 - uTime * 0.17 + p.y * 0.9); }
// streaks: noise in the plane across the moon direction, constant along the beam -> discrete shafts
float sh2(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float sn2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(sh2(i), sh2(i + vec2(1, 0)), f.x), mix(sh2(i + vec2(0, 1)), sh2(i + vec2(1, 1)), f.x), f.y); }
vec2 boxHit(vec3 ro, vec3 rd, vec3 bmin, vec3 bmax) {
  vec3 inv = 1.0 / rd; vec3 t0 = (bmin - ro) * inv, t1 = (bmax - ro) * inv;
  vec3 tmin = min(t0, t1), tmax = max(t0, t1);
  return vec2(max(max(tmin.x, tmin.y), tmin.z), min(min(tmax.x, tmax.y), tmax.z));
}
// interval of t where p = ro + rd t, slid along the moon direction onto the plane (axis ax = c),
// lands inside the opening rectangle [ra, rb] (the two other coordinates, in x,y,z order)
vec2 lin(float A, float B, float lo, float hi) {
  if (abs(B) < 1e-5) return (A >= lo && A <= hi) ? vec2(-1e5, 1e5) : vec2(1e5, -1e5);
  float u = (lo - A) / B, v = (hi - A) / B; return vec2(min(u, v), max(u, v));
}
vec2 beamT(vec3 ro, vec3 rd, int ax, float c, vec2 ra, vec2 rb) {
  vec3 m = uMoonDir;
  float mA = ax == 2 ? m.z : m.x, oA = ax == 2 ? ro.z : ro.x, dA = ax == 2 ? rd.z : rd.x;
  // q = p + m * (c - pA) / mA  -> each other coordinate is A + B t
  float k0 = (c - oA) / mA, k1 = -dA / mA;
  vec2 i1, i2;
  if (ax == 2) { i1 = lin(ro.x + m.x * k0, rd.x + m.x * k1, ra.x, ra.y); i2 = lin(ro.y + m.y * k0, rd.y + m.y * k1, rb.x, rb.y); }
  else { i1 = lin(ro.y + m.y * k0, rd.y + m.y * k1, ra.x, ra.y); i2 = lin(ro.z + m.z * k0, rd.z + m.z * k1, rb.x, rb.y); }
  return vec2(max(i1.x, i2.x), min(i1.y, i2.y));
}
void main() {
  float depth = texture2D(uDepth, vUv).r;
  bool sky = depth >= 0.99999;
  vec4 vp = uInvProj * vec4(vUv * 2.0 - 1.0, (sky ? 0.9 : depth) * 2.0 - 1.0, 1.0); vp /= vp.w;
  vec3 wp = (uCamWorld * vec4(vp.xyz, 1.0)).xyz;
  vec3 ro = uCamPos, d = wp - ro; float dist = length(d); vec3 rd = d / dist;
  if (sky) dist = 80.0;
  vec2 hb = boxHit(ro, rd, uRoomMin, uRoomMax);
  float t0 = max(hb.x, 0.0), t1 = min(hb.y, dist) - 0.25;
  vec3 acc = vec3(0.0);
  if (t1 > t0 && hb.y > 0.0) {
    // march only where the ray crosses a beam: the part of the ray whose back-projection along the
    // moon direction lands inside the window (back wall) or the door (right wall) opening.
    float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    vec3 sa = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), sb = cross(uMoonDir, sa);
    float vis = 0.0, n = uSteps;
    for (int o = 0; o < 2; o++) {
      vec2 iv = o == 0 ? beamT(ro, rd, 2, WIN_Z, WIN_A, WIN_B) : beamT(ro, rd, 0, DOOR_X, DOOR_A, DOOR_B);
      float a = max(iv.x, t0), b = min(iv.y, t1);
      if (b <= a) continue;
      float stepL = (b - a) / n, v = 0.0;
      // everything is affine in t: step the shadow coord, position and streak coord incrementally
      vec3 p = ro + rd * (a + j * stepL), dp = rd * stepL;
      vec4 sc = uMoonMatrix * vec4(p, 1.0), dsc = uMoonMatrix * vec4(dp, 0.0);
      vec2 q = vec2(dot(p, sa), dot(p, sb)) * vec2(9.0, 2.6), dq = vec2(dot(dp, sa), dot(dp, sb)) * vec2(9.0, 2.6);
      for (int k = 0; k < 64; k++) {
        if (float(k) >= n) break;
        vec3 s = sc.xyz / sc.w;
        if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0)
          v += texture(uMoonShadow, vec3(s.xy, s.z - 0.002)) * (0.7 + 0.3 * hazeNoise(p * 2.0)) * (0.2 + 1.2 * smoothstep(0.3, 0.85, sn2(q)));
        p += dp; sc += dsc; q += dq;
      }
      vis += v * stepL;
    }
    float mu = dot(rd, uMoonDir), g = 0.28; // milder forward peak: the anvil view looks almost into the beam
    float phase = (1.0 - g * g) / pow(max(0.0, 1.0 + g * g - 2.0 * g * mu), 1.5) * 0.25;
    acc = uMoonColor * vis * phase * uDensity;
  }
  gl_FragColor = vec4(acc, 1.0);
}`;
const blurFrag = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb * 0.227027;
  c += (texture2D(uTex, vUv + uDir * 1.3846).rgb + texture2D(uTex, vUv - uDir * 1.3846).rgb) * 0.316216;
  c += (texture2D(uTex, vUv + uDir * 3.2308).rgb + texture2D(uTex, vUv - uDir * 3.2308).rgb) * 0.070270;
  gl_FragColor = vec4(c, 1.0);
}`;

export class HazeEffect extends Effect {
  constructor({ camera, moon, getLights, getTime, steps = 24 }) {
    super('HazeEffect', frag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map([
        ['uInvProj', new THREE.Uniform(new THREE.Matrix4())],
        ['uCamWorld', new THREE.Uniform(new THREE.Matrix4())],
        ['uCamPos', new THREE.Uniform(new THREE.Vector3())],
        ['uRoomMin', new THREE.Uniform(new THREE.Vector3(ROOM.minX, 0, ROOM.minZ))],
        ['uRoomMax', new THREE.Uniform(new THREE.Vector3(ROOM.maxX, 6.0, ROOM.maxZ))],
        ['uDensity', new THREE.Uniform(0.05)],
        ['uAmbient', new THREE.Uniform(new THREE.Vector3(0.0032, 0.0032, 0.0048))],
        ['uOutColor', new THREE.Uniform(new THREE.Vector3(0.012, 0.03, 0.105))],
        ['uOutDensity', new THREE.Uniform(0.01)],
        ['uPL', new THREE.Uniform(Array.from({ length: MAXL }, () => new THREE.Vector4()))],
        ['uPLc', new THREE.Uniform(Array.from({ length: MAXL }, () => new THREE.Vector4()))],
        ['uPLn', new THREE.Uniform(0)],
        ['uMoonShadow', new THREE.Uniform(null)],
        ['uMoonMatrix', new THREE.Uniform(new THREE.Matrix4())],
        ['uMoonDir', new THREE.Uniform(new THREE.Vector3(0, 1, 0))],
        ['uMoonColor', new THREE.Uniform(new THREE.Vector3(1, 1, 1))],
        ['uMoonOn', new THREE.Uniform(0)],
        ['uSteps', new THREE.Uniform(steps)],
        ['uTime', new THREE.Uniform(0)],
        ['uShaftTex', new THREE.Uniform(null)],
        ['uDbg', new THREE.Uniform(+(new URLSearchParams(location.search).get('hazedbg') || 0))],
      ]),
    });
    this.camera = camera;
    this.moon = moon;
    this.getLights = getLights;
    this.getTime = getTime;
    this.moonStrength = 3.6; // a faint dusty beam, never competing with the forge
    this.moonPale = 0.45; // shaft colour mixed toward white: pale blue, not violet
    // half-res shaft targets + passes
    const rtOpt = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rtA = new THREE.WebGLRenderTarget(4, 4, rtOpt);
    this.rtB = new THREE.WebGLRenderTarget(4, 4, rtOpt);
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const U = this.uniforms;
    this.shaftMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: shaftFrag, depthTest: false, depthWrite: false,
      uniforms: {
        uDepth: { value: null }, uInvProj: U.get('uInvProj'), uCamWorld: U.get('uCamWorld'), uCamPos: U.get('uCamPos'),
        uRoomMin: U.get('uRoomMin'), uRoomMax: U.get('uRoomMax'), uMoonDir: U.get('uMoonDir'), uMoonColor: U.get('uMoonColor'),
        uMoonShadow: U.get('uMoonShadow'), uMoonMatrix: U.get('uMoonMatrix'), uSteps: U.get('uSteps'), uDensity: U.get('uDensity'), uTime: U.get('uTime'),
      },
    });
    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: quadVert, fragmentShader: blurFrag, depthTest: false, depthWrite: false,
      uniforms: { uTex: { value: null }, uDir: { value: new THREE.Vector2() } },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.shaftMat);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene(); this.quadScene.add(this.quad);
    U.get('uShaftTex').value = this.rtA.texture;
  }

  setDepthTexture(depthTexture, depthPacking) {
    super.setDepthTexture?.(depthTexture, depthPacking);
    this.depthTex = depthTexture;
  }

  setSize(w, h) {
    const W = Math.max(1, Math.round(w / 3)), H = Math.max(1, Math.round(h / 3)); // third-res: soft volume, blurred anyway
    this.rtA.setSize(W, H); this.rtB.setSize(W, H);
  }

  renderShafts(renderer) {
    if (!this.depthTex) return;
    const prev = renderer.getRenderTarget();
    this.shaftMat.uniforms.uDepth.value = this.depthTex;
    this.quad.material = this.shaftMat;
    renderer.setRenderTarget(this.rtA); renderer.render(this.quadScene, this.quadCam);
    const w = this.rtA.width, h = this.rtA.height;
    this.quad.material = this.blurMat;
    for (const [src, dst, dx, dy] of [[this.rtA, this.rtB, 1 / w, 0], [this.rtB, this.rtA, 0, 1 / h]]) {
      this.blurMat.uniforms.uTex.value = src.texture;
      this.blurMat.uniforms.uDir.value.set(dx, dy);
      renderer.setRenderTarget(dst); renderer.render(this.quadScene, this.quadCam);
    }
    renderer.setRenderTarget(prev);
  }

  set steps(v) { this.uniforms.get('uSteps').value = v; }

  update(renderer, inputBuffer, dt) {
    const u = this.uniforms;
    const cam = this.camera;
    u.get('uInvProj').value.copy(cam.projectionMatrixInverse);
    u.get('uCamWorld').value.copy(cam.matrixWorld);
    u.get('uCamPos').value.setFromMatrixPosition(cam.matrixWorld);
    const moon = this.moon;
    const dt2 = moon?.shadow?.map?.depthTexture;
    if (moon && moon.castShadow && dt2) {
      u.get('uMoonShadow').value = dt2;
      u.get('uMoonMatrix').value.copy(moon.shadow.matrix);
      u.get('uMoonDir').value.subVectors(moon.position, moon.target.position).normalize();
      const mc = moon.color, ml = (mc.r + mc.g + mc.b) / 3, pk = this.moonPale;
      u.get('uMoonColor').value.set(mc.r + (ml - mc.r) * pk, mc.g + (ml - mc.g) * pk, mc.b + (ml - mc.b) * pk).multiplyScalar(moon.intensity * this.moonStrength);
      u.get('uMoonOn').value = 1;
    } else {
      u.get('uMoonOn').value = 0;
    }
    const ls = this.getLights?.() || [];
    const PL = u.get('uPL').value, PC = u.get('uPLc').value;
    let n = 0;
    for (const l of ls) {
      if (n >= MAXL) break;
      PL[n].set(l.pos.x, l.pos.y, l.pos.z, l.radius ?? 0.15);
      PC[n].set(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity, l.reach ?? 1.0);
      n++;
    }
    u.get('uPLn').value = n;
    u.get('uTime').value = this.getTime ? this.getTime() : u.get('uTime').value + (dt || 0);
    if (u.get('uMoonOn').value > 0.5) this.renderShafts(renderer);
  }
}

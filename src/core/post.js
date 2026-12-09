// HDR post stack (pmndrs postprocessing + N8AO).
// RenderPass -> N8AO -> haze pass (volumetric haze + moon shafts, registered by the world via
// post.setHaze) -> [bloom, ACES tone mapping, filmic grade, vignette, grain].
// Scene renders into half-float targets; values above 1.0 drive bloom. Exposure: post.setExposure(x).
// GPU frame time (EXT_disjoint_timer_query_webgl2, when the browser exposes it): post.gpuMs.
import * as THREE from 'three';
import {
  EffectComposer, RenderPass, EffectPass, BloomEffect, ToneMappingEffect, ToneMappingMode,
  VignetteEffect, NoiseEffect, BlendFunction, Effect, Pass,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { renderer } from './renderer.js';
import { quality } from './quality.js';
import { events } from './events.js';

// Tuned defaults. Shots or later phases can override with post.tune({...}).
export const LOOK = {
  exposure: 1.75,
  bloom: { intensity: 0.75, threshold: 1.1, smoothing: 0.5, radius: 0.68 },
  ao: { radius: 0.8, falloff: 0.7, intensity: 2.2, color: 0x07060c },
  vignette: { offset: 0.3, darkness: 0.58 },
  grain: 0.035,
  // filmic grade after tone mapping (linear 0..1), look pass A: NO global warm tint. Gentle split tone only
  // (cool shadows, warm highlights, both near 1), so the warmth comes from the fire and lanterns and each
  // surface keeps its own hue. The old grade multiplied blue by 0.62..0.72 everywhere = one copper cast.
  grade: { shadows: [0.97, 1.0, 1.07], highlights: [1.05, 0.99, 0.9], lift: [0.004, 0.005, 0.009], saturation: 1.1, satLo: 0.92, contrast: 1.15 },
};

const gradeFrag = /* glsl */`
uniform vec3 uSh, uHi, uLift;
uniform float uSat, uSatLo, uCon;
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // warm split-tone, but blue-dominant pixels (moonlight, window, door) keep a clean cool blue
  float cool = smoothstep(0.0, 0.12, c.b - max(c.r, c.g * 0.9));
  c *= mix(mix(uSh, uHi, smoothstep(0.02, 0.55, l)), vec3(0.85, 1.0, 1.2), cool);
  l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // value-dependent saturation: muted umber-violet darks, saturated amber in the lit areas
  c = mix(vec3(l), c, mix(uSatLo, uSat, smoothstep(0.02, 0.22, l)));
  // contrast on luminance only (keeps hue + saturation; per-channel contrast clipped the blue
  // channel of dark warm pixels to 0 and turned every shadow into pure saturated red-brown)
  l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float l2 = max((l - 0.18) * uCon + 0.18, l * 0.4);
  c *= l2 / max(l, 1e-5);
  c = c + uLift * (1.0 - c);
  outputColor = vec4(c, inputColor.a);
}`;
// Safety net (round 7): first thing after the scene, AO and haze, before bloom. Any NaN / Inf pixel
// becomes black and HDR is clamped to SANE_MAX, so one bad pixel can never be spread by the bloom
// mip chain into a black box. Rides in the haze EffectPass (same shader, no extra pass) when haze is on.
const SANE_MAX = 96.0;
class SanitizeEffect extends Effect {
  constructor() {
    super('SanitizeEffect', /* glsl */`
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = inputColor.rgb;
        // comparisons with NaN are false, so a NaN or Inf channel fails the range test
        bool ok = abs(c.r) <= 6.0e4 && abs(c.g) <= 6.0e4 && abs(c.b) <= 6.0e4 && !any(isnan(c)) && !any(isinf(c));
        outputColor = vec4(ok ? clamp(c, 0.0, ${SANE_MAX.toFixed(1)}) : vec3(0.0), 1.0);
      }`);
  }
}

class GradeEffect extends Effect {
  constructor(g) {
    super('GradeEffect', gradeFrag, {
      uniforms: new Map([
        ['uSh', new THREE.Uniform(new THREE.Vector3(...g.shadows))],
        ['uHi', new THREE.Uniform(new THREE.Vector3(...g.highlights))],
        ['uLift', new THREE.Uniform(new THREE.Vector3(...g.lift))],
        ['uSat', new THREE.Uniform(g.saturation)],
        ['uSatLo', new THREE.Uniform(g.satLo ?? g.saturation)],
        ['uCon', new THREE.Uniform(g.contrast)],
      ]),
    });
  }
}

// After the main RenderPass, freeze shadow maps for the rest of the frame: N8AO renders the scene
// again and would re-render (and spoil) the shadow maps the haze pass samples. Also saves time.
class FreezeShadowsPass extends Pass {
  constructor() { super('FreezeShadowsPass'); this.needsSwap = false; }
  render(r) { r.shadowMap.autoUpdate = false; }
}

let composer, renderPass, aoPass, hazePass, fxPass, bloom, tone, vignette, grain, grade;
let scene, camera;
let hazeFactory = null, haze = null;
let dynScale = 1;
// Debug switches: ?nohaze ?nopost-ao ?hazeonly=1 (dev only)
const DBG = new URLSearchParams(location.search);

// GPU timer
let gl = null, tq = null, queries = [], gpuSamples = [];

export const post = {
  gpuMs: null,
  init(_scene, _camera) {
    scene = _scene; camera = _camera;
    initTimer();
    build();
    events.on('quality:change', build);
    events.on('render:resize', () => { applyDynScale(); resize(); });
    events.on('quality:dynscale', ({ scale }) => { dynScale = scale; applyDynScale(); resize(); });
  },
  render(dt) {
    beginTimer();
    renderer.shadowMap.autoUpdate = true;
    composer.render(dt);
    renderer.shadowMap.autoUpdate = true;
    endTimer();
    quality.frameTick?.(performance.now());
    if (window.__hs) window.__hs.gpuMs = post.gpuMs;
  },
  setExposure(x) { LOOK.exposure = x; renderer.toneMappingExposure = x; },
  // saturation multiplier on the grade (1 = LOOK.grade); the weapon reveal quiets the room with it
  setGradeSat(k = 1) { if (!grade) return; grade.uniforms.get('uSat').value = LOOK.grade.saturation * k; grade.uniforms.get('uSatLo').value = (LOOK.grade.satLo ?? LOOK.grade.saturation) * k; },
  // contrast multiplier + lift scale on the grade (1, 1 = LOOK.grade); the weapon reveal deepens the room's blacks with it
  setGradeCon(k = 1, liftK = 1) { if (!grade) return; grade.uniforms.get('uCon').value = LOOK.grade.contrast * k; grade.uniforms.get('uLift').value.set(...LOOK.grade.lift.map((v) => v * liftK)); },
  setCamera(cam) { camera = cam; build(); },
  // world registers the haze effect: fn(camera) -> Effect
  setHaze(fn) { hazeFactory = fn; if (composer) build(); },
  get haze() { return haze; },
  tune(patch) {
    for (const k of Object.keys(patch)) {
      if (typeof patch[k] === 'object' && !Array.isArray(patch[k])) Object.assign(LOOK[k], patch[k]); else LOOK[k] = patch[k];
    }
    build();
  },
  get composer() { return composer; },
};

function build() {
  const q = quality.get();
  composer?.dispose();
  composer = new EffectComposer(renderer, {
    frameBufferType: THREE.HalfFloatType,
    multisampling: q.msaa,
    stencilBuffer: false,
  });
  renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  composer.addPass(new FreezeShadowsPass());

  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  aoPass = null;
  if (q.ao && !DBG.has('noao')) {
    aoPass = new N8AOPostPass(scene, camera, size.x, size.y);
    const c = aoPass.configuration;
    c.aoRadius = LOOK.ao.radius;
    c.distanceFalloff = LOOK.ao.falloff;
    c.intensity = LOOK.ao.intensity;
    c.color = new THREE.Color(LOOK.ao.color);
    c.halfRes = q.aoHalfRes;
    c.depthAwareUpsampling = true;
    c.aoSamples = q.aoSamples;
    c.denoiseSamples = q.denoiseSamples;
    c.denoiseRadius = 12;
    c.gammaCorrection = false; // tone mapping comes later in the chain
    composer.addPass(aoPass);
  }

  haze = null; hazePass = null;
  if (hazeFactory && q.haze !== false && !DBG.has('nohaze')) {
    haze = hazeFactory(camera);
    haze.steps = q.hazeSteps ?? 24;
    hazePass = new EffectPass(camera, haze, new SanitizeEffect());
    composer.addPass(hazePass);
  } else composer.addPass(new EffectPass(camera, new SanitizeEffect()));

  bloom = new BloomEffect({
    mipmapBlur: true,
    intensity: LOOK.bloom.intensity,
    luminanceThreshold: LOOK.bloom.threshold,
    luminanceSmoothing: LOOK.bloom.smoothing,
    radius: LOOK.bloom.radius,
    levels: q.bloomLevels,
  });
  tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
  grade = new GradeEffect(LOOK.grade);
  vignette = new VignetteEffect({ offset: LOOK.vignette.offset, darkness: LOOK.vignette.darkness });
  const effects = [];
  if (q.bloom) effects.push(bloom);
  effects.push(tone, grade, vignette);
  if (q.grain) {
    grain = new NoiseEffect({ blendFunction: BlendFunction.SOFT_LIGHT, premultiply: false });
    grain.blendMode.opacity.value = LOOK.grain * 4;
    effects.push(grain);
  }
  fxPass = new EffectPass(camera, ...effects);
  composer.addPass(fxPass);
  renderer.toneMappingExposure = LOOK.exposure;
  applyDynScale();
  resize();
}

function applyDynScale() {
  const q = quality.get();
  const pr = Math.min(devicePixelRatio || 1, q.maxPixelRatio) * q.renderScale * dynScale;
  if (Math.abs(renderer.getPixelRatio() - pr) > 1e-3) renderer.setPixelRatio(pr);
}

function resize() {
  if (!composer) return;
  const s = renderer.getSize(new THREE.Vector2());
  composer.setSize(s.x, s.y, false);
}

// ---- GPU timer (EXT_disjoint_timer_query_webgl2) ----
function initTimer() {
  gl = renderer.getContext();
  tq = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  post.gpuTimer = !!tq;
}
let active = null;
function beginTimer() {
  if (!tq) return;
  // collect finished queries
  for (let i = queries.length - 1; i >= 0; i--) {
    const qq = queries[i];
    if (gl.getQueryParameter(qq, gl.QUERY_RESULT_AVAILABLE)) {
      const disjoint = gl.getParameter(tq.GPU_DISJOINT_EXT);
      if (!disjoint) {
        gpuSamples.push(gl.getQueryParameter(qq, gl.QUERY_RESULT) / 1e6);
        if (gpuSamples.length > 60) gpuSamples.shift();
        post.gpuMs = gpuSamples.reduce((a, b) => a + b, 0) / gpuSamples.length;
      }
      gl.deleteQuery(qq); queries.splice(i, 1);
    }
  }
  if (queries.length > 4) return;
  active = gl.createQuery();
  gl.beginQuery(tq.TIME_ELAPSED_EXT, active);
}
function endTimer() {
  if (!tq || !active) return;
  gl.endQuery(tq.TIME_ELAPSED_EXT);
  queries.push(active);
  active = null;
}

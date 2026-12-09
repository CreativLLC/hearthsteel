// Lighting rig, two-color, built for local contrast (bright pools, dark gaps between them):
//  - KEY: forge fire, owned here: a shadowed wide spot in the hearth mouth aimed into the room, an
//    inner glow that lights the firebox and the arch intrados, a low hearth bounce on the floor in
//    front of the forge, and a small hood glow on the chimney breast. All scale with fireLevel and
//    share one flicker. No room-wide fill: the space between the fire and the practicals stays dark.
//  - PRACTICALS: lanterns and candles at the stations (decor.js wall lanterns, practicals.js
//    station lights). Unshadowed point lights with a short cutoff.
//  - COLD: moon directional (shadowed) entering through the window and the open door, plus cold
//    unshadowed spills just inside the door and under the window (cold rim on things near them).
//  - REFLECTIONS: at frame 3 the lit room is rendered once into a cube map from the room centre and
//    PMREM-filtered; that becomes scene.environment (fire, lanterns, the cold door all show up as
//    glints on metal). Diffuse IBL is scaled down globally (ENV_DIFFUSE, a ShaderChunk patch) so the
//    environment gives reflections without flattening the room into one warm wash.
// lighting.setFireLevel(0..1.5) drives every fire-linked light; the forge and the bellows minigame
// call it.
import * as THREE from 'three';
import { quality } from '../core/quality.js';
import { events } from '../core/events.js';
import { renderer } from '../core/renderer.js';
import { ROOM, DOOR, WINDOW } from './layout.js';
import { noise1 } from '../core/rng.js';

export const MOON_COLOR = new THREE.Color(0.16, 0.34, 1.0); // deep blue-violet, survives ACES + grade
export const FIRE_COLOR = new THREE.Color(1.0, 0.31, 0.1); // flames / haze halo: saturated
// Light the fire throws on surfaces (look pass A): warm but less saturated than the flame itself, so
// wood, stone, iron and cloth keep their own hue under it. Wide fills are paler still (see below).
export const FIRE_LIGHT = new THREE.Color(1.0, 0.42, 0.17);
// Direction TOWARD the moon (from the scene). Comes from +x (door side) and -z (window side).
export const MOON_DIR = new THREE.Vector3(0.38, 0.48, -0.79).normalize(); // window shaft lands on the floor between the quench and the grindstone
export const lights = { fireLevel: 0.8, roomDim: 1 };

// Diffuse share of image-based light (specular stays 1). Patched into three's shader chunk before
// any material compiles. Low on purpose: the env map is for metal glints, not ambient fill.
export const ENV_DIFFUSE = 0.22;
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(
  'iblIrradiance += getIBLIrradiance( geometryNormal );',
  `iblIrradiance += getIBLIrradiance( geometryNormal ) * ${ENV_DIFFUSE.toFixed(3)};`,
);
// Where the room reflection cube map is captured (room centre, above the props).
export const ENV_PROBE = new THREE.Vector3(0.4, 1.7, 0.2);

// Fire level 0..1.5 (the forge's heat; 0.8 = normal working fire). Named export: the forge
// station checks for it and then leaves the fire light to this module.
export function setFireLevel(v) { lights.fireLevel = THREE.MathUtils.clamp(v, 0, 1.5); }
export function getFireLevel() { return lights.fireLevel; }
// Room light multiplier (0..1) for moments like the weapon reveal: scales the fire's room key, bounce
// and roof fills, the wall lanterns and the station practicals. The firebox glow (fireInner, hoodGlow)
// and the flames stay, so the forge reads as a warm glow in a dark room. Intensity only.
export function setRoomDim(k) { lights.roomDim = THREE.MathUtils.clamp(k, 0, 1); }
export const lighting = { setFireLevel, get fireLevel() { return lights.fireLevel; }, recaptureEnv: () => { envFrame = 0; } };
// Fire light placement (world): hearth mouth of the forge on the back wall.
export const FIRE = { key: new THREE.Vector3(0.6, 1.15, -2.25), target: new THREE.Vector3(0.6, 0.15, 1.8), inner: new THREE.Vector3(0.6, 1.6, -2.78) };
// Light output for a fire level (0.8 -> 1.0).
const fireGain = (L) => 0.2 + L;
let envFrame = 0;

export function buildLighting({ scene, addSystem }) {
  // ---- moon ----
  const moon = new THREE.DirectionalLight(MOON_COLOR, 3.0);
  moon.target.position.set(0.5, 0, 0.5);
  moon.position.copy(moon.target.position).addScaledVector(MOON_DIR, 22);
  moon.castShadow = true;
  const sc = moon.shadow.camera;
  sc.left = -9.5; sc.right = 9.5; sc.top = 9; sc.bottom = -9; sc.near = 4; sc.far = 45;
  moon.shadow.bias = -0.0003;
  moon.shadow.normalBias = 0.025;
  moon.shadow.radius = 2;
  moon.name = 'moon';
  scene.add(moon, moon.target);

  // ---- image-based light: procedural stand-in until the room capture replaces it ----
  const proc = makeEnvironment();
  scene.environment = proc;
  scene.environmentIntensity = 1.0;

  // ---- fire key (shadowed) + firebox glow ----
  const fireKey = new THREE.SpotLight(FIRE_LIGHT, 48, 0, 1.05, 0.85, 1.6);
  fireKey.position.copy(FIRE.key);
  fireKey.target.position.copy(FIRE.target);
  fireKey.shadow.bias = -0.0015;
  fireKey.shadow.normalBias = 0.02;
  fireKey.shadow.camera.near = 0.15;
  fireKey.shadow.camera.far = 14;
  fireKey.shadow.radius = 3;
  fireKey.name = 'fireKey';
  const fireInner = new THREE.PointLight(new THREE.Color(1.0, 0.5, 0.2), 5, 1.9, 2);
  fireInner.position.copy(FIRE.inner);
  scene.add(fireKey, fireKey.target, fireInner);

  // ---- fire-linked fills (no shadows, short reach) ----
  // hood glow doubles as the fire's up-light: hood face, tie beams, rafters and roof boards
  const hoodGlow = new THREE.PointLight(new THREE.Color(1.0, 0.44, 0.2), 7, 7.0, 1.6);
  hoodGlow.position.set(0.6, 3.05, -1.75);
  const hearthBounce = new THREE.PointLight(new THREE.Color(1.0, 0.55, 0.33), 15, 8.0, 1.8);
  hearthBounce.position.set(0.6, 0.55, -1.6);
  scene.add(hoodGlow, hearthBounce);
  // warm roof fills (fire light bouncing off the smoke and the upper walls): keep the trusses,
  // rafters and roof boards readable in warm light instead of a black void. The third one hangs
  // high by the front wall: a soft warm fill on the room-side faces of the foreground props (its
  // 2.9 m reach stops short of the anvil and the anvil-shot hammer, so the anvil close shot keeps its fire-side key).
  const roofFills = [[-2.4, 3.55, -0.6, 3.6, 3.6], [2.4, 3.55, -0.2, 6, 3.6], [0.6, 2.7, 2.9, 3.2, 2.9]].map(([x, y, z, i, r]) => {
    const l = new THREE.PointLight(new THREE.Color(1.0, 0.58, 0.38), i * 0.74, r, 1.5);
    l.position.set(x, y, z); scene.add(l); return l;
  });

  // ---- room ambient (look pass A): near-neutral, cool sky / faintly warm ground, so shadows are not orange ----
  const nightAmb = new THREE.HemisphereLight(new THREE.Color(0.29, 0.34, 0.46), new THREE.Color(0.35, 0.31, 0.27), 0.62);   // look A: a bit more neutral fill so the corners keep their old brightness
  scene.add(nightAmb);

  // ---- cold spills ----
  const doorSpill = new THREE.PointLight(MOON_COLOR, 2.2, 4.0, 1.7);
  doorSpill.position.set(ROOM.maxX + 0.6, 1.4, DOOR.center);
  const winSpill = new THREE.PointLight(MOON_COLOR, 2.6, 3.8, 1.6);
  winSpill.position.set(WINDOW.center, WINDOW.sill + 0.55, ROOM.minZ + 0.05);
  scene.add(doorSpill, winSpill);

  if (import.meta.env.DEV) window.__hsLights = lights;
  Object.assign(lights, { moon, env: proc, fireKey, fireInner, hoodGlow, hearthBounce, doorSpill, winSpill, roofFills, nightAmb });
  applyQuality();
  events.on('quality:change', () => { applyQuality(); envFrame = 0; });

  const base = { key: fireKey.intensity, inner: fireInner.intensity, hood: hoodGlow.intensity, hearth: hearthBounce.intensity, roof: roofFills.map((l) => l.intensity) };
  addSystem('fire-light', (dt, t) => {
    const G = fireGain(lights.fireLevel);
    const f = 0.84 + 0.11 * noise1(t * 7.0) + 0.08 * noise1(t * 17.0 + 3.1) - 0.05 * noise1(t * 2.1 + 9);
    lights.fireFlicker = f;
    const D = lights.roomDim;
    fireKey.intensity = base.key * G * f * D;
    fireKey.position.x = FIRE.key.x + (noise1(t * 4.0 + 5) - 0.5) * 0.06;
    fireInner.intensity = base.inner * G * (0.85 + 0.15 * f);
    hoodGlow.intensity = base.hood * G * (0.92 + 0.08 * f) * (0.4 + 0.6 * D); // reaches 7 m: half-dims with the room
    hearthBounce.intensity = base.hearth * G * f * D;
    roofFills.forEach((l, i) => { l.intensity = base.roof[i] * G * (0.94 + 0.06 * f) * D; });
  }, 300);

  // Room reflection capture: once, on the 3rd frame (all textures loaded, lights updated), and again
  // after a quality change. Runs just before the frame renders.
  let cube = null;
  addSystem('env-capture', () => {
    envFrame++;
    if (envFrame !== 3) return;
    cube = captureRoom(scene, proc, cube);
  }, 450);
  return lights;
}

function captureRoom(scene, proc, prev) {
  const size = quality.get().id === 'low' ? 128 : 256;
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
  const cam = new THREE.CubeCamera(0.05, 60, rt);
  cam.position.copy(ENV_PROBE);
  // particles are sized for the main view; keep them out of the capture
  const hidden = [];
  scene.traverse((o) => { if ((o.isPoints || o.userData.noEnv) && o.visible) { hidden.push(o); o.visible = false; } });
  const env0 = scene.environment;
  scene.environment = proc;
  // capture-only glow cards (art-directed reflection lobes): the fire-lit smoke under the roof
  // above the forge (gives flat iron, like the anvil face, its warm streak) and a cold sky lobe
  // over the door.
  const cards = [
    glowCard(new THREE.Color(1.0, 0.6, 0.3).multiplyScalar(1.1), 2.4, 1.6, [0.6, 3.5, -2.7]),
    glowCard(new THREE.Color(0.25, 0.42, 1.0).multiplyScalar(0.9), 1.6, 1.6, [5.2, 2.4, 0.1]),
  ];
  for (const c of cards) { c.lookAt(ENV_PROBE); scene.add(c); }
  const prevTarget = renderer.getRenderTarget();
  cam.update(renderer, scene);
  renderer.setRenderTarget(prevTarget);
  for (const o of hidden) o.visible = true;
  for (const c of cards) { scene.remove(c); c.geometry.dispose(); c.material.dispose(); }
  const pm = new THREE.PMREMGenerator(renderer);
  const out = pm.fromCubemap(rt.texture);
  pm.dispose();
  rt.dispose();
  if (env0 && env0 !== proc) env0.dispose?.();
  scene.environment = out.texture;
  lights.env = out.texture;
  return out;
}

let glowTex = null;
function glowCard(color, w, h, pos) {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, '#fff'); g.addColorStop(0.45, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    glowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(...pos);
  return m;
}

function applyQuality() {
  const q = quality.get();
  const k = lights.fireKey;
  k.castShadow = q.shadows && q.fireShadows;
  k.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
  k.shadow.map?.dispose(); k.shadow.map = null;
  const m = lights.moon;
  m.castShadow = q.shadows;
  m.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
  m.shadow.map?.dispose(); m.shadow.map = null;
}

// Procedural environment (used for the first frames and inside the capture): dark room, a hot
// forge lobe, cold door and window lobes. PMREM-filtered.
function makeEnvironment() {
  const s = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `varying vec3 vD;
      float blob(vec3 d, vec3 c, float k){ return pow(max(dot(d, normalize(c)), 0.0), k); }
      void main(){
        vec3 d = normalize(vD);
        vec3 col = vec3(0.014, 0.010, 0.009);
        col += vec3(0.03, 0.014, 0.006) * smoothstep(0.1, -0.6, d.y);
        col += vec3(3.0, 1.1, 0.3) * blob(d, vec3(0.1, -0.05, -1.0), 24.0);
        col += vec3(0.25, 0.09, 0.025) * blob(d, vec3(0.1, 0.1, -1.0), 4.0);
        col += vec3(0.12, 0.2, 0.42) * blob(d, vec3(1.0, 0.1, 0.0), 10.0);
        col += vec3(0.1, 0.16, 0.34) * blob(d, vec3(-0.5, 0.35, -1.0), 20.0);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), mat));
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0, 0.1, 50);
  pm.dispose();
  mat.dispose();
  return rt.texture;
}

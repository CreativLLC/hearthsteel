// Hot steel: black-body colour by temperature, the shared "work light" that hot metal and spark
// flashes cast (one unshadowed point light for the whole anvil area), and a placeholder blade.
// blackbody(tempC) -> linear RGB THREE.Color; steelGlow(tempC) -> { color, intensity } (HDR, blooms).
import * as THREE from 'three';
import { box } from '../geo.js';
import { handLight } from '../../player/hands/leather.js';

// Planck-based fit (Tanner Helland approximation) in Kelvin -> sRGB, then to linear.
export function blackbodyRGB(kelvin, out = new THREE.Color()) {
  const t = kelvin / 100;
  let r, g, b;
  if (t <= 66) { r = 255; g = 99.4708025861 * Math.log(t) - 161.1195681661; }
  else { r = 329.698727446 * Math.pow(t - 60, -0.1332047592); g = 288.1221695283 * Math.pow(t - 60, -0.0755148492); }
  if (t >= 66) b = 255; else if (t <= 19) b = 0; else b = 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const c = (v) => Math.max(0, Math.min(255, v)) / 255;
  return out.setRGB(c(r), c(g), c(b), THREE.SRGBColorSpace);
}

// Steel glow at tempC (Celsius). Below ~480 C nothing visible; ~550 faint dull red, 700 cherry,
// 850 orange, 1000 yellow-orange, 1150 yellow, 1300 white. The Helland fit is too yellow at low
// temperatures for what the eye sees on steel, so the low end is pushed toward deep red.
const _c = new THREE.Color();
export function steelGlow(tempC, out = { color: new THREE.Color(), intensity: 0 }) {
  const k = tempC + 273.15;
  blackbodyRGB(k, out.color);
  const red = THREE.MathUtils.smoothstep(tempC, 1180, 650); // 1 = deep red end
  out.color.g *= 1 - 0.65 * red; out.color.b *= 1 - 0.92 * red;
  const visible = THREE.MathUtils.smoothstep(tempC, 470, 760);
  // Radiance rises steeply with temperature (Stefan-Boltzmann-ish, compressed for gameplay).
  out.intensity = visible * Math.pow(Math.max(0, tempC - 430) / 620, 3.0) * 9;
  return out;
}

// Shared fake-light uniforms for materials near the work (anvil steel, gloves): where the glow is,
// its colour x strength, and the hot blade's line (A = near the tang, B = tip), world space.
export const workGlow = {
  uWarmPos: { value: new THREE.Vector3(0.3, 0.95, -0.1) },
  uWarmCol: { value: new THREE.Color(0, 0, 0) },
  uBladeA: { value: new THREE.Vector3(0, -9, 0) },
  uBladeB: { value: new THREE.Vector3(0, -9, 0) },
};

// ---- shared work light (hot metal + spark flashes) ----
// Two unshadowed point lights hugging the hot blade (heat-weighted centre + toward the tip) so it
// paints the anvil face, the hammer underside, the tong jaws and the gloves; flashes on impacts.
export const workLight = {
  light: null,
  light2: null,
  glow: 0,            // set by the hot workpiece each frame (sum of visible radiance)
  color: new THREE.Color(1, 0.5, 0.2),
  pos: new THREE.Vector3(),
  pos2: new THREE.Vector3(),
  flash: 0,           // spark flash level, decays
  flashPos: new THREE.Vector3(),
  ensure(scene) {
    if (this.light) return this.light;
    const mk = (name) => { const l = new THREE.PointLight(0xff8030, 0, 1.8, 2); l.name = name; l.castShadow = false; scene.add(l); return l; };
    this.light = mk('work-light');
    this.light2 = mk('work-light-2');
    return this.light;
  },
  addFlash(strength, pos) { this.flash = Math.max(this.flash, strength); if (pos) this.flashPos.copy(pos); },
  update(dt) {
    const l = this.light;
    if (!l) return;
    this.flash *= Math.exp(-dt * 14);
    const f = this.flash;
    _c.copy(this.color).multiplyScalar(this.glow).add(_c2.setRGB(1, 0.5, 0.16).multiplyScalar(f * 2.2));
    const I = this.glow + f * 2.2;
    l.color.copy(_c).multiplyScalar(1 / Math.max(I, 1e-3));
    l.intensity = this.glow * 0.026 + f * 2.2 * 0.08;
    l.position.copy(this.pos).lerp(this.flashPos, Math.min(1, f / Math.max(I, 1e-3)));
    const l2 = this.light2;
    l2.color.copy(this.color); l2.intensity = this.glow * 0.026; l2.position.copy(this.pos2);
    // never toggle .visible on lights: a change in the light count recompiles every material (a hitch)
    // the gloves/tools fake fill tracks the same light
    handLight.uFill.value.copy(l.color).multiplyScalar(Math.min(1.2, 0.4 + I * 0.08));
    workGlow.uWarmPos.value.copy(l.position);
    workGlow.uWarmCol.value.copy(l.color).multiplyScalar(Math.min(I, 14) * 0.12);
  },
};
const _c2 = new THREE.Color();

export function addHotBlade({ scene }, { pos = [0, 0.9, 0], temp = 1100, upright = false } = {}) {
  const { color, intensity } = steelGlow(temp);
  const mat = new THREE.MeshStandardMaterial({
    color: 0x3a3634, roughness: temp > 500 ? 0.6 : 0.25, metalness: temp > 500 ? 0.3 : 0.9,
    emissive: color, emissiveIntensity: intensity,
  });
  const blade = box(0.62, 0.012, 0.045, mat);
  if (upright) { blade.rotation.z = Math.PI / 2; }
  blade.position.set(...pos);
  scene.add(blade);
  return blade;
}

// Boot-time prewarm against first-use hitches (shader compiles, light-count changes, CSS injection).
// three.js recompiles EVERY material when the number of lights changes, and compiles a shader the
// first time a material/light combination is drawn; both cost 30-100 ms in the middle of play.
//   prewarmMinigames(scene) -> cleanup()   call before renderer.compileAsync(scene, camera) at boot,
//                                          then cleanup() after it (the programs stay cached)
//   stationLamp()                           the one shared work lamp for minigames (always in the scene,
//                                          intensity 0 when unused: never add or remove lights at runtime)
// Minigames reuse the same material types later (same shader source / customProgramCacheKey), so the
// compiled programs are found in the cache.
import * as THREE from 'three';
import { landingPrewarm } from './landing.js';
import { workLight } from '../../world/fx/hotmetal.js';
import { createWorkpiece } from '../../workpiece/workpiece.js';
import { getSparks } from '../../world/fx/sparks.js';
import { createEmbers, createShimmer } from '../forge/scene.js';
import { createMotes } from '../bench/fx.js';
import { glowCard, quenchCss } from '../quench/scene.js';
import { buildFinishedWeapon } from '../../weapons/finished.js';
import { preset } from '../../weapons/presets.js';
import { fxMaterials } from '../../weapons/elementfx.js';
import { vfxPrewarmMaterials } from '../../weapons/vfx.js';
import { dummyFxMaterial } from '../../weapons/dummyfx.js';
import { revealLights } from '../../weapons/reveal.js';
import { oreChunk } from '../enchant.js';
import { runeGlow } from '../rune/glow.js';
import { benchGlowMaterial } from '../rune/benchglow.js';
import { kitLayer } from './style.js';
import { thermo } from './thermo.js';
import { worldMarks } from './worldmarks.js';

let lamp = null;
export function stationLamp(scene) {
  if (!lamp) { lamp = new THREE.PointLight(0xffa050, 0, 1.6, 2); lamp.name = 'station-lamp'; lamp.castShadow = false; }
  if (scene && lamp.parent !== scene) scene.add(lamp);
  return lamp;
}

export function prewarmMinigames(scene, camera) {
  // lights that exist for the whole game: added now, before the first compile
  workLight.ensure(scene);
  stationLamp(scene);
  revealLights(scene);   // the reveal's staged key spot (intensity 0 until a reveal)
  // one of every minigame material, in front of the camera so nothing is skipped
  const at = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).add(camera.position);
  const made = [];
  const wp = createWorkpiece({ scene, shape: { type: 'longsword', drawOut: 1, point: 1, bevel: 0.6, fuller: 0.5 }, heat: 900, light: false });
  wp.attachTo({ pos: at.toArray(), yaw: 0 }, { u: 0.5 });
  wp.update(0);
  // the blade shader with every finish layer + runes on (one program; textures bound), the finished
  // weapons of each element (hilt metals, hafts, gem, element fx), the rune bench ore + guide glyph
  wp.setFinish({ flat: 1, oxide: 0.5, steel: 'master', crackU: 0.5, burn: 0.3, temper: { grid: new Array(144).fill(250), nu: 24, na: 6 } });
  const rg = runeGlow({ visual: wp, element: 'frost' }, { element: 'frost', n: 3 }); rg.show(rg.slots[0], 'isk', { reveal: 1, alpha: 1 });
  made.push(() => { rg.dispose(false); wp.dispose(); });
  const types = ['longsword', 'axe', 'spear', 'dagger'], els = ['frost', 'fire', 'lightning', 'frost'];
  types.forEach((t, i) => {
    const w = buildFinishedWeapon(preset(t, els[i], { steel: i === 0 ? 'master' : 'fine', parts: i === 3 ? { guard: 'gold-guard', grip: 'walnut-silver', pommel: 'gem-pommel' } : null }));
    w.object.position.copy(at); scene.add(w.object); w.fx?.burst(1); w.update(0.05, 0.05);
    made.push(() => w.dispose());
  });
  const ore = oreChunk('frost', 3); ore.position.copy(at); scene.add(ore);
  const fxm = [...fxMaterials(), benchGlowMaterial(), ...vfxPrewarmMaterials(), dummyFxMaterial(), ...landingPrewarm()].map((m) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), m); o.position.copy(at); scene.add(o); return o; });
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.003, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  tip.position.copy(at); scene.add(tip);
  made.push(() => { ore.removeFromParent(); ore.userData.crystalMat?.dispose(); fxm.forEach((o) => { o.geometry.dispose(); o.removeFromParent(); }); tip.removeFromParent(); tip.geometry.dispose(); tip.material.dispose(); });
  const embers = createEmbers(scene, 8); embers.puff(at, 4, { seed: 1 }); embers.advance(0.01);
  const shimmer = createShimmer(scene); shimmer.set(at, camera, 0.5, 0);
  const card = glowCard(scene); card.set(at, 0.5);
  const motes = ['water', 'steam', 'dust'].map((k) => { const m = createMotes(scene, k, 8); m.puff(at, 4, { seed: 2 }); m.advance(0.01); return m; });
  made.push(() => { embers.dispose(); shimmer.dispose(); card.dispose(); motes.forEach((m) => m.dispose()); });
  const wm = worldMarks(scene, { max: 1 }); wm.set(0, { pos: at, normal: new THREE.Vector3(0, 0, 1) });
  made.push(() => wm.dispose());
  const sp = getSparks(scene); sp.burst?.(at, { count: 4, seed: 3 });
  made.push(() => sp.clear?.());
  // UI: inject the kit / gauge / quench CSS now (style recalcs at boot, not on a step's first frame)
  kitLayer(); quenchCss();
  const th = thermo({ label: '' }); th.el.style.visibility = 'hidden';
  made.push(() => th.hide());
  return () => { for (const f of made) { try { f(); } catch (e) { console.warn('[prewarm] cleanup', e); } } };
}

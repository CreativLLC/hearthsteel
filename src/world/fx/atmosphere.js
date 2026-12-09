// Room atmosphere: registers the haze + moon-shaft post effect, smoke at the forge hood, a wide
// layer of embers drifting into the rafters, dust motes that sparkle in the moonlight, and a low
// snow gust over the door sill. All driven by clock.t (deterministic in shots).
import * as THREE from 'three';
import { post } from '../../core/post.js';
import { clock } from '../../core/clock.js';
import { renderer } from '../../core/renderer.js';
import { HazeEffect } from './haze.js';
import { createSmoke } from './smoke.js';
import { createMotes } from './motes.js';
import { createEmbers } from './embers.js';
import { createGust } from './snow.js';
import { lights, FIRE_COLOR } from '../lighting.js';
import { LANTERN_COLOR } from '../decor.js';
import { buildPracticals } from '../practicals.js';
import { ROOM, DOOR } from '../layout.js';

// Where the forge fire sits (for haze glow and smoke); the forge station may move it a little.
export const FIRE_POS = new THREE.Vector3(0.6, 1.05, -2.85);
export const SMOKE_ORIGIN = [0.6, 2.25, -2.45];

export function buildAtmosphere({ scene, mats, quality, addSystem }) {
  const q = quality.get();
  const practicals = buildPracticals({ scene, mats, addSystem });
  // haze lights: fire + lanterns (their glass), intensities follow the live lights
  const lanternPts = [];
  scene.traverse((o) => { if (o.isPointLight && o.parent?.name === 'decor') lanternPts.push(o); });
  const hazeLights = () => {
    const out = [{ pos: FIRE_POS, color: FIRE_COLOR, intensity: 0.32 * (0.2 + lights.fireLevel) * (lights.fireFlicker ?? 1), radius: 0.3, reach: 1.1 }];
    for (const l of lanternPts) out.push({ pos: l.position, color: LANTERN_COLOR, intensity: l.intensity * 0.035, radius: 0.22, reach: 0.45 });
    return out;
  };
  post.setHaze((camera) => new HazeEffect({ camera, moon: lights.moon, getLights: hazeLights, getTime: () => clock.t }));

  const smoke = createSmoke({ origin: SMOKE_ORIGIN, count: Math.round(36 * q.particles), rise: 2.8 });
  const embers = createEmbers({ origin: [FIRE_POS.x, 1.0, FIRE_POS.z + 0.2], count: Math.round(130 * q.particles), spread: 1.8, rise: 3.8, size: 22, seed: 91, color: [9, 2.6, 0.5] });
  const motes = createMotes({ count: Math.round(1600 * q.particles) });
  const gust = createGust({ origin: [ROOM.maxX + 1.4, 0.03, DOOR.center], dir: [-1, 0, 0.05], len: 2.4, count: Math.round(140 * q.particles) });
  scene.add(smoke, embers, motes, gust);

  addSystem('atmosphere', (dt, t) => {
    const pr = renderer.getPixelRatio();
    smoke.userData.update(t, pr, lights.fireLevel);
    embers.userData.update(t, pr);
    motes.userData.update(t, pr, lights.moon, lights.fireLevel);
    gust.userData.update(t, pr);
  }, 310);
  return { smoke, embers, motes, gust };
}

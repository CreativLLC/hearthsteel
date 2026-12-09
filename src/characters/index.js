// Characters entry: loads the pack in the background, owns the live client actors (up to 3 at once for the
// rush later) and one engine system that animates them and keeps the rim light directions in view space.
//   initCharacters({ scene, camera })      call once (game/index.js)
//   whenPack() -> Promise                  spawnClient(id, { pos:[x,z], yaw }) -> actor (pack must be loaded)
//   removeClient(actor)   actors (Set)     setRimDirs(warm, cold)   prewarmCharacters()
import * as THREE from 'three';
import { engine } from '../core/engine.js';
import { renderer } from '../core/renderer.js';
import { loadPack, packNow } from './pack.js';
import { createCharacter } from './character.js';
import { lookOf } from './roster.js';
import { updateRim, setCharLight } from './material.js';

export const actors = new Set();
// look B: the counter spot and where a client there rests the hands (wrists just in from the client-side edge)
export const COUNTER_REST = { spot: [3.34, 1.25], edgeX: 3.0, topY: 1.035, half: 0.17 };
const _f = new THREE.Vector3(), _hl = new THREE.Vector3(), _hr = new THREE.Vector3();
export function counterHands(a) {
  const p = a.root.position, S = COUNTER_REST.spot;
  const there = !a._inYard && !a._leaving && !a._walking && !a._holder && (p.x - S[0]) ** 2 + (p.z - S[1]) ** 2 < 0.06;
  const y = a.root.rotation.y; _f.set(Math.sin(y), 0, Math.cos(y));
  if (!there || _f.x > -0.4) { a.restHands(null, null); return; }
  const t = Math.min(0.75, Math.max(0.15, (p.x - COUNTER_REST.edgeX) / -_f.x));
  const lx = _f.z, lz = -_f.x, h = COUNTER_REST.half;
  _hl.set(p.x + _f.x * t + lx * h, COUNTER_REST.topY, p.z + _f.z * t + lz * h);
  _hr.set(p.x + _f.x * t - lx * h, COUNTER_REST.topY, p.z + _f.z * t - lz * h);
  a.restHands(_hl, _hr);
}
if (typeof window !== 'undefined') window.__hsChars = actors;
let ctx = null, rimWarm = null, rimCold = null;

export function initCharacters({ scene, camera }) {
  if (ctx) return;
  ctx = { scene, camera };
  loadPack().catch((e) => console.warn('[characters] pack failed', e));
  engine.addSystem('characters', (dt, t) => {
    if (!actors.size) return;
    updateRim(camera, { warm: rimWarm || undefined, cold: rimCold || undefined });
    for (const a of actors) { counterHands(a); a.update(dt, t); }
  }, 290);
}
export const whenPack = () => loadPack();
export const packReady = () => !!packNow();

// per-place character light (front fill + key), keyed by the place's warm-dir array (stage.js registers them)
export const PLACE_LIGHT = new WeakMap();
export function setRimDirs(warm, cold) {
  setCharLight(PLACE_LIGHT.get(warm) || { lit: 0.22, key: 0.95 });
  rimWarm = warm ? new THREE.Vector3(...warm).normalize() : null;
  rimCold = cold ? new THREE.Vector3(...cold).normalize() : null;
}

export function spawnClient(id, { pos = [0, 0], yaw = 0, scene = ctx?.scene } = {}) {
  const a = createCharacter(lookOf(id), { scene });
  a.root.position.set(pos[0], 0, pos[1]);
  a.root.rotation.y = yaw;
  a.update(0, 0);
  actors.add(a);
  return a;
}
export function removeClient(a) { if (!a) return; actors.delete(a); a.hold(null); a.dispose(); }

// compile the character programs (skinned body, accessories, contact shadow) once the pack is in, so the
// first client never hitches. Uses a client with every material kind, then throws it away.
let warmed = null;
export function prewarmCharacters() {
  if (warmed) return warmed;
  warmed = loadPack().then(async () => {
    if (!ctx) return;
    const a = createCharacter(lookOf('aldric'), {});
    const b = createCharacter(lookOf('seraphine'), {});
    const g = new THREE.Group(); g.add(a.root, b.root);
    g.position.set(ctx.camera.position.x, -50, ctx.camera.position.z);
    a.update(0, 0); b.update(0, 0);
    try { await renderer.compileAsync(g, ctx.camera, ctx.scene); } catch { /* ignore */ }
    a.dispose(); b.dispose();
  });
  return warmed;
}

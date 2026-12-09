// First-person controller: WASD + mouse look (pointer lock), Shift to run, E to use, Esc.
// Only active in 'explore' mode. Position lives in player.pos (x, z) and player.yaw/pitch.
import { prefs } from '../core/prefs.js';
import * as THREE from 'three';
import { input } from '../core/input.js';
import { events } from '../core/events.js';
import { engine } from '../core/engine.js';
import { state } from '../game/state.js';
import { resolveCircle } from '../world/colliders.js';
import { nearestStation } from '../world/world.js';
import { PLAYER } from '../world/layout.js';

export const player = {
  x: PLAYER.start[0], z: PLAYER.start[1], yaw: PLAYER.start[2], pitch: -0.08,
  eye: PLAYER.eye, sens: 0.0022,
  near: null, // nearest usable station { id, label, distance } or null
  teleport(x, z, yaw = this.yaw, pitch = this.pitch) {
    const p = resolveCircle(x, z, PLAYER.radius);
    this.x = p.x; this.z = p.z; this.yaw = yaw; this.pitch = pitch;
  },
  use() {
    const s = nearestStation(this.x, this.z);
    console.log(`[use] ${s ? s.id : '(nothing in reach)'}`);
    if (s) events.emit('station:use', s);
    return s;
  },
};

let camera = null;
const fwd = new THREE.Vector3(), right = new THREE.Vector3();

export function initPlayer(cam) {
  camera = cam;
  camera.rotation.order = 'YXZ';
  events.on('input:key', ({ code }) => {
    if (state.mode !== 'explore') return;
    if (code === 'KeyE') player.use();
  });
  camera.position.set(player.x, player.eye, player.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  engine.addSystem('player', update, 100);
}

function update(dt, t, clock) {
  if (state.mode !== 'explore') { input.consumeLook(); return; }
  const real = clock.realDt; // movement uses wall-clock so slow-mo photo mode still moves
  const look = input.consumeLook();
  // look deltas are summed per mouse event (never scaled by dt); speed + invert Y from prefs (settings panel)
  const sens = player.sens * prefs.get('mouse') * (state.settings.mouseSens ?? 1);
  player.yaw -= look.dx * sens;
  player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - look.dy * sens * (prefs.get('invertY') ? -1 : 1)));

  let mx = 0, mz = 0;
  if (input.down('KeyW')) mz += 1;
  if (input.down('KeyS')) mz -= 1;
  if (input.down('KeyA')) mx -= 1;
  if (input.down('KeyD')) mx += 1;
  if (mx || mz) {
    const len = Math.hypot(mx, mz); mx /= len; mz /= len;
    const speed = input.down('ShiftLeft') || input.down('ShiftRight') ? PLAYER.run : PLAYER.walk;
    fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    const nx = player.x + (fwd.x * mz + right.x * mx) * speed * real;
    const nz = player.z + (fwd.z * mz + right.z * mx) * speed * real;
    const p = resolveCircle(nx, nz, PLAYER.radius);
    player.x = p.x; player.z = p.z;
  }
  camera.position.set(player.x, player.eye, player.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  const near = nearestStation(player.x, player.z);
  if (near?.id !== player.near?.id) events.emit('station:near', near);
  player.near = near;
}

// Photo mode (Phase 8), P: a free camera for footage. WASD fly, mouse look (click to capture the mouse),
// Q / E down / up, wheel = field of view, Shift = fast, [ and ] = slow motion 1x, 0.5x, 0.25x, 0.1x,
// paused (clock.scale / clock.paused + clock.photoSlow: the whole game slows: world, fire, sparks, clients,
// a running minigame, hands, and the beat clock (it follows game time while slowed; the music ducks out
// and comes back on the beat at 1x, audio/music.js). All UI hides; a small help line fades in and out. While it is on, every
// game key and mouse button is held back (capture listeners on window stop them before core/input.js and
// the minigame input see them). P or Esc leaves and puts the camera back exactly where it was.
import * as THREE from 'three';
import { engine } from '../../core/engine.js';
import { clock } from '../../core/clock.js';
import { url } from '../../core/url.js';
import { renderer } from '../../core/renderer.js';
import { menus } from '../menus.js';

const SPEEDS = [1, 0.5, 0.25, 0.1, 0];
const CSS = `
.hs-photo-help { position: fixed; left: 50%; bottom: 3.2vh; transform: translateX(-50%); z-index: 200; pointer-events: none;
  font-family: var(--hs-font); font-size: calc(var(--hs-u) * 1.05); color: #f1e1bb; letter-spacing: 0.04em; white-space: nowrap;
  background: rgba(10,6,3,0.62); border: 1px solid rgba(201,162,74,0.55); border-radius: 3px; padding: 0.4em 1.1em; transition: opacity 0.8s ease; text-shadow: 0 1px 0 #000; }
.hs-photo-help b { color: var(--hs-brass-hi); font-weight: 600; }
.hs-photo-help.gone { opacity: 0; }
`;

export const photo = { active: false, speed: 1, toggle: null, set: null };

export default {
  id: 'photo',
  mount(root, { camera, state, ui }) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const help = document.createElement('div'); help.className = 'hs-photo-help gone'; help.style.display = 'none';
    document.body.appendChild(help);
    const held = new Set();
    const e3 = new THREE.Euler(0, 0, 0, 'YXZ');
    let saved = null, yaw = 0, pitch = 0, si = 0, fadeT = null, prevVisible = true;
    const pos = new THREE.Vector3();   // the photo camera's own position (the player / station camera keeps writing its own)
    const canvas = () => renderer.domElement;
    const say = (html) => {
      help.innerHTML = html; help.style.display = ''; help.classList.remove('gone');
      clearTimeout(fadeT); fadeT = setTimeout(() => help.classList.add('gone'), 3500);
    };
    const speedText = () => (SPEEDS[si] === 0 ? 'paused' : `${SPEEDS[si]}x`);
    const setSpeed = (i) => {
      si = Math.max(0, Math.min(SPEEDS.length - 1, i));
      clock.scale = SPEEDS[si] || 1; clock.paused = SPEEDS[si] === 0; clock.photoSlow = SPEEDS[si] !== 1; photo.speed = SPEEDS[si];
      say(`<b>Time</b> ${speedText()} &middot; <b>[</b> slower &middot; <b>]</b> faster`);
    };
    const enter = () => {
      saved = { pos: camera.position.clone(), quat: camera.quaternion.clone(), fov: camera.fov, order: camera.rotation.order };
      e3.setFromQuaternion(camera.quaternion, 'YXZ'); yaw = e3.y; pitch = e3.x; pos.copy(camera.position);
      prevVisible = ui.view.visible; ui.set({ visible: false });
      held.clear(); si = 0;
      photo.active = menus.flags.photo = true;
      say('<b>Photo mode</b> &middot; WASD fly &middot; Q/E down/up &middot; click + mouse look &middot; wheel FOV &middot; Shift fast &middot; [ ] slow motion &middot; P or Esc leaves');
    };
    const leave = () => {
      photo.active = menus.flags.photo = false;
      clock.scale = 1; clock.paused = false; clock.photoSlow = false; photo.speed = 1;
      camera.position.copy(saved.pos); camera.quaternion.copy(saved.quat); camera.rotation.order = saved.order; camera.fov = saved.fov; camera.updateProjectionMatrix();
      ui.set({ visible: prevVisible });
      held.clear(); help.classList.add('gone');
      setTimeout(() => { if (!photo.active) help.style.display = 'none'; }, 900);
    };
    const allowed = () => !url.shot && (state.mode === 'explore' || state.mode === 'station') && !menus.depth() && !menus.flags.dev;
    photo.toggle = () => { if (photo.active) leave(); else if (allowed()) enter(); return photo.active; };
    photo.set = setSpeed;

    const typing = (e) => { const t = e.target; return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable); };
    addEventListener('keydown', (e) => {
      if (typing(e)) return;
      if (e.code === 'KeyP' && !e.repeat) { if (photo.active || allowed()) { photo.toggle(); e.stopImmediatePropagation(); e.preventDefault(); } return; }
      if (!photo.active) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (e.repeat) return;
      if (e.code === 'Escape') { leave(); return; }
      if (e.code === 'BracketLeft') setSpeed(si + 1);
      else if (e.code === 'BracketRight') setSpeed(si - 1);
      held.add(e.code);
    }, true);
    addEventListener('keyup', (e) => { held.delete(e.code); }, true);   // keyups pass on (core/input.js clears its own held keys)
    for (const ev of ['mousedown', 'mouseup', 'click', 'contextmenu', 'pointerdown', 'pointerup']) {
      addEventListener(ev, (e) => {
        if (!photo.active) return;
        e.stopImmediatePropagation(); if (ev === 'contextmenu') e.preventDefault();
        if (ev === 'mousedown' && document.pointerLockElement !== canvas()) { try { canvas().requestPointerLock()?.catch?.(() => {}); } catch { /* ignore */ } }
      }, true);
    }
    addEventListener('mousemove', (e) => {
      if (!photo.active) return;
      e.stopImmediatePropagation();
      if (document.pointerLockElement !== canvas()) return;
      yaw -= e.movementX * 0.0022; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * 0.0022));
    }, true);
    addEventListener('wheel', (e) => {
      if (!photo.active) return;
      e.stopImmediatePropagation(); e.preventDefault();
      camera.fov = Math.max(12, Math.min(95, camera.fov * Math.exp((e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY) * 0.0012))); camera.updateProjectionMatrix();
      say(`<b>Field of view</b> ${Math.round(camera.fov)}&deg;`);
    }, { capture: true, passive: false });

    const f = new THREE.Vector3(), r = new THREE.Vector3();
    engine.addSystem('photo-cam', (dt, t, ck) => {
      if (!photo.active) return;
      const d = ck.realDt, sp = (held.has('ShiftLeft') || held.has('ShiftRight') ? 7 : 1.8) * d;
      f.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      r.set(Math.cos(yaw), 0, -Math.sin(yaw));
      if (held.has('KeyW')) pos.addScaledVector(f, sp);
      if (held.has('KeyS')) pos.addScaledVector(f, -sp);
      if (held.has('KeyD')) pos.addScaledVector(r, sp);
      if (held.has('KeyA')) pos.addScaledVector(r, -sp);
      if (held.has('KeyE')) pos.y += sp;
      if (held.has('KeyQ')) pos.y -= sp;
      camera.position.copy(pos);
      camera.rotation.order = 'YXZ'; camera.rotation.set(pitch, yaw, 0);
    }, 460);
    // test hook: __hs.photo
    if (window.__hs) window.__hs.photo = photo;
    void root;
  },
};

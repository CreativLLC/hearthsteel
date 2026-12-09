// The whole room, like docs/ref/13-workshop.png: camera low behind the anvil so the anvil is the hero
// in the centre foreground with a glowing blade and a frozen spark burst on it; the forge is the hot
// heart a third from the top, grindstone + quench + racks fill the left, bellows + the counter's
// room-side end (cloth, ledger, quill, lantern) the right. Labels + counters on, each pinned just
// above its object in this frame.
import * as THREE from 'three';
import { createWorkpiece } from '../../workpiece/workpiece.js';
import { getSparks } from '../../world/fx/sparks.js';
import { anvilAnchors } from '../../player/hands/anvil-work.js';
import { setLabelPin } from '../../ui/panels/labels.js';

export const WORKSHOP_PINS = {
  anvil: [0.3, 1.02, -0.1],
  workbench: [-1.18, 2.58, -3.25],
  forge: [0.6, 2.02, -2.25],
  quench: [-2.55, 0.8, -1.25],
  grindstone: [-2.3, 1.3, 0.6],
  'weapon-rack': [-4.2, 2.24, -1.6],
  counter: [2.5, 1.3, 1.0],
};

export default {
  id: 'workshop',
  camera: { pos: [0.85, 1.8, 3.95], target: [0.3, 0.9, -1.6], fov: 62 },
  time: 12.0,
  seed: 1301,
  state: { gold: 1540, night: 4 },
  hud: { counters: true, labels: true, crosshair: false, prompt: null },
  setup(ctx) {
    for (const el of document.querySelectorAll('.hs-label')) if (el.textContent === 'Whetstone') el.style.visibility = 'hidden';
    for (const [id, at] of Object.entries(WORKSHOP_PINS)) setLabelPin(id, at);
    // hot blade on the anvil face: orange body, yellow-white where it was just struck
    const A = anvilAnchors();
    const wp = createWorkpiece({
      scene: ctx.scene,
      shape: { type: 'longsword', drawOut: 1, point: 1, bevel: 0.8, fuller: 0.35, guard: 1, straightness: 0.985, symmetry: 0.96, marks: 0.5, seed: 3 },
      heat: (u) => 820 + 280 * Math.min(1, u / 0.3) + 180 * Math.exp(-Math.pow((u - 0.4) / 0.14, 2)) - 90 * Math.max(0, u - 0.8) / 0.2,
    });
    wp.attachTo({ pos: A.face.clone().add(new THREE.Vector3(0, 0, 0.012)).toArray(), yaw: 0.14 }, { u: 0.27 });
    const hit = wp.pointAt(0.4);
    wp.strikeAt(0.4, 1);
    const sp = getSparks(ctx.scene);
    // keep the burst out of the room reflection capture (a cube face that sees sparks edge-on
    // divides by ~0 and the NaN env map blacks out the whole frame)
    sp.mesh.userData.noEnv = true; sp.flash.userData.noEnv = true;
    sp.setColliders([
      { y: A.top, x: [A.span[0], A.span[1]], z: [A.face.z - A.halfZ, A.face.z + A.halfZ], bounce: 0.32 },
      { y: 0.0, x: [-10, 10], z: [-10, 10], bounce: 0.25 },
    ]);
    sp.burst(hit, { quality: 1, heat: 0.95, seed: 7 });
    sp.advance(0.09, { keepFlash: true });
    // the billet's own glow: warm key on the anvil face, the stump front and the floor around it
    const glow = new THREE.PointLight(new THREE.Color(1.0, 0.36, 0.1), 2.4, 2.2, 2);
    glow.position.copy(hit).add(new THREE.Vector3(0.05, 0.16, 0.22));
    ctx.scene.add(glow);
    // the moon, framed in the window from this camera (the painted one sits out of frame here)
    const moonTex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128;
      const x = c.getContext('2d');
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, '#f4f8ff'); g.addColorStop(0.34, '#dfe8ff'); g.addColorStop(0.4, 'rgba(150,180,255,0.55)'); g.addColorStop(0.6, 'rgba(70,110,230,0.18)'); g.addColorStop(1, 'rgba(40,70,200,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      x.fillStyle = 'rgba(150,160,190,0.35)'; for (const [cx, cy, r] of [[56, 54, 7], [72, 70, 5], [60, 76, 4], [74, 52, 3]]) { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const moon = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: moonTex, color: new THREE.Color(1.6, 1.7, 2.0), transparent: true, depthWrite: false, fog: false }));
    moon.position.set(-5.55, 2.25, -10.75); moon.lookAt(0.95, 1.85, 2.95); moon.userData.noEnv = true;
    ctx.scene.add(moon);
  },
};

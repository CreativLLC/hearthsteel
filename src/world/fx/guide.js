// Next-target highlight: where the flow wants the smith to go next (flow.nextAction(): a station, the
// counter / client) gets a soft pulsing halo over the station, a brass diamond marker floating above it
// (DOM, UI kit style), a ring on the floor at the standing spot, and a small arrow at the screen edge
// when the target is out of view. It fades out when the player arrives (E reaches the station) or leaves
// explore mode.
// Cost: two quads built at load (compiled by renderer.compileAsync; never added/removed, no lights, no
// material changes, only uniforms) + 2 DOM nodes. Measured < 0.05 ms GPU at 2560x1440.
//   initGuide({ scene, camera, player, target: () => stationId | null })   ?guide=<stationId> forces one (shots)
import * as THREE from 'three';
import { engine } from '../../core/engine.js';
import { events } from '../../core/events.js';
import { url } from '../../core/url.js';
import { state } from '../../game/state.js';
import { stations } from '../stations/index.js';
import { world } from '../world.js';
import { ui } from '../../ui/ui.js';

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// uMode 0 = halo over the station (soft rim), 1 = floor ring
const FRAG = /* glsl */`
uniform float uMode, uA, uT; uniform vec3 uCol;
varying vec2 vUv;
void main() {
  vec2 q = vUv * 2.0 - 1.0;
  float d = length(q), a;
  float pulse = 0.75 + 0.25 * sin(uT * 3.2);
  if (uMode < 0.5) {
    float glow = exp(-d * d * 4.2) * (1.0 - smoothstep(0.8, 1.0, d));
    float halo = exp(-pow((d - 0.55) / 0.22, 2.0)) * 0.35;
    a = (glow + halo) * pulse;
  } else {
    float aa = fwidth(d) * 1.5;
    float ring = 1.0 - smoothstep(0.06 - aa, 0.06 + aa, abs(d - 0.82));
    float wave = fract(uT * 0.55);
    float inward = (1.0 - smoothstep(0.03, 0.09, abs(d - (1.0 - 0.55 * wave)))) * (1.0 - wave);
    float soft = exp(-pow((d - 0.82) / 0.2, 2.0)) * 0.35;
    a = (ring * 0.9 + inward * 0.6 + soft) * (1.0 - smoothstep(0.96, 1.0, d)) * (0.8 + 0.2 * pulse);
  }
  gl_FragColor = vec4(uCol * a * uA, 0.0);           // additive (ONE, ONE)
}`;

function mat(mode, col) {
  return new THREE.ShaderMaterial({
    name: 'hs-guide', vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uMode: { value: mode }, uA: { value: 0 }, uT: { value: 0 }, uCol: { value: new THREE.Color(...col) } },
    transparent: true, depthWrite: false, toneMapped: false, fog: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
}

const CSS = `
.gd-marker { position: absolute; width: calc(var(--hs-u) * 2.6); height: calc(var(--hs-u) * 3.6); margin: calc(var(--hs-u) * -3.6) 0 0 calc(var(--hs-u) * -1.3); pointer-events: none;
  filter: drop-shadow(0 2px 3px rgba(0,0,0,0.8)) drop-shadow(0 0 6px rgba(255,200,90,0.55)); transition: opacity 0.3s; }
.gd-marker i { position: absolute; left: 50%; top: 0; width: calc(var(--hs-u) * 1.9); height: calc(var(--hs-u) * 1.9); margin-left: calc(var(--hs-u) * -0.95); transform: rotate(45deg);
  background: linear-gradient(135deg, #fff1c4 0%, #f3d98a 30%, #c9a24a 60%, #6e5118 100%); border: 2px solid #2a1a0c; box-shadow: inset 0 0 0 2px rgba(255,240,200,0.5);
  animation: gd-bob 1.4s ease-in-out infinite alternate; }
.gd-marker i::after { content: ''; position: absolute; inset: 30%; background: #2a1a0c; border-radius: 1px; }
.gd-marker b { position: absolute; left: 50%; bottom: 0; width: 2px; height: calc(var(--hs-u) * 1.2); margin-left: -1px; background: linear-gradient(#f3d98a, transparent); }
@keyframes gd-bob { from { transform: translateY(0) rotate(45deg); } to { transform: translateY(calc(var(--hs-u) * -0.5)) rotate(45deg); } }
.gd-arrow { position: absolute; width: calc(var(--hs-u) * 3.2); height: calc(var(--hs-u) * 3.2); margin: calc(var(--hs-u) * -1.6) 0 0 calc(var(--hs-u) * -1.6); pointer-events: none; transition: opacity 0.3s;
  border-radius: 50%; background: radial-gradient(circle at 50% 40%, #3a2a1a, #140c06); border: 2px solid #c9a24a; box-shadow: 0 2px 6px rgba(0,0,0,0.7), 0 0 8px rgba(255,190,80,0.35); }
.gd-arrow i { position: absolute; inset: 22%; background: linear-gradient(90deg, #c9a24a, #fff1c4); clip-path: polygon(0 20%, 55% 20%, 55% 0, 100% 50%, 55% 100%, 55% 80%, 0 80%); }
`;

export function initGuide({ scene, camera, player, target }) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat(0, [1.0, 0.72, 0.32]));
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat(1, [1.15, 0.85, 0.42]));
  ring.rotation.x = -Math.PI / 2;
  for (const m of [halo, ring]) { m.frustumCulled = false; m.renderOrder = 9; m.userData.noEnv = true; scene.add(m); }
  halo.renderOrder = 10; halo.material.depthTest = false;   // a soft light over the station, not hidden by it
  const uiRoot = document.getElementById('ui') || document.body;
  const marker = document.createElement('div'); marker.className = 'gd-marker'; marker.innerHTML = '<i></i><b></b>'; marker.style.opacity = 0;
  const arrow = document.createElement('div'); arrow.className = 'gd-arrow'; arrow.innerHTML = '<i></i>'; arrow.style.opacity = 0;
  uiRoot.append(marker, arrow);

  const forced = url.get('guide');
  const cache = new Map();
  const v = new THREE.Vector3(), c = new THREE.Vector3(), box = new THREE.Box3(), sz = new THREE.Vector3();
  let alpha = 0, cur = null, ready = false;
  events.once('ready', () => { ready = true; });

  function info(id) {
    if (cache.has(id)) return cache.get(id);
    const def = stations.get(id); if (!def) return null;
    const placed = world.placed?.find((p) => p.def.id === id);
    if (placed) box.setFromObject(placed.root); else box.makeEmpty();
    const [x, z] = def.pos;
    const centre = box.isEmpty() ? new THREE.Vector3(x, 0.8, z) : box.getCenter(new THREE.Vector3());
    if (!box.isEmpty()) box.getSize(sz); else sz.set(1, 1.2, 1);
    const top = new THREE.Vector3(centre.x, Math.min(def.labelY ?? 9, box.isEmpty() ? 9 : box.max.y, centre.y + 1.1) + 0.12, centre.z);
    if (ui.view.labels) top.y += 0.42;   // above the station's label plate when labels show
    // standing spot: toward the station's close view, inside its use radius
    const vp = def.view?.pos || [x, 0, z + 1];
    let dx = vp[0] - x, dz = vp[2] - z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const r = Math.min(L, (def.useRadius ?? 1.2) * 0.72);
    const spot = new THREE.Vector3(x + dx * r, 0.03, z + dz * r);
    const it = { def, centre, radius: Math.min(1.4, Math.max(0.45, Math.max(sz.x, sz.z, sz.y * 0.8) * 0.62)), top, spot };
    cache.set(id, it);
    return it;
  }
  const arrived = (id) => { const n = player?.near?.id; return n === id || (id === 'forge' && n === 'bellows') || (id === 'bellows' && n === 'forge'); };
  const project = (p) => { v.copy(p).project(camera); return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight, behind: v.z > 1, ndc: v }; };

  engine.addSystem('guide', (dt, t, clock) => {
    const want = forced || (ready && state.mode === 'explore' ? target() : null);
    const id = want && (forced || !arrived(want)) ? want : null;
    if (id) cur = id;
    const rdt = clock.realDt || 0.016;
    alpha += ((id ? 1 : 0) - alpha) * (1 - Math.exp(-rdt * (id ? 5 : 9)));
    if (forced) alpha = 1;
    if (!ready && !forced) { halo.visible = ring.visible = true; halo.material.uniforms.uA.value = ring.material.uniforms.uA.value = 0; return; } // compiled with the scene
    const it = cur ? info(cur) : null;
    const show = it && alpha > 0.01;
    halo.visible = ring.visible = !!show;
    if (!show) { marker.style.opacity = 0; arrow.style.opacity = 0; return; }
    const T = clock.frozen ? 1.2 : performance.now() / 1000;
    // halo: camera-facing, pulled toward the camera by its radius so the station does not hide it
    c.copy(camera.position).sub(it.centre).normalize();
    halo.position.copy(it.centre).addScaledVector(c, it.radius * 0.85);
    halo.quaternion.copy(camera.quaternion);
    halo.scale.setScalar(it.radius * 2.0);
    ring.position.copy(it.spot); ring.scale.setScalar(0.95);
    for (const m of [halo, ring]) { m.material.uniforms.uA.value = alpha * (m === halo ? 0.42 : 0.9); m.material.uniforms.uT.value = T; }
    // marker above it; edge arrow when the target is off screen
    const pt = project(v.copy(it.top));
    const W = innerWidth, H = innerHeight, m = Math.max(28, W * 0.035);
    const onScreen = !pt.behind && pt.x > m && pt.x < W - m && pt.y > m && pt.y < H - m;
    marker.style.opacity = onScreen ? alpha : 0;
    marker.style.left = `${pt.x}px`; marker.style.top = `${pt.y}px`;
    if (!onScreen) {
      let dx = pt.ndc.x, dy = -pt.ndc.y;
      if (pt.behind) { dx = -dx; dy = -dy; }
      const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const k = Math.min((W / 2 - m) / Math.abs(dx || 1e-6), (H / 2 - m) / Math.abs(dy || 1e-6));
      arrow.style.left = `${W / 2 + dx * k}px`; arrow.style.top = `${H / 2 + dy * k}px`;
      arrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
      arrow.style.opacity = alpha;
    } else arrow.style.opacity = 0;
  }, 320);
  return { halo, ring, marker, arrow };
}

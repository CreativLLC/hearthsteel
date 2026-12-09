// Shared visuals for harden (step 7) and temper (step 8):
//   bladeSkin(visual)      a thin layer on the blade (shares the workpiece mesh geometry, so it follows
//                          every shape morph): oxide temper colours from a NU x NA grid (spine -> edge)
//                          on polished bright steel, and a quench-crack hairline. Stays on the visual
//                          after the step (gw._skin) until the workpiece shader takes these over:
//                          values for it = gw.finish.temper { grid (Tmax C, NU x NA), nu, na } and
//                          gw.finish.crackU.
//   glowCard(scene)        additive radial glow (the orange flash under the quench surface)
//   heatMap()              HUD: one bar per blade part coloured by its glow, the hardening bracket
//   quenchChoice()         HUD: OIL / WATER brass plaques with one true line each
//   temperStrips(cfg)      HUD: the wanted colour bands vs the live colours (blade side view), per
//                          zone markers (too pale / right / too far) and a match meter
//   oxideColor(T)          temper colour of polished steel that reached T (C), as [r, g, b] 0..1
//   tongsHold(hands)       the left glove holding the blade's tang in the tongs (pose per frame)
import * as THREE from 'three';
import { section, TYPES } from '../../workpiece/shape.js';
import { steelGlow } from '../../world/fx/hotmetal.js';
import { TEMPER_COLORS } from '../../game/data/craft.js';
import { el } from '../kit/style.js';
import { tongsPoseFromJaw } from '../../player/hands/index.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));

// ---------------------------------------------------------------------------------------------
import { oxideColor } from '../../workpiece/oxide.js';
export { oxideColor };
const css3 = (c) => `rgb(${Math.round(255 * Math.pow(c[0], 1 / 2.2))},${Math.round(255 * Math.pow(c[1], 1 / 2.2))},${Math.round(255 * Math.pow(c[2], 1 / 2.2))})`;
export const oxideCss = (T) => css3(oxideColor(T));

// ---------------------------------------------------------------------------------------------
export function heelU(shape) { const T = TYPES[shape.type] || TYPES.longsword; return T.tang[0] / (T.tang[0] + T.blade[0]); }

export function bladeSkin(visual, { nu = 24, na = 6 } = {}) {
  // adapter onto the workpiece shader (wp.setFinish): polished flats + temper oxide grid + crack hairline
  const api = {
    mesh: visual.mesh,
    sync() {},
    // grid: Float32Array nu*na of Tmax (C), row-major [u][a] with a = 0 spine .. 1 edge
    setTemper(grid) { visual.setFinish({ temper: { grid, nu, na }, flat: 1, oxide: 1 }); },
    polish(on) { visual.setFinish({ flat: on ? 1 : 0 }); },
    // u: whole-length u of the crack (null = none)
    crack(u) {
      if (u == null) { visual.setFinish({ crackU: -1 }); return; }
      const h = heelU(visual.shape);
      visual.setFinish({ crackU: (u - h) / Math.max(1e-3, 1 - h), crackSev: 0.75 });
    },
    dispose() {},
  };
  return api;
}

// ---------------------------------------------------------------------------------------------
export function glowCard(scene, { size = 0.5, color = [1, 0.42, 0.12] } = {}) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uI: { value: 0 }, uC: { value: new THREE.Color(...color) }, uT: { value: 0 } },
    vertexShader: /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`uniform float uI, uT; uniform vec3 uC; varying vec2 vUv;
      void main(){ vec2 c = vUv - 0.5; float d = length(c * vec2(1.0, 1.6)) * 2.0;
        float w = 0.85 + 0.15 * sin(uT * 23.0 + c.x * 30.0) * sin(uT * 17.0 - c.y * 25.0);
        float a = exp(-d * d * 4.0) * uI * w;
        gl_FragColor = vec4(uC * a, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  m.rotation.x = -Math.PI / 2; m.renderOrder = 7; m.frustumCulled = false; m.userData.noEnv = true; m.name = 'mg-glowcard';
  scene.add(m);
  return {
    mesh: m,
    set(pos, intensity, t = 0) { m.position.copy(pos); mat.uniforms.uI.value = intensity; mat.uniforms.uT.value = t; m.visible = intensity > 0.002; },
    dispose() { m.removeFromParent(); m.geometry.dispose(); mat.dispose(); },
  };
}

// ---------------------------------------------------------------------------------------------
const CSS = `
.mg-hmap { position: absolute; left: 50%; top: calc(var(--hs-u) * 3); transform: translateX(-50%); pointer-events: none; animation: mg-fade 0.4s ease-out;
  filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.6) rgba(0,0,0,0.8)); }
.mg-hmap .ttl { display: block; width: max-content; margin: 0 auto calc(var(--hs-u) * 0.5); font-size: calc(var(--hs-u) * 1.45); padding: calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 2.4);
  text-transform: uppercase; letter-spacing: 0.12em; transition: color 0.2s, text-shadow 0.2s; }
.mg-hmap.even .ttl { color: #fff3c8; text-shadow: 0 0 calc(var(--hs-u) * 1) #ffb030, 0 1px 0 #000; }
.mg-hmap .box { position: relative; display: flex; gap: calc(var(--hs-u) * 0.35); padding: calc(var(--hs-u) * 0.55) calc(var(--hs-u) * 0.7); border-radius: calc(var(--hs-u) * 0.7);
  background: linear-gradient(180deg, rgba(36,24,14,0.92), rgba(14,9,5,0.92)); box-shadow: 0 0 0 2px #c9a24a, 0 0 0 3px #2a1a0c, inset 0 0 calc(var(--hs-u) * 0.8) #000; }
.mg-hmap .c { position: relative; width: calc(var(--hs-u) * 2.6); height: calc(var(--hs-u) * 7.5); border-radius: calc(var(--hs-u) * 0.3); background: #0d0705; overflow: hidden;
  box-shadow: inset 0 0 0 1px rgba(201,162,74,0.35); }
.mg-hmap .c i { position: absolute; left: 0; right: 0; bottom: 0; border-radius: 2px 2px 0 0; }
.mg-hmap .c.hot { box-shadow: inset 0 0 0 2px #ff5a20, 0 0 calc(var(--hs-u) * 0.6) #ff5a20; }
.mg-hmap .c.in { box-shadow: inset 0 0 0 1px #fff1c4; }
.mg-hmap .br { position: absolute; left: calc(var(--hs-u) * 0.25); right: calc(var(--hs-u) * 0.25); border-top: 2px solid #ffe7a0; border-bottom: 2px solid #ffe7a0;
  background: rgba(255, 230, 150, 0.16); box-shadow: 0 0 calc(var(--hs-u) * 0.6) rgba(255,210,110,0.8); }
.mg-hmap.even .br { background: rgba(255, 240, 170, 0.4); animation: qh-pulse 0.6s ease-in-out infinite; }
@keyframes qh-pulse { 50% { background: rgba(255, 245, 190, 0.65); box-shadow: 0 0 calc(var(--hs-u) * 1.2) rgba(255,220,120,1); } }
.mg-hmap .ends { display: flex; justify-content: space-between; margin-top: calc(var(--hs-u) * 0.35); font-size: calc(var(--hs-u) * 0.9); letter-spacing: 0.1em;
  font-variant: small-caps; color: var(--hs-brass-hi); text-shadow: 0 1px 0 #000; }
.mg-hmap .lbl { position: absolute; right: calc(100% + var(--hs-u) * 0.8); font-size: calc(var(--hs-u) * 0.95); color: #ffe7a0; white-space: nowrap; transform: translateY(-50%);
  text-shadow: 0 1px 0 #000, 0 0 4px #000; font-variant: small-caps; letter-spacing: 0.06em; }
.mg-qc { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; gap: calc(var(--hs-u) * 4); pointer-events: none; animation: mg-in 0.3s ease-out; }
.mg-qc .pl { width: calc(var(--hs-u) * 22); padding: calc(var(--hs-u) * 1.4) calc(var(--hs-u) * 1.8); border-radius: calc(var(--hs-u) * 0.8); text-align: center;
  background: linear-gradient(180deg, #3a2814, #1a100a); box-shadow: 0 0 0 calc(var(--hs-u) * 0.2) #6e5118, 0 0 0 calc(var(--hs-u) * 0.4) #c9a24a, 0 0 0 calc(var(--hs-u) * 0.55) #2a1a0c, 0 calc(var(--hs-u) * 0.6) calc(var(--hs-u) * 1.4) rgba(0,0,0,0.8);
  transition: transform 0.18s, box-shadow 0.18s, filter 0.18s; filter: brightness(0.82); }
.mg-qc .pl.sel { transform: scale(1.07); filter: brightness(1.12); box-shadow: 0 0 0 calc(var(--hs-u) * 0.2) #a07a28, 0 0 0 calc(var(--hs-u) * 0.4) #ffe7a0, 0 0 calc(var(--hs-u) * 2) rgba(255,200,90,0.9); }
.mg-qc h3 { margin: 0 0 calc(var(--hs-u) * 0.5); font-size: calc(var(--hs-u) * 2.6); letter-spacing: 0.16em; font-variant: small-caps; color: #fff1c4; text-shadow: 0 2px 0 #3a1a00; }
.mg-qc p { margin: 0; font-size: calc(var(--hs-u) * 1.15); line-height: 1.35; color: var(--hs-text); }
.mg-qc .k { margin-top: calc(var(--hs-u) * 0.8); font-size: calc(var(--hs-u) * 1.0); color: var(--hs-brass-hi); }
.mg-qc .ic { height: calc(var(--hs-u) * 3); display: flex; align-items: center; justify-content: center; margin-bottom: calc(var(--hs-u) * 0.4); }
.mg-qc .ic b { width: calc(var(--hs-u) * 5); height: calc(var(--hs-u) * 2.2); border-radius: 0 0 calc(var(--hs-u) * 1) calc(var(--hs-u) * 1); display: block;
  box-shadow: inset 0 calc(var(--hs-u) * 0.4) 0 rgba(255,255,255,0.25), 0 0 0 2px #c9a24a; }
.mg-qc-tip { position: absolute; left: 50%; top: calc(50% + var(--hs-u) * 11); transform: translateX(-50%); font-size: calc(var(--hs-u) * 1.15); font-style: italic; color: var(--hs-text);
  text-shadow: 0 1px 0 #000, 0 0 6px #000; white-space: nowrap; pointer-events: none; }
.mg-qc-tip b { color: #fff1c4; font-style: normal; }
.mg-tstrip { position: absolute; right: calc(var(--hs-u) * 2.4); top: calc(var(--hs-u) * 2.4); width: calc(var(--hs-u) * 34); padding: calc(var(--hs-u) * 1.1) calc(var(--hs-u) * 1.3) calc(var(--hs-u) * 0.9);
  border-radius: calc(var(--hs-u) * 0.8); background: linear-gradient(180deg, rgba(38,26,14,0.93), rgba(14,9,5,0.93)); pointer-events: none; animation: mg-fade 0.4s ease-out;
  box-shadow: 0 0 0 2px #c9a24a, 0 0 0 3px #2a1a0c, 0 calc(var(--hs-u) * 0.5) calc(var(--hs-u) * 1.2) rgba(0,0,0,0.7); }
.mg-tstrip .ttl { position: absolute; left: 50%; top: 0; transform: translate(-50%, -60%); font-size: calc(var(--hs-u) * 1.35); padding: calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 2.2);
  text-transform: uppercase; letter-spacing: 0.12em; white-space: nowrap; }
.mg-tstrip .row { display: flex; align-items: center; gap: calc(var(--hs-u) * 0.8); margin-top: calc(var(--hs-u) * 0.5); }
.mg-tstrip .row span { width: calc(var(--hs-u) * 4.4); font-size: calc(var(--hs-u) * 0.95); letter-spacing: 0.08em; font-variant: small-caps; color: var(--hs-brass-hi); text-align: right; }
.mg-tstrip canvas { flex: 1; width: 0; height: calc(var(--hs-u) * 4.6); }
.mg-tstrip .scale { display: flex; height: calc(var(--hs-u) * 1.1); margin: calc(var(--hs-u) * 0.6) 0 0 calc(var(--hs-u) * 5.2); border-radius: 2px; overflow: hidden; box-shadow: 0 0 0 1px #6e5118; }
.mg-tstrip .scale i { flex: 1; }
.mg-tstrip .names { display: flex; margin-left: calc(var(--hs-u) * 5.2); font-size: calc(var(--hs-u) * 0.78); color: #e8d4a0; font-variant: small-caps; letter-spacing: 0.04em; }
.mg-tstrip .names b { flex: 1; text-align: center; font-weight: 400; }
.mg-tstrip .zones { display: flex; gap: calc(var(--hs-u) * 0.6); margin-top: calc(var(--hs-u) * 0.8); }
.mg-tstrip .z { flex: 1; padding: calc(var(--hs-u) * 0.35) calc(var(--hs-u) * 0.5); border-radius: calc(var(--hs-u) * 0.4); font-size: calc(var(--hs-u) * 0.95); text-align: center;
  background: rgba(0,0,0,0.35); box-shadow: inset 0 0 0 1px #6e5118; color: var(--hs-text); transition: box-shadow 0.2s, color 0.2s; }
.mg-tstrip .z em { display: block; font-style: normal; font-size: calc(var(--hs-u) * 1.15); font-variant: small-caps; letter-spacing: 0.06em; }
.mg-tstrip .z.right { box-shadow: inset 0 0 0 2px #9ee060, 0 0 calc(var(--hs-u) * 0.6) rgba(150,230,90,0.6); } .mg-tstrip .z.right em { color: #c8ff90; }
.mg-tstrip .z.pale em { color: #e8e0c0; } .mg-tstrip .z.far { box-shadow: inset 0 0 0 2px #ff6a30; } .mg-tstrip .z.far em { color: #ffb090; }
.mg-tstrip .meter { position: relative; height: calc(var(--hs-u) * 1.3); margin-top: calc(var(--hs-u) * 0.8); border-radius: 999px; background: #120804; box-shadow: 0 0 0 1px #c9a24a; overflow: hidden; }
.mg-tstrip .meter i { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #8a5a1a, #f2c45a, #fff1c4); transition: width 0.15s; }
.mg-tstrip .meter b { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: calc(var(--hs-u) * 0.95); color: #fff; text-shadow: 0 1px 0 #000, 0 0 4px #000; letter-spacing: 0.1em; font-variant: small-caps; font-weight: 400; }
`;
let cssDone = false;
export function quenchCss() { if (cssDone) return; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); cssDone = true; }

// heat map: n bars (heel left .. tip right), each filled to its temperature on [lo, hi] and coloured
// by its glow; the bracket band across all of them
export function heatMap({ n, lo = 560, hi = 960, bracket, title = 'Even heat' }) {
  quenchCss();
  const d = el('mg-hmap', `<div class="hs-plate ttl">${title}</div><div class="box">${'<div class="c"><i></i></div>'.repeat(n)}<div class="br"></div>
    <div class="lbl"></div></div><div class="ends"><span>tongs</span><span>tip</span></div>`);
  const cells = [...d.querySelectorAll('.c')], fills = cells.map((c) => c.firstChild), br = d.querySelector('.br'), ttl = d.querySelector('.ttl'), lbl = d.querySelector('.lbl');
  const f = (T) => clamp01((T - lo) / (hi - lo));
  const g = { color: new THREE.Color(), intensity: 0 };
  let lastB = '';
  const api = {
    el: d,
    set({ T, bracket: b = bracket, even = false, title: tt = null }) {
      const bk = `${b[0]}|${b[1]}`;
      if (bk !== lastB) {
        lastB = bk;
        // the box has padding; bars span the inner height: position the band in bar coordinates
        const y = (v) => `calc(var(--hs-u) * ${(0.55 + 7.5 * (1 - f(v))).toFixed(3)})`;
        br.style.top = y(b[1]); br.style.height = `calc(var(--hs-u) * ${(7.5 * (f(b[1]) - f(b[0]))).toFixed(3)})`;
        lbl.style.top = y((b[0] + b[1]) / 2); lbl.textContent = `${b[0]}-${b[1]} C`;
      }
      for (let i = 0; i < n; i++) {
        const t = T[i];
        steelGlow(Math.max(500, t), g);
        const k = Math.min(1, 0.25 + g.intensity * 0.35);
        fills[i].style.height = `${(f(t) * 100).toFixed(1)}%`;
        fills[i].style.background = `rgb(${Math.round(255 * Math.min(1, g.color.r * k * 1.4))},${Math.round(255 * Math.min(1, g.color.g * k * 1.4))},${Math.round(255 * Math.min(1, g.color.b * k * 1.4 + 0.02))})`;
        const cls = t > b[1] + 40 ? 'c hot' : t >= b[0] && t <= b[1] ? 'c in' : 'c';
        if (cells[i].className !== cls) cells[i].className = cls;
      }
      d.classList.toggle('even', even);
      if (tt != null && ttl.textContent !== tt) ttl.textContent = tt;
      return api;
    },
    hide() { d.remove(); },
  };
  return api;
}

export function quenchChoice({ tip }) {
  quenchCss();
  const d = el('mg-qc', `
    <div class="pl" data-m="oil"><div class="ic"><b style="background:linear-gradient(180deg,#8a5a1a,#3a2006)"></b></div><h3>Oil</h3>
      <p>Gentler: far less cracking and warping. Right for most blades.</p><div class="k"></div></div>
    <div class="pl" data-m="water"><div class="ic"><b style="background:linear-gradient(180deg,#4a6a8a,#14283a)"></b></div><h3>Water</h3>
      <p>Cools fastest: the hardest edge, the highest risk of cracks. Right for simple low-carbon steel.</p><div class="k"></div></div>`);
  const t = el('mg-qc-tip', tip);
  const pl = { oil: d.querySelector('[data-m=oil]'), water: d.querySelector('[data-m=water]') };
  return {
    el: d,
    keys(oil, water) { pl.oil.querySelector('.k').innerHTML = oil; pl.water.querySelector('.k').innerHTML = water; },
    select(m) { for (const k of ['oil', 'water']) pl[k].classList.toggle('sel', k === m); },
    hide() { d.remove(); t.remove(); },
  };
}

// temper strip: blade side views (target and live), zone chips and a match meter
export function temperStrips(cfg, { nu, na, shape }) {
  quenchCss();
  const scale = TEMPER_COLORS.filter((c) => c.id !== 'grey').map((c) => `<i style="background:${oxideCss(c.c)}"></i>`).join('');
  const names = TEMPER_COLORS.filter((c) => c.id !== 'grey').map((c) => `<b>${c.label.replace('Pale straw', 'Pale')}</b>`).join('');
  const d = el('mg-tstrip', `<div class="hs-plate ttl">Temper colours</div>
    <div class="row"><span>wanted</span><canvas class="cw"></canvas></div>
    <div class="row"><span>now</span><canvas class="cn"></canvas></div>
    <div class="scale">${scale}</div><div class="names">${names}</div>
    <div class="zones">${cfg.zones.map((z) => `<div class="z" data-z="${z.id}">${z.label}<em>-</em></div>`).join('')}</div>
    <div class="meter"><i></i><b>match</b></div>`);
  const cw = d.querySelector('.cw'), cn = d.querySelector('.cn');
  const zEl = Object.fromEntries(cfg.zones.map((z) => [z.id, d.querySelector(`[data-z="${z.id}"]`)]));
  const meter = d.querySelector('.meter i'), meterB = d.querySelector('.meter b');
  // blade outline in the strip: half widths along u from the real shape
  const sec = {}, NP = 48, hw = [], h0 = heelU(shape);
  let maxW = 0;
  for (let i = 0; i < NP; i++) { section(shape, h0 + (1 - h0) * (i / (NP - 1)), sec); hw.push(sec.hw); maxW = Math.max(maxW, sec.hw); }
  const rgb = [0, 0, 0];
  function draw(cv, grid) {
    const W = cv.clientWidth || 300, H = cv.clientHeight || 40, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = cv.getContext('2d'), w = cv.width, h = cv.height, cy = h / 2, sx = w / nu;
    c.clearRect(0, 0, w, h);
    // columns of colour, each spine -> edge (top and bottom mirror), clipped by the outline
    c.save(); c.beginPath();
    for (let i = 0; i < NP; i++) { const x = (i / (NP - 1)) * w, y = cy - (hw[i] / maxW) * (h * 0.46); i ? c.lineTo(x, y) : c.moveTo(x, y); }
    for (let i = NP - 1; i >= 0; i--) { const x = (i / (NP - 1)) * w, y = cy + (hw[i] / maxW) * (h * 0.46); c.lineTo(x, y); }
    c.closePath(); c.clip();
    for (let i = 0; i < nu; i++) for (let j = 0; j < na; j++) {
      oxideColor(grid[i * na + j], rgb);
      c.fillStyle = css3(rgb);
      const y0 = (j / na) * (h / 2), y1 = ((j + 1) / na) * (h / 2) + 1;
      c.fillRect(i * sx - 0.5, cy - y1, sx + 1, y1 - y0); c.fillRect(i * sx - 0.5, cy + y0, sx + 1, y1 - y0);
    }
    c.restore();
    c.strokeStyle = 'rgba(255,231,160,0.85)'; c.lineWidth = Math.max(1, dpr);
    c.beginPath();
    for (let i = 0; i < NP; i++) { const x = (i / (NP - 1)) * w, y = cy - (hw[i] / maxW) * (h * 0.46); i ? c.lineTo(x, y) : c.moveTo(x, y); }
    for (let i = NP - 1; i >= 0; i--) { const x = (i / (NP - 1)) * w, y = cy + (hw[i] / maxW) * (h * 0.46); c.lineTo(x, y); }
    c.closePath(); c.stroke();
  }
  let drewTarget = false;
  const api = {
    el: d,
    set({ grid, zones, match, x = null }) {
      if (!drewTarget) { draw(cw, cfg.target); drewTarget = true; }
      draw(cn, grid);
      if (x != null) {   // where the heat is: a soft marker over the live strip
        const c = cn.getContext('2d'), X = x * cn.width;
        const gr = c.createLinearGradient(X - cn.width * 0.06, 0, X + cn.width * 0.06, 0);
        gr.addColorStop(0, 'rgba(255,140,40,0)'); gr.addColorStop(0.5, 'rgba(255,160,60,0.35)'); gr.addColorStop(1, 'rgba(255,140,40,0)');
        c.fillStyle = gr; c.fillRect(X - cn.width * 0.06, 0, cn.width * 0.12, cn.height);
      }
      for (const z of zones) {
        const e = zEl[z.id]; if (!e) continue;
        const cls = `z ${z.state}`; if (e.className !== cls) e.className = cls;
        const txt = z.state === 'right' ? 'right' : z.state === 'pale' ? 'too pale' : 'too far';
        const em = e.querySelector('em'); if (em.textContent !== txt) em.textContent = txt;
      }
      meter.style.width = `${Math.round(match * 100)}%`;
      meterB.textContent = `match ${Math.round(match * 100)}%`;
      return api;
    },
    hide() { d.remove(); },
  };
  return api;
}

// ---------------------------------------------------------------------------------------------
// Left glove on the tongs, the jaws on the tang (u = 0.04). update(visual, dir, up) each frame
// after the blade moved: dir = rein -> jaw direction (world), up = jaw opening axis.
export function tongsHold(hands) {
  const prev = { roll: hands.left.roll, rest: hands.strikeState.rest };
  hands.strikeState.rest = null; hands.strikeState.active = false; hands.hide('hammer');
  hands.setGrip('left', 'tongs'); hands.setGrip('right', 'relaxed');
  hands.left.roll = -1.0;
  hands.right.container.visible = false; hands.left.container.visible = true;
  hands.snapGrips?.(); hands.snap?.();
  hands.visible = true;
  const P = new THREE.Vector3();
  return {
    update(visual, dir, up, u = 0.04) {
      visual.group.updateMatrixWorld(true);
      const tp = tongsPoseFromJaw(visual.pointAt(u, P), dir, up);
      hands.setToolPose('tongs', tp.pos, tp.q);
    },
    dispose() { hands.hide('tongs'); hands.left.roll = prev.roll; hands.strikeState.rest = prev.rest; hands.right.container.visible = true; hands.visible = false; },
  };
}

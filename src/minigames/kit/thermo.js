// Temperature gauge for the forge minigames (like docs/ref/5-bellows.png): a title plate over the
// brass bar frame, the channel painted in real heat-colour zones, a glowing bracket on the target
// band, an optional thin sweet-spot band, tick marks (e.g. the Curie point), a sprung brass needle,
// a soak dial on the left end and cycle pips on the right end. Plus callout(): a big pulsing prompt.
//   const g = thermo({ label, lo, hi, zones: [{ to, color }], marks: [{ at, label }] })
//   g.set({ temp, target: [a, b], sweet: [a, b] | null, soak: 0..1 | null, soakLabel, pips: { n, done, marks: ['perfect'|'good'|'miss'] },
//           readout: 'html', state: 'ok' | 'cold' | 'hot' | 'burn' | 'ready', trend: -1..1 })
//   g.flash(kind)  ('perfect' | 'good' | 'miss': brief glow on the bar)   g.hide()
//   const c = callout(html, { cls, sub }); c.set(html); c.remove()
// Temperatures are in C; positions are (temp - lo) / (hi - lo). Sizes follow --hs-u like the kit.
import { el, uiUrl } from './style.js';

const CSS = `
.mg-thermo { position: absolute; left: 50%; bottom: calc(var(--hs-u) * 5.2); width: calc(var(--hs-u) * 50); transform: translateX(-50%); pointer-events: none;
  filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.6) rgba(0,0,0,0.75)); animation: mg-fade 0.4s ease-out; }
.mg-thermo .th-title { position: absolute; left: 50%; bottom: calc(100% - var(--hs-u) * 0.4); transform: translateX(-50%); font-size: calc(var(--hs-u) * 1.55);
  padding: calc(var(--hs-u) * 0.35) calc(var(--hs-u) * 2.6); text-transform: uppercase; letter-spacing: 0.1em; transition: color 0.2s; }
.mg-thermo .th-title.hot { color: #ffd0a0; } .mg-thermo .th-title.burn { color: #fff; text-shadow: 0 0 8px #ff7a20, 0 1px 0 #000; }
.mg-thermo .th-title.ready { color: #fff1c4; text-shadow: 0 0 10px #ffc040, 0 1px 0 #000; }
.mg-thermo .th-bar { position: relative; width: 100%; aspect-ratio: 1024 / 81; }
.mg-thermo .th-bar > img { position: absolute; inset: 0; width: 100%; height: 100%; }
.mg-thermo .ch { position: absolute; left: 12.1%; right: 12.1%; top: 27%; bottom: 27%; border-radius: 999px; overflow: hidden; background: #120804; }
.mg-thermo .zones { position: absolute; inset: 0; }
.mg-thermo .chx { position: absolute; left: 12.1%; right: 12.1%; top: 27%; bottom: 27%; }
.mg-thermo .zone { position: absolute; top: 0; bottom: 0; }
.mg-thermo .zone + .zone { box-shadow: inset 1px 0 0 rgba(30,10,0,0.55); }
.mg-thermo .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(255,255,230,0.45) 0%, rgba(255,255,255,0.06) 40%, rgba(0,0,0,0) 55%, rgba(50,10,0,0.45) 100%); }
.mg-thermo .dim { position: absolute; top: 0; bottom: 0; background: rgba(8,4,2,0.22); }
.mg-thermo .target { position: absolute; top: 4%; bottom: 4%; border: calc(var(--hs-u) * 0.18) solid #ffe7a0; border-radius: calc(var(--hs-u) * 0.5);
  box-shadow: 0 0 calc(var(--hs-u) * 0.7) rgba(255, 210, 110, 0.85), inset 0 0 calc(var(--hs-u) * 0.6) rgba(255, 230, 160, 0.55); transition: left 0.35s, width 0.35s; }
.mg-thermo .target.live { animation: th-pulse 0.9s ease-in-out infinite; }
@keyframes th-pulse { 50% { box-shadow: 0 0 calc(var(--hs-u) * 1.3) rgba(255, 220, 120, 1), inset 0 0 calc(var(--hs-u) * 0.9) rgba(255, 240, 180, 0.8); } }
.mg-thermo .sweet { position: absolute; top: -2%; bottom: -2%; background: rgba(255, 250, 220, 0.42); box-shadow: 0 0 calc(var(--hs-u) * 0.6) rgba(255,240,190,0.9);
  border-left: 2px solid #fff6d8; border-right: 2px solid #fff6d8; transition: left 0.35s, width 0.35s; }
.mg-thermo .mk { position: absolute; top: -10%; bottom: -10%; width: 2px; margin-left: -1px; background: rgba(20, 30, 60, 0.85); box-shadow: 0 0 0 1px rgba(160,200,255,0.5); }
.mg-thermo .mkl { position: absolute; bottom: 150%; transform: translateX(-8%); font-size: calc(var(--hs-u) * 0.85); color: #cfe0ff; letter-spacing: 0.08em;
  font-variant: small-caps; text-shadow: 0 1px 0 #000, 0 0 4px #000; white-space: nowrap; }
.mg-thermo .needle { position: absolute; top: 2%; width: calc(var(--hs-u) * 2.0); height: 74%; margin-left: calc(var(--hs-u) * -1.0); }
.mg-thermo .needle svg { width: 100%; height: 100%; overflow: visible; }
.mg-thermo .needle .tr { transition: opacity 0.2s; }
.mg-thermo .soak { position: absolute; left: 1.2%; top: 50%; width: calc(var(--hs-u) * 5.6); height: calc(var(--hs-u) * 5.6); transform: translate(-50%, -50%); }
.mg-thermo .soak .disc { position: absolute; inset: 0; border-radius: 50%; background: radial-gradient(circle at 50% 40%, #2c1d12 0%, #150c06 70%, #0b0603 100%);
  box-shadow: inset 0 0 calc(var(--hs-u) * 0.5) #000, 0 0 0 calc(var(--hs-u) * 0.22) #6e5118, 0 0 0 calc(var(--hs-u) * 0.38) #c9a24a, 0 0 0 calc(var(--hs-u) * 0.5) #2a1a0c; }
.mg-thermo .soak .pie { position: absolute; inset: 13%; border-radius: 50%;
  background: conic-gradient(from 0deg, #ffe7a0 0deg, #f2a43e calc(var(--p) * 1deg), rgba(255,200,120,0.08) calc(var(--p) * 1deg));
  -webkit-mask: radial-gradient(circle, transparent 52%, #000 54%); mask: radial-gradient(circle, transparent 52%, #000 54%); }
.mg-thermo .soak .lbl { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
  font-size: calc(var(--hs-u) * 0.78); letter-spacing: 0.12em; color: var(--hs-brass-hi); font-variant: small-caps; text-shadow: 0 1px 0 #000; line-height: 1.05; }
.mg-thermo .soak .lbl b { font-size: calc(var(--hs-u) * 1.25); color: #fff1c4; letter-spacing: 0.02em; }
.mg-thermo .soak.full .disc { box-shadow: inset 0 0 calc(var(--hs-u) * 0.5) #000, 0 0 0 calc(var(--hs-u) * 0.22) #6e5118, 0 0 0 calc(var(--hs-u) * 0.38) #ffd56a, 0 0 calc(var(--hs-u) * 1.6) rgba(255,200,90,0.9); }
.mg-thermo .soak.drain .pie { filter: hue-rotate(-25deg) saturate(1.6) brightness(1.2); }
.mg-thermo .pips { position: absolute; right: 1.2%; top: 50%; transform: translate(50%, -50%); display: flex; flex-direction: column; align-items: center;
  gap: calc(var(--hs-u) * 0.25); padding: calc(var(--hs-u) * 0.55) calc(var(--hs-u) * 0.5); border-radius: calc(var(--hs-u) * 1.2);
  background: linear-gradient(180deg, #2b1e14, #120b06); box-shadow: 0 0 0 2px #c9a24a, 0 0 0 3px #2a1a0c; }
.mg-thermo .pips .row { display: flex; gap: calc(var(--hs-u) * 0.35); }
.mg-thermo .pips i { width: calc(var(--hs-u) * 1.0); height: calc(var(--hs-u) * 1.0); border-radius: 50%; background: #2a1a0c; box-shadow: inset 0 0 0 1px #6e5118; display: block; }
.mg-thermo .pips i.cur { background: radial-gradient(circle at 40% 35%, #ffd9a0, #c05010); box-shadow: 0 0 6px #ff8a20; animation: th-blink 0.8s ease-in-out infinite; }
.mg-thermo .pips i.perfect { background: radial-gradient(circle at 40% 35%, #fff1c0, #e0a040); box-shadow: 0 0 6px #ffcf6a; }
.mg-thermo .pips i.good { background: radial-gradient(circle at 40% 35%, #e6f4ff, #6aa8e8); }
.mg-thermo .pips i.miss { background: radial-gradient(circle at 40% 35%, #f0a080, #7a2a10); }
.mg-thermo .pips span { font-size: calc(var(--hs-u) * 0.95); color: var(--hs-brass-hi); letter-spacing: 0.08em; text-shadow: 0 1px 0 #000; }
@keyframes th-blink { 50% { opacity: 0.55; } }
.mg-thermo .readout { position: absolute; left: 50%; top: 100%; transform: translateX(-50%); margin-top: calc(var(--hs-u) * -0.2); font-size: calc(var(--hs-u) * 1.05);
  color: var(--hs-text); letter-spacing: 0.06em; text-shadow: 0 1px 0 #000, 0 0 6px #000; white-space: nowrap; font-variant: small-caps; }
.mg-thermo .readout b { color: #fff1c4; }
.mg-thermo .fl { position: absolute; inset: 22% 10%; border-radius: 999px; opacity: 0; }
.mg-thermo .fl.perfect { animation: th-fl 0.45s ease-out; box-shadow: 0 0 calc(var(--hs-u) * 2) calc(var(--hs-u) * 0.4) rgba(255, 210, 100, 0.9); }
.mg-thermo .fl.good { animation: th-fl 0.4s ease-out; box-shadow: 0 0 calc(var(--hs-u) * 1.5) rgba(150, 200, 255, 0.8); }
.mg-thermo .fl.miss { animation: th-fl 0.4s ease-out; box-shadow: 0 0 calc(var(--hs-u) * 1.5) rgba(255, 90, 40, 0.8); }
@keyframes th-fl { 0% { opacity: 1; } 100% { opacity: 0; } }
.mg-thermo.shake { animation: th-shake 0.35s linear; }
@keyframes th-shake { 20% { transform: translateX(calc(-50% - 4px)); } 40% { transform: translateX(calc(-50% + 4px)); } 60% { transform: translateX(calc(-50% - 2px)); } 80% { transform: translateX(calc(-50% + 2px)); } }
.mg-callout { position: absolute; left: 50%; top: 24%; transform: translate(-50%, -50%); text-align: center; pointer-events: none; white-space: nowrap; animation: mg-in 0.25s ease-out; }
.mg-callout .big { font-size: calc(var(--hs-u) * 3.4); font-weight: 700; letter-spacing: 0.14em; font-variant: small-caps; color: #fff1c4;
  text-shadow: 0 0 calc(var(--hs-u) * 1.2) rgba(255, 170, 50, 0.95), 0 3px 0 #4a2a00; animation: co-pulse 0.7s ease-in-out infinite; }
.mg-callout .sub { margin-top: calc(var(--hs-u) * 0.3); font-size: calc(var(--hs-u) * 1.2); color: var(--hs-text); text-shadow: 0 1px 0 #000, 0 0 6px #000; }
.mg-callout.warn .big { color: #fff; text-shadow: 0 0 calc(var(--hs-u) * 1.2) rgba(255, 90, 30, 1), 0 3px 0 #4a0a00; animation-duration: 0.35s; }
.mg-callout.calm .big { animation: none; font-size: calc(var(--hs-u) * 2.2); }
@keyframes co-pulse { 50% { transform: scale(1.07); } }
`;
let cssDone = false;
function css() { if (cssDone) return; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); cssDone = true; }

const NEEDLE = `<svg viewBox="-20 -6 40 64"><g class="tr"><path d="M -7 -14 L 0 -22 L 7 -14 Z" fill="#fff1c4" stroke="#3a2410" stroke-width="2"/></g>
  <line x1="0" y1="6" x2="0" y2="54" stroke="#2a1405" stroke-width="7" stroke-linecap="round"/>
  <line x1="0" y1="6" x2="0" y2="54" stroke="#fff4d0" stroke-width="3" stroke-linecap="round"/>
  <path d="M -11 -2 L 11 -2 L 0 14 Z" fill="#d8b058" stroke="#3a2410" stroke-width="2.5" stroke-linejoin="round"/>
  <circle cx="0" cy="-2" r="4" fill="#fff1c4" stroke="#3a2410" stroke-width="1.5"/></svg>`;

export function thermo({ label = 'Heat', lo = 400, hi = 1400, zones = [], marks = [] } = {}) {
  css();
  const d = el('mg-thermo', `
    <div class="hs-plate th-title">${label}</div>
    <div class="th-bar"><img src="${uiUrl('bar_frame.png')}" alt="">
      <div class="ch"><div class="zones"></div><div class="shade"></div><div class="dimL dim"></div><div class="dimR dim"></div>
        <div class="sweet" style="display:none"></div><div class="target" style="display:none"></div><div class="fl"></div></div><div class="chx"><div class="mks"></div></div>
      <div class="needle">${NEEDLE}</div>
      <div class="soak" style="display:none"><div class="disc"></div><div class="pie"></div><div class="lbl"><b>0%</b><span>soak</span></div></div>
      <div class="pips" style="display:none"></div>
    </div><div class="readout"></div>`);
  const q = (s) => d.querySelector(s);
  const title = q('.th-title'), ch = q('.ch'), target = q('.target'), sweet = q('.sweet'), needle = q('.needle'), tr = q('.needle .tr');
  const soak = q('.soak'), pie = q('.soak .pie'), soakB = q('.soak .lbl b'), soakS = q('.soak .lbl span'), pips = q('.pips'), readout = q('.readout');
  const fl = q('.fl'), dimL = q('.dimL'), dimR = q('.dimR');
  const f = (c) => Math.max(0, Math.min(1, (c - lo) / (hi - lo)));
  // channel spans 12.1%..87.9% of the bar; the needle lives in bar coordinates
  const barX = (c) => 12.1 + 75.8 * f(c);
  let from = lo;
  q('.zones').innerHTML = zones.map((z) => { const a = f(from), b = f(z.to); from = z.to;
    return `<div class="zone" style="left:${a * 100}%;width:${(b - a) * 100}%;background:${z.color}"></div>`; }).join('');
  q('.mks').innerHTML = marks.map((m) => `<div class="mk" style="left:${f(m.at) * 100}%"></div><div class="mkl" style="left:${f(m.at) * 100}%">${m.label || ''}</div>`).join('');
  // sprung needle (slight overshoot) driven by real time between set() calls
  const sp = { x: null, v: 0, last: 0 };
  let lastKey = '', lastPips = '';
  const api = {
    el: d,
    set({ temp, target: tg = null, sweet: sw = null, soak: sk = null, soakLabel = 'soak', pips: pp = null, readout: ro = null, state = 'ok', trend = 0, title: tt = null, snap = false } = {}) {
      const now = performance.now() / 1000;
      const dt = sp.last ? Math.min(0.05, now - sp.last) : 0; sp.last = now;
      const x = barX(temp);
      if (sp.x == null || dt === 0 || snap) { sp.x = x; sp.v = 0; } else {
        const w = 26, acc = w * w * (x - sp.x) - 2 * 0.62 * w * sp.v;
        sp.v += acc * dt; sp.x += sp.v * dt;
      }
      needle.style.left = `${sp.x.toFixed(3)}%`;
      tr.style.opacity = Math.abs(trend) > 0.15 ? Math.min(1, Math.abs(trend)) : 0;
      tr.setAttribute('transform', trend < 0 ? 'translate(0 -36) scale(1 -1)' : '');
      const key = `${tg}|${sw}`;
      if (key !== lastKey) {
        lastKey = key;
        if (tg) { target.style.display = ''; target.style.left = `${f(tg[0]) * 100}%`; target.style.width = `${(f(tg[1]) - f(tg[0])) * 100}%`; } else target.style.display = 'none';
        if (sw) { sweet.style.display = ''; sweet.style.left = `${f(sw[0]) * 100}%`; sweet.style.width = `${Math.max(0.4, (f(sw[1]) - f(sw[0])) * 100)}%`; } else sweet.style.display = 'none';
        // dim the channel outside the target so the band pops
        const a = tg ? f(tg[0]) : 0, b = tg ? f(tg[1]) : 1;
        dimL.style.left = '0'; dimL.style.width = `${a * 100}%`; dimR.style.left = `${b * 100}%`; dimR.style.width = `${(1 - b) * 100}%`;
        dimL.style.display = dimR.style.display = tg ? '' : 'none';
      }
      target.classList.toggle('live', !!tg && temp >= tg[0] && temp <= tg[1]);
      title.className = `hs-plate th-title ${state}`;
      if (tt != null && title.textContent !== tt) title.textContent = tt;
      if (sk == null) soak.style.display = 'none';
      else {
        soak.style.display = '';
        pie.style.setProperty('--p', (Math.max(0, Math.min(1, sk)) * 360).toFixed(1));
        soakB.textContent = `${Math.round(Math.max(0, Math.min(1, sk)) * 100)}%`;
        if (soakS.textContent !== soakLabel) soakS.textContent = soakLabel;
        soak.classList.toggle('full', sk >= 1);
        soak.classList.toggle('drain', state === 'hot' || state === 'burn');
      }
      if (pp) {
        const k = JSON.stringify(pp);
        if (k !== lastPips) {
          lastPips = k; pips.style.display = '';
          const dots = Array.from({ length: pp.n }, (_, i) => `<i class="${pp.marks?.[i] || (i === pp.done ? 'cur' : '')}"></i>`).join('');
          pips.innerHTML = `<div class="row">${dots}</div><span>${Math.min(pp.n, pp.done + 1)} / ${pp.n}</span>`;
        }
      } else if (lastPips) { pips.style.display = 'none'; lastPips = ''; }
      if (ro != null) readout.innerHTML = ro;
      return api;
    },
    flash(kind = 'perfect') { fl.className = 'fl'; void fl.offsetWidth; fl.className = `fl ${kind}`; if (kind === 'miss') { d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); } },
    hide() { d.remove(); },
  };
  return api;
}

export function callout(html, { cls = '', sub = '' } = {}) {
  css();
  const d = el(`mg-callout ${cls}`, `<div class="big">${html}</div>${sub ? `<div class="sub">${sub}</div>` : ''}`);
  return {
    el: d,
    set(h, s) { d.querySelector('.big').innerHTML = h; if (s != null) { let e = d.querySelector('.sub'); if (!e) { e = document.createElement('div'); e.className = 'sub'; d.appendChild(e); } e.innerHTML = s; } },
    remove() { d.remove(); },
  };
}

// HUD pieces for the anvil minigames (parchment + brass, sized from --hs-u like the kit):
//   stageBar(labels)        slim three-part progress bar at the top: DRAW OUT | POINT | BEVELS
//                           .set(stage, progs[])  .flash()  .hide()
//   comboMeter()            combo counter under the STRIKE dial, punches on each step, warms with length
//                           .set(n)  .hide()
//   centerGauge(opts)       the fuller's bottom bar (docs/ref/7-fuller.png): a brass rail, centre target,
//                           sweet zone, diamond = the tool's offset. .set({ off, state })  .flash(kind)  .hide()
//   heatStrip()             compact forging-heat strip with a readout (fuller)  .set({ T, cold })  .hide()
import { el, uiUrl } from '../kit/style.js';
import { heatColorAt } from '../../game/data/craft.js';

const CSS = `
.af-stage { position: absolute; left: 50%; top: calc(var(--hs-u) * 2.2); transform: translateX(-50%); display: flex; gap: calc(var(--hs-u) * 0.5);
  padding: calc(var(--hs-u) * 0.45) calc(var(--hs-u) * 0.8); border-radius: calc(var(--hs-u) * 0.6);
  background: linear-gradient(180deg, rgba(34,22,12,0.82), rgba(14,8,4,0.82)); box-shadow: 0 0 0 1px #6e5118, 0 0 0 2px #1a0f06, 0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.8) rgba(0,0,0,0.6);
  animation: mg-fade 0.4s ease-out; }
.af-stage .sg { width: calc(var(--hs-u) * 9.5); text-align: center; }
.af-stage .sg span { display: block; font-size: calc(var(--hs-u) * 0.9); letter-spacing: 0.18em; text-transform: uppercase; color: #8a6a40; transition: color 0.3s; }
.af-stage .sg i { display: block; height: calc(var(--hs-u) * 0.42); margin-top: calc(var(--hs-u) * 0.25); border-radius: 99px; background: #1e120a; box-shadow: inset 0 0 0 1px #4a3416; overflow: hidden; }
.af-stage .sg b { display: block; height: 100%; width: 0; background: linear-gradient(90deg, #c9902e, #ffd877); box-shadow: 0 0 6px rgba(255,200,90,0.7); transition: width 0.25s ease-out; }
.af-stage .sg.cur span { color: #fff1c4; text-shadow: 0 0 calc(var(--hs-u) * 0.5) rgba(255,190,80,0.7); }
.af-stage .sg.done span { color: #d9b46a; }
.af-stage .sg.done b { background: linear-gradient(90deg, #e8b850, #fff0b0); }
.af-stage.fl { animation: af-fl 0.6s ease-out; }
@keyframes af-fl { 0% { box-shadow: 0 0 0 1px #ffe7a0, 0 0 calc(var(--hs-u) * 2) rgba(255,210,110,0.9); } 100% { } }
.af-combo { position: absolute; transform: translate(-50%, 0); text-align: center; pointer-events: none; transition: opacity 0.25s; white-space: nowrap;
  font-variant: small-caps; letter-spacing: 0.12em; color: var(--hs-brass-hi, #e8c878); text-shadow: 0 1px 0 #000, 0 0 6px #000; font-size: calc(var(--hs-u) * 1.15); }
.af-combo b { display: inline-block; font-size: calc(var(--hs-u) * 2.3); color: #fff1c4; margin-right: calc(var(--hs-u) * 0.3); letter-spacing: 0.02em; }
.af-combo.p b { animation: af-punch 0.28s cubic-bezier(.2,1.8,.4,1); }
.af-combo.hot b { color: #ffe08a; text-shadow: 0 0 calc(var(--hs-u) * 0.9) rgba(255,170,50,0.95), 0 2px 0 #4a2a00; }
.af-combo.fire b { color: #fff6d8; text-shadow: 0 0 calc(var(--hs-u) * 1.3) rgba(255,140,30,1), 0 0 calc(var(--hs-u) * 0.4) #fff, 0 2px 0 #4a2a00; }
@keyframes af-punch { 0% { transform: scale(1.6); } 100% { transform: scale(1); } }
.af-gauge { position: absolute; left: 50%; bottom: calc(var(--hs-u) * 1.6); width: calc(var(--hs-u) * 47); transform: translateX(-50%); aspect-ratio: 1024 / 81;
  pointer-events: none; filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.5) rgba(0,0,0,0.7)); animation: mg-fade 0.4s ease-out; }
.af-gauge > img { position: absolute; inset: 0; width: 100%; height: 100%; }
.af-gauge .ch { position: absolute; left: 12.1%; right: 12.1%; top: 27%; bottom: 27%; border-radius: 999px; background: linear-gradient(180deg, #1b110a, #0c0703); box-shadow: inset 0 0 calc(var(--hs-u) * 0.4) #000; }
.af-gauge .rail { position: absolute; left: 3%; right: 3%; top: 50%; height: 2px; margin-top: -1px; background: linear-gradient(90deg, rgba(201,162,74,0.2), #c9a24a 20%, #c9a24a 80%, rgba(201,162,74,0.2)); }
.af-gauge .tk { position: absolute; top: 28%; bottom: 28%; width: 2px; margin-left: -1px; background: #8a6a30; }
.af-gauge .gd { position: absolute; top: 14%; bottom: 14%; background: rgba(224,160,64,0.16); border-radius: 4px; }
.af-gauge .sw { position: absolute; top: 8%; bottom: 8%; background: rgba(255,226,140,0.22); border-left: 1px solid rgba(255,236,170,0.7); border-right: 1px solid rgba(255,236,170,0.7); border-radius: 3px; transition: background 0.15s; }
.af-gauge.live .sw { background: rgba(255,226,140,0.42); box-shadow: 0 0 calc(var(--hs-u) * 0.8) rgba(255,210,110,0.7); }
.af-gauge .tg { position: absolute; left: 50%; top: 50%; width: calc(var(--hs-u) * 1.9); height: calc(var(--hs-u) * 1.9); transform: translate(-50%, -50%); border-radius: 50%;
  border: 2px solid #e8c878; box-shadow: 0 0 6px rgba(255,200,90,0.6), inset 0 0 0 calc(var(--hs-u) * 0.35) rgba(12,7,3,0.9); }
.af-gauge .tg::after { content: ''; position: absolute; left: 50%; top: 50%; width: 30%; height: 30%; transform: translate(-50%,-50%); border-radius: 50%; background: #ffe7a0; }
.af-gauge .dm { position: absolute; top: 50%; width: calc(var(--hs-u) * 1.6); height: calc(var(--hs-u) * 1.6); transform: translate(-50%, -50%) rotate(45deg);
  background: linear-gradient(135deg, #fff1c4, #d8a840 55%, #7a5010); box-shadow: 0 0 0 1px #3a2410, 0 0 8px rgba(255,200,90,0.8); }
.af-gauge.warn .dm { background: linear-gradient(135deg, #ffd0b0, #e05a20 55%, #6a1a04); box-shadow: 0 0 0 1px #3a1004, 0 0 10px rgba(255,90,30,0.9); }
.af-gauge .lbl { position: absolute; left: 50%; bottom: 100%; transform: translateX(-50%); font-size: calc(var(--hs-u) * 1.25); padding: calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 2.2);
  text-transform: uppercase; letter-spacing: 0.1em; white-space: nowrap; }
.af-gauge .fl { position: absolute; inset: 20% 10%; border-radius: 999px; opacity: 0; }
.af-gauge .fl.perfect { animation: th-fl 0.45s ease-out; box-shadow: 0 0 calc(var(--hs-u) * 2) calc(var(--hs-u) * 0.4) rgba(255,210,100,0.9); }
.af-gauge .fl.good { animation: th-fl 0.4s ease-out; box-shadow: 0 0 calc(var(--hs-u) * 1.5) rgba(150,200,255,0.8); }
.af-gauge .fl.miss { animation: th-fl 0.4s ease-out; box-shadow: 0 0 calc(var(--hs-u) * 1.5) rgba(255,90,40,0.8); }
@keyframes th-fl { 0% { opacity: 1; } 100% { opacity: 0; } }
.af-heat { position: absolute; right: calc(var(--hs-u) * 3); bottom: calc(var(--hs-u) * 2.4); width: calc(var(--hs-u) * 15); pointer-events: none; text-align: right; animation: mg-fade 0.4s ease-out; }
.af-heat .cap { font-size: calc(var(--hs-u) * 1.0); letter-spacing: 0.08em; font-variant: small-caps; color: #f3e3c0; text-shadow: 0 1px 0 #000, 0 0 6px #000; margin-bottom: calc(var(--hs-u) * 0.3); }
.af-heat .cap b { color: #fff1c4; }
.af-heat .bar { position: relative; height: calc(var(--hs-u) * 0.8); border-radius: 99px; background: #140a04; box-shadow: 0 0 0 1px #c9a24a, 0 0 0 2px #2a1a0c; overflow: hidden; }
.af-heat .bar i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 99px; background: linear-gradient(90deg, #8a0802, #c81204 25%, #f2440a 45%, #ff8a10 65%, #ffc020 85%, #ffe15a); background-size: var(--w) 100%; }
.af-heat .bar u { position: absolute; top: -20%; bottom: -20%; border-left: 1px solid rgba(255,240,200,0.75); border-right: 1px solid rgba(255,240,200,0.75); background: rgba(255,240,200,0.1); }
.af-heat.cold .bar { animation: hs-heat-cold 0.7s ease-in-out infinite; } .af-heat.cold .bar i { filter: brightness(0.6) saturate(0.7); } .af-heat.cold .cap { color: #ffb08a; }
`;
let cssDone = false;
function css() { if (cssDone) return; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); cssDone = true; }

export function stageBar(labels) {
  css();
  const d = el('af-stage', labels.map((l) => `<div class="sg"><span>${l}</span><i><b></b></i></div>`).join(''));
  const segs = [...d.querySelectorAll('.sg')], fills = segs.map((s) => s.querySelector('b'));
  let lastKey = '';
  return {
    el: d,
    set(stage, progs) {
      const key = `${stage}|${progs.map((p) => Math.round(p * 200)).join(',')}`;
      if (key === lastKey) return; lastKey = key;
      segs.forEach((s, i) => { s.classList.toggle('cur', i === stage); s.classList.toggle('done', progs[i] >= 0.995); fills[i].style.width = `${Math.round(Math.min(1, progs[i]) * 1000) / 10}%`; });
    },
    flash() { d.classList.remove('fl'); void d.offsetWidth; d.classList.add('fl'); },
    hide() { d.remove(); },
  };
}

export function comboMeter({ x = 0.355, y = 0.565 } = {}) {
  css();
  const d = el('af-combo', '');
  d.style.left = `${x * 100}%`; d.style.top = `${y * 100}%`; d.style.opacity = 0;
  let last = -1;
  return {
    el: d,
    set(n) {
      if (n === last) return;
      const up = n > last; last = n;
      d.style.opacity = n >= 3 ? 1 : 0;
      if (n < 3) return;
      d.innerHTML = `<b>${n}</b>combo`;
      d.classList.toggle('hot', n >= 8 && n < 16); d.classList.toggle('fire', n >= 16);
      if (up) { d.classList.remove('p'); void d.offsetWidth; d.classList.add('p'); }
    },
    hide() { d.remove(); },
  };
}

export function centerGauge({ sweet = 0.18, good = 0.45, range = 1.25, label = 'Keep it on the line' } = {}) {
  css();
  const X = (v) => 50 + 50 * Math.max(-1, Math.min(1, v / range)) * 0.94;
  const ticks = [-1, -0.5, 0.5, 1].map((v) => `<div class="tk" style="left:${X(v * range * 0.8)}%"></div>`).join('');
  const d = el('af-gauge', `<img src="${uiUrl('bar_frame.png')}" alt=""><div class="hs-plate lbl">${label}</div>
    <div class="ch"><div class="gd" style="left:${X(-good)}%;width:${X(good) - X(-good)}%"></div><div class="sw" style="left:${X(-sweet)}%;width:${X(sweet) - X(-sweet)}%"></div>
    <div class="rail"></div>${ticks}<div class="tg"></div><div class="dm"></div><div class="fl"></div></div>`);
  const dm = d.querySelector('.dm'), fl = d.querySelector('.fl'), lbl = d.querySelector('.lbl');
  return {
    el: d,
    set({ off = 0, state = '', text = null } = {}) {
      dm.style.left = `${X(off).toFixed(2)}%`;
      d.classList.toggle('live', state === 'live'); d.classList.toggle('warn', state === 'warn');
      if (text != null && lbl.textContent !== text) lbl.textContent = text;
    },
    flash(kind = 'perfect') { fl.className = 'fl'; void fl.offsetWidth; fl.className = `fl ${kind}`; },
    hide() { d.remove(); },
  };
}

export function heatStrip({ lo = 600, hi = 1250, band = [900, 1150] } = {}) {
  css();
  const f = (c) => Math.max(0, Math.min(1, (c - lo) / (hi - lo)));
  const d = el('af-heat', `<div class="cap"></div><div class="bar"><i></i><u style="left:${f(band[0]) * 100}%;width:${(f(band[1]) - f(band[0])) * 100}%"></u></div>`);
  const cap = d.querySelector('.cap'), fill = d.querySelector('.bar i');
  let lastT = -1;
  return {
    el: d,
    set({ T, cold = false, text = null }) {
      d.classList.toggle('cold', cold);
      const r = Math.round(T);
      if (r !== lastT) {
        lastT = r;
        const w = f(T);
        fill.style.width = `${(w * 100).toFixed(1)}%`; fill.style.setProperty('--w', `${(100 / Math.max(0.01, w)).toFixed(1)}%`);
        cap.innerHTML = text ?? `Heat <b>${r}&deg;C</b> &middot; ${heatColorAt(T).label}`;
      }
    },
    hide() { d.remove(); },
  };
}

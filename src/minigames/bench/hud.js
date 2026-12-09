// HUD pieces for the bench minigames (kit style: brass, parchment, sizes from --hs-u).
//   heatMeter(): a small upright "too hot to hold" meter with a DIP prompt, beside the angle gauge.
//     .set({ heat 0..1, dipping, warn })  .hide()
//   passBar(): the grind progress under the gauge: two segments (Side A, Side B), the active one lit.
//     .set({ a 0..1, b 0..1, side 0|1, label })  .hide()
//   strokeTrack(): the whetstone stroke bar: the stone as a track, a gold guide ring moving at constant
//     speed, the player's contact marker, 4 beat pips (press on 1, release on 4), stone name and the
//     stroke counter.  .set({ guide, marker, pressed, dir, beat, stone, stroke, n, state })  .flash(kind)  .hide()
import { el } from '../kit/style.js';
import { mgInput } from '../kit/input.js';

const CSS = `
.mg-heatm { position: absolute; left: calc(50% + var(--hs-u) * 13); top: calc(var(--hs-u) * 3.2); width: calc(var(--hs-u) * 3.2); height: calc(var(--hs-u) * 10.5);
  filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.5) rgba(0,0,0,0.75)); }
.mg-heatm .tube { position: absolute; left: 22%; right: 22%; top: 0; bottom: calc(var(--hs-u) * 2.2); border-radius: 999px; background: #120804;
  box-shadow: 0 0 0 2px #c9a24a, 0 0 0 4px #2a1a0c, inset 0 0 6px #000; overflow: hidden; }
.mg-heatm .fill { position: absolute; left: 0; right: 0; bottom: 0; border-radius: 999px;
  background: linear-gradient(0deg, #6a5a40 0%, #c9a24a 45%, #ffcf70 70%, #ff7a30 85%, #ff3a10 100%); background-size: 100% var(--h); background-position: bottom; }
.mg-heatm .line { position: absolute; left: -10%; right: -10%; height: 2px; background: #ffe7a0; box-shadow: 0 0 6px #ffb54a; }
.mg-heatm .cap { position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); font-size: calc(var(--hs-u) * 0.85); letter-spacing: 0.14em;
  color: var(--hs-brass-hi); font-variant: small-caps; text-shadow: 0 1px 0 #000; white-space: nowrap; }
.mg-heatm .dip { position: absolute; left: 130%; top: 4%; white-space: nowrap; font-size: calc(var(--hs-u) * 1.0); color: #fff1c4; opacity: 0; transition: opacity 0.2s;
  text-shadow: 0 0 8px #ff6a20, 0 1px 0 #000; letter-spacing: 0.06em; font-variant: small-caps; }
.mg-heatm.warn .dip { opacity: 1; animation: co-pulse 0.5s ease-in-out infinite; }
.mg-heatm.warn .tube { box-shadow: 0 0 0 2px #ff9a40, 0 0 0 4px #2a1a0c, 0 0 14px #ff5a10; }
.mg-heatm.dipping .fill { filter: hue-rotate(160deg) saturate(1.4); }
.mg-pass { position: absolute; left: 50%; top: calc(var(--hs-u) * 16.4); transform: translateX(-50%); display: flex; gap: calc(var(--hs-u) * 0.5); align-items: center;
  filter: drop-shadow(0 calc(var(--hs-u) * 0.2) calc(var(--hs-u) * 0.4) rgba(0,0,0,0.8)); }
.mg-pass .seg { position: relative; width: calc(var(--hs-u) * 8.4); height: calc(var(--hs-u) * 1.0); border-radius: 999px; background: #120804;
  box-shadow: 0 0 0 2px #6e5118, inset 0 0 4px #000; overflow: hidden; }
.mg-pass .seg.on { box-shadow: 0 0 0 2px #c9a24a, 0 0 8px rgba(255, 200, 100, 0.6), inset 0 0 4px #000; }
.mg-pass .seg i { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, #8a9098, #e8ecf0 70%, #ffffff); box-shadow: 0 0 8px rgba(255,255,255,0.6); }
.mg-pass .seg b { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: calc(var(--hs-u) * 0.72); letter-spacing: 0.16em;
  color: #fff4d6; font-variant: small-caps; text-shadow: 0 1px 0 #000, 0 0 3px #000; font-weight: 400; }
.mg-stroke { position: absolute; left: 50%; bottom: calc(var(--hs-u) * 5.4); width: calc(var(--hs-u) * 46); transform: translateX(-50%); height: calc(var(--hs-u) * 7.6);
  filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.6) rgba(0,0,0,0.75)); }
.mg-stroke .ttl { position: absolute; left: 50%; top: 0; transform: translateX(-50%); font-size: calc(var(--hs-u) * 1.4); padding: calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 2.4);
  text-transform: uppercase; letter-spacing: 0.1em; white-space: nowrap; }
.mg-stroke .bar { position: absolute; left: 0; right: 0; top: calc(var(--hs-u) * 3.1); height: calc(var(--hs-u) * 2.4); border-radius: calc(var(--hs-u) * 1.2);
  border: 2px solid var(--hs-brass); box-shadow: inset 0 0 0 2px #120b06, inset 0 0 0 3px var(--hs-brass-lo), var(--hs-shadow); overflow: hidden;
  background: linear-gradient(180deg, #4a4642, #2a2622 55%, #1a1614); }
.mg-stroke .bar.coarse { background: linear-gradient(180deg, #6a5a48, #3a3024 55%, #221a12); }
.mg-stroke .bar.fine { background: linear-gradient(180deg, #8a8a88, #4a4a4a 55%, #262626); }
.mg-stroke .bar.strop { background: linear-gradient(180deg, #7a4a28, #4a2a14 55%, #2a1608); }
.mg-stroke .trail { position: absolute; top: 18%; bottom: 18%; background: linear-gradient(90deg, rgba(255,240,200,0), rgba(255,240,200,0.55)); border-radius: 999px; }
.mg-stroke .gd { position: absolute; top: 50%; width: calc(var(--hs-u) * 2.6); height: calc(var(--hs-u) * 2.6); margin: calc(var(--hs-u) * -1.3) 0 0 calc(var(--hs-u) * -1.3);
  border-radius: 50%; border: calc(var(--hs-u) * 0.28) solid #ffd56a; box-shadow: 0 0 10px #ffb54a, inset 0 0 6px #ffb54a; }
.mg-stroke .mk { position: absolute; top: 50%; width: calc(var(--hs-u) * 1.3); height: calc(var(--hs-u) * 1.3); margin: calc(var(--hs-u) * -0.65) 0 0 calc(var(--hs-u) * -0.65);
  border-radius: 50%; background: radial-gradient(circle at 40% 35%, #ffffff, #cfe0ff 55%, #5a7aa8); box-shadow: 0 0 10px #cfe8ff; transition: opacity 0.1s; }
.mg-stroke .mk.off { opacity: 0.35; }
.mg-stroke .pips { position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); display: flex; gap: calc(var(--hs-u) * 1.6); align-items: center; }
.mg-stroke .pips i { width: calc(var(--hs-u) * 1.05); height: calc(var(--hs-u) * 1.05); border-radius: 50%; background: #2a1a0c; box-shadow: 0 0 0 2px #6e5118; display: block; position: relative; }
.mg-stroke .pips i.on { background: radial-gradient(circle at 40% 35%, #fff1c0, #e0a040); box-shadow: 0 0 0 2px #c9a24a, 0 0 10px #ffcf6a; }
.mg-stroke .pips i.k1.on { background: radial-gradient(circle at 40% 35%, #ffffff, #ffd56a); box-shadow: 0 0 0 2px #fff1c4, 0 0 16px #ffd56a; transform: scale(1.35); }
.mg-stroke .pips i span { position: absolute; left: 50%; top: 130%; transform: translateX(-50%); font-size: calc(var(--hs-u) * 0.75); color: var(--hs-brass-hi); letter-spacing: 0.1em;
  font-variant: small-caps; white-space: nowrap; text-shadow: 0 1px 0 #000; font-style: normal; }
.mg-stroke .cnt { position: absolute; right: 0; top: calc(var(--hs-u) * 0.4); font-size: calc(var(--hs-u) * 1.0); color: var(--hs-brass-hi); letter-spacing: 0.1em; font-variant: small-caps; text-shadow: 0 1px 0 #000; }
.mg-stroke .arrow { position: absolute; left: 0; top: calc(var(--hs-u) * 0.4); font-size: calc(var(--hs-u) * 1.0); color: #fff1c4; letter-spacing: 0.08em; font-variant: small-caps; text-shadow: 0 1px 0 #000; }
.mg-stroke .fl { position: absolute; left: 0; right: 0; top: calc(var(--hs-u) * 3.1); height: calc(var(--hs-u) * 2.4); border-radius: calc(var(--hs-u) * 1.2); opacity: 0; pointer-events: none; }
.mg-stroke .fl.perfect { animation: th-fl 0.45s ease-out; box-shadow: 0 0 calc(var(--hs-u) * 2) calc(var(--hs-u) * 0.4) rgba(255, 220, 120, 0.9); }
.mg-stroke .fl.good { animation: th-fl 0.4s ease-out; box-shadow: 0 0 calc(var(--hs-u) * 1.5) rgba(150, 200, 255, 0.8); }
.mg-stroke .fl.miss { animation: th-fl 0.4s ease-out; box-shadow: 0 0 calc(var(--hs-u) * 1.5) rgba(255, 90, 40, 0.8); }
@keyframes th-fl { 0% { opacity: 1; } 100% { opacity: 0; } }
@keyframes co-pulse { 50% { transform: scale(1.07); } }
`;
let cssDone = false;
function css() { if (cssDone) return; const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); cssDone = true; }

export function heatMeter() {
  css();
  const d = el('mg-heatm', `<div class="tube"><div class="fill"></div><div class="line" style="bottom:70%"></div></div><div class="cap">heat</div>
    <div class="dip">${mgInput.prompt('secondary')} dip it!</div>`);
  const fill = d.querySelector('.fill');
  return {
    set({ heat = 0, dipping = false, warn = false } = {}) {
      const h = Math.max(0, Math.min(1, heat));
      fill.style.height = `${(h * 100).toFixed(1)}%`;
      fill.style.setProperty('--h', `${(100 / Math.max(0.05, h)).toFixed(0)}%`);
      d.classList.toggle('warn', warn); d.classList.toggle('dipping', dipping);
    },
    hide() { d.remove(); },
  };
}

export function passBar() {
  css();
  const d = el('mg-pass', '<div class="seg s0"><i></i><b>side A</b></div><div class="seg s1"><i></i><b>side B</b></div>');
  const s = [d.querySelector('.s0'), d.querySelector('.s1')], f = s.map((x) => x.querySelector('i'));
  return {
    set({ a = 0, b = 0, side = 0 } = {}) {
      f[0].style.width = `${(a * 100).toFixed(1)}%`; f[1].style.width = `${(b * 100).toFixed(1)}%`;
      s[0].classList.toggle('on', side === 0); s[1].classList.toggle('on', side === 1);
    },
    hide() { d.remove(); },
  };
}

const STONE = { coarse: 'Coarse stone', fine: 'Fine stone', strop: 'Leather strop' };
export function strokeTrack() {
  css();
  const d = el('mg-stroke', `<div class="hs-plate ttl">Coarse stone</div><div class="arrow"></div><div class="cnt"></div>
    <div class="bar"><div class="trail"></div><div class="gd"></div><div class="mk off"></div></div><div class="fl"></div>
    <div class="pips"><i class="k1"><span>press</span></i><i></i><i></i><i class="k4"><span>lift</span></i></div>`);
  const q = (s) => d.querySelector(s);
  const ttl = q('.ttl'), bar = q('.bar'), gd = q('.gd'), mk = q('.mk'), trail = q('.trail'), cnt = q('.cnt'), arrow = q('.arrow'), fl = q('.fl');
  const pips = [...d.querySelectorAll('.pips i')];
  // track coordinates: 6%..94% of the bar
  const X = (v, dir) => 6 + 88 * (dir > 0 ? v : 1 - v);
  let lastStone = '';
  return {
    set({ guide = 0, marker = 0, pressed = false, dir = 1, beat = -1, stone = 'coarse', stroke = 0, n = 8, showGuide = true } = {}) {
      gd.style.left = `${X(guide, dir).toFixed(2)}%`; gd.style.opacity = showGuide ? 1 : 0.35;
      mk.style.left = `${X(marker, dir).toFixed(2)}%`; mk.classList.toggle('off', !pressed);
      const a = X(0, dir), b = X(marker, dir);
      trail.style.left = `${Math.min(a, b)}%`; trail.style.width = `${pressed ? Math.abs(b - a) : 0}%`;
      trail.style.transform = dir > 0 ? '' : 'scaleX(-1)';
      pips.forEach((p, i) => p.classList.toggle('on', i === beat));
      if (stone !== lastStone) { lastStone = stone; ttl.textContent = STONE[stone] || stone; bar.className = `bar ${stone}`; }
      cnt.textContent = `stroke ${Math.min(n, stroke + 1)} / ${n}`;
      arrow.textContent = dir > 0 ? 'heel → tip' : 'tip ← heel';
    },
    flash(kind = 'perfect') { fl.className = 'fl'; void fl.offsetWidth; fl.className = `fl ${kind}`; },
    hide() { d.remove(); },
  };
}

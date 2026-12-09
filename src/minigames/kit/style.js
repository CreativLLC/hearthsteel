// Kit CSS (injected once) + tiny DOM helpers. Everything sizes from --hs-u (1% of a 16:9 frame),
// so it reads the same at 1280x720 and 2560x1440.
const base = import.meta.env.BASE_URL;
export const uiUrl = (f) => `${base}ui/${f}`;

const CSS = `
.mg-layer { position: absolute; inset: 0; pointer-events: none; font-family: var(--hs-font); }
.mg-kbd { display: inline-flex; align-items: center; justify-content: center; min-width: 1.7em; height: 1.55em; padding: 0 0.4em;
  margin: 0 0.12em; border: 1px solid var(--hs-brass); border-radius: 0.25em; background: linear-gradient(180deg, #3a2a1a, #1a110a);
  color: #fff4d6; font-size: 0.82em; font-variant: normal; letter-spacing: 0; box-shadow: 0 2px 0 #0a0603, inset 0 1px 0 rgba(255,230,170,0.25); }
.mg-or { opacity: 0.6; font-size: 0.8em; margin: 0 0.2em; font-style: italic; }
.mg-judge { position: absolute; left: 50%; top: 34%; transform: translate(-50%, -50%); font-size: calc(var(--hs-u) * 3.2); font-weight: 700;
  letter-spacing: 0.12em; font-variant: small-caps; white-space: nowrap; animation: mg-punch 0.75s cubic-bezier(.2,1.6,.4,1) forwards; }
.mg-judge.perfect { color: #ffe9a0; text-shadow: 0 0 calc(var(--hs-u) * 0.8) rgba(255,190,60,0.9), 0 2px 0 #4a2a00; }
.mg-judge.good { color: #cfe8ff; text-shadow: 0 0 calc(var(--hs-u) * 0.6) rgba(120,180,255,0.7), 0 2px 0 #10203a; }
.mg-judge.miss { color: #e07a5a; text-shadow: 0 2px 0 #2a0a00; font-size: calc(var(--hs-u) * 2.4); }
@keyframes mg-punch { 0% { transform: translate(-50%, -50%) scale(1.7); opacity: 0; } 18% { transform: translate(-50%, -50%) scale(0.92); opacity: 1; }
  32% { transform: translate(-50%, -50%) scale(1.04); } 70% { opacity: 1; } 100% { transform: translate(-50%, -80%) scale(1); opacity: 0; } }
.mg-combo { position: absolute; left: 50%; top: 41%; transform: translateX(-50%); font-size: calc(var(--hs-u) * 1.3); color: var(--hs-brass-hi);
  letter-spacing: 0.1em; font-variant: small-caps; text-shadow: 0 1px 0 #000; transition: opacity 0.3s; }
.mg-combo b { font-size: 1.5em; color: #fff1c4; margin-right: 0.2em; }
.mg-card { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: calc(var(--hs-u) * 34); padding: calc(var(--hs-u) * 2.6) calc(var(--hs-u) * 3) calc(var(--hs-u) * 2.2);
  background: url(${uiUrl('panel_parchment.png')}) center / 100% 100% no-repeat; color: var(--hs-ink); text-align: center;
  filter: drop-shadow(0 calc(var(--hs-u) * 0.6) calc(var(--hs-u) * 1.2) rgba(0,0,0,0.75)); animation: mg-in 0.35s ease-out; }
@keyframes mg-in { from { opacity: 0; transform: translate(-50%, -46%) scale(0.96); } to { opacity: 1; transform: translate(-50%, -50%); } }
.mg-card .kicker { font-size: calc(var(--hs-u) * 0.95); letter-spacing: 0.3em; text-transform: uppercase; color: #7a4a18; }
.mg-card h2 { margin: calc(var(--hs-u) * 0.3) 0 calc(var(--hs-u) * 0.4); font-size: calc(var(--hs-u) * 2.3); font-variant: small-caps; letter-spacing: 0.06em; color: #2a1405; font-weight: 700; }
.mg-card .rule { height: calc(var(--hs-u) * 1.4); background: url(${uiUrl('divider.png')}) center / contain no-repeat; margin: calc(var(--hs-u) * 0.4) 0; opacity: 0.9; }
.mg-card .how { font-size: calc(var(--hs-u) * 1.3); line-height: 1.4; }
.mg-card .keys { margin-top: calc(var(--hs-u) * 1.0); font-size: calc(var(--hs-u) * 1.15); display: flex; flex-wrap: wrap; justify-content: center; gap: calc(var(--hs-u) * 0.4) calc(var(--hs-u) * 1.4); }
.mg-card .keys .mg-kbd { color: #fff4d6; }
.mg-card .tip { margin-top: calc(var(--hs-u) * 1.2); font-size: calc(var(--hs-u) * 1.05); font-style: italic; line-height: 1.4; color: #4a2c10;
  display: flex; gap: calc(var(--hs-u) * 0.8); align-items: flex-start; text-align: left; }
.mg-card .tip img { width: calc(var(--hs-u) * 2.2); flex: none; }
.mg-card .go { margin-top: calc(var(--hs-u) * 1.3); font-size: calc(var(--hs-u) * 1.1); color: #5a3510; letter-spacing: 0.05em; }
.mg-card .score { display: flex; align-items: center; justify-content: center; gap: calc(var(--hs-u) * 1.6); margin: calc(var(--hs-u) * 0.6) 0; }
.mg-card .stamp { width: calc(var(--hs-u) * 7); height: calc(var(--hs-u) * 7); background: url(${uiUrl('stamp_grade.png')}) center / contain no-repeat;
  display: flex; align-items: center; justify-content: center; font-size: calc(var(--hs-u) * 3.2); font-weight: 700; color: #f6dc96;
  text-shadow: 0 2px 0 #3a1a00, 0 0 8px rgba(255,190,80,0.6); animation: mg-stamp 0.45s cubic-bezier(.3,1.8,.5,1); }
@keyframes mg-stamp { from { transform: scale(2) rotate(-14deg); opacity: 0; } to { transform: scale(1) rotate(-6deg); opacity: 1; } }
.mg-card .pct { font-size: calc(var(--hs-u) * 3.4); font-weight: 700; color: #2a1405; }
.mg-card .pct small { display: block; font-size: calc(var(--hs-u) * 0.9); letter-spacing: 0.25em; text-transform: uppercase; color: #7a4a18; font-weight: 400; }
.mg-card .tally { font-size: calc(var(--hs-u) * 1.05); color: #4a2c10; }
.mg-card .lines { margin-top: calc(var(--hs-u) * 0.8); font-size: calc(var(--hs-u) * 1.15); line-height: 1.5; }
.mg-card .lines .up { color: #2f6a1a; } .mg-card .lines .down { color: #9a2a10; } .mg-card .lines .flaw { color: #9a2a10; font-style: italic; }
.mg-gauge { position: absolute; width: calc(var(--hs-u) * 12); height: calc(var(--hs-u) * 7); left: 50%; bottom: calc(var(--hs-u) * 6); transform: translateX(-50%);
  filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.5) rgba(0,0,0,0.7)); }
.mg-gauge svg { width: 100%; height: 100%; overflow: visible; }
.mg-gauge .lbl { position: absolute; left: 50%; bottom: calc(var(--hs-u) * -2.4); transform: translateX(-50%); }
.mg-gauge.top { width: calc(var(--hs-u) * 21); height: calc(var(--hs-u) * 11.4); top: calc(var(--hs-u) * 2.2); bottom: auto; }
.mg-gauge.top .lbl { bottom: calc(var(--hs-u) * -2.0); font-size: calc(var(--hs-u) * 1.5); padding: calc(var(--hs-u) * 0.35) calc(var(--hs-u) * 2.4); text-transform: uppercase; letter-spacing: 0.1em; white-space: nowrap; }
.mg-gauge .end { font-size: 9px; fill: #e8d4a0; letter-spacing: 0.12em; font-variant: small-caps; font-family: var(--hs-font); paint-order: stroke; stroke: #000; stroke-width: 2px; }
.mg-gauge .sw, .mg-gauge .swg { transition: filter 0.2s; }
.mg-gauge.live .sw { filter: drop-shadow(0 0 6px #b0ff70) brightness(1.25); }
.mg-gauge.live .nd { filter: drop-shadow(0 0 5px #fff1a0); }
.mg-gauge.warn .lbl { color: #fff; text-shadow: 0 0 8px #ff5a20, 0 1px 0 #000; }
.mg-gauge .fl { position: absolute; left: 6%; right: 6%; top: 6%; bottom: 8%; border-radius: 50% 50% 8% 8% / 100% 100% 8% 8%; opacity: 0; pointer-events: none; }
.mg-gauge .fl.perfect { animation: th-fl 0.4s ease-out; box-shadow: 0 0 calc(var(--hs-u) * 2) calc(var(--hs-u) * 0.3) rgba(160, 255, 110, 0.75); }
.mg-gauge .fl.good { animation: th-fl 0.35s ease-out; box-shadow: 0 0 calc(var(--hs-u) * 1.4) rgba(255, 210, 120, 0.7); }
.mg-gauge .fl.miss { animation: th-fl 0.4s ease-out; box-shadow: 0 0 calc(var(--hs-u) * 2) rgba(255, 80, 30, 0.9); }
@keyframes th-fl { 0% { opacity: 1; } 100% { opacity: 0; } }
.mg-notes { position: absolute; left: 50%; bottom: calc(var(--hs-u) * 6); width: calc(var(--hs-u) * 44); height: calc(var(--hs-u) * 3.2); transform: translateX(-50%);
  border: 2px solid var(--hs-brass); border-radius: calc(var(--hs-u) * 1.6); background: linear-gradient(180deg, rgba(30,18,10,0.85), rgba(12,7,3,0.85));
  box-shadow: inset 0 0 0 2px #120b06, inset 0 0 0 3px var(--hs-brass-lo), var(--hs-shadow); overflow: hidden; }
.mg-notes .line { position: absolute; top: 8%; bottom: 8%; width: calc(var(--hs-u) * 0.35); margin-left: calc(var(--hs-u) * -0.17); background: #ffe7a0; box-shadow: 0 0 10px #ffb54a; border-radius: 2px; }
.mg-notes .n { position: absolute; top: 50%; width: calc(var(--hs-u) * 1.9); height: calc(var(--hs-u) * 1.9); margin: calc(var(--hs-u) * -0.95) 0 0 calc(var(--hs-u) * -0.95);
  border-radius: 50%; background: radial-gradient(circle at 40% 35%, #fff1c0, #e0a040 60%, #7a4a10); box-shadow: 0 0 6px rgba(255,180,60,0.7); }
.mg-notes .n.alt { background: radial-gradient(circle at 40% 35%, #e6f4ff, #6aa8e8 60%, #20406a); }
.mg-notes .n.hit { opacity: 0; transition: opacity 0.15s, transform 0.15s; transform: scale(1.8); }
.mg-notes .n.missed { filter: grayscale(1) brightness(0.5); }
.mg-hint { position: absolute; left: 50%; bottom: calc(var(--hs-u) * 1.6); transform: translateX(-50%); font-size: calc(var(--hs-u) * 1.05); }
.mg-reveal { position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 55%, transparent 35%, rgba(0,0,0,0.55) 100%); animation: mg-fade 0.6s ease-out; }
@keyframes mg-fade { from { opacity: 0; } to { opacity: 1; } }
.mg-reveal-stamp { position: absolute; right: 14%; top: 18%; width: calc(var(--hs-u) * 16); height: calc(var(--hs-u) * 16); display: flex; flex-direction: column; align-items: center; justify-content: center;
  background: url(${uiUrl('stamp_grade.png')}) center / contain no-repeat; transform: rotate(-8deg); animation: mg-stamp 0.5s 0.5s cubic-bezier(.3,1.8,.5,1) both;
  filter: drop-shadow(0 calc(var(--hs-u) * 0.5) calc(var(--hs-u) * 1) rgba(0,0,0,0.7)); }
.mg-reveal-stamp span { font-size: calc(var(--hs-u) * 2.1); font-weight: 700; letter-spacing: 0.08em; font-variant: small-caps; color: #ffeec0; text-shadow: 0 2px 0 #3a1a00, 0 0 calc(var(--hs-u) * 1) var(--c); }
.mg-reveal-stamp small { font-size: calc(var(--hs-u) * 0.9); letter-spacing: 0.3em; text-transform: uppercase; color: #f3d98a; text-shadow: 0 1px 0 #000; }
.mg-float { position: absolute; transform: translate(-50%, -50%); font-weight: 700; white-space: nowrap; pointer-events: none; }
`;

let injected = false;
let layer = null;
export function kitLayer() {
  if (!injected) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); injected = true; }
  if (!layer) {
    layer = document.createElement('div'); layer.className = 'mg-layer';
    (document.getElementById('ui') || document.body).appendChild(layer);
  }
  return layer;
}

export function el(cls, html = '', parent = kitLayer()) {
  const d = document.createElement('div'); d.className = cls; d.innerHTML = html; parent.appendChild(d); return d;
}

// Forging heat bar at the bottom centre (like docs/ref/1-anvil.png): ornate brass frame (bar_frame)
// with a glowing fill from yellow through orange to deep red; the fill length shows the heat.
// Drive it with ui.set({ heat: { value: 0..1, bands?: [{ from, to, color? }], marker?: 0..1 } }) or { heat: null }.
// bands = optional target zones drawn as faint brass brackets over the channel.
// Optional: state 'cold' (fill turns dull red, frame pulses red: too cold to work), text (small caption above).
import { assets } from '../../core/assets.js';

const base = import.meta.env.BASE_URL;
// channel inside bar_frame.png (1024 x 81): x 96..928, y 19..61
const CSS = `
.hs-heat { position: absolute; left: 50%; bottom: calc(var(--hs-u) * 1.6); width: calc(var(--hs-u) * 47); transform: translateX(-50%);
  aspect-ratio: 1024 / 81; pointer-events: none; filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.5) rgba(0,0,0,0.7)); }
.hs-heat img { position: absolute; inset: 0; width: 100%; height: 100%; }
.hs-heat .ch { position: absolute; left: 12.1%; right: 12.1%; top: 27%; bottom: 27%; border-radius: 999px; overflow: hidden; }
.hs-heat .fill { position: absolute; left: 0; top: 0; bottom: 0; width: calc(var(--v) * 100%); overflow: hidden; border-radius: 999px 0 0 999px; }
.hs-heat .fill::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: calc(100% / max(var(--v), 0.001));
  background: linear-gradient(90deg, #ffe15a 0%, #ffc020 18%, #ff8a10 42%, #f2440a 68%, #c81204 88%, #8a0802 100%); }
.hs-heat .fill::after { content: ''; position: absolute; inset: 0;
  background: linear-gradient(180deg, rgba(255,255,230,0.55) 0%, rgba(255,255,255,0.08) 38%, rgba(0,0,0,0) 55%, rgba(60,0,0,0.35) 100%); }
.hs-heat .fill { box-shadow: 0 0 calc(var(--hs-u) * 0.8) rgba(255, 120, 20, 0.55); }
.hs-heat .glass { position: absolute; inset: 0; border-radius: 999px;
  background: linear-gradient(180deg, rgba(255,255,255,0.16), rgba(255,255,255,0) 45%); box-shadow: inset 0 0 calc(var(--hs-u) * 0.3) rgba(0,0,0,0.8); }
.hs-heat .band { position: absolute; top: -10%; bottom: -10%; border: 1px solid rgba(255, 230, 160, 0.75); border-radius: 3px; background: rgba(255, 230, 160, 0.1); }
.hs-heat.cold .fill::before { filter: saturate(0.75) brightness(0.55) sepia(0.35) hue-rotate(-12deg); }
.hs-heat.cold .fill { box-shadow: 0 0 calc(var(--hs-u) * 0.6) rgba(160, 20, 0, 0.55); }
.hs-heat.cold { animation: hs-heat-cold 0.7s ease-in-out infinite; }
@keyframes hs-heat-cold { 50% { filter: drop-shadow(0 0 calc(var(--hs-u) * 0.9) rgba(255, 40, 10, 0.85)); } }
.hs-heat .cap { position: absolute; left: 50%; bottom: 96%; transform: translateX(-50%); white-space: nowrap; font-size: calc(var(--hs-u) * 1.0);
  letter-spacing: 0.08em; font-variant: small-caps; color: var(--hs-text, #f3e3c0); text-shadow: 0 1px 0 #000, 0 0 6px #000; }
.hs-heat .cap b { color: #fff1c4; }
.hs-heat.cold .cap { color: #ffb08a; }
.hs-heat .mark { position: absolute; top: -18%; bottom: -18%; width: 2px; margin-left: -1px; background: #fff2c8; box-shadow: 0 0 4px #ffcf6a; }
`;

let el, fill, bandsEl, mark, cap, lastBands = '', lastCap = '';

export default {
  id: 'heat-bar',
  mount(root, { events }) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const im = new Image(); im.src = base + 'ui/bar_frame.png';
    assets.track(im.decode().catch(() => {}), 'ui/bar_frame.png');
    el = document.createElement('div');
    el.className = 'hs-heat';
    el.innerHTML = `<img src="${base}ui/bar_frame.png" alt=""><div class="ch"><div class="fill"></div><div class="bands"></div><div class="glass"></div><div class="mark"></div></div><div class="cap"></div>`;
    el.style.display = 'none';
    root.appendChild(el);
    fill = el.querySelector('.fill'); bandsEl = el.querySelector('.bands'); mark = el.querySelector('.mark'); cap = el.querySelector('.cap');
    events.on('hud:update', (v) => render(v.heat));
  },
};

function render(h) {
  if (!h) { el.style.display = 'none'; return; }
  el.style.display = '';
  el.style.setProperty('--v', Math.max(0, Math.min(1, h.value ?? 0)).toFixed(4));
  const key = JSON.stringify(h.bands || []);
  if (key !== lastBands) {
    lastBands = key;
    bandsEl.innerHTML = (h.bands || []).map((b) => `<div class="band" style="left:${b.from * 100}%;width:${(b.to - b.from) * 100}%;${b.color ? `border-color:${b.color}` : ''}"></div>`).join('');
  }
  el.classList.toggle('cold', h.state === 'cold');
  const c = h.text || '';
  if (c !== lastCap) { cap.innerHTML = c; lastCap = c; }
  mark.style.display = h.marker == null ? 'none' : '';
  if (h.marker != null) mark.style.left = `${h.marker * 100}%`;
}

// STRIKE timing prompt (like docs/ref/1-anvil.png): a brass ring dial that fills like a clock toward
// the hit moment, next to a small leather-and-brass plaque with the label.
// Drive it with ui.set({ strike: { progress: 0..1, label: 'Strike', x?, y? } }) or ui.set({ strike: null }).
// x/y are screen fractions of the dial centre (default 0.355, 0.49). At progress 1 it flashes.
import { assets } from '../../core/assets.js';

const base = import.meta.env.BASE_URL;
const CSS = `
.hs-strike { position: absolute; transform: translate(-50%, -50%); display: flex; align-items: center; pointer-events: none;
  filter: drop-shadow(0 calc(var(--hs-u) * 0.25) calc(var(--hs-u) * 0.5) rgba(0,0,0,0.65)); }
.hs-strike .dial { position: relative; width: calc(var(--hs-u) * 6.3); height: calc(var(--hs-u) * 6.3); flex: none; z-index: 2; }
.hs-strike .dial .disc { position: absolute; inset: 7%; border-radius: 50%;
  background: radial-gradient(circle at 50% 40%, #2c1d12 0%, #150c06 70%, #0b0603 100%);
  box-shadow: inset 0 0 calc(var(--hs-u) * 0.6) rgba(0,0,0,0.9); }
.hs-strike .dial .pie { position: absolute; inset: 21%; border-radius: 50%;
  background: conic-gradient(from 0deg, #ffe7a0 0deg, #f2c24e calc(var(--p) * 1deg), transparent calc(var(--p) * 1deg));
  box-shadow: 0 0 calc(var(--hs-u) * 0.5) rgba(255, 200, 90, calc(var(--g) * 0.6)); }
.hs-strike .dial .pie::after { content: ''; position: absolute; inset: 0; border-radius: 50%;
  background: radial-gradient(circle at 40% 35%, rgba(255,255,255,0.28), transparent 55%); }
.hs-strike .dial .track { position: absolute; inset: 19%; border-radius: 50%; border: calc(var(--hs-u) * 0.12) solid rgba(201,162,74,0.35); }
.hs-strike .dial img { position: absolute; inset: 0; width: 100%; height: 100%; }
.hs-strike .plaque { position: relative; margin-left: calc(var(--hs-u) * -1.1); height: calc(var(--hs-u) * 2.9);
  min-width: calc(var(--hs-u) * 9.8); padding: 0 calc(var(--hs-u) * 1.7) 0 calc(var(--hs-u) * 2.2);
  display: flex; align-items: center; justify-content: center; z-index: 1;
  border-style: solid; border-width: calc(var(--hs-u) * 0.42) calc(var(--hs-u) * 1.7);
  border-image: url(${base}ui/banner_label.png) 16 64 16 64 fill / auto stretch; box-sizing: border-box; }
.hs-strike .plaque span { font-size: calc(var(--hs-u) * 1.55); letter-spacing: 0.06em; color: #f6e6c0; text-transform: uppercase;
  text-shadow: 0 1px 0 #000, 0 0 calc(var(--hs-u) * 0.4) rgba(255, 190, 90, 0.35); font-weight: 600; }
.hs-strike.hit .dial .pie { background: #fff3c4; box-shadow: 0 0 calc(var(--hs-u) * 1.4) rgba(255, 220, 120, 0.9); }
`;

let el, pie, label, last = '';

export default {
  id: 'strike-ring',
  mount(root, { events }) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    for (const f of ['ring_strike.png', 'banner_label.png']) {
      const im = new Image(); im.src = base + 'ui/' + f;
      assets.track(im.decode().catch(() => {}), 'ui/' + f);
    }
    el = document.createElement('div');
    el.className = 'hs-strike';
    el.innerHTML = `<div class="dial"><div class="disc"></div><div class="track"></div><div class="pie"></div><img src="${base}ui/ring_strike.png" alt=""></div><div class="plaque"><span></span></div>`;
    el.style.display = 'none';
    root.appendChild(el);
    pie = el.querySelector('.pie'); label = el.querySelector('.plaque span');
    events.on('hud:update', (v) => render(v.strike));
  },
};

function render(s) {
  if (!s) { el.style.display = 'none'; return; }
  el.style.display = '';
  const p = Math.max(0, Math.min(1, s.progress ?? 0));
  pie.style.setProperty('--p', (p * 360).toFixed(1));
  pie.style.setProperty('--g', p.toFixed(2));
  el.classList.toggle('hit', p >= 1);
  el.style.left = `${(s.x ?? 0.355) * 100}%`;
  el.style.top = `${(s.y ?? 0.49) * 100}%`;
  const t = s.label ?? 'Strike';
  if (t !== last) { label.textContent = t; last = t; }
}

// Tier-up moment: a UI kit banner (banner_label.png 9-slice) drops in at the top centre with a medallion
// star, "New clients: Knights", holds ~4 s and fades. flow fires 'tier:up' and sets ui.view.tierUp.
import { injectKitCss, U } from './_pkit.js';

const BLURB = { adventurer: 'Word of your blades reached the road. Adventurers will come.', knight: 'The keep has heard of you. Knights will ride in.', noble: 'Your name is spoken at court. Nobles will send for you.' };
const CSS = `
.hs-tierup { position: absolute; left: 50%; top: calc(var(--hs-u) * 9); transform: translateX(-50%); text-align: center; pointer-events: none; animation: hs-tu 4.6s ease-in-out both; }
@keyframes hs-tu { 0% { opacity: 0; transform: translate(-50%, -30%) scale(0.92); } 10% { opacity: 1; transform: translate(-50%, 0) scale(1.04); } 16% { transform: translate(-50%, 0) scale(1); } 85% { opacity: 1; } 100% { opacity: 0; transform: translate(-50%, -10%); } }
.hs-tierup .plate { --h: calc(var(--hs-u) * 4.2); display: inline-flex; align-items: center; gap: calc(var(--hs-u) * 1); height: var(--h); padding: 0 calc(var(--hs-u) * 1.6) 0 calc(var(--hs-u) * 4.4); position: relative;
  border-style: solid; border-width: calc(var(--h) * 0.1455) calc(var(--h) * 0.58); border-image: url(${U('banner_label.png')}) 16 64 16 64 fill / calc(var(--h) * 0.1455) calc(var(--h) * 0.58) stretch;
  color: #f6e8c6; font-size: calc(var(--hs-u) * 1.9); font-variant: small-caps; letter-spacing: 0.06em; font-weight: 700; text-shadow: 0 1px 0 #000, 0 0 10px rgba(255,190,90,0.5); filter: drop-shadow(0 3px 6px rgba(0,0,0,0.8)); white-space: nowrap; }
.hs-tierup .med { position: absolute; left: calc(var(--hs-u) * -2.6); top: 50%; transform: translateY(-50%); width: calc(var(--hs-u) * 6.2); height: calc(var(--hs-u) * 6.2);
  background: url(${U('icon_star.png')}) center / 58% no-repeat, url(${U('medallion.png')}) center / contain no-repeat; filter: drop-shadow(0 0 8px rgba(255,200,80,0.6)); }
.hs-tierup .blurb { margin-top: calc(var(--hs-u) * 0.6); font-size: calc(var(--hs-u) * 1.15); font-style: italic; color: #fff0c8; text-shadow: 0 1px 3px #000, 0 0 8px #000; }
`;

let el = null, last = null, timer = null;
export default {
  id: 'tier-banner',
  mount(root, { events }) {
    injectKitCss();
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    el = document.createElement('div'); el.className = 'hs-tierup'; el.style.display = 'none'; root.appendChild(el);
    events.on('hud:update', (v) => {
      const t = v.tierUp;
      if (!t || t === last) return;
      last = t;
      el.innerHTML = `<div class="plate"><span class="med"></span>New clients: ${t.label}s</div><div class="blurb">${BLURB[t.tier] || ''}</div>`;
      el.style.display = 'none'; void el.offsetWidth; el.style.display = '';
      clearTimeout(timer); timer = setTimeout(() => { el.style.display = 'none'; }, t.ms || 4600);
    });
  },
};

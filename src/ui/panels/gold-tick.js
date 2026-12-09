// Gold counter tick-up: the GOLD plate counts toward the new value and a floating "+48" / "-34" rises
// from it on every gold:change. (The hud panel owns the plate; this only animates its number.)
const CSS = `
.hs-gold-float { position: absolute; left: calc(var(--hs-u) * 9); top: calc(var(--hs-u) * 4.2); font-size: calc(var(--hs-u) * 1.6); font-weight: 700;
  text-shadow: 0 1px 0 #000, 0 0 8px rgba(255,190,80,0.6); animation: hs-gold-up 1.6s ease-out forwards; pointer-events: none; }
.hs-gold-float.plus { color: #ffe08a; } .hs-gold-float.minus { color: #e08a6a; }
@keyframes hs-gold-up { 0% { opacity: 0; transform: translateY(40%) scale(1.3); } 15% { opacity: 1; transform: none; } 100% { opacity: 0; transform: translateY(-120%); } }
.hs-counter.left.ticking .num { color: #fff6c0; text-shadow: 0 0 10px rgba(255,210,90,0.9); }
`;
let root = null, shown = null, target = null, plate = null, live = null;

export default {
  id: 'gold-tick',
  mount(r, { events, state }) {
    root = r;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    shown = target = state.gold;
    events.on('gold:change', ({ gold, delta }) => {
      target = gold;
      if (!delta) { shown = gold; return; }
      // Phase 7: quick bursts of the same kind (shop buys, deposit + materials) merge into one sum.
      // Phase 8: a change of the other sign (a payment right after a purchase) does not merge into a
      // confusing net number: it gets its own float one line lower, so two close payments both read.
      let sum = delta;
      if (live && live.isConnected && Math.sign(live._sum) === Math.sign(delta)) { sum += live._sum; live.remove(); live = null; }
      const second = live && live.isConnected;
      const d = document.createElement('div');
      d._sum = sum;
      d.className = `hs-gold-float ${sum > 0 ? 'plus' : 'minus'}`;
      if (second) d.style.marginTop = 'calc(var(--hs-u) * 2.2)';
      d.textContent = `${sum > 0 ? '+' : ''}${sum}`;
      root.appendChild(d); live = d; setTimeout(() => { d.remove(); if (live === d) live = null; }, 1700);
    });
  },
  update(dt) {
    plate = plate || root?.querySelector('.hs-counter.left');
    if (!plate || shown === target) { plate?.classList.remove('ticking'); return; }
    const step = Math.max(1, Math.ceil(Math.abs(target - shown) * Math.min(1, dt * 6)));
    shown += Math.sign(target - shown) * Math.min(step, Math.abs(target - shown));
    plate.classList.add('ticking');
    plate.querySelector('.num').textContent = shown;
  },
};

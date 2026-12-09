// Step 1 "Read the order, pick the steel and the ore" at the material bench.
// A/D or mouse to move between items, primary to choose: first a steel billet, then an ore.
// The pinned order card shows what the client needs and the budget; the bench item under the
// cursor glows (station.setHighlight) and a brass plate names it with its cost and quality ceiling.
// Score: steel at or above the recommended tier + the ore that matches the order's element.
import * as THREE from 'three';
import { STEELS, STEEL_ORDER, ORES, ORE_ORDER, ELEMENTS, GRADES, GRADE_INDEX, WEAPONS } from '../game/data/index.js';
import { state } from '../game/state.js';
import { addGold } from '../game/economy.js';
import { lessonAt as LA } from './kit/lesson.js';

const STEEL_RANK = Object.fromEntries(STEEL_ORDER.map((id, i) => [id, i]));
const v = new THREE.Vector3();

function choiceScore(order, steel, ore) {
  const d = STEEL_RANK[steel] - STEEL_RANK[order.steel];
  const s = d >= 0 ? 1 : d === -1 ? 0.6 : 0.3;
  const o = !order.element ? (ore === 'none' ? 1 : 0.5) : ORES[ore].element === order.element ? 1 : ore === 'none' ? 0.2 : 0;
  return { steel: s, ore: o };
}

export default {
  id: 'material', step: 'material', station: 'material-bench', title: 'Choose the Materials',
  keys: [{ kind: 'axisX', label: 'Browse' }, { kind: 'primary', label: 'Choose' }],
  lesson: { tail: 0.5, stops: [
    { on: 'step', need: 'step', pic: 'keys', text: 'Press A or D to look along the shelf', at: LA.anchor('fine', { dy: 0.08 }) },
    { on: 'primary', need: 'primary', pic: 'click', text: 'Click to take it. Better steel costs more gold.', at: LA.anchor('fine', { dy: 0.08 }) },
  ] },
  create(ctx) {
    const { kit, input, camera } = ctx;
    let p, phase = 0, idx = 0, acc = 0, choice = {}, judgements = [], offs = [], ended = false, pin, plate, endAt = null;
    const lists = [STEEL_ORDER, ORE_ORDER];
    const cur = () => lists[phase][idx];
    const costOf = (id) => (phase === 0 ? STEELS[id].cost : ORES[id].cost);
    // Phase 7: steels / ores not bought in the shop yet are locked (params.unlocked from progression.js)
    const locked = (id, ph = phase) => !!p.unlocked && id !== 'none' && !(ph === 0 ? p.unlocked.steel : p.unlocked.ore)[id];

    function renderPin() {
      const o = p.order, el = o.element ? ELEMENTS[o.element] : null;
      const spent = (choice.steel ? STEELS[choice.steel].cost : 0);
      pin.innerHTML = `
        <div class="pin-title">Order</div>
        <img class="pin-ico" src="${kit.uiUrl(WEAPONS[o.weapon].icon + '.png')}" alt="">
        <div class="pin-row"><span>Item</span><b>${el ? el.label + ' ' : ''}${WEAPONS[o.weapon].label}</b></div>
        <div class="pin-row"><span>Steel</span><b>${STEELS[o.steel].label} or better</b></div>
        <div class="pin-row"><span>Infusion</span><b>${el ? ORES[o.element].label : 'None'}</b></div>
        <div class="pin-row"><span>Wish</span><b>${o.wish.text}</b></div>
        <div class="pin-rule"></div>
        <div class="pin-row"><span>Budget</span><b>${o.budget} g</b></div>
        <div class="pin-row"><span>Spent</span><b>${spent} g</b></div>
        <div class="pin-row"><span>Your gold</span><b>${state.gold - spent} g</b></div>`;
    }
    function renderPlate() {
      const id = cur(), isSteel = phase === 0;
      const name = isSteel ? STEELS[id].label : ORES[id].label;
      if (locked(id)) { plate.innerHTML = `<span class="pl-name">${name}</span><span class="pl-sub">Locked &middot; buy it in the shop between nights</span>`; p.station.setHighlight?.(null); kit.hint(`${input.prompt('axisX')} browse ${phase === 0 ? 'steel' : 'ore'}`); return; }
      const sub = isSteel ? `${STEELS[id].cost} g &middot; up to ${GRADES[GRADE_INDEX[STEELS[id].cap]].label}` : `${ORES[id].cost} g${ORES[id].element ? ' &middot; ' + ELEMENTS[ORES[id].element].label : ''}`;
      plate.innerHTML = `<span class="pl-name">${name}</span><span class="pl-sub">${sub}</span>`;
      p.station.setHighlight?.(id === 'none' ? null : id);
      kit.hint(`${input.prompt('axisX')} browse ${phase === 0 ? 'steel' : 'ore'} &nbsp; ${input.prompt('primary')} choose`);
    }
    function move(dir) {
      if (ended || !dir) return;
      idx = (idx + dir + lists[phase].length) % lists[phase].length;
      kit.sfx('select');
      renderPlate();
    }
    function choose(t) {
      if (ended) return;
      const id = cur();
      const spent = choice.steel ? STEELS[choice.steel].cost : 0;
      if (locked(id)) { kit.popup('miss', { text: 'Locked: buy it in the shop' }); return; }
      if (costOf(id) > state.gold - spent) { kit.popup('miss', { text: 'Not enough gold' }); return; }
      const sc = phase === 0 ? choiceScore(p.order, id, 'none') : choiceScore(p.order, choice.steel, id);
      const v01 = phase === 0 ? sc.steel : sc.ore;
      const kind = v01 >= 1 ? 'perfect' : v01 >= 0.5 ? 'good' : 'miss';
      judgements.push({ t, kind });
      kit.popup(kind, { text: phase === 0 ? STEELS[id].label : ORES[id].label });
      kit.sfx('choose', { kind });
      if (phase === 0) { choice.steel = id; phase = 1; idx = 0; renderPin(); renderPlate(); }
      else { choice.ore = id; ended = true; endAt = 0.6; }
    }

    const self = {
      start(params) {
        p = params;
        p.workpiece.place('hidden');
        pin = kit.el('mg-pin hs-parchment', '');
        plate = kit.el('hs-plate mg-choice', '');
        renderPin(); renderPlate();
        offs.push(input.on('step', ({ dir }) => move(dir[0])));
        offs.push(input.on('primary', ({ t }) => choose(t)));
        self._css();
      },
      update(dt) {
        // mouse: accumulate horizontal movement, one item per 6% of the screen width
        acc += input.axis.dx;
        if (Math.abs(acc) > 0.06) { move(Math.sign(acc)); acc = 0; }
        const items = p.station.anchors.items || {};
        const a = items[cur()] || items.frost;
        if (a) {
          v.set(a[0], a[1] + 0.13, a[2]).project(camera);
          plate.style.left = `${((v.x + 1) / 2) * 100}%`; plate.style.top = `${((1 - v.y) / 2) * 100}%`;
          plate.style.display = cur() === 'none' ? 'none' : '';
        }
        if (cur() === 'none') { plate.style.display = ''; plate.style.left = '50%'; plate.style.top = '62%'; }
        if (endAt != null && (endAt -= dt) <= 0) {
          endAt = null;
          const sc = choiceScore(p.order, choice.steel, choice.ore);
          const gw = p.workpiece;
          gw.steel = choice.steel; gw.ore = choice.ore;
          addGold(-(STEELS[choice.steel].cost + ORES[choice.ore].cost), 'materials');
          ctx.done({ score: 0.5 * sc.steel + 0.5 * sc.ore, judgements, flaws: [], stats: { element: sc.ore } });
        }
      },
      autoplay(skill) {
        const bot = kit.createBot(p.rng, skill);
        const o = p.order;
        const good = bot.chance(skill);
        let steel = good ? o.steel : bot.pick(['common', 'common', o.steel]);
        let ore = bot.chance(Math.min(1, skill + 0.25)) ? (o.element || 'none') : bot.pick(ORE_ORDER);
        while (locked(steel, 0)) steel = STEEL_ORDER[STEEL_ORDER.indexOf(steel) - 1];
        if (locked(ore, 1)) ore = 'none';
        let t = ctx.beat.now() + 0.4;
        const go = (list, target, from) => {
          const n = (list.indexOf(target) - from + list.length) % list.length;
          for (let k = 0; k < n; k++) { input.inject('step', { at: t, dir: [1, 0] }); t += 0.25 + Math.abs(bot.errMs()) / 1000; }
          t += 0.3; input.inject('primary', { at: t }); input.inject('primaryUp', { at: t + 0.08 }); t += 0.5;
        };
        go(STEEL_ORDER, steel, 0);
        go(ORE_ORDER, ore, 0);
      },
      simulate: null,
      dispose() { offs.forEach((f) => f()); pin?.remove(); plate?.remove(); kit.hint(null); p?.station.setHighlight?.(null); },
      _css() {
        if (document.getElementById('mg-material-css')) return;
        const st = document.createElement('style'); st.id = 'mg-material-css';
        st.textContent = `
.mg-pin { position: absolute; left: 4%; top: 12%; width: calc(var(--hs-u) * 22); padding: calc(var(--hs-u) * 2.2) calc(var(--hs-u) * 2.2) calc(var(--hs-u) * 1.8);
  background: url(${kit.uiUrl('panel_parchment.png')}) center / 100% 100% no-repeat; border: 0; box-shadow: none; color: var(--hs-ink);
  transform: rotate(-1.5deg); filter: drop-shadow(0 calc(var(--hs-u) * 0.5) calc(var(--hs-u) * 1) rgba(0,0,0,0.7)); }
.mg-pin::before { content: ''; position: absolute; left: 50%; top: calc(var(--hs-u) * -0.6); width: calc(var(--hs-u) * 1.6); height: calc(var(--hs-u) * 1.6); margin-left: calc(var(--hs-u) * -0.8);
  border-radius: 50%; background: radial-gradient(circle at 35% 30%, #fff1b0, #c9a24a 45%, #5a3a08); box-shadow: 0 2px 4px rgba(0,0,0,0.6); }
.mg-pin .pin-title { text-align: center; font-size: calc(var(--hs-u) * 2); font-variant: small-caps; letter-spacing: 0.14em; font-weight: 700; color: #2a1405; }
.mg-pin .pin-ico { display: block; width: calc(var(--hs-u) * 5); margin: calc(var(--hs-u) * 0.2) auto calc(var(--hs-u) * 0.6); filter: sepia(0.6) brightness(0.55) contrast(1.4); }
.mg-pin .pin-row { display: flex; justify-content: space-between; gap: calc(var(--hs-u) * 1); font-size: calc(var(--hs-u) * 1.1); line-height: 1.6; border-bottom: 1px solid rgba(90,55,20,0.25); }
.mg-pin .pin-row span { color: #5a3510; } .mg-pin .pin-row b { font-style: italic; font-weight: 600; text-align: right; color: #2a1405; }
.mg-pin .pin-rule { height: calc(var(--hs-u) * 1.2); background: url(${kit.uiUrl('divider.png')}) center / contain no-repeat; margin: calc(var(--hs-u) * 0.4) 0; }
.mg-choice { position: absolute; transform: translate(-50%, -100%); flex-direction: column; gap: 0; padding: calc(var(--hs-u) * 0.4) calc(var(--hs-u) * 2); font-size: calc(var(--hs-u) * 1.3); }
.mg-choice .pl-sub { font-size: 0.72em; color: var(--hs-text); letter-spacing: 0.04em; font-variant: normal; font-weight: 400; }`;
        document.head.appendChild(st);
      },
    };
    return self;
  },
};

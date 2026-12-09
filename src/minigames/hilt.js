// Step 11 "Assemble the hilt" at the workbench: a small BALANCE PUZZLE, then a hand-motion WRAP, then
// three PEEN blows (no beat timing anywhere).
//  a. Pick: three trays (guard, grip core, pommel) from data (game/data/hilt.js; silver, gold and gem
//     parts unlock with upgrades). A side-view diagram shows the balance point against the target
//     zone for this weapon, the weight against the client's wish and the cost against the budget; the
//     parts appear on the tang as you browse. A/D or mouse: part, W/S: tray, primary on ASSEMBLE.
//     The parts slide onto the tang with solid clunks.
//  b. Wrap: circle the mouse (or alternate A/D): the leather winds round the grip, one turn per circle.
//     Even, steady circles keep the TENSION in the green; too fast bunches the leather, too slow or
//     jerky leaves gaps. 8 to 10 turns, each judged on how even it was.
//  c. Peen: the blade stands in the vise, the tang end sticks out of the pommel. Steer the hammer over
//     it (mouse / A D against its wobble) and strike (primary) three times at your own pace. A last
//     shake of the hilt: solid = thunk.
// Model, scoring and bot: hilt/hiltsim.js (pure, used by simulate()). Meshes: hilt/meshes.js.
import * as THREE from 'three';
import { stations } from '../world/stations/index.js';
import { kit as propKit } from '../world/props/shapes.js';
import { initPropMaterials, pm } from '../world/props/prop-materials.js';
import { hammer as hammerProp } from '../world/props/tools.js';
import { state } from '../game/state.js';
import { addGold } from '../game/economy.js';
import { TYPES } from '../workpiece/shape.js';
import { HILT_KINDS } from '../game/data/hilt.js';
import { hiltConfig, puzzleScore, createWrapSim, createHiltBot, simulateHilt, hiltResult, peenWobble, peenJudge, PEEN, HILT_T, WRAP } from './hilt/hiltsim.js';
import { hiltModel } from './hilt/meshes.js';
import { benchHands } from './bench/hands.js';
import { createMotes } from './bench/fx.js';
import { circleMeter } from './kit/gesture.js';
import { lessonAt as LA } from './kit/lesson.js';

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => x * x * (3 - 2 * x);
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const station = () => stations.get('workbench');
const KIND_LABEL = { guard: 'Crossguard', grip: 'Grip core', pommel: 'Pommel' };

export function hiltView(p) {
  const an = (p?.station?.anchors?.assembly ? p.station : station()).anchors;
  const A = V3(an.hilt || an.assembly);
  return { pos: [A.x + 0.42, A.y + 0.36, A.z + 0.62], target: [A.x + 0.22, A.y + 0.0, A.z - 0.06], fov: 46 }; // look B: lower 3/4, the bench + wall in frame
}
const wrapView = (G) => ({ pos: [G.x + 0.16, G.y + 0.2, G.z + 0.4], target: [G.x + 0.06, G.y + 0.01, G.z - 0.02], fov: 42 }); // look B: grip, guard and some bench
const peenView = (N) => ({ pos: [N.x + 0.05, N.y + 0.08, N.z + 0.36], target: [N.x + 0.01, N.y - 0.06, N.z], fov: 42 });

export default {
  id: 'hilt', step: 'hilt', station: 'workbench', title: 'Assemble the Hilt',
  keys: [{ kind: 'axis', label: 'Choose parts' }, { kind: 'circle', label: 'Wrap' }, { kind: 'primary', label: 'Assemble / peen' }],
  lesson: { stops: [
    { on: 'step', need: 'step', pic: 'keys', text: 'Press A or D to try each part. Watch the balance.', at: LA.anchor('assembly') },
    { on: 'primary', need: 'primary', pic: 'click', text: 'Click to choose it', at: LA.anchor('assembly') },
    { on: 'axis', need: 'circle', pic: 'circle', text: 'Circle the mouse to wrap the grip', at: LA.anchor('assembly') },
    { on: 'primary', need: 'primary', pic: 'click', text: 'Click to peen the end of the tang', at: LA.anchor('vise') },
  ] },
  view: (p) => hiltView(p),
  create(ctx) {
    const { kit, input, beat, scene, camera } = ctx;
    let p, cfg, gw, v, st, hm, bot = null, botQ = [], bh = null, meter, sim, hammer = null, motes = null, panel = null, wrapHud = null, gauge = null, aimHud = null, call = null;
    let phase = 'pick', phT = 0, row = 0, sel = { guard: 0, grip: 0, pommel: 0 }, accX = 0, accY = 0, finished = false, offs = [];
    let marker = 0, markerV = 0, peen = [], peenAim = 0, swing = -1, swingHit = false, twistT = 0, lift = 0, seed = 1;
    const avail = (k) => cfg.parts[k];
    const pickNow = () => ({ guard: avail('guard')[sel.guard], grip: avail('grip')[sel.grip], pommel: avail('pommel')[sel.pommel] });
    const say = (html, cls = '', sub = '') => { call?.remove(); call = html ? kit.callout(html, { cls, sub }) : null; };
    const tmp = new THREE.Vector3();

    // ---------- pick ----------
    function buildPanel() {
      css();
      const o = p.order || {};
      panel = kit.el('mg-hilt hs-parchment', `
        <div class="ttl">Balance the Hilt</div>
        <svg class="dg" viewBox="0 0 400 96"></svg>
        <div class="ro"></div><div class="trays"></div>
        <div class="asm"><span>Assemble</span></div>
        ${o.wish?.text ? `<div class="wish">Wish: <i>${o.wish.text}</i></div>` : ''}`);
      renderPanel(true);
    }
    function moveCol(d) {
      if (phase !== 'pick' || row > 2 || !d) return;
      const k = HILT_KINDS[row], list = avail(k);
      let j = sel[k];
      for (let n = 0; n < list.length; n++) { j = (j + d + list.length) % list.length; if (!list[j].locked) break; }
      if (j !== sel[k]) { sel[k] = j; kit.sfx('hilt-browse', { kind: k }); hm?.setParts(pickNow()); renderPanel(); }
    }
    function moveRow(d) { if (phase !== 'pick' || !d) return; const r = Math.max(0, Math.min(3, row + d)); if (r !== row) { row = r; kit.sfx('select'); renderPanel(); } }
    function primaryPick() {
      if (row < 3) { kit.sfx('hilt-pick', { kind: HILT_KINDS[row] }); row++; renderPanel(); return; }
      assemble();
    }
    function renderPanel(full = false) {
      if (!panel) return;
      const pk = pickNow(), s = puzzleScore(cfg, pk), W = cfg.W, T = TYPES[p.weapon] || TYPES.dagger;
      // diagram (side view, to scale): guard at G, tip to the right
      const bladeCm = T.blade[0] * 100, L = W.tang.len;
      const px = 330 / (bladeCm + L * 1.05), G = 18 + L * 1.05 * px, y = 40;
      const tip = G + bladeCm * px, hw = Math.max(4, T.blade[1] * 100 * px * 0.9);
      const zx0 = G + cfg.target[0] * px, zx1 = G + cfg.target[1] * px;
      const metal = (m) => ({ iron: '#9a948e', brass: '#d2a24c', gold: '#e8bc50', silver: '#d8dce4' }[m] || '#9a948e');
      const wood = (w) => ({ ash: '#d8b890', oak: '#9a7048', walnut: '#5a3a24' }[w] || '#c0a080');
      const gS = pk.guard.look.style, gh = 16 + (gS === 'lobed' ? 6 : gS === 'swept' ? 3 : 0);
      const pr = 5 + (pk.pommel.weight / 170) * 6;
      panel.querySelector('.dg').innerHTML = `
        <rect x="${zx0.toFixed(1)}" y="${y - 30}" width="${Math.max(2, zx1 - zx0).toFixed(1)}" height="62" rx="3" fill="rgba(110,190,70,0.28)" stroke="#5a9a30" stroke-width="1.5" stroke-dasharray="4 3"/>
        <path d="M ${G} ${y - hw} L ${tip - (p.weapon === 'axe' ? 0 : 26)} ${y - hw * 0.8} L ${tip} ${y} L ${tip - (p.weapon === 'axe' ? 0 : 26)} ${y + hw * 0.8} L ${G} ${y + hw} Z" fill="#b8bcc4" stroke="#3a3430" stroke-width="1.5"/>
        <line x1="${G + 6}" y1="${y}" x2="${tip - 30}" y2="${y}" stroke="#7a7e86" stroke-width="1.2"/>
        <rect x="${(G - L * 0.9 * px).toFixed(1)}" y="${y - 4.5}" width="${(L * 0.9 * px).toFixed(1)}" height="9" rx="3" fill="${wood(pk.grip.look.wood)}" stroke="#3a2410" stroke-width="1.2"/>
        <rect x="${G - 3}" y="${y - gh}" width="6" height="${gh * 2}" rx="2" fill="${metal(pk.guard.look.metal)}" stroke="#2a1a0c" stroke-width="1.2"/>
        <circle cx="${(G - L * 0.94 * px).toFixed(1)}" cy="${y}" r="${pr.toFixed(1)}" fill="${metal(pk.pommel.look.metal)}" stroke="#2a1a0c" stroke-width="1.2"/>
        <line x1="10" y1="${y + 34}" x2="390" y2="${y + 34}" stroke="#5a3510" stroke-width="1.2"/>
        <g class="mk"><path d="M 0 ${y + 33} l -7 12 l 14 0 z" fill="${s.inZone ? '#4a9a20' : '#b04018'}" stroke="#2a1405" stroke-width="1.2"/><line x1="0" y1="${y - 26}" x2="0" y2="${y + 33}" stroke="${s.inZone ? '#3a8a10' : '#b04018'}" stroke-width="1.5" stroke-dasharray="3 2"/></g>
        <text x="${G}" y="${y + 56}" text-anchor="middle" class="t">guard</text>
        <text x="${((zx0 + zx1) / 2).toFixed(1)}" y="${y - 33}" text-anchor="middle" class="t g">target</text>`;
      panel._mk = panel.querySelector('.mk'); panel._G = G; panel._px = px;
      const ok = (b) => (b ? 'ok' : 'bad');
      panel.querySelector('.ro').innerHTML = `
        <div class="${ok(s.inZone)}"><img src="${kit.uiUrl('icon_balance.png')}" alt=""><span>Balance</span><b>${s.bp.toFixed(1)} cm</b><small>${cfg.targetText} (${cfg.target[0]}-${cfg.target[1]})</small></div>
        <div class="${ok(s.wish)}"><span>Weight</span><b>${Math.round(s.weight)} g</b><small>${cfg.weightText}: max ${cfg.maxWeight} g</small></div>
        <div class="${ok(s.inBudget)}"><img src="${kit.uiUrl('icon_coin.png')}" alt=""><span>Cost</span><b>${s.cost} g</b><small>budget ${cfg.budget} g</small></div>`;
      panel.querySelector('.trays').innerHTML = HILT_KINDS.map((k, r) => `<div class="tray ${r === row ? 'on' : ''}"><div class="tk">${KIND_LABEL[k]}</div>${
        avail(k).map((x, j) => `<div class="chip ${j === sel[k] ? 'sel' : ''} ${x.locked ? 'lock' : ''}"><b>${x.name}</b><span>${x.locked ? 'Upgrade' : `${Math.round(x.weight * cfg.W.scale)} g &middot; ${x.cost} g`}</span></div>`).join('')}</div>`).join('');
      panel.querySelector('.asm').classList.toggle('on', row === 3);
      panel.querySelector('.asm').classList.toggle('ready', s.inZone && s.wish && s.inBudget);
      panel._bp = s.bp;
      if (full) { marker = s.bp; markerV = 0; }
    }
    function markerStep(dt) {
      if (!panel?._mk) return;
      const w = 18;
      markerV += (w * w * (panel._bp - marker) - 2 * 0.55 * w * markerV) * dt; marker += markerV * dt;
      if (dt === 0) marker = panel._bp;
      panel._mk.setAttribute('transform', `translate(${(panel._G + marker * panel._px).toFixed(2)} 0)`);
    }
    function assemble() {
      const pk = pickNow(), s = puzzleScore(cfg, pk);
      if (!p._sim) addGold(-s.cost, 'hilt parts');
      kit.sfx('hilt-assemble');
      kit.popup(s.inZone && s.wish ? 'perfect' : s.inZone || s.wish ? 'good' : 'miss', { at: { x: 0.36, y: 0.3 }, text: s.inZone ? 'Balanced' : s.bp > cfg.target[1] ? 'Blade-heavy' : 'Hilt-heavy' });
      panel?.remove(); panel = null; kit.hint(null);
      phase = 'assemble'; phT = 0;
      for (const k of HILT_KINDS) hm.slide(k, 0);
    }

    // ---------- wrap ----------
    function startWrap() {
      phase = 'wrap'; phT = 0;
      sim = createWrapSim(cfg); meter = circleMeter();
      gauge = kit.angle({ label: 'Tension', sweet: [-cfg.green, cfg.green], good: [-cfg.green * 1.6, cfg.green * 1.6], top: true, ends: ['slack', 'tight'],
        zones: [{ from: -1, to: -cfg.green * 1.6, color: '#2a4a6a' }, { from: cfg.green * 1.6, to: 1, color: '#8a1a0a' }] });
      css();
      wrapHud = kit.el('mg-wrap', `<div class="dial"><div class="pie"></div><b>0</b></div><div class="hs-plate pl"><span>Wrap</span><i class="dots"></i></div>`);
      kit.hint(`${input.prompt('circle')} wind the leather: steady, even circles`);
      kit.camMove.to(wrapView(hm.gripWorld(0.5)), 0.6);
      // the viewmodel gloves are too big this close (they hide the grip): the strip runs off to the hand off-screen right
      kit.sfx('leather-start');
    }
    function wrapStep(dt) {
      if (bot) meter.botCircle(input, bot.omega(dt), dt);
      const d = meter.update(dt, input);
      const evs = sim.step(dt, d);
      for (const e of evs) {
        if (e.type === 'turn') {
          kit.sfx('leather-creak', { kind: e.kind, i: e.i, tension: e.tension });
          gauge.flash(e.kind);
          const txt = e.kind === 'miss' ? (e.tension > 0 ? 'Bunched' : 'Slack') : e.kind === 'perfect' ? 'Even' : 'Good';
          kit.popup(e.kind, { at: { x: 0.5, y: 0.32 }, text: txt });
          if (e.kind === 'perfect') kit.shake(0.08, 0.15);
          const H = hm.headWorld(new THREE.Vector3());
          motes.puff(H, e.kind === 'miss' ? 4 : 10, { vel: [0, 0.25, 0.1], spread: 0.25, seed: seed++ * 17, jitter: 0.01 });
        } else if (e.type === 'done') {
          kit.sfx('leather-tie'); kit.shake(0.2, 0.25);
          kit.popup('perfect', { at: { x: 0.5, y: 0.28 }, text: 'Wrapped' });
        }
      }
      hm.setWrap(sim.turns, sim.angle, sim.tension);
      gauge.set(sim.started ? sim.tension : -1);
      const a = Math.abs(sim.tension);
      gauge.setState(sim.started && a <= cfg.green ? 'live' : sim.started && sim.tension > cfg.green * 1.6 ? 'warn' : '');
      gauge.setLabel(!sim.started ? 'Circle the mouse' : sim.tension > cfg.green * 1.6 ? 'Too fast: bunching' : sim.tension < -cfg.green * 1.6 ? 'Too slow: slack' : 'Tension');
      if (wrapHud) {
        const pr = sim.progress, n = sim.turns.length;
        wrapHud.querySelector('.pie').style.setProperty('--p', (((sim.angle / (2 * Math.PI)) % 1) * 360).toFixed(1));
        wrapHud.querySelector('b').textContent = `${n}/${cfg.turns}`;
        const key = sim.turns.map((t) => t.kind[0]).join('');
        if (wrapHud._k !== key) { wrapHud._k = key; wrapHud.querySelector('.dots').innerHTML = Array.from({ length: cfg.turns }, (_, i) => `<em class="${sim.turns[i]?.kind || ''}"></em>`).join(''); }
        wrapHud.style.setProperty('--pr', pr);
      }
      if (sim.done && phT > 0) { phase = 'wrapEnd'; phT = 0; }
    }

    // ---------- peen ----------
    function standInVise() {
      const V = V3(st.anchors.vise), T = TYPES[p.weapon] || TYPES.dagger;
      const X = new THREE.Vector3(0, -1, 0), Y = new THREE.Vector3(0, 0, 1), Z = new THREE.Vector3().crossVectors(X, Y);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
      const Lp = new THREE.Vector3(T.tang[0] + 0.03, hm.dims.maxHt, 0).applyQuaternion(q);
      v.group.quaternion.copy(q);
      v.group.position.copy(V).add(new THREE.Vector3(0, 0.03, 0)).sub(Lp);
      v.group.updateMatrixWorld(true);
    }
    function startPeen() {
      phase = 'peen'; phT = 0; peen = []; peenAim = 0.6; swing = -1;
      if (ctx.hands) { ctx.hands.visible = false; ctx.hands.left.container.visible = true; }
      standInVise();
      initPropMaterials();
      const k = propKit(); hammerProp(k, { kind: 'ball', len: 0.3 }, { iron: pm.ironTool, wood: pm.woodLight });
      hammer = { pivot: new THREE.Group(), body: k.build('peen-hammer') };
      hammer.pivot.add(hammer.body); scene.add(hammer.pivot);
      css();
      aimHud = kit.el('mg-aim', `<div class="ttl hs-plate">Peen the tang</div><div class="bar"><i class="z"></i><i class="zz"></i><i class="m"></i></div><div class="pips">${'<em></em>'.repeat(PEEN.blows)}</div>`);
      kit.hint(`${input.prompt('axisX')} line the hammer up &nbsp; ${input.prompt('primary')} strike`);
      kit.camMove.to(peenView(hm.nubWorld()), 0.6);
      kit.sfx('vise-clamp'); kit.shake(0.15, 0.2);
    }
    const aimX = (t) => peenWobble(p.seed % 97, t, cfg.speed) + peenAim;
    function placeHammer(t, dt) {
      const N = hm.nubWorld(new THREE.Vector3());
      const x = Math.max(-1.3, Math.min(1.3, aimX(t)));
      const strike = N.clone().add(new THREE.Vector3(x * 0.03, 0.0015, 0));
      // handle comes in from the front right, horizontal; ball face down
      const d = new THREE.Vector3(-0.75, 0, -0.66).normalize();
      const X = new THREE.Vector3(0, 1, 0), Y = d.clone(), Z = new THREE.Vector3().crossVectors(X, Y);
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
      const L = 0.3, hy = L - 0.015;
      const ballLocal = new THREE.Vector3(-0.06, hy, 0);
      const origin = strike.clone().sub(ballLocal.clone().applyQuaternion(q));
      const grip = origin.clone().addScaledVector(d, 0.06);
      // swing about the grip: raised between blows, a fast drop on the strike
      let a = 0.55 + 0.04 * Math.sin(t * 2);
      if (swing >= 0) { const k = swing / HILT_T.peenAnim; a = k < 0.35 ? 0.55 + 0.35 * ease(k / 0.35) : k < 0.55 ? 0.9 * (1 - ease((k - 0.35) / 0.2)) : 0.55 * ease((k - 0.55) / 0.45); }
      const axis = new THREE.Vector3().crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize();
      const qa = new THREE.Quaternion().setFromAxisAngle(axis, -a);
      hammer.pivot.position.copy(grip); hammer.pivot.quaternion.copy(qa);
      hammer.body.quaternion.copy(q); hammer.body.position.copy(origin.clone().sub(grip));
      hammer.pivot.updateMatrixWorld(true);
      if (bh && ctx.hands?.visible) {
        const gw2 = grip.clone().sub(grip).add(d.clone().multiplyScalar(0.02)).applyQuaternion(qa).add(grip);
        bh.fist('right', { at: gw2, along: d.clone().negate().applyQuaternion(qa), knuckles: new THREE.Vector3(0, 0.3, 1).normalize() });
      }
      if (aimHud) aimHud.querySelector('.m').style.left = `${(50 + 50 * Math.max(-1, Math.min(1, x / 1.2))).toFixed(1)}%`;
      return x;
    }
    function peenStep(dt, t) {
      // steer: mouse x / A D push against the wobble
      peenAim += input.axis.dx * PEEN.mouseGain * (innerWidth / Math.max(1, innerHeight)) * 0.25 + input.axis.x * PEEN.keyRate * dt;
      peenAim = Math.max(-2, Math.min(2, peenAim));
      if (bot) {
        if (!bot._peen) bot._peen = { wait: bot.lineUp(), err: bot.aimErr() };
        const want = -peenWobble(p.seed % 97, t + 0.12, cfg.speed) + bot._peen.err;
        input.moveMouse((want - peenAim) * 0.18 / (PEEN.mouseGain * 0.25 * (innerWidth / Math.max(1, innerHeight))), 0);
        if (swing < 0) { bot._peen.wait -= dt; if (bot._peen.wait <= 0) { input.inject('primary', { at: beat.now() }); input.inject('primaryUp', { at: beat.now() + 0.06 }); bot._peen = null; } }
      }
      if (input.primary.pressed && swing < 0 && peen.length < PEEN.blows) { swing = 0; swingHit = false; kit.sfx('hammer-raise'); }
      let x = placeHammer(t, dt);
      if (swing >= 0) {
        swing += dt;
        if (!swingHit && swing >= HILT_T.peenAnim * 0.55) {
          swingHit = true;
          const kind = peenJudge(x, cfg.peenTol);
          peen.push(kind);
          kit.popup(kind, { at: { x: 0.5, y: 0.3 }, text: kind === 'miss' ? 'Glanced off' : undefined });
          kit.sfx('peen-blow', { kind, i: peen.length });
          kit.shake(kind === 'miss' ? 0.2 : 0.45, 0.25);
          if (kind !== 'miss') kit.hitstop(0.05);
          const good = peen.filter((k) => k !== 'miss').length;
          hm.setPeen(Math.min(1, good / PEEN.blows + (kind === 'miss' ? 0 : 0.05)));
          const N = hm.nubWorld(new THREE.Vector3());
          motes.puff(N, kind === 'miss' ? 6 : 18, { vel: [0, 0.6, 0.2], spread: 0.5, seed: seed++ * 13, jitter: 0.004 });
          if (aimHud) aimHud.querySelector('.pips').innerHTML = peen.map((k) => `<em class="${k}"></em>`).join('') + '<em></em>'.repeat(PEEN.blows - peen.length);
        }
        if (swing >= HILT_T.peenAnim) { swing = -1; if (peen.length >= PEEN.blows) { phase = 'twist'; phT = 0; twistT = 0; } }
      }
    }

    // ---------- finish ----------
    function finish() {
      if (finished) return; finished = true;
      layOnBench();   // lie it back down (resets the vise pose)
      const pk = pickNow();
      const r = hiltResult(cfg, pk, sim?.turns || [], peen);
      gw.hilt = { guard: pk.guard.id, grip: pk.grip.id, pommel: pk.pommel.id, weight: Math.round(r.puzzle.weight), bp: +r.puzzle.bp.toFixed(2), cost: r.puzzle.cost,
        inZone: r.puzzle.inZone, wishWeight: r.puzzle.wish, wrap: { q: +r.wrap.toFixed(3), turns: (sim?.turns || []).map((t) => ({ q: +t.q.toFixed(3), kind: t.kind, tension: +t.tension.toFixed(3) })) },
        peen: peen.slice(), bonus: r.bonus };
      ctx.done({ score: r.score, judgements: r.judgements.map(({ t, kind }) => ({ t, kind })), flaws: [], stats: r.stats, extra: { notes: r.notes } });
    }

    // the blade on the clear front strip of the bench (anchor 'hilt' = the tang end), tip to the right
    function layOnBench() {
      gw.place('workbench', { yaw: 0, u: 0.22, lift: 0.004 });
      const H = st.anchors.hilt;
      if (H && v) v.attachTo({ pos: H, yaw: 0 }, { u: 0 });
    }
    function placeWrapHands(t) {
      if (!v) return;
      const dir = new THREE.Vector3(1, 0, 0).applyQuaternion(v.group.quaternion);
      const T = TYPES[p.weapon] || TYPES.dagger;
      // left glove stays down (at this range it would hide the grip); the right glove pulls the strip
      // round in small circles that follow the player's hand
      const H = hm.headWorld(new THREE.Vector3());
      const th = sim ? sim.angle : 0;
      const R = H.clone().add(new THREE.Vector3(0.05, 0.16 + 0.03 * Math.cos(th), 0.1 + 0.03 * Math.sin(th)));
      hm.strip(R);
    }

    return {
      start(params) {
        p = params; gw = p.workpiece; v = gw.visual;
        st = p.station?.anchors?.assembly ? p.station : station();
        cfg = hiltConfig({ ...p, upgrades: p.upgrades || state.upgrades || {} });
        gw.hiltTurns = cfg.turns;
        layOnBench();
        gw.setTemp(Math.min(gw.temp, 40));
        // start on the cheapest unlocked part of each tray
        for (const k of HILT_KINDS) sel[k] = Math.max(0, avail(k).findIndex((x) => !x.locked));
        offs.push(input.on('step', ({ dir }) => { if (phase === 'pick') { if (dir[0]) moveCol(dir[0]); if (dir[1]) moveRow(-dir[1]); } }));
        offs.push(input.on('primary', () => { if (phase === 'pick') primaryPick(); }));
        if (!v) return;
        gw._hilt?.dispose();
        hm = hiltModel(gw);
        hm.setParts(pickNow()); hm.setWrap([], 0); hm.setPeen(0);
        motes = createMotes(scene, 'dust', 160); motes.color(0.8, 0.62, 0.4);
        bh = ctx.hands ? benchHands(ctx.hands, camera) : null;
        if (ctx.hands) ctx.hands.visible = false;
        buildPanel();
        kit.hint(`${input.prompt('axisX')} part &nbsp; ${input.prompt('axisY')} tray &nbsp; ${input.prompt('primary')} next / assemble`);
        markerStep(0);
      },
      update(dt, t) {
        if (finished) return;
        dt = Math.min(dt, 0.05);
        if (!v) { finish(); return; }
        phT += dt;
        if (phase === 'pick') {
          if (bot && botQ.length === 0 && !bot._queued) queueBotPick();
          // both axes in screen widths (axis.dy comes in screen heights): the same hand travel per step
          accX += input.axis.dx; accY += input.axis.dy * (innerHeight / Math.max(1, innerWidth));
          if (Math.abs(accX) > 0.07) { moveCol(Math.sign(accX)); accX = 0; }
          if (Math.abs(accY) > 0.07) { moveRow(Math.sign(accY)); accY = 0; }
          markerStep(dt);
        } else if (phase === 'assemble') {
          for (let k = 0; k < 3; k++) {
            const t0 = 0.15 + k * 0.6, f = clamp01((phT - t0) / 0.42);
            hm.slide(HILT_KINDS[k], ease(f) * (f < 1 ? 1 : 1));
            if (f >= 1 && !hm[`_c${k}`]) {
              hm[`_c${k}`] = true;
              kit.sfx('hilt-clunk', { kind: HILT_KINDS[k] }); kit.shake(0.3, 0.22);
              motes.puff(hm.gripWorld(k === 0 ? 1 : k === 1 ? 0.5 : 0, new THREE.Vector3()), 12, { vel: [0, 0.4, 0.1], spread: 0.4, seed: 30 + k, jitter: 0.01 });
            }
          }
          if (phT > HILT_T.assemble) { for (let k = 0; k < 3; k++) delete hm[`_c${k}`]; startWrap(); }
        } else if (phase === 'wrap') {
          wrapStep(dt);
          placeWrapHands(t);
        } else if (phase === 'wrapEnd') {
          if (phT > 0.8) { gauge?.hide(); gauge = null; wrapHud?.remove(); wrapHud = null; hm.strip(null); startPeen(); }
        } else if (phase === 'peen') {
          peenStep(dt, t);
        } else if (phase === 'twist') {
          twistT += dt;
          const k = twistT;
          if (k < HILT_T.twist) {
            const a = 0.09 * Math.sin(k * 26) * Math.exp(-k * 3.5);
            standInVise();
            v.group.rotateOnWorldAxis(new THREE.Vector3(0, 1, 0), a);
            if (k - dt <= 0.15 && k > 0.15) {
              const solid = peen.filter((x) => x !== 'miss').length >= 2;
              kit.sfx('hilt-thunk', { solid }); kit.shake(0.3, 0.3);
              kit.popup(solid ? 'perfect' : 'good', { at: { x: 0.5, y: 0.3 }, text: solid ? 'Solid' : 'A little play' });
            }
          } else { aimHud?.remove(); aimHud = null; finish(); return; }
          if (hammer) hammer.pivot.visible = false;
        }
        motes?.advance(dt);
      },
      autoplay(skill) { bot = createHiltBot(p.rng, skill, cfg); },
      dispose() {
        offs.forEach((f) => f()); offs = [];
        panel?.remove(); wrapHud?.remove(); aimHud?.remove(); gauge?.hide(); call?.remove(); kit.hint(null);
        if (ctx.hands?.left?.container) ctx.hands.left.container.visible = true;
        bh?.dispose(); motes?.dispose();
        if (hammer) { hammer.pivot.removeFromParent(); hammer.body.traverse((o) => o.isMesh && o.geometry.dispose()); }
        if (hm) { hm.strip(null); if (!finished) { hm.dispose(); } }
        if (bot) input.setAxis?.(0, 0);
      },
      // dev shot: parts assembled, the wrap about half done, tension in the green
      _pose({ turns = 4.5, skill = 0.95 } = {}) {
        const b = createHiltBot(p.rng, skill, cfg);
        const want = b.choice;
        for (const k of HILT_KINDS) sel[k] = Math.max(0, avail(k).indexOf(want[k]));
        hm.setParts(pickNow());
        panel?.remove(); panel = null;
        for (const k of HILT_KINDS) hm.slide(k, 1);
        startWrap();
        kit.camMove.snap();
        const dt = 1 / 60;
        while (sim.angle < turns * 2 * Math.PI && !sim.done) sim.step(dt, b.omega(dt) * 2 * Math.PI * dt);
        hm.setWrap(sim.turns, sim.angle, sim.tension);
        gauge.set(sim.tension); gauge.setState('live'); gauge.setLabel('Tension');
        wrapHud.querySelector('.pie').style.setProperty('--p', (((sim.angle / (2 * Math.PI)) % 1) * 360).toFixed(1));
        wrapHud.querySelector('b').textContent = `${sim.turns.length}/${cfg.turns}`;
        wrapHud.querySelector('.dots').innerHTML = Array.from({ length: cfg.turns }, (_, i) => `<em class="${sim.turns[i]?.kind || ''}"></em>`).join('');
        placeWrapHands(0);
        kit.popup('perfect', { at: { x: 0.5, y: 0.32 }, text: 'Even' });
      },
      _wrapView() { return wrapView(hm.gripWorld(0.5)); },
    };

    // the bot browses the trays like a person: a few steps per tray, then ASSEMBLE
    function queueBotPick() {
      bot._queued = true;
      let t = beat.now() + 0.6;
      for (let r = 0; r < 3; r++) {
        const k = HILT_KINDS[r], list = avail(k), target = list.indexOf(bot.choice[k]);
        // look at one other part first (a person compares), then settle
        const moves = [];
        let j = sel[k];
        const walk = (to) => { while (j !== to) { const nx = (j + 1) % list.length; j = nx; if (!list[j].locked) moves.push(1); } };
        const peek = list.findIndex((x, i) => i !== target && !x.locked);
        if (peek >= 0 && bot.skill < 0.97) walk(peek);
        walk(target);
        for (const m of moves) { input.inject('step', { at: t, dir: [m, 0] }); t += bot.browseT; }
        t += bot.browseT * 0.6;
        input.inject('primary', { at: t }); input.inject('primaryUp', { at: t + 0.06 }); t += bot.browseT;
      }
      t += 0.6 + (1 - bot.skill) * 1.5;
      input.inject('primary', { at: t }); input.inject('primaryUp', { at: t + 0.06 });
      botQ.push(1);
    }
  },
  simulate(params, skill) {
    const r = simulateHilt(params, skill);
    if (params.workpiece) params.workpiece.hilt = { guard: r.pick.guard.id, grip: r.pick.grip.id, pommel: r.pick.pommel.id, weight: Math.round(r.puzzle.weight), bp: +r.puzzle.bp.toFixed(2), cost: r.puzzle.cost, wrap: { q: r.wrap, turns: [] }, peen: [] };
    return { score: r.score, judgements: r.judgements, flaws: [], stats: r.stats, extra: { notes: r.notes, duration: r.duration } };
  },
};

let cssDone = false;
function css() {
  if (cssDone) return; cssDone = true;
  const s = document.createElement('style'); s.id = 'mg-hilt-css';
  s.textContent = `
.mg-hilt { position: absolute; right: 3%; top: 8%; width: calc(var(--hs-u) * 34); padding: calc(var(--hs-u) * 1.6) calc(var(--hs-u) * 2) calc(var(--hs-u) * 1.4);
  color: var(--hs-ink); filter: drop-shadow(0 calc(var(--hs-u) * 0.5) calc(var(--hs-u) * 1) rgba(0,0,0,0.7)); pointer-events: none; }
.mg-hilt .ttl { text-align: center; font-size: calc(var(--hs-u) * 1.9); font-variant: small-caps; letter-spacing: 0.12em; font-weight: 700; color: #2a1405; }
.mg-hilt .dg { width: 100%; height: auto; display: block; margin: calc(var(--hs-u) * 0.4) 0; }
.mg-hilt .dg .t { font-size: 10px; fill: #5a3510; font-variant: small-caps; letter-spacing: 0.08em; font-family: var(--hs-font); }
.mg-hilt .dg .t.g { fill: #3a7a10; }
.mg-hilt .ro { display: flex; flex-direction: column; gap: calc(var(--hs-u) * 0.15); font-size: calc(var(--hs-u) * 1.05); }
.mg-hilt .ro > div { display: grid; grid-template-columns: calc(var(--hs-u) * 1.6) calc(var(--hs-u) * 5.5) calc(var(--hs-u) * 5.5) 1fr; align-items: center; gap: calc(var(--hs-u) * 0.4); padding: calc(var(--hs-u) * 0.15) calc(var(--hs-u) * 0.4); border-radius: calc(var(--hs-u) * 0.3); }
.mg-hilt .ro > div::before { content: ''; grid-column: 1; grid-row: 1; width: calc(var(--hs-u) * 0.9); height: calc(var(--hs-u) * 0.9); border-radius: 50%; justify-self: center; }
.mg-hilt .ro > div.ok::before { background: #4a9a20; box-shadow: 0 0 6px #7ad040; } .mg-hilt .ro > div.bad::before { background: #b04018; }
.mg-hilt .ro img { display: none; }
.mg-hilt .ro span { color: #5a3510; } .mg-hilt .ro b { color: #2a1405; font-size: 1.1em; } .mg-hilt .ro small { color: #6a4a28; font-style: italic; font-size: 0.85em; }
.mg-hilt .ro .bad b { color: #9a2a10; }
.mg-hilt .trays { margin-top: calc(var(--hs-u) * 0.7); display: flex; flex-direction: column; gap: calc(var(--hs-u) * 0.45); }
.mg-hilt .tray { display: flex; gap: calc(var(--hs-u) * 0.4); align-items: stretch; padding: calc(var(--hs-u) * 0.3); border-radius: calc(var(--hs-u) * 0.4); border: 1px solid transparent; }
.mg-hilt .tray.on { border-color: #a07a30; background: rgba(160,110,40,0.14); box-shadow: inset 0 0 0 1px rgba(255,230,160,0.4); }
.mg-hilt .tk { width: calc(var(--hs-u) * 5.2); flex: none; font-size: calc(var(--hs-u) * 0.95); font-variant: small-caps; letter-spacing: 0.08em; color: #5a3510; align-self: center; }
.mg-hilt .chip { flex: 1; min-width: 0; padding: calc(var(--hs-u) * 0.25) calc(var(--hs-u) * 0.4); border-radius: calc(var(--hs-u) * 0.3); background: rgba(60,35,15,0.08); border: 1px solid rgba(90,55,20,0.3); display: flex; flex-direction: column; }
.mg-hilt .chip b { font-size: calc(var(--hs-u) * 0.92); color: #2a1405; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mg-hilt .chip span { font-size: calc(var(--hs-u) * 0.8); color: #6a4a28; }
.mg-hilt .chip.sel { background: linear-gradient(180deg, #3a2614, #22160c); border-color: #e0b050; box-shadow: 0 0 calc(var(--hs-u) * 0.6) rgba(255,200,90,0.6); }
.mg-hilt .chip.sel b { color: #fff1c4; } .mg-hilt .chip.sel span { color: #e8c888; }
.mg-hilt .chip.lock { opacity: 0.38; filter: grayscale(1); }
.mg-hilt .asm { margin: calc(var(--hs-u) * 0.8) auto 0; width: 60%; text-align: center; padding: calc(var(--hs-u) * 0.45); border-radius: calc(var(--hs-u) * 0.4); background: #2a1a0c; color: #c9a24a; font-variant: small-caps; letter-spacing: 0.2em; font-size: calc(var(--hs-u) * 1.3); border: 2px solid #6e5118; }
.mg-hilt .asm.ready { color: #fff1c4; border-color: #c9a24a; }
.mg-hilt .asm.on { box-shadow: 0 0 calc(var(--hs-u) * 1) rgba(255,200,90,0.9); border-color: #ffe7a0; animation: th-blink 1s ease-in-out infinite; }
.mg-hilt .wish { margin-top: calc(var(--hs-u) * 0.6); font-size: calc(var(--hs-u) * 0.95); text-align: center; color: #5a3510; }
.mg-wrap { position: absolute; left: 40%; top: 30%; transform: translate(-50%, -50%); display: flex; align-items: center; pointer-events: none; filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.6) rgba(0,0,0,0.8)); }
.mg-wrap .dial { position: relative; width: calc(var(--hs-u) * 6.4); height: calc(var(--hs-u) * 6.4); border-radius: 50%; background: radial-gradient(circle, #2c1d12, #0b0603); z-index: 2;
  box-shadow: 0 0 0 calc(var(--hs-u) * 0.25) #c9a24a, 0 0 0 calc(var(--hs-u) * 0.45) #2a1a0c; }
.mg-wrap .pie { position: absolute; inset: 14%; border-radius: 50%; background: conic-gradient(#ffd56a 0deg, #e0a040 calc(var(--p, 0) * 1deg), rgba(255,200,120,0.08) calc(var(--p, 0) * 1deg)); }
.mg-wrap .dial b { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: calc(var(--hs-u) * 1.3); color: #fff1c4; text-shadow: 0 1px 2px #000, 0 0 6px #000; }
.mg-wrap .pl { margin-left: calc(var(--hs-u) * -0.8); padding: calc(var(--hs-u) * 0.5) calc(var(--hs-u) * 2) calc(var(--hs-u) * 0.5) calc(var(--hs-u) * 1.8); font-size: calc(var(--hs-u) * 2.1); letter-spacing: 0.12em; text-transform: uppercase; display: flex; gap: calc(var(--hs-u) * 1); align-items: center; }
.mg-wrap .dots { display: flex; gap: calc(var(--hs-u) * 0.35); }
.mg-wrap .dots em { width: calc(var(--hs-u) * 0.6); height: calc(var(--hs-u) * 0.6); border-radius: 50%; background: #5a4020; display: block; }
.mg-wrap .dots em.perfect { background: #ffe7a0; box-shadow: 0 0 6px #ffc040; } .mg-wrap .dots em.good { background: #c9a24a; } .mg-wrap .dots em.miss { background: #9a3010; }
.mg-aim { position: absolute; left: 50%; bottom: calc(var(--hs-u) * 6); width: calc(var(--hs-u) * 30); transform: translateX(-50%); pointer-events: none; display: flex; flex-direction: column; align-items: center; gap: calc(var(--hs-u) * 0.6); }
.mg-aim .ttl { font-size: calc(var(--hs-u) * 1.4); text-transform: uppercase; letter-spacing: 0.1em; }
.mg-aim .bar { position: relative; width: 100%; height: calc(var(--hs-u) * 1.6); border-radius: 999px; background: #120804; box-shadow: 0 0 0 2px #c9a24a, 0 0 0 4px #2a1a0c; }
.mg-aim .z { position: absolute; left: ${50 - 50 * PEEN.good / 1.2}%; width: ${100 * PEEN.good / 1.2}%; top: 0; bottom: 0; background: rgba(224,160,64,0.55); border-radius: 999px; }
.mg-aim .zz { position: absolute; left: ${50 - 50 * PEEN.perfect / 1.2}%; width: ${100 * PEEN.perfect / 1.2}%; top: -15%; bottom: -15%; background: #7ee04a; border-radius: 999px; box-shadow: 0 0 8px #b0ff70; }
.mg-aim .m { position: absolute; top: 50%; width: calc(var(--hs-u) * 1.4); height: calc(var(--hs-u) * 2.4); margin: calc(var(--hs-u) * -1.2) 0 0 calc(var(--hs-u) * -0.7); border-radius: calc(var(--hs-u) * 0.3); background: linear-gradient(180deg, #fff1c4, #c9a24a); box-shadow: 0 0 0 2px #3a2410, 0 0 8px #ffd56a; }
.mg-aim .pips { display: flex; gap: calc(var(--hs-u) * 0.6); }
.mg-aim .pips em { width: calc(var(--hs-u) * 1.1); height: calc(var(--hs-u) * 1.1); border-radius: 50%; background: #2a1a0c; box-shadow: 0 0 0 2px #6e5118; display: block; }
.mg-aim .pips em.perfect { background: #ffe7a0; box-shadow: 0 0 0 2px #fff1c4, 0 0 8px #ffc040; } .mg-aim .pips em.good { background: #c9a24a; } .mg-aim .pips em.miss { background: #9a3010; }`;
  document.head.appendChild(s);
}

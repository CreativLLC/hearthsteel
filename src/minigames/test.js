// Step 12 "Hand over and test" at the yard dummy. A client stand-in (Phase 6 brings the real
// character) holds the finished weapon. A needle sweeps the bar; primary calls the cut when it
// crosses the gold band. The swing hits the dummy (dummy.hit), an element burst and a damage number
// pop, the client reacts, then the pay screen shows the price breakdown (ui view `pay`).
// params.verdict = scoring.evaluate(...) from the flow; params.client = CLIENTS entry.
import * as THREE from 'three';
import { ELEMENTS, WEAPONS, STATS } from '../game/data/index.js';
import { state } from '../game/state.js';
import { buildFinishedWeapon } from '../weapons/finished.js';
import { stage, YARD_RIM, COUNTER_RIM } from '../characters/stage.js';
import { packReady, spawnClient, setRimDirs } from '../characters/index.js';
import { strikeTime } from '../characters/character.js';
import { say, pickLine } from '../characters/dialogue.js';
import { testImpact } from '../weapons/impact.js';
import { createTrail } from '../weapons/vfx.js';
import { lessonAt as LA } from './kit/lesson.js';

// the client's swing per weapon type: clip, stand-off from the dummy (m), ready idle
export const SWING = {
  dagger: { clip: '1H_Melee_Attack_Slice_Diagonal', dist: 0.95, idle: 'Idle' },
  longsword: { clip: '2H_Melee_Attack_Slice', dist: 1.3, idle: '2H_Melee_Idle' },
  axe: { clip: '2H_Melee_Attack_Chop', dist: 1.1, idle: '2H_Melee_Idle' },
  spear: { clip: '2H_Melee_Attack_Stab', dist: 1.55, idle: '2H_Melee_Idle' },
};
const REACT = { great: 'delighted', good: 'impressed', meh: 'disappointed', bad: 'disappointed' };

// where the client stands for the test cut: in front of the dummy, a little to the left of the camera line
// look B: the client stands on the +z side of the dummy (a little toward the forge) and the camera looks across
// the swing from the far side of the yard (yardView), so client, arc, dummy and burst read with the open forge
// door glowing between them, like docs/ref/11-testcut.png. camPos is kept for the API, no longer used.
export const YARD_SIDE = new THREE.Vector3(-0.33, 0, 0.944).normalize(); // dummy -> client
export function yardPose(dummyC, camPos, weapon) {
  const d = (SWING[weapon]?.dist ?? 1.1) * 0.83;
  const pos = new THREE.Vector3(dummyC.x, 0, dummyC.z).addScaledVector(YARD_SIDE, d);
  return { pos, yaw: Math.atan2(dummyC.x - pos.x, dummyC.z - pos.z) };
}
export function yardView(dummyC) {
  const C = new THREE.Vector3(dummyC.x, 0, dummyC.z).addScaledVector(YARD_SIDE, 1.08);
  const M = C.clone().add(new THREE.Vector3(dummyC.x, 0, dummyC.z)).multiplyScalar(0.5);
  const side = new THREE.Vector3(YARD_SIDE.z, 0, -YARD_SIDE.x); // across the swing, away from the forge
  const pos = M.clone().addScaledVector(side, 3.2).addScaledVector(YARD_SIDE, 0.15);
  return { pos: [pos.x, 1.4, pos.z], target: [M.x, 1.02, M.z], fov: 44 };
}

const OMEGA = 2.6; // needle angular speed (rad/s): one sweep ~1.2 s

function reactionOf(v) {
  const gi = ['crude', 'common', 'fine', 'superior', 'masterwork', 'legendary'].indexOf(v.grade.id);
  if (gi >= 4 && v.wishMet) return 'great';
  if (v.wishMet || gi >= 3) return 'good';
  if (gi >= 1) return 'meh';
  return 'bad';
}

export default {
  id: 'test', step: 'test', station: 'test-dummy', title: 'Hand Over and Test',
  keys: [{ kind: 'primary', label: 'Call the cut' }],
  lesson: { tail: 0.25, stops: [
    { on: 'primary', need: 'primary', pic: 'click', text: 'Click when the swing crosses the mark', at: LA.anchor('chest') },
  ] },
  create(ctx) {
    const { kit, input, beat, scene, camera, ui } = ctx;
    let auto = false, p, t0, judge, called = null, phase = 'aim', timer = 0, offs = [], payShown = false;
    let fw = null, fig, arm, hand, burst, dmgEl, labelEl, sayEl, damage = 0, result = null, trail = null, trailT = 0;
    const tG = new THREE.Vector3(), tT = new THREE.Vector3();
    const dummy = () => p.station;
    const center = () => { const a = dummy().anchors.chest; return new THREE.Vector3(a[0], a[1], a[2]); };
    const needle = (t) => 0.5 + 0.5 * Math.sin(OMEGA * (t - t0) - Math.PI / 2);
    const nearestCross = (t) => { const k = Math.round((OMEGA * (t - t0) - Math.PI / 2) / Math.PI); return t0 + (Math.PI / 2 + k * Math.PI) / OMEGA; };
    const halfBand = () => 0.5 * OMEGA * (p.knobs.windowMs / 1000) * 0.5;

    function buildStandIn() {
      const C = center(), D = new THREE.Vector3(...camera.position.toArray());
      const f = new THREE.Vector3(C.x - D.x, 0, C.z - D.z).normalize();
      const left = new THREE.Vector3(f.z, 0, -f.x);
      const pos = new THREE.Vector3(C.x, 0, C.z).addScaledVector(f, -1.05).addScaledVector(left, 0.5);
      fig = new THREE.Group(); fig.name = 'client-standin';
      const cloak = new THREE.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.9 });
      const fur = new THREE.MeshStandardMaterial({ color: 0x8a7a66, roughness: 1 });
      const skin = new THREE.MeshStandardMaterial({ color: 0xb08068, roughness: 0.7 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.3, 1.3, 14), cloak); body.position.y = 0.65;
      const coll = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.07, 8, 16), fur); coll.rotation.x = Math.PI / 2; coll.position.y = 1.32;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), skin); head.position.y = 1.5;
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), cloak); hood.position.y = 1.52; hood.rotation.x = -0.3;
      arm = new THREE.Group(); arm.position.set(0.2, 1.3, 0);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.5, 10), cloak); sleeve.position.y = -0.25;
      hand = new THREE.Group(); hand.position.y = -0.5;
      arm.add(sleeve, hand);
      for (const m of [body, coll, head, hood, sleeve]) { m.castShadow = true; m.receiveShadow = true; }
      fig.add(body, coll, head, hood, arm);
      fig.position.copy(pos);
      fig.lookAt(C.x, 0, C.z); // +Z faces the dummy
      scene.add(fig);
      // weapon in the hand: blade along hand -Y... lay it pointing forward-up
      const gw = p.workpiece;
      gw.held = true; gw.temp = 20;
      if (gw.visual) {
        gw.place('hidden');
        // the finished weapon (src/weapons/), its grip anchor in the client's hand, blade along grip +x
        fw = gw.finished || buildFinishedWeapon(gw);
        gw.finished = fw;
        const grip = new THREE.Group(); grip.rotation.set(0, -Math.PI / 2, Math.PI / 2 - 0.25); hand.add(grip);
        fw.object.rotation.set(0, 0, -Math.PI / 2);
        const g = fw.anchors.grip;
        fw.object.position.set(-g.y, g.x, -g.z);
        grip.add(fw.object);
        fw.setRuneGlow(1); fw.setElementFx(1);
        gw.loc = 'client';
      }
      setArm(-1);
    }
    // swing pose: s -1 = raised wind-up, 0 = ready, 1 = follow-through
    function setArm(s) { if (arm) arm.rotation.set(-1.2 + 0.9 * s, 0, 0.5 - 0.9 * Math.max(0, s)); }

    // the real client (src/characters): takes the finished weapon in the right hand and stands at the dummy
    let actor = null, swingAct = null, hitT = 0, reactKind = null;
    function buildActor() {
      const C = center();
      const pose = yardPose(C, camera.position, p.weapon);
      actor = stage.counter && stage.counter.id === p.order.clientId ? stage.counter : null;
      if (!actor) { actor = spawnClient(p.order.clientId, {}); stage.counter = actor; actor.order = p.order; }
      actor._inYard = true; actor._walking = false;
      actor.root.position.copy(pose.pos); actor.root.rotation.y = pose.yaw;
      setRimDirs(YARD_RIM.warm, YARD_RIM.cold);
      fig = actor.root;
      actor.play(SWING[p.weapon]?.idle || 'Idle', { fade: 0.2 });
      actor.lookAt(new THREE.Vector3(C.x, C.y + 0.25, C.z));
      const gw = p.workpiece;
      gw.held = true; gw.temp = 20;
      if (gw.visual) {
        gw.place('hidden');
        fw = gw.finished || buildFinishedWeapon(gw);
        gw.finished = fw;
        fw.object.rotation.set(0, 0, 0);
        actor.hold(fw.object, p.weapon, fw.anchors.grip);
        fw.setRuneGlow(1); fw.setElementFx(1);
        gw.loc = 'client';
      }
    }
    function actorSwing() {
      const sw = SWING[p.weapon] || SWING.longsword;
      swingAct = actor.play(sw.clip, { fade: 0.12, loop: false });
      hitT = strikeTime(sw.clip);
    }
    function actorReact() {
      reactKind = reactionOf(p.verdict);
      const kind = REACT[reactKind];
      const line = pickLine(p.order.clientId, kind, p.order.seed) || p.client?.reactions?.[reactKind] || '';
      p._line = line;
      const tip = new THREE.Vector3();
      if (kind === 'delighted') { actor.play('Cheer', { fade: 0.25, loop: false }); actor.hop(); actor.setMood('none'); }
      else if (kind === 'impressed') {
        actor.play('Idle', { fade: 0.35 }); actor.setMood('nod');
        if (fw) { fw.object.localToWorld(tip.copy(fw.anchors.tip).multiplyScalar(0.6)); actor.lookAt(tip); }
      } else { actor.play('Hit_B', { fade: 0.2, loop: false }); actor.setMood('shake'); setTimeout(() => actor?.setMood('slump'), 900); }
      say(p.order.clientId, line, { actor, block: false, ms: 2400 });
    }

    function impact() {
      const v = p.verdict, el = p.order.element ? ELEMENTS[p.order.element] : null;
      const elemP = v.stats.element ?? 0;
      damage = Math.round((40 + 260 * v.overall) * (0.8 + 0.4 * (result?.score ?? 0.5)) * (1 + 0.5 * elemP) * (p.weapon === 'dagger' ? 0.8 : 1));
      const C = center();
      const dx = C.x - fig.position.x, dz = C.z - fig.position.z;
      dummy().hit?.(0.4 + 0.6 * v.overall, dx, dz);
      // Phase 5 B: element impact (weapons/impact.js), hit-stop + camera kick scaled by the work
      const power = Math.max(0, Math.min(1, v.overall * (0.65 + 0.35 * (result?.score ?? 0.5))));
      const weak = power < 0.35;
      fw?.setRuneGlow(weak ? 1.5 : 3); fw?.fx?.burst(weak ? 0.4 : 1.5);
      const dir = new THREE.Vector3(dx, 0, dz).normalize();
      burst = testImpact({ scene, camera, dummy: scene.getObjectByName('test-dummy'), point: C.clone().addScaledVector(dir, -0.12), dir,
        element: elemP > 0.15 ? el?.id : null, power, damage, seed: p.seed || 7 });
      kit.hitstop(weak ? 0.03 : 0.05 + 0.08 * power);
      kit.shake(weak ? 0.15 : 0.25 + 0.45 * power, 0.22 + 0.15 * power);
      kit.sfx('test-hit', { element: weak ? undefined : el?.id, damage, intensity: weak ? 0.45 : 0.8 + 0.3 * power, pitch: weak ? 0.75 : 1 });
    }

    function showPay() {
      const v = p.verdict, c = p.client;
      payShown = true;
      ui.set({ pay: {
        client: c?.name ?? p.order.client.name, role: c?.role ?? '', weapon: WEAPONS[p.weapon].label, element: p.order.element,
        grade: { label: v.grade.label, letter: v.grade.letter, color: v.grade.color, capped: v.grade.capped }, overall: v.overall,
        stats: Object.fromEntries(STATS.map((s) => [s, v.stats[s]])), wish: { text: p.order.wish.text, met: v.wishMet },
        price: v.price, stars: v.stars, damage, reaction: p._line || c?.reactions?.[reactionOf(v)] || '', goldBefore: state.gold,
      } });
      kit.hint(`${input.prompt('primary')} take the payment`);
    }

    return {
      start(params) {
        p = params;
        t0 = beat.now() + 0.3;
        judge = kit.createJudge({ windowMs: p.knobs.windowMs, combo: false });
        if (packReady()) buildActor(); else buildStandIn();
        offs.push(input.on('primary', ({ t }) => {
          if (phase === 'aim' && called == null) { called = t; const k = judge.hit(t - nearestCross(t), t); result = { score: k === 'perfect' ? 1 : k === 'good' ? 0.7 : 0.35 }; phase = 'swing'; timer = 0; }
          else if (phase === 'pay' && timer > 0.4) { phase = 'end'; }
        }));
        kit.hint(`${input.prompt('primary')} call the cut on the gold band`);
        this._css();
      },
      update(dt) {
        timer += dt;
        const now = beat.now();
        if (phase === 'aim') {
          const n = needle(now), hb = halfBand();
          kit.band.set({ value: n, marker: n, bands: [{ from: 0.5 - hb, to: 0.5 + hb }] });
          setArm(-1 + 0.06 * Math.sin(now * 3));
          if (timer > 9) { judge.miss(now); result = { score: 0.2 }; phase = 'swing'; timer = 0; }
          return;
        }
        if (phase === 'swing') {
          kit.band.hide();
          if (actor) {
            if (!swingAct) actorSwing();
            if (!burst && swingAct.time >= hitT) impact();
            if (burst && timer > hitT + 0.9) { phase = 'react'; timer = 0; actorReact(); }
          } else {
            const s = Math.min(1, timer / 0.22);
            setArm(-1 + 2 * (s * s));
            if (timer >= 0.22 && !burst) impact();
            if (timer > 1.6) { phase = 'react'; timer = 0; sayEl = kit.el('mg-say hs-plate', `<b>${p.client?.name ?? ''}:</b> <i>${p.client?.reactions?.[reactionOf(p.verdict)] ?? ''}</i>`); }
          }
        }
        if (phase === 'react' && timer > (actor ? 2.8 : 2.2)) { phase = 'pay'; timer = 0; sayEl?.remove(); sayEl = null; showPay(); }
        if (burst) burst.update(dt);
        // slash trail on the weapon during the swing (base -> tip)
        if (fw && phase === 'swing' && fw.object.parent) {
          if (!trail) { trail = createTrail(scene).set({ col: { frost: [0.3, 0.6, 1], fire: [1, 0.45, 0.12], lightning: [0.8, 0.75, 1] }[p.order.element] || [1, 0.9, 0.75], I: 1.4, life: 0.18 }); }
          trailT += dt; fw.object.updateMatrixWorld(true);
          tG.copy(fw.anchors.tip).multiplyScalar(0.3); fw.object.localToWorld(tG); tT.copy(fw.anchors.tip); fw.object.localToWorld(tT);
          trail.push(tG, tT, trailT);
        }
        if (trail) { if (phase !== 'swing') trailT += dt; trail.update(trailT); }
        if (phase === 'pay' && auto && timer > 1.4) phase = 'end';
        if (phase === 'end') {
          return { score: result?.score ?? 0, judgements: judge.judgements.map(({ t, kind }) => ({ t, kind })), flaws: [], stats: {}, extra: { damage } };
        }
      },
      autoplay(skill) {
        const bot = kit.createBot(p.rng, skill);
        const k = 2 + Math.floor(p.rng() * 2);
        const cross = t0 + (Math.PI / 2 + k * Math.PI) / OMEGA;
        input.inject('primary', { at: cross + bot.errMs() / 1000 }); input.inject('primaryUp', { at: cross + 0.1 });
        auto = true; // takes the payment after the pay screen has been up a moment
      },
      dispose() {
        offs.forEach((f) => f());
        judge?.dispose(); kit.band.hide(); kit.hint(null);
        if (payShown) ui.set({ pay: null });
        for (const e of [dmgEl, labelEl, sayEl]) e?.remove();
        burst?.dispose?.(); trail?.dispose();
        fw?.object.removeFromParent();
        if (actor) {
          actor.hold(null); actor.setMood('none'); actor.lookAt(null);
          if (!payShown) { // left before the end: the client goes back to the counter
            actor._inYard = false; const sp = stage.spot(); actor.root.position.set(sp[0], 0, sp[1]); stage.faceSmith(actor); actor.play(actor.look.idle || 'Idle'); setRimDirs(COUNTER_RIM.warm, COUNTER_RIM.cold);
          } else actor.play('Idle', { fade: 0.3 });
        } else if (fig) { fig.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); fig.removeFromParent(); }
        if (p) { p.workpiece.held = false; }
      },
      _css() {
        if (document.getElementById('mg-test-css')) return;
        const st = document.createElement('style'); st.id = 'mg-test-css';
        st.textContent = `
.mg-dmg { font-size: calc(var(--hs-u) * 4.4); letter-spacing: 0.04em; text-shadow: 0 0 calc(var(--hs-u) * 1) currentColor, 0 3px 0 #0a1020; animation: mg-punch 0.6s cubic-bezier(.2,1.6,.4,1) both; }
.mg-strike-label { position: absolute; left: 50%; top: 56%; transform: translate(-50%, -50%); display: flex; align-items: center; animation: mg-in 0.3s ease-out;
  filter: drop-shadow(0 calc(var(--hs-u) * 0.3) calc(var(--hs-u) * 0.6) rgba(0,0,0,0.7)); }
.mg-strike-label img { width: calc(var(--hs-u) * 5.6); height: calc(var(--hs-u) * 5.6); padding: calc(var(--hs-u) * 1); z-index: 2;
  background: url(${kit.uiUrl('medallion.png')}) center / contain no-repeat; }
.mg-strike-label span { margin-left: calc(var(--hs-u) * -1.2); padding: calc(var(--hs-u) * 0.5) calc(var(--hs-u) * 2.4) calc(var(--hs-u) * 0.5) calc(var(--hs-u) * 2.2);
  border-style: solid; border-width: calc(var(--hs-u) * 0.42) calc(var(--hs-u) * 1.7); border-image: url(${kit.uiUrl('banner_label.png')}) 16 64 16 64 fill / auto stretch;
  font-size: calc(var(--hs-u) * 1.9); font-variant: small-caps; letter-spacing: 0.06em; color: #f6e6c0; text-shadow: 0 1px 0 #000; }
.mg-say { position: absolute; left: 50%; bottom: 14%; transform: translateX(-50%); max-width: 60%; white-space: normal; font-size: calc(var(--hs-u) * 1.35);
  padding: calc(var(--hs-u) * 0.9) calc(var(--hs-u) * 2.4); font-variant: normal; letter-spacing: 0.01em; line-height: 1.4; clip-path: none; border-radius: 4px; }
.mg-say b { color: var(--hs-brass-hi); font-variant: small-caps; margin-right: 0.3em; } .mg-say i { color: var(--hs-text); }`;
        document.head.appendChild(st);
      },
    };
  },
};

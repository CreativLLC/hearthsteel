// Anvil work scene: the hot workpiece on the anvil face, tongs in the left glove on the tang, the
// hammer with its strike keyframes, spark colliders, and the impact hook (each hands.strike()
// flashes + dents the steel and bursts sparks). Used by ?shot=anvil / anvil-idle and by the anvil
// minigames: const w = setupAnvilWork(ctx, { hitU }); w.hands.strikeAt(beatTime, q); w.dispose().
import * as THREE from 'three';
import { stations } from '../../world/stations/index.js';
import { createWorkpiece } from '../../workpiece/workpiece.js';
import { getHands, hammerPoseFromFace, tongsPoseFromJaw } from './index.js';
import { getSparks } from '../../world/fx/sparks.js';
import { camera } from '../../core/renderer.js';
import { ui } from '../../ui/ui.js';

export function anvilAnchors() {
  const a = stations.get('anvil')?.anchors || {};
  return {
    face: new THREE.Vector3(...(a.face || [0.354, 0.865, -0.1])),
    top: a.faceTop ?? 0.865,
    span: a.faceSpan || [0.07, 0.62],
    halfZ: 0.087,
  };
}

// Heat profile (C) of a blade mid-forging, struck at hitU. Exported so other anvil steps can reuse it.
// sparks + flash burst from the visible near edge of the contact patch, in front of the head
const SPARK_OFF = new THREE.Vector3(0, 0, 0.016);

export function forgingHeat(u, hitU = 0.36) {
  const d = u - hitU;
  const broad = 430 * Math.exp(-Math.pow(d / (d < 0 ? 0.2 : 0.36), 2));      // where it sat in the fire
  const core = 260 * Math.exp(-Math.pow(d / 0.06, 2));                      // the strike zone (~8 cm)
  const t = Math.min(1, Math.max(0, (u - 0.03) / 0.17)), tang = 230 * (1 - t * t * (3 - 2 * t));
  return 690 + broad + core - tang - 60 * Math.max(0, u - 0.85) / 0.15;
}

export function setupAnvilWork(ctx, { phase = null, sparks = true, hud = true, seed = 11, hitU = 0.36 } = {}) {
  const A = anvilAnchors();
  const wp = createWorkpiece({
    scene: ctx.scene,
    shape: { type: 'longsword', drawOut: 1, point: 1, bevel: 0.95, fuller: 0, guard: 0, straightness: 0.99, symmetry: 0.97, marks: 0.55, seed: 3 },
    // a realistic forging heat: the zone that sat deepest in the fire and is being struck is yellow
    // (~1150-1350 C), mid blade orange, cooling to cherry at the tip; the tang in the tongs (the jaws
    // sink heat, it sat at the edge of the fire) falls to a dark black-red
    heat: (u) => forgingHeat(u, hitU),
  });
  // blade lies along the face, tip to the right, tang end off the horn side toward the tongs
  const centre = A.face.clone().add(new THREE.Vector3(0.0, 0, 0.012));
  wp.attachTo({ pos: centre.toArray(), yaw: 0.14 }, { u: 0.27 });
  const hit = wp.pointAt(hitU);

  const hands = getHands({ scene: ctx.scene, camera });
  hands.visible = true; hands.right.container.visible = true; // carry.init() starts them hidden
  hands.setGrip('right', 'hammer').setGrip('left', 'tongs');
  hands.snapGrips();
  // forearms: the right one runs out to the right edge (bracer on show), the left one down-left
  hands.right.dev = 0.72; hands.right.flex = -0.12; hands.right.roll = 0.9;
  // left: back of the fist and the gauntlet cuff toward the camera, forearm out to the lower left
  hands.left.dev = 0.9; hands.left.flex = 0.3; hands.left.roll = -0.05; hands.left.gripShift = 0.08;
  if (import.meta.env.DEV && ctx.tune) Object.assign(hands.left, ctx.tune);
  // tongs: jaws on the tang end, reins coming from the lower left
  const jaw = wp.pointAt(0.045); jaw.y -= 0.004;
  const tp = tongsPoseFromJaw(jaw, ctx.tdir ? new THREE.Vector3(...ctx.tdir) : new THREE.Vector3(0.08, -0.36, -0.93), new THREE.Vector3(0, -1, 0));
  hands.setToolPose('tongs', tp.pos, tp.q);
  // hammer keyframes (world)
  const handle = new THREE.Vector3(-0.64, -0.36, -0.68);
  // the face lands a few cm beyond the blade's centre line (away from the eye), so the white-hot
  // contact patch and its flash stay in view in front of the head
  const hf = hit.clone().add(new THREE.Vector3(0.006, 0, -0.03));
  const impact = hammerPoseFromFace(hf, handle, new THREE.Vector3(0.06, -0.97, 0.2));
  const recoil = hammerPoseFromFace(hf.clone().add(new THREE.Vector3(0.01, 0.05, 0.01)), handle, new THREE.Vector3(0.0, -1, 0.05));
  const rest = hammerPoseFromFace(hf.clone().add(new THREE.Vector3(0.04, 0.12, 0.0)), new THREE.Vector3(-0.66, -0.2, -0.72), new THREE.Vector3(0.08, -0.9, 0.42));
  const top = hammerPoseFromFace(hf.clone().add(new THREE.Vector3(0.05, 0.3, 0.05)), new THREE.Vector3(-0.6, 0.3, -0.74), new THREE.Vector3(0.1, -0.45, 0.89));
  hands.setStrikeKeys({ rest, top, impact, recoil });
  if (phase != null) hands.poseStrike(phase);
  else hands.strikeState.active = false;
  hands.snap();
  hands.update(0, 0); hands.aimBuckle('right'); hands.aimBuckle('left', Math.PI * 0.85);   // left buckle round the far side

  const sp = getSparks(ctx.scene);
  sp.setColliders([
    { y: A.top, x: [A.span[0], A.span[1]], z: [A.face.z - A.halfZ, A.face.z + A.halfZ], bounce: 0.32 },
    { y: 0.0, x: [-10, 10], z: [-10, 10], bounce: 0.25 },
  ]);
  // every impact: flash + dent on the steel, spark burst scaled by quality and heat
  let n = 0;
  const offImpact = hands.onImpact(({ quality }) => {
    const p = wp.strikeAt(hitU, quality).add(SPARK_OFF);
    const heat = Math.min(1, Math.max(0, (wp.heatAt(hitU) - 650) / 500));
    sp.burst(p, { quality, heat, seed: seed + ++n });
  });
  if (sparks) {
    // the previous blow's embers are still skittering over the face, then this impact
    sp.burst(hit.clone().add(SPARK_OFF), { quality: 0.8, heat: 0.9, seed: seed + 97, flash: 0 });
    sp.advance(0.42);
    wp.strikeAt(hitU, 1);
    sp.burst(hit.clone().add(SPARK_OFF), { quality: 1, heat: 0.95, seed });
    sp.advance(0.06, { keepFlash: true });   // sparks already in the air, flash still on
  }
  // ?inspect=x,y,z,tx,ty,tz,fov : freeze the hands where they are and look from elsewhere (model checks)
  if (ctx.inspect) {
    hands.update(0, 7.3); hands.noFollow = true;
    const v = ctx.inspect;   // in rig (camera) space
    const r = hands.root; r.updateMatrixWorld(true);
    const p = r.localToWorld(new THREE.Vector3(v[0], v[1], v[2])), t = r.localToWorld(new THREE.Vector3(v[3], v[4], v[5]));
    camera.position.copy(p); camera.up.set(0, 1, 0); camera.lookAt(t); camera.fov = v[6] || 40; camera.updateProjectionMatrix();
    if (ctx.inspectLit) {
      ctx.scene.add(new THREE.HemisphereLight(0xfff0e0, 0x403020, 1.5));
      const d = new THREE.DirectionalLight(0xffffff, 3); d.position.copy(p).add(new THREE.Vector3(0.5, 1, 0.3)); d.target.position.copy(t); ctx.scene.add(d, d.target);
    }
  }
  if (hud) ui.set({ strike: { progress: 0.72, label: 'Strike' }, heat: { value: 0.87 } });
  return { wp, hands, sparks: sp, hit, dispose() { offImpact(); wp.dispose(); hands.visible = false; hands.left.gripShift = 0; } };
}

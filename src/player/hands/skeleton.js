// Hand + forearm skeleton (right-hand space; the left arm is the same rig under a z-mirror).
// Arm space: forearm bone at the elbow, +X along the forearm to the wrist (FOREARM_LEN).
// Hand space: wrist at origin, +X toward the fingers, +Y back of the hand, -Y palm, thumb at -Z.
// Joints bend with rotation about local Z (negative = curl toward the palm).
import * as THREE from 'three';

export const FOREARM_LEN = 0.27;
export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];

// Gloved proportions (a big working hand in thick leather), meters.
export const HAND = {
  knuckle: {
    index: [0.088, 0.004, -0.0305], middle: [0.093, 0.0055, -0.0102],
    ring: [0.089, 0.004, 0.0105], pinky: [0.079, 0.0005, 0.0305],
  },
  len: {
    thumb: [0.046, 0.034, 0.030], index: [0.047, 0.029, 0.025], middle: [0.051, 0.032, 0.027],
    ring: [0.048, 0.030, 0.026], pinky: [0.038, 0.024, 0.022],
  },
  rad: {
    thumb: [0.0165, 0.0128, 0.0116], index: [0.0109, 0.0102, 0.0095], middle: [0.0112, 0.0105, 0.0097],
    ring: [0.0108, 0.0101, 0.0094], pinky: [0.0098, 0.0091, 0.0085],
  },
  splay: { index: 0.07, middle: 0.0, ring: -0.07, pinky: -0.16 },
  thumbBase: [0.016, -0.009, -0.026],
};

// Curl 0..1 -> joint angles (MCP, PIP, DIP) in radians.
const CURL = { mcp: 1.5, pip: 1.65, dip: 1.05 };
// Thumb: base orientation (yaw toward -Z, tipped down toward the palm, rolled so it curls across).
const THUMB_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.95, 0.72, -0.42, 'YZX'));
const _q = new THREE.Quaternion(), _e = new THREE.Euler();

// Named grip poses: per-finger curl 0..1, thumb { curl, wrap (across the palm) }, spread.
export const POSES = {
  open: { f: { index: 0.12, middle: 0.16, ring: 0.2, pinky: 0.24 }, thumb: { curl: 0.12, wrap: 0.0 }, spread: 0.6 },
  relaxed: { f: { index: 0.3, middle: 0.36, ring: 0.42, pinky: 0.48 }, thumb: { curl: 0.25, wrap: 0.25 }, spread: 0.2 },
  hammer: { f: { index: 0.68, middle: 0.74, ring: 0.78, pinky: 0.84 }, thumb: { curl: 0.55, wrap: 0.95 }, spread: -0.2 },
  tongs: { f: { index: 0.62, middle: 0.7, ring: 0.76, pinky: 0.82 }, thumb: { curl: 0.5, wrap: 0.75 }, spread: -0.1 },
  flat: { f: { index: -0.04, middle: -0.04, ring: -0.02, pinky: 0.0 }, thumb: { curl: 0.0, wrap: -0.1 }, spread: 0.25 },
  crank: { f: { index: 0.6, middle: 0.66, ring: 0.7, pinky: 0.74 }, thumb: { curl: 0.45, wrap: 0.6 }, spread: 0.0 },
};
export const BIND_POSE = { f: { index: 0.3, middle: 0.3, ring: 0.3, pinky: 0.3 }, thumb: { curl: 0.3, wrap: 0.35 }, spread: 0 };

// Build the bone tree. Returns { root (forearm), hand, bones[], byName, chains }.
export function buildSkeleton() {
  const bones = [], byName = {};
  const mk = (name, parent, pos) => {
    const b = new THREE.Bone(); b.name = name; b.position.set(...pos);
    if (parent) parent.add(b);
    bones.push(b); byName[name] = b; return b;
  };
  const root = mk('forearm', null, [0, 0, 0]);
  const hand = mk('hand', root, [FOREARM_LEN, 0, 0]);
  const chains = {};
  for (const f of FINGERS) {
    const L = HAND.len[f];
    const start = f === 'thumb' ? HAND.thumbBase : HAND.knuckle[f];
    const b0 = mk(`${f}0`, hand, start);
    const b1 = mk(`${f}1`, b0, [L[0], 0, 0]);
    const b2 = mk(`${f}2`, b1, [L[1], 0, 0]);
    const tip = new THREE.Object3D(); tip.name = `${f}Tip`; tip.position.set(L[2], 0, 0); b2.add(tip);
    chains[f] = { bones: [b0, b1, b2], tip };
  }
  return { root, hand, bones, byName, chains };
}

// Apply a pose (blend of POSES values) to the finger bones.
export function applyPose(sk, pose) {
  for (const f of FINGERS) {
    const [b0, b1, b2] = sk.chains[f].bones;
    if (f === 'thumb') {
      const c = pose.thumb.curl, w = pose.thumb.wrap;
      b0.quaternion.copy(THUMB_Q).multiply(_q.setFromEuler(_e.set(w * 0.35, w * 0.32, -w * 0.38 - c * 0.15)));
      b1.quaternion.setFromAxisAngle(Z, -(0.15 + c * 0.75));
      b2.quaternion.setFromAxisAngle(Z, -(0.1 + c * 0.95));
      continue;
    }
    const c = pose.f[f];
    const sp = HAND.splay[f] * (1 + pose.spread * 0.8);
    b0.quaternion.setFromEuler(_e.set(0, sp, -c * CURL.mcp, 'YZX'));
    b1.quaternion.setFromAxisAngle(Z, -Math.max(-0.05, c) * CURL.pip);
    b2.quaternion.setFromAxisAngle(Z, -Math.max(-0.05, c) * CURL.dip);
  }
}
const Z = new THREE.Vector3(0, 0, 1);

export function lerpPose(a, b, t, out = clonePose(a)) {
  for (const f of FINGERS) if (f !== 'thumb') out.f[f] = a.f[f] + (b.f[f] - a.f[f]) * t;
  out.thumb.curl = a.thumb.curl + (b.thumb.curl - a.thumb.curl) * t;
  out.thumb.wrap = a.thumb.wrap + (b.thumb.wrap - a.thumb.wrap) * t;
  out.spread = a.spread + (b.spread - a.spread) * t;
  return out;
}
export function clonePose(p) { return { f: { ...p.f }, thumb: { ...p.thumb }, spread: p.spread }; }

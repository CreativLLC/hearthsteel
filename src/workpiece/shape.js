// Parametric blade blank on a tang. Pure functions of a shape state:
//   { type: 'dagger'|'longsword'|'axe'|'spear', drawOut 0..1, point 0..1, bevel 0..1, fuller 0..1,
//     straightness 0..1, symmetry 0..1, flip 0..1, marks 0..1 (hammer marks; auto if undefined) }
// Local frame: length along +X (x = 0 at the tang end), width along Z, thickness along Y; the
// bottom face lies on y = 0 (it rests flat on the anvil face). drawOut 0 = a raw billet bar.
export const DEFAULT_SHAPE = {
  type: 'longsword', drawOut: 0, point: 0, bevel: 0, fuller: 0, straightness: 1, symmetry: 1, flip: 0, seed: 7,
};

// Full-form targets per type (meters). tang: length + half width/thick; blade: length, half width
// at the shoulder and near the tip, half thickness; widthCurve(s) shapes the edge along the blade.
// Stylized, chunky game proportions (art direction): blades ~1.7x a real blade's width and a bit
// thicker so the hot steel reads as a broad glowing shape from the first-person view.
export const TYPES = {
  dagger: { tang: [0.095, 0.0095, 0.0045], blade: [0.27, 0.034, 0.026, 0.0062], shoulder: 1.12, pointLen: 0.34 },
  longsword: { tang: [0.17, 0.0125, 0.0052], blade: [0.80, 0.05, 0.036, 0.0072], shoulder: 1.1, pointLen: 0.17 },
  // axe: "tang" = the eye block (haft hole runs along z), blade = cheeks + bit; z across = the head's
  // height (beard toward -z, the haft side); the edge is only on the bit (the end at u 1)
  axe: { tang: [0.068, 0.04, 0.021], blade: [0.17, 0.024, 0.09, 0.012], shoulder: 1.0, pointLen: 0.0, axe: true,
    billet: { len: 0.16, hw: 0.026, ht: 0.019 } },
  // spear: "tang" = the round socket, blade = a leaf with a mid-rib
  spear: { tang: [0.115, 0.0155, 0.0155], blade: [0.31, 0.047, 0.0, 0.0085], shoulder: 1.0, pointLen: 0.5, leaf: true,
    billet: { len: 0.2, hw: 0.019, ht: 0.012 } },
};
// Billet: a short square-ish bar the size of a real starting stock.
const BILLET = { len: 0.25, hw: 0.02, ht: 0.0095 };
const billetOf = (T) => T.billet || BILLET;

const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, seed) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i + seed * 13.1), hash(i + 1 + seed * 13.1), u) * 2 - 1; };

// Total length for a state (so callers can place it before building).
export function lengthOf(st) {
  const T = TYPES[st.type] || TYPES.longsword;
  const d = ss(0, 1, st.drawOut);
  return lerp(billetOf(T).len, T.tang[0] + T.blade[0], d);
}
// fuller profile (wandering groove from the fuller minigame): st.fprof = { u0, u1, off[], depth[] }
// (whole-length u range, off in units of the half width, depth 0..1)
function fprofAt(fp, s) {
  if (!fp || s < fp.u0 || s > fp.u1) return null;
  const n = fp.depth.length, f = ((s - fp.u0) / Math.max(1e-4, fp.u1 - fp.u0)) * (n - 1), i = Math.floor(f), k = Math.min(n - 1, i + 1), t = f - i;
  _fp.d = fp.depth[i] + (fp.depth[k] - fp.depth[i]) * t; _fp.o = fp.off[i] + (fp.off[k] - fp.off[i]) * t;
  return _fp;
}
const _fp = { d: 0, o: 0 };

// Section at s (0..1 along the whole length): { hw, ht, oz (centre-line z), asym, fuller, fo (fuller
// centre, c units), rib, round (0 flat .. 1 round section), ed (edge proximity 0..1 for an axe bit),
// xb (bit curve, m), isBlade, u (blade 0..1), x }
export function section(st, s, out = {}) {
  const T = TYPES[st.type] || TYPES.longsword;
  if (T.axe) return axeSection(st, s, T, out);
  if (T.leaf) return spearSection(st, s, T, out);
  const B = BILLET;
  const d = ss(0, 1, st.drawOut);
  const total = lengthOf(st);
  const x = s * total;
  const tangLen = lerp(0.0, T.tang[0], d);
  const isBlade = x >= tangLen;
  const ub = isBlade ? (x - tangLen) / Math.max(1e-4, total - tangLen) : 0; // 0..1 along the blade
  // full-form widths
  let fw, ft;
  if (!isBlade || d < 1e-3 && x < tangLen) {
    const ut = x / Math.max(1e-4, tangLen);
    fw = T.tang[1] * lerp(0.85, 1.05, ut); ft = T.tang[2];
  } else {
    fw = lerp(T.blade[1], T.blade[2], ub); ft = lerp(T.blade[3], T.blade[3] * 0.62, ub);
    // shoulder flare right after the tang (ricasso)
    fw *= 1 + (T.shoulder - 1) * (1 - ss(0, 0.06, ub)) * ss(0, 0.012, ub);
  }
  // blend from the billet bar
  let hw = lerp(B.hw, fw, d), ht = lerp(B.ht, ft, d);
  // tang shoulder transition
  if (isBlade && d > 0) {
    const sh = ss(0, 0.025, x - tangLen);
    const tw = lerp(B.hw, T.tang[1] * 1.05, d), tt = lerp(B.ht, T.tang[2], d);
    hw = lerp(tw, hw, sh); ht = lerp(tt, ht, sh);
  }
  // guard: a rough forged block where the blade meets the tang (shape.guard 0..1, default 0)
  if (st.guard && d > 0.5) {
    const k = ss(-0.024, -0.014, x - tangLen) * (1 - ss(0.006, 0.016, x - tangLen)) * st.guard;
    hw = Math.max(hw, lerp(hw, T.blade[1] * 1.32, k));
    ht = Math.max(ht, lerp(ht, T.blade[3] * 1.9, k));
  }
  // point: taper the last part of the blade (or round the billet end slightly when 0)
  const P = st.point;
  if (isBlade) {
    const pl = Math.max(0.05, lerp(0.06, T.pointLen, d)) * (st.crisp ? 1.5 : 1); // look B: finished blades get a longer, proper point
    const k = ss(1 - pl, 1, ub);
    const prof = 1 - Math.pow(k, lerp(1.0, 1.55, P));
    hw *= lerp(1 - k * 0.25, Math.max(0.0, prof), P);
    ht *= lerp(1, Math.max(0.35, 1 - k * 0.6), P);
  }
  // finished piece (st.crisp): a thin flat blade (stylized width stays, thickness ~0.6)
  if (st.crisp && isBlade) {
    ht *= lerp(1, 0.6, ss(0, 0.04, ub)) * lerp(1, 0.55, ub);   // look B: distal taper (thinner toward the point)
    hw *= lerp(1, 0.72, ss(0.45, 0.9, ub));                    // profile taper over the last half into the point
  }
  out.hw = hw; out.ht = ht; out.isBlade = isBlade; out.u = ub; out.x = x; out.oz = 0; out.crisp = st.crisp ? 1 : 0;
  out.fuller = isBlade ? (st.fuller || 0) * ss(0.02, 0.1, ub) * (1 - ss(0.62, 0.82, ub)) : 0;
  out.fo = 0; out.rib = 0; out.round = 0; out.ed = 0; out.xb = 0;
  const fp = fprofAt(st.fprof, s);
  if (fp && isBlade) { out.fuller = Math.max(out.fuller * 0.35, fp.d * 0.95); out.fo = fp.o; }
  out.bevel = isBlade ? (st.bevel || 0) * ss(0, 0.04, ub) : 0;
  return quality(st, s, out);
}

// straightness: lateral bow + a local kink; symmetry: one edge wider, uneven shoulders
function quality(st, s, out) {
  const crook = 1 - (st.straightness ?? 1);
  const seed = st.seed || 1;
  const ku = 0.35 + 0.3 * hash(seed * 3.7);
  out.oz = (out.oz || 0) + crook * (0.03 * Math.sin(Math.PI * s) + 0.007 * vnoise(s * 7, seed) + 0.018 * Math.sqrt(crook) * ss(ku - 0.03, ku + 0.03, s) * Math.sign(hash(seed) - 0.5 || 1));
  out.asym = (1 - (st.symmetry ?? 1)) * 0.5 * vnoise(s * 4 + 3, seed + 2);
  return out;
}

// Bearded axe head. x from the poll/eye (u 0) to the bit; z = head height (beard toward -z).
function axeSection(st, s, T, out) {
  const B = billetOf(T);
  const d = ss(0, 1, st.drawOut), P = st.point || 0;
  const total = lengthOf(st), x = s * total;
  const eyeL = T.tang[0] * d;
  const isBlade = x >= eyeL;
  const ub = isBlade ? (x - eyeL) / Math.max(1e-4, total - eyeL) : 0;
  let zt, zb, ft;
  if (!isBlade) {
    const ue = x / Math.max(1e-4, eyeL);
    const r = 1 - 0.18 * Math.pow(1 - ss(0, 0.35, ue), 2);     // rounded poll
    zt = T.tang[1] * r; zb = -T.tang[1] * r; ft = T.tang[2] * (0.9 + 0.1 * Math.sin(Math.PI * ue));
  } else {
    const neck = Math.exp(-Math.pow((ub - 0.1) / 0.13, 2));    // narrow neck behind the eye
    zt = lerp(T.tang[1], 0.026, ss(0, 0.12, ub)) + 0.034 * Math.pow(ub, 2.2) * lerp(0.4, 1, P) - 0.005 * neck;
    const beard = (0.158 * Math.pow(ss(0.22, 1, ub), 2.5) + 0.012 * ss(0.3, 0.7, ub)) * lerp(0.35, 1, P);   // hooked: the throat stays high, then the beard drops away at the bit
    zb = -lerp(T.tang[1], 0.024, ss(0, 0.12, ub)) - beard - 0.01 * ub + 0.005 * neck;
    // cheeks: thick behind the eye, thinning toward the bit; the edge only at the end
    ft = lerp(T.blade[3], T.blade[3] * 0.55, ss(0.05, 0.6, ub));
    ft *= 1 - 0.3 * (st.fuller || 0) * Math.exp(-Math.pow((ub - 0.45) / 0.22, 2));   // "fuller" = cheeks drawn thin
    const edgeT = lerp(0.0036, 0.0011, st.bevel || 0);
    // finished (crisp): a straight bit bevel from u 0.64, so the grind line is a hard edge
    ft = st.crisp ? lerp(ft, edgeT, Math.min(1, Math.max(0, (ub - 0.64) / 0.36))) : lerp(ft, edgeT, Math.pow(ss(0.62, 1, ub), 0.9));
    if (eyeL > 0) { const sh = ss(0, 0.03, x - eyeL); zt = lerp(T.tang[1], zt, sh); zb = lerp(-T.tang[1], zb, sh); ft = lerp(T.tang[2], ft, sh); }
  }
  const hw0 = (zt - zb) / 2, oz0 = (zt + zb) / 2;
  out.hw = lerp(B.hw, hw0, d); out.ht = lerp(B.ht, ft, d);
  out.oz = oz0 * d;
  out.isBlade = isBlade; out.u = ub; out.x = x; out.crisp = 0;
  out.fuller = 0; out.fo = 0; out.rib = 0; out.bevel = 0;
  out.round = isBlade ? 0.15 : 0.5 * d;
  // bit: the edge runs across the end; it curves (toe forward, beard swept back toward the haft)
  out.ed = isBlade ? Math.max(0, 1 - 0.58 * (1 - ub) / 0.24) : 0;
  out.xb = isBlade ? d * ss(0.5, 1, ub) : 0;
  return quality(st, s, out);
}

// Leaf spearhead on a round socket, with a raised mid-rib.
function spearSection(st, s, T, out) {
  const B = billetOf(T);
  const d = ss(0, 1, st.drawOut), P = st.point || 0;
  const total = lengthOf(st), x = s * total;
  const sockL = T.tang[0] * d;
  const isBlade = x >= sockL;
  const ub = isBlade ? (x - sockL) / Math.max(1e-4, total - sockL) : 0;
  let hw, ht, round;
  if (!isBlade) {
    const us = x / Math.max(1e-4, sockL);
    hw = ht = lerp(T.tang[1], T.tang[1] * 0.68, Math.pow(us, 1.2)) * (1 + 0.08 * (1 - ss(0, 0.08, us)));   // mouth ring
    round = 1;
  } else {
    const leafK = Math.pow(Math.sin(Math.PI * Math.pow(Math.min(1, ub), lerp(0.62, 0.55, P))), lerp(0.9, 1.25, P));
    const neck = T.tang[1] * 0.68;
    hw = Math.max(neck * (1 - ss(0.04, 0.2, ub)), T.blade[1] * leafK * lerp(0.75, 1, P));
    // the tip: P sharpens the last part to a point
    const k = ss(0.78, 1, ub);
    hw *= lerp(1 - k * 0.5, 1 - Math.pow(k, 1.5), P);
    ht = lerp(T.blade[3] * 1.15, T.blade[3] * 0.45, ub);
    ht = lerp(T.tang[1] * 0.68, ht, ss(0, 0.12, ub));
    round = 1 - ss(0, 0.14, ub);
  }
  out.hw = lerp(B.hw, hw, d); out.ht = lerp(B.ht, ht, d);
  if (st.crisp && isBlade) out.ht *= 0.75;
  out.round = round * d;
  out.isBlade = isBlade; out.u = ub; out.x = x; out.crisp = st.crisp && isBlade ? 1 : 0;
  out.fuller = 0; out.fo = 0; out.ed = 0; out.xb = 0;
  out.rib = isBlade ? d * (0.4 + 0.6 * (st.bevel || 0)) * (1 - ss(0.85, 1, ub)) : 0;
  out.bevel = isBlade ? (st.bevel || 0) * ss(0, 0.1, ub) : 0;
  out.oz = 0;
  return quality(st, s, out);
}

// Thickness factor across the width (c = -1..1 from one edge to the other) for a bevel and fuller.
export function thickAcross(c, bevel, fuller, fo = 0, rib = 0) {
  const a = Math.abs(c);
  const rect = Math.pow(Math.max(0, 1 - Math.pow(a, 10)), 0.1);
  const lens = Math.max(0.1, 1 - Math.pow(a, 1.12));
  let t = lerp(rect, lens, bevel);
  if (fuller) t -= fuller * 0.42 * Math.exp(-Math.pow((c - fo) / 0.2, 2));
  if (rib) t = lerp(t, Math.max(0.1, 1 - Math.pow(a, 0.8)) * 0.82 + 0.18 * Math.exp(-Math.pow(a / 0.09, 2)), rib);   // diamond + raised rib
  return t;
}
// Finished blades (sec.crisp): flat faces, then a straight bevel to a thin edge. The bevel line sits
// exactly on ring vertex j = 4 of 26 (c = cos(4/26 * 2 pi)), so it is a real mesh edge; the shader
// uses faceted normals for finished pieces (uCrisp), which splits the normals there: a hard bevel line.
export const CRISP_B = Math.cos((4 / 26) * Math.PI * 2);
function crispT(sec, c) {
  const a = Math.abs(c);
  let t = sec.rib ? Math.max(0.1, 1 - 0.9 * a)                         // spear: a diamond with a crisp mid-ridge
    : a <= CRISP_B ? 1 : lerp(1, 0.09, (a - CRISP_B) / (1 - CRISP_B));
  if (sec.fuller) t -= sec.fuller * 0.42 * Math.exp(-Math.pow((c - (sec.fo || 0)) / 0.14, 2)); // look B: narrower, shallower fuller
  return t;
}
// Thickness factor of a section at c (cos) / sn (sin of the ring angle): flat blade or round socket.
export function surfT(sec, c, sn) {
  if (sec.crisp && (sec.round || 0) < 0.5) { const t = crispT(sec, c); return sec.round ? lerp(t, Math.sqrt(Math.max(0, 1 - c * c)), sec.round) : t; }
  const flat = thickAcross(c, sec.bevel, sec.fuller, sec.fo, sec.rib) * Math.pow(Math.max(1e-4, Math.abs(sn)), 0.08);
  return sec.round ? lerp(flat, Math.sqrt(Math.max(0, 1 - c * c)), sec.round) : flat;
}
// Edge proximity 0..1 of a surface point (1 = the cutting edge): across for blades, along u for the axe bit.
export function edgeOf(sec, c) { return sec.ed ? sec.ed : sec.round > 0.6 ? 0 : Math.abs(c); }

// Overall "work quality" of a shape: drives how strong the hammer marks look.
export function roughness(st) {
  const q = (st.drawOut + st.point + st.bevel + (st.straightness ?? 1) + (st.symmetry ?? 1)) / 5;
  return st.marks ?? Math.max(0.12, 1 - q);
}

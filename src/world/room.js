// The forge room shell: cobbled floor, thick stone walls with real openings (splayed window with
// sill and bars, arched door with voussoirs and quoins, a wall niche), plinth course, timber
// king-post trusses, purlins, rafters, a plank roof deck lit from below, the chimney stack and
// the heavy double door standing open to the yard. Static parts are merged per material.
import * as THREE from 'three';
import { ROOM, DOOR, WINDOW } from './layout.js';
import { addBox } from './colliders.js';
import { makeRng } from '../core/rng.js';
import { bevelBox, hewnBeam, roundedStone, voussoirArch, plankPanel, mergeStatic } from './arch/shapes.js';
import { buildCobbles, buildWallBlocks } from './arch/stones.js';

// Roof: ridge along Z. Underside of the deck at x: yDeck(x). Exported for decor (chains, lanterns).
const RIVET = new THREE.SphereGeometry(0.016, 8, 5);
export const ROOF = { eave: 3.85, rise: 1.9, tieY: 3.25 };
export const yDeck = (x) => ROOF.eave + ROOF.rise * (1 - Math.min(1, Math.abs(x) / ROOM.maxX));
export const TRUSS_Z = [-2.3, 0, 2.3];
// Door arch: springing height and rise (segmental arch, crown at DOOR.height).
export const DOOR_ARCH = { spring: 1.85, rise: DOOR.height - 1.85 };
// Window: inner (splayed) and outer openings, in wall coordinates.
export const WIN = {
  outer: { x0: WINDOW.center - WINDOW.width / 2, x1: WINDOW.center + WINDOW.width / 2, y0: WINDOW.sill, y1: WINDOW.sill + WINDOW.height },
};
WIN.inner = { x0: WIN.outer.x0 - 0.17, x1: WIN.outer.x1 + 0.17, y0: WIN.outer.y0 - 0.1, y1: WIN.outer.y1 + 0.1 };
// Niche in the left wall (x = minX).
export const NICHE = { z: -0.15, w: 0.5, y0: 1.5, y1: 2.1, depth: 0.24 };

export function buildRoom({ scene, mats, quality }) {
  const q = quality.get();
  const geoStone = q.id !== 'low'; // Low: flat textured floor + walls (the old maps)
  const r = makeRng(4101);
  const g = new THREE.Group(); g.name = 'room';
  const { minX, maxX, minZ, maxZ, wallT: T } = ROOM;
  const W = maxX - minX, D = maxZ - minZ, zc = (minZ + maxZ) / 2;
  const P = []; // merge parts

  // ---------------- floor ----------------
  const fg = new THREE.PlaneGeometry(W, D, 1, 1);
  fg.rotateX(-Math.PI / 2);
  fg.translate((minX + maxX) / 2, 0, zc);
  meterUV(fg, (p) => [p.x, -p.z]);
  // Real cobbles (arch/stones.js) on a dark grout plane 3 cm below their tops; Low keeps the flat map.
  const floor = new THREE.Mesh(fg, geoStone ? mats.grout : mats.stoneFloor);
  floor.receiveShadow = true; floor.name = 'floor';
  if (geoStone) floor.position.y = -0.03;
  g.add(floor);
  if (geoStone) {
    const cob = buildCobbles({ mat: mats.cobbleGeo, quality: q, bounds: [minX, maxX, minZ, maxZ] });
    g.add(cob);
    g.userData.cobbles = cob.userData;
  }
  // Threshold slab under the door.
  P.push({ geo: roundedStone(T + 0.14, 0.08, DOOR.width + 0.2, { rng: r, lump: 0.006 }), mat: mats.stoneTrim, pos: [maxX + T / 2, 0.0, DOOR.center] });

  // ---------------- walls ----------------
  const hw = DOOR.width / 2, dc = DOOR.center;
  const doorPoly = archPoly(dc - hw, dc + hw, DOOR_ARCH.spring, DOOR_ARCH.rise, 14); // along z
  const gable = (a0, a1) => { const pts = []; for (let i = 0; i <= 12; i++) { const a = a0 + ((a1 - a0) * i) / 12; pts.push([a, yDeck(a) + 0.12]); } return pts; };
  const win = WIN;
  const rectPoly = (o) => [[o.x0, o.y0], [o.x1, o.y0], [o.x1, o.y1], [o.x0, o.y1]];
  const nicheClosed = [[NICHE.z - NICHE.w / 2, NICHE.y0], ...archPoly(NICHE.z - NICHE.w / 2, NICHE.z + NICHE.w / 2, NICHE.y1 - 0.12, 0.12, 8).slice(1, -1), [NICHE.z + NICHE.w / 2, NICHE.y0]];

  const innerMat = geoStone ? mats.mortar : mats.stoneWall;
  // back wall (z = minZ), x from minX - T .. maxX + T, gable to the roof
  const backContour = [[minX - T, 0], [maxX + T, 0], ...gable(maxX + T, minX - T)];
  P.push({ geo: face('z', minZ, +1, backContour.map(([a, y]) => [a, y]), [rectPoly(win.inner)]), mat: innerMat });
  P.push({ geo: face('z', minZ - T, -1, backContour, [rectPoly(win.outer)]), mat: mats.stoneWall });
  P.push({ geo: reveal('z', minZ, minZ - T, rectPoly(win.inner), rectPoly(win.outer), true), mat: mats.stoneWall });
  // front wall (z = maxZ)
  const frontContour = [[minX - T, 0], [maxX + T, 0], ...gable(maxX + T, minX - T)];
  P.push({ geo: face('z', maxZ, -1, frontContour, []), mat: innerMat });
  P.push({ geo: face('z', maxZ + T, +1, frontContour, []), mat: mats.stoneWall });
  // left wall (x = minX), with the niche
  const sideTop = ROOF.eave + 0.05;
  const leftContour = [[minZ, 0], [maxZ, 0], [maxZ, sideTop], [minZ, sideTop]];
  P.push({ geo: face('x', minX, +1, leftContour, [nicheClosed]), mat: innerMat });
  P.push({ geo: face('x', minX - T, -1, [[minZ - T, 0], [maxZ + T, 0], [maxZ + T, sideTop], [minZ - T, sideTop]], []), mat: mats.stoneWall });
  P.push({ geo: reveal('x', minX, minX - NICHE.depth, nicheClosed, nicheClosed, true), mat: mats.stoneWall });
  P.push({ geo: face('x', minX - NICHE.depth, +1, nicheClosed, []), mat: mats.stoneWall });
  // right wall (x = maxX), door notch in the contour
  const rightContour = [[minZ, 0], ...doorPoly, [maxZ, 0], [maxZ, sideTop], [minZ, sideTop]];
  const rightOuter = [[minZ - T, 0], ...doorPoly, [maxZ + T, 0], [maxZ + T, sideTop], [minZ - T, sideTop]];
  P.push({ geo: face('x', maxX, -1, rightContour, []), mat: innerMat });
  P.push({ geo: face('x', maxX + T, +1, rightOuter, []), mat: mats.stoneWall });
  P.push({ geo: reveal('x', maxX, maxX + T, doorPoly, doorPoly, false), mat: mats.stoneWall });

  // Collision for walls (door gap left open).
  addBox(minX - T, minZ - T, maxX + T, minZ, 'wall');
  addBox(minX - T, maxZ, maxX + T, maxZ + T, 'wall');
  addBox(minX - T, minZ, minX, maxZ, 'wall');
  addBox(maxX, minZ, maxX + T, dc - hw, 'wall');
  addBox(maxX, dc + hw, maxX + T, maxZ, 'wall');

  // ---------------- stone trim ----------------
  // Door: voussoir arch + quoins on both faces (stones run through the wall, proud by 4 cm). The quoins
  // are coursed with the right wall (DOOR_COURSES) so the wall stones butt them with one joint.
  const wallRects = { back: [], left: [], right: [] }, wallArches = { left: [], right: [] };
  const doorCourses = [0.24];
  {
    const hs = Array.from({ length: 6 }, () => 0.8 + r() * 0.4), sum = hs.reduce((p, q) => p + q, 0);
    let yy = 0.24; for (const h of hs) { yy += ((DOOR_ARCH.spring - 0.24) * h) / sum; doorCourses.push(yy); }
    const arch = voussoirArch({ span: DOOR.width, rise: DOOR_ARCH.rise, ring: 0.3, depth: T + 0.08, count: 11, rng: r, round: 0.1 });
    P.push({ geo: arch, mat: mats.stoneTrim, pos: [maxX + T / 2, DOOR_ARCH.spring, dc], rot: [0, Math.PI / 2, 0] });
    const u = arch.userData;
    wallArches.right.push({ ac: dc, ys: DOOR_ARCH.spring, R: u.R, cy: u.cy, t0: u.a0, flip: true, stones: u.stones });
    wallRects.right.push([dc - hw, dc + hw, -1, DOOR_ARCH.spring]);
    for (const side of [-1, 1]) {
      for (let k = 0; k < doorCourses.length - 1; k++) {
        const ya = k === 0 ? 0 : doorCourses[k], yb = doorCourses[k + 1], h = yb - ya;
        const w = ((k + (side > 0 ? 1 : 0)) % 2 ? 0.42 : 0.28) + r() * 0.05;
        const z = dc + side * (hw + w / 2 + 0.005);
        P.push({ geo: roundedStone(T + 0.08, h - 0.012, w, { rng: r, lump: 0.008, r: 0.03 + r() * 0.015 }), mat: mats.stoneTrim, pos: [maxX + T / 2, ya + h / 2, z] });
        wallRects.right.push([Math.min(z - w / 2, z + w / 2), Math.max(z - w / 2, z + w / 2), ya, yb]);
      }
    }
  }
  // Window: sill (proud), lintel, jamb stones on the inner splay face.
  {
    const o = win.inner;
    const ww = o.x1 - o.x0;
    P.push({ geo: roundedStone(ww + 0.36, 0.1, T + 0.16, { rng: r, lump: 0.006 }), mat: mats.stoneTrim, pos: [WINDOW.center, o.y0 - 0.05, minZ - T / 2 + 0.06] });
    P.push({ geo: roundedStone(ww + 0.5, 0.24, 0.18, { rng: r, lump: 0.01 }), mat: mats.stoneTrim, pos: [WINDOW.center, o.y1 + 0.12, minZ + 0.02] });
    wallRects.back.push([o.x0, o.x1, o.y0, o.y1], [WINDOW.center - ww / 2 - 0.18, WINDOW.center + ww / 2 + 0.18, o.y0 - 0.1, o.y0], [WINDOW.center - ww / 2 - 0.25, WINDOW.center + ww / 2 + 0.25, o.y1, o.y1 + 0.24]);
    for (const side of [-1, 1]) {
      let y = o.y0, k = 0;
      while (y < o.y1 - 0.05) {
        const h = Math.min(0.28 + r() * 0.08, o.y1 - y);
        const w = (k % 2 ? 0.3 : 0.22) + r() * 0.04;
        const x = side < 0 ? o.x0 - w / 2 + 0.02 : o.x1 + w / 2 - 0.02;
        P.push({ geo: roundedStone(w, h - 0.012, 0.12, { rng: r, lump: 0.008 }), mat: mats.stoneTrim, pos: [x, y + h / 2, minZ + 0.03] });
        wallRects.back.push([x - w / 2, x + w / 2, y, y + h - 0.006]);
        y += h; k++;
      }
    }
  }
  // Niche: stone shelf + arch ring.
  {
    P.push({ geo: roundedStone(0.16, 0.07, NICHE.w + 0.2, { rng: r, lump: 0.005 }), mat: mats.stoneTrim, pos: [minX + 0.03, NICHE.y0 - 0.03, NICHE.z] });
    const arch = voussoirArch({ span: NICHE.w, rise: 0.12, ring: 0.14, depth: 0.1, count: 5, rng: r, round: 0.12 });
    P.push({ geo: arch, mat: mats.stoneTrim, pos: [minX + 0.03, NICHE.y1 - 0.12, NICHE.z], rot: [0, Math.PI / 2, 0] });
    const u = arch.userData;
    wallArches.left.push({ ac: NICHE.z, ys: NICHE.y1 - 0.12, R: u.R, cy: u.cy, t0: u.a0, flip: true, stones: u.stones });
    wallRects.left.push([NICHE.z - NICHE.w / 2 - 0.1, NICHE.z + NICHE.w / 2 + 0.1, NICHE.y0 - 0.065, NICHE.y0 + 0.005], [NICHE.z - NICHE.w / 2, NICHE.z + NICHE.w / 2, NICHE.y0, NICHE.y1 - 0.12]);
  }
  // Real wall blocks proud of the mortar plane on the inner faces (openings, forge and chimney kept clear).
  if (geoStone) {
    const ex = (x) => yDeck(x) - 0.02;
    const walls = [
      { axis: 'z', v: minZ, sign: 1, a0: minX, a1: maxX, top: ex, rects: [...wallRects.back, [-0.5, 1.7, -1, 2.95], [0.05, 1.15, 2.9, 9]] },
      { axis: 'z', v: maxZ, sign: -1, a0: minX, a1: maxX, top: ex, rects: [] },
      { axis: 'x', v: minX, sign: 1, a0: minZ, a1: maxZ, top: () => ROOF.eave - 0.05, rects: wallRects.left, arches: wallArches.left },
      { axis: 'x', v: maxX, sign: -1, a0: minZ, a1: maxZ, top: () => ROOF.eave - 0.05, rects: wallRects.right, arches: wallArches.right, courses: doorCourses },
    ];
    const wb = buildWallBlocks({ mat: mats.wallBlockGeo, quality: q, walls });
    g.add(wb);
    g.userData.wallBlocks = wb.userData;
    if (import.meta.env.DEV) console.info(`[room] cobbles ${g.userData.cobbles.stones} stones / ${g.userData.cobbles.tris} tris; wall blocks ${wb.userData.stones} / ${wb.userData.tris} tris`);
  }


  // Plinth course along the inner faces (skips the door).
  const plinth = (len, place) => {
    let s = 0;
    while (s < len - 0.05) {
      const l = Math.min(0.38 + r() * 0.34, len - s);
      const h = 0.3 + r() * 0.08;
      place(s + l / 2, l - 0.015, h);
      s += l;
    }
  };
  plinth(W, (s, l, h) => P.push({ geo: roundedStone(l, h, 0.16, { rng: r, lump: 0.012 }), mat: mats.stoneTrim, pos: [minX + s, h / 2 - 0.01, minZ + 0.06] }));
  plinth(W, (s, l, h) => P.push({ geo: roundedStone(l, h, 0.16, { rng: r, lump: 0.012 }), mat: mats.stoneTrim, pos: [minX + s, h / 2 - 0.01, maxZ - 0.06] }));
  plinth(D - 0.2, (s, l, h) => P.push({ geo: roundedStone(0.16, h, l, { rng: r, lump: 0.012 }), mat: mats.stoneTrim, pos: [minX + 0.06, h / 2 - 0.01, minZ + 0.1 + s] }));
  const dz0 = dc - hw - 0.36, dz1 = dc + hw + 0.36;
  plinth(dz0 - minZ - 0.1, (s, l, h) => P.push({ geo: roundedStone(0.16, h, l, { rng: r, lump: 0.012 }), mat: mats.stoneTrim, pos: [maxX - 0.06, h / 2 - 0.01, minZ + 0.1 + s] }));
  plinth(maxZ - 0.1 - dz1, (s, l, h) => P.push({ geo: roundedStone(0.16, h, l, { rng: r, lump: 0.012 }), mat: mats.stoneTrim, pos: [maxX - 0.06, h / 2 - 0.01, dz1 + s] }));

  // Chimney stack above the forge hood, against the back wall, up through the roof.
  {
    const cx = 0.6, cw = 1.05, cd = 0.62, y0 = 2.95, y1 = 7.2;
    P.push({ geo: bevelBox(cw, y1 - y0, cd, { r: 0.04 }), mat: mats.stoneForge, pos: [cx, (y0 + y1) / 2, minZ + cd / 2 - 0.02] });
    // corbel course where the stack meets the hood
    P.push({ geo: roundedStone(cw + 0.16, 0.16, cd + 0.1, { rng: r, lump: 0.01 }), mat: mats.stoneTrim, pos: [cx, y0 + 0.06, minZ + cd / 2] });
    P.push({ geo: roundedStone(cw + 0.14, 0.14, cd + 0.1, { rng: r, lump: 0.01 }), mat: mats.stoneTrim, pos: [cx, 4.4, minZ + cd / 2] });
  }

  // ---------------- timber frame ----------------
  const beam = (len, w, h, axis, pos, rot = [0, 0, 0], wobble = 1) =>
    P.push({ geo: hewnBeam(len, w, h, { rng: r, axis, wobble }), mat: mats.timber, pos, rot });
  const slope = Math.atan2(ROOF.rise, maxX);
  const cosS = Math.cos(slope);
  for (const z of TRUSS_Z) {
    // posts against the side walls (none at the door)
    for (const x of [minX + 0.15, maxX - 0.15]) {
      if (x > 0 && Math.abs(z - dc) < hw + 0.6) continue;
      beam(ROOF.tieY - 0.15, 0.27, 0.27, 'y', [x, (ROOF.tieY - 0.15) / 2, z]);
      addBox(x - 0.14, z - 0.14, x + 0.14, z + 0.14, 'post');
      // knee braces
      const sx = Math.sign(-x);
      const bl = 0.95;
      beam(bl, 0.14, 0.14, 'x', [x + sx * (0.12 + bl * 0.35), ROOF.tieY - 0.15 - bl * 0.36, z], [0, 0, sx * Math.PI / 4.2]);
      // iron L-straps + rivets where the post meets the tie beam (both faces)
      for (const fz of [-1, 1]) {
        const zf = z + fz * 0.15;
        P.push({ geo: bevelBox(0.11, 0.62, 0.014, { r: 0.004 }), mat: mats.ironDark, pos: [x, ROOF.tieY - 0.42, zf] });
        P.push({ geo: bevelBox(0.6, 0.11, 0.014, { r: 0.004 }), mat: mats.ironDark, pos: [x + sx * 0.25, ROOF.tieY - 0.02, zf] });
        for (let i = 0; i < 4; i++) {
          P.push({ geo: RIVET, mat: mats.ironDark, pos: [x, ROOF.tieY - 0.2 - i * 0.14, zf + fz * 0.008] });
          P.push({ geo: RIVET, mat: mats.ironDark, pos: [x + sx * (0.1 + i * 0.14), ROOF.tieY - 0.02, zf + fz * 0.008] });
        }
      }
    }
    // tie beam
    beam(W + 0.2, 0.28, 0.3, 'x', [0, ROOF.tieY, z]);
    // principal rafters (top surface 0.34 below the deck)
    for (const s of [-1, 1]) {
      const run = maxX + 0.1;
      const len = run / cosS;
      const xm = s * run / 2, ym = ROOF.eave + ROOF.rise * (1 - Math.abs(xm) / maxX) - 0.46;
      beam(len, 0.22, 0.24, 'x', [xm, ym, z], [0, 0, -s * slope]);
      // struts from king post foot to mid-rafter
      const sx = s * 2.0, sy = yDeck(sx) - 0.58;
      const fx = s * 0.15, fy = ROOF.tieY + 0.4;
      const sl = Math.hypot(sx - fx, sy - fy);
      beam(sl, 0.13, 0.15, 'x', [(sx + fx) / 2, (sy + fy) / 2, z], [0, 0, Math.atan2(sy - fy, sx - fx)]);
    }
    // king post
    const kpH = yDeck(0) - 0.46 - ROOF.tieY;
    beam(kpH, 0.22, 0.22, 'y', [0, ROOF.tieY + kpH / 2 + 0.05, z]);
  }
  // wall plates on the side walls
  for (const x of [minX + 0.12, maxX - 0.12]) beam(D + 0.3, 0.26, 0.22, 'z', [x, ROOF.eave - 0.2, zc]);
  // ridge beam + purlins (along Z), sitting on the principal rafters
  beam(D + 0.6, 0.22, 0.24, 'z', [0, yDeck(0) - 0.32, zc], [0, 0, 0], 0.6);
  for (const s of [-1, 1]) {
    const x = s * 2.3;
    beam(D + 0.6, 0.18, 0.2, 'z', [x, yDeck(x) - 0.26, zc], [0, 0, -s * slope], 0.7);
  }
  // common rafters on the purlins, under the deck
  for (const s of [-1, 1]) {
    const run = maxX + 0.2, len = run / cosS;
    for (let z = minZ + 0.25; z <= maxZ - 0.2; z += 0.58) {
      if (TRUSS_Z.some((tz) => Math.abs(tz - z) < 0.2)) continue;
      const xm = s * run / 2;
      P.push({ geo: hewnBeam(len, 0.1, 0.13, { rng: r, axis: 'x', wobble: 0.6 }), mat: mats.timber, pos: [xm, (yDeck(xm)) - 0.075, z], rot: [0, 0, -s * slope] });
    }
  }
  // roof deck (planks along the slope), seen from below, with snow on top
  const yLine = (x) => ROOF.eave + ROOF.rise * (1 - Math.abs(x) / maxX);
  for (const s of [-1, 1]) {
    const run = maxX + T + 0.5, len = run / cosS;
    const xm = s * run / 2;
    const deck = plankPanel(D + 2 * T + 0.6, len, 0.05, { rng: r, plankW: 0.24, gap: 0.01 });
    deck.rotateY(Math.PI / 2);
    P.push({ geo: deck, mat: mats.roofDeck, pos: [xm, yLine(xm) + 0.027, zc], rot: [0, 0, -s * (Math.PI / 2 + slope)] });
    const sn = bevelBox(len + 0.1, 0.16, D + 2 * T + 0.8, { r: 0.07, seg: 2, grain: 'x' });
    P.push({ geo: sn, mat: mats.snow, pos: [xm + s * Math.sin(slope) * 0.13, yLine(xm) + Math.cos(slope) * 0.13, zc], rot: [0, 0, -s * slope] });
  }

  // ---------------- window bars ----------------
  {
    const o = win.outer;
    const zb = minZ - T * 0.62;
    for (let i = 1; i <= 3; i++) {
      const x = o.x0 + ((o.x1 - o.x0) * i) / 4;
      P.push({ geo: new THREE.CylinderGeometry(0.014, 0.014, o.y1 - o.y0 + 0.08, 8), mat: mats.ironDark, pos: [x, (o.y0 + o.y1) / 2, zb] });
    }
    P.push({ geo: bevelBox(o.x1 - o.x0 + 0.06, 0.035, 0.012, { r: 0.004, seg: 1 }), mat: mats.ironDark, pos: [WINDOW.center, (o.y0 + o.y1) / 2 + 0.05, zb] });
  }

  // ---------------- door leaves (open to the yard) ----------------
  {
    const leafH = DOOR_ARCH.spring + DOOR_ARCH.rise * 0.6, leafW = hw - 0.01, leafT = 0.075;
    for (const side of [-1, 1]) {
      const leaf = new THREE.Group();
      const panel = plankPanel(leafW, leafH, leafT, { rng: r, plankW: 0.17 });
      const parts = [{ geo: panel, mat: mats.plank, pos: [0, 0, 0] }];
      // battens on the inside face, straps + studs on the outside face
      for (const y of [-leafH * 0.32, leafH * 0.3]) {
        parts.push({ geo: bevelBox(leafW * 0.92, 0.14, 0.04, { r: 0.012, grain: 'x' }), mat: mats.plank, pos: [0, y, -leafT / 2 - 0.018] });
      }
      for (const y of [-leafH * 0.36, 0, leafH * 0.34]) {
        parts.push({ geo: bevelBox(leafW * 0.86, 0.055, 0.012, { r: 0.004, seg: 1 }), mat: mats.ironDark, pos: [-leafW * 0.06, y, leafT / 2 + 0.005] });
        parts.push({ geo: new THREE.SphereGeometry(0.03, 8, 6).scale(1, 1, 0.4), mat: mats.ironDark, pos: [leafW * 0.38, y, leafT / 2 + 0.01] });
        for (let k = 0; k < 4; k++) parts.push({ geo: new THREE.SphereGeometry(0.009, 6, 4), mat: mats.ironDark, pos: [-leafW * 0.42 + k * leafW * 0.22, y, leafT / 2 + 0.013] });
      }
      // ring pull on one leaf
      if (side > 0) parts.push({ geo: new THREE.TorusGeometry(0.06, 0.009, 6, 16), mat: mats.ironDark, pos: [leafW * 0.36, -0.05, leafT / 2 + 0.03] });
      const m = mergeStatic(parts, { name: 'doorleaf' });
      // leaf local: X across (hinge at -X edge), Y up, Z = thickness (outer face +Z)
      m.position.set(leafW / 2, leafH / 2, 0);
      leaf.add(m);
      // hinge on the outer wall face. Closed: leaf runs from the jamb toward the door center.
      const hz = side < 0 ? dc - hw : dc + hw;
      leaf.position.set(maxX + T + 0.04, 0, hz);
      const closedYaw = side < 0 ? -Math.PI / 2 : Math.PI / 2; // local +X -> +Z (side -1) or -Z (side +1)
      const open = 2.05 * (side < 0 ? 1 : -1);
      leaf.rotation.y = closedYaw + open;
      leaf.updateMatrixWorld(true);
      const end = new THREE.Vector3(leafW, 0, 0).applyMatrix4(leaf.matrixWorld);
      addBox(Math.min(leaf.position.x, end.x) - 0.06, Math.min(leaf.position.z, end.z) - 0.06, Math.max(leaf.position.x, end.x) + 0.06, Math.max(leaf.position.z, end.z) + 0.06, 'door');
      g.add(leaf);
    }
  }

  g.add(mergeStatic(P, { name: 'shell' }));
  scene.add(g);
  return g;
}

// ---- helpers ----

// Polygon (open at the bottom) for an arched opening between a0 and a1: up the left jamb to the
// springing, a segmental arc of the given rise, down the right jamb. Points are [a, y].
function archPoly(a0, a1, spring, rise, n) {
  const half = (a1 - a0) / 2, c = (a0 + a1) / 2;
  const R = (half * half + rise * rise) / (2 * rise);
  const cy = spring + rise - R;
  const t0 = Math.atan2(spring - cy, half);
  const pts = [[a0, 0]];
  for (let i = 0; i <= n; i++) {
    const t = Math.PI - t0 - ((Math.PI - 2 * t0) * i) / n;
    pts.push([c + Math.cos(t) * R, cy + Math.sin(t) * R]);
  }
  pts.push([a1, 0]);
  return pts;
}

// Planar wall face. axis = 'x' | 'z' (the fixed axis), at value v, facing sign*axis.
// contour/holes are [a, y] (a = the other horizontal axis). UV in meters.
function face(axis, v, sign, contour, holes) {
  const C = contour.map(([a, y]) => new THREE.Vector2(a, y));
  const H = holes.map((h) => h.map(([a, y]) => new THREE.Vector2(a, y)));
  const tris = THREE.ShapeUtils.triangulateShape(C, H);
  const all = [...C, ...H.flat()];
  const pos = [], nor = [], uv = [];
  const n = axis === 'x' ? [sign, 0, 0] : [0, 0, sign];
  const P = (p) => (axis === 'x' ? [v, p.y, p.x] : [p.x, p.y, v]);
  for (const t of tris) {
    let [i, j, k] = t;
    const a = P(all[i]), b = P(all[j]), c = P(all[k]);
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] < 0) [j, k] = [k, j];
    for (const q of [i, j, k]) {
      pos.push(...P(all[q])); nor.push(...n); uv.push(all[q].x * sign * (axis === 'x' ? -1 : 1), all[q].y);
    }
  }
  return indexed(pos, nor, uv);
}

// Reveal (the inside surfaces of an opening) between polygon A on plane vA and polygon B on plane vB.
function reveal(axis, vA, vB, A, B, closed) {
  const pos = [], nor = [], uv = [];
  const P = (p, v) => (axis === 'x' ? new THREE.Vector3(v, p[1], p[0]) : new THREE.Vector3(p[0], p[1], v));
  const cA = A.reduce((s, p) => [s[0] + p[0] / A.length, s[1] + p[1] / A.length], [0, 0]);
  const center = P(cA, (vA + vB) / 2);
  const depth = Math.abs(vB - vA);
  let run = 0;
  const n = closed ? A.length : A.length - 1;
  for (let i = 0; i < n; i++) {
    const i2 = (i + 1) % A.length;
    const a0 = P(A[i], vA), a1 = P(A[i2], vA), b0 = P(B[i], vB), b1 = P(B[i2], vB);
    const seg = a0.distanceTo(a1);
    const e1 = new THREE.Vector3().subVectors(a1, a0), e2 = new THREE.Vector3().subVectors(b0, a0);
    const nn = new THREE.Vector3().crossVectors(e1, e2).normalize();
    const mid = new THREE.Vector3().addVectors(a0, b1).multiplyScalar(0.5);
    const flip = nn.dot(new THREE.Vector3().subVectors(center, mid)) < 0;
    if (flip) nn.negate();
    const quad = flip ? [[a0, run, 0], [b0, run, depth], [a1, run + seg, 0], [a1, run + seg, 0], [b0, run, depth], [b1, run + seg, depth]]
      : [[a0, run, 0], [a1, run + seg, 0], [b0, run, depth], [a1, run + seg, 0], [b1, run + seg, depth], [b0, run, depth]];
    for (const [p, u, w] of quad) { pos.push(p.x, p.y, p.z); nor.push(nn.x, nn.y, nn.z); uv.push(u, w); }
    run += seg;
  }
  return indexed(pos, nor, uv);
}

function indexed(pos, nor, uv) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([...Array(pos.length / 3).keys()]);
  return g;
}

function meterUV(geo, fn) {
  const p = geo.attributes.position, uv = geo.attributes.uv, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const [a, b] = fn(v); uv.setXY(i, a, b); }
}

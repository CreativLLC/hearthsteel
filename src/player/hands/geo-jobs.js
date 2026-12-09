// The first-person viewmodel geometry as named build jobs (pure code: runs in the meshing worker,
// or on the main thread as a fallback). geoKey() fingerprints the builder sources + hand
// proportions so the IndexedDB cache (geo-cache.js) rebuilds whenever the modelling code changes.
import * as THREE from 'three';
import { buildGloveGeometry } from './glove.js';
import { buildBracer, buildBuckle, buildSleeve } from './arm.js';
import { buildHammer, buildTongsHalf, buildRivet } from './tools-geo.js';
import { ensureDetail, bakeDetail } from './detail.js';
import { meshSDF, curvature } from './sdf.js';
import { HAND, POSES, BIND_POSE } from './skeleton.js';

export const GEO_VERSION = 4;

export const JOBS = {
  glove: () => ({ glove: buildGloveGeometry().geometry }),
  bracer: () => ({ bracer: buildBracer() }),
  buckle: () => {
    const g = buildBuckle();
    const bw = g.attributes.wear.array;
    g.setAttribute('aWear', new THREE.BufferAttribute(new Float32Array(bw.length).map((_, i) => 0.25 + bw[i] * 0.7), 1));
    g.setAttribute('aScale', new THREE.BufferAttribute(new Float32Array(bw.length).map((_, i) => 0.5 * (1 - bw[i])), 1));
    return { buckle: g };
  },
  sleeve: () => ({ sleeve: ensureDetail(buildSleeve()) }),
  hammer: () => { const h = buildHammer(); return { hammerHead: h.headGeo, hammerWood: h.woodGeo }; },
  tongs: () => ({ tongsHalf: buildTongsHalf() }),
  rivet: () => ({ rivet: buildRivet() }),
};
// worker groups, balanced by build time (glove ~1.4 s, hammer ~0.9 s, rest small)
export const GROUPS = [['glove', 'rivet', 'buckle'], ['hammer', 'sleeve'], ['bracer', 'tongs']];

export function geoKey() {
  const src = [buildGloveGeometry, buildBracer, buildBuckle, buildSleeve, buildHammer, buildTongsHalf, buildRivet,
    bakeDetail, meshSDF, curvature, ...Object.values(JOBS)].map((f) => f.toString()).join('|')
    + JSON.stringify([HAND, POSES, BIND_POSE, GEO_VERSION]);
  let h = 0x811c9dc5;
  for (let i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `hands-${GEO_VERSION}-${h.toString(36)}-${src.length}`;
}

// BufferGeometry <-> plain transferable object
export function packGeo(g) {
  const attrs = {};
  for (const [k, a] of Object.entries(g.attributes)) attrs[k] = { array: a.array, itemSize: a.itemSize };
  const index = g.index ? (g.index.array instanceof Uint32Array || g.index.array instanceof Uint16Array ? g.index.array : Uint32Array.from(g.index.array)) : null;
  return { attrs, index };
}
export function unpackGeo(o) {
  const g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(o.attrs)) g.setAttribute(k, new THREE.BufferAttribute(a.array, a.itemSize));
  if (o.index) g.setIndex(new THREE.BufferAttribute(o.index, 1));
  g.computeBoundingSphere();
  return g;
}
export function transferList(packed) {
  const t = [];
  for (const p of Object.values(packed)) { for (const a of Object.values(p.attrs)) t.push(a.array.buffer); if (p.index) t.push(p.index.buffer); }
  return t;
}

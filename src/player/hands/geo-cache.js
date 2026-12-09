// Viewmodel geometry loader: IndexedDB cache keyed by the builder fingerprint (geoKey), else build
// in parallel meshing workers while the loading screen shows, else (no workers) on the main
// thread. loadHandGeo() -> Promise<{ glove, bracer, buckle, sleeve, hammerHead, hammerWood,
// tongsHalf, rivet }> of BufferGeometry, plus .info { source, ms }.
import { JOBS, GROUPS, geoKey, packGeo, unpackGeo } from './geo-jobs.js';

const DB = 'hearthsteel-geo', STORE = 'geo';
const idb = () => new Promise((res, rej) => {
  if (typeof indexedDB === 'undefined') return rej(new Error('no indexedDB'));
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function readCache(key) {
  try {
    const db = await idb();
    return await new Promise((res) => {
      const q = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
      q.onsuccess = () => res(q.result || null); q.onerror = () => res(null);
    });
  } catch { return null; }
}
async function writeCache(key, packed) {
  try {
    const db = await idb();
    const tx = db.transaction(STORE, 'readwrite');
    const st = tx.objectStore(STORE);
    st.clear(); st.put(packed, key);   // keep only the current version
  } catch { /* cache is optional */ }
}

function runWorker(jobs) {
  return new Promise((res, rej) => {
    let w;
    try { w = new Worker(new URL('./hands-worker.js', import.meta.url), { type: 'module' }); } catch (e) { rej(e); return; }
    w.onmessage = (e) => { w.terminate(); if (e.data.error) rej(new Error(e.data.error)); else res(e.data.out); };
    w.onerror = (e) => { w.terminate(); rej(e.error || new Error(e.message || 'worker failed')); };
    w.postMessage({ jobs, id: 1 });
  });
}

let pending = null;
export function loadHandGeo() {
  if (pending) return pending;
  pending = (async () => {
    const t0 = performance.now();
    const key = geoKey();
    let packed = await readCache(key), source = 'cache';
    if (!packed) {
      source = 'workers';
      try {
        const parts = await Promise.all(GROUPS.map(runWorker));
        packed = Object.assign({}, ...parts);
      } catch (e) {
        console.warn('[hands] worker meshing failed, building on the main thread', e);
        source = 'main';
        packed = {};
        for (const j of Object.keys(JOBS)) for (const [k, g] of Object.entries(JOBS[j]())) packed[k] = packGeo(g);
      }
      writeCache(key, packed);
    }
    const out = {};
    for (const [k, p] of Object.entries(packed)) out[k] = unpackGeo(p);
    out.info = { source, ms: Math.round(performance.now() - t0) };
    return out;
  })();
  return pending;
}

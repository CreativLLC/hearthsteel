// Meshing worker: builds a group of viewmodel geometry jobs off the main thread (geo-jobs.js).
import { JOBS, packGeo, transferList } from './geo-jobs.js';

self.onmessage = (e) => {
  const { jobs, id } = e.data;
  try {
    const out = {};
    const t0 = performance.now();
    for (const j of jobs) for (const [k, g] of Object.entries(JOBS[j]())) out[k] = packGeo(g);
    self.postMessage({ id, out, ms: Math.round(performance.now() - t0) }, transferList(out));
  } catch (err) {
    self.postMessage({ id, error: String(err && err.stack || err) });
  }
};

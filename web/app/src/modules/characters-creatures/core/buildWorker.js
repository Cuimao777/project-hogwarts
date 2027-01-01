// Background builder for creature geometry.
import { buildJob, plainRig } from './catalog.js';
import { packGeo, packTransfer } from './pack.js';

self.onmessage = async (e) => {
  const { id, job } = e.data;
  try {
    const t0 = performance.now();
    const M = await buildJob(job);
    const geos = M.geos.map(packGeo);
    const eager = job.src !== 'land' && job.src !== 'lake';
    const rig = eager ? plainRig(M.rig) : null;
    self.postMessage({ id, geos, bones: M.skel.count, extra: M.extra || null, rig, radius: M.radius, ms: performance.now() - t0 }, geos.flatMap(packTransfer));
  } catch (err) { self.postMessage({ id, error: String(err?.stack || err) }); }
};
self.postMessage({ hello: true });

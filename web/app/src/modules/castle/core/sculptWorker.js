import { SCULPT_LISTS } from './sculptLists.js';

self.onmessage = (e) => {
  const { kind, i } = e.data;
  try {
    const lods = SCULPT_LISTS[kind][i]().bakeAll().map((M) => ({ P: Float32Array.from(M.P), N: Float32Array.from(M.N), I: Uint32Array.from(M.I), A: Float32Array.from(M.A) }));
    self.postMessage({ kind, i, lods }, lods.flatMap((l) => [l.P.buffer, l.N.buffer, l.I.buffer, l.A.buffer]));
  } catch (err) { self.postMessage({ kind, i, error: String(err?.message || err) }); }
};

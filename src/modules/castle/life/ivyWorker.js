import { growPacked } from './ivyPack.js';

self.onmessage = (e) => {
  try {
    const out = e.data.sites.map((s) => growPacked(s, e.data.cell));
    const tr = [];
    for (const o of out) for (const k of ['cov', 'thick', 'data', 'pts', 'meta']) if (o[k]) tr.push(o[k].buffer);
    self.postMessage(out, tr);
  } catch (err) { self.postMessage({ error: String(err) }); }
};

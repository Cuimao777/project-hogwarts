// Worker: inflates and decodes embedded data, and draws foliage tiles.
import { decodeTerrain, decodeCliffs } from './codec.js';
import { __liteLeafTile, leafMips } from '../src/modules/terrain/veg/leafTex.js';

const buffers = (o) => { const s = new Set(); for (const k in o) if (ArrayBuffer.isView(o[k])) s.add(o[k].buffer); return [...s]; };

self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.op === 'leaf') {
      const chain = leafMips(__liteLeafTile(m.i, m.n), m.n, m.gain);
      self.postMessage({ id: m.id, out: chain }, chain.map((c) => c.buffer));
    } else {
      const raw = await globalThis.__lite.gunzip(m.bytes);
      const out = (m.op === 'terrain' ? decodeTerrain : decodeCliffs)(raw);
      self.postMessage({ id: m.id, out }, buffers(out));
    }
  } catch (err) { self.postMessage({ id: m.id, error: String(err?.stack || err) }); }
};

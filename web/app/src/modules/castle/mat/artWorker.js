import { paintArtMips } from './art.js';

self.onmessage = () => {
  try { const out = paintArtMips(); self.postMessage(out, out.flat().map((d) => d.buffer)); }
  catch (e) { self.postMessage({ error: String(e) }); }
};

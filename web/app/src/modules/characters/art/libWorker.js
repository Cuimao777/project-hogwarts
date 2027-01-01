import { buildLibrary } from './parts.js';
import { packLibrary } from './libCache.js';

self.onmessage = () => {
  try { const d = packLibrary(buildLibrary()); self.postMessage(d, [d.buf, d.idx.buffer]); }
  catch (e) { self.postMessage({ error: String(e) }); }
};

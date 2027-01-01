import { bakeLayer } from './art.js';
self.onmessage = (e) => {
  try { const d = bakeLayer(e.data); self.postMessage({ name: e.data, buf: d.buffer }, [d.buffer]); }
  catch (err) { self.postMessage({ name: e.data, err: String(err) }); }
};

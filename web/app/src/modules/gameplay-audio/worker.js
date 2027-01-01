import { bake } from './bake.js';
self.onmessage = (e) => {
  const key = e.data;
  try {
    const ch = bake(key);
    if (!ch) { self.postMessage({ key, ch: null }); return; }
    const copy = ch.map((c) => c.slice());
    self.postMessage({ key, ch: copy }, copy.map((c) => c.buffer));
  } catch (err) { self.postMessage({ key, ch: null, error: String(err && err.stack || err) }); }
};

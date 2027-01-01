// Background painter for the shared artwork array.
import { bakeArt } from './art.js';

self.onmessage = (e) => {
  const name = e.data;
  try { const d = bakeArt(name); self.postMessage({ name, buf: d.buffer }, [d.buffer]); }
  catch (err) { self.postMessage({ name, buf: null }); }
};

import { idol, idolFragment } from './idol.js';

self.onmessage = () => {
  try { const a = idol().S.d, b = idolFragment().d; self.postMessage({ a, b }, [a.buffer, b.buffer]); }
  catch (e) { self.postMessage({ error: String(e) }); }
};

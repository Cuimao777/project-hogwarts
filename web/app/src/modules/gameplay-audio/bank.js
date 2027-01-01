// Shared cache of baked AudioBuffers. Synthesis runs in a worker so the frame loop never stalls.
import { SR } from './dsp.js';

const raw = new Map();      // key -> AudioBuffer | null
const waiting = new Map();  // key -> [resolve]
const queue = [];
let worker = null, busy = null, broken = false, local = null;

function toBuffer(ch) {
  if (!ch) return null;
  const b = new AudioBuffer({ length: ch[0].length, numberOfChannels: ch.length, sampleRate: SR });
  ch.forEach((c, i) => b.copyToChannel(c, i));
  return b;
}
function done(key, ch) {
  let b = null;
  try { b = toBuffer(ch); } catch (e) { console.warn('[audio] bad buffer', key, e); }
  raw.set(key, b);
  const w = waiting.get(key); waiting.delete(key);
  if (w) for (const f of w) f(b);
  busy = null; pump();
}
function startWorker() {
  if (worker || broken) return;
  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { if (e.data.error) console.warn('[audio] bake failed', e.data.key, e.data.error); done(e.data.key, e.data.ch); };
    worker.onerror = (e) => { e.preventDefault?.(); broken = true; worker.terminate(); worker = null; if (busy) { queue.unshift(busy); busy = null; } pump(); };
  } catch { broken = true; worker = null; }
}
function pump() {
  if (busy || !queue.length) return;
  startWorker();
  busy = queue.shift();
  if (worker) { worker.postMessage(busy); return; }
  const key = busy;
  setTimeout(async () => {
    local ||= await import('./bake.js');
    let ch = null; try { ch = local.bake(key); } catch (e) { console.warn('[audio] bake failed', key, e); }
    done(key, ch);
  }, 30);
}

export const bank = {
  /** Buffer if ready; otherwise queue it and return undefined. */
  get(key, urgent = false) {
    if (raw.has(key)) return raw.get(key);
    bank.load(key, urgent);
    return undefined;
  },
  has: (key) => raw.has(key),
  peek: (key) => raw.get(key),
  load(key, urgent = false) {
    if (raw.has(key)) return Promise.resolve(raw.get(key));
    return new Promise((res) => {
      const w = waiting.get(key);
      if (w) { w.push(res); if (urgent) { const i = queue.indexOf(key); if (i > 0) { queue.splice(i, 1); queue.unshift(key); } } return; }
      waiting.set(key, [res]);
      if (urgent) queue.unshift(key); else queue.push(key);
      pump();
    });
  },
  loadAll: (keys) => Promise.all(keys.map((k) => bank.load(k))),
  get pending() { return queue.length + (busy ? 1 : 0); },
  get size() { return raw.size; },
};

// Bakes the sample bank off the main thread.
import { INSTR, BEDS, SFX } from './synth.js';

export function bake(key) {
  const [kind, name, v] = key.split(':');
  const d = kind === 'i' ? INSTR[name].gen(+v) : kind === 'b' ? BEDS[name]() : SFX[name](+v);
  return Array.isArray(d) ? d : [d];
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = (e) => {
    for (const key of e.data) {
      const ch = bake(key);
      self.postMessage({ key, ch }, ch.map((c) => c.buffer));
    }
    self.postMessage({ done: true });
  };
}

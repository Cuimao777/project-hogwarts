// Single entry for every baked sound. Keys: 'sfx:<name>:<v>', 'bed:<name>', 'inst:<name>:<midi>'.
import { render } from './sfx.js';
import { BEDS } from './beds.js';
import { sampleFor } from './instruments.js';

export function bake(key) {
  const i = key.indexOf(':'), kind = key.slice(0, i), rest = key.slice(i + 1);
  if (kind === 'sfx') { const j = rest.lastIndexOf(':'); const a = render(rest.slice(0, j), +rest.slice(j + 1)); return a ? [a] : null; }
  if (kind === 'bed') return BEDS[rest] ? BEDS[rest]() : null;
  if (kind === 'inst') return [sampleFor(rest)];
  return null;
}

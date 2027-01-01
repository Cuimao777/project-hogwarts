// Models built off the main thread. job = { src, kind, v, lods }

/** Models needed while the module initialises. Their rigs travel back as plain data. */
export const EAGER = {
  owls: ['tawny', 'barn', 'brown', 'eagle', 'snowy', 'screech'].map((k) => ['owl_' + k, { src: 'owl', kind: k }]),
  squid: [['squid', { src: 'squid' }]],
  ghosts: ['aldous', 'ysolde', 'corvane', 'hester', 'tobin', 'wren'].map((k) => ['ghost_' + k, { src: 'ghost', kind: k }]),
  birds: [['crow', { src: 'corvid', kind: 'crow' }], ['raven', { src: 'corvid', kind: 'raven' }]],
};

export const LAND_KEYS = { unicorn: ['unicorn'], foal: ['unicorn', 'foal'], thestral: ['thestral'], hippogriff: ['hippogriff'], deer: ['deer'], stag: ['deer', 'stag'], cat: ['cat'], thincat: ['cat', 'thin'], fluffcat: ['cat', 'fluff'], curledcat: ['curledcat'], rabbit: ['rabbit'], centaur: ['centaur'], spider: ['spider'] };
export const LAKE_KEYS = { grindylow: ['grindylow', 'guard'], merfolk: ['merfolk', 'guard'], merfem: ['merfolk', 'fem'] };
const FIRST = ['hippogriff', 'curledcat', 'cat', 'rabbit', 'deer', 'stag', 'unicorn'];
/** Models that may arrive after start, likeliest first. */
export const LAZY = {
  land: Object.keys(LAND_KEYS).sort((a, b) => ((FIRST.indexOf(a) + 99) % 99) - ((FIRST.indexOf(b) + 99) % 99)).map((k) => [k, { src: 'land', kind: LAND_KEYS[k][0], v: LAND_KEYS[k][1] }]),
  lake: Object.keys(LAKE_KEYS).map((k) => [k, { src: 'lake', kind: LAKE_KEYS[k][0], v: LAKE_KEYS[k][1] }]),
};

export async function buildJob(job) {
  switch (job.src) {
    case 'owl': return (await import('../birds/owl.js')).buildOwl(job.kind);
    case 'squid': { const M = (await import('../lake/squidModel.js')).buildSquid(); return { ...M, geos: [M.geo] }; }
    case 'ghost': { const m = await import('../ghosts/model.js'); const { G, geo } = m.buildGhost(m.GHOSTS.find((g) => g.id === job.kind)); return { rig: G, skel: G.skel, geos: [geo] }; }
    case 'corvid': return (await import('../birds/corvid.js')).buildCorvid(job.kind);
    case 'lake': {
      const m = await import('../lake/models.js');
      return job.kind === 'grindylow' ? m.buildGrindylow(job.lods) : m.buildMerfolk(job.lods, job.v);
    }
  }
  const reg = await import('../land/registry.js');
  return (await reg.get(job.kind, job.v)).build(job.lods);
}

const DROP = new Set(['D', 'o', 'prim', 'sec', 'fs', 'torsoWrap', 'wrap', 'headWrap']);
/** Copy of a rig without functions or build-only data. Shared references survive. */
export function plainRig(v, seen = new Map()) {
  if (typeof v === 'function') return undefined;
  if (!v || typeof v !== 'object' || ArrayBuffer.isView(v)) return v;
  if (seen.has(v)) return seen.get(v);
  if (v instanceof Map) { const m = new Map(); seen.set(v, m); for (const [k, x] of v) m.set(k, plainRig(x, seen)); return m; }
  if (Array.isArray(v)) { const a = []; seen.set(v, a); for (const x of v) a.push(plainRig(x, seen)); return a; }
  const o = {}; seen.set(v, o);
  for (const k of Object.keys(v)) { if (DROP.has(k) && typeof v[k] === 'object') continue; const x = plainRig(v[k], seen); if (x !== undefined) o[k] = x; }
  return o;
}

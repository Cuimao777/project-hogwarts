// Model catalogue.
const lazy = {
  unicorn: async (v) => { const m = await import('./heroes.js'); return { build: (l) => m.buildUnicorn(l, v), look: (r, c) => m.unicornLook(r, c || v), scale: v === 'foal' ? 0.62 : 1 }; },
  thestral: async () => { const m = await import('./thestral.js'); return { build: m.buildThestral, look: m.thestralLook }; },
  hippogriff: async () => { const m = await import('./hippogriff.js'); return { build: m.buildHippogriff, look: (r, i) => m.hippogriffLook(r, i ?? 0) }; },
  deer: async (v) => { const m = await import('./beasts.js'); return { build: (l) => m.buildDeer(l, v === 'stag'), look: (r) => m.deerLook(r, v === 'stag') }; },
  cat: async (v) => { const m = await import('./beasts.js'); return { build: (l) => m.buildCat(l, v), look: (r, i) => m.catLook(r, i ?? 0, v) }; },
  rabbit: async () => { const m = await import('./beasts.js'); return { build: m.buildRabbit, look: m.rabbitLook }; },
  centaur: async () => { const m = await import('./wild.js'); return { build: m.buildCentaur, look: (r, i) => m.centaurLook(r, i ?? 0) }; },
  spider: async () => { const m = await import('./wild.js'); return { build: m.buildSpider, look: (r, o) => m.spiderLook(r, o) }; },
  curledcat: async () => { const [m, c] = await Promise.all([import('./beasts.js'), import('./sleepcat.js')]); return { build: (l) => c.buildCurledCat(l && !l.length ? [] : undefined), look: (r, i) => c.sleepCatLook(r, i === undefined || i === 1 ? null : m.catLook(r, i)) }; },
};
export const get = (k, v) => lazy[k](v);

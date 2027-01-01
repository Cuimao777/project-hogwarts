// Registry of room builders. Each module exports { builders: [{name, match(planRoom), opts?(planRoom), build(room, W)}], doors?(W),
// prewarm?(ctx) starts CPU work in the background, warm?(E, bindings) starts shader compilation }.

const MODULES = [
  ['hall', (r) => r.id === 'great_hall'],
  ['entrance', (r) => r.id === 'entrance_hall'],
  ['chamber', (r) => r.id === 'high_table_chamber'],
  ['study', (r) => r.id === 'hero_study'],
  ['gryffindor', (r) => r.id === 'gryffindor_common'],
  ['slytherin', (r) => r.id === 'slytherin_common'],
  ['ravenclaw', (r) => r.id === 'ravenclaw_common'],
  ['hufflepuff', (r) => r.id === 'hufflepuff_common'],
  ['dorms', (r) => r.kind === 'dorm'],
];

export async function loadBuilders(ctx, rooms) {
  const BUILDERS = [], over = [];
  const want = MODULES.filter(([, m]) => rooms.some(m));
  const mods = await Promise.all(want.map(async ([n]) => {
    try { const m = (await import(`./rooms/${n}.js`)).default; try { m.prewarm?.(ctx); } catch (e) { console.warn('[halls] prewarm', n, e); } return m; }
    catch (e) { ctx.error(new Error(`halls: cannot load rooms/${n}.js: ${e.stack || e}`)); return null; }
  }));
  for (const m of mods) { if (!m) continue; BUILDERS.push(...m.builders); if (m.doors) over.push(m.doors); }
  const warm = (E, bindings) => { for (const m of mods) if (m?.warm) { try { m.warm(E, bindings); } catch (e) { console.warn('[halls] warm', e); } } };
  return { BUILDERS, warm, doorOverrides: (W) => Object.assign({}, ...over.map((f) => f(W))) };
}

const late = (w) => (w.hour < 12 ? w.hour + 24 : w.hour);

export function roomOptions(r) {
  if (r.kind === 'dorm') return { range: [12, 7, 4], vWeight: 2.2, pool: 'dorm_' + r.house, levelFn: (v, w) => Math.max(v, r.underground ? 0.45 : w.night > 0.5 ? 0.3 : 0.2) };
  if (r.kind === 'common') return { range: r.id === 'ravenclaw_common' ? [220, 120, 40] : [70, 45, 30], farLights: r.id === 'ravenclaw_common', levelFn: (v, w) => Math.max(v, r.underground ? 0.7 : late(w) < 25 ? 0.55 : 0.4) };
  if (r.id === 'hero_study') return { range: [320, 260, 60], farLights: true, levelFn: (v, w) => Math.max(v, 0.6 + 0.4 * w.night) };
  if (r.id === 'great_hall') return { range: [260, 200, 60], farLights: true };
  if (r.id === 'entrance_hall') return { range: [120, 90, 45], farLights: true, levelFn: (v) => Math.max(v, 0.6) };
  return { range: [60, 45, 25], levelFn: (v) => Math.max(v, 0.5) };
}

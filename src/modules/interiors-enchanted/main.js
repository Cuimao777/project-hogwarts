import { createKit } from './kit/materials.js';
import { createShared } from './shared.js';
import { warmBaker } from './paint/baker.js';

export async function create(ctx, L, api) {
  const only = ctx.params.get('ench');
  const want = (k) => !only || only.split(',').includes(k);
  const timing = {};
  const timed = async (k, fn) => { const t = performance.now(); try { return await fn(); } finally { timing[k] = Math.round(performance.now() - t); } };
  if (want('portraits')) warmBaker(ctx.gpu).catch(() => {});
  const mods = [['portraits', './portraits/index.js', 'createPortraits', L.portraits, api.portraits], ['armour', './armour/index.js', 'createArmour', L.armour, api.armour], ['ror', './ror/index.js', 'createRequirement', L.requirement, api.requirement]].filter((m) => want(m[0]));
  const imports = mods.map((m) => import(m[1]).catch((e) => { ctx.error(e); return null; }));
  const kit = await timed('kit', () => createKit(ctx));
  const S = createShared(ctx);
  S.timing = timing;
  const parts = {}, list = [];
  let started = false;
  const begin = (p) => { try { p.start?.(); p.conform?.(); } catch (e) { ctx.error(e); } };
  const load = async ([key, , fn, arg, svc], i) => {
    try {
      const m = await imports[i]; if (!m) return;
      const p = await timed(key, () => m[fn](ctx, arg, kit, S, svc));
      p.errors = 0;
      parts[key] = p; list.push(p);
      if (started) begin(p);
    } catch (e) { ctx.error(e); }
  };
  // Painting the sitters needs long shader compiles; in live play they finish in the background.
  const defer = (!ctx.isCapture && !ctx.params.has('enchsync')) || ctx.params.has('enchdefer');
  await Promise.all(mods.map((m, i) => {
    const p = load(m, i);
    if (m[0] !== 'portraits') return p;
    api.portraits.ready = p.then(() => !!parts.portraits);
    return defer ? null : p;
  }));
  addViews(ctx, L);
  ctx.stats('extraParticles_enchanted', () => S.particles);
  if (ctx.isCapture || ctx.params.has('enchdebug')) ctx.services.provide('enchantedDebug', { parts, kit, S, L, timing });
  // one failing subsystem must not take the others down
  const run = (p, hook, dt) => {
    if (!p[hook] || p.errors > 5) return;
    try { p[hook](dt); } catch (e) { p.errors++; ctx.error(e); }
  };
  return {
    start() { started = true; for (const p of list) begin(p); },
    update(dt) { S.update(dt); for (let i = 0; i < list.length; i++) run(list[i], 'update', dt); },
    lateUpdate(dt) { for (let i = 0; i < list.length; i++) run(list[i], 'lateUpdate', dt); S.cut = false; },
  };
}

function addViews(ctx, L) {
  const at = (s, out, side, y) => [s.pos[0] + s.normal[0] * out + s.normal[2] * side, y, s.pos[2] + s.normal[2] * out - s.normal[0] * side];
  const well = ctx.plan.room('stair_well');
  if (well) {
    const [cx, cz] = well.center, y = well.y;
    ctx.addViewpoint('ench_well_portraits', { position: [cx - 10.5, y + 25.9, cz + 4.5], target: [cx - 15, y + 26.8, cz + 8.5], fov: 70, interior: true, room: 'stair_well', label: 'Portraits of the stair well' });
    ctx.addViewpoint('ench_well_wide', { position: [cx + 4, y + 3, cz - 5.2], target: [cx + 15, y + 6, cz - 11.2], fov: 72, interior: true, room: 'stair_well', label: 'Stair well galleries' });
  }
  const g = L.portraits.find((s) => s.room === 'keep.7.8' && s.normal[0] < -0.5) || L.portraits.find((s) => s.room !== 'stair_well');
  if (g) ctx.addViewpoint('ench_gallery', { position: at(g, 4.5, 2.0, g.floorY + 1.8), target: at(g, 0, 0, g.floorY + 2.4), fov: 62, interior: true, room: g.room, label: 'Portrait gallery' });
  const a = L.armour.filter((s) => s.room === 'armour_gallery')[4];
  if (a) ctx.addViewpoint('ench_armour', { position: at(a, 3.2, 3.5, a.pos[1] + 1.7), target: at(a, 0, -1, a.pos[1] + 1.3), fov: 60, interior: true, room: a.room, label: 'Enchanted armour' });
}

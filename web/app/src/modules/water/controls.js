// Sandbox controls and review viewpoints.

export function addControls(ctx, W) {
  const T = W.tune, B = W.boats;
  const range = (k, label, min, max, step = 0.05) => ctx.control(k, { type: 'range', label, min, max, step, get: () => T[k], set: (v) => { T[k] = +v; W.state.forced = true; } });
  ctx.control('reflections', { type: 'toggle', label: '湖面倒影 Planar reflections', get: () => T.reflections, set: (v) => { T.reflections = !!v; } });
  range('reflScale', '倒影分辨率 Reflection scale', 0.25, 1, 0.05);
  range('waves', '浪高 Wave height', 0, 3);
  range('chop', '细浪 Ripple strength', 0, 2.5);
  range('distort', '倒影扭曲 Reflection distortion', 0, 3);
  range('glitter', '波光 Glitter', 0, 3);
  range('clarity', '清澈度 Clarity', 0.3, 3);
  range('caustics', '焦散 Caustics', 0, 2);
  range('godrays', '水下光束 God rays', 0, 3);
  range('window', '水下视窗 Underwater window', 0, 1);
  range('wobble', '水下折射晃动 Underwater wobble', 0, 3);
  range('shadow', '水下暗影 Submerged shadow', 0, 3);
  range('spray', '浪花飞沫 Storm spray', 0, 2);
  for (const [k, l] of [['mist', '湖面薄雾 Surface mist'], ['leaves', '落叶 Floating leaves'], ['ice', '岸冰 Shore ice']]) {
    ctx.control(k, { type: 'select', label: l, options: [[-1, '自动 Auto'], [0, '关 Off'], [0.5, '50%'], [1, '100%']], get: () => T[k], set: (v) => { T[k] = +v; W.state.forced = true; } });
  }
  const ahead = (d) => { const c = ctx.camera.position, f = ctx.camera.forward, l = Math.hypot(f[0], f[2]) || 1; return [c[0] + (f[0] / l) * d, W.level, c[2] + (f[2] / l) * d]; };
  ctx.control('splash', { type: 'button', label: '水花 Splash ahead', action: () => W.api.splash({ position: ahead(12), radius: 1.5, strength: 1.5 }) });
  ctx.control('swell', { type: 'button', label: '水下涌浪 Submerged swell', action: () => { const p = ahead(50); W.inter.squidAppear({ position: [p[0], -6, p[2]], mode: 'surface', duration: 30, local: true }); } });
  if (B) {
    ctx.control('fleet', { type: 'button', label: '灯船渡湖 Launch lantern fleet', action: () => B.api.fleet(10, 'boat_crossing', { lantern: true, startAt: 0.4 }) });
    ctx.control('clearFleet', { type: 'button', label: '清除船队 Clear launched boats', action: () => B.api.clear() });
    ctx.control('ambientFleet', { type: 'toggle', label: '夜间船队 Evening procession', get: () => B.cfg.ambient, set: (v) => { B.cfg.ambient = !!v; if (!v) for (const b of B.boats.slice()) if (b.ambient) B.api.remove(b.id); } });
    ctx.control('boatSpeed', { type: 'range', label: '船速 Boat top speed', min: 3, max: 25, step: 0.5, get: () => B.cfg.maxSpeed, set: (v) => { B.cfg.maxSpeed = +v; } });
    ctx.control('lantern', { type: 'range', label: '船灯亮度 Lantern brightness', min: 0, max: 20, step: 0.5, get: () => B.cfg.lantern, set: (v) => { B.cfg.lantern = +v; } });
  }
}

export function addViewpoints(ctx, W) {
  const { plan, terrain } = ctx, L = W.level;
  const v = (id, position, target, o = {}) => ctx.addViewpoint('water_' + id, { position, target, fov: 60, ...o });
  const bed = (x, z, up) => [x, Math.min(L - 0.8, terrain.heightAt(x, z) + up), z];
  v('under_castle', [-38, L - 2.5, 215], [24, 98, 142], { fov: 80, label: 'Castle seen from under the lake' });
  v('snell', [-150, L - 4, 220], [-150, 25, 212], { fov: 100, label: "Snell's window" });
  v('shallows', bed(-350, 112, 1.8), bed(-340, 125, 0.5), { fov: 70, label: 'Lakebed shallows' });
  v('shore', [-352, L + 1.7, 86], [-330, L - 0.5, 112], { label: 'Western shore' });
  for (const z of plan.lake.zones || []) {
    const [x, zz] = z.center;
    if (z.id === 'weed_forest') v('weed', bed(x, zz, 4), bed(x + 20, zz + 10, 5), { fov: 70, label: 'Weed forest' });
    if (z.kind === 'village') { const q = W.bed?.village?.view; v('village', q ? q.position : bed(x + 6, zz - 20, 7), q ? q.target : bed(x, zz, 9), { fov: 68, label: 'Merpeople village' }); }
  }
  const w = (plan.windowsOf('slytherin_common') || []).filter((q) => (q.tags || []).includes('underwater')).sort((a, b) => b.width - a.width)[0];
  if (w) { const n = w.normal, d = (w.depth || 1.5) + 3; v('slytherin_window', [w.pos[0] - n[0] * d, w.pos[1] - 0.3, w.pos[2] - n[2] * d], [w.pos[0] + n[0] * 12, w.pos[1], w.pos[2] + n[2] * 12], { fov: 65, interior: true, label: 'Through a Slytherin window' }); }
  const H = plan.harbour, C = H.basin.center;
  v('harbour', [C[0] - 8, L + 3, C[1] + 8], [H.landing[0], L, H.landing[2]], { fov: 65, label: 'Underground harbour' });
  const m = W.boats?.moor.spots.find((s) => s.place === 'shore');
  if (m) {
    const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
    // stand off on the open-water side
    const sd = m.tie && !m.stake ? -Math.sign((m.tie[0] - m.x) * fz - (m.tie[2] - m.z) * fx) || 1 : 1;
    v('boats', [m.x + fx * 6 + fz * 5 * sd, L + 2.2, m.z + fz * 6 - fx * 5 * sd], [m.x, L + 0.4, m.z], { fov: 50, label: 'Moored boats' });
  }
}

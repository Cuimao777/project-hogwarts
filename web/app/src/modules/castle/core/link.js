// Runtime handshake with the interior teams: shows window impostors and fallback door leaves
// only while no real interior is visible behind them.

import { roomOwner, doorOwner } from '../../../world/ownership.js';

export function createLink(ctx, C, M, leaves) {
  const st = { t: 0, manual: new Set(), last: [1e9, 0, 0], map: null, core: null, halls: null, doors: null, n: 0 };
  const recs = C.winRecs.map((w) => ({ ...w, owner: roomOwner(w.room), v: 0, f: 0, mode: 0, cell: null }));

  function bind(core, halls) {
    st.core = core; st.halls = halls; st.map = new Map(); st.doors = new Map();
    const W = core?._world;
    try {
      if (W?.cells) for (const c of W.cells) for (const w of c.windows || []) if (w.see) st.map.set(w.id || w.win?.id, c);
    } catch { st.map.clear(); }
    st.exact = st.map.size > 0;
    for (const r of recs) r.cell = r.owner === 'core' ? st.map.get(r.id) || null : null;
    try {
      if (W?.L?.links) for (const l of W.L.links) if (l.exterior) st.doors.set(l.id, l);
    } catch { /* ignore */ }
  }

  const built = (room, owner) => {
    try {
      if (owner === 'halls') return !!(st.halls?.isBuilt ? st.halls.isBuilt(room) : st.core?.isBuilt?.(room));
      return !!st.core?.isBuilt?.(room);
    } catch { return false; }
  };

  // value written per window: 0 = impostor, 1 = real interior (fades to impostor with distance), 2 = real interior, known live
  function stateOf(r) {
    if (r.owner === 'halls') {
      const H = st.halls?.debug?.byId?.get?.(r.room);
      if (H && H.tierVis) return H.built && H.tierVis[0] && (H.tierVis[1] || H.farLights || ctx.world.night < 0.3) ? 2 : 0;
      return built(r.room, 'halls') ? 1 : 0;
    }
    if (st.exact) {
      const c = r.cell;
      if (c) return c.res && c.res.on ? 2 : 0;
      const W = st.core._world, k = W.custom?.[r.room] || (String(r.room).startsWith('stair_well') ? W.custom?.stair_well : null);
      if (k) { const v = k.visible ?? k.isVisible?.() ?? k.live; return v === undefined ? 1 : v ? 2 : 0; }
      return 0;
    }
    return built(r.room, 'core') ? 1 : 0;
  }

  function leafShown(l, cam) {
    const d = Math.hypot(l.p[0] - cam[0], l.p[1] - cam[1], l.p[2] - cam[2]);
    if (l.gate) return !built(l.room, l.owner);
    if (l.owner === 'halls') {
      const H = st.halls?.debug?.byId?.get?.(l.room);
      if (H && H.tierVis) return !(H.built && H.tierVis[0]);
      return !built(l.room, 'halls');
    }
    if (!st.core) return true;
    if (st.doors.size) {
      const k = st.doors.get(l.id);
      if (!k || k.off) return true; // interiors left this doorway closed
      let has = true; try { if (st.core.getDoor) has = !!st.core.getDoor(l.id); } catch { /* ignore */ }
      return !has || d > 85;
    }
    return !built(l.room, 'core');
  }

  const focus = () => ctx.services.get('requirement')?.viewFocus || ctx.camera.position;
  for (const l of leaves) l.owner = l.door ? doorOwner(l.door) : roomOwner(l.room);

  // the impostor dissolves over a moment when an interior streams in or out
  const fading = new Set();
  let snap = true, hold = 0;
  ctx.events?.on?.('camera:cut', () => { hold = 1.5; st.burst = 4; });
  const write = (r) => M.setWindowBuilt(r.i, r.f <= 0.001 ? 0 : r.mode === 2 ? 2 + r.f : r.f);
  function ease(dt) {
    if (!fading.size) return;
    for (const r of fading) {
      const to = r.v ? 1 : 0, step = dt / (to ? 0.9 : 0.5);
      r.f = to ? Math.min(1, r.f + step) : Math.max(0, r.f - step);
      write(r); if (r.f === to) fading.delete(r);
    }
    M.flushWindows();
  }
  function poll() {
    let core = ctx.services.get('interiors'), halls = ctx.services.get('halls');
    // placeholder interiors have no window openings
    if (core?.placeholder) core = null; if (halls?.placeholder) halls = null;
    if (!core && !halls) return;
    if (core !== st.core || halls !== st.halls) bind(core, halls);
    let live = 0;
    for (const r of recs) {
      if (st.manual.has(r.room)) continue;
      const v = stateOf(r); if (v) live++;
      if (v !== r.v) {
        r.v = v; if (v) r.mode = v;
        if (snap) { r.f = v ? 1 : 0; write(r); } else fading.add(r);
      }
    }
    st.n = live;
    M.flushWindows();
    const cam = focus();
    for (const c of C.caps || []) if (c.batch) c.batch.visible = !built(c.room, roomOwner(c.room));
    for (const l of leaves) { const v = leafShown(l, cam); if (l.v !== v) { l.v = v; l.batch.setVisible(l.i, v); } }
  }

  return {
    poll,
    get live() { return st.n; },
    update() {
      const cam = focus(), moved = Math.hypot(cam[0] - st.last[0], cam[1] - st.last[1], cam[2] - st.last[2]);
      const dt = Math.min(ctx.clock.realDt || 0.016, 0.1);
      st.t -= dt;
      if (moved > 8) { st.burst = 4; hold = 1.5; }
      hold -= dt;
      if (st.t <= 0 || st.burst > 0) {
        st.t = 0.25; if (st.burst > 0) st.burst--; st.last = [cam[0], cam[1], cam[2]];
        // cuts, the moments after them and stills switch at once
        snap = !!ctx.isCapture || st.burst > 0 || moved > 8 || hold > 0;
        if (snap && fading.size) { for (const r of fading) { r.f = r.v ? 1 : 0; write(r); } fading.clear(); }
        poll();
      }
      ease(dt);
    },
    set(room, v) {
      if (v === null || v === undefined) { st.manual.delete(room); for (const r of recs) if (r.room === room) r.v = -1; return; }
      st.manual.add(room); for (const r of recs) if (r.room === room) { fading.delete(r); r.f = v ? 1 : 0; } for (const r of recs) if (r.room === room) M.setWindowBuilt(r.i, v ? 1 : 0); M.flushWindows();
    },
  };
}

// Works out whether a seated character has a table or desk in front of it.
// Explicit agent.tableHeight / agent.atTable win; otherwise furniture colliders are probed once per seat,
// falling back to a guess from the kind of room.

const TABLE_ROOMS = new Set(['classroom', 'library', 'study', 'office']);
const NO_TABLE = new Set(['sofa', 'floor', 'bed', 'stand']);

export function createTableProbe(ctx) {
  const C = ctx.collision && (ctx.collision.world || ctx.collision);
  const plan = ctx.plan;
  const list = [], lo = [0, 0, 0], hi = [0, 0, 0];
  const res = { known: false, has: false, h: 0, edge: 0.34 };

  function topAt(x, z, y0, y1) {
    let best = -1;
    for (let i = 0; i < list.length; i++) {
      const c = list[i], top = c.max[1];
      if (top < y0 || top > y1 || top <= best) continue;
      if (C.topAt(c, x, z) > -Infinity) best = top;
    }
    return best;
  }

  /** Returns {known, has, h, edge} in metres relative to the agent. */
  return function probe(a, sh) {
    res.known = false; res.has = false; res.h = 0; res.edge = 0.34;
    if (NO_TABLE.has(a.seatKind)) { res.known = true; return res; }
    const fx = Math.sin(a.yaw || 0), fz = Math.cos(a.yaw || 0);
    if (C && C.query && C.topAt) {
      const cx = a.x + fx * 0.4, cz = a.z + fz * 0.4;
      lo[0] = cx - 0.7; lo[1] = a.y + 0.2; lo[2] = cz - 0.7; hi[0] = cx + 0.7; hi[1] = a.y + sh + 0.6; hi[2] = cz + 0.7;
      C.query(lo, hi, 1 | 8, list);
      let n = 0;
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c.type === 'ramp' || c.type === 'sphere' || c.dynamic || (typeof c.tag === 'string' && c.tag.startsWith('shell:'))) continue;
        list[n++] = c;
      }
      list.length = n;
      if (n) {
        const y0 = a.y + Math.max(sh + 0.16, 0.62), y1 = a.y + sh + 0.5;
        // a collider spanning the seat itself is the chair's own bounds (or a merged group), not a table
        let m = 0, own = false;
        for (let i = 0; i < n; i++) {
          const c = list[i];
          if (C.topAt(c, a.x, a.z) > -Infinity && c.max[1] > a.y + sh - 0.15) { own = true; continue; }
          list[m++] = c;
        }
        list.length = m;
        let top = -1, d = 0;
        for (let k = 0; k < 8; k++) {
          d = 0.18 + k * 0.06;
          top = topAt(a.x + fx * d, a.z + fz * d, y0, y1);
          if (top > 0) break;
        }
        if (top > 0) {
          // refine the near edge and make sure this is a surface, not a thin rail
          const deep = topAt(a.x + fx * (d + 0.15), a.z + fz * (d + 0.15), y0, y1);
          if (deep > 0) {
            let e = d; for (let k = 0; k < 3; k++) if (topAt(a.x + fx * (e - 0.02), a.z + fz * (e - 0.02), y0, y1) > 0) e -= 0.02;
            res.known = res.has = true; res.h = Math.min(top, deep) - a.y; res.edge = e;
            list.length = 0; return res;
          }
        }
        // a collider under the seat means this furniture is real, so there really is no table
        if (own) res.known = true;
        list.length = 0;
        if (res.known) return res;
      }
    }
    const room = plan && plan.roomAt && a.indoors !== false ? plan.roomAt(a.x, a.y + 0.5, a.z) : null;
    if (room) {
      res.known = true;
      if (room.id === 'great_hall') { res.has = true; res.h = Math.max(0.78, sh + 0.3); res.edge = a.seatKind === 'chair' ? 0.48 : 0.40; }
      else if (TABLE_ROOMS.has(room.kind) && room.id !== 'hero_study') { res.has = true; res.h = room.subject === 'potions' ? 0.9 : Math.max(0.75, sh + 0.29); res.edge = 0.33; }
    }
    return res;
  };
}

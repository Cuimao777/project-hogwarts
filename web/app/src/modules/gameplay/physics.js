// Player-side collision queries layered over ctx.collision.
// Adds: edge support, private fallback floors for rooms nobody furnished, and shell-collider bypass.

export function createPhysics(ctx, svc) {
  const C = ctx.collision.world, plan = ctx.plan, T = ctx.terrain;
  const L = ctx.collision.layers || { world: 1, prop: 8 };
  const SOLID = L.world | L.prop;
  const tmp = [];
  const isShell = (c) => typeof c.tag === 'string' && c.tag.startsWith('shell:');

  const inside = (c, x, y, z, pad = 0) => {
    if (y < c.min[1] - pad || y > c.max[1] + pad) return false;
    if (c.type === 'cylinder' || c.type === 'sphere') return Math.hypot(x - c.center[0], z - c.center[2]) < c.radius + pad;
    return Math.abs(C._lx(c, x, z)) < c.half[0] + pad && Math.abs(C._lz(c, x, z)) < c.half[2] + pad;
  };

  // ---- fallback floors ----
  const furnished = new Map();
  /** Does this room have a real walkable collider near its floor? */
  function hasFloor(r) {
    const hit = furnished.get(r.id), now = ctx.clock.realTime;
    if (hit && (hit.v === C.version || now - hit.t < (hit.f ? 5 : 1))) return hit.f;
    let f = false;
    // Once an interior team has declared the room built, holes in its floor are deliberate.
    if (svc.interiors.isBuilt(r.id) && (svc.live('interiors') || svc.live('halls'))) f = true;
    if (!f)
    for (const [u, v] of [[0, 0], [0.5, 0.4], [-0.5, -0.4], [0.4, -0.5], [-0.4, 0.5], [0.85, 0.85]]) {
      const p = plan.pointInRoom(r, u, v);
      const g = C.groundAt(p[0], p[2], r.y + 1.2, { terrain: false });
      if (g.y > r.y - 1.0 && !(g.collider && isShell(g.collider))) { f = true; break; }
    }
    furnished.set(r.id, { f, v: C.version, t: now });
    return f;
  }

  // Fallback stair ramps and passage floors, indexed lazily.
  let links = null;
  const LC = 16;
  function buildLinks() {
    links = new Map();
    const add = (a, b, w, rooms) => {
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]);
      if (len < 0.5 || Math.abs(b[1] - a[1]) / len > 1.1) return;
      const s = { a, b, w, len, rooms };
      for (let i = Math.floor((Math.min(a[0], b[0]) - w) / LC); i <= Math.floor((Math.max(a[0], b[0]) + w) / LC); i++)
        for (let j = Math.floor((Math.min(a[2], b[2]) - w) / LC); j <= Math.floor((Math.max(a[2], b[2]) + w) / LC); j++) {
          const k = i * 8192 + j; if (!links.has(k)) links.set(k, []); links.get(k).push(s);
        }
    };
    for (const s of plan.stairs) {
      if (s.moving || s.hidden || s.kind === 'spiral') continue;
      for (const f of s.flights) { const pts = [f.from, ...(f.via || []), f.to]; for (let i = 1; i < pts.length; i++) add(pts[i - 1], pts[i], Math.max(0.8, s.width / 2), [f.a, f.b]); }
    }
    // decks, harbour landing and its passage, for as long as nobody has built them
    const probe = (id, p) => { probes.set(id, { p, t: -99, built: false }); return [id]; };
    for (const b of plan.bridges || []) if (b.from && b.to && !b.ground) add(b.from, b.to, b.width / 2, probe('@' + b.id, [(b.from[0] + b.to[0]) / 2, (b.from[1] + b.to[1]) / 2, (b.from[2] + b.to[2]) / 2]));
    const H = plan.harbour;
    if (H?.landing && H.passage?.path) {
      const pp = H.passage.path, L = H.landing, dx = pp[1][0] - L[0], dz = pp[1][2] - L[2], l = Math.hypot(dx, dz) || 1, k = probe('@harbour', L);
      add([L[0] - (dx / l) * 4, L[1], L[2] - (dz / l) * 4], [L[0] + (dx / l) * 2, L[1], L[2] + (dz / l) * 2], 5, k);
      for (let i = 1; i < pp.length; i++) add(pp[i - 1], pp[i], Math.max(1.2, (H.passage.width || 4) / 2), k);
    }
    for (const d of plan.doors) if (d.via && d.via.length > 1 && d.kind !== 'bridge') for (let i = 1; i < d.via.length; i++) add(d.via[i - 1], d.via[i], Math.max(0.8, d.width / 2), [d.a, d.b]);
  }
  /** Height of analytic walkable surfaces other teams registered (helices, odd floors). */
  function providedAt(x, z, maxY) {
    let y = -Infinity;
    const G = C.groundProviders;
    for (let i = 0; i < G.length; i++) { const h = G[i](x, z, maxY); if (h > y && h <= maxY) y = h; }
    return y;
  }
  const terrainAt = (x, z) => (C.heightFn ? C.heightFn(x, z) : -Infinity);
  const probes = new Map();
  const bare = (id) => {
    const q = probes.get(id);
    if (q) {
      const now = ctx.clock.realTime;
      if (now - q.t > 5) { q.t = now; const g = C.groundAt(q.p[0], q.p[2], q.p[1] + 4, { terrain: false }); q.built = g.y > q.p[1] - 4 && !(g.collider && isShell(g.collider)); }
      return !q.built;
    }
    let r = plan.room(id); if (r?.virtual && r.parent) r = plan.room(r.parent); return r ? !hasFloor(r) : false; };
  function linkAt(x, z, maxY, minY) {
    if (!links) buildLinks();
    const l = links.get(Math.floor(x / LC) * 8192 + Math.floor(z / LC));
    let best = -Infinity;
    if (!l) return best;
    for (const s of l) {
      const dx = s.b[0] - s.a[0], dz = s.b[2] - s.a[2];
      const t = ((x - s.a[0]) * dx + (z - s.a[2]) * dz) / (s.len * s.len);
      if (t < -0.3 / s.len || t > 1 + 0.3 / s.len) continue;
      const u = Math.max(0, Math.min(1, t));
      if (Math.hypot(x - s.a[0] - dx * u, z - s.a[2] - dz * u) > s.w) continue;
      const y = s.a[1] + (s.b[1] - s.a[1]) * u;
      if (y <= maxY && y >= minY && y > best && (bare(s.rooms[0]) || bare(s.rooms[1]))) best = y;
    }
    return best;
  }
  const CB = plan.bounds.castle;
  const nearCastle = (x, z) => (x > CB.min[0] - 60 && x < CB.max[0] + 60 && z > CB.min[2] - 60 && z < CB.max[2] + 60) || Math.abs(z) > 5000 || Math.abs(x) > 3500;
  function fallbackAt(x, z, maxY, feetY) {
    if (!nearCastle(x, z)) return -Infinity;
    const r = plan.roomAt(x, feetY + 0.6, z) || plan.roomAt(x, maxY, z) || plan.roomAt(x, feetY + 1.6, z);
    if (r && hasFloor(r)) return -Infinity;
    let y = linkAt(x, z, maxY, feetY - 30);
    // terrain often lies a little under a bare room's floor: lift walkers onto it
    if (r && r.y <= Math.max(maxY, feetY + 1.6) && r.y > y) y = r.y;
    return y;
  }

  const state = { bypass: new Set(), fallback: true };

  function groundAt(x, z, maxY, feetY = maxY - 0.45) {
    let g;
    if (state.bypass.size) {
      let y = -Infinity, col = null;
      let t = C.heightFn ? C.heightFn(x, z) : -Infinity;
      if (!(t <= maxY + 1.0)) t = -Infinity;
      for (const f of C.groundProviders) { const h = f(x, z, maxY); if (h > y && h <= maxY) { y = h; col = null; } }
      for (const c of C.query([x, -1e5, z], [x, 1e5, z], SOLID, tmp)) {
        if (!c.walkable || state.bypass.has(c)) continue;
        const h = C.topAt(c, x, z);
        if (h <= maxY && h > y) { y = h; col = c; }
      }
      if (!(y > t) && !(y > -Infinity && y < t && C.enclosureFn && isFinite(maxY) && C._buried?.(x, z, y, t, maxY, col))) { y = t; col = null; }
      g = { y, collider: col };
    } else g = C.groundAt(x, z, maxY);
    if (!g.collider && C.groundProviders.length && isFinite(g.y) && providedAt(x, z, maxY) >= g.y) { g.provided = true; return g; }
    if (state.fallback && !g.collider) {
      const f = fallbackAt(x, z, maxY, feetY);
      if (f > g.y) return { y: f, collider: null, fallback: true };
    }
    return g;
  }

  /** Ground under a disc: centre first, rim samples keep the player from dropping off ledges early. */
  function support(x, z, maxY, feetY, r) {
    const g = groundAt(x, z, maxY, feetY);
    if (g.y > feetY - 0.25) return g;
    let best = g;
    for (let i = 0; i < 6; i++) {
      const a = i * 1.0472, q = groundAt(x + Math.cos(a) * r, z + Math.sin(a) * r, maxY, feetY);
      if (q.y > best.y + 0.05 && (q.collider || q.fallback || q.provided)) best = q;
    }
    return best;
  }

  function resolve(p, r, h, step) {
    if (!state.bypass.size) return C.resolve(p, r, h, step, SOLID);
    for (const c of state.bypass) c.enabled = false;
    try { return C.resolve(p, r, h, step, SOLID); } finally { for (const c of state.bypass) c.enabled = true; }
  }
  function raycast(o, d, max, o2 = {}) {
    if (state.bypass.size) return C.raycast(o, d, max, { ...o2, filter: (c) => !state.bypass.has(c) });
    return C.raycast(o, d, max, o2);
  }

  /** When placed inside a coarse shell collider, ignore shells of that and adjoining buildings until outside. */
  function updateBypass(p, entering) {
    if (entering) {
      state.bypass.clear();
      for (const c of C.query([p[0] - 0.3, p[1], p[2] - 0.3], [p[0] + 0.3, p[1] + 1.8, p[2] + 0.3], SOLID, []))
        if (isShell(c) && inside(c, p[0], p[1] + 0.9, p[2], 0.3)) state.bypass.add(c);
      if (state.bypass.size) for (const c of C.colliders.values()) if (c.enabled && isShell(c)) state.bypass.add(c);
      return;
    }
    if (!state.bypass.size) return;
    if (plan.roomAt(p[0], p[1] + 1, p[2])) return;
    for (const c of C.query([p[0] - 1, p[1], p[2] - 1], [p[0] + 1, p[1] + 1.8, p[2] + 1], SOLID, []))
      if (state.bypass.has(c) && inside(c, p[0], p[1] + 0.9, p[2], 0.8)) return;
    state.bypass.clear();
  }

  /** Is a standing body at feet position p free of geometry? */
  function clear(p, r = 0.3, h = 1.75) {
    const q = [p[0], p[1], p[2]];
    if (!resolve(q, r, h, 0.45)) return true;
    return Math.hypot(q[0] - p[0], q[2] - p[2]) < 0.05;
  }

  /** Find a standable spot near p. Returns [x,y,z] or null. */
  function findSpot(p, { radius = 6, room = null, up = 1.2, down = 3 } = {}) {
    const test = (x, z) => {
      if (room && plan.geom.shapeSDF(room, x, z) > -0.45) return null;
      const g = groundAt(x, z, p[1] + up, p[1]);
      if (!(g.y > p[1] - down)) return null;
      const q = [x, g.y, z];
      return clear(q) ? q : null;
    };
    let s = test(p[0], p[2]);
    if (s) return s;
    for (let r = 0.6; r <= radius; r += r < 3 ? 0.6 : 1.2) {
      const n = Math.max(8, Math.round(r * 6));
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r; s = test(p[0] + Math.cos(a) * r, p[2] + Math.sin(a) * r); if (s) return s; }
    }
    return null;
  }

  return { C, SOLID, state, groundAt, support, resolve, raycast, updateBypass, clear, findSpot, hasFloor, inside, isShell, T, providedAt, terrainAt };
}

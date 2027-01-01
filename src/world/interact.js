// Registry of interactable objects (doors, candles, books, props, levers, NPCs...).
// Owners register objects; the magic and gameplay modules query and act on them.

/**
 * Interactable: {
 *   id, kind: 'door'|'candle'|'torch'|'book'|'prop'|'breakable'|'secret'|'npc'|'seat'|'container'|'switch'|string,
 *   position: [x,y,z] | () => [x,y,z], radius = 0.5, tags: [], room?,
 *   state: {},                       // free-form, e.g. { lit, open, locked, broken }
 *   actions: { ignite(ctx), extinguish(ctx), levitate(ctx), move(ctx), release(ctx), repair(ctx), open(ctx), close(ctx), unlock(ctx), use(ctx), ... },
 *   prompt?: string
 * }
 * Action ctx: { source:'player'|'npc'|'cinematic', spell?, point?, position?, instigator? }. Return false to refuse.
 */
export class InteractionRegistry {
  constructor(events) { this.events = events; this.items = new Map(); this.grid = new Map(); this.moving = new Set(); this._n = 0; }
  _key(p) { return Math.floor(p[0] / 16) + ',' + Math.floor(p[2] / 16); }
  register(o) {
    const it = { id: o.id || `${o.kind || 'obj'}_${++this._n}`, kind: 'prop', radius: 0.5, tags: [], state: {}, actions: {}, enabled: true, ...o };
    if (this.items.has(it.id)) this.unregister(it.id);
    it.getPosition = typeof it.position === 'function' ? it.position : () => it.position;
    this.items.set(it.id, it);
    if (typeof it.position === 'function' || it.movable) this.moving.add(it);
    else { it._k = this._key(it.position); if (!this.grid.has(it._k)) this.grid.set(it._k, new Set()); this.grid.get(it._k).add(it); }
    return it;
  }
  unregister(id) { const it = typeof id === 'string' ? this.items.get(id) : id; if (!it) return; this.items.delete(it.id); this.moving.delete(it); this.grid.get(it._k)?.delete(it); }
  removeByOwner(owner) { for (const it of [...this.items.values()]) if (it.owner === owner) this.unregister(it); }
  get(id) { return this.items.get(id); }

  _match(it, f) {
    if (!it.enabled) return false;
    if (!f) return true;
    if (typeof f === 'function') return f(it);
    if (f.kind && (Array.isArray(f.kind) ? !f.kind.includes(it.kind) : it.kind !== f.kind)) return false;
    if (f.tag && !it.tags.includes(f.tag)) return false;
    if (f.action && !it.actions[f.action]) return false;
    if (f.room && it.room !== f.room) return false;
    return true;
  }
  /** Objects within radius, sorted by distance: [{item, distance}] */
  query(pos, radius, filter) {
    const out = [];
    const test = (it) => { if (!this._match(it, filter)) return; const p = it.getPosition(); const d = Math.hypot(p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]); if (d <= radius + it.radius) out.push({ item: it, distance: d }); };
    const x0 = Math.floor((pos[0] - radius) / 16), x1 = Math.floor((pos[0] + radius) / 16), z0 = Math.floor((pos[2] - radius) / 16), z1 = Math.floor((pos[2] + radius) / 16);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const s = this.grid.get(x + ',' + z); if (s) for (const it of s) test(it); }
    for (const it of this.moving) test(it);
    return out.sort((a, b) => a.distance - b.distance);
  }
  all(filter) { return [...this.items.values()].filter((it) => this._match(it, filter)); }
  /** First object hit by a ray. */
  raycast(o, d, maxDist = 20, filter) {
    const mid = [o[0] + d[0] * maxDist / 2, o[1] + d[1] * maxDist / 2, o[2] + d[2] * maxDist / 2];
    let best = null;
    for (const { item } of this.query(mid, maxDist / 2 + 2, filter)) {
      const p = item.getPosition(), v = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
      const t = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
      if (t < 0 || t > maxDist) continue;
      const perp = Math.hypot(v[0] - d[0] * t, v[1] - d[1] * t, v[2] - d[2] * t);
      if (perp <= Math.max(item.radius, 0.25) && (!best || t < best.distance)) best = { item, distance: t, point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] };
    }
    return best;
  }
  can(it, action) { return !!(it && it.enabled && it.actions[action]); }
  /** Perform an action. Emits 'interact:<action>' on success. */
  act(it, action, ctx = {}) {
    if (typeof it === 'string') it = this.items.get(it);
    if (!this.can(it, action)) return false;
    let r;
    try { r = it.actions[action]({ source: 'player', ...ctx, item: it }); } catch (e) { console.error(`[interact] ${it.id}.${action}`, e); return false; }
    if (r === false) return false;
    this.events?.emit('interact:' + action, { id: it.id, kind: it.kind, item: it, ...ctx });
    return true;
  }
}

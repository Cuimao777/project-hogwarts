// Navigation graph with dynamic and conditional edges, A* search and change notification.

/**
 * Node: { id, pos:[x,y,z], kind:'room'|'corridor'|'door'|'stair'|'landing'|'outdoor'|'junction'|'poi', room?, building?, floor?, tags?:[] }
 * Edge: { id, a, b, kind:'walk'|'stairs'|'spiral'|'moving'|'door'|'secret'|'outdoor'|'bridge'|'fly'|'swim', cost, length, width,
 *         enabled, oneWay, stairId?, doorId?, condition?: (ctx)=>bool, points?: [[x,y,z]...] intermediate waypoints a->b, state }
 */
export class NavGraph {
  constructor(events) {
    this.events = events;
    this.nodes = new Map();
    this.edges = new Map();
    this.adj = new Map();
    this.version = 0;
    this.context = {};
    this._auto = 0;
    this._pending = [];
  }
  addNode(n) {
    const node = { kind: 'junction', tags: [], ...n, pos: [...n.pos] };
    if (this.nodes.has(node.id)) { Object.assign(this.nodes.get(node.id), node); return this.nodes.get(node.id); }
    this.nodes.set(node.id, node); this.adj.set(node.id, []);
    return node;
  }
  getNode(id) { return this.nodes.get(id); }
  removeNode(id) { for (const e of [...(this.adj.get(id) || [])]) this.removeEdge(e.id); this.nodes.delete(id); this.adj.delete(id); }

  addEdge(a, b, o = {}) {
    const A = this.nodes.get(a), B = this.nodes.get(b);
    if (!A || !B) { console.warn(`[nav] edge ${a} -> ${b}: missing node`); return null; }
    const id = o.id || `${a}>${b}`;
    if (this.edges.has(id)) this.removeEdge(id);
    const pts = [A.pos, ...(o.points || []), B.pos];
    let length = 0; for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    const e = { kind: 'walk', cost: 1, width: 2, enabled: true, oneWay: false, state: 'open', ...o, id, a, b, length: o.length ?? length };
    this.edges.set(id, e); this.adj.get(a).push(e); this.adj.get(b).push(e);
    this._changed(e, 'added');
    return e;
  }
  /** Add a chain of nodes along a polyline and connect them. Returns node ids. */
  addPath(prefix, points, o = {}) {
    const ids = points.map((p, i) => this.addNode({ id: `${prefix}.${i}`, pos: p, kind: o.nodeKind || 'junction', ...(o.node || {}) }).id);
    for (let i = 1; i < ids.length; i++) this.addEdge(ids[i - 1], ids[i], o.edge || {});
    return ids;
  }
  getEdge(id) { return this.edges.get(id); }
  findEdge(a, b) { return (this.adj.get(a) || []).find((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a)); }
  removeEdge(id) {
    const e = this.edges.get(id); if (!e) return;
    this.edges.delete(id);
    for (const n of [e.a, e.b]) { const l = this.adj.get(n); const i = l?.indexOf(e); if (i >= 0) l.splice(i, 1); }
    this._changed(e, 'removed');
  }
  /** Enable/disable an edge. state: 'open'|'closed'|'moving'|'blocked'|'locked' */
  setEdgeEnabled(id, enabled, state = enabled ? 'open' : 'closed') {
    const e = this.edges.get(id); if (!e) return false;
    if (e.enabled === enabled && e.state === state) return true;
    e.enabled = enabled; e.state = state; this._changed(e, state); return true;
  }
  /** Re-target an edge endpoint (moving staircase). */
  reconnect(id, { a, b, points, enabled = true }) {
    const e = this.edges.get(id); if (!e) return null;
    const { id: _i, length, ...rest } = e;
    this.removeEdge(id);
    return this.addEdge(a ?? e.a, b ?? e.b, { ...rest, id, points: points ?? e.points, enabled, state: enabled ? 'open' : 'closed' });
  }
  edgesForStair(stairId) { return [...this.edges.values()].filter((e) => e.stairId === stairId); }
  setCondition(id, fn) { const e = this.edges.get(id); if (e) { e.condition = fn; this._changed(e, 'condition'); } }

  _changed(e, reason) { this.version++; this._pending.push({ id: e.id, a: e.a, b: e.b, reason, stairId: e.stairId, enabled: e.enabled }); }
  /** Flush batched change notifications (engine calls this every frame). */
  flush() {
    if (!this._pending.length) return;
    const changes = this._pending; this._pending = [];
    this.events?.emit('nav:changed', { version: this.version, changes });
  }

  passable(e, from, agent) {
    if (!e.enabled) return false;
    if (e.oneWay && e.a !== from) return false;
    if (e.condition && !e.condition(this.context, agent, e)) return false;
    if (agent?.filter && !agent.filter(e)) return false;
    if (!agent?.allowSecret && e.kind === 'secret') return false;
    if ((e.kind === 'fly' || e.kind === 'swim') && !agent?.[e.kind]) return false;
    return true;
  }
  neighbors(id) { return (this.adj.get(id) || []).map((e) => ({ edge: e, node: this.nodes.get(e.a === id ? e.b : e.a) })); }

  nearest(pos, filter) {
    let best = null, bd = Infinity;
    for (const n of this.nodes.values()) {
      if (filter && !filter(n)) continue;
      const d = (n.pos[0] - pos[0]) ** 2 + ((n.pos[1] - pos[1]) * 3) ** 2 + (n.pos[2] - pos[2]) ** 2;
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  /**
   * A* path. from/to: node id or position. agent: { allowSecret, fly, swim, filter(edge), cost(edge) , ...anything conditions read }
   * Returns { nodes:[id], edges:[edge], points:[[x,y,z]], length, version } or null.
   */
  findPath(from, to, agent = {}) {
    const s = typeof from === 'string' ? this.nodes.get(from) : this.nearest(from);
    const t = typeof to === 'string' ? this.nodes.get(to) : this.nearest(to);
    if (!s || !t) return null;
    const H = (n) => Math.hypot(n.pos[0] - t.pos[0], n.pos[1] - t.pos[1], n.pos[2] - t.pos[2]);
    const g = new Map([[s.id, 0]]), came = new Map(), closed = new Set();
    const heap = [[H(s), s.id]];
    const push = (it) => { heap.push(it); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    while (heap.length) {
      const [, id] = pop();
      if (id === t.id) break;
      if (closed.has(id)) continue; closed.add(id);
      for (const e of this.adj.get(id)) {
        if (!this.passable(e, id, agent)) continue;
        const o = e.a === id ? e.b : e.a;
        const c = g.get(id) + e.length * e.cost * (agent.cost ? agent.cost(e) : 1);
        if (c < (g.get(o) ?? Infinity)) { g.set(o, c); came.set(o, e); push([c + H(this.nodes.get(o)), o]); }
      }
    }
    if (s.id !== t.id && !came.has(t.id)) return null;
    const nodes = [t.id], edges = [];
    let cur = t.id;
    while (cur !== s.id) { const e = came.get(cur); edges.push(e); cur = e.a === cur ? e.b : e.a; nodes.push(cur); }
    nodes.reverse(); edges.reverse();
    const points = [s.pos]; let length = 0;
    edges.forEach((e, i) => { const mid = e.points || []; points.push(...(e.a === nodes[i] ? mid : mid.slice().reverse()), this.nodes.get(nodes[i + 1]).pos); length += e.length; });
    return { nodes, edges, points, length, version: this.version };
  }
  /** True if any edge on the path became impassable. */
  isPathValid(path, agent = {}) { return path.edges.every((e, i) => this.edges.get(e.id) === e && this.passable(e, path.nodes[i], agent)); }

  debugDraw(L) {
    const col = { walk: [0.3, 0.8, 1], stairs: [1, 0.8, 0.2], spiral: [1, 0.6, 0.2], moving: [1, 0.3, 1], door: [0.4, 1, 0.4], secret: [0.7, 0.4, 1], outdoor: [0.5, 0.9, 0.5], bridge: [0.9, 0.9, 0.9] };
    for (const e of this.edges.values()) {
      const pts = [this.nodes.get(e.a).pos, ...(e.points || []), this.nodes.get(e.b).pos].map((p) => [p[0], p[1] + 0.3, p[2]]);
      L.path(pts, e.enabled ? col[e.kind] || [1, 1, 1] : [1, 0.1, 0.1]);
    }
  }
}

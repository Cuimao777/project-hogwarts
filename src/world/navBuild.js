// Builds the navigation skeleton from the master plan.
// Node ids: room nodes use the room id; long corridors add '<room>#<k>'; doors 'door:<id>'; exterior 'ext:<id>'; paths '<pathId>.<k>'.

export function conditionFn(c) {
  if (!c) return undefined;
  return (ctx) => {
    const w = ctx.world; if (!w) return true;
    if (c.nightOnly && w.night < 0.5) return false;
    if (c.notWeekday !== undefined && w.weekday === c.notWeekday) return false;
    if (c.weekday !== undefined && w.weekday !== c.weekday) return false;
    if (c.hours && (w.hour < c.hours[0] || w.hour > c.hours[1])) return false;
    return true;
  };
}

export function buildNav(nav, plan, terrain) {
  const { toWorld } = plan.geom;
  const access = new Map(); // roomId -> [nodeIds]

  for (const r of plan.rooms) {
    if (r.magical) continue;
    const base = { room: r.id, building: r.building, floor: r.floor, tags: r.tags };
    if (r.virtual) { // gallery ring around the well
      const h = r.size[0] / 2 - 2, ids = [];
      [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].forEach(([a, b], i) => {
        const id = i === 1 ? r.id : `${r.id}#${i}`; ids.push(id);
        nav.addNode({ ...base, id, pos: [r.center[0] + a * h, r.y, r.center[1] + b * h], kind: 'landing' });
      });
      ids.forEach((id, i) => nav.addEdge(id, ids[(i + 1) % 8], { width: 3 }));
      access.set(r.id, ids); continue;
    }
    const kind = r.kind === 'corridor' ? 'corridor' : r.kind === 'landing' ? 'landing' : 'room';
    nav.addNode({ ...base, id: r.id, pos: r.centerFloor, kind });
    const ids = [r.id];
    if (r.shape === 'rect' && r.size[0] > 24 && (r.kind === 'corridor' || r.kind === 'hall')) {
      const n = Math.floor(r.size[0] / 2 / 12);
      for (const s of [-1, 1]) { let prev = r.id; for (let i = 1; i <= n; i++) { const p = toWorld(r, s * i * ((r.size[0] / 2 - 3) / n), 0), id = `${r.id}#${s * i}`; nav.addNode({ ...base, id, pos: [p[0], r.y, p[1]], kind }); nav.addEdge(prev, id, { width: Math.min(5, r.size[1]) }); prev = id; ids.push(id); } }
    } else if (r.shape === 'rect' && r.size[1] > 24) {
      const n = Math.floor(r.size[1] / 2 / 12);
      for (const s of [-1, 1]) { let prev = r.id; for (let i = 1; i <= n; i++) { const p = toWorld(r, 0, s * i * ((r.size[1] / 2 - 3) / n)), id = `${r.id}#${s * i}z`; nav.addNode({ ...base, id, pos: [p[0], r.y, p[1]], kind }); nav.addEdge(prev, id, { width: Math.min(5, r.size[0]) }); prev = id; ids.push(id); } }
    }
    access.set(r.id, ids);
  }
  for (const r of plan.rooms) if (r.virtual && r.floor === 0 && r.parent) { nav.addEdge(r.parent, r.id); for (const id of access.get(r.id)) if (id !== r.id) nav.addEdge(r.parent, id); }
  const near = (rid, p) => {
    const ids = access.get(rid); if (!ids) return nav.getNode(rid) ? rid : null;
    let best = ids[0], bd = Infinity;
    for (const id of ids) { const q = nav.getNode(id).pos, d = (q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2; if (d < bd) { bd = d; best = id; } }
    return best;
  };
  nav.accessNode = near;

  // ---- exterior nodes ----
  const ext = (id, pos, o = {}) => nav.addNode({ id: 'ext:' + id, pos, kind: 'outdoor', ...o });
  const g3 = (x, z) => [x, terrain.heightAt(x, z), z];
  for (const c of plan.courtyards) ext(c.id, [c.center[0], c.y, c.center[1]], { tags: ['courtyard'] });
  ext('front_steps', plan.grounds.front_steps.from, { tags: ['entrance'] });
  for (const k of ['front_lawn', 'whomping_willow', 'hogsmeade', 'honeydukes', 'hogs_head', 'hagrid_hut', 'greenhouses', 'quidditch_pitch', 'flying_lawn', 'paddock', 'shore_walk', 'gates', 'station_platform', 'vegetable_patch']) ext(k, plan.anchors[k].pos, { tags: ['poi'] });
  for (const c of plan.forest.clearings) ext(c.id, plan.anchors[c.id].pos, { tags: ['forest'] });

  // ---- doors ----
  for (const d of plan.doors) {
    const pa = d.via?.[0] || d.pos, pb = d.via?.[d.via.length - 1] || d.pos;
    const a = near(d.a, pa), b = near(d.b, pb);
    if (!a || !b) continue;
    const o = { kind: d.kind === 'bridge' ? 'bridge' : d.kind === 'open' || d.kind === 'arch' ? 'walk' : 'door', doorId: d.id, width: d.width, points: d.via || [d.pos] };
    if (d.secret) { o.secret = d.secret; o.house = plan.roomById[d.b]?.house || plan.roomById[d.a]?.house; }
    if (d.id === 'hufflepuff_barrels') o.house = 'hufflepuff';
    if (d.access) o.access = d.access;
    nav.addEdge(a, b, { ...o, id: 'door:' + d.id });
  }
  // ---- stairs ----
  for (const s of plan.stairs) {
    s.flights.forEach((f, i) => {
      const a = near(f.a, f.from), b = near(f.b, f.to);
      const rise = Math.abs(f.to[1] - f.from[1]);
      const o = { id: `${s.id}.${i}`, kind: s.moving ? 'moving' : s.hidden ? 'secret' : s.kind === 'spiral' ? 'spiral' : 'stairs', stairId: s.id, width: s.width, points: [f.from, ...f.via, f.to], cost: s.kind === 'ladder' ? 3 : 1.3 };
      if (s.kind === 'spiral' || s.kind === 'escalator') o.length = rise * 2.2 + 4;
      if (s.conditional) o.condition = conditionFn(s.conditional);
      if (s.secret) o.secret = s.secret;
      if (s.key === 'ravenclaw_stair') o.house = 'ravenclaw';
      nav.addEdge(a, b, o);
      if (s.conditional?.notWeekday !== undefined && s.alternates[0]) { const alt = plan.roomById[s.alternates[0]]; nav.addEdge(a, near(alt.id, f.to), { ...o, id: o.id + '.alt', points: [f.from], condition: conditionFn({ weekday: s.conditional.notWeekday }) }); }
    });
  }
  // ---- secret passages ----
  for (const p of plan.passages) {
    const A = nav.getNode(p.from), B = nav.getNode(p.to); if (!A || !B) continue;
    nav.addEdge(p.from, p.to, { id: p.id, kind: 'secret', passageId: p.id, enabled: !p.blocked, state: p.blocked ? 'blocked' : 'open', width: 1.2 });
  }

  // ---- outdoor paths ----
  const pathNodes = [];
  for (const p of plan.paths) {
    const S = p.samples, step = p.kind === 'road' || S.length > 150 ? 8 : 4; let prev = null, pi = 0;
    for (let i = 0; i < S.length; i += step) {
      const j = Math.min(i, S.length - 1), id = `${p.id}.${i}`;
      const add = (k, nid) => { nav.addNode({ id: nid, pos: S[k], kind: 'outdoor', tags: [p.kind], path: p.id }); if (prev) nav.addEdge(prev, nid, { kind: 'outdoor', width: p.width, points: S.slice(pi + 1, k), cost: p.kind === 'track' ? 1.2 : 1 }); prev = nid; pi = k; pathNodes.push(nav.getNode(nid)); };
      add(j, id);
      if (i + step >= S.length && j !== S.length - 1) add(S.length - 1, `${p.id}.${S.length - 1}`);
    }
  }
  const d2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const nearestPath = (pos, skip) => { let best = null, bd = Infinity; for (const n of pathNodes) { if (n.path === skip) continue; const d = d2(n.pos, pos); if (d < bd) { bd = d; best = n; } } return [best, bd]; };
  for (const p of plan.paths) for (const k of [0, p.samples.length - 1]) {
    const n = nav.getNode(`${p.id}.${k}`), [m, d] = nearestPath(n.pos, p.id);
    if (m && d < 60 && !nav.findEdge(n.id, m.id)) nav.addEdge(n.id, m.id, { kind: 'outdoor', width: 2 });
  }
  const drape = (a, b) => { const n = Math.floor(d2(a, b) / 15), pts = []; for (let i = 1; i < n; i++) pts.push(g3(a[0] + ((b[0] - a[0]) * i) / n, a[2] + ((b[2] - a[2]) * i) / n)); return pts; };
  for (const n of [...nav.nodes.values()]) {
    if (!n.id.startsWith('ext:') || n.tags.includes('courtyard')) continue;
    const [m, d] = nearestPath(n.pos);
    if (m && d < 400) nav.addEdge(n.id, m.id, { kind: 'outdoor', points: drape(n.pos, m.pos) });
  }

  // ---- harbour route ----
  const H = plan.harbour;
  ext('harbour_landing', H.landing, { tags: ['harbour'] });
  ext('harbour_exit', H.exit);
  nav.addEdge('ext:harbour_landing', 'ext:harbour_exit', { id: 'harbour_passage', kind: 'stairs', points: H.passage.path.slice(1, -1), width: 3 });
  nav.addEdge('ext:harbour_exit', 'harbour_walk.0', { kind: 'outdoor' });
  ext('boat_landing', plan.station.landing);
  nav.addEdge('ext:boat_landing', 'ext:harbour_landing', { id: 'boat_crossing', kind: 'swim', points: plan.boatRoute.path, tags: ['boat'] });
  { const [m] = nearestPath(plan.station.landing); nav.addEdge(m.id, 'ext:boat_landing', { kind: 'outdoor' }); }
  nav._pending.length = 0;
  return nav;
}

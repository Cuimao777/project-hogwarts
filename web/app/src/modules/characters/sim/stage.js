// Cinematic staging: arrange crowds on demand and hand them back afterwards.
import { rng, clamp, hashf } from './util.js';
import { segAt, widthAt } from './router.js';

export const STAGES = ['feast', 'class_change', 'courtyard', 'study', 'clear', 'quidditch', 'flying', 'lesson', 'lineup'];

export class Staging {
  constructor(sim) { this.sim = sim; this.active = new Set(); this.n = 0; }

  capture() { for (const h of this.active) for (const a of h.members) if (a.stage === h) a.stage = null; return [...this.active]; }
  restore(list) { for (const h of list) { h.members = []; this.active.delete(h); this.stage(h.name, h.opts, h); } }
  releaseAll(silent) { for (const h of [...this.active]) this.release(h, silent); }

  pick(n, filter, near) {
    let c = this.sim.agents.filter((a) => !a.stage && !a.p.reader && filter(a));
    if (near) c.sort((a, b) => (Math.hypot(a.x - near[0], a.y - near[1], a.z - near[2]) + (a.hidden ? 200 : 0)) - (Math.hypot(b.x - near[0], b.y - near[1], b.z - near[2]) + (b.hidden ? 200 : 0)));
    else c.sort((a, b) => hashf(a.p.clique.id, this.n) - hashf(b.p.clique.id, this.n) || a.id - b.id);
    return c.slice(0, Math.max(0, n));
  }
  take(h, a) { const sim = this.sim; const again = a.stage === h; if (a.stage && a.stage !== h) a.stage.members = a.stage.members.filter((m) => m !== a); sim._drop(a); a.override = null; a.pendingTask = null; a.hidden = false; a.inTunnel = false; a.seated = false; a.asleep = false; a.mode = 'act'; a.task = null; a.shield = 0; a.tableHeight = 0; a.gait = 'walk'; a.stage = h; a.pitch = a.roll = 0; if (!again) h.members.push(a); }

  stage(name, opts = {}, reuse) {
    const sim = this.sim;
    if (!reuse) sim.flush();
    if (typeof opts === 'number') opts = { count: opts };
    opts = opts || {};
    const h = reuse || { id: ++this.n, name, opts, members: [], t: 0 };
    h.members = []; h.evicted = []; h.t = 0; h.ok = true; h.released = false; h.low = h.high = null; h.via = null; h.local = false;
    h.release ||= () => this.release(h);
    Object.defineProperty(h, 'count', { get: () => h.members.length, configurable: true });
    Object.defineProperty(h, 'ids', { get: () => h.members.map((a) => a.id), configurable: true });
    const fn = this['s_' + name];
    if (!fn) { console.warn(`[npcs] unknown stage '${name}'. Known: ${STAGES.join(', ')}`); h.ok = false; h.release = () => {}; return h; }
    this.active.add(h);
    h.R = rng('stage:' + name + (opts.seed || ''));
    fn.call(this, h, opts);
    sim.tierDirty = true; sim._tiers(true);
    sim.lighting.update(0, true);
    if (!reuse) sim.onReset?.();
    return h;
  }

  release(h, silent) {
    if (h.released) return; h.released = true;
    const sim = this.sim; this.active.delete(h);
    if (silent) { for (const a of h.members) a.stage = null; h.members = []; return; }
    for (const a of h.members) {
      if (a.stage !== h) continue;
      a.stage = null; a.faceYaw = null; a.lookW = 0; a.react = null; if (a.gait === 'talk') a.gait = 'walk'; a.mate = a.pal = null;
      if (h.name === 'clear') { a.hidden = !!a._wasHidden; a.snap++; continue; }
      sim.ensurePlan(a);
      const i = sim.desiredIndex(a); a.bi = i; a.block = a.plan[i];
      const t = sim.behave.taskFor(a, a.block);
      // walk away naturally when watched, otherwise slip back
      const walk = h.opts.walkBack ?? (a.seen && !h.opts.instant && h.name !== 'lineup');
      if (h.name === 'lineup') { a.speed = a.vx = a.vz = a.roll = a.slope = 0; a.anim = 'idle'; if (a.dest) a.y = a.dest.pos[1]; }
      if (!walk) { sim._drop(a); a.mode = 'act'; }
      sim.assign(a, t, { instant: !walk });
    }
    if (h.name === 'quidditch') { const g = sim.flight.games.get('quidditch_pitch'); if (g) { g.focus = null; g.tight = false; } }
    for (const a of h.evicted || []) if (a.override?.evicted) { a.override = null; a.bi = -1; }
    h.evicted = null;
    h.members = [];
    sim.lighting.update(0, true);
  }

  evict(h, pred) {
    // move uninvolved occupants out of the staged space
    for (const a of this.sim.agents) if (!a.stage && pred(a)) {
      const sim = this.sim;
      const home = a.p.home; if (!home) continue;
      sim._drop(a); a.mode = 'act';
      a.override = { until: sim.absHour + 3, bi: 0, day: sim.day, sticky: true, anyDay: true, evicted: true }; (h.evicted ||= []).push(a);
      sim.assign(a, { act: sim.hour > 22 || sim.hour < 6 ? 'sleep' : a.p.isStaff ? 'work' : 'dorm', place: home, label: 'Keeping out of the way', temp: true }, { instant: true });
    }
  }

  put(h, a, task) { this.take(h, a); task.noSpill = true; task.staged = true; return this.sim.assign(a, task, { instant: true }); }

  // ------------------------------------------------------------------ scenes
  s_feast(h, o) {
    const sim = this.sim, hall = sim.places.get('great_hall');
    const n = Math.min(o.count ?? 480, hall.seats.length);
    this.evict(h, (a) => a.room === 'great_hall' || a.dest?.place === hall);
    const staff = this.pick(Math.min(o.staff ?? 18, hall.byHouse.staff?.length || 0), (a) => a.p.isStaff && a.p.role !== 'caretaker' && (a.p.senior || a.p.role === 'professor'));
    staff.sort((a, b) => a.id - b.id);
    const head = sim.agents.find((a) => a.p.role === 'headmaster' && !a.stage); if (head && !staff.includes(head) && (hall.byHouse.staff?.length || 0) > 0) { staff.unshift(head); if (staff.length > hall.byHouse.staff.length) staff.pop(); }
    for (const a of staff) this.put(h, a, { act: 'feast', place: 'great_hall', label: 'Feast at the High Table' });
    const houses = Object.keys(hall.byHouse).filter((k) => k !== 'staff' && k !== 'any');
    const per = Math.ceil(n / Math.max(1, houses.length || 4));
    const total = houses.reduce((s, k) => s + hall.byHouse[k].length, 0);
    // fill from the end nearest the focus so partial feasts still look full
    const focus = o.focus && o.position ? o.position[2] : null;
    for (const house of houses.length ? houses : ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff']) {
      const seats = (hall.byHouse[house] || []).slice();
      const z0 = Math.min(...seats.map((s) => s.z));
      // each house keeps to its own table
      const share = houses.length ? Math.min(seats.length, Math.ceil((n * seats.length) / Math.max(1, total))) : per;
      const studs = this.pick(share, (a) => !a.p.isStaff && a.p.house === house);
      // even coverage with natural clumping
      const ph = h.R() * 6;
      const order = seats.map((s) => ({ s, k: focus !== null ? Math.abs(s.z - focus) / 20 + h.R() * 0.8 : h.R() * 0.8 + 0.5 * Math.sin((s.z - z0) * 0.9 + ph + (s.yaw > 0 ? 1.7 : 0)) })).sort((a, b) => a.k - b.k);
      studs.forEach((a, i) => { const s = order[i]?.s; this.put(h, a, { act: 'feast', place: 'great_hall', label: 'Feasting in the Great Hall', spot: s, anyHouse: !houses.length }); });
    }
  }

  s_class_change(h, o) {
    const sim = this.sim, P = sim.plan, S = sim.sched;
    let n = o.count ?? 320;
    h.weather = false;
    let ends;
    const well0 = P.room('stair_well');
    let center = o.position || well0.centerFloor;
    // opts.position is often just the camera: only honour it inside some other part of the castle
    let local = !!o.room;
    if (!local && o.position) { const r = P.roomAt(center[0], center[1], center[2]); local = !!r && r.id !== 'stair_well' && !r.virtual && (o.here || Math.hypot(center[0] - well0.center[0], center[2] - well0.center[1]) > 45); if (local) center = [center[0], r.y, center[2]]; }
    if (!local) center = well0.centerFloor;
    h.pairs = [];
    if (local) {
      ends = this.localPairs(h, o, center);
      if (!ends) h.via = null;
      else if (o.count === undefined) n = 130;
    }
    if (!ends) {
      h.via = null;
      const well = P.room('stair_well');
      const around = P.rooms.filter((r) => !r.virtual && (r.kind === 'classroom' || r.kind === 'study' || r.kind === 'gallery') && r.floor >= 0 && r.floor <= 7 && Math.hypot(r.center[0] - well.center[0], r.center[1] - well.center[1]) < 75 && S.reach(r.id) < 600);
      h.low = ['entrance_hall', ...around.filter((r) => r.floor <= 2).map((r) => r.id)];
      h.high = ['library', 'fat_lady_corridor', 'ror_corridor', ...around.filter((r) => r.floor >= 4).map((r) => r.id)].filter((id) => P.room(id));
      ends = [...h.low, ...h.high];
    }
    h.ends = ends;
    // precompute a pool of origin/destination pairs whose route crosses the focus
    const well = P.room('stair_well');
    for (let i = 0; i < 400 && h.pairs.length < 28 && h.low; i++) {
      let A = h.R.pick(h.low), B = h.R.pick(h.high); if (h.R() < 0.5) [A, B] = [B, A];
      if (A === B) continue;
      const na = sim.router.node(A), nb = sim.router.node(B); if (!na || !nb) continue;
      const tree = sim.router.tree(nb.i, 0); const edges = sim.router.edgePath(tree, na.i); if (!edges) continue;
      let u = na.i, hit = -1, acc = 0, total = edges.reduce((s, e) => s + e.len, 0), stairs = 0;
      for (const e of edges) { u = e.a === u ? e.b : e.a; const nd = sim.router.nodes[u]; acc += e.len; if (e.stair?.inWell) stairs++; if (hit < 0 && (nd.room?.parent === 'stair_well' || nd.room === well)) hit = acc / total; }
      if (hit < 0 || stairs < 1) continue;
      h.pairs.push({ A, B, hit });
    }
    if (!h.pairs.length) for (let i = 0; i < 10; i++) h.pairs.push({ A: 'entrance_hall', B: h.R.pick(['library', 'arithmancy_classroom', 'ror_corridor']), hit: 0.5 });
    const who = this.pick(n, (a) => !a.p.isStaff || a.r1 < 0.15);
    sim._fineBudget = 40; sim.router.space.frame(60);
    for (const a of who) { this.take(h, a); this.flow(h, a, true); }
  }
  /** Origin/destination pairs on opposite sides of a chosen spot, so that every route passes it. */
  localPairs(h, o, center) {
    const sim = this.sim, P = sim.plan, R = sim.router;
    const room = o.room ? P.room(o.room) : P.roomAt(center[0], center[1] + 0.5, center[2]);
    if (o.room && room) center = [room.center[0], room.y, room.center[1]];
    let node = (room && (R.nearestInRoom(room.id, center[0], center[2]) || R.node(room.id))) || R.nearest(center[0], center[1], center[2]);
    if (!node) return null;
    const tree = R.tree(node.i, 0);
    const KINDS = ['classroom', 'corridor', 'study', 'gallery', 'hall', 'disused', 'library', 'landing', 'antechamber'];
    const all = [];
    for (const r of P.rooms) {
      if (r.virtual || r === room || !KINDS.includes(r.kind) || r.id === 'great_hall' || r.id === 'high_table_chamber' || r.tags?.includes('forbidden')) continue;
      const pl = sim.places.peek(r.id); if (!pl || pl.node < 0 || pl.dropped) continue;
      const d = tree.dist[pl.node]; if (d > 12 && d < 160) all.push({ r, d, n: pl.node, k: Math.abs(d - 42) + Math.abs(r.y - node.y) * 2.5 + (r.kind === 'landing' ? 15 : 0) });
    }
    // branch = the neighbour of the focus through which each candidate arrives
    const branchOf = (u) => { let last = u, g = 0; while (u !== node.i && g++ < 500) { const e = R.edges[tree.next[u]]; if (!e) return -1; last = u; u = e.a === u ? e.b : e.a; } return last; };
    const groups = new Map();
    for (const c of all) { const b = branchOf(c.n); if (b < 0) continue; c.b = b; if (!groups.has(b)) groups.set(b, []); groups.get(b).push(c); }
    let G = [...groups.values()].map((L) => { const far = L.filter((c) => c.d > 25); return (far.length ? far : L).sort((a, b) => a.k - b.k).slice(0, 6); }).sort((a, b) => b.length - a.length || a[0].k - b[0].k);
    if (!G.length) return null;
    h.via = node.i; h.viaPos = [node.x, node.y, node.z];
    if (G.length === 1) {
      // a dead end: walkers come in to the far end of this room and leave again
      if (!room) return null;
      const pl = sim.places.get(room.id); if (!pl || pl.node < 0) return null;
      const src = R.nodes[G[0][0].b];
      let far = node, fd = -1;
      for (const q of R.roomNodes.get(room.id) || [node]) { const d = Math.hypot(q.x - src.x, q.z - src.z); if (!q.dead && q.out.length && d > fd) { fd = d; far = q; } }
      let end = [far.x, far.y, far.z];
      if (fd < 8) { const dx = node.x - src.x, dz = node.z - src.z, l = Math.hypot(dx, dz) || 1; end = R.clampToRoom(room, [node.x + (dx / l) * 40, node.y, node.z + (dz / l) * 40], 1.5); if (R.space.solid(room)) end = R.space.snap(room, end[0], end[2]) || [node.x, node.y, node.z]; }
      for (const c of G[0]) { h.pairs.push({ A: c.r.id, B: room.id, hit: 0.8, endB: end, span: c.d }); h.pairs.push({ A: room.id, B: c.r.id, hit: 0.2, endA: end, span: c.d }); }
      h.via = null; h.local = true;
      return G[0].map((c) => c.r.id);
    }
    h.local = true;
    for (let i = 0; i < 60 && h.pairs.length < 24; i++) {
      const gi = i % G.length, gj = (gi + 1 + Math.floor(h.R() * (G.length - 1))) % G.length;
      const A = h.R.pick(G[gi]), B = h.R.pick(G[gj]);
      if (h.pairs.some((p) => p.A === A.r.id && p.B === B.r.id)) continue;
      h.pairs.push({ A: A.r.id, B: B.r.id, hit: A.d / (A.d + B.d), span: A.d + B.d });
    }
    return G.flat().map((c) => c.r.id);
  }
  flow(h, a, initial) {
    const sim = this.sim;
    let pr = h.R.pick(h.pairs), A = pr.A, B = pr.B;
    if (!initial && a.place) { const same = h.pairs.filter((p) => p.A === a.place.id); if (same.length) { pr = h.R.pick(same); A = pr.A; B = pr.B; } else if (a.seen || h.local) { B = a.stageFrom || pr.A; A = a.place.id; if (A === B) B = pr.B; pr = { A, B, hit: 0.5, endB: a.stageEnd }; } }
    a.stageFrom = A; a.stageEnd = pr.endA;
    const task = { act: 'lesson', place: B, label: 'Hurrying between classes', staged: true, noSpill: true, viaGraph: true, via: h.via, hurry: h.R() < 0.12 ? 0.9 : h.R() * 0.3, state: 'walking' };
    task.onArrive = (ag) => { ag.subT = 0; ag.task.again = true; ag.anim = 'idle'; return false; };
    const from = sim.places.get(A), to = sim.places.get(B);
    task.pos = pr.endB ? [pr.endB[0] + (h.R() - 0.5), pr.endB[1], pr.endB[2] + (h.R() - 0.5)] : sim.places.loose(to, h.R(), h.R());
    if (pr.endA) task.from = pr.endA;
    if (initial || a.place?.id !== A) {
      const spread = h.local ? Math.min(0.9, 70 / Math.max(40, pr.span || 100)) : 0.55;
      const off = (h.R() - 0.5) * spread, frac = clamp(pr.hit + off, 0.02, 0.98);
      sim._enRoute(a, task, from, initial ? frac : 0.02);
      if (initial && h.via != null && a.route && a.mode === 'move') {
        // centre the crowd on the actual crossing point of this route
        const r = a.route, k = r.seq.indexOf(h.via);
        if (k >= 0 && k + 1 < r.edgeStart.length) {
          const at = r.edgeStart[k + 1] + off * r.len;
          a.s = clamp(at, 0.5, Math.max(0.5, r.len - 0.5)); a.seg = segAt(r, a.s, 0); a.segMark = r;
          a.lat = Math.min(a.lane * r.hw[a.seg], widthAt(r, a.s, a.seg));
          const tier = a.tier; a.tier = 1; a.gy = undefined; sim._enterSeg(a, r, a.seg);
          if (a.mode === 'move') sim._pose(a, 0.016, false);
          a.tier = tier;
        }
      }
    } else { a.task = null; sim.assign(a, task, { walk: true }); }
    if (a.r2 < 0.4) a.prop = 'book';
  }

  s_courtyard(h, o) {
    const sim = this.sim;
    h.weather = o.weather ?? true;
    let ids = o.place ? [o.place] : o.court ? [o.court] : null;
    if (!ids && o.position) { const d = (p) => Math.hypot(p.center[0] - o.position[0], p.center[2] - o.position[2]); const c = sim.places.list.filter((p) => p.kind === 'courtyard' || p.kind === 'lawn').sort((a, b) => d(a) - d(b))[0]; if (c && c.id !== 'courtyard' && d(c) < c.radius + 25) ids = [c.id]; }
    ids ||= ['courtyard', 'west_court', 'north_court'];
    const main = sim.places.get(ids[0]); if (!main) return;
    const total = o.count ?? (ids.length > 1 ? (main.dressed ? 270 : 220) : Math.round(main.cap * (main.ranked ? 0.6 : 0.8)));
    const weights = ids.map((id, i) => (sim.places.get(id)?.cap || 0) * (i === 0 ? 2.2 : 1));
    const wsum = weights.reduce((a, b) => a + b, 0) || 1;
    for (const id of ids) { const pl = sim.places.get(id); this.evict(h, (a) => a.place === pl && a.mode === 'act'); }
    ids.forEach((id, i) => {
      const pl = sim.places.get(id); if (!pl) return;
      const n = Math.round((total * weights[i]) / wsum);
      const who = this.pick(n, (a) => !a.p.isStaff);
      let k = 0;
      // gather around the court's features (or the requested focus) so the crowd has density and gaps
      const F = o.focus || (pl.dressed ? pl.hub : null), F2 = pl.dressed && !o.focus ? pl.center : F;
      const spread = o.focus ? 14 : 16;
      const score = (g) => (F ? Math.min(Math.hypot(g.x - F[0], g.z - F[2]) * (o.focus ? 1 : 1.2), Math.hypot(g.x - F2[0], g.z - F2[2])) / spread + h.R() * 0.9 - (g.real || g.spots?.[0].real ? 0.5 : 0) - (g.spots ? Math.min(g.spots.length, 5) * 0.08 : 0) : h.R() + Math.hypot(g.x - pl.center[0], g.z - pl.center[2]) / (pl.radius * 2));
      let groups;
      const nWalk = Math.round(n * 0.18), nSolo = Math.round(n * 0.05);
      if (pl.ranked && pl.hubs?.length && !o.focus) {
        // fill a few clusters properly and leave the ground between them open
        const need = n - nWalk - nSolo;
        const hubs = pl.hubs.map((hb, j) => ({ j, hb, k: -hb.w - (hb.core ? 2 : 0) + h.R() * 0.8 + Math.hypot(hb.x - pl.center[0], hb.z - pl.center[2]) / 14 - Math.min(hb.n || 0, 8) * 0.15 })).sort((a, b) => a.k - b.k);
        const live = Math.max(2, Math.min(hubs.length, Math.round(need / 34)));
        const order = new Map(hubs.map((q, j) => [q.j, j]));
        const key = (g) => {
          const o2 = g.hub >= 0 ? order.get(g.hub) : 99, s0 = g.spots[0];
          const tier = o2 < live ? 0 : 1;
          return tier * 100 + (s0.step ? -1 : s0.real ? -1.5 : 0) + (g.rank || 0) * 1.0 + h.R() * 1.2 + (o2 === 99 ? 20 : 0);
        };
        groups = pl.groups.map((g) => [g, key(g)]).sort((a, b) => a[1] - b[1]).map((g) => g[0]);
        // a share of the crowd takes the seats even outside the chosen clusters
        const seats = pl.groups.filter((g) => g.spots[0].real).map((g) => [g, (g.spots[0].step ? -0.8 : 0) + h.R() * 0.8 + Math.hypot(g.x - pl.center[0], g.z - pl.center[2]) / 20]).sort((a, b) => a[1] - b[1]).map((g) => g[0]);
        let sat = 0, onSteps = 0; const first = [];
        for (const g of seats) { if (sat > need * 0.28) break; if (g.spots[0].step) { if (onSteps > need * 0.1) continue; onSteps += g.spots.length; } first.push(g); sat += g.spots.length; }
        const fs = new Set(first);
        groups = [...first, ...groups.filter((g) => !fs.has(g))];
      } else groups = pl.groups.map((g) => [g, score(g)]).sort((a, b) => a[1] - b[1]).map((g) => g[0]);
      for (const g of groups) {
        if (k >= n - nWalk - nSolo) break;
        const real = g.spots[0].real;
        const m = Math.min(g.spots.length, Math.max(2, g.spots.length - (h.R() < (real ? 0.4 : 0.2) ? 1 : 0)));
        if (sim.snowy && g.seated && !real) continue;
        const play = sim.snowy && !g.seated && h.R() < 0.3;
        for (let j = 0; j < m && k < who.length; j++) {
          const s = g.spots[j];
          if (real && (m === 1 || h.R() < 0.2)) this.put(h, who[k++], { act: 'read', place: id, spot: s, label: s.step ? 'Reading on the steps' : `Reading in ${pl.name}` });
          else this.put(h, who[k++], { act: play ? 'snow' : 'chat', place: id, spot: s, label: play ? 'Snowball fight' : s.step ? 'Sitting on the steps' : `Chatting in ${pl.name}`, social: !play });
        }
      }
      let solos = pl.stands.concat(pl.seats).filter((s) => !s.group && !s.owner);
      if (F) solos = solos.map((s) => [s, score(s)]).sort((a, b) => a[1] - b[1]).map((s) => s[0]);
      for (let j = 0; j < nSolo && k < who.length && solos[j]; j++) { const s = solos[j]; const r = h.R();
        if (sim.snowy && !s.real) { if (s.seated) continue; this.put(h, who[k++], { act: r < 0.5 ? 'snow' : 'stroll', place: id, spot: s, label: 'Out in the snow' }); continue; } if (s.view) { this.put(h, who[k++], { act: 'stroll', place: id, spot: s, label: 'Admiring ' + pl.name }); continue; } this.put(h, who[k++], { act: s.seated || r < 0.5 ? 'read' : 'practice', place: id, spot: s, label: s.seated || r < 0.5 ? `Reading in ${pl.name}` : 'Practising spells' }); }
      // strollers cross in twos and threes, walking abreast
      let lead = null, mates = 0, side = 1;
      for (; k < who.length; k++) {
        const a = who[k]; this.take(h, a); a.mate = null; a.pal = null;
        let p0;
        if (lead && mates > 0 && lead.task?.pos) {
          mates--;
          const r = lead.route, q = lead.task.pos; let dx = q[0] - lead.x, dz = q[2] - lead.z; if (r && r.n > 0) { dx = r.dir[0]; dz = r.dir[1]; } const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
          for (const sd of [side, -side]) {
            const o2 = [lead.x + dz * 0.95 * sd, lead.y, lead.z - dx * 0.85 * sd];
            if (!pl.yard || sim.router.space.isFree(pl.yard.g, o2[0], o2[2])) { p0 = o2; a.mate = lead; a.mateSide = sd; lead.pal = a; side = -sd; break; }
          }
        }
        if (!p0) { p0 = this.courtPoint(h, pl); lead = a; mates = h.R() < 0.9 ? 1 + (h.R() < 0.2 ? 1 : 0) : 0; side = 1; }
        a.x = p0[0]; a.y = p0[1]; a.z = p0[2]; a.place = pl; a._roomSet = false; sim._setRoom(a, null); a.snap++; this.cross(h, a, pl);
        if (a.route && a.route.n > 0) a.yaw = Math.atan2(a.route.dir[0], a.route.dir[1]); else if (a.task?.pos) a.yaw = Math.atan2(a.task.pos[0] - a.x, a.task.pos[2] - a.z);
      }
    });
    // a teacher or two looking on
    for (const a of this.pick(ids.length > 1 ? 3 : 1, (a) => a.p.role === 'professor')) { this.take(h, a); a.mate = null; a.pal = null; const p0 = this.courtPoint(h, main); [a.x, a.y, a.z] = p0; a.place = main; a._roomSet = false; sim._setRoom(a, null); a.snap++; this.cross(h, a, main); }
  }
  courtPoint(h, pl) {
    const L = pl.stands.length ? pl.stands : pl.seats; if (!L.length) return pl.center.slice();
    let s = L[Math.floor(h.R() * L.length)];
    if (pl.yard) {
      // keep strollers out of the chat circles and off the benches
      const S = this.sim.router.space;
      for (let i = 0; i < 8; i++) {
        const a = h.R() * 6.283, d = 2.2 + h.R() * 1.5, x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
        if (S.isFree(pl.yard.g, x, z) && S.isFree(pl.yard.g, x + 0.7, z) && S.isFree(pl.yard.g, x - 0.7, z) && S.isFree(pl.yard.g, x, z + 0.7) && S.isFree(pl.yard.g, x, z - 0.7)
          && !pl.groups.some((g) => Math.abs(g.x - x) < 2.2 && Math.abs(g.z - z) < 2.2) && !pl.seats.some((q) => Math.abs(q.x - x) < 1.6 && Math.abs(q.z - z) < 1.6)) return [x, this.sim.places.groundY(x, z, pl.center[1]), z];
        s = L[Math.floor(h.R() * L.length)];
      }
    }
    const x = s.x + 1.2, z = s.z + 0.8; if (pl.yard && !this.sim.router.space.isFree(pl.yard.g, x, z)) return [s.x, s.y, s.z]; return [x, this.sim.places.groundY(x, z, pl.center[1]), z];
  }
  cross(h, a, pl) {
    const L = a.mate && a.mate.stage === h && a.mate.task?.cross && Math.hypot(a.mate.x - a.x, a.mate.z - a.z) < 6 ? a.mate : null;
    let p, speed, pause;
    if (L) {
      const q = L.task.pos, r = L.route; let dx = q[0] - L.x, dz = q[2] - L.z; if (r && r.n > 0) { dx = r.dir[(r.n - 1) * 2]; dz = r.dir[(r.n - 1) * 2 + 1]; } const l = Math.hypot(dx, dz) || 1, sd = (a.mateSide || (a.id % 2 ? 1 : -1)) * 1.0;
      p = [q[0] + (dz / l) * sd, q[1], q[2] - (dx / l) * sd];
      if (pl.yard && !this.sim.router.space.isFree(pl.yard.g, p[0], p[2])) p = [q[0] + sd * 0.5, q[1], q[2]];
      speed = ((L.task.base ?? L.task.speed) * L.pace) / a.pace; pause = L.task.pause;
    } else {
      a.mate = null;
      p = this.courtPoint(h, pl); for (let i = 0; i < 4 && Math.hypot(p[0] - a.x, p[2] - a.z) < pl.radius * 0.6; i++) p = this.courtPoint(h, pl);
      speed = (1.15 + h.R() * 0.3) / a.pace; pause = 0.5 + h.R() * 2;
    }
    const t = { act: 'stroll', place: pl.id, pos: p, stroll: true, cross: true, pause, base: speed, staged: true, noBoost: true, label: `Strolling across ${pl.name}`, speed };
    t.onArrive = (ag) => { ag.task.again = pl; ag.subT = pause + (L ? 0.1 : 0); ag.anim = L || ag.pal ? 'talk' : 'idle'; ag.lookW = 0; return false; };
    a.task = null; this.sim.assign(a, t, { walk: true });
  }

  /** Walking companions keep abreast and chat as they go. */
  keepPairs(h) {
    const B = this.sim.behave, now = this.sim.time;
    for (const a of h.members) {
      const L = a.mate; if (!L || L.stage !== h || !a.task?.cross || !L.task?.cross) continue;
      if (a.mode === 'move' && L.mode === 'move' && !a.react && !L.react) {
        const r = L.route, ahead = r ? (a.x - L.x) * r.dir[L.seg * 2] + (a.z - L.z) * r.dir[L.seg * 2 + 1] : 0;
        a.task.speed = a.task.base * clamp(1 - ahead * 0.35, 0.6, 1.5);
        const ph = Math.floor(now / 4 + L.r1 * 10) % 3;
        const sp = ph === 0 ? a : ph === 1 ? L : null;
        for (const [m, o] of [[a, L], [L, a]]) {
          if (m.gait === 'walk' || m.gait === 'talk') m.gait = m === sp && !this.sim.raining ? 'talk' : 'walk';
          if (sp && m.tier === 0) B.look(m, o.x + Math.sin(o.yaw) * 0.6, o.y + B.eye(o), o.z + Math.cos(o.yaw) * 0.6, 0.7); else m.lookW = 0;
        }
      } else { if (a.gait === 'talk') a.gait = 'walk'; if (L.gait === 'talk') L.gait = 'walk'; }
    }
  }

  s_study(h, o) {
    const sim = this.sim, pl = sim.places.get('hero_study'); if (!pl) return;
    let a = o.id != null ? sim.byId.get(o.id) : sim.agents.find((a) => a.p.reader === 1) || sim.agents.find((a) => !a.p.isStaff);
    if (!a) return;
    if (pl.hero?.owner && pl.hero.owner !== a) { const prev = pl.hero.owner; if (prev.stage) prev.stage.release(); else this.evict(h, (q) => q === prev); }
    if (a.stage) a.stage.release();
    this.put(h, a, { act: 'window', place: 'hero_study', label: 'Reading by the window' });
    a.anim = 'read'; a.prop = 'book';
    // staged reading runs on its own clock: a page turns about five seconds in
    if (a.hero) { a.hero = { ...a.hero, t: 4.5 }; h.reader = a; }
  }

  s_clear(h, o) {
    h.center = o.position || o.pos || this.sim.cam.slice(); h.radius = o.radius ?? 30; h.room = o.room || null;
    this.sweep(h);
  }
  sweep(h) {
    for (const a of this.sim.agents) {
      if (a.stage || a.hidden) continue;
      const inside = h.room ? a.room === h.room : Math.hypot(a.x - h.center[0], a.y - h.center[1], a.z - h.center[2]) < h.radius;
      if (inside) { a._wasHidden = a.hidden; a.hidden = true; a.stage = h; a.cleared = true; h.members.push(a); if (a.shield) this.sim.behave.dropShield(a); }
    }
  }

  s_quidditch(h, o) {
    const sim = this.sim, pl = sim.places.get('quidditch_pitch'); if (!pl) return;
    this.evict(h, (a) => a.place === pl);
    const teams = o.teams || ['gryffindor', 'slytherin'];
    teams.forEach((t, side) => { for (const p of sim.pop.teams[t] || []) { const a = sim.agents[p.id]; if (a.stage || (p.position === 'reserve' && !o.reserves)) continue; this.put(h, a, { act: 'match', place: 'quidditch_pitch', side, label: 'Quidditch over the pitch' }); } });
    const g = sim.flight.game(pl); g.focus = o.focus || null; g.tight = true;
    if (!o.focus) {
      // open with an attack under way in midfield
      g.poss = h.R() < 0.5 ? 0 : 1; g.u = (g.poss ? -1 : 1) * 35; g.v = 0; g.h = 14; g.tu = g.u; g.tv = 0; g.th = 14; g.timer = 0; g.score = [0, 0]; g.ball = null;
      sim.flight._ball(g, 0);
      for (const a of h.members) { const f = a.fl; if (f && f.phase === 'air') { sim.flight._target(a, f, 0); a.x = f.tx; a.y = f.ty; a.z = f.tz; if (f.role !== 'keeper') { const [x, z] = pl.field.F.w(g.u + (g.poss ? 40 : -40), 0); a.yaw = Math.atan2(x - a.x, z - a.z); } } }
      sim.flight._ball(g, 0);
    }
    if (o.focus) { const [u, v] = pl.field.F.l(o.focus[0], o.focus[2]); g.u = g.tu = u; g.v = g.tv = v; g.h = g.th = Math.max(6, o.focus[1] - pl.field.y); for (const a of h.members) { const f = a.fl; if (f && f.role !== 'keeper') { sim.flight._target(a, f, 0); a.x = f.tx; a.y = f.ty; a.z = f.tz; } } }
    pl.grandFocus = o.focus || null;
    const fans = this.pick(o.crowd ?? (pl.grand ? 600 : 120), (a) => !a.p.isStaff && !a.p.team && (!pl.grand || teams.includes(a.p.house) || h.R() < 0.5));
    for (const a of fans) this.put(h, a, { act: 'spectate', place: 'quidditch_pitch', label: 'Watching Quidditch', grand: h.R() < 0.88 });
    pl.grandFocus = null;
  }
  s_flying(h, o) {
    const sim = this.sim, id = o.place || 'flying_meadow', pl = sim.places.get(id); if (!pl) return;
    const coach = sim.agents.find((a) => a.p.role === 'coach' && !a.stage);
    if (coach) this.put(h, coach, { act: 'teach', place: id, subject: 'flying', label: 'Teaching Flying' });
    for (const a of this.pick(o.count ?? 24, (a) => a.p.year === 1)) this.put(h, a, { act: 'flying', place: id, subject: 'flying', label: 'Flying lesson' });
  }
  s_lesson(h, o) {
    const sim = this.sim, id = o.room || o.place || 'charms_classroom', pl = sim.places.get(id); if (!pl) return;
    this.evict(h, (a) => a.room === id);
    const subject = o.subject || pl.room?.subject || 'charms';
    const t = sim.agents.find((a) => a.p.subject === subject && !a.stage) || sim.agents.find((a) => a.p.role === 'professor' && !a.stage);
    if (t) this.put(h, t, { act: 'teach', place: id, subject, label: 'Teaching' });
    const c = sim.pop.cohorts[(o.cohort ?? 9) % 28];
    for (const p of c.members.slice(0, o.count ?? 40)) { const a = sim.agents[p.id]; if (!a.stage && !p.reader) this.put(h, a, { act: 'lesson', place: id, subject, label: 'In class' }); }
  }
  /** A posed row of characters for inspection: opts { position, yaw, poses:[anim], spacing } */
  s_lineup(h, o) {
    const sim = this.sim;
    const c = o.position || sim.places.get('front_lawn').center, yaw = o.yaw ?? 0, sp = o.spacing ?? 1.3;
    const poses = o.poses || ['idle', 'talk', 'read', 'cast', 'cheer', 'sit', 'write', 'lookup'];
    const pl = sim.behave.outPlaceNear(c);
    const room = sim.plan.roomAt(c[0], c[1] + 0.5, c[2]);
    const place = room ? sim.places.get(room.id) : pl;
    let who;
    if (o.ids) who = o.ids.map((i) => sim.byId.get(i)).filter(Boolean);
    else if (o.staff) who = sim.agents.filter((a) => a.p.senior).slice(o.offset || 0, (o.offset || 0) + poses.length);
    else { const hs = ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'], used = new Set(); who = poses.map((_, i) => { const L = sim.agents.filter((a) => !a.p.isStaff && !a.p.reader && a.p.house === hs[i % 4] && a.p.year === 2 + ((i * 3 + (i >> 2)) % 6) && !a.stage && !used.has(a)); const a = L[(i * 7 + (o.offset || 0)) % Math.max(1, L.length)]; used.add(a); return a; }); }
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    who.forEach((a, i) => {
      if (!a) return;
      const off = (i - (who.length - 1) / 2) * sp; let x = c[0] + rx * off, z = c[2] + rz * off;
      const y = room ? room.y : sim.groundAt(x, z, Math.abs(c[1] - sim.terrain.heightFast(c[0], c[2])) < 0.8 ? sim.terrain.heightFast(x, z) : c[1]);
      const pose = poses[i % poses.length]; const [anim, flag] = pose.split(':');
      const seated = flag === 'sit' || ['sit', 'eat', 'write'].includes(anim) && flag !== 'stand';
      this.put(h, a, { act: 'chat', place: place.id, pos: [x, y, z], label: 'Posing', onArrive: (ag) => {
        ag.yaw = yaw + (o.turn || 0); ag.anim = anim; ag.seated = seated; ag.seatHeight = seated ? 0.45 : anim === 'sleep' ? 0 : 0; ag.seatKind = seated ? 'bench' : 'stand'; ag.hidden = false; ag.asleep = false;
        ag.prop = { read: 'book', cast: 'wand', write: 'quill', receive: 'letter', shield: 'wand' }[anim] || null; ag.task.hold = true; ag.outfit = o.outfit || ag.outfit; if (o.outfit) ag.outfit = o.outfit; else sim.behave.dress(ag);
        if (anim === 'walk' || anim === 'run' || anim === 'sneak') { ag.speed = anim === 'run' ? 3.6 : anim === 'sneak' ? 1.2 : 1.5; ag.vx = Math.sin(ag.yaw) * ag.speed; ag.vz = Math.cos(ag.yaw) * ag.speed; }
        if (o.energy !== undefined) ag.energy = o.energy;
        if (flag === 'floor') { ag.seated = true; ag.seatKind = 'floor'; ag.seatHeight = 0.12; }
        if (flag === 'stairs') ag.slope = 0.6;
        if (anim === 'fly') { ag.y += 1.2; ag.prop = 'broom'; ag.speed = 10; ag.vx = Math.sin(ag.yaw) * 10; ag.vz = Math.cos(ag.yaw) * 10; ag.roll = 0.25; }
        return false; } });
    });
  }

  update(dt) {
    for (const h of this.active) {
      h.t += dt;
      if (h.opts.duration && h.t > h.opts.duration) { this.release(h); continue; }
      if (h.name === 'clear') { if ((this.sim.frame & 7) === 0) this.sweep(h); for (const a of h.members) a.hidden = true; continue; }
      if (h.name === 'study' && h.reader?.hero && h.reader.stage === h) h.reader.hero.t = 4.5 + h.t;
      if (h.name === 'courtyard' && (h.pairT = (h.pairT || 0) - dt) <= 0) { h.pairT = 0.3; this.keepPairs(h); }
      if (h.name === 'class_change' || h.name === 'courtyard') {
        let budget = 6;
        for (const a of h.members) {
          if (budget <= 0) break;
          if (a.mode === 'act' && a.task && !a.react) {
            if (a.task.again) { a.subT -= dt; if (a.mate && a.mate.stage === h && a.mate.mode === 'act' && a.subT > -6) continue; if (a.subT <= 0) { budget--; if (h.name === 'class_change') this.flow(h, a, false); else this.cross(h, a, a.task.again); } }
            else if (h.name === 'class_change') { budget--; this.flow(h, a, false); }
          }
        }
      }
    }
  }
}

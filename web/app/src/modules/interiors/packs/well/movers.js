// Moving staircases: rigid, weighty motion with carrying colliders and live nav reconnection.
import * as M from './geom.js';

const TAG = 'int:stair_well:moving';
const UNLATCH = 0.7, DOCK = 0.9, LIFT = 0.12;

/** Heavy travel curve: slow to gather way, long braking run. */
export function heavy(t) {
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  // asymmetric: accelerate over the first 35%, cruise, decelerate over the last 45%
  const a = 0.35, d = 0.45, v = 1 / (1 - a / 2 - d / 2);
  const sm = (x) => x * x * x - 0.5 * x * x * x * x; // integral of smoothstep
  if (t < a) return v * a * sm(t / a);
  if (t > 1 - d) return 1 - v * d * sm((1 - t) / d);
  return v * (a / 2 + (t - a));
}

export function createMovers(well) {
  const { W, model, w3, ox, oy, oz } = well, C = W.C, nav = W.nav, hub = W.hub;
  well.movers = []; well.dynCols = 0;
  const others = (f) => {
    const out = [];
    for (const g of model.flights) if (g !== f) out.push(g.swept || g.poses[0].occ);
    for (const Lv of model.levels) for (const d of Lv.docks) if (d.own?.length) out.push(M.group(d.own.map((p) => M.flatSlice(p, Lv.y, 0, 1.9))));
    return out;
  };

  for (const f of model.flights) {
    if (!f.moving || !f.st) continue;
    const sh = f.sh, Mo = f.motion, below = others(f);
    const samples = [0, 0.25, 0.5, 0.75, 1].map((u) => M.motionPose(Mo, u));
    const danger = (s0, s1, y0) => samples.some((P) => {
      const n = Math.max(1, Math.ceil((s1 - s0) / 2.5)), sl = [];
      for (let i = 0; i < n; i++) sl.push(M.flatSlice(M.sliceQuad(sh, P, Math.max(0.4, s0 + ((s1 - s0) * i) / n), Math.min(sh.len - 0.4, s0 + ((s1 - s0) * (i + 1)) / n), 0.3), P.y + y0, 0.2, 1.0));
      const g = M.group(sl);
      return below.some((o) => M.clash(g, o));
    });

    // ---- local collider set
    const parts = []; // {type, c:[x,y,z], half, yaw, walk, gate}
    const cuts = [], guards = [];
    for (const p of sh.parts) {
      const split = (s0, s1, depth) => {
        const y0 = sh.at(s0)[1], y1 = sh.at(s1)[1];
        const maxLen = p.k === 'a' ? Math.max(1.6, p.r * 0.42) : 1e9;
        if ((s1 - s0 > maxLen) || (y1 - y0 > 1.05 && depth < 4 && danger(s0, s1, y0))) { const m = (s0 + s1) / 2; split(s0, m, depth + 1); split(m, s1, depth + 1); }
        else cuts.push([s0, s1, p.k === 'a']);
      };
      split(p.s0, p.s0 + p.len, 0);
    }
    const piv = f.poses[0].docks.findIndex((d) => d.mode === 'p');
    for (const [s0, s1, arc] of cuts) {
      const a = sh.at(s0), b = sh.at(s1), dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz), ux = dx / len, uz = dz / len;
      const yaw = Math.atan2(-dz, dx), ext = arc ? 0.35 : 0.01, rise = b[1] - a[1];
      const cx = (a[0] + b[0]) / 2, cz = (a[2] + b[2]) / 2;
      if (rise < 0.01) {
        let e0 = 0, e1 = 0;
        const back = piv >= 0 ? f.poses[0].docks[piv].R - Math.sqrt(Math.max(0, f.poses[0].docks[piv].R ** 2 - sh.hw ** 2)) + 0.1 : 0;
        if (piv === 0 && s0 < 0.01) e0 = back; if (piv === 1 && s1 > sh.len - 0.01) e1 = back;
        const sh2 = (e1 - e0) / 2;
        parts.push({ type: 'box', c: [cx + ux * sh2, a[1] - 0.2, cz + uz * sh2], half: [(len + e0 + e1) / 2 + 0.01, 0.2, sh.hw], yaw, walk: true });
      } else if (arc) {
        // extend along the slope so neighbouring chords overlap without gaps
        const k = rise / len;
        parts.push({ type: 'ramp', c: [cx, (a[1] + b[1]) / 2, cz], half: [len / 2 + ext, rise / 2 + ext * k, sh.hw], yaw, walk: true });
      } else parts.push({ type: 'ramp', c: [cx, (a[1] + b[1]) / 2, cz], half: [len / 2 + ext, rise / 2, sh.hw], yaw, walk: true });
      const ng = Math.max(1, Math.ceil(rise / 1.6));
      for (let i = 0; i < ng; i++) for (const sg of [-1, 1]) {
        const o = (sh.hw - 0.1) * sg, nx = uz, nz = -ux, t = (i + 0.5) / ng - 0.5;
        const lo = a[1] + (rise * i) / ng - 0.3, hi = a[1] + (rise * (i + 1)) / ng + 1.05;
        guards.push({ type: 'box', c: [cx + nx * o + dx * t, (lo + hi) / 2, cz + nz * o + dz * t], half: [len / ng / 2 + (arc ? 0.3 : 0), (hi - lo) / 2, 0.08], yaw, walk: false, guard: true });
      }
    }
    // end stops, active only in transit
    for (const e of [0, 1]) {
      const q = sh.at(e ? sh.len - 0.1 : 0.1);
      parts.push({ type: 'box', c: [q[0], q[1] + 0.5, q[2]], half: [0.08, 0.7, sh.hw], yaw: Math.atan2(-q[4], q[3]), walk: false, stop: true });
    }

    const P0 = f.poses[0];
    const cur = { x: P0.x, y: P0.y, z: P0.z, yaw: P0.yaw };
    const tmp = [0, 0, 0];
    const place = (pt, P) => { const c = Math.cos(P.yaw), s = Math.sin(P.yaw); tmp[0] = ox + P.x + pt.c[0] * c + pt.c[2] * s; tmp[1] = oy + P.y + pt.c[1]; tmp[2] = oz + P.z - pt.c[0] * s + pt.c[2] * c; return tmp; };
    for (const pt of parts) {
      pt.col = C.add({ type: pt.type, center: place(pt, cur).slice(), half: pt.half, yaw: cur.yaw + pt.yaw, dynamic: true, walkable: pt.walk, tag: TAG, enabled: !pt.stop, surface: 'stone', userData: { stair: f.id } });
      well.dynCols++;
    }
    // side guards: static sets at each resting pose, a temporary kinematic set while travelling
    const restGuards = f.poses.map((P) => guards.map((g) => { well.cols++; return C.add({ type: 'box', center: place(g, P).slice(), half: g.half, yaw: P.yaw + g.yaw, walkable: false, tag: TAG, enabled: false }); }));
    let live = [];
    const apply = () => { for (const pt of parts) C.move(pt.col, place(pt, cur), cur.yaw + pt.yaw); for (const g of live) C.move(g.col, place(g, cur), cur.yaw + g.yaw); };
    const setGuards = (k) => {
      restGuards.forEach((l, i) => { for (const c of l) c.enabled = i === k; });
      if (k < 0 && !live.length) live = guards.map((g) => ({ ...g, col: C.add({ type: 'box', center: place(g, cur).slice(), half: g.half, yaw: cur.yaw + g.yaw, dynamic: true, walkable: false, tag: TAG }) }));
      if (k >= 0 && live.length) { for (const g of live) C.remove(g.col); live = []; }
    };

    // ---- targets
    const t0 = M.lvId(f.poses[0].b);
    let t1 = M.lvId(f.poses[1].b);
    if (t1 === t0) {
      // same storey, different landing: name the landing node that changed
      t1 = f.poses[1].nb;
      if (t1 === f.poses[0].nb || t1 === t0) {
        const d = f.poses[1].docks[1], id = `${t0}#${f.key}`;
        nav.addNode({ ...nav.getNode(d.node || d.shared.node), id, pos: w3(d.path[1][0], d.y, d.path[1][1]), tags: ['gallery', 'landing'] });
        W.L.nodeSpace.set(id, well.S); well.S.nodes.push(id);
        nav.addEdge(id, f.poses[1].nb, { id: `${id}>${f.poses[1].nb}`, kind: 'walk', width: 2, points: [w3((d.path[1][0] + d.path[2][0]) / 2, d.y, (d.path[1][1] + d.path[2][1]) / 2)] });
        t1 = id;
      }
    }
    const targets = [t0, t1];

    const gates = [];
    for (const pose of f.poses) for (const d of pose.docks) for (const g of d.gates || []) if (!gates.includes(g)) gates.push(g);
    const setGates = (k) => { for (const g of gates) { g.closed = !g.open.includes(k); if (g.col) g.col.enabled = g.closed; } };
    const setStops = (on) => { for (const pt of parts) if (pt.stop) pt.col.enabled = on; setGuards(on ? -1 : m.k); };

    const travel = Math.max(Math.abs(Mo.dyaw) * 6, Math.abs(Mo.dy), Math.hypot(Mo.b[0] - Mo.a[0], Mo.b[1] - Mo.a[1]));
    const T = Math.min(6.4, Math.max(4.4, 3.4 + travel * 0.32));
    const mid = sh.at(sh.len / 2);
    const m = {
      id: f.id, key: f.key, kind: Mo.kind, targets, target: t0, state: 'idle', f, pose: cur, k: 0, to: 0, t: 0, progress: 0,
      duration: UNLATCH + T + DOCK, travelT: T, parts, gates, position: [0, 0, 0], shake: 0,
    };
    const upd = () => { const q = M.xf3(cur, mid); m.position[0] = ox + q[0]; m.position[1] = oy + q[1]; m.position[2] = oz + q[2]; };
    const evalAt = (t) => {
      // t in seconds since start
      const dir = m.to === 1 ? 1 : -1;
      let u = 0, lift = 0;
      if (t < UNLATCH) { const x = t / UNLATCH; lift = LIFT * M.ease(x); m.shake = Math.sin(x * Math.PI); }
      else if (t < UNLATCH + T) { const x = (t - UNLATCH) / T; u = heavy(x); lift = LIFT; m.shake = 0.25 * Math.sin(x * Math.PI); }
      else {
        const x = Math.min(1, (t - UNLATCH - T) / DOCK); u = 1;
        // drop the last few centimetres and rebound once
        lift = x < 0.4 ? LIFT * (1 - (x / 0.4) ** 2) : 0.025 * Math.sin(((x - 0.4) / 0.6) * Math.PI) * (1 - x);
        m.shake = x > 0.4 ? (1 - x) * 1.2 : 0;
      }
      M.motionPose(Mo, dir > 0 ? u : 1 - u, cur);
      cur.y += lift;
      m.progress = Math.min(1, t / m.duration);
    };
    const wire = (k) => { const p = f.poses[k]; nav.reconnect(f.edge, { a: p.na, b: p.nb, points: p.points, enabled: true }); const fl = f.st.flights[0]; if (fl) Object.assign(fl, { path: p.points, na: p.na, nb: p.nb }); };
    const rest = (k) => {
      const p = f.poses[k]; cur.x = p.x; cur.y = p.y; cur.z = p.z; cur.yaw = p.yaw;
      apply(); upd(); m.k = k; m.to = k; m.shake = 0; m.progress = 0; setStops(false); setGates(k);
      well.onMover?.(m, 'rest');
    };
    m.move = (target) => {
      const k = targets.indexOf(target);
      if (k < 0 || m.state === 'moving') return false;
      if (k === m.k) return true;
      m.to = k; m.t = 0; m.phase = 0;
      nav.setEdgeEnabled(f.edge, false, 'moving');
      setGates(-1); setStops(true);
      if (hub) hub.started(m, targets[m.k], target, m.duration); else { m.state = 'moving'; m.target = target; }
      well.onMover?.(m, 'start');
      return true;
    };
    const finish = (quiet) => {
      const k = m.to; rest(k); wire(k);
      if (hub) hub.settled(m, targets[k]); else { m.state = 'idle'; m.target = targets[k]; }
      if (!quiet) well.onMover?.(m, 'end');
    };
    m.update = (dt) => {
      if (m.state !== 'moving' || m.held) return;
      m.t += dt;
      if (m.t >= m.duration) { finish(false); return; }
      evalAt(m.t); apply(); upd();
      if (m.phase === 0 && m.t >= UNLATCH) { m.phase = 1; well.onMover?.(m, 'go'); }
      if (m.phase === 1 && m.t >= UNLATCH + T + DOCK * 0.4) { m.phase = 2; well.onMover?.(m, 'land'); }
      well.onMover?.(m, 'tick', dt);
    };
    /** Jump to rest. A move in progress completes; with nobody aboard an idle stair returns home. */
    m.settle = () => {
      m.held = false;
      if (m.state === 'moving') { finish(true); return; }
      if (m.k !== 0 && !m.occupied()) { m.to = 0; rest(0); wire(0); m.target = t0; m.from = t1; }
    };
    m.occupied = () => {
      const pl = W.ctx?.services?.get('gameplay')?.player;
      if (!pl || !pl.active || !pl.position) return false;
      const q = M.inv(cur, pl.position[0] - ox, pl.position[2] - oz), h = sh.locate(q[0], q[1], 0.6, 1.2);
      return !!h && Math.abs(pl.position[1] - oy - cur.y - h.y) < 2.5;
    };
    m.aboard = m.occupied;
    // automatic shifts leave a stair alone while the player is stepping on or off
    m.busy = () => {
      const pl = W.ctx?.services?.get('gameplay')?.player;
      if (!pl || !pl.active || !pl.position) return false;
      const q = M.inv(cur, pl.position[0] - ox, pl.position[2] - oz), h = sh.locate(q[0], q[1], 1.0, 2.5);
      return !!h && (h.s < 1.5 || h.s > sh.len - 1.5) && Math.abs(pl.position[1] - oy - cur.y - h.y) < 2;
    };
    /** Hold the stair at a fraction of its outward journey (for staging and captures). u<0 releases. */
    m.scrub = (u) => {
      if (u < 0) { m.held = false; if (m.state === 'moving') finish(true); return true; }
      if (m.state !== 'moving') m.move(targets[1 - m.k]);
      m.held = true; m.t = u * m.duration; evalAt(m.t); apply(); upd(); well.onMover?.(m, 'tick', 0.016);
      return true;
    };
    f.mover = m;
    rest(0);
    well.movers.push(m);
    hub?.register(m);
  }
}

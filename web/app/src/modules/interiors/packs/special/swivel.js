// The swivelling staircase. The lower turn is fixed; the upper turn winds about the central column,
// screwing down into the lower one to open the middle landing and back up to reach the top.
import { m4, TAU, clamp, lerp, curve, balustrade } from '../../lib.js';
import { helixY, helixAt } from '../../layout/stairs.js';
import { helixSteps, helixTread, sector } from '../../fabric/stairmesh.js';
import { helixT, hPt, hAng, polar, makeCarrier, ease, wrap, AMBER } from './util.js';
import { shaftGate, insideCore } from './gates.js';
import { star } from './leaves.js';

const DUR = 7;

function turn(c, r0, r1, y0, y1, a0, a1, dir, turns) {
  const base = ((((a1 - a0) * dir) % TAU) + TAU) % TAU, sw = (base < 0.01 || base > TAU - 0.01 ? 0 : base) + turns * TAU;
  const rm = (r0 + r1) / 2, f = Math.min(0.2, 0.9 / (sw * rm));
  return { c, r0, r1, y0, y1, a0, sweep: sw * dir, f0: f, f1: f, steps: Math.round((y1 - y0) / 0.19) };
}
function pathOf(h) {
  const sw = Math.abs(h.sweep), ts = [0, h.f0], n = Math.max(4, Math.ceil((sw * (1 - h.f0 - h.f1)) / (Math.PI / 5)));
  for (let i = 1; i < n; i++) ts.push(h.f0 + ((1 - h.f0 - h.f1) * i) / n);
  ts.push(1 - h.f1, 1);
  return ts.map((t) => hPt(h, t, h.r0 + (h.r1 - h.r0) * 0.55));
}

/** Replace the part of an edge's polyline that lies on the old flight. */
function rewire(K, id, core, old, fresh) {
  const e = K.nav.getEdge(id); if (!e?.points) return;
  const on = (p) => Math.hypot(p[0] - core.c[0], p[2] - core.c[1]) < core.R - 0.3 && Math.abs(p[1] - (helixY(old, helixT(old, p[0], p[2], p[1]) ?? 0))) < 0.6;
  const splice = (pts) => { const i = pts.findIndex(on); if (i < 0) return pts; let j = pts.length - 1; while (j > i && !on(pts[j])) j--; return [...pts.slice(0, i), ...fresh, ...pts.slice(j + 1)]; };
  const { id: _i, length, a, b, ...rest } = e;
  K.nav.addEdge(a, b, { ...rest, id, points: splice(e.points) });
  for (const S of [K.L.nodeSpace.get(a), K.L.nodeSpace.get(b)]) for (const rec of S?.legs || []) if (rec.eid === id) rec.mid = splice(rec.mid);
}

export function setupSwivel(K) {
  const Q = K.stair('swivel_stair'); if (!Q || !K.W.hub) return null;
  const { st, f, core } = Q, hub = K.W.hub;
  if (!f.alt?.branch || core.type !== 'helix' || f.A !== f.lo) return null;
  const old = f.helix, dir = Math.sign(old.sweep);
  const lo = core.stops.find((s) => s.S === f.lo), hi = core.stops.find((s) => s.S === f.hi), mid = core.stops.find((s) => s.S === f.alt.S);
  if (!lo || !hi || !mid) return null;
  const turnsFor = (rise, a0, a1) => { const base = ((((a1 - a0) * dir) % TAU) + TAU) % TAU, rm = (core.r0 + core.R) / 2; let n = 0; while (((base + n * TAU) * rm - 1.8) * 0.95 < rise) n++; return n; };
  const lower = turn(core.c, core.r0, core.R, lo.y, mid.y, lo.a, mid.a, dir, turnsFor(mid.y - lo.y, lo.a, mid.a));
  const upper = turn(core.c, core.r0, core.R, mid.y, hi.y, mid.a, hi.a, dir, turnsFor(hi.y - mid.y, mid.a, hi.a));
  // the moving turn must nest into the fixed one: give both the same pitch
  const pitch = (h) => (h.y1 - h.y0) / (Math.abs(h.sweep) * (1 - h.f0 - h.f1));
  if (Math.abs(Math.abs(lower.sweep) - Math.abs(upper.sweep)) > 0.05 || Math.abs(pitch(lower) - pitch(upper)) > 0.05) return null;

  old.surf.on = false; if (old.landExt) old.landExt.on = false; if (old.guard) old.guard.enabled = false;
  const bb = old.surf.bb;
  lower.surf = K.L.surf.add(bb, (x, z, m) => helixAt(lower, x, z, m), core.id);
  upper.skip = true; lower.flight = f;
  const EXT = 0.6; // landing beyond the head of the moving turn
  const beyond = (x, z, a) => { const dx = x - core.c[0], dz = z - core.c[1], k = wrap(Math.atan2(dz, dx) - a) * dir; return Math.hypot(dx, dz) < core.R + 0.05 && k > -0.02 && k < EXT; };
  core.flights = [lower, upper];
  f.helix = lower;

  const lp = pathOf(lower), up = pathOf(upper);
  rewire(K, f.edge, core, old, [...lp, ...up.slice(1)]);
  rewire(K, f.alt.edge, core, old, lp);

  const T_HI = st.plan.b, T_MID = st.alternates[0];
  const travel = Math.abs(lower.sweep), drop = mid.y - lo.y;
  // k = 0: upper turn in place (leads to the top). k = 1: wound down into the lower turn.
  const S = (K.swivel = { st, f, core, lower, upper, k: 0, goal: 0, dur: DUR });
  // screw motion: rotate back along the fixed flight while descending. The flat landings are crossed in the first and last moments.
  const landA = lower.f1 * travel + upper.f0 * Math.abs(upper.sweep);
  const pose = (k) => {
    const rot = k * travel, run = travel - landA, q = clamp((rot - landA / 2) / run, 0, 1);
    return { rot: -dir * rot, dy: -drop * q };
  };
  let P = pose(0);
  const moved = { ...upper };
  const sync = () => { P = pose(ease(S.k)); moved.a0 = upper.a0 + P.rot; moved.y0 = upper.y0 + P.dy; moved.y1 = upper.y1 + P.dy; };

  // At rest the upper turn is an ordinary surface; in motion a carrier takes over.
  upper.surf = K.L.surf.add(bb, (x, z, m) => helixAt(upper, x, z, m), core.id);
  const topLand = K.L.surf.add(bb, (x, z) => (beyond(x, z, hAng(upper, 1)) ? hi.y : -Infinity), core.id);
  const topGuardA = hAng(upper, 1) + dir * (EXT - 0.05);
  const radial = (a, y) => { const p = polar(core.c, a, core.r0 - 0.05, 0), q = polar(core.c, a, core.R + 0.1, 0); return K.L.colWall([p[0], p[2]], [q[0], q[2]], y, y + 1.1, 0.1, [Math.sin(a) * dir, -Math.cos(a) * dir], 'int:' + core.id); };
  const topGuard = radial(topGuardA, hi.y);
  const car = makeCarrier(K.W, [core.c[0], mid.y, core.c[1]], core.R + 0.1, (x, z) => {
    const y = beyond(x, z, hAng(moved, 1)) ? moved.y1 : helixAt(moved, x, z, Infinity);
    // below the junction the fixed turn takes the rider
    return y > mid.y + 0.02 ? y + 0.005 : -Infinity;
  }, { tag: 'int:swivel:' + st.id, enabled: false });

  const call = () => { if (ctl.state === 'moving') K.toast('楼梯正在转动', 'The staircase is turning'); else if (hub.frozen) K.toast('楼梯被定住了', 'The staircases are frozen'); else hub.move(st.id); };
  const look = { kind: 'swivel', bossMat: 'bronze', emblem: (g) => { g.m('iron'); star(g, 0, 0, 0, 0.15, 8, 0.02); } };
  const gHi = shaftGate(K, core, hi, { id: st.id + '.gate.hi', call, look, prompt: '召唤旋转楼梯 Call the staircase', tags: ['swivel'] });
  const gMid = shaftGate(K, core, mid, { id: st.id + '.gate.mid', call, look, prompt: '召唤旋转楼梯 Call the staircase', tags: ['swivel'] });
  S.gates = [gHi, gMid];


  let segs = null, drum = null, lamp = null;
  const draw = () => {
    if (!segs) return;
    for (const q of segs) {
      // each length of the flight is swallowed as it winds down past the junction
      const under = clamp((mid.y - 0.15 - (q.yTop + P.dy)) / 0.5, 0, 1);
      q.v.show(under < 1 && S.k < 0.999);
      if (under < 1) q.v.at([core.c[0], mid.y + P.dy - under * 0.25, core.c[1]], -P.rot, [1 - under * 0.5, 1, 1 - under * 0.5]);
    }
    drum.at([core.c[0], lo.y, core.c[1]], -P.rot);
    if (lamp) { const q = hPt(moved, 0.6, core.R * 0.6, 2.2); lamp.wx = q[0]; lamp.wy = Math.max(q[1], mid.y + 2.2); lamp.wz = q[2]; }
  };
  const guardA = hAng(upper, upper.f0) + dir * 0.04, guard = radial(guardA, mid.y);
  const rider = () => { const p = K.player(); return p && insideCore(core, p) ? p : null; };
  let ctl;
  const syncGuard = () => {
    const p = rider(), aboard = ctl.state === 'moving' && p && p.position[1] > mid.y + 0.25;
    guard.enabled = !K.testing && S.k > 0.001 && !aboard;
    topGuard.enabled = !K.testing && S.k < 0.001;
  };
  const rest = (instant) => {
    const top = S.k < 0.5;
    S.k = S.goal = top ? 0 : 1; sync();
    car.on = false; car.jump(mid.y + P.dy, -P.rot);
    upper.surf.on = top; topLand.on = top;
    K.edge(f.edge, top); K.edge(f.alt.edge, !top);
    gHi.set(top, instant); gMid.set(!top, instant);
    draw();
  };
  ctl = S.ctl = {
    id: st.id, key: st.key, targets: [T_HI, T_MID], target: T_HI, state: 'idle', position: [core.c[0], mid.y + 1.5, core.c[1]],
    move(t) {
      if (ctl.state === 'moving') return false;
      S.goal = t === T_MID ? 1 : 0;
      if (S.goal === S.k) return true;
      if (K.ctx?.clock.frozen) { hub.started(ctl, ctl.target, t, 0); S.k = S.goal; rest(true); hub.settled(ctl, t); syncGuard(); return true; }
      hub.started(ctl, ctl.target, t, S.dur);
      K.edge(f.edge, false, 'moving'); K.edge(f.alt.edge, false, 'moving');
      gHi.set(false); gMid.set(false);
      upper.surf.on = false; topLand.on = false;
      car.jump(mid.y + P.dy, -P.rot);
      car.on = !!rider();
      return true;
    },
    update(dt) {
      if (ctl.state !== 'moving') return;
      const step = dt / S.dur;
      S.k = S.goal > S.k ? Math.min(S.goal, S.k + step) : Math.max(S.goal, S.k - step);
      sync();
      // only the player rides; NPCs caught on the flight hurry off along their route
      car.on = !!rider();
      car.move(mid.y + P.dy, -P.rot);
      draw();
      if (S.k === S.goal) { rest(false); hub.settled(ctl, ctl.target); syncGuard(); }
    },
    settle() { if (ctl.state === 'moving') { S.k = S.goal; rest(true); hub.settled(ctl, ctl.target); syncGuard(); } },
    busy() { return !!rider() || K.npcsNear(ctl.position, 8).some((n) => { const q = n.position || n.pos; return q && Math.hypot(q[0] - core.c[0], q[2] - core.c[1]) < core.R + 1 && Math.abs(q[1] - mid.y) < 7; }); },
  };
  /** Hold the mechanism part-way (captures). */
  S.pose = (k) => { S.k = clamp(k, 0, 1); sync(); draw(); };
  hub.register(ctl);
  K.ticks.push(syncGuard); K.settles.push(syncGuard);
  K.tests.push((on) => {
    if (on) { ctl.settle(); upper.surf.on = true; topLand.on = true; }
    else upper.surf.on = topLand.on = S.k < 0.5;
    syncGuard();
  });
  rest(true); syncGuard();

  // ---- fixed works
  const cell = K.coreCell(core);
  core.look = { ...(core.look || {}), tread: 'trim_warm', newel: 'trim_dark', soffit: 'stone_warm', land: 'trim_warm', railMat: 'bronze' };
  const H = core.space.h;
  const levers = [[lo, 0.9], [mid, -0.9]].map(([s, off]) => {
    const a = s.a + dir * off, q = polar(core.c, a, 1.5, 0), t = helixT(lower, q[0], q[2], s.y);
    const y = (t === null ? s.y : helixY(lower, t)) + 1.4;
    return { s, p: polar(core.c, a, core.R + 0.08, y), n: [-Math.cos(a), -Math.sin(a)] };
  });
  K.dressCore(core, (g) => {
    g.m('trim_warm'); sector(g, core.c, core.r0 - 0.05, core.R + 0.12, hAng(lower, 1) - dir * 0.02, hAng(upper, upper.f0), mid.y - 0.003, 0.3);
    g.m('bronze').c(0.55);
    g.in(core.c[0], mid.y, core.c[1], -hAng(upper, upper.f0), () => g.bx(core.r0, -0.34, -0.06, core.R + 0.1, 0.012, 0.06));
    // races around the drum
    g.c(0.4); for (const y of [mid.y - 0.9, hi.y - 0.9]) g.lathe([[core.R + 0.1, -0.08], [core.R + 0.05, -0.05], [core.R + 0.05, 0.05], [core.R + 0.1, 0.08]], { x: core.c[0], y, z: core.c[1], seg: 40, inward: true });
    // gear wheel crowning the shaft
    g.torus(core.c[0], lo.y + H - 0.25, core.c[1], core.R * 0.62, 0.07, 40, 6);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.bar(polar(core.c, a, core.r0, lo.y + H - 0.25), polar(core.c, a, core.R * 0.62, lo.y + H - 0.25), 0.08, 0.08); }
    g.c(1);
    for (const L of levers) g.onWall(L.p[0], L.p[1], L.p[2], L.n[0], L.n[1], () => { g.m('bronze').c(0.8).bb(0, 0, 0.03, 0.32, 0.64, 0.1, 0.02); g.c(1); g.m('black').vrect(-0.03, -0.22, 0.03, 0.22, 0.082); });
  });

  K.inits.push(() => {
    if (!cell) return;
    const loc = { ...upper, c: [0, 0], y0: 0, y1: upper.y1 - upper.y0, r1: core.R - 0.08 };
    const U = helixSteps(loc), per = 4;
    segs = [];
    for (let i0 = 0; i0 < U.n; i0 += per) {
      const i1 = Math.min(U.n, i0 + per), t0 = loc.f0 + i0 * U.dt, t1 = loc.f0 + i1 * U.dt, lastSeg = i1 === U.n;
      const path = (r, dy) => curve(6, (u) => hPt(loc, lerp(t0, t1, u), r, dy));
      const v = K.mesh((g) => {
        g.m('trim_pale');
        for (let i = i0; i < i1; i++) { g.jit(0.12); helixTread(g, loc, i, U, false, { ext: 0, side: true, closed: i === i0 || i === i1 - 1 }); }
        g.c(1);
        if (lastSeg) {
          sector(g, [0, 0], core.r0 - 0.05, loc.r1, hAng(loc, 1 - loc.f1), hAng(loc, 1) + dir * EXT, loc.y1, 0.3, 8);
          const a = hAng(loc, 1) + dir * (EXT - 0.08);
          balustrade(g, [polar([0, 0], a, core.r0, loc.y1), polar([0, 0], a, loc.r1, loc.y1)], { style: 'iron', mat: 'bronze', h: 1.0, posts: false });
        }
        g.m('stone_warm').ao(0.75); g.surf(6, 1, (u, w) => hPt(loc, lerp(t0, t1, u), lerp(core.r0 - 0.05, loc.r1, w), -0.42), { facing: [0, -1, 0] }); g.ao(1);
        g.m('bronze').c(0.75);
        g.sweep(path(loc.r1, -0.15), [[-0.05, -0.3], [0.05, -0.3], [0.05, 0.32], [-0.05, 0.32]], { closed: true, caps: true });
        for (let i = 0; i < 3; i++) { const p = hPt(loc, lerp(t0, t1, (i + 0.5) / 3), loc.r1 - 0.06, -0.15); g.ball(p[0], p[1] + 0.33, p[2], 0.05, 6); }
        // brass nosing on the leading tread of each length
        const a = hAng(loc, t0), y = (i0 + 0.6) * U.rise;
        g.in(0, y, 0, -a, () => g.bx(core.r0 + 0.1, -0.03, -0.03, loc.r1 - 0.05, 0.006, 0.03));
      }, cell, { name: 'swivel', pad: 2 });
      segs.push({ v, yTop: mid.y + helixY(loc, t1) });
    }
    drum = K.mesh((g) => {
      g.m('bronze').c(0.7);
      for (let j = 0; j < 6; j++) { const a = (j / 6) * TAU; g.cyl(Math.cos(a) * (core.r0 + 0.01), 0.5, Math.sin(a) * (core.r0 + 0.01), 0.035, 0.035, H - 1.0, 5, 0); }
      for (let y = 2.2; y < H - 1; y += 3) {
        g.lathe([[core.r0, -0.15], [core.r0 + 0.09, -0.1], [core.r0 + 0.09, 0.1], [core.r0, 0.15]], { y, seg: 16 });
        for (let j = 0; j < 12; j++) g.in(0, y, 0, (j / 12) * TAU, () => g.bx(-0.04, -0.08, core.r0 + 0.06, 0.04, 0.08, core.r0 + 0.15));
      }
    }, cell, { name: 'swivel.drum' });
    const rail = K.mesh((g) => balustrade(g, [[core.r0, 0, 0], [core.R + 0.1, 0, 0]], { style: 'iron', mat: 'bronze', h: 1.0, posts: false }), cell, { name: 'swivel.rail' });
    const arms = levers.map((L, i) => {
      const base = m4.compose(L.p, Math.atan2(L.n[0], L.n[1]));
      const arm = K.mesh((g) => { g.m('iron').rod([0, 0, 0.05], [0, 0, 0.42], 0.022, 0.022, 6); g.m('brass').ball(0, 0, 0.45, 0.055, 10); }, cell, { name: 'lever' });
      K.item({
        id: 'swivel.lever' + i, position: [L.p[0] + L.n[0] * 0.35, L.p[1], L.p[2] + L.n[1] * 0.35], radius: 0.5, room: L.s.S.room?.id || L.s.S.id, tags: ['stair', 'swivel'],
        prompt: () => (ctl.state === 'moving' ? '楼梯转动中 The stair is turning' : S.k < 0.5 ? '扳动拉杆，转向中间层 Pull lever: middle floor' : '扳动拉杆，转向顶层 Pull lever: top floor'),
        actions: { use: () => { K.sound('clink', L.p, 0.6); call(); return true; } },
      });
      return (k) => arm.set(m4.multiply(base, m4.compose([0, 0, 0], [lerp(-0.6, 0.6, k), 0, 0])));
    });
    let rk = -1, ak = -1;
    const fittings = (dt) => {
      const want = guard.enabled ? 1 : 0, nk = rk < 0 || dt === undefined ? want : clamp(rk + (want ? 2 : -2) * dt, 0, 1);
      if (nk !== rk) { rk = nk; rail.show(rk > 0.02); rail.at([core.c[0], mid.y - (1 - ease(rk)) * 1.1, core.c[1]], -guardA); }
      const k = ease(S.k); if (k !== ak) { ak = k; for (const a of arms) a(k); }
    };
    fittings(); K.ticks.push(fittings); K.settles.push(() => fittings());
    lamp = K.light(cell, [core.c[0], mid.y + 2, core.c[1]], { i: 8, r: 9, color: AMBER });
    K.light(cell, polar(core.c, mid.a + Math.PI, core.R * 0.6, hi.y + 1.5), { i: 8, r: 9, color: AMBER });
    draw();
  });
  return S;
}

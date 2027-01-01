// Gates that open and close with the calendar, the moon or a moving stair.
import { m4, TAU, lerp, opening } from '../../lib.js';
import * as G from '../../layout/poly.js';
import { helixY } from '../../layout/stairs.js';
import { shaftDoor } from '../../fabric/stairmesh.js';
import { hPt, hAng, polar, MOON, AMBER } from './util.js';
import { gateLeaf, star, crescent, withdraw } from './leaves.js';
import { gateFrame, gateAt } from './doors.js';

/** Is the player inside this stair (shaft or, unless shaftOnly, its access tunnels)? */
export function insideCore(core, p, shaftOnly = false) {
  if (!p) return false;
  const q = p.position || p;
  if (core.c && Math.hypot(q[0] - core.c[0], q[2] - core.c[1]) < core.R + 0.4 && q[1] > core.y0 - 1 && q[1] < core.y1 + 3) return true;
  if (!shaftOnly) for (const l of core.access || []) {
    if (Math.abs(q[1] - l.A.y) > 2) continue;
    for (let i = 1; i < l.pts.length; i++) if (G.segDist(q[0], q[2], l.pts[i - 1], l.pts[i]) < l.width / 2 + 0.2 && !l.A.has(q[0], q[2])) return true;
  }
  return false;
}

/**
 * A barrier with collision in headless runs and a visible leaf once live.
 * o: {id, pos, dir, spec, cell, room, leaf, refuse:[zh,en], call(), prompt}
 */
export function makeGate(K, o) {
  const g = { ...o, open: true, col: K.blocker(o.pos, o.dir, (o.colW || o.spec.w) + 0.3, Math.max(2.6, o.spec.h), 'gate:' + o.id), door: null };
  g.col.enabled = false;
  const occupied = () => { const p = K.player(); return p && Math.abs(p.position[1] - o.pos[1]) < 2 && Math.hypot(p.position[0] - o.pos[0], p.position[2] - o.pos[2]) < 0.7; };
  const apply = (instant) => {
    g.col.enabled = !g.open && !K.testing;
    if (g.door) { K.W.doors.set(g.door, g.open, instant ? 'instant' : 'force'); g.door.rest = g.open; g.door.locked = g.door.state.locked = !g.open; if (g.door.item) g.door.item.playerUsable = !g.open; }
  };
  g.set = (open, instant) => {
    open = !!open;
    if (!open && !instant && occupied()) { g.pending = true; return; }
    g.pending = false;
    if (open === g.open && !instant) return;
    g.open = open; apply(instant);
  };
  K.ticks.push(() => { if (g.pending) g.set(false); });
  K.tests.push((on) => { g.col.enabled = !on && !g.open; });
  K.inits.push(() => {
    g.door = K.W.doors.add({
      id: o.id, pos: o.pos, dir: o.dir, spec: o.spec, style: 'gate', leaf: o.leaf, cell: o.cell, room: o.room, startOpen: g.open, manual: true, hardLock: true, locked: !g.open,
      prompt: o.prompt || '查看铁闸 Examine the gate', tags: ['gate', ...(o.tags || [])], speed: o.speed || 0.5, sound: o.sound || 'stair_grind', colW: o.colW,
      gate: () => g.open,
      refuse: (c) => {
        if (c.source && c.source !== 'player') return false;
        if (o.call) { o.call(); return true; }
        if (o.refuse) { K.toast(o.refuse[0], o.refuse[1]); K.sound('door_locked', o.pos, 0.6); return true; }
        return false;
      },
      canClose: () => false,
    });
    // an open gate is simply a doorway
    if (g.door.item) g.door.item.playerUsable = !g.open;
    g.door.o.onChange = (open, d) => { d.locked = d.state.locked = !open; if (d.item) d.item.playerUsable = !open; };
  });
  (K.gates ||= []).push(g);
  return g;
}

/** Gate filling the doorway of a stop in an enclosed shaft. */
export function shaftGate(K, core, stop, o) {
  const levels = [...new Set(core.stops.map((s) => s.y))].sort((a, b) => a - b);
  const D = shaftDoor(K.W, core, stop, levels);
  const spec = { w: D.hw * 2, h: D.dh, shape: 'shaft', pts: D.pts, kind: 'gate' };
  const r = Math.min(D.reach - 0.1, core.R + 0.2);
  return makeGate(K, { ...o, pos: polar(core.c, stop.a, Math.max(r, Math.sqrt(Math.max(0, (core.R + 0.1) ** 2 - D.hw ** 2)) + 0.08), stop.y), dir: [-D.d[0], -D.d[1]], spec, cell: o.cell || K.coreCell(core), room: stop.S.room?.id || stop.S.id, leaf: gateLeaf(spec, o.look || {}), colW: spec.w + 0.4 });
}

/** Gate across a helix flight at parameter t. */
export function flightGate(K, core, h, t, o) {
  const a = hAng(h, t), y = helixY(h, t), w = core.R - core.r0 + 0.1, H = o.h || 2.7, rm = (core.r0 + core.R) / 2;
  const pts = opening('segmental', w, H, 6, 0.35), spec = { w, h: H, shape: 'flight', pts, kind: 'gate' };
  const dir = [-Math.sin(a), Math.cos(a)], pos = polar(core.c, a, rm, y - 0.25);
  const gate = makeGate(K, { ...o, pos, dir, spec, cell: K.coreCell(core), leaf: gateLeaf(spec, { ...(o.look || {}), motion: withdraw(0.3) }), colW: w + 0.6 });
  // stone arch framing the gate
  K.dressCore(core, (g) => g.in(pos[0], pos[1], pos[2], Math.atan2(dir[0], dir[1]), () => {
    g.m('trim');
    g.sweep(pts.map(([x, yy]) => [x * 1.0, yy, 0]), [[-0.12, -0.02], [0.12, -0.02], [0.12, 0.16], [-0.12, 0.16]], { closed: true, side: [0, 0, 1] });
  }));
  return gate;
}

// ------------------------------------------------------------------ the Friday stair
function arrow(g, up) { g.m('iron'); const s = up ? 1 : -1; g.prism([[-0.04, -0.13 * s], [0.04, -0.13 * s], [0.04, 0.02 * s], [0.12, 0.02 * s], [0, 0.15 * s], [-0.12, 0.02 * s], [-0.04, 0.02 * s]], 0, 0.02, { back: false }); }

function setupFriday(K) {
  const Q = K.stair('friday_stair'); if (!Q) return null;
  const { st, f, core } = Q;
  if (!f.alt || core.type !== 'helix' || core.flights.length < 2) return null;
  const day = st.conditional?.notWeekday ?? 4;
  const [down, up] = core.flights, mid = core.stops.find((s) => s.S === f.hi), lo = core.stops.find((s) => s.S === f.lo), hi = core.stops.find((s) => s.S === f.alt.S);
  const F = (K.friday = { st, f, core, day, friday: null, gates: { main: [], alt: [] } });
  const arcOf = (h) => Math.abs(h.sweep) * ((h.r0 + h.r1) / 2);
  const notFri = ['铁闸紧闭——这段楼梯只在星期五通行', 'Barred. This way opens only on Fridays'];
  const isFri = ['今天是星期五，楼梯改道向上了', 'It is Friday: the stair leads elsewhere today'];
  const lookD = { kind: 'down', emblem: (g) => arrow(g, false) }, lookU = { kind: 'up', emblem: (g) => arrow(g, true), bossMat: 'gold' };
  const room = f.hi.room?.id || f.hi.id;
  F.gates.main.push(flightGate(K, core, down, 1 - down.f1 - 1.3 / arcOf(down), { id: st.id + '.gate.down', room, refuse: isFri, look: lookD, tags: ['friday'] }));
  F.gates.alt.push(flightGate(K, core, up, up.f0 + 1.3 / arcOf(up), { id: st.id + '.gate.up', room, refuse: notFri, look: lookU, tags: ['friday'] }));
  if (lo) F.gates.main.push(shaftGate(K, core, lo, { id: st.id + '.gate.lo', refuse: isFri, look: lookD, tags: ['friday'] }));
  if (hi) F.gates.alt.push(shaftGate(K, core, hi, { id: st.id + '.gate.hi', refuse: notFri, look: lookU, tags: ['friday'] }));

  // the controller owns these edges from here on
  for (const id of [f.edge, f.alt.edge]) K.nav.setCondition(id, undefined);
  let lamps = [];
  const show = () => {
    const wd = ((K.world().weekday ?? 0) % 7 + 7) % 7;
    for (const d of F.dials || []) d.set(wd);
    for (const l of lamps) l.on = F.friday ? 1 : 0.35;
  };
  F.apply = (instant) => {
    const fri = (K.world().weekday ?? 0) === day;
    if (fri === F.friday && !instant) { show(); return; }
    const changed = F.friday !== null && fri !== F.friday;
    F.friday = fri;
    K.edge(f.edge, !fri); K.edge(f.alt.edge, fri);
    st.gateState = fri ? 'diverted' : 'open'; st.gateTarget = fri ? st.alternates[0] : st.plan.b;
    // never shut the player in: the branch they stand on stays open until they leave
    const p = K.player();
    if (changed) F.held = null;
    if (changed && p && insideCore(core, p, true)) { const y = p.position[1]; if (fri && y < f.hi.y - 0.6) F.held = 'main'; if (!fri && y > f.hi.y + 0.6) F.held = 'alt'; }
    for (const g of F.gates.main) g.set(!fri || F.held === 'main', instant);
    for (const g of F.gates.alt) g.set(fri || F.held === 'alt', instant);
    if (changed && !instant && mid) { const c = polar(core.c, mid.a, core.R, mid.y); K.sound('stair_move', c, 0.8); if (K.near(c, 25)) K.toast(fri ? '星期五到了，楼梯改道了' : '星期五过去了，楼梯恢复原路', fri ? 'Friday: the stair has changed its way' : 'The Friday stair returns to its usual way'); }
    show();
  };
  let acc = 0;
  K.ticks.push((dt) => {
    if ((acc += dt) < 0.5) return; acc = 0;
    F.apply(false);
    if (F.held && !insideCore(core, K.player(), true)) { for (const g of F.gates[F.held]) g.set(false); F.held = null; }
  });
  K.settles.push(() => F.apply(true));
  F.apply(true);

  // a seven-day dial over the entrance and on the newel at the junction
  const P = core.gates.find((q) => q.space === f.hi);
  const spots = [];
  if (P) {
    const g0 = gateFrame(K.W, P), cell = K.cellOf(P.space), top = Math.min(g0.spec.h + 0.85, P.space.h - 0.6);
    const clearAbove = !(g0.shafts || []).some((x) => Math.abs(x) < 0.7);
    const flank = g0.right > 1.5 ? 1 : g0.left > 1.5 ? -1 : 0;
    if (cell && clearAbove) spots.push({ cell, p: gateAt(g0, 0.02, 0, top), n: g0.n, r: 0.42 });
    else if (cell && flank) spots.push({ cell, p: gateAt(g0, 0.02, flank * (g0.w / 2 + 0.95), 2.0), n: g0.n, r: 0.36 });
  }
  if (mid) spots.push({ cell: K.coreCell(core), p: polar(core.c, mid.a, core.r0 + 0.04, mid.y + 1.9), n: [Math.cos(mid.a), Math.sin(mid.a)], r: 0.26, core: true });
  const ang = (i) => Math.PI / 2 - ((i - day) / 7) * TAU; // Friday at the top
  for (const s of spots) {
    const fn = (g) => g.onWall(s.p[0], s.p[1], s.p[2], s.n[0], s.n[1], () => {
      g.in(0, 0, 0, [Math.PI / 2, 0, 0], () => { g.m('bronze').c(0.8).lathe([[s.r + 0.08, -0.3], [s.r + 0.08, 0.06], [s.r + 0.03, 0.1], [s.r, 0.06], [0, 0.06]], { seg: 28 }); g.c(1); g.m('marble_dark').disc(0, 0.065, 0, s.r, 28); });
      for (let i = 0; i < 7; i++) {
        const a = ang(i), x = Math.cos(a) * s.r * 0.74, y = Math.sin(a) * s.r * 0.74;
        if (i === day) { g.m('gold'); star(g, x, y, 0.066, s.r * 0.2, 5, 0.02); }
        else { g.m('brass').c(0.8); g.in(x, y, 0.066, [0, 0, a], () => g.bx(-s.r * 0.1, -0.015, 0, s.r * 0.1, 0.015, 0.015)); g.c(1); }
      }
    });
    if (s.core) K.dressCore(core, fn); else K.dress(s.cell, fn);
  }
  K.inits.push(() => {
    F.dials = spots.map((s) => {
      const base = m4.compose(s.p, Math.atan2(s.n[0], s.n[1]));
      const hand = K.mesh((g) => { g.m('gold'); g.prism([[-0.02, -s.r * 0.2], [0.02, -s.r * 0.2], [0.035, s.r * 0.4], [0, s.r * 0.62], [-0.035, s.r * 0.4]], 0.09, 0.11); g.ball(0, 0, 0.11, 0.04, 8); }, s.cell, { name: 'dial' });
      const gem = K.mesh((g) => { g.m('special_glow').c(1, 0.7, 0.3); g.ball(0, 0, 0, s.r * 0.09, 8); }, s.cell, { name: 'dialgem', glow: 1 });
      return { set(wd) { const a = ang(wd); hand.set(m4.multiply(base, m4.compose([0, 0, 0], [0, 0, a - Math.PI / 2]))); gem.set(m4.multiply(base, m4.compose([Math.cos(a) * s.r * 0.74, Math.sin(a) * s.r * 0.74, 0.1]))); } };
    });
    const cc = K.coreCell(core);
    if (cc && mid) lamps = [K.light(cc, polar(core.c, mid.a, core.R * 0.6, mid.y + 2.4), { i: 9, r: 9, color: AMBER })];
    show();
  });
  return F;
}

// ------------------------------------------------------------------ the moonlit stair
function setupMoon(K) {
  const Q = K.stair('moon_stair'); if (!Q) return null;
  const { st, f, core } = Q;
  const doors = (K.secrets || []).filter((D) => D.st === st);
  const Mo = (K.moon = { st, f, core, open: null, doors, glow: 0 });
  core.look = { ...(core.look || {}), wall: 'stone_cold', tread: 'trim_pale', soffit: 'stone_cold', newel: 'marble', land: 'flags_pale', railMat: 'silver', doorTrim: 'trim_pale', ceil: 'stars', floor: 'flags_pale' };
  const cc = K.coreCell(core);
  if (cc) Object.assign(cc.look, { bounce: [0.05, 0.07, 0.12], base: [0.012, 0.016, 0.03], fill: [0.01, 0.015, 0.03], min: 0.6 });
  for (const l of core.access || []) for (const t of l.tunnels) { const c = K.cellOf(t); if (c) { Object.assign(c.style, { wall: 'stone_cold', trim: 'trim_pale', floor: 'flags_pale', ceil: 'stone_cold' }); Object.assign(c.look, { bounce: [0.05, 0.07, 0.12], min: 0.6 }); } }
  K.onCoreLights(core, (rec) => {
    for (const l of rec.lights) { l.c = MOON; l.fl = 0.02; l.i *= 1.1; }
    for (const s of rec.sprites) { if (s.k === 2) { s.k = 8; s.w = 0.16; s.h = 0.16; s.y += 0.15; s.i = 1.5; } s.c = MOON; }
  });
  // fallback collision while no door leaves exist (headless)
  const cols = doors.map((D) => K.blocker(gateAt(D.G, -0.1), D.G.n, D.G.spec.w + 0.2, D.G.spec.h, 'gate:' + D.id));
  const syncCols = () => { for (const c of cols) c.enabled = !Mo.open && !Mo.held && !K.testing && !K.live; };
  K.nav.setCondition(f.edge, undefined);
  const fx = [];
  Mo.apply = (instant) => {
    const night = (K.world().night ?? 0) >= 0.5;
    if (night === Mo.open && !instant) return;
    const changed = Mo.open !== null && night !== Mo.open;
    Mo.open = night; Mo.held = !night && (changed || !!Mo.held) && insideCore(core, K.player());
    K.edge(f.edge, night);
    st.gateState = night ? 'open' : 'closed';
    syncCols();
    for (const D of doors) if (D.door) { const on = night || Mo.held; K.W.doors.set(D.door, on, instant ? 'instant' : 'force'); D.door.rest = on; D.door.locked = D.door.state.locked = !on; }
    if (instant) Mo.glow = night ? 1 : 0;
    if (changed && !instant) for (const D of doors) { const p = gateAt(D.G, 0.3, 0, 1.5); if (K.near(p, 20)) { K.sound('magic_chime', p, 0.6); K.toast(night ? '月光洒落，墙上的门悄然开启' : '天色破晓，月光石阶隐去了', night ? 'Moonlight falls, and the wall opens' : 'Dawn: the moonlit stair withdraws'); break; } }
    paint();
  };
  const paint = () => {
    for (const D of doors) if (D.door) K.W.doors.glow(D.door, 0.01 + Mo.glow * 1.1);
    for (const e of fx) e(Mo.glow);
  };
  let acc = 0;
  K.ticks.push((dt) => {
    const want = Mo.open ? 1 : 0;
    if (Mo.glow !== want) { Mo.glow = want > Mo.glow ? Math.min(1, Mo.glow + dt * 0.6) : Math.max(0, Mo.glow - dt * 0.6); paint(); }
    if ((acc += dt) < 0.5) return; acc = 0;
    Mo.apply(false);
    if (Mo.held && !insideCore(core, K.player())) { Mo.held = false; syncCols(); for (const D of doors) if (D.door) { D.door.rest = false; K.W.doors.set(D.door, false, 'force'); D.door.locked = D.door.state.locked = true; } }
  });
  K.settles.push(() => Mo.apply(true));
  K.tests.push(syncCols);
  Mo.apply(true);

  for (const D of doors) {
    const { G: g0, cell } = D, { w, h, pts } = g0.spec;
    D.opts = {
      autoClose: 0, hardLock: true, gate: () => Mo.open || Mo.held || insideCore(core, K.player()),
      refuse: (c) => { if (c.source && c.source !== 'player') return false; K.toast('石壁冰凉——月纹只在夜里苏醒', 'Cold stone. The moon sigil wakes only at night'); K.sound('door_locked', gateAt(g0, 0, 0, 1), 0.4); return true; },
      canClose: () => false,
      onChange: (open, d) => { d.locked = d.state.locked = !open && !Mo.open; if (d.item) d.item.playerUsable = !open; },
    };
    // slender surround and a keystone moon (beside the door when a vault shaft springs above it)
    const beside = g0.shafts?.length ? (g0.right >= g0.left ? 1 : -1) : 0;
    const sx = beside * (w / 2 + 0.6), sy = beside ? 2.1 : h + 0.5;
    K.dress(cell, (g) => g.onWall(g0.p[0], g0.y, g0.p[1], g0.n[0], g0.n[1], () => {
      g.m('trim_pale'); g.archMould(pts, 'archivoltS', 0.14, 0.07);
      g.m('marble_dark'); g.in(sx, sy, 0, [Math.PI / 2, 0, 0], () => g.lathe([[0.3, -0.05], [0.3, 0.05], [0.26, 0.08], [0, 0.08]], { seg: 24 }));
      g.m('silver').c(0.8); g.in(sx, sy, 0.08, [Math.PI / 2, 0, 0], () => g.torus(0, 0, 0, 0.28, 0.025, 24, 5)); g.c(1);
    }));
    K.inits.push(() => {
      const base = m4.compose(gateAt(g0, 0.085, sx, sy), Math.atan2(g0.n[0], g0.n[1]));
      const sig = K.mesh((g) => { g.m('special_moon').c(0.7, 0.82, 1); crescent(g, -0.02, 0, 0, 0.18, 0.02); star(g, 0.1, 0.04, 0, 0.06); }, cell, { name: 'moonsig', matrix: base, glow: 0 });
      const l = K.light(cell, gateAt(g0, 0.9, 0, 2.0), { color: MOON, i: 7, r: 7, on: 0, flicker: 0.02 });
      const motes = [-0.3, 0.25, 0].map((x, i) => K.sprite('sparkle', cell, gateAt(g0, 0.25 + i * 0.1, x * w, 0.6 + i * 0.7), 0.5, 0.6, { color: MOON, i: 0.8 }));
      fx.push((k) => { sig.glow(0.08 + k * 1.4); l.on = k; for (const m of motes) m.set(k * 0.8); });
    });
  }
  // silver studs along the treads
  K.dressCore(core, (g) => {
    const h = core.flights[0]; g.m('special_moon').c(0.35, 0.5, 0.9);
    for (let i = 0; i < 40; i++) { const t = lerp(h.f0, 1 - h.f1, (i + 0.5) / 40), p = hPt(h, t, core.R + 0.09, 1.5 + ((i * 0.618) % 1) * 1.2), a = hAng(h, t); g.onWall(p[0], p[1], p[2], -Math.cos(a), -Math.sin(a), () => star(g, 0, 0, 0, 0.04 + (i % 3) * 0.02)); }
  });
  K.inits.push(() => { Mo.apply(true); paint(); });
  return Mo;
}

export function setupGated(K) { setupFriday(K); setupMoon(K); }

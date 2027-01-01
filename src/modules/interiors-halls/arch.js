// Architectural helpers: room shells, window reveals, doorways, tracery, vaults.
import { Kit, PROF, TURN, opening, archHead, archRise, windowOutline, offset2, foil, circle2, arc2, outlineTop, wallM, basis, v3, lerp, clamp, saturate, smoothstep, PI, TAU, spline } from './kit.js';

export const isRound = (shape) => shape === 'rose' || shape === 'oculus';

/** Closed polygon for an opening outline. */
export function holePoly(shape, w, h, n = 8) {
  if (isRound(shape)) return arc2(0, h / 2, w / 2, -PI / 2, -PI / 2 - TAU, Math.max(20, n * 3), h / 2).slice(0, -1);
  return windowOutline(shape, w, h, n);
}
export const shiftP = (pts, x, y) => pts.map((p) => [p[0] + x, p[1] + y]);
/** Expand an opening outline: sides by sx, top by st, bottom by sb. */
export function splay(pts, w, h, sx, st = sx, sb = 0, round = false) {
  if (round) return pts.map(([x, y]) => [x * (1 + (2 * sx) / w), h / 2 + (y - h / 2) * (1 + (2 * st) / h) - sb * 0.5]);
  return pts.map(([x, y]) => [x + Math.sign(x) * sx * Math.min(1, Math.abs(x) / (w / 2) + 0.0) , y < 1e-4 ? y - sb : y + st * (y / h)]);
}

/**
 * Window reveal in the current kit frame: origin at the inner wall plane, bottom centre of the opening, +Z into the room.
 * The outer face is at z = -depth. o: { sx, st, sb, reach (how far toward outside the reveal goes, 0..1), mat, sill }
 * Returns the inner outline.
 */
export function windowGeom(win, o = {}) {
  const round = isRound(win.shape), n = o.n || (win.width > 3 ? 10 : 6);
  const grow = o.grow ?? 0.03;
  const w = win.width + grow * 2, h = win.height + grow * (round ? 2 : 1);
  const outer = holePoly(win.shape, w, h, n).map(([x, y]) => [x, round ? y - grow : y]);
  const sx = o.sx ?? Math.min(0.35, win.width * 0.18), st = o.st ?? sx * 0.6, sb = o.sb ?? 0;
  const inner = splay(outer, w, h, sx, st, sb, round);
  return { outer, inner, round, w, h };
}
export function buildReveal(k, win, G, o = {}) {
  const reach = o.reach ?? Math.max(0.3, win.depth - 0.35);
  const z0 = o.z0 || 0;
  const mid = o.straight ?? 0.0;
  if (mid > 0) {
    k.reveal(G.inner, z0, G.outer, -reach + mid, { closed: true, aoA: 0.95, aoB: 0.8 });
    k.reveal(G.outer, -reach + mid, G.outer, -reach, { closed: true, aoA: 0.8, aoB: 0.75 });
  } else k.reveal(G.inner, z0, G.outer, -reach, { closed: true, aoA: 1, aoB: 0.85 });
}

// ------------------------------------------------------------------ doorways
/** Resolve the geometry of every plan door. */
export function doorGeom(plan, d) {
  const A = plan.room(d.a), B = plan.room(d.b);
  const g = plan.geom;
  const P = [d.pos[0], d.pos[2]];
  // point on the boundary of room R nearest to p, with outward normal
  const edge = (R, p, hint) => {
    if (R.shape === 'round') {
      let dx = p[0] - R.center[0], dz = p[1] - R.center[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      return { p: [R.center[0] + dx * R.radius, R.center[1] + dz * R.radius], n: [dx, dz] };
    }
    const l = g.toLocal(R, p[0], p[1]), hx = R.size[0] / 2, hz = R.size[1] / 2;
    const ex = Math.abs(l[0]) - hx, ez = Math.abs(l[1]) - hz;
    let useX = ex > ez;
    if (hint && Math.abs(ex - ez) < 1.5) { const hl = g.rot(hint[0], hint[1], -(R.yaw || 0)); if (Math.abs(hl[0]) > 0.9) useX = true; else if (Math.abs(hl[1]) > 0.9) useX = false; }
    const m = Math.min(d.width / 2 + 0.1, (useX ? hz : hx) - 0.01);
    let q, n;
    if (useX) { const s = Math.sign(l[0]) || 1; q = [s * hx, clamp(l[1], -hz + m, hz - m)]; n = [s, 0]; }
    else { const s = Math.sign(l[1]) || 1; q = [clamp(l[0], -hx + m, hx - m), s * hz]; n = [0, s]; }
    return { p: g.toWorld(R, q[0], q[1]), n: g.rot(n[0], n[1], R.yaw || 0) };
  };
  const pa = d.via ? [d.via[0][0], d.via[0][2]] : P, pb = d.via ? [d.via[d.via.length - 1][0], d.via[d.via.length - 1][2]] : P;
  const exact = Math.abs(d.normal[0]) > 0.999 || Math.abs(d.normal[1]) > 0.999;
  const ea = edge(A, pa, exact ? d.normal : null);
  let eb;
  if (B) eb = edge(B, pb, exact ? d.normal : null);
  else eb = { p: P, n: [-ea.n[0], -ea.n[1]] };
  let len = Math.hypot(eb.p[0] - ea.p[0], eb.p[1] - ea.p[1]);
  return { d, A, B, a: ea, b: eb, len, y: d.pos[1], w: d.width, h: d.height };
}

export function doorShape(d) {
  switch (d.kind) {
    case 'round': case 'portrait': return 'circle';
    case 'hidden_wall': return 'flat';
    case 'great_door': case 'double': return 'gothic';
    case 'arch': case 'open': case 'passage': return 'arch';
    default: return 'door';
  }
}
/** Outline of a doorway in its own frame (x across, y up from floor). */
export function doorOutline(D, n = 8) {
  const sh = D.shape || doorShape(D.d), w = D.w, h = D.h;
  if (sh === 'circle') {
    const r = D.r || Math.max(w, h) / 2 + 0.05, cy = D.cy ?? r - 0.12;
    // circle clipped at the floor
    const a0 = Math.asin(clamp(-cy / r, -1, 1));
    const pts = []; const N = 28;
    for (let i = 0; i <= N; i++) { const a = PI - a0 - ((PI - 2 * a0) * i) / N; pts.push([Math.cos(a) * r, Math.max(0, cy + Math.sin(a) * r)]); }
    return pts;
  }
  if (sh === 'flat') return [[-w / 2, 0], [-w / 2, h], [w / 2, h], [w / 2, 0]];
  if (sh === 'round') return opening(w, h, 'round', 0, n);
  if (sh === 'gothic') return opening(w, h, 'rise', Math.min(w * 0.75, h * 0.5), n + 2);
  if (sh === 'arch') return opening(w, h, D.archKind || 'rise', D.archKind === 'round' ? 0 : Math.min(w * 0.6, h * 0.45), n);
  if (sh === 'tudor') return opening(w, h, 'tudor', Math.min(w * 0.35, h * 0.3), n);
  return opening(w, h, 'rise', Math.min(w * 0.62, h * 0.4), n);
}

// ------------------------------------------------------------------ generic shell
/**
 * Walls of a rectangular room. Returns list of wall frames {i, len, M (local), c:[x,z], n:[nx,nz] inward, holes}.
 * Wall local frame: x along wall (-len/2..len/2), y up, +z into room.
 */
export function rectWalls(room, inset = 0) {
  const hx = room.hx - inset, hz = room.hz - inset;
  return [
    { c: [0, -hz], n: [0, 1], len: hx * 2 }, { c: [hx, 0], n: [-1, 0], len: hz * 2 },
    { c: [0, hz], n: [0, -1], len: hx * 2 }, { c: [-hx, 0], n: [1, 0], len: hz * 2 },
  ].map((w, i) => ({ ...w, i, t: [w.n[1], -w.n[0]], M: wallM([w.c[0], 0, w.c[1]], w.n[0], w.n[1]), holes: [], wins: [], doors: [] }));
}
export function wallFor(walls, x, z) {
  let best = null, bd = Infinity;
  for (const w of walls) { const d = Math.abs((x - w.c[0]) * w.n[0] + (z - w.c[1]) * w.n[1]); const u = Math.abs((x - w.c[0]) * w.t[0] + (z - w.c[1]) * w.t[1]); const s = d + Math.max(0, u - w.len / 2) * 2; if (s < bd) { bd = s; best = w; } }
  return best;
}
export const wallU = (w, x, z) => (x - w.c[0]) * w.t[0] + (z - w.c[1]) * w.t[1];
export const wallPt = (w, u, off = 0) => [w.c[0] + w.t[0] * u + w.n[0] * off, w.c[1] + w.t[1] * u + w.n[1] * off];
export const wallYaw = (w) => Math.atan2(w.n[0], w.n[1]);

/** Attach windows and doors of the room to rect walls. */
export function layoutRect(room, o = {}) {
  const walls = rectWalls(room, o.inset || 0);
  for (const win of room.windows) {
    if (o.skipWin?.(win)) continue;
    const w = walls.reduce((b, q) => (q.n[0] * -win.n[0] + q.n[1] * -win.n[1] > b.n[0] * -win.n[0] + b.n[1] * -win.n[1] ? q : b));
    const u = wallU(w, win.inner[0], win.inner[2]);
    const G = windowGeom(win, o.win?.(win) || o.reveal || {});
    const depth = -((win.outer[0] - w.c[0]) * w.n[0] + (win.outer[2] - w.c[1]) * w.n[1]);
    const e = { win: { ...win, depth }, G, u, y: win.sill, wall: w };
    w.wins.push(e); w.holes.push({ pts: shiftP(G.inner, u, win.sill), u0: u - G.w / 2 - 0.4, u1: u + G.w / 2 + 0.4, y0: win.sill, y1: win.sill + G.h, win: e });
  }
  for (const D of room.doorways || []) {
    const w = wallFor(walls, D.l[0], D.l[2]);
    const u = wallU(w, D.l[0], D.l[2]);
    const out = doorOutline(D);
    const e = { D, u, y: D.l[1], out, wall: w };
    w.doors.push(e); w.holes.push({ pts: shiftP(out, u, D.l[1]).map(([x, y]) => [x, y <= D.l[1] + 1e-4 ? y - 0.01 : y]), u0: u - D.w / 2, u1: u + D.w / 2, y0: D.l[1], y1: D.l[1] + D.h, door: e });
  }
  for (const x of o.extraHoles || []) { // {x, z, w, h, y, out, pass}
    const w = wallFor(walls, x.x, x.z), u = wallU(w, x.x, x.z), y = x.y || 0, out = x.out || opening(x.w, x.h, x.kind || 'rise', x.k ?? Math.min(x.w * 0.6, x.h * 0.45), 8);
    const e = { ...x, u, y, out, wall: w }; (w.extra ||= []).push(e);
    w.holes.push({ pts: shiftP(out, u, y).map(([px, py]) => [px, py <= y + 1e-4 && y <= 0 ? py - 0.01 : py]), u0: u - x.w / 2, u1: u + x.w / 2, y0: y, y1: y + x.h, door: x.pass === false ? null : e, extra: e });
  }
  return walls;
}
/** Free intervals along a wall between y0 and y1. */
export function freeSpans(w, y0 = 0, y1 = 3, pad = 0.2, extra = []) {
  const cuts = [...w.holes, ...extra].filter((h) => h.y1 > y0 && h.y0 < y1).map((h) => [h.u0 - pad, h.u1 + pad]).sort((a, b) => a[0] - b[0]);
  const out = []; let c = -w.len / 2;
  for (const [a, b] of cuts) { if (a > c + 0.05) out.push([c, a]); c = Math.max(c, b); }
  if (c < w.len / 2 - 0.05) out.push([c, w.len / 2]);
  return out;
}

export function buildRectShell(room, o = {}) {
  const k = room.k, H = o.h || room.h;
  const walls = o.walls || layoutRect(room, o);
  const ao = (w) => (x, y) => {
    const e = Math.min(w.len / 2 - Math.abs(x), y, H - y);
    k.occ(lerp(0.55, 1, smoothstep(0, 1.2, e)));
    k.dirt((1 - smoothstep(0, 0.8, y)) * (o.grime ?? 0.3));
  };
  for (const w of walls) {
    k.tm(w.M, () => {
      k.m(o.wall || 'stone', o.wallTint ?? 1);
      const top = o.wallTop ? o.wallTop(w) : H;
      k.wall(-w.len / 2, 0, w.len / 2, top, w.holes, { step: o.step || 1.5, pen: ao(w) });
      for (const e of w.wins) k.tf(e.u, e.y, 0, 0, () => {
        k.m(o.revealMat || o.trim || o.wall || 'stone');
        buildReveal(k, e.win, e.G, o.reveal || {});
        if (o.surround !== false) surround(k, e.G, o);
      });
      for (const e of w.doors) if (o.doorSurround !== false && !e.D.noSurround) k.tf(e.u, e.y, 0, 0, () => { k.m(o.trim || 'trim'); doorSurround(k, e.D, e.out, o); });
    });
    // colliders
    for (const [a, b] of freeSpans({ ...w, holes: w.holes.filter((h) => h.door) }, 0.2, 1.8, 0)) {
      const p = wallPt(w, a, -0.2), q = wallPt(w, b, -0.2); room.colWall(p[0], p[1], q[0], q[1], 0, H, 0.4);
    }
  }
  if (o.floor !== false) {
    k.m(o.floor || 'flag', o.floorTint ?? 1);
    const hx = room.hx, hz = room.hz;
    k.gridXZ(-hx - 0.2, -hz - 0.2, hx + 0.2, hz + 0.2, 0, Math.ceil(hx * 2 / 1.2), Math.ceil(hz * 2 / 1.2), (x, z) => k.occ(lerp(0.6, 1, smoothstep(0, 1.5, Math.min(hx - Math.abs(x), hz - Math.abs(z))))));
    k.pen();
  }
  room.floorCol();
  if (o.ceil !== false) {
    k.m(o.ceil || 'plaster', o.ceilTint ?? 1);
    k.gridXZ(-room.hx - 0.2, -room.hz - 0.2, room.hx + 0.2, room.hz + 0.2, H, 6, 6, (x, z) => k.occ(lerp(0.6, 0.9, smoothstep(0, 2, Math.min(room.hx - Math.abs(x), room.hz - Math.abs(z))))), -1);
    k.pen();
  }
  room.walls = walls;
  return walls;
}

export function surround(k, G, o = {}) {
  k.m(o.trim || 'trim');
  const s = o.surroundScale || clamp(G.w / 2.5, 0.5, 1.6);
  if (G.round) k.archMould(G.inner, PROF.archSimple(s), 0, { loop: true });
  else {
    k.archMould(G.inner, o.rich ? PROF.arch(s) : PROF.archSimple(s), 0);
    if (o.sill !== false) { const hw = Math.abs(G.inner[0][0]) + 0.3 * s, y = G.inner[0][1]; k.rb(0, y - 0.06, 0.06, hw * 2, 0.12, 0.2, 0.02); }
  }
}
export function doorSurround(k, D, out, o = {}) {
  const sh = D.shape || doorShape(D.d);
  if (sh === 'flat') return;
  const s = o.doorScale || clamp(D.w / 2.4, 0.6, 1.8);
  k.archMould(out, sh === 'circle' ? PROF.roll(s * 1.6) : o.rich ? PROF.arch(s) : PROF.archSimple(s), 0);
}

// ------------------------------------------------------------------ round shell
/**
 * Cylindrical wall with openings. Angle a measured atan2(z,x). Returns {holes:[{a, half, ...}], free(a, half)}.
 */
export function buildRoundShell(room, o = {}) {
  const k = room.k, R = o.r || room.r, H = o.h || room.h, C = TAU * R;
  const holes = [];
  const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  // u coordinate: increasing u goes clockwise seen from above? choose u = a*R ; viewed from inside, +u direction
  for (const win of room.windows) {
    if (o.skipWin?.(win)) continue;
    const G = windowGeom(win, o.win?.(win) || o.reveal || {});
    const depth = Math.hypot(win.outer[0], win.outer[2]) - R;
    holes.push({ a: win.ang, y: win.sill, G, win: { ...win, depth }, poly: G.inner, half: (G.w / 2 + 0.5) / R });
  }
  for (const D of room.doorways || []) {
    const a = Math.atan2(D.l[2], D.l[0]), out = doorOutline(D);
    let hw = 0; for (const p of out) hw = Math.max(hw, Math.abs(p[0]));
    holes.push({ a, y: D.l[1], D, out, poly: out.map(([x, y]) => [x, y < 1e-4 ? -0.01 : y]), half: (hw + 0.1) / R });
  }
  for (const h of o.extraHoles || []) { const out = h.poly || opening(h.w, h.h, h.kind || 'rise', h.k ?? Math.min(h.w * 0.6, h.h * 0.45), 8); holes.push({ half: (h.w / 2) / R, y: 0, poly: out.map(([x, y]) => [x, y < 1e-4 && !h.y ? -0.01 : y]), ...h }); }
  // In the unwrapped wall, x = -a*R so that the mapping is right-handed when viewed from inside.
  // Seen from inside looking toward angle a, screen-right is direction (-sin a, cos a)?? Facing outward dir (cos a, sin a); right = forward x up = (-fz, fx) = (-sin a, cos a) => increasing angle.
  const map = (u, y) => { const a = u / R, c = Math.cos(a), s = Math.sin(a); return [c * R, y, s * R, -c, 0, -s]; };
  // choose seam away from holes
  let seam = 0, bestGap = -1;
  const sorted = holes.map((h) => h.a).sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) { const a = sorted[i], b = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + TAU; if (b - a > bestGap) { bestGap = b - a; seam = (a + b) / 2; } }
  const u0 = seam * R, u1 = u0 + C;
  const polys = holes.map((h) => { let a = h.a; while (a < seam) a += TAU; while (a > seam + TAU) a -= TAU; h.u = a * R; return { pts: shiftP(h.poly, h.u, h.y) }; });
  k.m(o.wall || 'stone', o.wallTint ?? 1);
  const y0 = o.y0 || 0;
  k.wall(u0, y0, u1, H, polys, { step: o.step || 0.8, vstep: o.vstep || 1.2, map, pen: (u, y) => { k.occ(lerp(0.6, 1, smoothstep(0, 1.0, Math.min(y - y0, H - y)))); k.dirt((1 - smoothstep(0, 0.7, y)) * (o.grime ?? 0.3)); } });
  for (const h of holes) {
    const c = Math.cos(h.a), s = Math.sin(h.a);
    // frame on the tangent plane; bend geometry onto the cylinder afterwards
    h.M = wallM([c * R, h.y, s * R], -c, -s);
    h.pos = [c * R, h.y, s * R]; h.yaw = Math.atan2(-c, -s);
    const from = k.vcount;
    k.tm(h.M, () => {
      if (h.win) { k.m(o.revealMat || o.trim || o.wall || 'stone'); buildReveal(k, h.win, h.G, o.reveal || {}); if (o.surround !== false) surround(k, h.G, o); }
      else if (h.D && o.doorSurround !== false && !h.D.noSurround) { k.m(o.trim || 'trim'); doorSurround(k, h.D, h.out, o); }
    });
    bendToCircle(k, from, room, h.a, R);
  }
  // colliders
  const N = Math.max(16, Math.round(C / 1.5));
  const cuts = holes.filter((h) => (h.D || h.pass) && h.y < 1.5);
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * TAU, a1 = ((i + 1) / N) * TAU;
    let spans = [[a0, a1]];
    for (const h of cuts) for (const off of [-TAU, 0, TAU]) { const c0 = h.a + off - h.half, c1 = h.a + off + h.half; spans = spans.flatMap(([p, q]) => [[p, Math.min(q, c0)], [Math.max(p, c1), q]]).filter(([p, q]) => q - p > 1e-3); }
    for (const [p, q] of spans) room.colWall(Math.cos(p) * (R + 0.2), Math.sin(p) * (R + 0.2), Math.cos(q) * (R + 0.2), Math.sin(q) * (R + 0.2), 0, H, 0.4);
  }
  const sp = (room.stairs || []).filter((s) => s.kind === 'spiral');
  const fh = o.floorHoles || sp.filter((s) => s.down).map((s) => ({ x: s.x, z: s.z, r: s.r + 0.05 }));
  const ch = o.ceilHoles || sp.filter((s) => s.up).map((s) => ({ x: s.x, z: s.z, r: s.r + 0.05 }));
  for (const s of sp) room.reserve(s.x, s.z, s.r + 0.4);
  if (o.floor !== false) { k.m(o.floor || 'flag', o.floorTint ?? 1); discFloor(k, R + 0.3, 0, 1, fh); }
  room.floorCol(fh);
  if (o.ceil !== false) { k.m(o.ceil || 'plaster', o.ceilTint ?? 1); discFloor(k, R + 0.3, H, -1, ch); }
  const S = {
    R, H, holes,
    blocked(a, half, y0 = 0, y1 = 99, pad = 0.2) { return holes.some((h) => { const top = h.y + (h.G ? h.G.h : h.D ? h.D.h : h.h || 3); return top > y0 && h.y < y1 && Math.abs(wrapA(a - h.a)) < h.half + (half + pad) / R; }); },
    at(a, inset = 0) { return [Math.cos(a) * (R - inset), Math.sin(a) * (R - inset)]; },
    yaw(a) { return Math.atan2(-Math.cos(a), -Math.sin(a)); }, // facing centre
    /** run fn in a frame on the wall at angle a, y */
    on(kit, a, y, fn, inset = 0, bend = false) { const c = Math.cos(a), s = Math.sin(a), from = kit.vcount; kit.tm(wallM([c * (R - inset), y, s * (R - inset)], -c, -s), () => fn(kit)); if (bend) bendToCircle(kit, from, room, a, R - inset); },
    /** free angular spans [a0,a1] */
    spans(y0 = 0, y1 = 99, pad = 0.3) {
      const cuts = holes.filter((h) => { const top = h.y + (h.G ? h.G.h : h.D ? h.D.h : h.h || 3); return top > y0 && h.y < y1; }).map((h) => [wrapA(h.a) - h.half - pad / R, wrapA(h.a) + h.half + pad / R]).sort((p, q) => p[0] - q[0]);
      if (!cuts.length) return [[0, TAU]];
      const out = []; for (let i = 0; i < cuts.length; i++) { const a = cuts[i][1], b = i + 1 < cuts.length ? cuts[i + 1][0] : cuts[0][0] + TAU; if (b > a) out.push([a, b]); }
      return out;
    },
  };
  room.shell = S;
  return S;
}
/** Wrap geometry built on a tangent plane at angle a onto the room cylinder. */
export function bendToCircle(k, from, room, a, R) {
  const c = Math.cos(a), s = Math.sin(a), f = k.f32;
  // tangent (local +x) in room space: wallM with n=(-c,-s) => X = (n.z, -n.x) = (-s, c)
  for (let i = from; i < k.vcount; i++) {
    const o = i * 16, dx = f[o] - room.cx, dz = f[o + 2] - room.cz;
    const lx = dx * room.c - dz * room.s, lz = dx * room.s + dz * room.c;
    const rad = lx * c + lz * s, t = -lx * s + lz * c;
    const na = a + t / R, nc = Math.cos(na), ns = Math.sin(na);
    const px = nc * rad, pz = ns * rad;
    f[o] = room.cx + px * room.c + pz * room.s; f[o + 2] = room.cz - px * room.s + pz * room.c;
    const da = na - a, cd = Math.cos(da), sd = Math.sin(da), nx = f[o + 4], nz = f[o + 6];
    f[o + 4] = nx * cd - nz * sd; f[o + 6] = nx * sd + nz * cd;
  }
}
/** Circular floor/ceiling with optional circular holes. */
export function discFloor(k, R, y, s = 1, holes = [], o = {}) {
  const seg = o.seg || Math.max(32, Math.round(R * 5));
  if (!holes.length) {
    const rings = [0, 0.5, 0.8, 0.92, 1].map((t) => t * R);
    const base = k.vcount;
    for (let j = 0; j < rings.length; j++) for (let i = 0; i <= seg; i++) { const a = (i / seg) * TAU, x = Math.cos(a) * rings[j], z = Math.sin(a) * rings[j]; k.occ(lerp(0.6, 1, smoothstep(0, 1.5, R - rings[j]))); k.v(x, y, z, 0, s, 0, x, z); }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i; k.q(a, a + 1, a + seg + 2, a + seg + 1); }
    k.pen(); return;
  }
  // use the wall mesher in the XZ plane: outside of the disc is treated as two big holes
  const left = [], right = [];
  const N = seg / 2;
  for (let i = 0; i <= N; i++) { const x = -R + (2 * R * i) / N, z = Math.sqrt(Math.max(0, R * R - x * x)); left.push([x, z]); right.push([x, -z]); }
  const top = [...left, [R + 0.01, 0], [R + 0.01, R + 1], [-R - 0.01, R + 1], [-R - 0.01, 0]];
  const bot = top.map(([x, z]) => [x, -z]);
  // `wall` needs convex holes: split the outside into per-column quads instead
  const hs = holes.map((h) => ({ pts: circle2(h.x, h.z, h.r, 20) }));
  const cols = Math.round(R * 4);
  for (let i = 0; i < cols; i++) {
    const x0 = -R + (2 * R * i) / cols, x1 = x0 + (2 * R) / cols;
    const z0 = Math.sqrt(Math.max(0, R * R - x0 * x0)), z1 = Math.sqrt(Math.max(0, R * R - x1 * x1));
    const zm = Math.max(z0, z1) + 0.01;
    const cut = [{ pts: [[x0 - 0.001, z0], [x1 + 0.001, z1], [x1 + 0.001, zm + 1], [x0 - 0.001, zm + 1]] }, { pts: [[x0 - 0.001, -z0], [x1 + 0.001, -z1], [x1 + 0.001, -zm - 1], [x0 - 0.001, -zm - 1]] }];
    const near = hs.filter((h, j) => Math.abs(holes[j].x - (x0 + x1) / 2) < holes[j].r + 0.5);
    k.wall(x0, -zm, x1, zm, [...cut, ...near], { map: (x, z) => [x, y, z, 0, s, 0], vstep: 3 });
  }
  void bot;
}

/** Ring moulding inside a cylinder. prof x=up, y=inward. */
export function ringCourse(k, R, y, prof, a0 = 0, a1 = TAU, seg) {
  // lathe with inward normals: going up the profile
  const n = seg || Math.max(8, Math.round(((a1 - a0) * R) / 0.6));
  return k.lathe2(0, y, 0, prof.map(([u, d]) => [R - d, u]), { seg: n, fixed: true, arc: a1 - a0, phase: a0, inward: true, crease: 40 });
}

// ------------------------------------------------------------------ tracery & ornament
/** Blind or open geometric tracery inside an opening w x h (spring computed). */
export function tracery(k, w, h, o = {}) {
  const lights = o.lights || (w > 3.5 ? 4 : w > 2.2 ? 3 : 2), bw = o.bar || clamp(w / 28, 0.05, 0.16), d = o.depth || bw * 1.3, z = o.z || 0;
  const rise = o.rise || archRise(w, 'pointed', 1), spring = h - rise;
  const n = o.n || 6;
  const lw = w / lights;
  const bar = (pts, s = 1, loop = false) => k.tbar(pts, bw * s, d * (0.7 + 0.3 * s), z, { loop });
  if (o.style === 'y' || lights === 2) {
    const lr = lw * 0.95;
    for (let i = 0; i < 2; i++) { const cx = -w / 2 + lw * (i + 0.5); bar(shiftP(opening(lw, spring + lr, 'rise', lr, n), cx, 0)); if (o.cusp !== false) cusps(k, cx, spring, lw, lr, bw * 0.6, d * 0.7, z); }
    const [cy, r] = fitCircle(w, spring, rise, [[-lw / 2, lw, lr], [lw / 2, lw, lr]], 0);
    if (r > 0.08) { bar(circleCW(0, cy, r, 20), 1, true); if (r > 0.2) bar(foil(0, cy, r * 0.92, o.lobes || (r > 0.6 ? 6 : 4), 0.3, 6), 0.6, true); }
  } else if (lights === 4 || lights === 6) {
    const per = lights / 2, gw = w / 2, lr = lw * 1.0, gr = gw * 0.9;
    for (const s of [-1, 1]) {
      const gx = (s * gw) / 2;
      bar(shiftP(opening(gw, spring + gr, 'rise', gr, n), gx, 0), 1.25);
      for (let i = 0; i < per; i++) { const cx = gx - gw / 2 + lw * (i + 0.5); bar(shiftP(opening(lw, spring + lr, 'rise', lr, n - 1), cx, 0), 0.85); if (o.cusp !== false) cusps(k, cx, spring, lw, lr, bw * 0.5, d * 0.6, z); }
      const subs = []; for (let i = 0; i < per; i++) subs.push([-gw / 2 + lw * (i + 0.5), lw, lr]);
      const [cy, r] = fitCircle(gw, spring, gr, subs, 0);
      if (r > 0.08) { bar(circleCW(gx, cy, r, 16), 0.8, true); if (r > 0.25) bar(foil(gx, cy, r * 0.9, 4, 0.3, 5), 0.5, true); }
    }
    const [yy, rr] = fitCircle(w, spring, rise, [[-gw / 2, gw, gr], [gw / 2, gw, gr]], 0);
    bar(circleCW(0, yy, rr, 24), 1.2, true);
    bar(foil(0, yy, rr * 0.93, o.lobes || 6, 0.28, 6), 0.7, true);
    if (rr > 0.7) bar(circleCW(0, yy, rr * 0.3, 12), 0.7, true);
  } else {
    for (let i = 0; i < lights; i++) {
      const cx = -w / 2 + lw * (i + 0.5), outer = opening(w, h, 'rise', rise, 12);
      const lr = lw * 1.1, top = Math.min(outlineTop(outer, Math.abs(cx) + lw * 0.3), outlineTop(outer, cx)) - 0.05;
      const sp = i === (lights - 1) / 2 ? Math.max(spring, top - lr - lw * 0.3) : spring;
      bar(shiftP(opening(lw, sp + lr, 'rise', lr, n), cx, 0));
      if (o.cusp !== false) cusps(k, cx, sp, lw, lr, bw * 0.55, d * 0.6, z);
    }
  }
  for (const t of o.transoms || []) bar([[-w / 2, t], [w / 2, t]], 1.1);
}
/** Largest circle on the axis between an outer pointed arch and inner sub-arches. */
export function fitCircle(w, spring, rise, subs) {
  const dist = (aw, ar, cx, x, y) => { // signed distance inside arch (positive inside)
    const hw = aw / 2, R = Math.max(hw, (hw * hw + ar * ar) / aw), c = R - hw, px = Math.abs(x - cx);
    return R - Math.hypot(px + c, Math.max(0, y - spring));
  };
  let best = [spring + rise * 0.5, 0];
  for (let i = 1; i < 60; i++) {
    const y = spring + (rise * i) / 60; let r = dist(w, rise, 0, 0, y);
    for (const [cx, sw, sr] of subs) r = Math.min(r, -dist(sw, sr, cx, 0, y));
    if (r > best[1]) best = [y, r];
  }
  return best;
}
export const circleCW = (cx, cy, r, n = 20) => arc2(cx, cy, r, PI / 2, PI / 2 - TAU, n).slice(0, n);
export function cusps(k, cx, spring, w, rise, bw, d, z) {
  const head = archHead(w, 'rise', rise, 8);
  for (const s of [-1, 1]) {
    const i = s < 0 ? 4 : 12, p = head[i], q = head[s < 0 ? 7 : 9], p0 = head[s < 0 ? 1 : 15];
    const tip = [cx + p[0] * 0.62, spring + p[1] * 0.86];
    const a = [cx + p0[0], spring + p0[1]], b = [cx + q[0], spring + q[1] - rise * 0.04];
    const c1 = [(a[0] + tip[0]) / 2 + s * w * 0.06, (a[1] + tip[1]) / 2 + w * 0.02], c2 = [(b[0] + tip[0]) / 2 + s * w * 0.05, (b[1] + tip[1]) / 2 + w * 0.05];
    k.tbar(spline([a, c1, tip], 2), bw, d, z); k.tbar(spline([tip, c2, b], 2), bw, d, z);
  }
}
/** Row of blind lancets (dado arcade). */
export function blindArcade(k, x0, x1, y0, h, o = {}) {
  const n = Math.max(1, Math.round((x1 - x0) / (o.pitch || 0.8))), p = (x1 - x0) / n, w = p * (o.fill || 0.78), d = o.depth || 0.08;
  const rise = Math.min(h * 0.6, w * (o.riseK || 0.9));
  for (let i = 0; i < n; i++) {
    const cx = x0 + p * (i + 0.5);
    const out = shiftP(opening(w, h, o.kind || 'rise', o.kind === 'round' ? 0 : rise, o.n || 5), cx, y0);
    if (o.back) { k.keep(() => { k.m(o.back, o.backTint ?? 0.8); k.occ(0.7); k.poly(out, 0.005); }); }
    k.archMould(out, o.prof || [[0, 0], [0, d * 0.6], [d * 0.4, d], [d, d], [d * 1.3, 0]], 0);
    if (o.cusp) cusps(k, cx, y0 + h - rise, w, rise, d * 0.6, d * 0.6, 0);
    if (o.shafts && i > 0) { const x = x0 + p * i; k.cyl(x, y0, d * 0.6, d * 0.6, d * 0.6, h - rise, 6, 0); k.cyl(x, y0 + h - rise - d, d * 0.6, d * 0.6, d * 1.1, d, 6); }
  }
}
/** Carved stiff-leaf capital / corbel cluster around Y. */
export function capital(k, x, y, z, r, h, o = {}) {
  const seg = o.seg || 12, arc = o.arc ?? TAU, ph = o.phase || 0;
  k.lathe2(x, y, z, [[r, 0], [r * 1.12, h * 0.04], [r * 1.12, h * 0.1], [r, h * 0.14], [r * 1.05, h * 0.4], [r * 1.25, h * 0.7], [r * 1.4, h * 0.78], [r * 1.45, h * 0.8], [r * 1.45, h * 0.95], [r * 1.38, h], [o.capR ?? 0, h]], { seg, arc, phase: ph, crease: 45 });
  if (o.leaves !== false && k.detail > 0.6) {
    const n = o.leaves || Math.max(4, Math.round((arc / TAU) * 8));
    for (let row = 0; row < (o.rows || 1); row++) for (let i = 0; i < n; i++) {
      const a = ph + ((i + 0.5 + row * 0.5) / n) * arc; if (a > ph + arc) continue;
      const c = Math.cos(a), s = Math.sin(a), y0 = y + h * (0.15 + row * 0.25), L = h * (o.rows ? 0.4 : 0.6);
      // carved leaf: a lobed blade hugging the bell and curling out at the tip
      const lw = ((arc * r) / n) * 0.55;
      k.surf(4, 5, (u, v) => {
        const q = u * 2 - 1, wd = lw * (0.35 + 0.65 * Math.sin(Math.min(1, v * 1.15) * PI * 0.85)) * (1 + 0.25 * Math.sin(v * 14));
        const out = r * (1.02 + 0.18 * v + 0.32 * smoothstep(0.55, 1, v)) + (1 - q * q) * lw * 0.35 - (v > 0.9 ? 0 : 0);
        const yy = y0 + L * (v < 0.8 ? v : 0.8 + (v - 0.8) * 0.3 - (v - 0.8) * (v - 0.8) * 4);
        return [x + c * out - s * q * wd, yy, z + s * out + c * q * wd];
      }, { face: [c, 0.3, s], uv: [lw * 2, L], pen: (u, v) => k.occ(0.6 + 0.4 * v) });
    }
  }
}
export function columnBase(k, x, y, z, r, o = {}) {
  const h = o.h || r * 1.2;
  k.lathe2(x, y, z, [[r * 1.5, 0], [r * 1.5, h * 0.4], [r * 1.42, h * 0.45], [r * 1.45, h * 0.55], [r * 1.35, h * 0.68], [r * 1.15, h * 0.72], [r * 1.12, h * 0.8], [r * 1.22, h * 0.86], [r * 1.18, h * 0.95], [r, h]], { seg: o.seg || 12, arc: o.arc, phase: o.phase, crease: 50 });
}
/** Corbel projecting from a wall (frame: +z out of wall), top at y=0. */
export function corbel(k, w, h, d, o = {}) {
  // stacked moulded courses
  const n = o.n || 4;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, s0 = 1 - t0 * 0.7, s1 = 1 - t1 * 0.7;
    const y1 = -h * t0, y0 = -h * t1;
    k.keep(() => { k.occ(1 - t0 * 0.3); });
    const ww = (w / 2) * s0, dd = d * s0, ww1 = (w / 2) * (s1 + 0.08), dd1 = d * (s1 + 0.08), ym = lerp(y1, y0, 0.4);
    const ring = (hw, dp, y) => [[-hw, y, 0], [-hw, y, dp * 0.7], [-hw * 0.7, y, dp], [hw * 0.7, y, dp], [hw, y, dp * 0.7], [hw, y, 0]];
    const A = ring(ww, dd, y1), B = ring(ww, dd, ym), C = ring(ww1, dd1, y0);
    for (let j = 0; j < 5; j++) {
      const out = [(A[j][0] + A[j + 1][0]) / 2, 0, (A[j][2] + A[j + 1][2]) / 2 + 0.01];
      k.face(A[j], A[j + 1], B[j + 1], B[j], out); k.face(B[j], B[j + 1], C[j + 1], C[j], [out[0], -0.5, out[2]]);
    }
    if (i === 0) k.face(A[0], A[2], A[3], A[5], [0, 1, 0]), k.face(A[0], A[1], A[2], null, [0, 1, 0]), k.face(A[3], A[4], A[5], null, [0, 1, 0]);
    if (i === n - 1) for (let j = 1; j < 5; j++) k.face(C[0], C[j], C[j + 1], null, [0, -1, 0]);
  }
  if (o.boss !== false) k.blob(0, -h * 1.02, d * 0.2, w * 0.16, w * 0.16, w * 0.14, 0.25, w * 7, 8);
}
/** Foliage boss. */
export function boss(k, x, y, z, r) {
  k.ball(x, y, z, r * 0.7, 0.6, 8);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.ell(x + Math.cos(a) * r * 0.6, y, z + Math.sin(a) * r * 0.6, r * 0.4, r * 0.25, r * 0.4, 6); }
}
/** Crocketed pinnacle. */
export function pinnacle(k, x, y, z, w, h, o = {}) {
  const sh = h * 0.4;
  k.rb(x, y + sh / 2, z, w, sh, w, w * 0.08);
  k.rb(x, y + sh, z, w * 1.15, w * 0.15, w * 1.15, w * 0.04);
  k.lathe2(x, y + sh, z, [[w * 0.68, 0], [w * 0.05, h - sh]], { seg: 4, flat: true, fixed: true, phase: PI / 4 });
  if (o.crockets !== false && k.detail > 0.6) for (let i = 1; i < 5; i++) { const t = i / 5.5, r = w * 0.68 * (1 - t); for (let j = 0; j < 4; j++) { const a = PI / 4 + (j * PI) / 2; k.ball(x + Math.cos(a) * r, y + sh + (h - sh) * t, z + Math.sin(a) * r, w * 0.09 * (1.2 - t * 0.5), 1.3, 5); } }
  k.turn(x, y + h - w * 0.2, z, w * 0.16, w * 0.7, TURN.finial, 6);
}

/** Quadripartite rib vault over a bay centred at origin spanning sx, sz; springs at y0, crown at y0+rise. */
export function ribVault(k, cx, cz, sx, sz, y0, rise, o = {}) {
  const hx = sx / 2, hz = sz / 2, n = o.n || 8;
  // pointed profile f(t) t in 0..1 from spring to crown
  const f = o.round ? (t) => Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t))) : (t) => { const c = 0.6, R = 1 + c; const a = Math.acos(c / R); const x = -1 + t; return Math.sqrt(Math.max(0, R * R - (x - c) * (x - c))) / Math.sqrt(R * R - c * c) + 0 * a; };
  const H = (u, v) => { // u,v in -1..1
    const a = f(1 - Math.abs(u)), b = f(1 - Math.abs(v));
    return y0 + rise * Math.max(a, b);
  };
  k.keep(() => {
    if (o.web) k.m(o.web, o.webTint ?? 1);
    for (let q = 0; q < 4; q++) {
      // each web as its own patch for crisp groins
      k.surf(n, n, (s, t) => {
        // s across the side (-1..1), t from wall (0) to centre (1)
        const a = (s * 2 - 1) * (1 - t), b = 1 - t;
        const [u, v] = q === 0 ? [a, -b] : q === 1 ? [b, a] : q === 2 ? [-a, b] : [-b, -a];
        return [cx + u * hx, y0 + rise * f(1 - Math.abs(a)) + (o.dome || 0) * t, cz + v * hz];
      }, { face: [0, -1, 0], uv: (s, t, p) => (q % 2 ? [p[2], p[1] + Math.abs(p[0] - cx) * 0.5] : [p[0], p[1] + Math.abs(p[2] - cz) * 0.5]), pen: (s, t) => k.occ(lerp(0.55, 1, smoothstep(0, 0.5, Math.min(t + 0.1, 1 - Math.abs(s * 2 - 1) + t)))) });
    }
  });
  if (o.ribs !== false) k.keep(() => {
    if (o.rib) k.m(o.rib, o.ribTint ?? 1);
    const rw = o.rw || 0.22, rd = o.rd || 0.25, prof = o.simple ? PROF.bar(rw, rd) : PROF.rib(rw, rd);
    const rib = (pts, w = 1) => k.sweep(prof, pts, { refFn: (i, p, T) => v3.norm(v3.cross(v3.cross(T, [0, -1, 0]), T)), inside: [0, rd * 0.3], scale: w });
    const N = o.n || 8;
    for (const [sxn, szn] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const pts = []; for (let i = 0; i <= N; i++) { const t = i / N; pts.push([cx + sxn * hx * (1 - t), y0 + rise * f(t) + (o.dome || 0) * t, cz + szn * hz * (1 - t)]); }
      rib(pts);
      if (o.tierceron) for (const [ex, ez] of [[0.5, 0], [0, 0.5]]) { const q = []; for (let i = 0; i <= N; i++) { const t = i / N; const u = lerp(1, ex, t), v = lerp(1, ez, t); q.push([cx + sxn * hx * u, lerp(y0, y0 + rise, f(t) * 0.98 + 0.02 * t) , cz + szn * hz * v]); } rib(q, 0.75); }
    }
    if (o.ridge) { rib([[cx - hx, y0 + rise, cz], [cx + hx, y0 + rise, cz]], 0.7); rib([[cx, y0 + rise, cz - hz], [cx, y0 + rise, cz + hz]], 0.7); }
    const trans = (ax) => { const pts = []; for (let i = 0; i <= N * 2; i++) { const t = i / N, s = t <= 1 ? t : 2 - t, c = -1 + t; pts.push(ax === 'x' ? [cx + c * hx, y0 + rise * f(s), cz + hz * (o.tz ?? 1)] : [cx + hx * (o.tx ?? 1), y0 + rise * f(s), cz + c * hz]); } return pts; };
    if (o.transX) rib(trans('x'), 1.4);
    if (o.transZ) rib(trans('z'), 1.4);
    k.keep(() => { if (o.bossMat) k.m(o.bossMat); boss(k, cx, y0 + rise + (o.dome || 0) - rd * 0.8, cz, rw * 1.8); });
  });
  return { f, H };
}
export { basis };

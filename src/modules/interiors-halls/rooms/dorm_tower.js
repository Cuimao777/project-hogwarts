// Shared fabric for the round tower dormitories: shell, stair turret and spiral flights.
import { PROF, TURN, v3, lerp, clamp, saturate, smoothstep, PI, TAU, opening, offset2, wallM, circle2, arc2 } from '../kit.js';
import { windowGeom, buildReveal, doorOutline, shiftP } from '../arch.js';
import { addDoor } from '../doors.js';
import { roomOwner } from '../../../world/ownership.js';
import { tpl, fabric, onWall, cylBand, ring, disc, wrapA, polar, inward, numeral, Frame, D2R } from './dorm_kit.js';
import { doorLeaf } from './dorm_doors.js';

export const DRUM = { pad: 0.14, thick: 0.26, gap: 1.7, doorH: 2.7 };

/** Describe the tower plan: windows sorted by angle and the wall bays between them. */
export function towerPlan(room) {
  const s = room.stairs.find((q) => q.kind === 'spiral') || null;
  const wins = room.windows.slice().sort((a, b) => a.ang - b.ang);
  const sa = s ? Math.atan2(s.z, s.x) : PI / 4;
  const bays = [];
  for (let i = 0; i < wins.length; i++) {
    const a0 = wins[i].ang, a1 = i + 1 < wins.length ? wins[i + 1].ang : wins[0].ang + TAU;
    const a = wrapA((a0 + a1) / 2);
    bays.push({ a, span: a1 - a0, rel: wrapA(a - sa) });
  }
  bays.sort((p, q) => p.rel - q.rel);
  const drumR = s ? s.r + DRUM.pad + DRUM.thick : 0;
  const clear = (x, z, r = 0) => !s || Math.hypot(x - s.x, z - s.z) > drumR + r;
  return { s, sa, wins, bays, drumR, clear, R: room.r, H: room.h };
}

/** Cylindrical wall with window holes, in a kit centred on the room. */
export function roundWall(k, R, H, holes, o = {}) {
  const C = TAU * R;
  let seam = 0, best = -1;
  const sorted = holes.map((h) => h.a).sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) { const a = sorted[i], b = i + 1 < sorted.length ? sorted[i + 1] : sorted[0] + TAU; if (b - a > best) { best = b - a; seam = (a + b) / 2; } }
  const u0 = seam * R;
  const polys = holes.map((h) => { let a = h.a; while (a < seam) a += TAU; while (a > seam + TAU) a -= TAU; return { pts: shiftP(h.poly, a * R, h.y) }; });
  const y0 = o.y0 || 0;
  k.wall(u0, y0, u0 + C, H, polys, {
    step: o.step || 1.0, vstep: o.vstep || 1.4,
    map: (u, y) => { const a = u / R, c = Math.cos(a), s = Math.sin(a); return [c * R, y, s * R, -c, 0, -s]; },
    pen: (u, y) => { k.occ(lerp(0.62, 1, smoothstep(0, 1.0, Math.min(y - y0, H - y)))); k.dirt((1 - smoothstep(0, 0.7, y)) * (o.grime ?? 0.25)); },
  });
}

export function roundColliders(room, cuts = []) {
  const R = room.r, N = Math.max(16, Math.round((TAU * R) / 1.6));
  for (let i = 0; i < N; i++) {
    let spans = [[(i / N) * TAU, ((i + 1) / N) * TAU]];
    for (const h of cuts) for (const off of [-TAU, 0, TAU, 2 * TAU]) { const c0 = h.a + off - h.half, c1 = h.a + off + h.half; spans = spans.flatMap(([p, q]) => [[p, Math.min(q, c0)], [Math.max(p, c1), q]]).filter(([p, q]) => q - p > 1e-3); }
    for (const [p, q] of spans) room.colWall(Math.cos(p) * (R + 0.2), Math.sin(p) * (R + 0.2), Math.cos(q) * (R + 0.2), Math.sin(q) * (R + 0.2), 0, room.h, 0.4);
  }
}

/** Window hole records for a round room. */
export function winHoles(room, reveal) {
  return room.windows.map((w) => { const G = windowGeom(w, reveal); return { a: w.ang, y: w.sill, G, win: w, poly: G.inner, hw: Math.max(...G.inner.map((p) => Math.abs(p[0]))), top: Math.max(...G.inner.map((p) => p[1])) }; });
}

/** Build (once) and place the shared fabric of a tower. style: { key, reveal, wall, floor, ceil, trim, dress(k, plan, holes) } */
export function towerFabric(room, W, plan, style) {
  const s = plan.s;
  const sig = `${style.key}_${s ? (s.up ? 'u' : '') + (s.down ? 'd' : '') + Math.round(s.x * 10) + '_' + Math.round(s.r * 10) : 'n'}_${plan.wins.length}`;
  const t = tpl(W, 'fab_' + sig, (k) => {
    const holes = winHoles(room, style.reveal);
    k.m(style.wall);
    roundWall(k, plan.R, plan.H, holes, { y0: style.wallY0 || 0 });
    for (const h of holes) onWall(k, h.a, plan.R, h.y, () => { k.m(style.revealMat || style.trim); buildReveal(k, h.win, h.G, style.reveal); }, true);
    const hole = s ? { x: s.x, z: s.z, r: s.r + 0.05 } : null;
    const ao = (x, z) => { let d = plan.R - Math.hypot(x, z); if (s) d = Math.min(d, Math.hypot(x - s.x, z - s.z) - plan.drumR); return lerp(0.55, 1, smoothstep(0, 1.8, d)); };
    k.m(style.floor);
    disc(k, plan.R + 0.3, 0, 1, { hole: s && s.down ? hole : null, ao: (x, z) => ao(x, z) });
    k.m('black'); disc(k, plan.R + 0.8, plan.H + 0.5, -1, { hole: s && s.up ? hole : null, seg: 24, rings: [0, 1] });
    if (style.ceil) { k.m(style.ceil); disc(k, plan.R + 0.3, plan.H, -1, { hole: s && s.up ? hole : null, ao: (x, z) => ao(x, z) * 0.9, uv: style.ceilUV }); }
    style.dress(k, plan, holes);
    if (s) drum(k, plan, style);
  }, { cap: 32768 });
  fabric(room, t);
  roundColliders(room);
  room.floorCol(s && s.down ? [{ x: s.x, z: s.z, r: s.r + 0.05 }] : []);
  if (s) stairRuntime(room, W, plan, style);
}

// ------------------------------------------------------------------ stair turret
/** The doorway sits on a flat porch projecting from the drum. Returns the porch frame. */
export function porch(plan) {
  const s = plan.s, c = Math.cos(s.a), d = Math.sin(s.a), dist = plan.drumR + 0.02;
  return { x: s.x + c * dist, z: s.z + d * dist, c, d, yaw: Math.atan2(c, d), dist };
}
export const drumOutline = (style) => doorOutline({ shape: style.doorShape || 'door', w: DRUM.gap, h: DRUM.doorH, d: {}, archKind: style.archKind });

function drum(k, plan, style) {
  const s = plan.s, Ri = s.r + DRUM.pad, Ro = plan.drumR, H = plan.H;
  const out = drumOutline(style);
  const P = porch(plan);
  const pw = DRUM.gap / 2 + 0.42; // porch half width
  const cutA = Math.asin(Math.min(0.95, pw / Ro));
  const ph = DRUM.doorH + (style.porchH ?? 0.75);
  // outer skin, leaving the porch sector open below ph
  k.m(style.drumMat || style.wall);
  const pen = (a, y) => k.occ(lerp(0.6, 1, smoothstep(0, 1.2, Math.min(y, H - y))));
  cylBand(k, Ro, 0, ph, s.a + cutA, s.a + TAU - cutA, { out: true, x: s.x, z: s.z, rows: 3, pen });
  cylBand(k, Ro, ph, H, 0, TAU, { out: true, x: s.x, z: s.z, rows: 2, pen });
  // inner skin with doorway
  const C = TAU * Ri;
  k.m(style.drumIn || style.drumMat || style.wall, 0.85);
  const hole = [{ pts: out.map(([x, y]) => [x, y < 1e-4 ? -0.01 : y]) }];
  k.wall(-C / 2, s.down ? -0.7 : 0, C / 2, H + (s.up ? 0.7 : 0), hole, { step: 0.6, vstep: 2, map: (u, y) => { const a = s.a + u / Ri, c = Math.cos(a), d = Math.sin(a); return [s.x + c * Ri, y, s.z + d * Ri, -c, 0, -d]; }, pen: () => k.occ(0.75) });
  // porch block
  k.tf(P.x, 0, P.z, P.yaw, () => {
    const depth = P.dist - Math.sqrt(Math.max(0, Ri * Ri - (DRUM.gap / 2) ** 2)) + 0.05;
    const side = P.dist - Math.sqrt(Ro * Ro - pw * pw) + 0.05;
    k.m(style.porchMat || style.trim);
    k.wall(-pw, 0, pw, ph, hole, {});
    for (const e of [-1, 1]) k.rectZY(-side, 0, 0, ph, e * pw, e);
    k.rectXZ(-pw, -side - 0.3, pw, 0, ph);
    k.m(style.drumIn || style.drumMat || style.wall, 0.85);
    k.reveal(out, 0, out, -depth, { aoA: 0.9, aoB: 0.7 });
    k.m(style.stepMat || style.trim, 0.75); k.rectXZ(-DRUM.gap / 2, -depth - 0.5, DRUM.gap / 2, 0.12, 0.006);
    style.porch(k, out, pw, ph, side);
  });
  // mouldings around the drum
  k.m(style.trim);
  ring(k, Ro, 0, [[0, 0.1], [0.3, 0.1], [0.36, 0.05], [0.42, 0]], s.a + cutA, s.a + TAU - cutA, { out: true, x: s.x, z: s.z });
  ring(k, Ro, H - 0.5, [[0, 0], [0.08, 0.06], [0.16, 0.08], [0.3, 0.2], [0.5, 0.24]], 0, TAU, { out: true, x: s.x, z: s.z });
  if (style.drumDress) style.drumDress(k, plan, Ro, cutA);
}

function stairRuntime(room, W, plan, style) {
  const s = plan.s, Ri = s.r + DRUM.pad, Ro = plan.drumR, P = porch(plan);
  const half = (DRUM.gap / 2) / Ri, n = 18, rr = (Ri + Ro) / 2;
  for (let i = 0; i < n; i++) {
    const a0 = s.a + half + ((TAU - 2 * half) * i) / n, a1 = s.a + half + ((TAU - 2 * half) * (i + 1)) / n;
    room.colWall(s.x + Math.cos(a0) * rr, s.z + Math.sin(a0) * rr, s.x + Math.cos(a1) * rr, s.z + Math.sin(a1) * rr, 0, plan.H, DRUM.thick);
  }
  const F = new Frame(room, P.x, P.z, P.yaw);
  for (const e of [-1, 1]) F.col(e * (DRUM.gap / 2 + 0.21), -0.15, 0.42, 3, 0.3);
  room.reserve(s.x, s.z, Ro + 0.3);
  F.reserve(0, 0.8, 1.3);

  // flights that the core module leaves undrawn
  for (const f of s.flights || []) {
    const [sid, idx] = f.id.split('.');
    const st = room.ctx.plan.stairs.find((q) => q.id === sid), fl = st?.flights[+idx];
    if (!fl) continue;
    const other = fl.a === room.id ? fl.b : fl.a;
    if (s.live && roomOwner(other) !== 'halls') continue;
    const rise = Math.abs(fl.to[1] - fl.from[1]);
    const isDorm = /_dorm_/.test(other);
    if (!f.up && isDorm && W.byId.has(other)) continue; // drawn by the dorm below
    if (style.skipFlight?.(other, W, f)) continue;
    const last = !f.up && !s.up;
    const t = tpl(W, `helix_${style.key}_${Math.round(rise * 10)}_${Math.round(s.r * 10)}_${last ? 'L' : ''}`, (k) => helix(k, s.r, rise, style, last), { cap: 8192 });
    room.inst(t, s.x, f.up ? 0 : -rise, s.z, -s.a);
  }
  if (!s.live) room.colCyl(s.x, 0, s.z, 0.3, plan.H);
  // without the core module nothing closes the shaft below the lowest flight we draw
  const below = (s.flights || []).find((q) => !q.up), [bid, bi] = below ? below.id.split('.') : [];
  const bf = below && room.ctx.plan.stairs.find((q) => q.id === bid)?.flights[+bi];
  if (!s.live && bf && !W.byId.has(bf.a === room.id ? bf.b : bf.a)) room.inst(tpl(W, 'shaftcap_' + Math.round(s.r * 10), (k) => { k.m('black'); k.disc(0, 0, 0, Ri + 0.05, 16); }), s.x, -2.6, s.z);

  // door standing open into the room
  const year = room.plan.year || 1;
  const [dx, dz] = F.p(0, 0.02);
  addDoor(W, room, {
    id: `${room.id}_door`, pos: room.W(dx, 0, dz), dir: room.Wd(P.c, P.d), w: DRUM.gap, h: DRUM.doorH,
    shape: style.doorShape || 'door', archKind: style.archKind, startOpen: true, double: true, angle: style.doorAngle || 2.5,
    custom: doorLeaf(style.house, year, true),
  });
  // year plaque over the door
  const pl = tpl(W, `plaque_${style.key}_${year}`, (k) => {
    k.m(style.plaque || 'oak_dark'); k.slab([[-0.36, -0.16], [-0.4, 0], [-0.36, 0.16], [0.36, 0.16], [0.4, 0], [0.36, -0.16]], 0, 0.04, { bevel: 0.012 });
    k.m(style.plaqueMetal || 'gold_old'); numeral(k, year, 0.18, 0.04, 0.012);
  });
  F.inst(pl, 0, DRUM.doorH + (style.plaqueY ?? 0.45), 0.0);
  plan.porch = F;
}

/** Spiral flight matching the core helix: starts at angle 0 (local +x), turns toward +z. */
function helix(k, R, rise, style, last) {
  const r0 = 0.3, rm = (r0 + R) / 2, land = 1.0;
  const need = rise / 0.6 + land * 2;
  let sw = Math.max(0, Math.round(need / rm / TAU)) * TAU;
  while ((sw * rm - land * 2) * 0.95 < rise) sw += TAU;
  const f0 = Math.min(0.2, land / (sw * rm)), n = Math.round(rise / 0.19), span = 1 - 2 * f0, dt = span / n, dy = rise / n;
  const Ro = R + DRUM.pad + 0.02;
  const P = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
  const sector = (a0, a1, y, th, m = 2) => {
    for (let i = 0; i < m; i++) {
      const p = lerp(a0, a1, i / m), q = lerp(a0, a1, (i + 1) / m);
      k.face(P(p, r0 - 0.05, y), P(p, Ro, y), P(q, Ro, y), P(q, r0 - 0.05, y), [0, 1, 0]);
      if (th) k.face(P(p, r0 - 0.05, y - th), P(p, Ro, y - th), P(q, Ro, y - th), P(q, r0 - 0.05, y - th), [0, -1, 0]);
    }
    k.face(P(a0, r0 - 0.05, y - (th || dy + 0.1)), P(a0, Ro, y - (th || dy + 0.1)), P(a0, Ro, y), P(a0, r0 - 0.05, y), [Math.sin(a0), 0, -Math.cos(a0)]);
  };
  const mat = style.stepMat || style.trim;
  for (let i = 0; i < n; i++) {
    k.m(mat, 0.8 + k.R() * 0.15);
    const a0 = (f0 + i * dt) * sw, a1 = a0 + dt * sw;
    sector(a0, a1, (i + 1) * dy - dy * 0.4, 0, 2);
  }
  k.m(mat, 0.85);
  sector(0, f0 * sw, 0, 0.3, 4);
  sector((1 - f0) * sw, sw + (last ? 0.5 : 0), rise, 0.3, 5);
  k.m(style.drumIn || style.wall, 0.7);
  const Y = (t) => rise * saturate((t - f0) / span);
  k.surf(Math.ceil(sw / 0.3), 1, (u, v) => { const t = lerp(f0, 1 - f0, u); return P(t * sw, lerp(r0 - 0.05, Ro, v), Y(t) - 0.4); }, { face: [0, -1, 0], uv: [sw * 1.2, 2] });
  k.m(mat, 0.9);
  k.cyl(0, 0, 0, r0, r0, rise + (last ? 1.1 : 0), 14, last ? 1 : 0);
  if (last) k.ball(0, rise + 1.25, 0, 0.24, 1, 10);
  // handrail on the wall
  k.m(style.rail || 'iron');
  const N = Math.ceil(sw / 0.35), pts = [];
  for (let i = 0; i <= N; i++) { const t = lerp(f0, 1 - f0, i / N); pts.push(P(t * sw, R + 0.04, Y(t) + 0.95)); }
  k.pipe(pts, 0.022, 5);
}

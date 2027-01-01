// Seventh-floor corridors: the passage of the hidden room and the approach to the portrait hole.
import { corbel } from '../../lib.js';
import { PI, HP, TAU, lerp, clamp, curve, smooth, archFn, archPts, opening, shift, offset2, sides, uOf, wallMap, cut, stampAt, HOUSES, CANDLE, TORCH, LAMPC, MOON, W_CASTLE, zAxis, ringV, circ, discZ, annulusZ, annulusY, starRelief, ell, boss, limb, spindle, turned, finial, scroll, leaf, rosette, pinnacle, fbox, panel, frameRect, bar2, topAt, fxAt, lines, eased, spriteI, motes, pooled, cloth, swag, tassel, mul } from './common.js';
import { shell, vaultPlan, even, drawVault, respond, vaultCorbel, wainscotRun, arcadeRun, blindArch, doorSurrounds, runner, medallion, foil, canopy, inscription, eachWall, course } from './arch.js';
import { girandole, cresset, corona, brassChandelier, banner, tapestry, framed, noticeBoard, candleGroup, hangingLamp, torchere, candelabrum } from './fittings.js';
import { statue, shieldG, benchG, tableG } from './props.js';
import { art, artQuad } from './shader.js';

// ====================================================================== ror corridor
const RV = vaultPlan(even(-20, 20, 8), [-2.5, 2.5], 3.3, 2.1, { pointed: 0.15, dome: 0.06 });

/** Applied Gothic window with stained lights, standing proud of a blind wall. */
function stainedBay(R, w, h, y0, o = {}) {
  const mat = o.mat || 'minor_trim', d = 0.22;
  R.geo((g) => {
    const pts = shift(opening('gothic', w, h, 10, Math.min(h * 0.45, w * 0.8)), 0, y0);
    const outer = offset2(pts, 0.3);
    g.m(mat); g.band(pts, outer, 0, d, { back: false });
    g.archMould(pts, 'archivolt', 0.26, 0.1, d);
    g.bmm(-w / 2 - 0.4, y0 - 0.12, 0, w / 2 + 0.4, y0 + 0.02, d + 0.16, 0.02);
    g.mould(-w / 2 - 0.3, w / 2 + 0.3, y0 - 0.3, 'cavetto', d + 0.08, 0.18);
    art(g, 'stained'); g.c(o.tint || [1, 1, 1]);
    const n = o.lights || 3, lw = w / n, sp = pts[1][1];
    for (let i = 0; i < n; i++) {
      const cx = -w / 2 + (i + 0.5) * lw, sub = n === 1 ? pts : shift(opening('lancet', lw, sp - y0 + lw * 0.9, 6, lw * 1.0), cx, y0);
      const fixed = n === 1 ? pts : sub.map((p) => [p[0], Math.min(p[1], topAt(pts, clamp(p[0], -w / 2 + 0.005, w / 2 - 0.005)))]);
      const vh = Math.max(lw * 2.5, ...fixed.map((p) => p[1] - y0));
      art(g, 'stained'); g.c(o.tint || [1, 1, 1]);
      g.fill(fixed, 0.03, 1, (p) => [(p[0] - cx) / lw + 0.5, (p[1] - y0) / vh]);
      g.m(mat).c(1); if (n > 1) bar2(g, fixed.slice(1, -1), 0.06, 0.1, 0.08);
      if (i) g.bb(cx - lw / 2, (y0 + sp) / 2, 0.08, 0.08, sp - y0, 0.12, 0.015);
    }
    g.m('window').c(0.8, 0.75, 0.7); g.fill(pts, 0.015); g.c(1);
    g.m(mat);
    const fy = sp + lw * 0.9 + (y0 + h - sp - lw * 0.9) * 0.42, fr = Math.min(w * 0.2, (y0 + h - sp - lw * 0.9) * 0.4);
    if (fr > 0.12) foil(g, 0, fy, 0.08, fr, 4, 0.035);
    g.bb(0, y0 + (sp - y0) * 0.5, 0.07, w, 0.05, 0.08, 0.01);
  });
  if (o.light !== 0) {
    R.light(0, y0 + h * 0.55, 1.4, { mode: 'day', i: o.light || 14, r: 9, size: 1.4, flicker: 0, vol: 0.3 });
    R.light(0, y0 + h * 0.7, 0.6, { mode: 'night', i: (o.light || 14) * 1.3, r: 12, color: MOON, size: 1, flicker: 0, dir: [0, -0.6, 1], angle: 38, vol: 0.5 });
    if (!R.dry) R.fx.shaft([0, y0 + h * 0.5, 0.2], [w * 0.4, 0, 0], [0, h * 0.4, 0], [0, -(y0 + h * 0.5), o.len || 5], { out: [0, -1], a: 0.35, layers: 5 });
  }
}

/** Statue in a canopied niche. */
function nicheStatue(R, pose, o = {}) {
  const mat = o.mat || 'minor_trim';
  R.solid(0, 0.32, 1.0, 0.64, 2.6, 0, { walk: false });
  R.geo((g) => {
    g.m(mat);
    const foot = [[-0.52, 0], [0.52, 0], [0.52, 0.4], [0.3, 0.64], [-0.3, 0.64], [-0.52, 0.4]];
    const core = [[-0.42, 0], [0.42, 0], [0.42, 0.34], [0.24, 0.54], [-0.24, 0.54], [-0.42, 0.34]];
    g.slab(foot, 0, 0.2, { bevel: 0.02 });
    g.slab(core, 0.2, 0.7);
    g.slab(foot, 0.7, 0.8, { bevel: 0.02, bottom: true });
    for (const x of [-0.12, 0.12]) { const q = shift(opening('lancet', 0.16, 0.38, 4, 0.16), x, 0.26); g.m('minor_gstone').c(0.6); g.fill(q, 0.545); g.c(1).m(mat); g.archMould(q, 'archivoltS', 0.03, 0.025, 0.54); }
    blindArch(g, 0, 0.8, 1.1, 2.2, { mat, back: o.back || 'minor_wallred', backTint: [0.7, 0.7, 0.7], mw: 0.14, d: 0.08, sill: false, rise: 0.7 });
    canopy(g, 0, 2.72, 1.04, 0.68, 0.9, { mat });
    g.m(mat);
    for (const s of [-1, 1]) { g.cyl(s * 0.52, 0.8, 0.34, 0.028, 0.028, 1.95, 8, 0); g.lathe([[0.05, 0.8], [0.05, 0.85], [0.03, 0.9]], { x: s * 0.52, z: 0.34, seg: 8 }); g.lathe([[0.03, 2.62], [0.05, 2.7], [0.05, 2.74]], { x: s * 0.52, z: 0.34, seg: 8 }); }
    stampAt(g, `nst${pose}${o.smat}`, (q) => { q.m(o.smat || 'minor_sculpt'); statue(q, pose, o); }, 0, 0.8, 0.3, 0, [0.9, 0.9, 0.85]);
  });
}

function greatVase(g) {
  g.m('minor_gtrim'); g.lathe([[0.36, 0], [0.36, 0.1], [0.3, 0.14], [0.3, 0.2], [0, 0.2]], { seg: 8, flat: true });
  g.in(0, 0.2, 0, () => {
    const prof = [[0.16, 0], [0.18, 0.05], [0.15, 0.1], [0.24, 0.3], [0.34, 0.6], [0.37, 0.85], [0.33, 1.05], [0.2, 1.2], [0.13, 1.3], [0.13, 1.45], [0.2, 1.58], [0.21, 1.62], [0.18, 1.62], [0.1, 1.45], [0, 1.4]];
    const rad = (y) => { for (let i = 1; i < 12; i++) if (y <= prof[i][1]) { const a = prof[Math.max(0, i - 2)], b = prof[i - 1], c = prof[i], d = prof[i + 1], t = (y - b[1]) / (c[1] - b[1]); return 0.5 * (2 * b[0] + (c[0] - a[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t * t + (3 * b[0] - a[0] - 3 * c[0] + d[0]) * t * t * t); } return 0.2; };
    art(g, 'porcelain');
    g.surf(48, 32, (u, v) => { const a = u * TAU, y = lerp(0, 1.6, v), r = rad(y); return [Math.sin(a) * r, y, Math.cos(a) * r]; }, { wrap: true, uv: (u, v) => [u, v] });
    g.m('minor_enamel').c(0.6, 0.6, 0.58); g.lathe([[0.2, 1.59], [0.21, 1.62], [0.18, 1.62], [0.1, 1.45], [0, 1.4]], { seg: 32 });
    g.c(1).m('minor_gilt'); g.torus(0, 1.6, 0, 0.205, 0.015, 24, 4);
    for (const s of [-1, 1]) limb(g, [[s * 0.13, 1.42, 0], [s * 0.3, 1.5, 0], [s * 0.36, 1.3, 0], [s * 0.3, 1.1, 0]], 0.025, 0.02, 6);
  });
}

function ror(R) {
  const S = sides(R), N = wallMap(R, S.n), Sm = wallMap(R, S.s);
  const TRIM = 'minor_trim';
  // reserved stretches: whole bays holding the hidden door and the tapestry (with fallbacks when slots are absent)
  const keep = [];
  const slots = R.slots.filter((s) => s.kind === 'door' || s.kind === 'tapestry');
  const list = slots.length ? slots : [{ kind: 'door', x: -2.5, z: 2.5, w: 4.4, nz: -1 }, { kind: 'tapestry', x: -7.5, z: -2.5, w: 4.1, nz: 1 }];
  for (const s of list) {
    const w = s.nz > 0 ? S.n : S.s, map = wallMap(R, w);
    const x0 = Math.floor((s.x - s.w / 2 + 0.05 + 20) / 5) * 5 - 20, x1 = Math.ceil((s.x + s.w / 2 - 0.05 + 20) / 5) * 5 - 20;
    keep.push({ w, x0, x1, s });
    const a = uOf(w, x0, w.z), b = uOf(w, x1, w.z);
    map.items.push({ k: 'keep', u0: Math.min(a, b) + 0.3, u1: Math.max(a, b) - 0.3, y0: -1, y1: 99, m: 0 });
    if (s.kind === 'door') R.reserve(s.x, w.z + w.nz * 1.0, s.w + 0.6, 2.0);
    else R.reserve(s.x, w.z + w.nz * 0.6, s.w, 1.2);
  }
  const kept = (w, x, pad = 0) => keep.some((k) => k.w === w && x > k.x0 - pad && x < k.x1 + pad);
  const at = (w, x, fn, d = 0) => w.at(uOf(w, x, w.z), fn, d);
  const take = (w, x, half, y0 = -1, y1 = 99) => { const u = uOf(w, x, w.z); wallMap(R, w).take(u - half, u + half, y0, y1); };
  const free = (w, x, half, y0, y1, o) => wallMap(R, w).free(uOf(w, x, w.z), half, y0, y1, o);

  // ---- vault on the default bay grid
  R.geo((g) => drawVault(g, RV, {
    web: 'minor_vault', rib: TRIM, rw: 0.17, tw: 1.9, td: 1.5, boss: 'minor_gilt', ridge: true, tierceron: true, lierne: true, n: 7,
    wallRibs: (x, z) => { if (Math.abs(x) > 19.9) return true; const w = z < 0 ? S.n : S.s; if (kept(w, x)) return false; if (z < 0 && (Math.abs(x) > 15 || Math.abs(x) < 5)) return false; if (z > 0 && x > 0 && x < 10) return false; return true; },
  }));

  // ---- responds at the bay divisions
  for (const w of [S.n, S.s]) for (let x = -15; x <= 15; x += 5) {
    const map = wallMap(R, w), u = uOf(w, x, w.z);
    const blocked = map.items.some((it) => it.k === 'portrait' && u + 0.3 > it.u0 - 0.1 && u - 0.3 < it.u1 + 0.1);
    if (blocked) continue;
    const inOpening = w.doors.some((d) => Math.abs(d.u - u) < d.o.w / 2 + 0.3);
    if (inOpening) { if (w === S.n && Math.abs(x) === 15) at(w, x + (x < 0 ? 0.32 : -0.32), () => R.geo((g) => respond(g, 0, 0, 3.3, { r: 0.1, mat: TRIM, shaftMat: 'minor_marbled', band: true }))); if (w === S.n && Math.abs(x) === 15) take(w, x + (x < 0 ? 0.32 : -0.32), 0.3); continue; }
    at(w, x, () => R.geo((g) => { respond(g, 0, 0, 3.3, { r: 0.1, mat: TRIM, shaftMat: 'minor_marbled', band: true }); }));
    if (!blocked) { take(w, x, 0.3); R.solid(...w.pt(u, 0.1), 0.5, 0.2, 3, w.yaw, { shadow: false, walk: false }); }
  }
  // corner shafts
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { if (sz < 0) continue; R.geo((g) => g.in(sx * 20, 0, sz * 2.5, Math.atan2(-sx, -sz), () => respond(g, 0, 0, 3.3, { r: 0.1, mat: TRIM, single: true, back: false }))); }

  doorSurrounds(R, { mat: TRIM, mw: 0.3, colMat: 'minor_marbled', hood: true, key: true, skip: (d) => d.id === 'door_215' });
  // grand surround for the arch from the stair well
  const well = R.doors.find((d) => d.id === 'door_215');
  if (well) R.onWall(well, () => R.geo((g) => {
    const sp = R.W.doorSpec(well.P), s0 = sp.pts[1][1];
    g.m(TRIM); g.archMould(sp.pts, 'archivolt', 0.42, 0.2);
    g.archMould(offset2(sp.pts.slice(1, -1), 0.43), [[0, 0], [0.03, 0.24], [0.1, 0.26], [0.13, 0]], 0.13, 0.26);
    for (const s of [-1, 1]) {
      const x = s * (sp.w / 2 + 0.22);
      fbox(g, x - 0.3, 0, 0, x + 0.3, 0.4, 0.34, 0.025, 'y');
      for (const o of [-0.12, 0.12]) { g.m('minor_marbled'); g.cyl(x + o, 0.5, 0.22, 0.06, 0.06, s0 - 0.75, 10, 0); g.m(TRIM); g.lathe([[0.1, 0.4], [0.1, 0.45], [0.065, 0.52]], { x: x + o, z: 0.22, seg: 10 }); g.lathe([[0.065, s0 - 0.28], [0.11, s0 - 0.1], [0.11, s0 - 0.05]], { x: x + o, z: 0.22, seg: 10 }); }
      fbox(g, x - 0.32, s0 - 0.06, 0, x + 0.32, s0 + 0.06, 0.36, 0.02);
    }
    g.prism([[-0.16, sp.h - 0.05], [0.16, sp.h - 0.05], [0.24, sp.h + 0.55], [-0.24, sp.h + 0.55]], 0, 0.3, { bevel: 0.02, back: false });
    g.m('minor_gilt'); rosette(g, 0, sp.h + 0.25, 0.3, 0.14, 8);
  }));
  if (well) take(S.n, 0, 3.65);

  // ---- end walls: tall stained windows
  S.w.at(0, () => stainedBay(R, 2.2, 3.5, 1.0, { light: 16, len: 7 }));
  S.e.at(0, () => stainedBay(R, 2.2, 3.5, 1.0, { light: 16, len: 7 }));

  // ---- the man-sized vase west of the blank wall
  const door = keep.find((k) => k.s.kind === 'door');
  const vx = door ? door.x0 - 1.0 : -6, vw = door ? door.w : S.s;
  if (free(vw, vx, 0.5, 0, 2.2)) {
    take(vw, vx, 0.7, 0, 3);
    at(vw, vx, () => {
      R.post(0, 0.55, 0.4, 1.9, { walk: false });
      R.geo((g) => { g.in(0, 0, 0.55, 0.4, () => greatVase(g)); blindArch(g, 0, 0.3, 1.2, 2.6, { mat: TRIM, back: 'minor_wallblue', mw: 0.14, d: 0.08, sill: false }); });
      const fx = fxAt(R, 0, 1.4, 0.6);
      R.use(0, 1.3, 0.6, '端详大花瓶 Examine the great vase', (c, s) => { fx.sound('clink', 0.5, 0.7); lines(fx, s, [['一人高的青花大瓶。据说有人在它旁边来回踱步，墙上就会出现一扇门。', 'A vase as tall as a man. They say that if you pace past it, a door appears in the wall.'], ['瓶底刻着一行小字：“心诚则灵，往返三巡。”', 'Tiny letters round the foot read: "Ask in earnest, and pass three times."']]); }, { id: 'vase', r: 0.6 });
    });
  }
  // a small lancet on the other side, where the wall allows
  if (door) {
    const lx = door.x1 + 1.5;
    if (free(door.w, lx, 0.75, 0.8, 3.6)) { take(door.w, lx, 0.85); at(door.w, lx, () => stainedBay(R, 0.8, 2.3, 1.2, { lights: 1, light: 8, len: 3.5 })); }
  }

  // ---- furnishings along the free bays
  const put = (w, x, half, y0, y1, fn) => { if (!free(w, x, half, y0, y1, { m: 0.15 })) return false; take(w, x, half, y0, y1); at(w, x, fn); return true; };
  // north, west bay: statue between torches
  put(S.n, -12.4, 0.75, 0, 4.2, () => nicheStatue(R, 0, { beard: true, hat: true }));
  put(S.n, -13.9, 0.2, 1.8, 3, () => cresset(R, 0, 2.2, { light: 14 }));
  put(S.n, -10.9, 0.2, 1.8, 3, () => cresset(R, 0, 2.2, { light: 0 }));
  put(S.n, -4.15, 0.2, 1.8, 3, () => cresset(R, 0, 2.2, { light: 14 }));
  put(S.n, 4.15, 0.2, 1.8, 3, () => cresset(R, 0, 2.2, { light: 14 }));
  // north, east bays
  put(S.n, 7.5, 1.75, 1.3, 4, () => R.geo((g) => tapestry(g, 'tapestry_hunt', 0, 3.75, 3.3)));
  put(S.n, 7.5, 1.2, 0, 1.0, () => stoneBench(R, 2.2));
  put(S.n, 12.4, 0.75, 0, 4.2, () => nicheStatue(R, 2, { wreath: true }));
  put(S.n, 10.9, 0.2, 1.8, 3, () => cresset(R, 0, 2.2, { light: 14 }));
  put(S.n, 13.9, 0.2, 1.8, 3, () => cresset(R, 0, 2.2, { light: 12 }));
  // south
  put(S.s, -8.4, 0.8, 1.4, 3.6, () => R.geo((g) => { blindArch(g, 0, 1.3, 1.5, 2.6, { mat: TRIM, back: 'minor_wallred', mw: 0.16, key: true }); g.in(0, 2.4, 0.08, () => shieldG(g, 'crest', 0.8, 1.0, 'minor_gilt')); }));
  put(S.s, -11.2, 0.2, 1.8, 3, () => cresset(R, 0, 2.2, { light: 14 }));
  put(S.s, -17.1, 0.15, 1.8, 3, () => cresset(R, 0, 2.2, { light: 12 }));
  put(S.s, -14.6, 1.1, 0, 0.9, () => stoneBench(R, 2.0));
  put(S.s, 8.2, 0.9, 1.4, 3.8, () => R.geo((g) => { blindArch(g, 0, 1.25, 1.9, 2.9, { mat: TRIM, back: 'minor_wallgreen', mw: 0.16, key: true, rise: 1.0 }); framed(g, 'landscape', 0, 2.25, 1.4, { f: 0.1, z: 0.01 }); g.m('minor_gilt'); rosette(g, 0, 3.4, 0.01, 0.2, 8); }));
  put(S.s, 8.2, 0.8, 0, 1.0, () => {
    R.solid(0, 0.3, 1.5, 0.5, 0.85); R.geo((g) => g.in(0, 0, 0.3, () => tableG(g, 1.5, 0.5, 0.85, 'minor_oakd', { drawers: 1 })));
    candleGroup(R, -0.45, 0.85, 0.3, { light: 3 }); R.movable('tome', 0.1, 0.85, 0.3, 0.3, { tint: [0.2, 0.25, 0.4] }); R.breakable('vase', 0.5, 0.85, 0.3, 0, { s: 0.9 });
  });
  put(S.s, 12.5, 1.6, 1.3, 4.2, () => R.geo((g) => { for (const [i, x] of [[0, -1.05], [1, 0], [2, 1.05]]) { const h = i === 1 ? 2.7 : 2.3; const pts = blindArch(g, x, 1.35, 0.8, h, { mat: TRIM, shape: 'lancet', back: 'minor_navy', mw: 0.1, d: 0.08, simple: true }); g.in(x, 2.3, 0.06, () => shieldG(g, 'arms' + [0, 6, 4][i], 0.5, 0.62, 'minor_gilt')); g.m('minor_gilt'); starRelief(g, x, 3.1 + (i === 1 ? 0.2 : 0), 0.02, 0.14, 8, 0.4, 0.04); void pts; } }));
  put(S.s, 12.5, 1.2, 0, 1.0, () => stoneBench(R, 2.2));
  put(S.s, 10.6, 0.15, 1.8, 3, () => cresset(R, 0, 2.2, { light: 12 }));
  put(S.s, 14.4, 0.15, 1.8, 3, () => cresset(R, 0, 2.2, { light: 0 }));
  put(S.s, 16.3, 0.6, 0, 2.5, () => { R.prop('minor_pedestal', 0, 0, 0.4, 0); R.prop('minor_bust3', 0, 1.15, 0.4, 0); });
  put(S.s, 6.85, 0.15, 1.8, 3, () => cresset(R, 0, 2.2, { light: 12 }));

  // ---- dado arcading and skirting everywhere else
  eachWall(R, (g, map, w) => {
    const isEnd = Math.abs(w.nx) > 0.7;
    if (isEnd) { g.m(TRIM); course(g, map, 0, 'plinth', 0.08, 0.3); for (const s of [-1, 1]) arcadeRun(g, s < 0 ? -2.3 : 1.55, s < 0 ? -1.55 : 2.3, 1.6, { mat: TRIM, back: 'minor_gstone', trefoil: true }); return; }
    for (const it of map.items) if (it.k === 'door' && it.o?.P) it.m = 0.45;
    for (const [a, b] of map.spans(0, 1.25, { min: 0.3 })) {
      if (b - a > 1.0) arcadeRun(g, a, b, 1.15, { mat: TRIM, back: 'minor_gstone', backTint: [0.75, 0.75, 0.75], trefoil: true, pitch: 0.62 });
      else { g.m(TRIM); g.mould(a, b, 0, 'plinth', 0.08, 0.3); }
    }
  });

  // ---- floor: inlaid borders and a medallion before the well arch
  R.geo((g) => {
    g.m('minor_marbled').c(1);
    for (const s of [-1, 1]) { g.hrect(-19.4, s * 1.75 - 0.12, 19.4, s * 1.75 + 0.12, 0.005); g.hrect(s * 19.4 - 0.12, -1.87, s * 19.4 + 0.12, 1.87, 0.005); }
    g.m('minor_brass').c(0.7); for (const s of [-1, 1]) g.hrect(-19.2, s * 1.58 - 0.015, 19.2, s * 1.58 + 0.015, 0.006); g.c(1);
    for (let x = -15; x <= 15; x += 5) { g.m('minor_marbled'); g.hrect(x - 0.08, -1.63, x + 0.08, 1.63, 0.005); }
    medallion(g, 2.5, 0, 1.35, { n: 8, gt: [0.6, 0.58, 0.55] });
    medallion(g, -12.5, 0, 1.2, { n: 8, gt: [0.6, 0.58, 0.55] }); medallion(g, 12.5, 0, 1.2, { n: 8, gt: [0.6, 0.58, 0.55] });
  });

  // ---- hanging lights
  for (const [x, l] of [[-17.5, 16], [-7.5, 20], [7.5, 18], [17.5, 16]]) corona(R, x, 3.75, 0, { r: 0.75, n: 8, light: l, range: 11, trim: 'minor_gilt', top: 5.2 });
  if (door) R.light(door.s.x, 3.6, door.w.z + door.w.nz * 3.2, { i: 8, r: 7, color: LAMPC, flicker: 0.04, size: 1, vol: 0.1 });
  const tap = keep.find((k) => k.s.kind === 'tapestry');
  if (tap) R.light(tap.s.x, 3.0, tap.w.z + tap.w.nz * 3.0, { i: 6, r: 6, color: LAMPC, flicker: 0.03, size: 1, vol: 0 });
  R.light(-14.6, 3.2, 0.2, { i: 6, r: 6, color: LAMPC, flicker: 0.03, size: 1, vol: 0 });
  R.movable('book', 7.9, 0.46, -2.2, 0.3, { tint: [0.3, 0.12, 0.08] });
  motes(R, -16, 2.2, 0, [6, 3, 3]); motes(R, 16, 2.2, 0, [6, 3, 3]);

  R.view([-16.8, 1.7, 0.3], [0, 2.3, -0.5], 68);
  R.view([13.5, 1.7, -0.8], [-6, 2.4, 1.0], 66);
  R.view([-11.8, 1.65, 1.0], [-5, 2.2, -2.2], 70);
}
function stoneBench(R, w) {
  R.solid(0, 0.28, w, 0.5, 0.46);
  R.geo((g) => {
    g.m('minor_trim'); g.bmm(-w / 2, 0.36, 0.02, w / 2, 0.46, 0.54, 0.025);
    for (const s of [-1, 1]) g.in(s * (w / 2 - 0.25), 0, 0, -HP, () => g.prism([[0.02, 0], [0.46, 0], [0.46, 0.08], [0.36, 0.18], [0.4, 0.28], [0.48, 0.36], [0.02, 0.36]], -0.08, 0.08, { bevel: 0.015 }));
  });
  for (const s of [-0.5, 0.5]) R.seat(s, 0.3, 0, 'bench', { height: 0.46 });
}

export const rorDef = pooled({
  style: shell({ wall: 'minor_stone', trim: 'minor_trim', floor: 'minor_flags', ceiling: 'custom', ceilAt: RV.at, wallTop: 5.4 }),
  look: { min: 0.8, bounce: [0.032, 0.022, 0.014], day: 0.12, base: [0.005, 0.006, 0.01], haze: 0.006, topFall: 0.6, grime: 0.4 },
  reroute: false, fixtures: false, build: ror,
});

// ====================================================================== portrait-hole corridor
const FH = 6.3;
const FV = vaultPlan([-2.5, 2.5], [-5.5, -1.6, 1.6, 5.5], 3.9, FH - 3.9, { pointed: 0.5, dome: 0.05 });
export function raiseFatLady(W) { if (W.L.get('fat_lady_corridor') && W.headroom('fat_lady_corridor') >= FH + 0.2) W.raise('fat_lady_corridor', FH); }

function hoopPts(r, cy, cx = 0, n = 32) { const a0 = Math.asin(clamp(-cy / r, -1, 1)); return curve(n, (t) => { const a = PI - a0 - (PI - 2 * a0) * t; return [cx + Math.cos(a) * r, Math.max(0, cy + Math.sin(a) * r)]; }); }

/** Seated heraldic lion carved in stone, facing +Z. */
function lionG(g) {
  ell(g, 0, 0.22, -0.12, 0.2, 0.22, 0.24, 12); // haunches
  ell(g, 0, 0.48, 0.02, 0.17, 0.3, 0.18, 12, [0.3, 0, 0]); // chest
  for (const s of [-1, 1]) {
    limb(g, [[s * 0.1, 0.5, 0.1], [s * 0.11, 0.25, 0.16], [s * 0.11, 0.05, 0.2]], 0.06, 0.045, 8);
    ell(g, s * 0.11, 0.04, 0.25, 0.06, 0.045, 0.08, 8);
    ell(g, s * 0.17, 0.16, -0.1, 0.08, 0.15, 0.18, 8); ell(g, s * 0.19, 0.04, 0.06, 0.055, 0.04, 0.1, 8);
  }
  limb(g, [[0, 0.1, -0.32], [0.25, 0.05, -0.3], [0.3, 0.05, 0], [0.26, 0.12, 0.15]], 0.03, 0.02, 6); g.ball(0.26, 0.14, 0.17, 0.045, 6);
  // mane
  g.in(0, 0.78, 0.08, [HP - 0.2, 0, 0], () => g.lathe([[0.12, -0.16], [0.24, -0.08], [0.26, 0.02], [0.2, 0.1], [0.1, 0.13]], { seg: 20, smooth: true, rmod: (t, v) => 1 + 0.12 * Math.sin(t * TAU * 10 + v * 3) }), [1, 1, 1.15]);
  ell(g, 0, 0.8, 0.2, 0.12, 0.13, 0.12, 10);
  ell(g, 0, 0.75, 0.3, 0.07, 0.055, 0.07, 8); ell(g, 0, 0.785, 0.36, 0.03, 0.02, 0.02, 6); ell(g, 0, 0.69, 0.28, 0.05, 0.025, 0.05, 6);
  for (const s of [-1, 1]) { ell(g, s * 0.1, 0.92, 0.18, 0.035, 0.04, 0.02, 6); g.ao(0.4); ell(g, s * 0.05, 0.83, 0.305, 0.018, 0.012, 0.01, 5); g.ao(1); ell(g, s * 0.05, 0.855, 0.3, 0.035, 0.012, 0.02, 5); }
}
function portalSurround(R, d) {
  const T = 'minor_wtrim', halls = !!W_CASTLE.halls;
  const cx = 0.12, cy = 0.86, r = 0.88, L = -0.91;
  R.onWall(d, () => {
    R.geo((g) => {
      const mouth = hoopPts(r, cy, cx);
      if (!halls) {
        // close the rectangular cut around a round mouth
        g.m('minor_wstone');
        const top = mouth.filter((p) => p[1] >= cy - 1e-6);
        g.wallHole(L, 1.3, cy, 1.95, [[cx - r, cy], ...top.filter((p) => p[1] > cy + 1e-4), [cx + r, cy]], 0.01);
        for (let i = 0; i < mouth.length - 1; i++) {
          const a = mouth[i], b = mouth[i + 1]; if (a[1] > cy + 1e-6 || b[1] > cy + 1e-6) continue;
          const ex = a[0] < cx ? L : 1.3;
          g.face([a[0], a[1], 0.01], [b[0], b[1], 0.01], [ex, b[1], 0.01], [ex, a[1], 0.01], [0, 0, 1]);
        }
        g.m('minor_wstone').c(0.7); g.reveal(mouth, 0.01, -3, { aoIn: 0.3 }); g.c(1);
        g.m('minor_wflags').hrect(cx - 0.6, -3, cx + 0.6, 0.05, 0.004);
        g.m('minor_dim').c(0.5, 0.25, 0.1); g.fill(mouth, -3); g.c(1);
        g.m(T); for (const z of [-0.8, -1.8]) g.archMould(hoopPts(r - 0.06, cy, cx), 'archivoltS', 0.1, 0.2, z);
      }
      // finely moulded ring hugging the mouth, shallow enough to sit behind the swinging portrait
      g.m(T);
      const ring = hoopPts(r + 0.005, cy, cx, 40);
      // with the portrait in place everything behind its back (0.14 m off the wall) stays shallow
      const K = halls ? 0.85 : 1.15;
      g.archMould(ring, [[0, -0.02], [0, 0.1], [0.03, 0.135], [0.07, 0.14], [0.1, 0.115], [0.13, 0.12], [0.17, 0.145], [0.22, 0.13], [0.25, 0.08], [0.25, 0]].map(([a, b]) => [a, b * K]), 0.25, 0.14 * K);
      // bead-and-reel in the hollow
      const a0 = Math.asin(-cy / r);
      for (let i = 1; i < 34; i++) { const a = PI - a0 - ((PI - 2 * a0) * i) / 34; g.m(i % 2 ? 'minor_gilt' : T); boss(g, cx + Math.cos(a) * (r + 0.115), cy + Math.sin(a) * (r + 0.115), 0.115 * K, 0.022, 0.022, 0.018 * K, 6); }
      // a second order in red marble
      g.m('minor_marbler');
      g.archMould(hoopPts(r + 0.25, cy, cx, 40), [[0, 0], [0.012, 0.08 * K], [0.04, 0.09 * K], [0.06, 0.06 * K], [0.07, 0]], 0.07, 0.09 * K);
      g.m(T);
      // carved spandrel panel above the ring, still behind the portrait
      const px1 = 1.45;
      g.m('minor_wstone').c(0.85); g.vrect(L, 2.0, px1, 2.75, 0.012); g.c(1);
      // a row of shallow blind lancets
      for (let i = 0; i < 6; i++) {
        const x = L + 0.205 + i * 0.39, q = shift(opening('lancet', 0.27, 0.5, 5, 0.24), x, 2.16);
        g.m('minor_oxblood').c(0.8); g.fill(q, 0.018); g.c(1).m(T); g.archMould(q, 'archivoltS', 0.04, 0.04, 0.012);
        g.m('minor_gilt'); starRelief(g, x, 2.36, 0.02, 0.07, 4, 0.45, 0.025);
      }
      g.m(T); g.mould(L, px1, 2.08, 'torus', 0.05, 0.05); g.mould(L, px1, 2.74, 'string', 0.08, 0.1);
      g.prism([[cx - 0.1, cy + r - 0.01], [cx + 0.1, cy + r - 0.01], [cx + 0.15, cy + r + 0.38], [cx - 0.15, cy + r + 0.38]], 0, 0.145 * K, { bevel: 0.015, back: false });
      g.m('minor_gilt'); g.in(cx, cy + r + 0.2, 0.145 * K, 0, () => rosette(g, 0, 0, 0, 0.08, 6), [1, 1, 0.4]);

      // ---- outer aedicule
      const jx = 1.78, spring = 3.15, mid = 0.27, KY = 0.85;
      g.m(T);
      // right jamb: stepped pier with clustered shafts
      fbox(g, jx - 0.3, 0, 0, jx + 0.3, 0.45, 0.5, 0.03, 'y');
      fbox(g, jx - 0.26, 0.45, 0, jx + 0.26, 0.55, 0.46, 0.03);
      fbox(g, jx - 0.22, 0.55, 0, jx + 0.22, spring, 0.3, 0.03, 'yY');
      for (const [ox, oz, rr] of [[-0.16, 0.34, 0.065], [0.16, 0.34, 0.065], [0, 0.38, 0.08]]) {
        g.m(ox ? 'minor_marbler' : T); g.cyl(jx + ox, 0.68, oz, rr, rr, spring - 1.05, 12, 0);
        g.m(T); g.lathe([[rr * 1.5, 0.55], [rr * 1.5, 0.6], [rr * 1.2, 0.63], [rr * 1.3, 0.66], [rr, 0.7]], { x: jx + ox, z: oz, seg: 12 });
        g.lathe([[rr, spring - 0.4], [rr * 1.25, spring - 0.37], [rr * 1.05, spring - 0.33], [rr * 1.3, spring - 0.2], [rr * 1.6, spring - 0.12]], { x: jx + ox, z: oz, seg: 12 });
        g.m('minor_gilt'); g.torus(jx + ox, 1.7, oz, rr * 1.05, 0.02, 12, 4);
      }
      g.m(T); for (let i = -2; i <= 2; i++) leaf(g, jx + i * 0.09, spring - 0.36, 0.44, HP + i * 0.12, 0.22, 0.06, 0.06, 3);
      fbox(g, jx - 0.32, spring - 0.12, 0, jx + 0.32, spring + 0.04, 0.56, 0.025);
      // left springer: a carved corbel in the corner, clear above the swinging frame
      g.in(L, 0, 0.25, HP, () => { g.m(T); corbel(g, 0, spring + 0.72, 0.46, 0.45, 0.3); });
      // great arch over the portrait, springing right and dying into the end wall on the left
      const R0 = jx - 0.2 - mid, R1 = R0 + 0.42, acy = spring + 0.05;
      const arc = (rr, n = 28) => { const aEnd = Math.acos(clamp((L - mid) / rr, -1, 1)); return curve(n, (t) => { const a = lerp(aEnd, 0, t); return [mid + Math.cos(a) * rr, acy + Math.sin(a) * rr * KY]; }); };
      const inner = arc(R0), outer = arc(R1);
      g.m(T); g.band(inner, outer, 0, 0.36, { back: false });
      g.archMould(inner, 'archivolt', 0.4, 0.14, 0.36);
      g.m('minor_gilt').c(0.85); g.archMould(arc(R0 + 0.02), [[0, 0], [0.02, 0.04], [0.05, 0.04], [0.07, 0]], 0.07, 0.04, 0.47); g.c(1);
      // crockets and dogtooth
      g.m(T);
      const aEnd = Math.acos(clamp((L - mid) / R1, -1, 1));
      for (let i = 1; i < 12; i++) { const a = (aEnd * i) / 12, x = mid + Math.cos(a) * (R1 + 0.02), y = acy + Math.sin(a) * (R1 + 0.02) * KY; if (x > L + 0.15) leaf(g, x, y, 0.2, a + 0.5, 0.2, 0.07, 0.08, 3); }
      for (let i = 1; i < 22; i++) { const a = (Math.acos(clamp((L - mid) / R0, -1, 1)) * i) / 22; starRelief(g, mid + Math.cos(a) * (R0 + 0.3), acy + Math.sin(a) * (R0 + 0.3) * KY, 0.47, 0.045, 4, 0.5, 0.04, a); }
      // tympanum
      const tym = [[L, 2.84], [mid + R0, 2.84], ...inner.slice().reverse()];
      g.m('minor_wallred'); g.fill(tym, 0.02);
      g.m(T); g.mould(L, mid + R0, 2.84, 'string', 0.1, 0.1);
      // roundel with the house arms
      g.in(mid, acy + 0.6, 0, 0, () => {
        g.m(T); zAxis(g, 0, 0, 0.02, () => g.lathe([[0.46, 0], [0.46, 0.06], [0.41, 0.1], [0.36, 0.08], [0.34, 0.03]], { seg: 32 }));
        g.m('minor_gilt'); ringV(g, 0, 0, 0.12, 0.41, 0.02, 32, 4);
        for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; leaf(g, Math.cos(a) * 0.44, Math.sin(a) * 0.44, 0.04, a, i % 2 ? 0.08 : 0.12, 0.04, 0.03, 3); }
        art(g, 'roundel'); g.fill(circ(0, 0, 0.35, 32).slice(0, 32), 0.06, 1, (p) => [p[0] / 0.7 + 0.5, p[1] / 0.7 + 0.5]);
      }, 0.88);
      // flanking rosettes in the tympanum
      g.m('minor_gilt'); for (const s of [-1, 1]) { rosette(g, mid + s * 0.8, acy + 0.3, 0.03, 0.13, 8); starRelief(g, mid + s * 1.0, acy + 0.02, 0.03, 0.07, 4, 0.45, 0.03); }
      // pinnacle over the jamb
      g.m(T); pinnacle(g, jx + 0.05, spring + 0.04, 0.3, 1.3, 0.3);
      // worn threshold
      g.m('minor_wflags'); g.bmm(L, 0, 0.0, jx - 0.3, 0.012, 0.5, 0.005, { skip: 'y' });
    });
    R.solid(1.78, 0.25, 0.6, 0.5, 3, 0, { walk: false });
    R.reserve(0.4, 1.3, 2.8, 2.6);
    girandole(R, 2.5, 2.1, { light: 10, n: 2 });
    R.light(0.6, 3.6, 2.8, { i: 7, r: 7, color: [1, 0.72, 0.45], flicker: 0.04, size: 0.8, vol: 0.05 });
    if (!halls) R.light(cx, 1.2, -1.2, { i: 4, r: 4, color: [1, 0.55, 0.25], mode: 'always', flicker: 0.1 });
  });
}

function fatLady(R) {
  const S = sides(R), T = 'minor_wtrim';
  const V = R.h >= FH - 0.01 ? FV : vaultPlan([-2.5, 2.5], FV.zs, 3.7, R.h - 3.7, { pointed: 0.5 });
  const at = (w, c, fn, d = 0) => w.at(Math.abs(w.nx) > 0.7 ? uOf(w, w.x, c) : uOf(w, c, w.z), fn, d);
  const U = (w, c) => (Math.abs(w.nx) > 0.7 ? uOf(w, w.x, c) : uOf(w, c, w.z));
  const take = (w, c, half, y0 = -1, y1 = 99) => wallMap(R, w).take(U(w, c) - half, U(w, c) + half, y0, y1);
  const free = (w, c, half, y0, y1) => wallMap(R, w).free(U(w, c), half, y0, y1, { m: 0.1 });

  R.geo((g) => drawVault(g, V, { web: 'minor_vault', tint: [1, 0.9, 0.78], rib: T, rw: 0.16, tw: 1.8, td: 1.4, boss: 'minor_gilt', ridge: true, tierceron: true, lierne: true, n: 7, wallRibs: (x, z) => !(x > 2 && z < -2) }));

  const hole = R.doors.find((d) => d.id === 'gryffindor_portrait');
  if (hole) portalSurround(R, hole);
  const E = wallMap(R, S.e); for (let i = E.items.length - 1; i >= 0; i--) if (E.items[i].o === hole) E.items.splice(i, 1);
  E.take(-5.5, U(S.e, -1.85), -1, 99);
  wallMap(R, S.n).take(U(S.n, 0.7), 2.5, -1, 3.2);

  // responds
  for (const w of [S.e, S.w]) for (const z of [-1.6, 1.6]) { take(w, z, 0.3); at(w, z, () => R.geo((g) => respond(g, 0, 0, V.ys, { r: 0.1, mat: T, shaftMat: 'minor_marbler', band: true, capMat: T }))); }
  for (const [sx, sz] of [[-1, -1], [-1, 1], [1, 1]]) R.geo((g) => g.in(sx * 2.5, 0, sz * 5.5, Math.atan2(-sx, -sz), () => respond(g, 0, 0, V.ys, { r: 0.1, mat: T, single: true, back: false })));

  doorSurrounds(R, { mat: T, mw: 0.26, colMat: 'minor_marbler', hood: true, key: true, skip: (d) => d.kind !== 'door', over: (g, sp, mw) => { g.in(0, sp.h + mw + 0.5, 0.05, () => shieldG(g, 'arms_gryffindor', 0.46, 0.58, 'minor_gilt')); } });
  // the entrance arch sits tight between a respond and the corner
  doorSurrounds(R, { mat: T, mw: 0.28, colMat: 'minor_marbler', hood: false, key: true, skip: (d) => d.kind === 'door' });

  // north end: canopied niche with a banner and a guardian lion
  // kept narrow and to the west so that the portrait can swing back against this wall
  at(S.n, -1.2, () => {
    R.geo((g) => {
      const pts = shift(opening('gothic', 1.5, 3.5, 10, 1.1), 0, 1.0);
      g.m('minor_wallred'); g.fill(pts, 0.015);
      g.m(T); g.band(pts, offset2(pts, 0.24), 0, 0.16, { back: false }); g.archMould(pts, 'archivolt', 0.22, 0.1, 0.16);
      g.bmm(-1.02, 0, 0, 1.02, 0.95, 0.4, 0.03, { skip: 'y' }); g.bmm(-1.07, 0.92, 0, 1.07, 1.02, 0.46, 0.02);
      for (let i = -1; i <= 1; i++) { const q = shift(opening('lancet', 0.46, 0.62, 5, 0.32), i * 0.64, 0.16); g.m('minor_oxblood').c(0.8); g.fill(q, 0.405); g.c(1).m(T); g.archMould(q, 'archivoltS', 0.05, 0.04, 0.4); g.m('minor_gilt'); g.in(i * 0.64, 0.42, 0.405, 0, () => rosette(g, 0, 0, 0, 0.13, 8), [1, 1, 0.7]); }
      banner(g, 'banner_gryffindor', 0, 3.75, 1.05, { z: 0.1, sway: 0.2 });
      g.m('minor_gilt'); starRelief(g, 0, 4.1, 0.03, 0.14, 8, 0.4, 0.05);
      // crockets up the niche arch
      g.m(T); const o2 = offset2(pts, 0.24); for (let i = 3; i < o2.length - 3; i += 2) { const p = o2[i], q = o2[i + 1]; if (Math.abs(p[0]) < 0.15) continue; const an = Math.atan2(q[1] - p[1], q[0] - p[0]) + HP; leaf(g, p[0], p[1], 0.1, an + (p[0] < 0 ? -0.5 : 0.5), 0.16, 0.055, 0.06, 3); }
      finial(g, 0, 4.7, 0.12, 0.36, 0.07, 8);
    });
    R.solid(0, 0.22, 2.05, 0.44, 1.0);
    candleGroup(R, -0.7, 1.02, 0.3, { n: 3, s: 1.1, light: 5, r: 6 });
    candleGroup(R, 0.7, 1.02, 0.3, { n: 3, s: 1.0 });
    R.breakable('vase', 0.25, 1.02, 0.3, 0, { s: 0.75 });
    R.prop('minor_cup', -0.22, 1.02, 0.3, 0.3, { s: 0.95, tint: [1, 0.7, 0.3] });
  });
  take(S.n, -1.2, 1.1);
  wallMap(R, S.n).take(U(S.n, -0.2), 2.5, -1, 3.4);
  // shallow blind tracery on the stretch the portrait swings across
  at(S.n, 1.05, () => R.geo((g) => {
    for (let i = -1; i <= 1; i++) {
      const h = i ? 2.5 : 3.0, q = shift(opening('lancet', 0.56, h, 6, 0.6), i * 0.78, 0.5);
      g.m('minor_wstone').c(0.72); g.fill(q, 0.008); g.c(1).m(T); g.archMould(q, 'archivoltS', 0.07, 0.035);
      g.m('minor_gilt').c(0.8); g.in(i * 0.78, 0.5 + h - 0.55, 0.01, 0, () => rosette(g, 0, 0, 0, 0.14, 8), [1, 1, 0.5]); g.c(1);
    }
    g.m(T); g.mould(-1.15, 1.15, 0.36, 'string', 0.04, 0.1);
  }));

  // guardian lion on a plinth in the south-east corner
  R.at(1.85, 0, 4.75, -2.4, () => {
    R.solid(0, 0, 0.6, 0.7, 1.6, 0, { walk: false });
    R.geo((g) => { g.m(T); g.blk(0, 0, 0, 0.66, 0.15, 0.8, 0.02, { skip: 'y' }); g.blk(0, 0.15, 0, 0.54, 0.5, 0.68, 0.02); g.blk(0, 0.65, 0, 0.64, 0.1, 0.78, 0.02); g.m('minor_gilt'); rosette(g, 0, 0.4, 0.34, 0.12, 8); });
    const st = R.state('lion', { t: -10 });
    const fx = fxAt(R, 0, 1.5, 0.2);
    R.mover(0, 0.75, 0, 0, (g) => { g.m('minor_sculpt').c(1, 0.9, 0.75); lionG(g); }, (t, dt, m) => {
      if (st.kick) { st.kick = false; m.k = 3; }
      m.k = Math.max(0, m.k - dt);
      const e = Math.sin(clamp(m.k / 3, 0, 1) * PI);
      return { ry: Math.sin(t * 5) * 0.35 * e, y: Math.abs(Math.sin(t * 10)) * 0.03 * e, rx: -0.08 * e };
    }, { use: () => { st.kick = true; fx.sound('magic_chime', 0.5, 0.8); fx.burst('sparkle', [1, 0.6, 0.25], 1); lines(fx, st, [['石狮抖了抖鬃毛，发出一声满意的低吼。', 'The stone lion shakes its mane and gives an approving rumble.'], ['“勇气、胆识、骑士精神。”低沉的声音在拱顶下回荡。', '"Bravery, daring, nerve and chivalry," a deep voice echoes under the vault.']]); }, prompt: '抚摸石狮 Pat the stone lion', id: 'lion', useY: 0.7, r: 0.6 });
  });
  take(S.e, 4.9, 0.6, 0, 2); take(S.s, 1.9, 0.6, 0, 2);

  // west wall sconces and a bench under the portrait
  const sconceAt = (w, c, light = 9, y = 2.15) => { if (!free(w, c, 0.25, y - 0.5, y + 0.5)) return; take(w, c, 0.3, y - 0.5, y + 0.6); at(w, c, () => girandole(R, 0, y, { light, n: 3 })); };
  sconceAt(S.w, -4.5, 9, 2.5);
  sconceAt(S.e, 4.3, 9, 2.5);
  for (const [w, z] of [[S.w, -1.6], [S.w, 1.6], [S.e, 1.6]]) at(w, z, () => girandole(R, 0, 2.2, { z: 0.12, n: 2, light: z > 0 && w === S.w ? 9 : w === S.e ? 8 : 0 }));
  if (free(S.w, -2.95, 0.9, 0, 0.9)) { take(S.w, -2.95, 0.95, 0, 1); at(S.w, -2.95, () => { R.solid(0, 0.3, 1.8, 0.46, 0.5); R.geo((g) => g.in(0, 0, 0.3, () => benchG(g, 1.8, 'minor_walnut', { cushion: [0.34, 0.04, 0.035] }))); for (const s of [-0.45, 0.45]) R.seat(s, 0.32, 0, 'bench', { height: 0.5 }); R.movable('book', 0.55, 0.52, 0.3, 0.5, { tint: [0.5, 0.1, 0.06] }); }); }

  // south end: console, notice board and a tall banner
  at(S.s, 0, () => {
    R.solid(0, 0.3, 1.8, 0.5, 0.9);
    R.geo((g) => {
      g.in(0, 0, 0.32, () => tableG(g, 1.8, 0.52, 0.88, 'minor_walnut', { drawers: 2 }));
      noticeBoard(g, 0, 2.05, 1.7, 1.0, { mat: 'minor_walnut' });
      g.m('minor_gilt'); for (let i = -2; i <= 2; i++) leaf(g, 0, 2.62, 0.03, HP + i * 0.45, 0.2, 0.04, 0.03, 3);
      framed(g, 'landscape2', 0, 3.75, 1.9, { f: 0.13, crest: true });
      for (const s of [-1, 1]) banner(g, 'banner_gryffindor', s * 1.75, 4.1, 0.8, { h: 1.9, sway: 0.25 });
    });
    candelabrum(R, -0.55, 0.88, 0.32, 0, { n: 3, light: 6, mat: 'minor_gilt' });
    R.movable('tome', 0.2, 0.88, 0.32, -0.3, { tint: [0.45, 0.12, 0.05] });
    R.breakable('vase', 0.65, 0.88, 0.32, 0, { s: 0.9 });
    R.prop('minor_satchel', 1.3, 0, 0.3, 0.4, { tint: [0.3, 0.16, 0.08] });
  });
  take(S.s, 0, 1.0, 0, 3);

  // linenfold wainscot
  eachWall(R, (g, map) => {
    for (const it of map.items) if (it.k === 'door') it.m = 0.42;
    for (const [a, b] of map.spans(0, 1.05, { min: 0.35 })) wainscotRun(g, a, b, 1.05, { mat: 'minor_walnut', style: 'linen', pitch: 0.6, gilt: 'minor_gilt' });
  });

  // runner sweeping from the entrance to the portrait hole
  R.geo((g) => {
    const P = smooth([[-2.45, 3.6], [-1.5, 3.45], [-0.55, 2.4], [-0.05, 0.8], [0.05, -0.8], [0.5, -2.6], [1.3, -3.9], [2.0, -4.42], [2.48, -4.48]], 6);
    runner(g, P, 1.25, 'minor_runner', { fringe: false, y: 0.02 });
    g.m('minor_marbler').c(0.8); g.hrect(-2.5, -5.5, 2.5, -5.25, 0.005); g.hrect(-2.5, 5.25, 2.5, 5.5, 0.005); g.c(1);
  });

  brassChandelier(R, 0, 3.9, 0, { r: 0.75, n: 8, light: 22, range: 10, mat: 'minor_gilt', top: V.ys + V.rise - 0.2 });
  hangingLamp(R, 0.2, 4.0, -3.4, { s: 1.3, light: 10, r: 8, mat: 'minor_gilt', top: V.ys + V.rise - 0.2 });
  hangingLamp(R, 0, 4.0, 3.55, { s: 1.3, light: 10, r: 8, mat: 'minor_gilt', top: V.ys + V.rise - 0.2 });
  motes(R, 0, 2.5, -1, [3, 3, 7], { rate: 3 });

  R.view([-1.0, 1.7, 3.3], [1.6, 2.2, -4.4], 70);
  R.view([-1.5, 1.8, -1.6], [2.5, 2.1, -4.5], 72);
  R.view([0.8, 1.7, -3.2], [-0.6, 2.0, 5], 70);
}

export const fatLadyDef = pooled({
  style: (S) => shell({ wall: 'minor_wstone', trim: 'minor_wtrim', floor: 'minor_wflags', ceiling: 'custom', wallTop: S.h, ceilAt: S.h >= FH - 0.01 ? FV.at : vaultPlan([-2.5, 2.5], FV.zs, 3.7, S.h - 3.7, { pointed: 0.5 }).at }),
  look: { min: 0.85, bounce: [0.05, 0.028, 0.015], day: 0.03, base: [0.007, 0.005, 0.005], haze: 0.005, topFall: 0.65, grime: 0.35 },
  reroute: false, fixtures: false, build: fatLady,
});

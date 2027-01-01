// Hogsmeade: street plan, named shops and inns, instanced cottages, and the Shrieking Shack.
import { Geo, TAU, add, sub, mul, mad, cross, norm, lerp, clamp, smoothstep, noise2, rng, spline, dist, mix3, AN } from './geo.js';
import { cottage, archetypes } from './cottages.js';
import { sides, wall, hole, windowIn, doorIn, gableRoof, hipRoof, spire, finial, chimney, crook, crookPt, steps, archFill } from './arch.js';
import { lantern, wallLamp, signBoard, hangingSign, ivy, track, patch, drystone, fence, placeLamp, placeBench, table, rock, bush } from './props.js';
import { clockDisc } from './station.js';
import { jetty, waterline, rowboat } from './shore.js';
import { broom } from './pitch.js';

class Street {
  constructor(id, pts, w, o = {}) {
    this.id = id; this.w = w; Object.assign(this, o);
    const P = o.raw ? pts : spline(pts.map((p) => [p[0], 0, p[1]]), Math.max(4, pts.length * 8)).map((p) => [p[0], p[2]]);
    this.p = P; this.acc = [0];
    for (let i = 1; i < P.length; i++) this.acc.push(this.acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    this.len = this.acc[this.acc.length - 1];
  }
  at(s) {
    s = clamp(s, 0, this.len - 1e-6); let i = 1; while (this.acc[i] < s) i++;
    const a = this.p[i - 1], b = this.p[i], l = this.acc[i] - this.acc[i - 1] || 1, t = (s - this.acc[i - 1]) / l;
    return { x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), dx: (b[0] - a[0]) / l, dz: (b[1] - a[1]) / l };
  }
  nearest(x, z) {
    let best = { d: 1e9 };
    for (let i = 1; i < this.p.length; i++) { const a = this.p[i - 1], b = this.p[i], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1), px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz); if (d < best.d) best = { d, s: this.acc[i - 1] + t * Math.sqrt(l2), x: px, z: pz, side: (x - px) * -dz + (z - pz) * dx > 0 ? 1 : -1 }; }
    return best;
  }
}

// oriented rectangle overlap
function overlap(A, B, m = 0) {
  for (const R of [A, B]) for (const [ax, az] of [[R.c, -R.s], [R.s, R.c]]) {
    const ext = (Q) => Math.abs(Q.c * ax - Q.s * az) * Q.hw + Math.abs(Q.s * ax + Q.c * az) * Q.hd;
    if (Math.abs((B.x - A.x) * ax + (B.z - A.z) * az) > ext(A) + ext(B) + m) return false;
  }
  return true;
}
const rect = (x, z, yaw, hw, hd) => ({ x, z, c: Math.cos(yaw), s: Math.sin(yaw), hw, hd, yaw });

const HEROES = {
  three_broomsticks: { name: 'The Three Broomsticks', kind: 'inn', w: 17, d: 9, floors: 2, fh: [3.7, 3.2], style: 'timber', wall: 'rubble_warm', upper: 'daub', roof: 'slate', sign: 'three_broomsticks', signW: 5.2, signGap: true, dormers: 3, dormerBoth: true, chimneys: 3, doorAt: 0, doorW: 1.9, doorMat: 'planks_dark', win: 'window_lit', bay: 3.4, bigWin: true, regular: true, pitch: 1.35, wonk: 0.5, cross: { w: 5, x: -5.6, up: 1.2 }, wing: { w: 7, d: 8, floors: 2, x: -5, chimney: true }, turret: { side: 1, r: 1.7, up: 3, tall: 3.4 } },
  honeydukes: { name: 'Honeydukes', kind: 'shop', w: 11, d: 9, floors: 2, fh: [3.9, 3.0], style: 'harl', wall: 'harl_rose', upper: 'harl_rose', roof: 'slate_green', shop: 'honeydukes', centreDoor: true, paint: 'paint_green', awning: [0.42, 0.14, 0.17], dormers: 2, chimneys: 2, wonk: 0.7, turret: { side: -1, r: 1.3, up: 2, bend: -0.07, lift: 1.6 } },
  hogs_head: { name: "The Hog's Head", kind: 'inn', w: 10, d: 7.5, floors: 2, fh: [3.2, 2.8], style: 'stone', wall: 'rubble_old', upper: 'boards_tar', roof: 'shingle', sign: 'hogs_head', win: 'window_lead', chimneys: 2, wonk: 1.8, sag: 0.5, doorMat: 'planks_dark', quoins: false, leanto: 1, cmat: 'rubble_dark' },
  post_office: { name: 'Post Office', kind: 'shop', w: 11, d: 8.5, floors: 2, fh: [3.6, 3.1], style: 'stone', wall: 'rubble', roof: 'slate', sign: 'post_office', paint: 'paint_blue', doorAt: 0, doorW: 1.8, arch: 1, crow: true, dormers: 2, chimneys: 2, wonk: 0.3, regular: true, win: 'window_lit' },
  zonkos: { name: "Zonko's Joke Shop", kind: 'shop', near: [1632, 1058], w: 8, d: 9, floors: 3, fh: [3.9, 2.8, 2.6], style: 'timber', wall: 'rubble', upper: 'harl_ochre', roof: 'tiles', gableFront: true, shop: 'zonkos', paint: 'paint_red', pitch: 1.8, wonk: 1.5 },
  dervish: { name: 'Dervish and Banges', kind: 'shop', near: [1640, 1022], w: 9, d: 8, floors: 2, fh: [3.9, 2.9], style: 'stone', wall: 'rubble_dark', roof: 'slate', shop: 'dervish', paint: 'paint_green', dormers: 2, turret: { side: 1, r: 1.3, up: 2.2, lift: 1.6 } },
  scrivenshafts: { name: "Scrivenshaft's Quill Shop", kind: 'shop', near: [1490, 1085], w: 7, d: 9, floors: 2, fh: [3.9, 2.9], style: 'timber', wall: 'rubble_warm', upper: 'daub', roof: 'slate_purple', gableFront: true, shop: 'scrivenshafts', shopLeft: true, paint: 'paint_blue', pitch: 1.7 },
  gladrags: { name: 'Gladrags Wizardwear', kind: 'shop', near: [1598, 1045], w: 10, d: 8, floors: 2, fh: [3.9, 3.0], style: 'harl', wall: 'harl_grey', roof: 'slate', shop: 'gladrags', centreDoor: true, paint: 'paint_blue', awning: [0.08, 0.14, 0.25], dormers: 2 },
  tomes: { name: 'Tomes and Scrolls', kind: 'shop', near: [1560, 1086], w: 7.5, d: 9, floors: 3, fh: [3.9, 2.8, 2.6], style: 'timber', wall: 'rubble', upper: 'daub', roof: 'shingle', gableFront: true, shop: 'tomes', paint: 'paint_red', pitch: 1.9, wonk: 1.3 },
  puddifoots: { name: "Madam Puddifoot's Tea Shop", kind: 'shop', lane: 1, near: [1645, 1090], w: 7.5, d: 7, floors: 2, fh: [3.9, 2.7], style: 'harl', wall: 'harl_rose', roof: 'thatch', shop: 'puddifoots', paint: 'paint_cream', awning: [0.45, 0.2, 0.22], wonk: 1.2 },
  dogweed: { name: 'Dogweed and Deathcap', kind: 'shop', near: [1452, 1102], w: 8, d: 7, floors: 1, fh: [3.9], style: 'stone', wall: 'rubble_old', roof: 'stoneflag', shop: 'dogweed', paint: 'paint_green', dormers: 2, ivy: 6, pitch: 1.3 },
};

function owlLoft(g, out, grp) {
  // round owl tower behind the post office
  const x = 3, z = -8, r = 3.2, H = 15;
  g.m('rubble'); g.c(1); g.rev([[r + 0.4, -5], [r + 0.2, 1], [r, 1.5], [r * 0.92, H]], g.seg(18, 8), { x, z });
  g.m('trim'); g.c(0.85); g.rev([[r * 0.92, H - 4.2], [r + 0.25, H - 3.8], [r + 0.25, H - 3.5], [r * 0.9, H - 3.5]], g.seg(18, 8), { x, z });
  const n = 10;
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
    const a = ((i + k * 0.5) / n) * TAU, y = H - 3.1 + k * 1.5;
    g.in(x + Math.sin(a) * r * 0.93, y, z + Math.cos(a) * r * 0.93, a, () => { g.m('dark'); g.q([-0.3, 0, 0.03], [0.3, 0, 0.03], [0.3, 0.8, 0.03], [-0.3, 0.8, 0.03]); if (!g.lo) { g.m('timber'); g.b(-0.4, -0.08, -0.1, 0.4, 0, 0.5, 0); } });
    if (g.first && i % 3 === 0 && k) (out.perches ||= []).push([x + Math.sin(a) * (r + 0.2), y, z + Math.cos(a) * (r + 0.2), a]);
  }
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; g.in(x + Math.sin(a) * r * 0.96, 0, z + Math.cos(a) * r * 0.96, a, () => windowIn(g, hole(0, 7 + (i % 2) * 1.5, 0.6, 1.3), { flat: true, group: grp, mat: 'window_lead', tw: 0.12 })); }
  spire(g, x, H, z, r + 0.6, 10, { mat: 'slate', flare: 0.9, finial: 2.2 });
}

function tolbooth(g, out, grp) {
  // market tower with clock and open belfry: the village's vertical accent
  const w = 5.4, H = 14;
  g.m('ashlar'); g.c(0.95); g.b(-w / 2 - 0.4, -5, -w / 2 - 0.4, w / 2 + 0.4, 0.6, w / 2 + 0.4, { ch: 0.06, skip: 'y' });
  sides(g, w, w, (i, L) => {
    g.m('rubble_warm'); g.c(1); g.shift();
    const hs = [hole(0, 0.6, 2.2, 3.4, { door: true }), hole(0, 6.8, 0.7, 1.6)];
    if (g.lo) { wall(g, -L / 2, L / 2, 0.6, H); windowIn(g, hs[1], { flat: true, group: grp, mat: 'window_lit' }); }
    else { wall(g, -L / 2, L / 2, 0.6, H, hs, 0.5); archFill(g, hs[0], 1.1, 0.5, { ring: 'trim' }); g.m('planks_dark'); g.q([-1.1, 0.6, -0.5], [1.1, 0.6, -0.5], [1.1, 4, -0.5], [-1.1, 4, -0.5]); windowIn(g, hs[1], { depth: 0.3, group: grp, mat: 'window_lit' }); g.m('trim'); g.c(0.85); g.b(-L / 2 - 0.1, 5.6, -0.1, L / 2 + 0.1, 5.9, 0.15, 0.03); }
    g.in(0, 11.4, 0, 0, () => { g.m('trim'); g.c(0.9); g.push(); g.rotateX(Math.PI / 2); g.rev([[1.7, -0.1], [1.7, 0.15], [1.5, 0.2]], g.seg(24, 10)); g.pop(); g.m('sign'); g.c(1); clockDisc(g, 1.5, 0.18); });
  });
  g.m('trim'); g.c(0.85); g.b(-w / 2 - 0.35, H, -w / 2 - 0.35, w / 2 + 0.35, H + 0.5, w / 2 + 0.35, 0.06);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    g.m('ashlar'); g.c(1); g.bc(sx * 2.0, H + 0.5, sz * 2.0, 1.0, 3.8, 1.0, 0.04);
    g.m('rubble_warm'); g.rev([[0.3, H - 2.5], [0.95, H - 1], [0.95, H + 2.2]], g.seg(10, 6), { x: sx * w / 2, z: sz * w / 2 });
    spire(g, sx * w / 2, H + 2.2, sz * w / 2, 1.2, 3.8, { mat: 'slate', seg: g.seg(10, 6), flare: 0.6, finial: 0.8 });
  }
  sides(g, 4.6, 4.6, (i, L) => { g.m('ashlar'); g.c(1); if (!g.lo) archFill(g, hole(0, H + 0.5, 3.0, 3.8), 1.5, 0.6, { pointed: true }); });
  g.m('brass'); g.c(0.7); g.rev([[0.9, 0], [0.6, 0.5], [0.45, 1.2], [0, 1.4]], g.seg(12, 6), { y: H + 2.0 });
  g.m('lamp_soft'); g.group = grp; g.c(1); g.ball(0, H + 1.3, 0, 0.35, 8); g.group = 0;
  g.m('ashlar'); g.b(-2.6, H + 4.3, -2.6, 2.6, H + 5.0, 2.6, 0.05);
  spire(g, 0, H + 5.0, 0, 3.4, 15, { mat: 'slate', seg: 8, flat: true, flare: 0.7, finial: 2.5, ph: Math.PI / 8 });
  if (g.first) { out.lamps = [[0, H + 1.4, 0]]; out.top = H + 20; }
}

// ------------------------------------------------------------------ Shrieking Shack
function shack(g, out, grp, F, foot) {
  const R = rng('shack');
  const w = 12, d = 8.5, H1 = 3.8, top = 7.4;
  const G = (x, z) => F.g(x, z);
  // battered rubble undercroft sunk into the hillside
  g.m('rubble_old'); g.c(0.75);
  { const C = (e, y) => [[-w / 2 - e, y, d / 2 + e], [w / 2 + e, y, d / 2 + e], [w / 2 + e, y, -d / 2 - e], [-w / 2 - e, y, -d / 2 - e]];
    const A = C(1.0, foot), B = C(0.15, 0.6);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g.q(A[i], A[j], B[j], B[i]); }
    g.q(B[0], B[1], B[2], B[3]);
    if (!g.lo) for (let i = 0; i < 4; i++) { const [x, , z] = B[i]; g.bc(x * 0.97, foot, z * 0.97, 1.3, 1.4 - foot, 1.3, { ch: 0.1, skip: 'y' }); } }

  const board = (h, k = 0) => { // planks nailed across an opening
    g.m(h.glow ? 'window_lit' : 'dark'); g.group = h.glow ? grp : 0; g.c(1);
    if (h.glow) g.pane(h.x0, h.y0, h.x1, h.y1, g.lo ? 0.03 : -0.15); else g.q([h.x0, h.y0, g.lo ? 0.03 : -0.15], [h.x1, h.y0, g.lo ? 0.03 : -0.15], [h.x1, h.y1, g.lo ? 0.03 : -0.15], [h.x0, h.y1, g.lo ? 0.03 : -0.15]);
    g.group = 0;
    if (g.lo) return;
    const r = rng(Math.floor(h.cx * 100 + h.y0 * 10 + k * 977));
    g.m('timber_dark'); g.c(0.8);
    g.b(h.x0 - 0.12, h.y1, -0.05, h.x1 + 0.12, h.y1 + 0.14, 0.06, 0); g.b(h.x0 - 0.15, h.y0 - 0.12, -0.05, h.x1 + 0.15, h.y0, 0.12, 0);
    g.m('planks_grey');
    const n = g.hi ? Math.round(h.h / 0.3) : 3;
    for (let i = 0; i < n; i++) {
      if ((h.glow && i % 2) || r() < 0.12) continue;
      const y = h.y0 + (i + 0.5) * (h.h / n), t = r.range(-0.14, 0.14), z = 0.07 + i * 0.006;
      g.jit(0.25, 0.62); g.beam([h.x0 - r.range(0.1, 0.3), y - t, z], [h.x1 + r.range(0.1, 0.3), y + t, z], 0.04, g.hi ? 0.22 : 0.4, { ch: 0 });
    }
    g.beam([h.x0 - 0.1, h.y0 + 0.1, 0.13], [h.x1 + 0.1, h.y1 - 0.1, 0.13], 0.04, 0.2, { ch: 0 });
  };
  const storey = (W, D, y0, y1, k, skip) => sides(g, W, D, (i, L) => {
    const n = Math.max(2, Math.floor(L / 2.9)), hs = [];
    for (let j = 0; j < n; j++) {
      const cx = -L / 2 + ((j + 0.5) * L) / n;
      if (skip && skip(i, cx)) continue;
      if (k === 0 && i === 0 && j === 1) hs.push(hole(cx, 0.6, 1.5, 2.5, { door: true }));
      else hs.push(hole(cx, y0 + (k ? 0.8 : 1.0), 1.15, 1.75, { glow: (k === 1 && i === 0 && j === n - 1) || (k === 1 && i === 3 && j === 0) }));
    }
    g.m(k ? 'boards_grey' : 'planks_grey'); g.c(0.6, 0.58, 0.55); g.shift();
    if (g.lo) wall(g, -L / 2, L / 2, y0, y1); else wall(g, -L / 2, L / 2, y0, y1, hs, 0.15, { reveal: 'timber_dark' });
    for (const h of hs) board(h, i + k * 4);
    if (g.hi) { const r = rng(i * 31 + k); for (let j = 0; j < 9; j++) { const x = r.range(-L / 2 + 0.3, L / 2 - 0.3), y = r.range(y0, y1 - 1.5); if (hs.some((h) => Math.abs(h.cx - x) < 1.1)) continue;
      if (j % 3 === 0) { g.m('dark'); g.c(1); g.q([x - 0.12, y, 0.01], [x + 0.12, y, 0.01], [x + 0.1, y + 1.2, 0.01], [x - 0.1, y + 1.3, 0.01]); }
      g.m('planks_grey'); g.jit(0.2, 0.55); g.beam([x + 0.2, y, 0.03], [x + 0.2 + r.range(-0.4, 0.4), y + r.range(0.9, 1.7), 0.16], 0.2, 0.03, { ch: 0, up: [0, 0, 1] }); } }
    if (!g.lo) { g.m('timber_dark'); g.c(0.8); for (const e of [-1, 1]) g.beam([e * L / 2, y0, 0], [e * L / 2, y1, 0], 0.28); }
  });
  storey(w, d, 0.6, H1, 0, (i, cx) => i === 0 && cx > 2.5);
  g.m('timber_dark'); g.c(0.9); g.b(-w / 2 - 0.55, H1 - 0.1, -d / 2 - 0.55, w / 2 + 0.55, H1 + 0.25, d / 2 + 0.55, 0.03);
  if (g.hi) for (let x = -w / 2; x <= w / 2; x += 1.5) g.beam([x, H1 - 1.0, d / 2], [x, H1 - 0.05, d / 2 + 0.5], 0.14, 0.14, { ch: 0 });
  storey(w + 0.9, d + 0.9, H1 + 0.25, top, 1, (i, cx) => i === 0 && (cx < -0.5 || cx > 3));
  const roofO = { mat: 'shingle', tint: 0.62, gable: 'boards_grey', gableTint: 0.6, over: 0.75, verge: 0.65, sag: 0.75, flare: 0.7, wave: 0.14, mossy: 1, barge: 'timber_dark', seed: 7 };
  const roof = gableRoof(g, w + 0.9, d + 0.9, top, 6.8, { ...roofO, gableHoles: () => [hole(0, top + 1.3, 1.1, 1.6, { mat: 'window_dark' })], win: { trim: 'timber_dark' } });
  if (!g.lo) { // holes in the roof showing rafters
    for (const [x, zz, s] of [[1.5, 2.6, 1], [3.6, 1.8, -1], [-3, 2.4, -1]]) {
      const P = (dx, dz, e = 0.06) => [x + dx, roof.Y(x + dx, zz + dz) + e, s * (zz + dz)];
      g.m('dark'); g.c(1); g.qo(P(-0.8, 0.7), P(0.9, 0.5), P(0.6, -0.7), P(-0.6, -0.5), [0, 1, 0]);
      g.m('timber_dark'); for (const o of [-0.35, 0.3]) g.beam(P(o, 0.75, 0.1), P(o, -0.75, 0.1), 0.1, 0.1, { ch: 0 });
    }
    g.m('iron'); g.c(1); for (let x = -w / 2; x <= w / 2; x += 0.7) if (R() < 0.7) g.rod([x, roof.Y(x, 0), 0], [x + R.range(-0.1, 0.1), roof.Y(x, 0) + 0.6, 0], 0.03, 0.005, 3);
  }
  // steep cross gable
  g.in(-3.0, 0, 2.6, -Math.PI / 2, () => {
    g.m('boards_grey'); g.c(0.58, 0.56, 0.54); g.b(-3, H1 + 0.25, -2.7, 3.0, top + 1.0, 2.7, { ch: 0, skip: 'xY' });
    gableRoof(g, 6, 5.4, top + 1.0, 5.6, { ...roofO, gable: 'planks_grey', gableSide: 1, over: 0.55, verge: 0.6, sag: 0.3, seed: 3 });
    g.in(3.0, 0, 0, Math.PI / 2, () => { g.push(); g.translate(0, 0, 0.18); board(hole(-1.1, H1 + 1.1, 1.1, 1.9), 20); board(hole(1.1, H1 + 1.1, 1.1, 1.9, { glow: true }), 21); board(hole(0, top + 1.8, 0.9, 1.3), 22); g.pop(); });
    if (!g.lo) finial(g, 3.5, top + 6.5, 0, 1.6);
  });
  // leaning tower on the corner
  g.in(w / 2 - 0.6, 0, d / 2 - 0.9, 0.2, () => {
    g.m('rubble_old'); g.c(0.75); g.rev([[3.3, foot], [2.6, 0.8], [2.5, 2.5]], 8, { flat: true });
    g.translate(0, 2.5, 0); g.rotateZ(-0.06); g.translate(0, -2.5, 0);
    g.m('planks_grey'); g.c(0.56, 0.54, 0.52); g.rev([[2.4, 2.5], [2.3, 10.8], [2.8, 11.4], [2.8, 14.2]], 8, { flat: true });
    if (!g.lo) { g.m('timber_dark'); g.c(0.9); for (const y of [6.5, 10.8, 14.1]) { const r = y > 12 ? 2.86 : 2.42; g.rev([[r, y], [r, y + 0.25]], 8, { flat: true }); } for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.beam([Math.cos(a) * 2.38, 2.5, -Math.sin(a) * 2.38], [Math.cos(a) * 2.3, 10.8, -Math.sin(a) * 2.3], 0.18, 0.18, { ch: 0 }); } }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 8, yaw = Math.atan2(Math.cos(a), -Math.sin(a));
      g.in(Math.cos(a) * 2.6, 0, -Math.sin(a) * 2.6, yaw, () => { g.push(); g.translate(0, 0, g.lo ? 0 : 0.16); board(hole(0, 11.9, 0.9, 1.7, { glow: i === 5 || i === 6 }), 40 + i); g.pop(); });
      if (i % 2) g.in(Math.cos(a) * 2.18, 0, -Math.sin(a) * 2.18, yaw, () => { g.push(); g.translate(0, 0, g.lo ? 0 : 0.16); board(hole(0, 7.6, 0.8, 1.5), 60 + i); g.pop(); }); }
    g.push(); g.translate(0, 14.1, 0); g.rotateX(0.1); g.c(0.6); spire(g, 0, 0, 0, 3.6, 10, { mat: 'shingle', seg: 8, flat: true, flare: 1.1, finial: 2.2 }); g.pop();
  });
  // rear outshot
  g.in(2, 0, -d / 2 - 2.2, Math.PI / 2, () => { g.m('rubble_old'); g.c(0.75); g.b(-2.6, foot, -3.2, 2.6, 0.8, 3.2, { ch: 0, skip: 'y' }); g.m('planks_grey'); g.c(0.55); g.b(-2.5, 0.8, -3, 2.5, 3.6, 3, { ch: 0, skip: 'y' }); gableRoof(g, 5, 6, 3.6, 3.8, { ...roofO, gableSide: -1, seed: 9 }); });
  g.push(); g.translate(-w / 2 - 0.2, 0, -1.2); g.m('rubble_old'); g.c(0.75); g.b(-0.9, foot, -1.3, 0.9, top, 1.3, { ch: 0.08, skip: 'y' }); g.translate(0, top, 0); g.rotateZ(0.1); g.rotateY(Math.PI / 2); chimney(g, 0, 0, -0.3, 9, { mat: 'rubble_old', w: 1.6, d: 1.1, pots: 2, tint: 0.7 }); g.pop();

  // sagging verandah on stilts
  const vx0 = -5.6, vx1 = 2.4, vz0 = d / 2, vz1 = d / 2 + 2.6, dx = -w / 2 + (1.5 * w) / 4;
  g.m('planks_grey'); g.c(0.55); g.b(vx0, 0.45, vz0, vx1, 0.6, vz1, { ch: 0, grain: true });
  g.m('timber_dark'); g.c(0.85);
  const posts = [vx0 + 0.1, dx - 1.3, dx + 1.3, vx1 - 0.1];
  for (const x of posts) { const gy = G(x, vz1 - 0.1); g.beam([x, gy - 1, vz1 - 0.1], [x + 0.08, 3.7, vz1 - 0.1], 0.22, 0.22, { rough: 1.5 }); }
  if (!g.lo) for (let i = 0; i < posts.length - 1; i++) {
    const a = posts[i], b = posts[i + 1], gy = Math.min(G(a, vz1), G(b, vz1));
    if (gy < -1.2) { g.beam([a, gy + 0.3, vz1 - 0.1], [b, 0.4, vz1 - 0.1], 0.1, 0.14, { ch: 0 }); g.beam([b, gy + 0.3, vz1 - 0.1], [a, 0.4, vz1 - 0.1], 0.1, 0.14, { ch: 0 }); }
    if (i === 1) continue;
    g.beam([a, 1.55, vz1 - 0.1], [b, 1.45, vz1 - 0.1], 0.1, 0.1, { ch: 0 });
    if (g.hi) for (let x = a + 0.3; x < b - 0.1; x += 0.3) if (R() < 0.7) g.beam([x, 0.6, vz1 - 0.1], [x + R.range(-0.08, 0.08), 1.5, vz1 - 0.1], 0.05, 0.05, { ch: 0 });
  }
  const VR = (u, v, e = 0) => [lerp(vx0 - 0.3, vx1 + 0.3, u), lerp(3.6, 4.5, v) - Math.sin(u * Math.PI) * 0.35 * (1 - v) + e, lerp(vz1 + 0.4, vz0 + 0.3, v)];
  g.m('shingle'); g.c(0.6); g.surf(g.seg(8, 2), 2, (u, v) => VR(u, v));
  g.m('planks_dark'); g.c(0.8); g.surf(g.seg(8, 2), 2, (u, v) => VR(u, v, -0.08), { flip: true });
  // long timber stair down the slope
  const st = out.stair;
  g.m('planks_grey'); g.c(0.55);
  if (g.lo) g.qo([dx - 1, 0.6, vz1], [dx + 1, 0.6, vz1], [dx + 1, st.y, st.z], [dx - 1, st.y, st.z], [0, 1, 0]);
  else for (let i = 0; i < st.n; i++) { const t = (i + 1) / st.n, y = lerp(0.6, st.y, t), z = lerp(vz1, st.z, i / st.n); g.jit(0.2, 0.55); g.b(dx - 1, y - 0.07, z, dx + 1, y + 0.02, z + (st.z - vz1) / st.n + 0.03, { ch: 0, grain: true }); }
  g.m('timber_dark'); g.c(0.85);
  for (const s of [-1, 1]) { g.beam([dx + s, 0.45, vz1], [dx + s, st.y - 0.2, st.z], 0.1, 0.3, { ch: 0 }); if (!g.lo) { g.beam([dx + s, 1.5, vz1], [dx + s, st.y + 0.9, st.z], 0.08, 0.08, { ch: 0 }); for (let k = 1; k <= 3; k++) { const t = k / 3, z = lerp(vz1, st.z, t), y = lerp(0.6, st.y, t); g.beam([dx + s, G(dx + s, z) - 0.8, z], [dx + s, y + 0.95, z], 0.12, 0.12, { ch: 0 }); } } }
  if (!g.lo) { g.in(0, 0, -d / 2 - 0.5, Math.PI, () => ivy(g, 3, -1, 5, 8)); g.in(-w / 2 - 0.5, 0, 0, -Math.PI / 2, () => ivy(g, 2, -1, 4, 7)); g.in(0, 0, d / 2 + 0.5, 0, () => ivy(g, 1.5, -2, 3, 8)); }
  crook(g, { leanX: 0.9, leanZ: 0.6, twist: 0.07, h: 18, bulge: 0.03 });
}

function deadTree(g, seed, H = 11) {
  const R = rng(seed); g.m('bark'); g.c(0.55, 0.53, 0.5);
  const maxK = g.hi ? 3 : g.lo ? 1 : 2;
  const br = (p, d, L, r, k) => {
    const pts = [p]; let q = p, dd = d;
    for (let i = 0; i < 4; i++) { dd = norm(add(dd, [R.range(-0.45, 0.45), R.range(-0.25, 0.3), R.range(-0.45, 0.45)])); q = mad(q, dd, L / 4); pts.push(q); }
    if (k <= maxK) g.tube(g.hi && k < 2 ? spline(pts, 8) : pts, (t) => r * (1 - t * (k === 0 ? 0.6 : 0.8)) * (k === 0 && t < 0.2 ? 1.3 - t * 1.5 : 1), { seg: k > 1 ? 3 : k ? 5 : g.seg(8, 4) });
    if (k < 3) { const n = k ? 3 : 5; for (let i = 0; i < n; i++) { const o = pts[k ? 2 + (i % 3) : 2 + (i % 3)], a = R() * TAU; br(o, norm(add(mul(dd, 0.6), [Math.cos(a), R.range(0.0, 0.8), Math.sin(a)])), L * R.range(0.5, 0.7), r * 0.5, k + 1); } }
  };
  br([0, -1.2, 0], norm([0.2, 1, 0.05]), H * 0.62, 0.55, 0);
}

/** Small orchard / garden tree for the village closes. */
function gardenTree(g, seed, H = 7) {
  const R = rng(seed);
  g.m('bark'); g.c(0.8);
  const top = [R.range(-0.4, 0.4), H * 0.45, R.range(-0.3, 0.3)];
  g.tube([[0, -1, 0], [top[0] * 0.3, H * 0.2, 0], top], (t) => 0.3 - t * 0.14, { seg: g.seg(7, 4) });
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R(), r = i === 0 ? 0.3 : H * R.range(0.2, 0.3), c = [top[0] + Math.cos(a) * r, H * (i === 0 ? 0.85 : R.range(0.6, 0.75)), top[2] + Math.sin(a) * r];
    g.m('bark'); g.c(0.8); if (!g.lo) g.tube([top, mix3(top, c, 0.5), c], (t) => 0.15 - t * 0.1, { seg: 4 });
    bush(g, c[0], c[1] - H * 0.22, c[2], H * 0.3, { mat: 'shrub', sy: 0.8, nocore: true });
    if (!g.lo) bush(g, c[0] * 0.6, c[1] - H * 0.3, c[2] * 0.6, H * 0.22, { mat: 'shrub', sy: 0.8, nocore: true });
  }
}

export default function buildVillage(S, ctx) {
  const V = S.plan.village; if (!V) return;
  const R = rng('hogsmeade'), [CX, CZ] = V.center;
  const rail = S.plan.railway?.points;
  const railD = (x, z) => (S.rail ? S.rail.L.nearest(x, z).d : rail ? S.plan.geom.polylineNearest(x, z, rail).d : 1e9);

  // ---- streets ----
  const hp = S.plan.pathById.high_street;
  const high = new Street('high', hp ? hp.samples.map((p) => [p[0], p[2]]) : V.highStreet, 7, { raw: !!hp, main: true, dens: 1 });
  const streets = [high];
  V.lanes.forEach((l, i) => streets.push(new Street('lane' + i, l, 4, { dens: 0.9 })));
  const rel = (pts) => pts.map(([x, z]) => [CX + x, CZ + z]);
  const sq = V.lanes[0]?.[0] || V.center;
  const s0 = high.nearest(sq[0], sq[1]).s; // market cross
  // point beside the high street: along (m from the cross), off (m, + = south side)
  const HS = (al, off) => { const p = high.at(s0 + al); return [p.x - p.dz * off, p.z + p.dx * off]; };
  const par = (a, b, off, wob = 4, seed = 0) => { const o = []; for (let s = a; s <= b + 0.1; s += (b - a) / Math.max(2, Math.round((b - a) / 30))) o.push(HS(s, off + noise2(s * 0.02, seed) * wob)); return o; };
  // invented wynds: back lanes parallel to the High Street, joined by closes
  const extra = [
    ['backN', [HS(-100, 0), ...par(-92, 150, -36, 5, 1), HS(165, 0)], 3.4, 1],
    ['backS', [HS(-95, 0), ...par(-85, 120, 35, 5, 2)], 3.4, 1],
    ['close1', [HS(55, 0), HS(58, -18), HS(62, -36), HS(66, -55), HS(70, -70)], 3, 1],
    ['close2', [HS(-45, 0), HS(-48, 18), HS(-44, 35), HS(-50, 55), HS(-46, 68)], 3, 1],
    ['close3', [HS(40, 0), HS(44, 18), HS(40, 35), HS(46, 52), HS(44, 68)], 3, 1],
    ['close4', [HS(-52, 0), HS(-55, -18), HS(-50, -36)], 3, 1],
    ['upper', [...par(-20, 130, -70, 7, 3)], 3.2, 0.85],
    ['lower', [...par(-70, 125, 68, 7, 4)], 3.2, 0.85],
    ['far', [...par(20, 100, -100, 8, 5)], 3, 0.6],
    ['west', rel([[-140, -20], [-168, -8], [-190, 25], [-192, 60], [-185, 80]]), 3.2, 0.8],
    ['quay', rel([[-168, -8], [-215, -15], [-250, -5], [-268, 0]]), 2.2, 0],
    ['ne', [HS(165, 0), ...par(180, 250, 30, 6, 6)], 3, 0.5],
  ];
  for (const [id, pts, w, dens] of extra) streets.push(new Street(id, pts, w, { dens, extra: true }));
  for (const s of streets) if (!s.main) S.addClear(s.p, s.w / 2, 'v_' + s.id);

  // ---- plots ----
  const plots = [];
  const hit = (r, m = 0) => plots.some((p) => Math.abs(p.x - r.x) < 45 && Math.abs(p.z - r.z) < 45 && overlap(p, r, m));
  const fits = (r, m = 0.6) => {
    if (hit(r, m)) return false;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [-1, 0], [1, 0], [0, 0]]) {
      const lx = u * r.hw, lz = v * r.hd, x = r.x + lx * r.c + lz * r.s, z = r.z - lx * r.s + lz * r.c;
      if (S.clear(x, z) < 0.5 || S.H(x, z) < 3) return false;
    }
    return railD(r.x, r.z) > 22 && S.free(r.x, r.z, Math.max(r.hw, r.hd)) && S.noTree(r.x, r.z, Math.max(r.hw, r.hd) + 1);
  };
  const plotOn = (st, s, side, w, d, set = 1.5, jit = 0) => {
    const p = st.at(s), nx = -p.dz * side, nz = p.dx * side, o = st.w / 2 + set + d / 2;
    return rect(p.x + nx * o, p.z + nz * o, Math.atan2(-nx, -nz) + jit, w / 2, d / 2);
  };
  const seat = (r) => {
    const F = S.frame(r.x, r.z, r.yaw, 0); const [lo, hi] = F.range(r.hw, r.hd, 0, 0, 3); const fr = Math.max(F.g(-r.hw * 0.6, r.hd + 0.8), F.g(r.hw * 0.6, r.hd + 0.8));
    F.y = Math.max(lerp(lo, hi, 0.55), fr + 0.05, hi - 1.0); F.lo = lo; F.hi = hi; return F;
  };

  // market place at the first junction
  plots.push(rect(sq[0], sq[1], high.nearest(sq[0], sq[1]) && Math.atan2(high.at(s0).dx, high.at(s0).dz), 10, 12));

  // light groups
  const homes = Array.from({ length: 16 }, (_, i) => S.group('village' + i, 'home'));
  const shops = Array.from({ length: 4 }, (_, i) => S.group('vshop' + i, 'shop'));
  const lampG = S.group('vlamps', 'lamp');
  let count = 0;

  const sparkle = (W, wins, grp, n, k = 1) => {
    // a few distance-stable glows per house, favouring windows that face the lake (west)
    const L = wins.map(W).sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(n, L.length); i++) { const p = L[Math.min(L.length - 1, i === 0 ? 0 : Math.floor(R() * L.length * 0.7))]; const warm = R(); S.light(p, { i: 0, group: grp, glow: R.range(0.8, 1.5), glowK: k * R.range(0.45, 1.1), color: [1, lerp(0.48, 0.68, warm), lerp(0.16, 0.32, warm)] }); }
  };

  // ---- named shops and inns ----
  const heroAt = {};
  let hi_ = 0;
  for (const [id, H] of Object.entries(HEROES)) {
    const lm = V.landmarks[id], at = lm || H.near; let st = high;
    if (lm) { let bd = 1e9; for (const q of streets) { if (q.extra) continue; const n = q.nearest(at[0], at[1]); if (n.d < bd) { bd = n.d; st = q; } } }
    else if (H.lane !== undefined && streets[H.lane + 1]) st = streets[H.lane + 1];
    const n0 = st.nearest(at[0], at[1]), s = n0.s, side = n0.side;
    const ext = H.wing ? 8 : id === 'post_office' ? 8 : 0, pad = H.turret || H.leanto ? 1.8 : 0.3;
    let r = null;
    for (let k = 0; k < 30 && !r; k++) for (const sd of k > 10 && !lm ? [-side, side] : [side]) {
      const ss = s + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 3, c = plotOn(st, ss, sd, H.w, H.d, id === 'three_broomsticks' ? 3.2 : 1.5);
      const big = rect(c.x - c.s * ext / 2, c.z - c.c * ext / 2, c.yaw, c.hw + pad, c.hd + ext / 2);
      if (fits(big, 0.8) || (lm && k === 29)) { r = c; plots.push(big); if (id === 'three_broomsticks') plots.push(rect(c.x + c.s * (c.hd + 2), c.z + c.c * (c.hd + 2), c.yaw, c.hw, 2)); break; }
    }
    if (!r) continue;
    const F = seat(r); F.tag = 'grounds:' + id;
    const grp = S.group(id, H.kind === 'inn' ? 'inn' : 'shop');
    const spec = { ...H, seed: 500 + hi_++ * 13, hero: true, grp };
    const out = {};
    S.build('v_' + id, F, (g) => {
      const o = g.first ? out : {};
      cottage(g, spec, o);
      if (id === 'post_office') owlLoft(g, o, grp);
      if (id === 'three_broomsticks' && !g.lo) { // three crossed brooms on a board over the door
        g.in(0, 5.75, H.d / 2 + 0.55, 0, () => { g.m('timber_dark'); g.c(1); g.push(); g.rotateX(Math.PI / 2); g.rev([[1.05, -0.1], [1.05, 0.02], [0, 0.02]], 16); g.m('brass'); g.torus(0, 0.03, 0, 1.05, 0.04, 20, 4); g.pop();
          for (let i = -1; i <= 1; i++) { g.push(); g.translate(0, 0, 0.12 + i * 0.03); g.rotateZ(i * 0.65); g.scale(1.25); broom(g, [0, 0.85, 0], [0, -0.85, 0]); g.pop(); } });
      }
      if (id === 'hogs_head' && !g.lo) g.in(-H.w / 2 + 1, 4.6, H.d / 2 + 0.1, 0, () => { // the severed boar's head on its bracket
        g.m('iron'); g.c(1); g.rod([0, 0.6, 0], [0, 0.6, 1.6], 0.04, 0.04, 5); g.rod([0, 0.6, 1.2], [0, 0.3, 1.2], 0.015, 0.015, 3);
        g.m('leather'); g.c(0.6, 0.5, 0.45); g.ball(0, 0, 1.2, 0.32, 10, 0.9, 0.8, 1.2); g.tube([[0, -0.05, 1.4], [0, -0.15, 1.85]], (t) => 0.2 - t * 0.08, { seg: 8, cap: true });
        g.m('bone'); g.c(0.8); for (const e of [-1, 1]) g.tube([[e * 0.1, -0.2, 1.7], [e * 0.2, -0.1, 1.78], [e * 0.2, 0.05, 1.76]], (t) => 0.03 * (1 - t) + 0.005, { seg: 4 }); g.c(1);
      });
    }, { lods: [120, 550, 7000], shadow: 1000 });
    F.solid(-H.w / 2, -4, -H.d / 2, H.w / 2, out.H + 2, H.d / 2);
    if (H.wing) F.solid(H.wing.x - H.wing.w / 2, -4, -H.d / 2 - H.wing.d + 0.5, H.wing.x + H.wing.w / 2, 6, -H.d / 2);
    if (id === 'post_office') { F.cyl(3, -4, -8, 3.3, 22); for (const p of out.perches || []) S.perch(F.w(p[0], p[1], p[2]), F.yaw + p[3]); }
    out.flues.forEach((f, i) => { if (i < 2 || H.kind === 'inn') S.smoke(F.w(...f), { s: H.kind === 'inn' ? 1.25 : 1.0, k: 0.85, dark: id === 'hogs_head' ? 0.7 : 0.3 }); });
    for (const l of out.lamps) { S.light(F.w(...l), { i: 0, group: grp, glow: 1.1 }); S.light(F.w(l[0], l[1], l[2] + 0.8), { i: 5, r: 10, group: grp, glow: 0 }); }
    S.light(F.w(0, 2.2, H.d / 2 + 2.5), { i: H.kind === 'inn' ? 12 : 8, r: 11, group: grp, glow: 0 });
    sparkle((p) => F.w(...p), out.wins, grp, 3, 1.2);
    const door = F.w(...(out.door || [0, 0, H.d / 2 + 1.2])); door[1] = S.H(door[0], door[2]);
    S.place(id, H.name, door, { kind: H.kind, door, inside: F.w(0, 0, 0), radius: 10, yaw: F.yaw, center: [F.x, F.z] });
    if (ctx.nav.getNode('ext:' + id)) {
      const n = st.nearest(door[0], door[2]);
      if (st === high) S.renav('ext:' + id, door);
      else { const via = []; for (let q = n.s; q > 0; q -= 15) { const p = st.at(q); via.push([p.x, S.H(p.x, p.z), p.z]); } S.renav('ext:' + id, door, via); }
    }
    heroAt[id] = F; count++; S.buildings++;
    const put = (n, x, z, a = 0) => S.fput(F, n, x, H.d / 2 + z, a);
    if (H.kind === 'inn') {
      put('barrel', -H.w / 2 + 0.6, 0.7); put('barrel', -H.w / 2 + 1.3, 0.6, 1); put('barrel', -H.w / 2 + 0.9, 1.3, 2);
      if (id === 'three_broomsticks') { for (const x of [-5, 5]) { put('table', x, 2.0); const [a, b] = F.w2(x, H.d / 2 + 1.1); placeBench(S, a, b, F.yaw, 'bench_wood'); } put('trough', 7.5, 1.0); }
      else { put('crate', H.w / 2 - 1, 0.8, 0.4); put('cart_barrels', -H.w / 2 - 2.5, -3, 0.2); }
    } else if (R() < 0.8) put(R.pick(['crate', 'barrel', 'pots', 'sacks', 'cauldron']), (R() < 0.5 ? -1 : 1) * (H.w / 2 - 0.3), 1.2, R() * 3);
  }

  // tolbooth beside the market place
  let tower = null;
  for (let k = 0; k < 60; k++) {
    const al = -22 + (k % 6) * 7 - 6, off = (k % 2 ? 1 : -1) * (17 + Math.floor(k / 12) * 3), [x, z] = HS(al, off), r = rect(x, z, Math.atan2(high.at(s0).dx, high.at(s0).dz), 3.8, 3.8);
    if (!fits(r, 1.5)) continue;
    plots.push(r); const F = (tower = seat(r)); F.tag = 'grounds:tolbooth'; const out = {}; const grp = S.group('tolbooth', 'lamp');
    S.build('v_tolbooth', F, (g) => tolbooth(g, out, grp), { lods: [150, 700, 8000], shadow: 1500 });
    F.solid(-2.8, -4, -2.8, 2.8, 28, 2.8); S.light(F.w(0, 15.5, 0), { i: 20, r: 16, group: grp, glow: 2.4, glowK: 1.3 });
    S.place('tolbooth', 'Hogsmeade Tolbooth', F.w(0, 0, 5), { kind: 'landmark', radius: 8 }); S.buildings++; count++;
    S.perch(F.w(3.6, 16.2, 0), F.yaw + Math.PI / 2);
    break;
  }

  // ---- ordinary houses ----
  const types = archetypes();
  types.forEach((t, i) => {
    t.name = 'house' + i; t.meta = {};
    const g = new Geo(0, 8192, t.name); g.first = true; cottage(g, t, t.meta);
    t.cache = g;
    S.defProp(t.name, (q, l) => { if (l === 0) q.merge(t.cache); else cottage(q, t, {}); }, { lods: [100, 450, 7000], shadow: 800, ground: true });
  });
  const byCls = { cot: [], house: [], tall: [] }; for (const t of types) byCls[t.cls].push(t);
  // density field: an irregular blob stretched along the High Street
  const core = (x, z) => {
    const n = high.nearest(x, z), al = n.s - s0 - 25;
    const e = Math.hypot(al / 150, n.d / 100) + noise2(x * 0.011, z * 0.011) * 0.22;
    return 1 - smoothstep(0.35, 1.15, e);
  };
  const houses = [];
  let last = null;
  const pick = (cls) => { let t = R.pick(byCls[cls]); if (t === last) t = R.pick(byCls[cls]); return (last = t); };
  const foot = (t, r) => (t.wing ? rect(r.x - r.s * 2.5, r.z - r.c * 2.5, r.yaw, r.hw, r.hd + 2.5) : t.leanto || t.turret ? rect(r.x, r.z, r.yaw, r.hw + 1.5, r.hd) : r);
  const placeHouse = (t, r, c) => {
    const F = seat(r); if (F.hi - F.lo > 4.2) return false;
    const sc = r.sc || 1, sy = sc * R.range(0.93, 1.12);
    const grp = t.shop ? R.pick(shops) : R.pick(homes);
    S.prop(t.name, F.x, F.y, F.z, F.yaw, [sc, sy, sc], { lightGroup: grp, params: [R() * 10, R.int(0, 7), R.int(0, 7), R.int(1, 8)] });
    const W = (p) => F.w(p[0] * sc, p[1] * sy, p[2] * sc);
    F.solid(-t.w / 2 * sc, -4, -t.d / 2 * sc, t.w / 2 * sc, (t.meta.H + 1.5) * sy, t.d / 2 * sc, { tag: 'grounds:house' });
    if (t.wing) { const x = t.wing.x ?? t.w / 2 - t.wing.w / 2; F.solid((x - t.wing.w / 2) * sc, -4, (-t.d / 2 - t.wing.d) * sc, (x + t.wing.w / 2) * sc, 4, -t.d / 2 * sc, { tag: 'grounds:house' }); }
    t.meta.flues.forEach((f, i) => { if (R() < (i ? 0.06 : 0.24)) S.smoke(W(f), { s: R.range(0.8, 1.15), k: R.range(0.45, 0.8), dark: R.range(0.15, 0.55) }); });
    for (const l of t.meta.lamps) S.light(W(l), { i: R() < 0.4 ? 7 : 0, r: 9, group: grp, glow: 1.0, glowK: 0.8, far: 300 });
    sparkle(W, t.meta.wins, grp, t.cls === 'cot' ? 1 + (R() < 0.4) : 2 + (R() < 0.4));
    plots.push(foot(t, r)); houses.push({ t, F, r, c }); count++; S.buildings++;
    return true;
  };
  const target = Math.round(clamp((V.houseCount || 70) * 2.4, 110, 180));
  const clsFor = (c, main) => { const q = R(); return c > 0.7 ? (q < (main ? 0.75 : 0.4) ? 'tall' : 'house') : c > 0.4 ? (q < 0.15 ? 'tall' : q < 0.8 ? 'house' : 'cot') : q < 0.35 ? 'house' : 'cot'; };
  for (const st of streets) for (const side of [-1, 1]) {
    let s = st.main ? 20 : 8;
    while (s < st.len - 5) {
      const p = st.at(s), c = Math.max(core(p.x, p.z), st.id === 'west' ? 0.4 : 0);
      const clump = noise2(p.x * 0.02, p.z * 0.02 + side * 3) * 0.5 + 0.5;
      const prob = clamp(st.dens * (c * 1.5 + 0.05) * (0.6 + clump * 0.9), 0, 1);
      if (R() > prob || (count >= target && st.id !== 'west')) { s += R.range(6, 16); continue; }
      const cls = clsFor(c, st.main);
      let done = false;
      for (let tries = 0; tries < 4 && !done; tries++) {
        const t = pick(tries === 3 ? 'cot' : tries === 2 && cls === 'tall' ? 'house' : cls), sc = R.range(0.92, 1.1);
        const r = plotOn(st, s + (t.w * sc) / 2, side, t.w * sc, t.d * sc, R.range(0.8, c > 0.6 ? 1.8 : 3.0), R.range(-0.06, 0.06) * (1.6 - c));
        r.sc = sc;
        if (fits(foot(t, r), c > 0.5 ? 0.3 : 1.5) && placeHouse(t, r, c)) { s += t.w * sc + (c > 0.6 ? R.range(0.5, 1.8) : c > 0.35 ? R.range(1.5, 5) : R.range(4, 12)); done = true; }
      }
      if (!done) s += 3;
    }
  }
  // infill behind the frontages, many turned to face the lake
  for (let k = 0; k < 900 && count < target + 25; k++) {
    const [x, z] = HS(R.range(-150, 200), R.range(-120, 120)), c = core(x, z);
    if (R() > c * 1.1) continue;
    let best = null, bd = 1e9; for (const st of streets) { const n = st.nearest(x, z); if (n.d < bd) { bd = n.d; best = n; } }
    if (bd > 30) continue;
    const t = pick(c > 0.7 && R() < 0.3 ? 'tall' : R() < 0.6 ? 'house' : 'cot'), sc = R.range(0.9, 1.05);
    const yaw = (R() < 0.4 ? -Math.PI / 2 : Math.atan2(best.x - x, best.z - z)) + R.range(-0.25, 0.25);
    const r = rect(x, z, yaw, (t.w * sc) / 2, (t.d * sc) / 2); r.sc = sc;
    if (fits(foot(t, r), 1.8)) placeHouse(t, r, c);
  }

  // ---- gardens, yards and clutter ----
  S.defProp('shed', (g) => { g.m('boards_grey'); g.c(0.85); g.b(-1.5, -1.5, -1.2, 1.5, 2.1, 1.2, { ch: 0, skip: 'y' }); gableRoof(g, 3, 2.4, 2.1, 1.1, { mat: 'shingle', gable: 'boards_grey', over: 0.25, verge: 0.2, ice: false, mossy: 0.7 }); if (!g.lo) { g.m('planks_dark'); g.q([-0.45, 0, 1.22], [0.45, 0, 1.22], [0.45, 1.8, 1.22], [-0.45, 1.8, 1.22]); } }, { lods: [60, 300, 1500], col: [1.5, 2.5, 1.2] });
  S.defProp('vtree0', (g) => gardenTree(g, 5, 7), { lods: [90, 350, 2500], col: [0.3, 4], shadow: 400 });
  S.defProp('vtree1', (g) => gardenTree(g, 11, 9), { lods: [90, 350, 2500], col: [0.3, 4], shadow: 400 });
  const freeAt = (x, z, m = 1) => S.clear(x, z) > 0.4 && !hit(rect(x, z, 0, m, m));
  for (const { F, r, c } of houses) {
    const hw = r.hw, hd = r.hd;
    const put = (n, lx, lz, a = 0, s = 1, m = 0.6) => { const [x, z] = F.w2(lx, lz); if (freeAt(x, z, m)) { S.fput(F, n, lx, lz, a, s); return true; } return false; };
    const q = R();
    if (q < 0.25) put('woodpile', R.range(-hw + 1.5, hw - 1.5), -hd - 0.6, Math.PI, 1, 0.4);
    else if (q < 0.42) { put('barrel', hw - 0.5, hd + 0.5, 0, 1, 0.3); put('barrel_water', -hw + 0.5, -hd - 0.6, 0, 1, 0.3); }
    else if (q < 0.58) put(R.pick(['crate', 'sacks', 'pots', 'barrow', 'cauldron']), -hw + 0.8, hd + 0.8, R() * 3, 1, 0.4);
    else if (q < 0.66) put('bench_wood', hw - 1.5, hd + 0.5, 0, 1, 0.3);
    if (c < 0.65) {
      const gd = R.range(7, 12), z0 = -hd - 0.5, z1 = z0 - gd;
      const g2 = rect(...F.w2(0, (z0 + z1) / 2 - 0.3), F.yaw, hw, gd / 2 - 0.4);
      if (R() < 0.8 && fits(g2, 0.1)) {
        plots.push(g2);
        const pts = [[-hw, z0], [-hw, z1], [hw, z1], [hw, z0]].map(([x, z]) => F.w2(x, z));
        if (R() < 0.65) drystone(S, pts, { h: 1.0, w: 0.6, lite: true }); else fence(S, pts, { h: 1.0, rails: 2, step: 2.5, rough: 1.5 });
        const k = R();
        if (k < 0.3) S.fput(F, 'shed', hw - 2.2, z1 + 2, R.range(-0.3, 0.3)); else if (k < 0.42) S.fput(F, 'haystack', 0, z1 + 3, 0, 0.8); else if (k < 0.55) S.fput(F, R.pick(['cart_hay', 'cart_logs', 'cart_none']), 0, (z0 + z1) / 2, R() * 6); else if (k < 0.75) S.fput(F, R() < 0.5 ? 'vtree0' : 'vtree1', R.range(-1, 1), (z0 + z1) / 2 - 1, R() * 6, R.range(0.8, 1.0)); else S.fput(F, 'yewbush', 0, z1 + 2.5, 0, [1.1, 1.6, 1.1]);
        for (let i = 0; i < 3; i++) S.fput(F, R() < 0.2 ? 'yewbush' : 'bush' + R.int(0, 2), R.range(-hw + 1, hw - 1), R.range(z1 + 1, z0 - 1), R() * 6, R.range(0.7, 1.4));
        if (R() < 0.3) S.fput(F, 'pumpkin0', R.range(-2, 2), z0 - 3, 0, 0.8);
      }
    } else if (R() < 0.35) put('shed', R.range(-2, 2), -hd - 3.5, R() * 3, 1, 2);
  }
  // trees in the gaps and around the fringe
  for (let k = 0, n = 0; k < 600 && n < 22; k++) {
    const [x, z] = HS(R.range(-170, 220), R.range(-130, 130)), c = core(x, z);
    if (c > 0.8 || c < 0.12 || noise2(x * 0.03, z * 0.03) < 0.1 || S.clear(x, z) < 4 || !freeAt(x, z, 3.5) || railD(x, z) < 25 || !S.noTree(x, z, 8) || S.H(x, z) < 4) continue;
    S.put(R() < 0.5 ? 'vtree0' : 'vtree1', x, z, R() * 6, R.range(0.8, 1.4)); plots.push(rect(x, z, 0, 1.5, 1.5)); n++;
  }

  // croft dykes on the open ground around the village
  for (let k = 0, n = 0; k < 80 && n < 9; k++) {
    const al = R.range(-190, 230), off = R.sign() * R.range(95, 150), [x, z] = HS(al, off), p = high.at(s0 + al), yaw = Math.atan2(p.dx, p.dz) + R.range(-0.3, 0.3), r = rect(x, z, yaw, R.range(14, 24), R.range(12, 20));
    if (core(x, z) > 0.3 || !fits(r, 3) || railD(x, z) < 40) continue;
    const F = S.frame(x, z, yaw, 0), [lo, hi] = F.range(r.hw, r.hd, 0, 0, 2); if (hi - lo > 9) continue;
    plots.push(r); n++;
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([u, v]) => F.w2(u * r.hw + R.range(-2, 2), v * r.hd + R.range(-2, 2))); c[4] = c[0];
    const gate = F.w2(0, r.hd);
    drystone(S, c, { h: 1.1, w: 0.7, lite: true, ruin: 0.3, gap: (a, b) => Math.hypot(a - gate[0], b - gate[1]) < 3 });
    for (let i = 0; i < 3; i++) if (R() < 0.6) S.fput(F, 'haystack', R.range(-r.hw + 5, r.hw - 5), R.range(-r.hd + 5, r.hd - 5), R() * 6, R.range(0.8, 1.1));
  }

  // ---- street surfaces and lamps ----
  S.build('v_streets', null, (g) => {
    track(g, S, high.p, 16, { wfn: (x, z) => lerp(0.55, 1, smoothstep(0.1, 0.5, core(x, z))), mat: 'cobble', step: g.hi ? 3 : 10, lift: 0.12, rag: 0.05, cols: [-1, -0.9, -0.5, 0, 0.5, 0.9, 1] });
    for (const st of streets) if (!st.main) track(g, S, st.p, st.w + (st.dens > 0.8 ? 5 : 0.8), { mat: st.dens > 0.8 ? 'cobble' : 'earth', step: g.hi ? 3 : 10, lift: 0.1, rag: 0.12, taper: true, tint: 0.92 });
    patch(g, S, null, sq[0], sq[1], 19, 18, { mat: 'cobble', n: g.hi ? 32 : 14, rings: 6, lift: 0.14, rag: 0.15, seed: 3 });
    // trodden aprons in front of the houses
    if (g.hi) for (const { F, r, c } of houses) { if (c > 0.6) continue; const [x, z] = F.w2(0, r.hd + 1.2); patch(g, S, null, x, z, 2.6, 2.4, { mat: 'earth', n: 10, rings: 2, lift: 0.07, rag: 0.35, tint: 0.95 }); }
  }, { lods: [350, 3000], ground: false, opts: { castShadow: false } });

  // viewpoints chosen before the lamps so none stands in the frame
  const views = [];
  const view = (id, p, t, fov) => { views.push(p); S.view(id, p, t, fov); };
  { const a = high.at(s0 - 62), b = high.at(s0 + 30); view('highstreet', [a.x - a.dz * 1.2, S.H(a.x, a.z) + 1.8, a.z + a.dx * 1.2], [b.x, S.H(b.x, b.z) + 5, b.z], 62); }
  { const a = high.at(s0 + 95), b = high.at(s0 + 20); view('highstreet2', [a.x + a.dz * 1.5, S.H(a.x, a.z) + 1.8, a.z - a.dx * 1.5], [b.x, S.H(b.x, b.z) + 5, b.z], 62); }
  const front = (id, key, along, back, up, fov) => { const F = heroAt[key]; if (!F) return; const n = high.nearest(F.x, F.z), p = high.at(n.s + along), x = p.x + p.dz * n.side * back, z = p.z - p.dx * n.side * back; view(id, [x, S.H(x, z) + 1.9, z], F.w(0, up, 0), fov); };
  front('inn', 'three_broomsticks', 12, 2.2, 6.3, 70);
  front('honeydukes', 'honeydukes', 8, 3.6, 4.5, 68);

  for (const st of streets) {
    const every = st.main ? 22 : 34;
    for (let s = 10, k = 0; s < st.len; s += every, k++) {
      const p = st.at(s), sd = k % 2 ? 1 : -1, o = st.w / 2 + 0.35, x = p.x - p.dz * o * sd, z = p.z + p.dx * o * sd;
      if (!st.main && core(x, z) < 0.15) continue;
      if (views.some((v) => Math.hypot(v[0] - x, v[2] - z) < 12)) continue;
      if (plots.some((q, i) => i > 0 && Math.abs(q.x - x) < 20 && Math.abs(q.z - z) < 20 && overlap(q, rect(x, z, 0, 0.2, 0.2)))) continue;
      if (S.clear(x, z, st.main ? 'high_street' : 'v_' + st.id) < 0) continue;
      placeLamp(S, x, z, Math.atan2(p.x - x, p.z - z), st.dens < 0.8 ? 'woodlamp' : 'lamp', { group: lampG, i: 10, r: 13, glow: 1.3, far: 400 });
    }
  }
  // well and market stalls
  const inSq = (x, z, m) => !plots.some((q, i) => i > 0 && overlap(q, rect(x, z, 0, m, m)));
  for (let k = 0; k < 24; k++) {
    const a = k * 0.9 + 2, x = sq[0] + Math.cos(a) * 8.5, z = sq[1] + Math.sin(a) * 8.5;
    if (S.clear(x, z) < 1.8 || !inSq(x, z, 2)) continue;
    const y = S.H(x, z); plots.push(rect(x, z, 0, 1.5, 1.5));
    S.chunk(x, z, (g) => g.in(x, y, z, a, () => {
      g.m('rubble'); g.rev([[1.3, -1], [1.3, 0.8], [1.0, 0.8], [1.0, -0.5]], g.seg(14, 8)); g.m('trim'); g.rev([[1.38, 0.75], [1.38, 0.92], [0.95, 0.92], [0.95, 0.8]], g.seg(14, 8));
      g.m('water_dark'); g.rev([[1.0, 0.1], [0, 0.1]], 10);
      g.m('timber_dark'); for (const s of [-1, 1]) g.beam([s * 1.15, 0.8, 0], [s * 1.15, 2.6, 0], 0.16); g.rod([-1.15, 1.9, 0], [1.15, 1.9, 0], 0.08, 0.08, 6);
      gableRoof(g, 2.6, 2.2, 2.6, 1.1, { mat: 'shingle', over: 0.2, verge: 0.2, ice: false, fullUnder: true });
    }));
    S.col(ctx.collision.addCylinder([x, y - 1, z], 1.35, 2, { tag: 'grounds:well' }));
    break;
  }
  let stalls = 0;
  for (let k = 0; k < 60 && stalls < 4; k++) {
    const a = k * 2.4, d = 8 + (k % 6) * 1.5, x = sq[0] + Math.cos(a) * d, z = sq[1] + Math.sin(a) * d, yaw = Math.atan2(sq[0] - x, sq[1] - z), r = rect(x, z, yaw, 1.6, 1);
    if (S.clear(x, z) < 1.8 || plots.some((q, i) => i > 0 && overlap(q, r, 1.2))) continue;
    plots.push(r); stalls++; const y = S.H(x, z), col = [[0.35, 0.08, 0.06], [0.1, 0.18, 0.11], [0.4, 0.27, 0.08], [0.1, 0.13, 0.26]][stalls - 1];
    S.chunk(x, z, (g) => g.in(x, y, z, yaw, () => {
      table(g, 2.8, 1.1, 0.9); g.m('timber'); for (const sx of [-1.4, 1.4]) for (const sz of [-0.7, 0.7]) g.beam([sx, -0.3, sz], [sx, sz > 0 ? 2.2 : 2.6, sz], 0.08);
      for (let i = 0; i < 6; i++) { g.m('cloth'); i % 2 ? g.c(0.6, 0.56, 0.48) : g.c(...col); const x0 = -1.65 + i * 0.55; g.surf(1, 2, (u, v) => [x0 + u * 0.55, lerp(2.2, 2.65, v) - Math.sin(v * Math.PI) * 0.08, lerp(1.1, -0.9, v)], { pv: (u, v) => g.anim(AN.CANVAS, i, 0.6, Math.sin(v * Math.PI)) }); }
      g.still(); g.c(1);
      if (g.hi) for (let i = 0; i < 14; i++) { g.m('veg'); g.c(...[[0.4, 0.08, 0.05], [0.5, 0.3, 0.05], [0.18, 0.26, 0.08], [0.35, 0.22, 0.1]][(i >> 2) % 4]); g.ball(-1.1 + (i % 7) * 0.36, 1.0, i < 7 ? -0.2 : 0.2, 0.11, 6); }
    }), 'small');
    S.col(ctx.collision.addBox([x, y + 0.5, z], [1.4, 0.6, 0.6], { yaw, tag: 'grounds:stall' }));
  }
  // strings of lanterns slung across the High Street
  for (let al = -70; al <= 130; al += 26) {
    const p = high.at(s0 + al), o = high.w / 2 + 0.6;
    const A = [p.x - p.dz * o, 0, p.z + p.dx * o], B = [p.x + p.dz * o + p.dx * 3, 0, p.z - p.dx * o + p.dz * 3];
    if (Math.abs(al) < 12 || [A, B].some((q) => S.clear(q[0], q[2], 'high_street') < 0.5 || plots.some((r, i) => i > 0 && overlap(r, rect(q[0], q[2], 0, 0.1, 0.1))))) continue;
    A[1] = S.H(A[0], A[2]); B[1] = S.H(B[0], B[2]);
    const at = (t) => [lerp(A[0], B[0], t), lerp(A[1], B[1], t) + 5.6 - Math.sin(t * Math.PI) * 0.9, lerp(A[2], B[2], t)];
    S.chunk(p.x, p.z, (g) => {
      g.m('timber_dark'); for (const q of [A, B]) g.beam([q[0], q[1] - 0.5, q[2]], [q[0], q[1] + 5.8, q[2]], 0.14, 0.14);
      if (!g.lo) { g.m('iron'); g.tube([0, 0.2, 0.4, 0.6, 0.8, 1].map(at), 0.015, { seg: 3 }); }
      for (let i = 1; i < 6; i++) { const q = at(i / 6); lantern(g, q[0], q[1] - 0.45, q[2], 0.6, lampG, { glow: 'lamp_soft', n: 6 }); }
    });
    for (const q of [A, B]) S.col(ctx.collision.addCylinder([q[0], q[1] - 0.5, q[2]], 0.1, 6, { tag: 'grounds:post' }));
    S.light(at(0.5), { i: 8, r: 11, group: lampG, glow: 1.4, glowK: 0.8, far: 350 });
  }

  // ---- lakeside quay ----
  { const q = streets.find((s) => s.id === 'quay'), p = q.at(q.len - 1); const [wx, wz] = waterline(S, p.x, p.z, -1, 0, 150);
    if (S.H(wx - 5, wz) < 0 && Math.hypot(wx - p.x, wz - p.z) < 120) {
      const J = jetty(S, 'village_jetty', wx, wz, -Math.PI / 2 + 0.15, { w: 2.6, min: 16, max: 28, depth: 2, head: 3, berths: 2, lamps: 2, group: lampG });
      S.build('v_quaywalk', null, (g) => { track(g, S, [[p.x, p.z], [J.start[0], J.start[2]]], 2.6, { step: 3 }); if (!g.lo) for (let i = 0; i < 3; i++) { const z = wz + 12 + i * 7, [bx] = waterline(S, p.x, z, -1, 0, 150); g.push(); g.transform([bx + 3, S.H(bx + 3, z) + 0.05, z], [0.12, -1.4 + i * 0.5, 0.1]); rowboat(g, 4, 1.4, ['paint_red', 'paint_blue', 'paint_green'][i]); g.pop(); } }, { lods: [200, 800], ground: false });
      S.place('hogsmeade_quay', 'Hogsmeade Quay', J.end, { kind: 'jetty', radius: 15 });
    } }

  // ---- Shrieking Shack ----
  const sh = V.landmarks.shrieking_shack;
  if (sh) {
    const lane = S.plan.pathById.shack_lane, e = lane ? lane.samples[lane.samples.length - 1] : [sh[0] - 10, 0, sh[1] - 8];
    // face down the fall line, nudged toward the lane
    const gx = S.H(sh[0] + 8, sh[1]) - S.H(sh[0] - 8, sh[1]), gz = S.H(sh[0], sh[1] + 8) - S.H(sh[0], sh[1] - 8);
    const down = norm([-gx, 0, -gz]), toL = norm([e[0] - sh[0], 0, e[2] - sh[1]]);
    const fd = norm(add(down, mul(toL, 0.8))), yaw = Math.atan2(fd[0], fd[2]);
    const F = S.frame(sh[0] - fd[0] * 3, sh[1] - fd[2] * 3, yaw, 0); F.tag = 'grounds:shack';
    const [lo, hi] = F.range(6.5, 4.5, 0, 0, 5); F.y = Math.min(lerp(lo, hi, 0.5), Math.max(F.g(-1.5, 5) + 1.4, F.g(3, 5) + 0.8, hi - 3.2));
    const grp = S.group('shack', 'eerie'), dx = -1.5;
    let sz = 8, sy = F.g(dx, sz); while (sz < 13 && (0.6 - sy) > (sz - 6.85) * 1.0) { sz += 0.5; sy = F.g(dx, sz); }
    const out = { stair: { z: sz, y: sy, n: Math.max(3, Math.round((0.6 - sy) / 0.22)) } };
    S.build('shrieking_shack', F, (g) => shack(g, out, grp, F, lo - F.y - 3), { lods: [140, 600, 7000], shadow: 1200 });
    F.solid(-6.4, lo - F.y - 2, -4.7, 6.4, 11, 4.7); F.cyl(5.4, -6, 3.35, 2.8, 24); F.solid(-1, lo - F.y, -9, 5, 4, -4.5); F.solid(-5.6, -6, 4.2, 2.4, 0.6, 6.85); F.ramp([dx, sy, sz], [dx, 0.6, 6.85], 2); S.buildings++;
    S.light(F.w(5, 13, 7), { i: 4, r: 10, group: grp, color: [0.8, 0.75, 0.5], glow: 1.3, glowK: 0.7 });
    S.light(F.w(-1.6, 6, 6.8), { i: 0, group: grp, color: [0.8, 0.75, 0.5], glow: 1.1, glowK: 0.6 });
    // rocks banked against the undercroft
    S.build('shack_ground', F, (g) => {
      const r = rng(77);
      for (let i = 0; i < 22; i++) { const a = r() * TAU, x = Math.cos(a) * 8.5, z = Math.sin(a) * 6.8, s = r.range(0.6, 1.8); if (Math.abs(x - dx) < 2.5 && z > 0) continue; if (g.lo && i % 3) continue; rock(g, x, F.g(x, z) - 0.2, z, s, 0.7, i); }
      if (!g.lo) for (let i = 0; i < 14; i++) { const x = r.range(-14, 14), z = r.range(8, 18), a = r() * 6, l = r.range(1, 2.5); g.m('planks_grey'); g.jit(0.2, 0.55); const x2 = x + Math.cos(a) * l, z2 = z + Math.sin(a) * l; g.beam([x, F.g(x, z) + 0.05, z], [x2, F.g(x2, z2) + r.range(0.05, 0.4), z2], 0.25, 0.05, { ch: 0 }); }
    }, { lods: [120, 400, 1200], ground: false, shadow: 200 });
    // broken fence ring
    const ring = []; for (let i = 0; i <= 32; i++) { const a = (i / 32) * TAU, r = 21 + noise2(i * 0.4, 2) * 3; ring.push([F.x + Math.cos(a) * r, F.z + Math.sin(a) * r]); }
    fence(S, ring, { h: 1.6, rails: 3, step: 2.6, rough: 2.5, broken: 0.3, mat: 'timber_grey', far: true, collide: false, gap: (x, z) => noise2(x * 0.1, z * 0.1) > 0.4 || Math.hypot(x - F.wx(dx, 21), z - F.wz(dx, 21)) < 4 });
    S.defProp('deadtree0', (g) => deadTree(g, 3, 12), { lods: [120, 500, 2000], col: [0.5, 6] }); S.defProp('deadtree1', (g) => deadTree(g, 8, 9), { lods: [120, 500, 2000], col: [0.5, 5] });
    for (const [x, z, k] of [[-14, -5, 0], [14, -8, 1], [15, 7, 0], [-17, 6, 1], [3, -15, 0], [-9, -13, 1]]) S.fput(F, 'deadtree' + k, x, z, x, 1.15);
    for (let i = 0; i < 40; i++) { const a = R() * TAU, r = R.range(9, 22); S.put(i % 7 ? (i % 5 ? 'tuft' : 'bush2') : 'rock' + (i % 3), F.x + Math.cos(a) * r, F.z + Math.sin(a) * r, R() * 6, i % 7 ? R.range(1, 1.8) : R.range(0.4, 1)); }
    const door = F.w(dx, sy, sz + 1.5); door[1] = S.H(door[0], door[2]);
    S.place('shrieking_shack', 'The Shrieking Shack', door, { kind: 'landmark', door, inside: F.w(0, 0.6, 0), radius: 22, yaw, center: [F.x, F.z] });
    const node = ctx.nav.getNode('ext:shrieking_shack'); if (node) node.pos = [...door];
    S.perch(F.w(-6.5, 14.5, 0.5), yaw);
    const vp = F.w(-7, 0, 27); vp[1] = Math.max(S.H(vp[0], vp[2]) + 2.2, F.y - 5);
    S.view('shack', vp, F.w(0, 8, 0), 62);
  }

  S.houses = count;
  S.place('hogsmeade', V.name, [sq[0], S.H(sq[0], sq[1]), sq[1]], { kind: 'village', radius: V.radius, center: V.center, houses: count });
  S.api.villageHouses = houses.map((h) => ({ position: [h.F.x, h.F.y, h.F.z], yaw: h.F.yaw, size: [h.r.hw * 2, h.r.hd * 2] }));
  S.view('village', [CX - 270, 62, CZ + 110], [CX - 15, 30, CZ + 5], 50);
  S.view('village_far', [CX - 1150, 14, CZ + 60], [CX - 40, 45, CZ], 18);
  S.view('village_air', [CX - 170, 150, CZ + 210], [CX - 15, 20, CZ], 50);
}

// The Owlery at the top of the West Tower.
import { TAU, clamp, lerp, curve, v3, smoothstep, archFn, opening, shift, corbel, candles, candle, table, WARM } from '../../lib.js';
import { PI, HP, AMBER, MOON, wrap, pol, yawOut, yawIn, tpl, put, coreOf, winOutline, timber, brace, knee, pole, coil, strap, hangLamp, bracketLamp, standLamp, noise2, zAxis, ringY, ease } from './common.js';

const D2R = PI / 180;
const RISE = 3.2, WALL = 17.4 - RISE; // vault springing
const GAP = 0.46;

// ---------------------------------------------------------------- small templates
function featherT(v) {
  return tpl('feather' + v, (g, r) => {
    const L = 0.16 + v * 0.05, W = 0.028 + v * 0.006, n = 5;
    const cols = [[[0.42, 0.3, 0.2], [0.2, 0.14, 0.1]], [[0.85, 0.82, 0.76], [0.7, 0.68, 0.62]], [[0.62, 0.45, 0.26], [0.4, 0.3, 0.22]], [[0.5, 0.48, 0.45], [0.25, 0.24, 0.23]]][v % 4];
    g.m('feather');
    const base = g.vcount;
    for (let i = 0; i <= n; i++) {
      const t = i / n, w = W * Math.sin(Math.min(1, t * 1.15 + 0.08) * PI) * (t < 0.15 ? 0.3 : 1), z = (t - 0.5) * L, bend = Math.sin(t * PI) * 0.012, y = 0.006 + Math.sin(t * PI) * 0.01;
      g.c(i % 2 ? cols[1] : cols[0]);
      g.vertex(bend - w, y - 0.004, z - w * 0.4, 0, 1, 0, 0, t); g.vertex(bend, y + 0.003, z, 0, 1, 0, 0.5, t); g.vertex(bend + w * 0.7, y - 0.004, z - w * 0.3, 0, 1, 0, 1, t);
    }
    for (let i = 0; i < n; i++) { const a = base + i * 3; g.quadIdx(a, a + 3, a + 4, a + 1); g.quadIdx(a + 1, a + 4, a + 5, a + 2); }
    void r;
  });
}
function splatT(v) {
  return tpl('splat' + v, (g, r) => {
    g.m('clock_guano');
    const blob = (cx, cz, rad, n, k) => {
      g.c(k, k, k * 0.97);
      const c = g.vertex(cx, 0.008, cz, 0, 1, 0, cx, cz);
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, rr = rad * (0.6 + r() * 0.7); g.vertex(cx + Math.cos(a) * rr, 0.002, cz + Math.sin(a) * rr, 0, 1, 0, Math.cos(a) * rr, Math.sin(a) * rr); }
      for (let i = 0; i < n; i++) g.tri(c, c + 1 + ((i + 1) % n), c + 1 + i);
    };
    blob(0, 0, 0.05 + v * 0.015, 9, 1);
    for (let i = 0; i < 4; i++) { const a = r() * TAU, d = 0.07 + r() * 0.08; blob(Math.cos(a) * d, Math.sin(a) * d, 0.012 + r() * 0.02, 5, 0.9); }
    g.m('matte').c(0.12, 0.1, 0.08); g.disc(0.005, 0.011, 0, 0.014, 5);
  });
}
function streakT(v) {
  // soft vertical run of droppings on a wall, origin at top, hanging down -Y in XY
  return tpl('streak' + v, (g, r) => {
    g.m('clock_guano');
    const n = 2 + (v % 2);
    for (let i = 0; i < n; i++) {
      const x = (r() - 0.5) * 0.3, L = 0.08 + r() * 0.22, w = 0.015 + r() * 0.025, k = 0.5 + r() * 0.25;
      const b = g.vcount, m = 5;
      let cx = x;
      for (let j = 0; j <= m; j++) {
        const t = j / m, ww = w * (1 - t * 0.75) * (0.7 + r() * 0.6); cx += (r() - 0.5) * 0.015;
        const kk = k * (1 - t * 0.45); g.c(kk, kk, kk * 0.95);
        g.vertex(cx - ww, -L * t, 0, 0, 0, 1, cx - ww, -L * t); g.vertex(cx + ww, -L * t, 0, 0, 0, 1, cx + ww, -L * t);
      }
      for (let j = 0; j < m; j++) { const q = b + j * 2; g.quadIdx(q, q + 2, q + 3, q + 1); }
    }
  });
}
function pelletT(v) {
  return tpl('pellet' + v, (g, r) => {
    for (let i = 0; i < 3 + v; i++) {
      const a = r() * TAU, d = r() * 0.12, s = 0.016 + r() * 0.01;
      g.m('fur').c(0.16 + r() * 0.08, 0.14 + r() * 0.05, 0.12);
      g.in(Math.cos(a) * d, s * 0.7, Math.sin(a) * d, [HP, r() * 6, 0], () => g.lathe([[0, -s * 1.8], [s * 0.8, -s * 1.1], [s, 0], [s * 0.8, s * 1.1], [0, s * 1.8]], { seg: 5, smooth: true }));
    }
    if (v % 2) { // tiny bones
      g.m('bone').c(0.8);
      for (let i = 0; i < 3; i++) g.in((r() - 0.5) * 0.3, 0.006, (r() - 0.5) * 0.3, r() * 6, () => { g.bx(-0.004, -0.004, -0.03, 0.004, 0.004, 0.03, 'y'); g.bx(-0.008, -0.005, 0.028, 0.008, 0.007, 0.038, 'y'); g.bx(-0.008, -0.005, -0.038, 0.008, 0.007, -0.028, 'y'); });
      if (v === 1) { g.ball(0.1, 0.012, 0.05, 0.016, 6, 0.8, 0.8, 1.5); }
    }
  });
}
function tuftT(v) {
  return tpl('tuft' + v, (g, r) => {
    g.m('paint');
    for (let i = 0; i < 14; i++) {
      const a = r() * TAU, d = r() * 0.25, x = Math.cos(a) * d, z = Math.sin(a) * d, b = r() * TAU, L = 0.12 + r() * 0.2, lift = r() * 0.07 * (v ? 1.6 : 0.6);
      const k = 0.2 + r() * 0.2; g.c(k * 1.3, k, k * 0.52);
      const dx = Math.cos(b) * L / 2, dz = Math.sin(b) * L / 2, w = 0.006, nx = -Math.sin(b) * w, nz = Math.cos(b) * w;
      const q = g.vertex(x - dx - nx, 0.005, z - dz - nz, 0, 1, 0, 0, 0);
      g.vertex(x - dx + nx, 0.005, z - dz + nz, 0, 1, 0, 0, 0); g.vertex(x + dx + nx, 0.005 + lift, z + dz + nz, 0, 1, 0, 1, 1); g.vertex(x + dx - nx, 0.005 + lift, z + dz - nz, 0, 1, 0, 1, 1);
      g.quadIdx(q, q + 1, q + 2, q + 3);
      // second winding so it never vanishes
      g.quadIdx(q, q + 3, q + 2, q + 1);
    }
  });
}
function nestT(v) {
  return tpl('nest' + v, (g, r) => {
    g.m('clock_straw_old').c(0.9);
    g.lathe([[0.2, 0], [0.25, 0.05], [0.24, 0.11], [0.19, 0.13], [0.13, 0.07], [0, 0.05]], { seg: 10, smooth: true, rmod: (t, u) => 1 + 0.08 * Math.sin(t * TAU * 5 + u * 3 + v) });
    g.m('bark').c(0.9);
    for (let i = 0; i < 12; i++) { const a = r() * TAU, b = a + 0.9 + r() * 0.6, y = 0.04 + r() * 0.1; g.rod([Math.cos(a) * 0.25, y, Math.sin(a) * 0.25], [Math.cos(b) * 0.26, y + (r() - 0.5) * 0.06, Math.sin(b) * 0.26], 0.008, 0.006, 3, false); }
    g.c(1);
    if (v === 1) { g.m('ceramic').c(0.85, 0.82, 0.75); for (let i = 0; i < 3; i++) g.ball(Math.cos(i * 2.1) * 0.045, 0.09, Math.sin(i * 2.1) * 0.045, 0.032, 7, 1.25); }
    if (v === 2) put(g, featherT(1), 0.05, 0.08, 0.02, 1, 0.8);
  });
}
/** Timber nesting box, back at z=0, floor of the opening at y=0. */
function nestBoxT(v) {
  return tpl('nestbox' + v, (g, r) => {
    const w = 0.62, h = 0.72, d = 0.5;
    g.m('clock_timber_grey');
    g.bb(0, -0.03, d / 2 + 0.04, w + 0.06, 0.06, d + 0.08, 0.01);
    for (const s of [-1, 1]) { g.jit(0.2); g.bb(s * (w / 2 - 0.02), h / 2, d / 2, 0.04, h, d, 0.008); }
    g.c(0.6).ao(0.5); g.vrect(-w / 2, 0, w / 2, h + 0.2, 0.01); g.ao(1).c(1);
    // front with arched mouth
    const pts = shift(opening('round', 0.4, 0.52, 4), 0, 0.1);
    g.m('planks_grey').c(0.85); g.wallHole(-w / 2, w / 2, 0, h, pts, d, { depth: 0.04, aoIn: 0.6, bottom: true });
    g.ao(0.5); g.wallHole(-w / 2, w / 2, 0, h, pts, d - 0.04, { dir: -1 }); g.ao(1);
    g.fill([[-w / 2, h], [w / 2, h], [0, h + 0.24]], d); g.fill([[-w / 2, h], [w / 2, h], [0, h + 0.24]], 0.01);
    g.m('clock_timber_dark').c(1);
    for (const s of [-1, 1]) g.bar([s * (w / 2 + 0.1), h - 0.07, d / 2 + 0.04], [0, h + 0.27, d / 2 + 0.04], 0.04, d + 0.14, 0.008, [0, 0, 1]);
    // landing perch
    g.m('clock_perch'); g.rod([-0.2, 0.04, d + 0.2], [0.2, 0.04, d + 0.2], 0.022, 0.022, 6);
    g.m('clock_timber_dark'); for (const s of [-1, 1]) { g.bar([s * 0.14, -0.02, d], [s * 0.14, 0.02, d + 0.22], 0.03, 0.03, 0); g.bar([s * 0.2, -0.45, 0.02], [s * 0.2, -0.05, d * 0.8], 0.04, 0.04, 0); }
    put(g, nestT(v), 0, 0, d * 0.5, r() * 6, 0.85);
    if (v) put(g, streakT(v % 3), 0, 0.1, d + 0.004, 0, [0.8, 0.35, 1]);
  });
}
function baleT() {
  return tpl('bale', (g) => {
    g.m('clock_straw').soft(0, 0.22, 0, 0.95, 0.44, 0.5, 0.06, 0.02, 1);
    g.m('clock_rope').c(0.7); for (const x of [-0.25, 0.25]) g.bx(x - 0.012, -0.002, -0.262, x + 0.012, 0.452, 0.262, 'y');
    g.c(1); put(g, tuftT(1), 0, 0.43, 0, 0.5, 1.1);
  });
}
function parcelT(v) {
  return tpl('parcel' + v, (g) => {
    const [w, h, d] = [[0.3, 0.18, 0.22], [0.22, 0.12, 0.3], [0.4, 0.1, 0.28]][v % 3];
    g.m('canvas').c(0.95, 0.8, 0.62).bb(0, h / 2, 0, w, h, d, 0.012);
    g.m('clock_rope').c(0.8); g.bx(-0.006, 0, -d / 2 - 0.004, 0.006, h + 0.004, d / 2 + 0.004, 'y'); g.bx(-w / 2 - 0.004, 0, -0.006, w / 2 + 0.004, h + 0.005, 0.006, 'y');
    g.m('parchment').c(1).in(w * 0.22, h + 0.006, d * 0.2, 0.3, () => g.hrect(-0.04, -0.025, 0.04, 0.025, 0));
  });
}
function letterT(v) {
  return tpl('letter' + v, (g) => {
    g.m('parchment').c(1, 0.95, 0.85).bx(-0.08, 0, -0.055, 0.08, 0.008, 0.055, 'y');
    g.m('gloss').c(...[[0.5, 0.04, 0.03], [0.08, 0.25, 0.1], [0.1, 0.12, 0.4]][v % 3]).cyl(0, 0.008, 0, 0.016, 0.014, 0.006, 6);
  });
}

// ---------------------------------------------------------------- builder
function build(R) {
  const rad = R.r, core = coreOf(R), rnd = R.sub('owl');
  const wins = R.windows.map((w) => ({ w, a: Math.atan2(w.z, w.x) })).sort((p, q) => p.a - q.a);
  const nW = wins.length || 12, step = TAU / nW, a0 = wins.length ? wins[0].a : 15 * D2R;
  const sill = wins[0]?.w.sill ?? 3, wTop = wins[0]?.w.top ?? 8;
  const coreA = Math.atan2(core.z, core.x);
  const nearCore = (x, z, m = 0) => core.d(x, z) < m;
  // bays ordered starting from the one nearest the stair
  let k0 = 0; for (let k = 0; k < nW; k++) if (Math.abs(wrap(a0 + k * step - coreA)) < Math.abs(wrap(a0 + k0 * step - coreA))) k0 = k;
  const bayA = (k) => a0 + (k0 + k) * step;          // window centre
  const pierA = (k) => a0 + (k0 + k + 0.5) * step;   // pier between bay k and k+1
  const far = coreA + PI;

  // ---- layout records
  const spots = [], blocks = [], ops = [];
  const op = (fn) => ops.push(fn);
  /** blocking capsule for clearance tests */
  const block = (a, b, r = 0.08) => blocks.push({ a, b, r });
  const segD = (p, a, b) => { const ab = v3.sub(b, a), t = clamp(v3.dot(v3.sub(p, a), ab) / (v3.dot(ab, ab) || 1), 0, 1); return Math.hypot(p[0] - a[0] - ab[0] * t, p[1] - a[1] - ab[1] * t, p[2] - a[2] - ab[2] * t); };
  const beam = (a, b, w, h = w, mat = 'clock_timber_dark', o = {}) => { if (o.block !== false) block(a, b, Math.max(w, h) * 0.5); op((g) => { g.m(mat).jit(0.22, o.tint ?? 1); timber(g, a, b, w, h, o); g.c(1); }); };
  const spot = (p, yaw, pri = 0, own) => spots.push({ p, yaw, pri: pri + rnd() * 1.2, own });

  /** Perch rail from a to b (centre line). face: yaw or fn(p)->yaw. */
  const rail = (a, b, face, o = {}) => {
    const r = o.r || 0.04, L = Math.hypot(b[0] - a[0], b[2] - a[2]), sag = o.sag ?? Math.min(0.03, L * 0.012);
    const at = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * PI) * sag, lerp(a[2], b[2], t)];
    const own = { a, b, r: r + 0.02 }; blocks.push(own);
    const mat = o.mat || (rnd() < 0.6 ? 'clock_perch' : 'clock_timber_grey'), tint = 0.75 + rnd() * 0.25, ph = rnd() * 6;
    op((g) => {
      g.m(mat).c(tint);
      const n = L > 1.5 ? 4 : 2;
      g.tube(curve(n, at), (t) => r * (1.08 - 0.12 * t + 0.08 * Math.sin(t * 8 + ph)), { seg: 6 });
      if (o.caps !== false) for (const [p, q] of [[a, at(0.05)], [b, at(0.95)]]) { const d = v3.norm(v3.sub(p, q)); g.rod(p, v3.mad(p, d, 0.005), r * 1.05, r * 0.6, 6); }
      g.c(1);
    });
    const m = o.margin ?? 0.2, gap = o.gap || GAP, usable = L - 2 * m;
    if (usable < -0.05 || o.none) return;
    const n = Math.max(1, Math.floor(usable / gap + 1e-6) + 1);
    for (let i = 0; i < n; i++) {
      const s = m + usable / 2 + (i - (n - 1) / 2) * gap + (rnd() - 0.5) * 0.04, p = at(s / L);
      p[1] += r;
      let yaw = typeof face === 'function' ? face(p) : face;
      if (o.both && rnd() < 0.5) yaw += PI;
      spot(p, yaw + (rnd() - 0.5) * 0.35, o.pri || 0, own);
    }
  };
  const inward = (p) => Math.atan2(-p[0], -p[2]);
  const outward = (p) => Math.atan2(p[0], p[2]);

  // ================================================================ wall posts & ring beams
  const PR = rad - 0.16; // post radius
  const yRing1 = wTop + 0.75, yRing2 = WALL - 0.35;
  for (let k = 0; k < nW; k++) {
    const a = pierA(k), p = pol(a, PR), over = nearCore(p[0], p[2], 0.5);
    const y0 = over ? sill + 0.2 : 0;
    beam([p[0], y0, p[2]], [p[0], WALL - 0.1, p[2]], 0.24, 0.26, 'clock_timber_dark', { up: [Math.cos(a), 0, Math.sin(a)] });
    if (!over) R.post(p[0], p[2], 0.18, 3, { shadow: 0.3 });
    op((g) => g.in(p[0], 0, p[2], yawIn(a), () => {
      g.m('trim');
      if (over) g.in(0, 0, -0.16, 0, () => corbel(g, 0, y0, 0.4, 0.55, 0.36));
      else { g.blk(0, 0, 0, 0.42, 0.4, 0.42, 0.03, { skip: 'y' }); g.blk(0, 0.4, 0, 0.34, 0.08, 0.34, 0.02); }
      for (const y of [yRing1 - 0.4, yRing2 - 0.4, sill - 0.3]) if (y > y0 + 0.3) strap(g, 0, y, 0, 0.25, 0.27, 0.09);
    }));
  }
  // polygonal ring beams
  for (const [y, w] of [[yRing1, 0.26], [yRing2, 0.3]]) for (let k = 0; k < nW; k++) {
    const A = pol(pierA(k), PR - 0.05, y), B = pol(pierA(k + 1), PR - 0.05, y);
    beam(A, B, 0.22, w, 'clock_timber_dark');
  }
  // stone string course above the windows
  op((g) => {
    g.m('trim');
    g.lathe([[rad + 0.02, wTop + 0.25], [rad - 0.1, wTop + 0.3], [rad - 0.14, wTop + 0.38], [rad - 0.14, wTop + 0.46], [rad + 0.02, wTop + 0.52]], { seg: 72 });
  });

  // ================================================================ pier perches in the window band
  for (let k = 0; k < nW; k++) {
    const a = pierA(k), c = Math.cos(a), s = Math.sin(a);
    const L = (u, y, d) => [c * (rad - d) - s * u, y, s * (rad - d) + c * u]; // u tangential, d inward
    const base = L(0, 0, 1.0), over = nearCore(base[0], base[2], 0.6);
    const kind = k % 3; // 0 ladder, 1 mixed with boxes, 2 staggered
    let y = (over ? 3.7 : 3.25) + rnd() * 0.35, i = 0;
    while (y < wTop - 0.2) {
      if (kind === 1 && i % 2 === 1 && y < wTop - 0.8) {
        // pair of nesting boxes flanking the post
        for (const u of [-0.5, 0.5]) {
          const p = L(u, y - 0.1, 0.12), v = (k + i + (u > 0 ? 1 : 0)) % 3;
          op((g) => put(g, nestBoxT(v), p[0], p[1], p[2], yawIn(a)));
          block(L(u, y + 0.3, 0.4), L(u, y + 0.5, 0.4), 0.38);
          spot(L(u, y - 0.1 + 0.062, 0.12 + 0.7), yawIn(a) + (rnd() - 0.5) * 0.3, 0.6);
        }
        beam(L(-0.85, y - 0.2, 0.3), L(0.85, y - 0.2, 0.3), 0.1, 0.1, 'clock_timber_dark', { block: false });
        y += 1.55; i++; continue;
      }
      const reach = kind === 2 ? (i % 2 ? 1.25 : 0.85) : 0.95 + rnd() * 0.25;
      const half = 0.66 + rnd() * 0.12;
      const off = kind === 2 ? (i % 2 ? 0.12 : -0.12) : 0, tilt = (rnd() - 0.5) * 0.08;
      // arm and strut
      beam(L(0, y - 0.1, 0.2), L(0, y - 0.1, reach + 0.12), 0.1, 0.12, 'clock_timber', { block: false });
      beam(L(0, y - 0.62, 0.25), L(0, y - 0.12, reach * 0.72), 0.06, 0.07, 'clock_timber', { block: false });
      block(L(0, y - 0.1, 0.2), L(0, y - 0.1, reach), 0.06);
      rail(L(off - half, y + tilt, reach), L(off + half, y - tilt, reach), yawIn(a), { pri: y < 5 ? 0.7 : 0.5, margin: 0.16, r: 0.045 });

      y += 1.12 + rnd() * 0.18; i++;
    }
  }

  // ================================================================ upper galleries
  // Each bay between piers gets a chord rail carried on radial arms.
  const tiers = [{ y: yRing1 + 0.55, r: 6.75 }, { y: yRing1 + 1.8, r: 6.15 }, { y: yRing1 + 3.05, r: 6.8 }, { y: yRing1 + 4.25, r: 6.3 }];
  const tieK = (k) => k % 2 === 0; // piers carrying tie beams
  const yTie = yRing1 + 2.55;
  tiers.forEach((T, ti) => {
    for (let k = 0; k < nW; k++) {
      const aa = pierA(k), ab = pierA(k + 1), am = (aa + ab) / 2;
      const mode = (k + ti * 2) % 4;
      const y = T.y + ((k % 2) ? 0.22 : 0) + (rnd() - 0.5) * 0.1;
      // arms from both piers
      const inset = 0.35 / T.r;
      if (mode === 3) {
        // nesting boxes hung on the wall in this bay
        for (const u of [-0.75, 0.75]) {
          const a = am + u / rad, p = pol(a, rad - 0.1, y - 0.25), v = (k + ti) % 3;
          op((g) => put(g, nestBoxT(v), p[0], p[1], p[2], yawIn(a)));
          const q = pol(a, rad - 0.4, y + 0.1); block(q, [q[0], q[1] + 0.3, q[2]], 0.4);
          spot(pol(a, rad - 0.1 - 0.7, y - 0.25 + 0.062), yawIn(a), 0.2);
        }
        continue;
      }
      const A = pol(aa + inset, T.r, y), B = pol(ab - inset, T.r, y + (rnd() - 0.5) * 0.06);
      for (const [P, a] of [[A, aa], [B, ab]]) {
        const W0 = pol(a, PR, P[1] - 0.09), E = v3.lerp(W0, [P[0], P[1] - 0.09, P[2]], 1.12);
        beam(W0, E, 0.09, 0.12, 'clock_timber', { block: false }); block(W0, E, 0.07);
        const S0 = pol(a, PR, P[1] - 0.85), S1 = v3.lerp(W0, E, 0.7);
        beam(S0, S1, 0.07, 0.08, 'clock_timber', { block: false }); block(S0, S1, 0.05);
      }
      rail(A, B, inward, { pri: 0.5 - ti * 0.08, margin: 0.3, r: 0.045 });
    }
  });

  // ================================================================ central crown: tie beams, king post, hanging roost
  const hubR = 1.5;
  for (let k = 0; k < nW; k++) {
    if (!tieK(k)) continue;
    const a = pierA(k), A = pol(a, PR, yTie), B = pol(a, hubR, yTie);
    beam(A, B, 0.24, 0.32, 'clock_timber_dark');
    // long curved brace from the post
    const S0 = pol(a, PR - 0.05, yTie - 2.6), S1 = pol(a, PR - 2.3, yTie - 0.14);
    const ctrl = pol(a, PR - 0.2, yTie - 0.3), path = curve(7, (t) => { const s = 1 - t; return [0, 1, 2].map((i) => s * s * S0[i] + 2 * s * t * ctrl[i] + t * t * S1[i]); });
    for (let i = 0; i < 7; i += 2) block(path[i], path[Math.min(7, i + 2)], 0.12);
    op((g) => { g.m('clock_timber_dark').jit(0.2); brace(g, path, 0.18, 0.22, [-Math.sin(a), 0, Math.cos(a)]); g.c(1); g.in(...pol(a, PR - 1.2, yTie), yawIn(a), () => { g.m('clock_iron').bb(0, 0, 0, 0.28, 0.36, 0.1, 0.01); }); });
    // owls on the tie beam
    const own = blocks[blocks.length - 5];
    for (let r = 2.1; r < 4.3; r += GAP) {
      if (Math.abs(r - 3.3) < 0.3) continue;
      const p = pol(a, r + (rnd() - 0.5) * 0.05, yTie + 0.16);
      spot(p, yawOut(a) + (rnd() < 0.5 ? HP : -HP) + (rnd() - 0.5) * 0.4, 0.9, own);
    }
    // hex hub
    beam(pol(a, hubR, yTie), pol(a + 2 * step, hubR, yTie), 0.2, 0.28, 'clock_timber_dark');
    beam(pol(a, hubR, yTie), [0, yTie, 0], 0.16, 0.2, 'clock_timber_dark');
  }
  // rafters under the vault
  for (let k = 0; k < nW; k++) {
    const a = pierA(k) + step / 2;
    const path = curve(8, (t) => { const r = lerp(rad - 0.2, 0.5, t), x = Math.cos(a) * r, z = Math.sin(a) * r; return [x, R.ceilAt(x, z) - 0.28, z]; });
    op((g) => { g.m('clock_timber').jit(0.25); brace(g, path, 0.16, 0.22, [-Math.sin(a), 0, Math.cos(a)]); g.c(1); });
  }
  // collar ring high in the vault with a last row of perches
  const yCol = WALL + 0.55, rCol = 4.6;
  for (let k = 0; k < nW; k += 2) {
    const a = pierA(k), b = pierA(k + 2);
    const A = pol(a, rCol, yCol), B = pol(b, rCol, yCol);
    beam(pol(a, rCol, yTie), [A[0], R.ceilAt(A[0], A[2]) - 0.1, A[2]], 0.16, 0.16);
    rail(v3.lerp(A, B, 0.06), v3.lerp(A, B, 0.94), inward, { r: 0.045, pri: 0.1, margin: 0.35, mat: 'clock_timber_grey' });
  }

  // king post
  const yK = wTop + 0.2;
  block([0, yK - 0.5, 0], [0, 17.4, 0], 0.2);
  op((g) => {
    g.m('clock_timber_dark');
    g.lathe([[0, yK - 0.55], [0.1, yK - 0.45], [0.2, yK - 0.25], [0.12, yK - 0.1], [0.2, yK], [0.2, 17.3]], { seg: 8, flat: true });
    for (const y of [yK + 0.1, yTie - 0.3, yTie + 0.3]) { g.m('clock_iron').cyl(0, y, 0, 0.215, 0.215, 0.1, 8, 0); }
    g.m('clock_timber_dark');
    for (let k = 0; k < nW; k += 2) { const a = pierA(k); knee(g, [Math.cos(a) * 0.15, yTie - 1.3, Math.sin(a) * 0.15], pol(a, 1.4, yTie - 0.1), 0.1, 0.12); }
  });
  // two hexagonal hanging roost rings
  const crowns = [{ y: yK + 0.25, r: 2.5, n: 6, ph: 0 }, { y: yK + 1.45, r: 1.75, n: 6, ph: PI / 6 }];
  for (const C of crowns) {
    for (let i = 0; i < C.n; i++) {
      const a = C.ph + (i / C.n) * TAU, b = a + TAU / C.n, A = pol(a, C.r, C.y), B = pol(b, C.r, C.y);
      beam([0, C.y - 0.08, 0], pol(a, C.r + 0.12, C.y - 0.08), 0.07, 0.09, 'clock_timber', { block: false });
      block([0, C.y - 0.08, 0], A, 0.06);
      rail(A, B, outward, { pri: 1.1, margin: 0.3, caps: false });
      if (C.ph === 0) { const P0 = pol(a, C.r * 0.45, C.y - 0.08), P1 = [0, C.y - 0.5, 0]; op((g) => { g.m('clock_timber'); timber(g, P1, P0, 0.05); }); }
    }
  }

  // suspended mid-level roost: hexagonal galleries hung from the tie beams, filling the middle air
  {
    const hr = 4.6, levels = [5.2, 6.5, 7.8], head = yTie - 2.3;
    for (let k = 0; k < nW; k += 2) {
      const a = pierA(k), b = pierA(k + 2), j = k / 2;
      const lo = levels[0] - 0.2;
      beam(pol(a, hr, lo), pol(a, hr, yTie - 0.1), 0.15, 0.15, 'clock_timber_dark');
      op((g) => {
        const p = pol(a, hr);
        g.in(p[0], 0, p[2], yawIn(a), () => { g.m('clock_iron'); g.bb(0, yTie - 0.1, 0, 0.19, 0.6, 0.28, 0.01); for (const y of [head, levels[1] - 0.2]) g.bb(0, y, 0, 0.18, 0.07, 0.18, 0.01); });
        g.m('clock_timber_dark').lathe([[0, lo - 0.32], [0.11, lo - 0.16], [0.07, lo - 0.05], [0.09, lo]], { x: p[0], z: p[2], seg: 6 });
      });
      beam(pol(a, hr, yTie - 1.5), pol(a, hr - 1.0, yTie - 0.12), 0.09, 0.11, 'clock_timber');
      beam(pol(a, hr, head), pol(b, hr, head), 0.13, 0.17, 'clock_timber_dark');
      const H0 = pol(a, hr, head), H1 = pol(b, hr, head);
      for (const [P, Q] of [[H0, H1], [H1, H0]]) { const E = v3.lerp(P, Q, 0.2); beam([P[0], head + 1.0, P[2]], [E[0], head + 0.05, E[2]], 0.08, 0.09, 'clock_timber'); }
      levels.forEach((y0, li) => {
        const y = y0 + (j % 2 ? 0.55 : 0) + (rnd() - 0.5) * 0.1;
        const A = pol(a, hr, y), B = pol(b, hr, y);
        if (li === 0 && nearCore((A[0] + B[0]) / 2, (A[2] + B[2]) / 2, 1.2)) return;
        if ((j + li) % 4 === 3) return; // leave breathing gaps
        rail(A, B, li === 1 ? outward : inward, { r: 0.05, pri: 0.7, margin: 0.45, caps: false, sag: 0.04 });
      });
    }
  }

  // ================================================================ lower wall: niches and furniture per bay
  const plan = ['none', 'none', 'bales', 'trough', 'niches', 'desk', 'call', 'trough2', 'niches', 'basin', 'store', 'broom'];
  const wallAt = (a, inset, fn) => { const f = R.ring(a, inset); return R.at(f.x, 0, f.z, f.yaw, fn); };
  const chord = (w) => rad - Math.sqrt(rad * rad - (w / 2) ** 2);

  /** Dovecote of stone niches built against the wall. */
  const dovecote = (a, w, rows, cols, y0, o = {}) => {
    const d = 0.5, ch = 0.95, cw = w / cols, H = y0 + rows * ch;
    const inset = chord(w) - 0.02;
    wallAt(a, inset, () => {
      if (y0 < 2) R.solid(0, d / 2, w, d, H, 0);
      const cells = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) cells.push({ x: -w / 2 + (i + 0.5) * cw, y: y0 + j * ch + 0.1, v: (i + j * 2 + (o.seed || 0)) % 3, s: rnd() });
      for (let j = 0; j < rows; j++) {
        const y = y0 + j * ch + 0.06;
        rail(R.P(-w / 2 + 0.1, y, d + 0.24), R.P(w / 2 - 0.1, y, d + 0.24), R.Y(0), { pri: o.pri ?? 0.8, margin: 0.25, gap: 0.46, r: 0.03, sag: 0 });
      }
      if (y0 < 2) R.occupy(0, d + 0.15, w, 0.3, 0);
      const f = { ...R.fr };
      op((g) => g.in(f.x, 0, f.z, f.yaw, () => {
        const mat = o.mat || 'stone_grey';
        g.m('trim').c(0.7);
        if (y0 > 0.05 && !o.hung) g.bmm(-w / 2 - 0.04, 0, -0.3, w / 2 + 0.04, y0, d + 0.04, 0.03, { skip: 'y' });
        for (const c of cells) {
          const pts = shift(opening('round', cw - 0.2, ch - 0.2, 5), c.x, c.y);
          g.m(mat).jit(0.15, 0.85); g.wallHole(c.x - cw / 2, c.x + cw / 2, c.y - 0.1, c.y - 0.1 + ch, pts, d, { depth: d - 0.08, aoIn: 0.45, bottom: true });
          g.m('rubble').c(0.8).ao(0.45); g.fill(pts, 0.08); g.ao(1);
          g.m('trim').c(0.7); g.archMould(pts, 'archivoltS', 0.06, 0.035, d);
          g.c(1); put(g, nestT(c.v), c.x, c.y, d - 0.22, c.s * 6, 0.95);
          if (c.s > 0.7) put(g, streakT(c.v), c.x + (c.s - 0.85) * 0.5, c.y - 0.01, d + 0.006, 0, [0.9, 0.7, 1]);
        }
        g.m(mat).c(0.9);
        for (const s of [-1, 1]) g.face([s * w / 2, y0, -0.3], [s * w / 2, y0, d], [s * w / 2, H, d], [s * w / 2, H, -0.3], [s, 0, 0]);
        g.m('clock_iron');
        for (let j = 0; j < rows; j++) for (const x of [-w / 2 + 0.2, 0, w / 2 - 0.2]) { const y = y0 + j * ch + 0.06; g.bar([x, y - 0.03, d - 0.02], [x, y - 0.03, d + 0.27], 0.025, 0.025, 0); g.bar([x, y - 0.2, d], [x, y - 0.04, d + 0.2], 0.02, 0.02, 0); }
        g.m('trim').c(0.75); g.bmm(-w / 2 - 0.08, H, -0.3, w / 2 + 0.08, H + 0.12, d + 0.1, 0.025);
        if (o.hung) { g.hrect(-w / 2, -0.3, w / 2, d, y0, false); for (let i = 0; i <= cols; i += Math.max(1, cols - 1) ) corbel(g, clamp(-w / 2 + i * cw, -w / 2 + 0.2, w / 2 - 0.2), y0, 0.25, 0.4, 0.4); }
        g.c(1);
      }));
    });
  };

  const trough = (a, len = 2.0) => wallAt(a, 0.25, () => {
    const z = 0.55, w = len, d = 0.62, h = 0.62;
    R.solid(0, z, w, d, h, 0);
    R.geo((g) => {
      g.m('trim').c(0.85);
      for (const s of [-1, 1]) { g.blk(s * w * 0.32, 0, z, 0.3, 0.22, d * 0.8, 0.03, { skip: 'y' }); }
      g.m('stone_grey').c(1);
      g.bmm(-w / 2, 0.2, z - d / 2, w / 2, 0.3, z + d / 2, 0.02);
      for (const s of [-1, 1]) { g.bmm(-w / 2, 0.28, z + s * (d / 2 - 0.05) - 0.05, w / 2, h, z + s * (d / 2 - 0.05) + 0.05, 0.025); g.bmm(s * (w / 2 - 0.05) - 0.05, 0.28, z - d / 2 + 0.02, s * (w / 2 - 0.05) + 0.05, h - 0.005, z + d / 2 - 0.02, 0.02); }
      g.m('rock_dark').hrect(-w / 2 + 0.1, z - d / 2 + 0.1, w / 2 - 0.1, z + d / 2 - 0.1, 0.32);
      g.m('water').hrect(-w / 2 + 0.09, z - d / 2 + 0.09, w / 2 - 0.09, z + d / 2 - 0.09, h - 0.08);
      // spout from the wall
      g.m('trim').bb(0, 1.25, -0.1, 0.5, 0.6, 0.4, 0.04); g.ball(0, 1.25, 0.12, 0.16, 10, 1.1, 1.1, 0.7);
      g.m('clock_bronze_dark').rod([0, 1.18, 0.1], [0, 1.12, 0.42], 0.035, 0.03, 8);
      g.m('glass_tint').c(0.6, 0.75, 0.85, 0.6).tube([[0, 1.12, 0.42], [0, 1.08, 0.48], [0, 0.95, 0.52], [0, h - 0.08, 0.54]], 0.012, { seg: 5 }); g.c(1);
      // perch over the back of the trough
      g.m('clock_timber'); for (const s of [-1, 1]) timber(g, [s * (w / 2 - 0.05), h, z - 0.2], [s * (w / 2 - 0.05), h + 0.42, z - 0.2], 0.06);
      put(g, featherT(1), 0.3, h - 0.08, z + 0.05, 0.7); put(g, featherT(0), -0.5, h - 0.08, z - 0.05, 2.1, 0.8);
      put(g, splatT(1), w / 2 - 0.3, h, z + d / 2 - 0.05, 0, 0.7);
      R.fx.stain(0, 0.06, z + 0.6, 1.1, 0.35);
    });
    const A = R.P(-w / 2, h + 0.44, z - 0.2), B = R.P(w / 2, h + 0.44, z - 0.2);
    rail(A, B, R.Y(0), { pri: 1.6, margin: 0.3, gap: 0.48 });
    R.prop('bucket', w / 2 + 0.35, 0, z + 0.1, 0.4);
  });

  const basin = (a) => wallAt(a, 0.3, () => {
    const z = 1.0;
    R.post(0, z, 0.75, 0.8);
    R.geo((g) => {
      g.m('trim').c(0.9);
      g.lathe([[0.5, 0], [0.5, 0.12], [0.36, 0.18], [0.24, 0.3], [0.22, 0.5], [0.4, 0.6], [0.72, 0.7], [0.8, 0.8], [0.78, 0.86], [0.68, 0.86], [0.6, 0.74], [0.2, 0.68], [0, 0.68]], { z, seg: 20, ao: (t) => (t > 0.75 ? 0.6 : 1) });
      g.lathe([[0.1, 0.68], [0.07, 0.9], [0.1, 1.0], [0.3, 1.1], [0.32, 1.15], [0.26, 1.15], [0, 1.08]], { z, seg: 14 });
      g.lathe([[0.05, 1.08], [0.04, 1.3], [0.07, 1.36], [0, 1.45]], { z, seg: 8 });
      g.c(1).m('water').disc(0, 0.82, z, 0.68, 20); g.disc(0, 1.13, z, 0.27, 12);
      put(g, featherT(2), 0.35, 0.82, z + 0.2, 1.2); put(g, splatT(0), -0.73, 0.86, z, 0, 0.6);
    });
    for (const t of [-0.9, 0.2, 1.3]) { const p = R.P(Math.sin(t) * 0.73, 0.86, z + Math.cos(t) * 0.73); spot(p, R.Y(t), 1.5, 'basin'); }
  });

  const desk = (a) => wallAt(a, 0.2, () => {
    // keeper's sorting desk with pigeonholes
    R.solid(0, 0.5, 2.3, 0.9, 0.9, 0);
    R.geo((g) => {
      table(g, 0, 0.55, 2.3, 0.85, 0.86, { mat: 'clock_timber', trestle: true });
      // pigeonhole hutch
      g.m('clock_timber_dark'); const x0 = -1.1, x1 = 1.1, y0 = 0.86, hh = 1.25, d = 0.36;
      g.ao(0.6).vrect(x0, y0, x1, y0 + hh, 0.03); g.ao(1);
      for (let i = 0; i <= 6; i++) g.bb(x0 + (i * 2.2) / 6, y0 + hh / 2, d / 2, 0.03, hh, d, 0.006);
      for (let j = 1; j <= 4; j++) g.bb(0, y0 + (j * hh) / 4, d / 2, 2.24, 0.03, d, 0.006);
      g.bmm(x0 - 0.08, y0 + hh, 0, x1 + 0.08, y0 + hh + 0.08, d + 0.08, 0.015);
      g.prism([[-1.1, y0 + hh + 0.08], [1.1, y0 + hh + 0.08], [0, y0 + hh + 0.45]], d - 0.06, d);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
        const cx = x0 + ((i + 0.5) * 2.2) / 6, cy = y0 + (j * hh) / 4 + 0.015, q = g.R();
        if (q < 0.45) for (let n = 0; n < 2 + q * 8; n++) put(g, letterT((i + n) % 3), cx + (g.R() - 0.5) * 0.06, cy + n * 0.012, 0.2, (g.R() - 0.5) * 0.5);
        else if (q < 0.7) { g.m('parchment').jit(0.2); for (let n = 0; n < 3; n++) g.rod([cx - 0.08 + n * 0.07, cy + 0.03 + (n === 1 ? 0.05 : 0), 0.08], [cx - 0.08 + n * 0.07, cy + 0.03 + (n === 1 ? 0.05 : 0), 0.33], 0.028, 0.028, 6); g.c(1); }
        else if (q < 0.85) put(g, parcelT(1), cx, cy, 0.2, 0, 0.8);
        g.m('clock_brass_old').vrect(cx - 0.05, cy + 0.27, cx + 0.05, cy + 0.3, d + 0.002);
      }
      put(g, parcelT(0), -0.75, 0.86, 0.65, 0.3); put(g, parcelT(2), -0.72, 1.04, 0.65, -0.2, 0.8);
      for (let i = 0; i < 6; i++) put(g, letterT(i), -0.2 + g.R() * 0.7, 0.862 + i * 0.004, 0.6 + g.R() * 0.25, g.R() * 6);
      // gauntlet
      g.m('leather_brown').in(0.55, 0.88, 0.8, 0.6, () => { g.soft(0, 0, 0, 0.1, 0.04, 0.16, 0.018, 0, 1); g.in(0, 0, -0.08, [-HP, 0, 0], () => g.cyl(0, 0, 0, 0.05, 0.07, 0.16, 8, 0), [1, 1, 0.6]); });
      put(g, parcelT(0), 1.5, 0, 0.5, 0.5, 1.4); put(g, parcelT(1), 1.5, 0.25, 0.5, 1.2, 1.2);
    });
    R.prop('inkwell', 0.45, 0.86, 0.5, 0.3); R.prop('book_open', 0.1, 0.865, 0.72, 0.15);
    R.prop('scroll', -0.35, 0.86, 0.8, 0.8);
    candles(R, 0.85, 0.86, 0.55, { light: 5, r: 7, min: 0.8 });
    R.movable('tome', -0.3, 0.86, 0.55, 0.2, { tint: [0.35, 0.2, 0.08] });
    R.breakable('jar', 0.2, 0.86, 0.48, 0, { tint: [0.5, 0.35, 0.15] });
    R.movable('stool', 0.3, 0, 1.45, 0.5);
    R.seat(-0.5, 1.5, PI, 'stand');
  });

  const bales = (a) => wallAt(a, 0.2, () => {
    R.solid(0, 0.65, 2.2, 1.1, 0.9, 0);
    R.geo((g) => {
      const B = baleT();
      put(g, B, -0.55, 0, 0.4, 0.05); put(g, B, 0.5, 0, 0.42, -0.08); put(g, B, -0.1, 0.44, 0.42, 0.12); put(g, B, 0.35, 0, 1.0, 0.25);
      // pitchfork
      g.m('wood_raw').rod([-1.3, 0.3, 0.9], [-1.15, 1.7, 0.15], 0.018, 0.018, 6);
      g.m('clock_iron'); for (const x of [-0.08, 0, 0.08]) g.rod([-1.3 + x, 0.32, 0.9], [-1.32 + x, 0.02, 1.05], 0.007, 0.004, 4); g.rod([-1.39, 0.32, 0.9], [-1.21, 0.32, 0.9], 0.01, 0.01, 4);
    });
    R.prop('sack', 1.45, 0, 0.5, 0.4); R.prop('sack', 1.5, 0, 1.0, 2, { s: 0.85 });
  });

  const store = (a) => wallAt(a, 0.2, () => {
    R.solid(0, 0.45, 2.4, 0.8, 1.0, 0);
    R.prop('crate', -0.75, 0, 0.5, 0.1, { solid: false }); R.prop('barrel', 0.85, 0, 0.5, 0, { solid: false });
    R.prop('cage', -0.75, 0.8, 0.5, 0.3, { s: 1.2 });
    R.geo((g) => {
      // feed bin
      g.m('clock_timber'); g.blk(0.05, 0, 0.45, 0.7, 0.7, 0.6, 0.02, { skip: 'y' });
      g.in(0.05, 0.74, 0.45, [0.25, 0, 0], () => { g.m('clock_timber_dark').bb(0, 0, 0, 0.76, 0.05, 0.68, 0.01); g.m('clock_iron'); for (const x of [-0.25, 0.25]) g.bb(x, 0.03, 0, 0.04, 0.01, 0.6, 0); });
      // shelf with jars and treat tins
      g.m('clock_timber').bb(0, 1.75, 0.15, 2.2, 0.05, 0.36, 0.01);
      for (const x of [-0.9, 0.9]) g.bar([x, 1.4, 0], [x, 1.73, 0.28], 0.05);
      // hanging jesses and hoods
      g.bb(0, 2.35, 0.02, 1.6, 0.1, 0.05, 0.01);
      for (let i = 0; i < 6; i++) { const x = -0.65 + i * 0.26; g.m('clock_iron').rod([x, 2.35, 0.03], [x, 2.38, 0.12], 0.01, 0.01, 4); g.m(i % 2 ? 'leather_brown' : 'leather_red'); if (i % 3 === 0) g.lathe([[0.05, 0], [0.055, 0.05], [0.03, 0.1], [0.01, 0.16], [0, 0.17]], { x, y: 2.2, z: 0.1, seg: 8 }); else for (const s of [-0.015, 0.015]) g.bx(x + s - 0.006, 2.0 + (i % 2) * 0.08, 0.1, x + s + 0.006, 2.37, 0.106); }
    });
    R.breakable('jar', -0.6, 1.775, 0.17, 0, { tint: [0.45, 0.3, 0.15] }); R.breakable('bottle', -0.3, 1.775, 0.15, 0, { tint: [0.2, 0.35, 0.2] });
    R.prop('jar', 0.1, 1.775, 0.16, 1, { tint: [0.5, 0.4, 0.25] }); R.prop('bowl', 0.5, 1.775, 0.17);
    R.breakable('urn', 1.65, 0, 0.6, 0, { s: 0.9 });
    R.movable('book', 0.85, 0.95, 0.5, 1, { tint: [0.16, 0.1, 0.08] });
  });

  // interactive: keeper's call stand with a little bell
  const callStand = (a) => {
    const p = pol(a, 4.3), yaw = yawIn(a);
    R.at(p[0], 0, p[2], yaw, () => {
      R.post(0, 0, 0.3, 1.6);
      R.geo((g) => {
        g.m('clock_timber_dark');
        for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => { timber(g, [0, 0.05, 0], [0, 0.05, 0.45], 0.1, 0.1); timber(g, [0, 0.5, 0.03], [0, 0.08, 0.35], 0.06); });
        g.lathe([[0.08, 0], [0.08, 0.6], [0.05, 0.7], [0.07, 0.8], [0.045, 0.9], [0.045, 1.4], [0.07, 1.45], [0, 1.47]], { seg: 8 });
        g.m('clock_perch').rod([-0.45, 1.5, 0], [0.45, 1.5, 0], 0.035, 0.035, 8);
        g.m('leather_brown').rod([-0.2, 1.5, 0], [0.2, 1.5, 0], 0.04, 0.04, 8);
        g.m('clock_brass_old'); for (const s of [-1, 1]) g.ball(s * 0.47, 1.5, 0, 0.045, 8);
        // treat bowl and gallows for the bell
        g.lathe([[0, 1.0], [0.05, 1.0], [0.13, 1.08], [0.12, 1.09], [0, 1.03]], { x: 0.16, seg: 12 });
        g.m('food').c(0.5, 0.3, 0.2); for (let i = 0; i < 6; i++) g.ball(0.16 + Math.cos(i) * 0.05, 1.07, Math.sin(i * 2) * 0.05, 0.02, 5);
        g.c(1).m('clock_iron').tube([[0, 1.1, 0], [-0.1, 1.25, 0.05], [-0.3, 1.3, 0.1], [-0.32, 1.26, 0.1]], 0.012, { seg: 5 });
      });
      const st = R.state('call', { t: -99, now: 0 });
      const wp = R.W3(0, 1.54, 0), wyaw = R.Y(0) + R.S.yaw;
      R.mover(-0.32, 1.26, 0.1, 0, (g) => {
        g.m('clock_brass').lathe([[0.06, -0.14], [0.065, -0.13], [0.045, -0.09], [0.035, -0.03], [0, -0.01]], { seg: 12, smooth: true });
        g.m('wool_red').rod([0, -0.1, 0], [0, -0.4, 0], 0.006, 0.006, 4); g.ball(0, -0.42, 0, 0.02, 6, 1.5);
      }, (t) => { st.now = t; const e = t - st.t; return { rz: e < 4 ? Math.sin(e * 14) * 0.5 * Math.exp(-e * 1.2) : 0 }; }, {
        id: 'call', state: st, prompt: '召唤猫头鹰 Call an owl', useY: -0.2, r: 0.5,
        use: (m, c, W) => {
          st.t = st.now; const ctx = W.ctx; if (!ctx) return;
          ctx.events.emit('audio:play', { name: 'magic_chime', position: wp, volume: 0.4 });
          ctx.events.emit('audio:play', { name: 'owl', position: wp, volume: 0.7 });
          ctx.events.emit('owl:summon', { position: wp, yaw: wyaw, land: true, duration: 25 });
          ctx.particles?.emit({ position: wp, count: 14, radius: 0.3, speed: 0.8, velocity: [0, 0.4, 0], life: 3, size: 0.03, color: [0.8, 0.75, 0.65], additive: false, gravity: 0.3, drag: 2, turbulence: 1, shape: 'leaf' });
        },
      });
      R.seat(0.2, 1.1, PI, 'stand');
    });
  };

  for (let k = 0; k < nW; k++) {
    const a = bayA(k), what = plan[k % plan.length];
    const q = pol(a, rad - 1.0); if (nearCore(q[0], q[2], 1.2)) continue;
    if (what === 'niches') dovecote(a, 2.7, 2, 3, 0.4, { seed: k, pri: 0.5 });
    else if (what === 'trough') trough(a);
    else if (what === 'trough2') trough(a, 1.6);
    else if (what === 'basin') basin(a);
    else if (what === 'desk') desk(a);
    else if (what === 'bales') bales(a);
    else if (what === 'store') store(a);
    else if (what === 'call') { dovecote(a, 2.7, 2, 3, 0.4, { seed: k, pri: 0.6 }); callStand(a); }
    else if (what === 'broom') wallAt(a, 0.1, () => { R.prop('broom', 0.3, 0, 0.35, 0, { rot: [-0.22, 0, 0] }); R.prop('bucket', -0.3, 0, 0.4, 1); R.prop('basket', -0.9, 0, 0.45, 0); });
  }


  // inner suspended gallery between the crown and the wall galleries
  {
    const y = yTie + 1.35, r = 3.3;
    for (let k = 0; k < nW; k += 2) {
      const a = pierA(k), b = pierA(k + 2), A = pol(a, r, y), B = pol(b, r, y);
      beam(pol(a, r, yTie + 0.1), pol(a, r, y + 0.15), 0.12, 0.12, 'clock_timber_dark');
      rail(v3.lerp(A, B, 0.04), v3.lerp(A, B, 0.96), inward, { r: 0.045, pri: 0.6, margin: 0.35, both: true });
    }
  }
  // ================================================================ lights
  // great lantern under the king post
  hangLamp(R, 0, yK - 2.6, 0, yK - 0.5, { s: 2.4, i: 30, r: 13, chain: true, min: 0.7, halo: 0.6, hi: 0.22 });
  block([0, yK - 2.7, 0], [0, yK, 0], 0.4);
  // lanterns on brackets at a few piers
  for (const k of [3, 6, 9]) {
    const a = pierA(k), p = pol(a, PR - 0.13);
    bracketLamp(R, p[0], 1.75, p[2], yawIn(a), { i: 14, r: 9, min: 0.7, reach: 0.6 });
    const q = pol(a, PR - 0.7, 2.0); block(q, [q[0], 2.5, q[2]], 0.3);
  }
  // lanterns hung from tie beams to lift the upper roosts
  for (const k of [2, 6, 10]) { const p = pol(pierA(k), 3.2, yTie - 0.16); hangLamp(R, p[0], yTie - 1.9, p[2], p[1], { s: 1.7, i: 16, r: 10, min: 0.6, hi: 0.22 }); block([p[0], yTie - 2, p[2]], p, 0.3); }
  // high fill so the vault reads
  R.light(0, WALL + 0.5, 0, { i: 10, r: 10, color: [1, 0.7, 0.45], flicker: 0.03, min: 0.6, size: 1, vol: 0.1 });
  // daylight and moonlight through windows
  for (let k = 0; k < nW; k += 3) {
    const a = bayA(k + 1), p = pol(a, rad - 1.8, sill + 2.6);
    R.light(p[0], p[1], p[2], { mode: 'day', i: 12, r: 10, size: 1.5, flicker: 0, vol: 0.1 });
    R.light(p[0], p[1] + 1, p[2], { mode: 'night', i: 10, r: 10, size: 1.5, flicker: 0, color: MOON, vol: 0.2 });
  }

  // ================================================================ choose anchors
  const clear = (s) => {
    const [x, y, z] = s.p, fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
    if (y < 3.2 && nearCore(x, z, 0.8)) return false;
    if (y + 0.8 > R.ceilAt(x, z) - 0.1) return false;
    const probes = [[x, y + 0.3, z, 0.16], [x, y + 0.6, z, 0.14]];
    for (const d of [0.35, 0.65, 1.0]) probes.push([x + fx * d, y + 0.25, z + fz * d, 0.18]);
    for (let i = 0; i < probes.length; i++) {
      const [px, py, pz, pr] = probes[i];
      if (Math.hypot(px, pz) > rad - 0.25 && !(s.own === 'niche' && i < 2)) return false;
      if (py > R.ceilAt(px, pz) - 0.3) return false;
      for (const b of blocks) {
        if (b === s.own) continue;
        if (Math.min(b.a[1], b.b[1]) - b.r > py + pr || Math.max(b.a[1], b.b[1]) + b.r < py - pr) continue;
        if (segD([px, py, pz], b.a, b.b) < b.r + pr) return false;
      }
    }
    return true;
  };
  spots.sort((p, q) => q.pri - p.pri);
  const chosen = [];
  for (const s of spots) {
    if (chosen.length >= 330) break;
    if (chosen.some((c) => Math.abs(c.p[1] - s.p[1]) < 0.6 && Math.hypot(c.p[0] - s.p[0], c.p[2] - s.p[2]) < 0.4)) continue;
    if (!clear(s)) continue;
    chosen.push(s);
  }
  R.cell.roostStats = { candidates: spots.length, chosen: chosen.length };
  chosen.forEach((s, i) => {
    let yaw = wrap(s.yaw); if (Math.abs(yaw + R.S.yaw) < 0.01) yaw += 0.02; // consumers treat 0 as unset
    s.yaw = yaw;
    R.anchor('interiors.roost_' + i, s.p[0], s.p[1], s.p[2], ['perch', 'roost'], yaw);
  });
  if (!R.W.ctx?.hasModule('characters-creatures') && !R.W.ctx?.services.get('owls') && !R.W.ctx?.services.get('creatures')) {
    const tints = [[0.55, 0.4, 0.28], [0.95, 0.93, 0.88], [0.75, 0.58, 0.38], [0.45, 0.4, 0.36], [0.6, 0.45, 0.3]];
    const orr = R.sub('owls');
    for (let i = 3; i < Math.min(chosen.length, 300); i += 14) { const s = chosen[i]; R.prop('owl', s.p[0], s.p[1] - 0.01, s.p[2], s.yaw, { tint: orr.pick(tints), s: 0.85 + orr() * 0.4 }); }
  }

  // ================================================================ geometry
  R.geo((g, r) => {
    for (const f of ops) f(g);
    g.c(1);

    // ---- straw floor
    const pathD = (x, z) => { const t = clamp(((x - core.mx) * -core.mx + (z - core.mz) * -core.mz) / (core.mx ** 2 + core.mz ** 2), 0, 1.3); return Math.hypot(x - core.mx * (1 - t), z - core.mz * (1 - t)); };
    const strawH = (x, z) => {
      const rr = Math.hypot(x, z), n = noise2(x * 0.7 + 10, z * 0.7) * 0.65 + noise2(x * 2.3, z * 2.3 + 5) * 0.35;
      let h = 0.02 + n * 0.08 + smoothstep(rad - 2.2, rad - 0.2, rr) * 0.12 * (0.5 + n);
      h -= (1 - smoothstep(0.2, 1.8, pathD(x, z) + (n - 0.5) * 1.2)) * 0.07;
      h -= (1 - smoothstep(0.1, 1.0, core.d(x, z))) * 0.15;
      return h;
    };
    const N = 64, ext = rad;
    g.m('clock_straw');
    const base = g.vcount, hs = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      let x = lerp(-ext, ext, i / N), z = lerp(-ext, ext, j / N); const rr = Math.hypot(x, z);
      if (rr > ext) { x *= ext / rr; z *= ext / rr; }
      const h = strawH(x, z); hs.push(h);
      const e = 0.15, nx = strawH(x - e, z) - strawH(x + e, z), nz = strawH(x, z - e) - strawH(x, z + e);
      const dirt = noise2(x * 0.45 + 40, z * 0.45) * 0.7 + noise2(x * 1.7, z * 1.7 + 9) * 0.3, k = 0.5 + 0.5 * dirt;
      g.c(k, k * (0.9 + 0.1 * dirt), k * (0.85 + 0.1 * (1 - dirt)));
      g.vertex(x, Math.max(h, -0.03), z, nx, 2 * e, nz, x, z);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i, b = a + 1, c = a + N + 2, d = a + N + 1;
      if (Math.max(hs[a], hs[b], hs[c], hs[d]) < 0) continue;
      g.quadIdx(base + a, base + d, base + c, base + b);
    }
    g.c(1);
    const fy = (x, z) => Math.max(0, strawH(x, z));
    const ok = (x, z) => Math.hypot(x, z) < rad - 0.3 && core.d(x, z) > 0.4;
    const d = R.d;
    for (let i = 0; i < 260; i++) { const a = r() * TAU, rr = Math.sqrt(r()) * rad, x = Math.cos(a) * rr, z = Math.sin(a) * rr; if (ok(x, z)) put(d, tuftT(i % 2), x, fy(x, z) - 0.005, z, r() * 6, 0.8 + r() * 0.8); }
    // droppings and pellets gather under the perches
    for (let i = 0; i < chosen.length; i++) {
      const s = chosen[i], back = -0.15 - r() * 0.3, x = s.p[0] + Math.sin(s.yaw) * back + (r() - 0.5) * 0.5, z = s.p[2] + Math.cos(s.yaw) * back + (r() - 0.5) * 0.5;
      if (!ok(x, z)) continue;
      if (r() < 0.45) { const k = 0.6 + r() * 0.35; put(d, splatT(i % 4), x, fy(x, z) + 0.004, z, r() * 6, 0.6 + r() * 0.9, [k, k, k * 0.95]); }
      if (r() < 0.3) { const px = s.p[0] + (r() - 0.5) * 0.8, pz = s.p[2] + (r() - 0.5) * 0.8; if (ok(px, pz)) put(d, pelletT(i % 4), px, fy(px, pz), pz, r() * 6, 1.2); }
      if (i % 9 === 0) R.fx.stain(x, fy(x, z) + 0.01, z, 0.6 + r() * 0.8, 0.3);
    }
    for (let i = 0; i < 150; i++) { const a = r() * TAU, rr = Math.sqrt(r()) * (rad - 0.4), x = Math.cos(a) * rr, z = Math.sin(a) * rr; if (ok(x, z)) put(d, featherT(i % 4), x, fy(x, z) + 0.006, z, [(r() - 0.5) * 0.2, r() * 6, 0], 0.6 + r() * 0.8); }

    // ---- window dressings: alighting boards, streaks, worn sills
    for (const { w } of wins) {
      const o = winOutline(R, w), cd = Math.sqrt(rad * rad - (o.w / 2) ** 2), a = Math.atan2(w.z, w.x);
      g.in(Math.cos(a) * cd, 0, Math.sin(a) * cd, yawIn(a), () => {
        g.m('clock_timber_grey').jit(0.2);
        g.bmm(-o.w / 2 - 0.1, w.sill - 0.06, -0.3, o.w / 2 + 0.1, w.sill + 0.005, 0.32, 0.015);
        g.m('clock_timber_dark'); for (const s of [-0.6, 0.6]) timber(g, [s, w.sill - 0.5, -0.02], [s, w.sill - 0.06, 0.26], 0.07);
        g.c(1);
        put(g, streakT(1), (g.R() - 0.5), w.sill - 0.1, 0.012, 0, [1.4, 1.3, 1], [0.7, 0.7, 0.68]);
        put(g, splatT(2), (g.R() - 0.5) * 1.2, w.sill + 0.006, 0.1, g.R() * 6, 1.3);
        if (g.R() < 0.6) put(g, featherT((g.R() * 4) | 0), (g.R() - 0.5), w.sill + 0.01, 0.05, g.R() * 6);
        // heavy voussoir surround
        g.m('trim').c(0.72); g.archMould(shift(o.pts, 0, w.sill), 'archivolt', 0.3, 0.14, -0.02); g.c(1);
      });
      R.fx.in(Math.cos(a) * cd, 0, Math.sin(a) * cd, yawIn(a), () => R.fx.wallStain(0, w.sill - 1.0, 0.02, 2.0, 2.0, 0.35));
    }
    // guano runs down the walls beneath the roosts
    for (let i = 0; i < 30; i++) { const a = r() * TAU, y = yRing1 + 0.5 + r() * 4.5; const p = pol(a, rad - 0.03, y); put(d, streakT(i % 3), p[0], p[1], p[2], yawIn(a), [1.6 + r(), 1.2 + r(), 1], [0.65, 0.65, 0.63]); }
    for (let i = 0; i < 16; i++) { const a = pierA(i % nW) + (r() - 0.5) * 0.12, p = pol(a, rad - 0.03, sill + 1 + r() * 4.5); put(d, streakT(i % 3), p[0], p[1], p[2], yawIn(a), [1.3, 1.4, 1], [0.7, 0.7, 0.68]); }

    // cobwebs in the upper frame
    for (let k = 0; k < nW; k += 2) { const a = pierA(k), p = pol(a, PR - 0.15, yTie - 0.16); R.fx.web(p, [-Math.cos(a), 0, -Math.sin(a)], [0, -1, 0], 1.1, 0.7); }
    // drifting cold air
    R.fx.mist(-1.5, 0.3, -1.5, 9, 9, [0.6, 0.68, 0.8], 0.04);
  });

  // a few drifting feathers and dust
  R.emit(-1, 7, -1, { rate: 1.2, box: [4, 4, 4], velocity: [0.3, -0.35, 0.2], speed: 0.2, life: 12, size: 0.035, color: [0.75, 0.7, 0.62], alpha: 0.9, alphaEnd: 0.6, additive: 0.15, gravity: 0.02, drag: 1, turbulence: 0.6, shape: 'leaf', fadeIn: 1 });
  R.emit(0, 5, 0, { rate: 6, box: [5, 3.5, 5], velocity: [0.15, 0.02, 0.1], speed: 0.08, life: 8, size: 0.012, color: [1, 0.9, 0.75], alpha: 0.5, intensity: 0.6, turbulence: 0.3, shape: 'glow', fadeIn: 2 });

  // ---- views
  const V = (a, r, y) => pol(a, r, y);
  R.view(V(coreA + 0.5, 2.0, 1.8), V(far + 0.3, 6, 5.6), 80);
  R.view(V(far + 1.9, 5.2, 1.7), V(far - 0.5, 5, 4.5), 80);
  R.view(V(far + 1.75, 3.3, 4.6), V(far - 0.6, 4, 8.5), 80);
  R.node(...(([x, , z]) => [x, z])(pol(far, 1.2)));
  void WARM; void AMBER; void candle; void standLamp; void coil; void pole; void zAxis; void ease; void archFn;
}

export default {
  style: { wall: 'rubble', trim: 'trim', floor: 'flags', ceil: 'vault', ceiling: 'dome', rise: RISE, pointed: 0.5, ribs: 12, tint: [0.78, 0.78, 0.8], ceilTint: [0.7, 0.7, 0.74], cornice: true, plinth: true, reveal: 'stone_grey', shaftK: 0.3 },
  look: { min: 0.55, bounce: [0.06, 0.042, 0.03], day: 0.36, base: [0.01, 0.013, 0.02], grime: 0.9, damp: 0.15, haze: 0.001, topFall: 0.6 },
  dust: 0.35,
  reroute: true, fixtures: false, build,
};

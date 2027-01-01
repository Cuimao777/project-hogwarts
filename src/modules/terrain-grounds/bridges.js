// Old masonry arch bridges fitted to the actual banks at each crossing.
import { Geo, TAU, add, sub, mul, mad, cross, norm, lerp, clamp, smoothstep, noise2, rng } from './geo.js';
import { lantern, ivy, rock } from './props.js';

/** Solve a deck profile and arch layout for a bridge. */
export function solveBridge(S, br) {
  const ax = br.from[0], az = br.from[2], bx = br.to[0], bz = br.to[2];
  const span = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / span, uz = (bz - az) / span;
  const mx = (ax + bx) / 2, mz = (az + bz) / 2, yaw = Math.atan2(-uz, ux);
  const F = S.frame(mx, mz, yaw, 0); F.tag = 'grounds:bridge:' + br.id;
  const hw = br.width / 2, water = br.waterY ?? Math.min(br.from[1], br.to[1]) - 5;
  const E = Math.ceil(span / 2 + 40);
  const G = new Map();
  const gnd = (x) => { const k = Math.round(x * 2) / 2; let v = G.get(k); if (v === undefined) { v = (F.g(k, 0) * 2 + F.g(k, -hw) + F.g(k, hw)) / 4; G.set(k, v); } return v; };
  const gmin = (x) => Math.min(F.g(x, -hw), F.g(x, 0), F.g(x, hw));
  // centre of the channel
  let c = 0, lo = Infinity; for (let x = -span / 2; x <= span / 2; x += 0.5) { const v = gnd(x) + Math.abs(x) * 0.02; if (v < lo) { lo = v; c = x; } }
  const bed = gnd(c);
  // walk outward to where each bank tops out
  const bank = (dir) => {
    for (let d = 3; d < span / 2 + 6; d += 0.5) {
      const x = c + dir * d, h = gnd(x), ahead = gnd(x + dir * 5);
      if (h > water + 1.2 && (ahead - h < 1.0 || h > br.from[1] - 0.5)) return x;
    }
    return c + (dir * span) / 2;
  };
  let xa = bank(-1), xb = bank(1);
  const ha = gnd(xa), hb = gnd(xb);
  const depth = Math.min(ha, hb) - water;
  const crown = Math.max(water + clamp(2.8 + br.width * 0.25, 3.4, 4.8), Math.min(br.from[1], (ha + hb) / 2 + 1.0));
  const maxGrade = br.width > 5 ? 0.13 : 0.24;
  const fit = (x, dir) => { let e = x + dir * 3; for (let k = 0; k < 14; k++) { const run = Math.abs(e - c); if ((crown - gnd(e)) / run <= maxGrade) break; if (gnd(e + dir) < gnd(e) - 0.02) break; e += dir; } return e; };
  xa = fit(xa, -1); xb = fit(xb, 1);
  const ya = gnd(xa), yb = gnd(xb);
  const line = (x) => lerp(ya, yb, (x - xa) / (xb - xa));
  const runMin = Math.min(c - xa, xb - c);
  const H = clamp(crown - line(c), Math.min(0.6, runMin * 0.05), runMin * 0.3);
  const raw = (x) => { const t = x < c ? (x - xa) / (c - xa) : (xb - x) / (xb - c); const k = clamp(t, 0, 1); return line(x) + H * lerp(k, k * k * (3 - 2 * k), 0.6); };

  const N = Math.ceil(xb - xa), prof = [];
  for (let i = 0; i <= N; i++) { const x = lerp(xa, xb, i / N); prof.push(Math.max(raw(x), gnd(x) + 0.05)); }
  for (let it = 0; it < 6; it++) for (let i = 1; i < N; i++) prof[i] = Math.max((prof[i - 1] + prof[i] * 2 + prof[i + 1]) / 4, gnd(lerp(xa, xb, i / N)) + 0.02);
  prof[0] = ya - 0.05; prof[N] = yb - 0.05;
  const deck = (x) => { const f = clamp((x - xa) / (xb - xa), 0, 1) * N, i = Math.min(N - 1, Math.floor(f)); return lerp(prof[i], prof[i + 1], f - i); };

  // opening: region where there is room under the deck
  const room = (x) => deck(x) - gnd(x);
  let oa = c, ob = c; const need = Math.min(br.arches > 1 ? 1.6 : 2.2, room(c) * 0.45);
  while (oa > xa + 2 && room(oa - 0.5) > need) oa -= 0.5;
  while (ob < xb - 2 && room(ob + 0.5) > need) ob += 0.5;
  const arches = [];
  let n = br.arches || 1;
  const ring = clamp(br.width * 0.12, 0.55, 0.95);
  const open = ob - oa;
  if (n === 1 && open > 34) n = 3;
  const mk = (x0, x1, maxRise) => {
    const s = x1 - x0, mid = (x0 + x1) / 2; let top = Infinity; for (let k = 0; k <= 8; k++) { const x = lerp(x0, x1, k / 8); top = Math.min(top, deck(x) - ring - 0.45 + Math.abs(k / 8 - 0.5) * s * 0.5); }
    top = Math.min(top, deck(mid) - ring - 0.5);
    const floor = Math.max(Math.min(gnd(x0), gnd(x1), gnd(mid)), water - 1.5);
    let rise = Math.min(s / 2, maxRise ?? 1e9, top - Math.max(floor, water - 0.5));
    rise = Math.max(rise, Math.min(s * 0.22, top - floor - 0.3));
    return { x0, x1, mid, s, rise, spring: top - rise, top };
  };
  if (n === 1) {
    // widest sensible single arch centred on the channel, limited by available height
    const avail = deck(c) - ring - 0.5 - water;
    let half = Math.min(Math.min(c - oa, ob - c) + 1.5, Math.max(avail / 0.6, 4.5), 13);
    half = Math.max(half, 4);
    let cc = clamp(c, oa + half * 0.6, ob - half * 0.6); if (open < half * 2) cc = (oa + ob) / 2, half = Math.min(half, open / 2 + 1.5);
    arches.push(mk(cc - half, cc + half));
  } else {
    let total = Math.max(open + 3, n * 8); const pier = clamp(total / n * 0.2, 1.8, 3.5);
    const wts = Array.from({ length: n }, (_, i) => 1 - 0.28 * Math.abs(i - (n - 1) / 2) / Math.max(1, (n - 1) / 2));
    const unit = (total - pier * (n - 1)) / wts.reduce((a, b) => a + b, 0);
    let x = clamp(c, oa + total / 2 - 2, Math.max(oa + total / 2 - 2, ob - total / 2 + 2)) - total / 2;
    x = Math.max(x, xa + 3);
    for (let i = 0; i < n; i++) { const s = unit * wts[i]; arches.push(mk(x, x + s)); x += s + pier; }
  }
  return { F, xa, xb, c, deck, gnd, gmin, arches, ring, hw, water, bed, yaw };
}

export const archY = (A, x) => { const u = clamp((x - A.mid) / (A.s / 2), -1, 1); return A.spring + A.rise * Math.sqrt(Math.max(0, 1 - u * u)); };

/** Masonry body of an arched bridge in local space (x along, deck(x), bottom(x)). Shared with the viaduct. */
export function archBody(g, o) {
  const { xa, xb, deck, arches, hw, ring } = o;
  const bot = o.bottom, seg = g.lo ? 6 : g.hi ? (o.seg || 18) : 10, stepX = g.lo ? 8 : g.hi ? 1.5 : 4;
  const W = o.zAt || (() => 0); // lateral offset of centreline (for curved viaducts)
  const map = o.map || ((x, y, z) => [x, y, z]);
  const quad = (p, q, r, s, uv, n) => g.quv(map(...p), map(...q), map(...r), map(...s), uv, o.nmap ? o.nmap(p[0], n) : n);
  const face = (x0, x1, b0, b1, t0, t1, sd, z = hw) => {
    if (t0 - b0 < 1e-3 && t1 - b1 < 1e-3) return;
    if (sd > 0) quad([x0, b0, z], [x1, b1, z], [x1, t1, z], [x0, t0, z], [x0, b0, x1, b1, x1, t1, x0, t0], [0, 0, 1]);
    else quad([x1, b1, -z], [x0, b0, -z], [x0, t0, -z], [x1, t1, -z], [-x1, b1, -x0, b0, -x0, t0, -x1, t1], [0, 0, -1]);
  };
  g.m(o.mat || 'rubble_old'); g.c(o.tint ?? 1);
  // solid stretches and spandrels
  const solid = (x0, x1) => { if (x1 - x0 < 0.01) return; const n = Math.max(1, Math.ceil((x1 - x0) / stepX)); for (let i = 0; i < n; i++) { const a = lerp(x0, x1, i / n), b = lerp(x0, x1, (i + 1) / n); for (const sd of [1, -1]) { if (!g.lo && o.dampY !== undefined) { const m0 = clamp(o.dampY, bot(a), deck(a)), m1 = clamp(o.dampY, bot(b), deck(b)); g.c(0.62, 0.66, 0.58); face(a, b, bot(a), bot(b), m0, m1, sd); g.c(o.tint ?? 1); face(a, b, m0, m1, deck(a), deck(b), sd); } else face(a, b, bot(a), bot(b), deck(a), deck(b), sd); } } };
  let x = xa;
  const astep = (A, i) => { const t = i / seg; return A.mid - Math.cos(t * Math.PI) * A.s / 2; };
  for (const A of arches) {
    solid(x, A.x0); x = A.x1;
    for (let i = 0; i < seg; i++) { const a = astep(A, i), b = astep(A, i + 1); for (const sd of [1, -1]) face(a, b, archY(A, a), archY(A, b), Math.max(deck(a), archY(A, a)), Math.max(deck(b), archY(A, b)), sd); }
    // intrados
    g.ao(0.55); const m0 = g.mat; if (o.soffit) g.m(o.soffit);
    let acc = 0;
    const b0 = bot(A.x0), b1 = bot(A.x1);
    if (A.spring > b0) quad([A.x0, b0, hw], [A.x0, b0, -hw], [A.x0, A.spring, -hw], [A.x0, A.spring, hw], [-hw, b0, hw, b0, hw, A.spring, -hw, A.spring], [1, 0, 0]);
    if (A.spring > b1) quad([A.x1, b1, -hw], [A.x1, b1, hw], [A.x1, A.spring, hw], [A.x1, A.spring, -hw], [-hw, b1, hw, b1, hw, A.spring, -hw, A.spring], [-1, 0, 0]);
    for (let i = 0; i < seg; i++) {
      const a = astep(A, i), b = astep(A, i + 1), ya = archY(A, a), yb = archY(A, b), l = Math.hypot(b - a, yb - ya);
      const n = [(yb - ya) / l, -(b - a) / l, 0];
      g.ao(0.45 + 0.25 * Math.abs(i / seg - 0.5) * 2);
      quad([a, ya, hw], [a, ya, -hw], [b, yb, -hw], [b, yb, hw], [acc, -hw, acc, hw, acc + l, hw, acc + l, -hw], n);
      acc += l;
    }
    g.ao(1); g.mat = m0;
  }
  solid(x, xb);

  // voussoirs
  if (!g.lo) for (const A of arches) {
    const per = Math.PI * (A.s / 2 + A.rise) / 2, n = g.hi ? (Math.max(9, Math.round(per / (o.vsize || 0.55))) | 1) : seg;
    const P = (t, e) => { const a = Math.PI * (1 - t), ca = Math.cos(a), sa = Math.sin(a); const px = ca * A.s / 2, py = sa * A.rise; let nx = ca / (A.s / 2), ny = sa / A.rise; const l = Math.hypot(nx, ny); return [A.mid + px + (nx / l) * e, A.spring + py + (ny / l) * e]; };
    g.m(o.ringMat || 'trim');
    for (const sd of [1, -1]) for (let i = 0; i < n; i++) {
      const key = i === n >> 1 && o.key !== false, gap = g.hi ? 0.012 / per : 0;
      const t0 = i / n + gap, t1 = (i + 1) / n - gap, e = ring * (key ? 1.25 : g.hi && i % 2 ? 0.85 : 1) , pr = (key ? 0.14 : 0.07) * (o.proud ?? 1);
      const i0 = P(t0, -0.02), i1 = P(t1, -0.02), o1 = P(t1, e), o0 = P(t0, e), z0 = sd * (hw - 0.3), z1 = sd * (hw + pr);
      g.jit(0.12, o.ringTint ?? 0.85);
      const Q = (p, z) => map(p[0], p[1], z);
      const cen = map(A.mid, A.spring, 0), out = o.nmap ? o.nmap(A.mid, [0, 0, sd]) : [0, 0, sd];
      g.qo(Q(i0, z1), Q(i1, z1), Q(o1, z1), Q(o0, z1), out);
      if (g.hi) {
        const mid = Q([(i0[0] + o1[0]) / 2, (i0[1] + o1[1]) / 2], sd * hw);
        const sideF = (p, q) => { const A0 = Q(p, z0), m = Q([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], sd * hw); g.qo(A0, Q(q, z0), Q(q, z1), Q(p, z1), sub(m, mid)); };
        sideF(i1, o1); sideF(o1, o0); sideF(o0, i0); sideF(i0, i1);
      }
    }
    g.c(1);
  }
}

export default function buildBridges(S, ctx) {
  const list = [];
  for (const br of S.plan.bridges) {
    if (!br.ground || !br.from || !br.to) continue;
    const B = solveBridge(S, br), { F, xa, xb, deck, gnd, arches, hw, water } = B;
    const R = rng(br.id);
    const big = br.width >= 7, small = br.width < 4.5;
    const par = small ? 0.4 : 0.5, ph = small ? 0.85 : 1.05, ow = hw + par; // outer half width
    const bottom = (x) => Math.min(B.gmin(x), gnd(x)) - 2.5;
    const flareAt = (x) => { const d = Math.min(x - xa, xb - x); return d < 6 ? (1 - d / 6) ** 2 * (small ? 0.8 : 1.6) : 0; };
    const map = (x, y, z) => [x, y, z + Math.sign(z) * flareAt(x) * Math.min(1, Math.abs(z) / hw)];
    const stone = big ? 'ashlar_big' : 'rubble_old';
    const lamps = [];
    S.build('bridge_' + br.id, F, (g) => {
      g.R = rng(br.id);
      archBody(g, { xa, xb, deck, arches, hw: ow, ring: B.ring * (big ? 1.1 : 1.2), bottom, map, mat: stone, soffit: 'rubble_dark', ringMat: big ? 'trim' : 'trim_dark', ringTint: big ? 0.8 : 1, dampY: water + 1.2, seg: 20 });
      const n = Math.ceil((xb - xa) / (g.lo ? 8 : g.hi ? 1.5 : 4)), X = (i) => lerp(xa, xb, i / n);
      // deck
      g.m(small ? 'flags' : 'cobble'); g.c(0.9);
      g.surf(n, g.hi ? 4 : 1, (u, v) => { const x = lerp(xa, xb, u), z = lerp(hw, -hw, v); return map(x, deck(x) + 0.06 * Math.sin(v * Math.PI), z); }, { uv: (u, v, p) => [p[0], -p[2]] });
      // parapets
      for (const sd of [1, -1]) {
        const zi = sd * hw, zo = sd * ow;
        g.m(stone); g.c(0.95);
        for (let i = 0; i < n; i++) {
          const a = X(i), b = X(i + 1), ya = deck(a), yb = deck(b);
          g.qo(map(a, ya - 0.05, zi), map(b, yb - 0.05, zi), map(b, yb + ph, zi), map(a, ya + ph, zi), [0, 0, -sd]);
          g.qo(map(a, ya, zo), map(b, yb, zo), map(b, yb + ph, zo), map(a, ya + ph, zo), [0, 0, sd]);
        }
        const path = []; for (let i = 0; i <= n; i++) path.push(map(X(i), deck(X(i)) + ph, sd * (hw + par / 2)));
        g.m(big ? 'trim' : 'trim_dark'); g.c(0.85);
        const cw = par / 2 + 0.06;
        if (g.hi && !big) { // individual coping stones
          for (let x = xa; x < xb - 0.2;) { const l = Math.min(g.R.range(0.6, 1.1), xb - x), p = map(x + 0.01, deck(x) + ph + 0.07, sd * (hw + par / 2)), q = map(x + l - 0.01, deck(x + l) + ph + 0.07 + g.R.range(-0.015, 0.015), sd * (hw + par / 2)); g.jit(0.12, 0.9); g.beam(p, q, cw * 2, 0.18, { ch: 0.04 }); x += l; }
        } else g.sweep(path, g.lo ? [[cw, 0], [cw, 0.15], [-cw, 0.15], [-cw, 0]] : [[cw, -0.02], [cw, 0.1], [cw * 0.5, 0.2], [-cw * 0.5, 0.2], [-cw, 0.1], [-cw, -0.02]]);
        // string course
        if (!g.lo) { g.m('trim_dark'); g.c(0.9); const sp = []; for (let i = 0; i <= n; i++) sp.push(map(X(i), deck(X(i)) - 0.25, zo)); g.sweep(sp, sd > 0 ? [[0.12, -0.12], [0.12, 0.08], [0, 0.16]] : [[0, 0.16], [-0.12, 0.08], [-0.12, -0.12]]); }
        // end piers
        for (const [x, dir] of [[xa, 1], [xb, -1]]) {
          const p = map(x + dir * 0.4, deck(x + dir * 0.4), sd * (hw + par / 2 + 0.1)), s = par / 2 + 0.25;
          g.m(stone); g.c(0.95); g.b(p[0] - s, p[1] - 2.5, p[2] - s, p[0] + s, p[1] + ph + 0.35, p[2] + s, { ch: 0.04, skip: 'y' });
          g.m('trim'); g.c(0.8); g.b(p[0] - s - 0.08, p[1] + ph + 0.35, p[2] - s - 0.08, p[0] + s + 0.08, p[1] + ph + 0.55, p[2] + s + 0.08, 0.04);
          if (!small) { g.push(); g.translate(p[0], p[1] + ph + 0.55, p[2]); g.rev([[s * 0.9, 0], [s * 0.5, 0.25], [0.12, 0.3]], 4, { flat: true, ph: Math.PI / 4 }); if (big) g.ball(0, 0.55, 0, 0.3, 12); else g.rev([[0.3, 0.2], [0, 0.9]], 4, { flat: true, ph: Math.PI / 4 }); g.pop(); }
        }
      }
      // cutwaters and pilasters between arches; refuges above
      for (let i = 0; i < arches.length - 1; i++) {
        const x0 = arches[i].x1, x1 = arches[i + 1].x0, xm = (x0 + x1) / 2, pw = (x1 - x0) / 2, yb = bottom(xm), yt = Math.max(arches[i].spring, arches[i + 1].spring) + 0.5;
        for (const sd of [1, -1]) {
          g.m(stone); g.c(0.85);
          const pr = Math.min(2.2, pw * 1.5);
          g.prism([[x0, sd * ow], [x1, sd * ow], [xm, sd * (ow + pr)]], yb, yt, { top: false });
          g.m('trim_dark'); const apex = [xm, yt + pr * 0.9, sd * ow];
          g.t3([x0, yt, sd * ow], [xm, yt, sd * (ow + pr)], apex, [-1, 1, sd]); g.t3([x1, yt, sd * ow], [xm, yt, sd * (ow + pr)], apex, [1, 1, sd]);
          g.m(stone); g.c(0.95); g.b(xm - pw * 0.6, yt, sd * ow - 0.1 * sd, xm + pw * 0.6, deck(xm) + ph + 0.1, sd * (ow + 0.45), { ch: 0.04 });
          g.m('trim'); g.c(0.8); g.b(xm - pw * 0.6 - 0.08, deck(xm) + ph + 0.1, sd * (ow - 0.1), xm + pw * 0.6 + 0.08, deck(xm) + ph + 0.3, sd * (ow + 0.53), 0.04);
        }
      }
      // abutment buttresses on tall single spans
      if (arches.length === 1 && deck(B.c) - water > 7) for (const x of [arches[0].x0 - 1.2, arches[0].x1 + 1.2]) for (const sd of [1, -1]) {
        g.m(stone); g.c(0.9); const yb = bottom(x), yt = deck(x) - 0.4;
        g.b(x - 0.9, yb, sd * (ow - 0.1), x + 0.9, lerp(yb, yt, 0.6), sd * (ow + 1.1), { ch: 0.05 });
        g.b(x - 0.7, lerp(yb, yt, 0.6), sd * (ow - 0.1), x + 0.7, yt, sd * (ow + 0.5), { ch: 0.05 });
        g.qo([x - 0.9, lerp(yb, yt, 0.6), sd * (ow + 1.1)], [x + 0.9, lerp(yb, yt, 0.6), sd * (ow + 1.1)], [x + 0.7, lerp(yb, yt, 0.6) + 0.8, sd * (ow + 0.5)], [x - 0.7, lerp(yb, yt, 0.6) + 0.8, sd * (ow + 0.5)], [0, 1, sd]);
      }
      // lanterns
      if (!small) {
        const xs = arches.length > 1 ? arches.slice(1).map((A, i) => (A.x0 + arches[i].x1) / 2) : [arches[0].mid];
        xs.forEach((x, i) => { for (const sd of arches.length > 1 ? [i % 2 ? 1 : -1] : [1, -1]) {
          const z = sd * (hw + par / 2), y = deck(x) + ph + 0.15;
          g.m('trim'); g.c(0.8); g.b(x - 0.4, deck(x) - 0.3, z - 0.4, x + 0.4, y + 0.3, z + 0.4, 0.04);
          g.m('iron'); g.c(1); g.rev([[0.14, 0], [0.08, 0.3], [0.05, 1.8], [0.1, 1.9], [0.04, 2.0]], g.seg(8, 4), { x, y: y + 0.3, z });
          const lp = lantern(g, x, y + 2.3, z, 1.4, S.lampGroup, { ring: false });
          if (g.first) lamps.push(lp);
        } });
      }
      // ivy and moss-side growth
      if (!g.lo) for (const sd of [1, -1]) {
        const k = small ? 2 : 3;
        for (let i = 0; i < k; i++) {
          const left = (i + (sd > 0 ? 1 : 0)) % 2 === 0, A = left ? arches[0] : arches[arches.length - 1];
          const x = left ? lerp(xa + 7, A.x0, g.R.range(0.5, 1.05)) : lerp(A.x1, xb - 7, g.R.range(-0.05, 0.5));
          if (x < xa + 6 || x > xb - 6) continue;
          const y0 = Math.max(gnd(x), water) - 0.3, hgt = Math.min(deck(x) + ph - y0, g.R.range(3, 9));
          if (hgt < 1.5) continue;
          g.push(); g.transform([x, 0, sd * ow], sd > 0 ? 0 : Math.PI); ivy(g, 0, y0, g.R.range(3, 6), hgt, { mat: i === 2 ? 'creeper' : 'ivy' }); g.pop();
        }
      }
      // boulders at the abutments
      if (!g.lo) for (let i = 0; i < 10; i++) {
        const A = i % 2 ? arches[0] : arches[arches.length - 1], x = (i % 2 ? A.x0 + g.R.range(-1, 3) : A.x1 - g.R.range(-1, 3)), z = (i % 4 < 2 ? 1 : -1) * (ow + g.R.range(0.5, 4));
        rock(g, x, F.g(x, z) - 0.2, z, g.R.range(0.6, 1.6));
      }
    }, { lods: [140, 600, 4000], ground: false });
    for (const l of lamps) S.light(F.w(...l), { i: 22, r: 16, glow: 1.3 });

    // collision
    const nC = Math.ceil((xb - xa) / 3);
    for (let i = 0; i < nC; i++) {
      const a = lerp(xa, xb, i / nC), b = lerp(xa, xb, (i + 1) / nC), ya = deck(a), yb = deck(b);
      if (Math.abs(ya - yb) < 0.03) F.solid(a - 0.05, Math.min(ya, yb) - 1, -hw, b + 0.05, (ya + yb) / 2 + 0.03, hw);
      else F.ramp([a, ya + 0.03, 0], [b, yb + 0.03, 0], hw * 2);
      for (const sd of [1, -1]) { const p = map(a, 0, sd * (hw + par / 2)), q = map(b, 0, sd * (hw + par / 2)); F.wall(p[0], p[2], q[0], q[2], Math.min(ya, yb) - 1, Math.max(ya, yb) + ph + 0.15, par); }
    }
    let x = xa; const pierCol = (x0, x1) => { if (x1 - x0 > 0.3) F.solid(x0, Math.min(bottom(x0), bottom(x1)), -ow, x1, Math.min(deck(x0), deck(x1)) - 0.6, ow); };
    for (const A of arches) { pierCol(x, A.x0); x = A.x1; }
    pierCol(x, xb);

    // lift nav points onto the deck
    const nav = ctx.nav, onDeck = (p) => { const [lx, lz] = F.l(p[0], p[2]); return lx > xa && lx < xb && Math.abs(lz) < hw + 3 ? deck(lx) : null; };
    for (const nd of nav.nodes.values()) if (nd.path === br.onPath) { const y = onDeck(nd.pos); if (y !== null) nd.pos = [nd.pos[0], y, nd.pos[2]]; }
    for (const e of nav.edges.values()) if (e.points && nav.getNode(e.a)?.path === br.onPath) e.points = e.points.map((p) => { const y = onDeck(p); return y !== null ? [p[0], y, p[2]] : p; });

    const mid = F.w(B.c, deck(B.c), 0);
    S.place(br.id, br.name, mid, { kind: 'bridge', from: F.w(xa, deck(xa), 0), to: F.w(xb, deck(xb), 0), width: br.width, radius: (xb - xa) / 2 });
    S.occupy(mid[0], mid[2], (xb - xa) / 2);
    list.push({ id: br.id, xa, xb, arches: arches.map((a) => [a.s, a.rise, a.spring]), ...{ B } });
    // viewpoint from downstream, choosing the more open side
    const dist = clamp((xb - xa) * 0.6, 22, 48), A0 = arches[arches.length >> 1];
    let best = null;
    const tgt = F.w(A0.mid, lerp(water, deck(A0.mid), 0.6), 0);
    for (const sd of [1, -1]) for (const off of [-0.5, -0.25, 0, 0.25, 0.5]) for (const k of [1, 0.7, 0.5]) { const p = F.w(A0.mid + off * dist * k, 0, sd * dist * k); const gy = S.H(p[0], p[2]), e = [p[0], Math.max(gy + 4, lerp(water, deck(A0.mid), 0.9)), p[2]]; const tr = S.treesBetween(e, tgt), sc = Math.abs(gy - (water + 3)) + Math.abs(Math.abs(off) - 0.25) * 4 + (1 - k) * 8 + tr * 6; if (!best || sc < best.sc) best = { sc, p: e, tr }; }
    if (best.tr > 2) S.view(br.id, F.w(xa - 4, Math.max(deck(xa), gnd(xa - 4)) + 4, hw + 5), F.w(B.c, deck(B.c), 0), 60); else S.view(br.id, best.p, tgt, 55);
    S.view(br.id + '_deck', F.w(xa - 6, Math.max(deck(xa), gnd(xa - 6)) + 1.8, hw * 0.4), F.w(B.c, deck(B.c) + 1, 0), 60);
  }
  S.bridges = list;
}

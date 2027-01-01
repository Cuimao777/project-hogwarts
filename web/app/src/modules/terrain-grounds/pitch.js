// Quidditch ground: oval turf, six gilded hoops, raised timber stands dressed in house canvas, changing rooms.
import { Geo, TAU, add, sub, mul, mad, cross, norm, lerp, clamp, smoothstep, noise2, rng, spline, dist, mix3, AN, ATLAS } from './geo.js';
import { HOUSES } from './shading.js';
import { sides, wall, hole, windowIn, doorIn, gableRoof, hipRoof, chimney, finial, banner, steps, keep } from './arch.js';
import { lantern, wallLamp, bench, signBoard, track, patch, placeLamp, placeBench, crate, barrel, scroll, fence } from './props.js';

const dress = (h) => h < 0 ? { a: 'cloth_staff', b: 'cloth2_staff', ban: null, cell: null, id: 'staff' } : { a: 'cloth_' + HOUSES[h].id, b: 'cloth2_' + HOUSES[h].id, ban: 'banner_' + HOUSES[h].id, cell: ATLAS['banner' + h], id: HOUSES[h].id };

/** Draped canvas panel between top corners a,b and bottom corners d,c (a-b top, d-c bottom). Stripes run vertically. */
function drape(g, a, b, c, d, mats, o = {}) {
  const W = dist(a, b), H = dist(a, d), n = o.n || Math.max(1, Math.round(W / (o.stripe || 1.6)));
  const nrm = norm(cross(sub(b, a), sub(a, d)));
  const ph = g.R() * 100, sag = o.sag ?? 0.18, fold = o.fold ?? 0.07, amp = o.amp ?? 1;
  const sub_ = g.lo ? 1 : g.hi ? 4 : 1, nv = g.lo ? 1 : g.hi ? clamp(Math.round(H / 1.5), 2, 6) : 2;
  const P = (u, v) => {
    const top = mix3(a, b, u), bot = mix3(d, c, u), p = mix3(bot, top, v);
    const bell = Math.sin(u * Math.PI) * Math.sin(v * Math.PI);
    const f = g.hi ? Math.sin(u * n * Math.PI * 2 + ph) * fold * (0.4 + (1 - v)) + Math.sin(u * n * 9.1 + v * 3 + ph) * fold * 0.3 : 0;
    const out = bell * sag + f;
    p[0] += nrm[0] * out; p[1] += nrm[1] * out - (o.drop || 0) * Math.sin(u * Math.PI) * v; p[2] += nrm[2] * out;
    return p;
  };
  const strips = g.lo && mats.length > 1 ? Math.min(n, 3) : n;
  for (let i = 0; i < strips; i++) {
    g.m(mats[i % mats.length]); const k = 0.78 + ((i * 7 + (ph | 0)) % 5) * 0.05; g.c(k, k, k);
    g.surf(sub_, nv, (u, v) => P((i + u) / strips, v), {
      uv: (u, v) => [((i + u) / strips) * W + ph, v * H],
      pv: (u, v) => { const U = (i + u) / strips; g.anim(AN.CANVAS, ph, amp, Math.sin(U * Math.PI) * (o.free ? 1 - v : Math.sin(v * Math.PI))); g.ao(o.ao ? o.ao(U, v) : 1); },
    });
  }
  g.still(); g.ao(1); g.c(1);
}

/** Scalloped valance hanging from a to b. */
function valance(g, a, b, h, mats, o = {}) {
  const W = dist(a, b), n = Math.max(2, Math.round(W / (o.w || 1.2))), ph = g.R() * 50;
  for (let i = 0; i < n; i++) {
    const p = mix3(a, b, i / n), q = mix3(a, b, (i + 1) / n);
    g.m(mats[i % mats.length]); g.c(0.95);
    if (g.lo) { g.q([p[0], p[1] - h, p[2]], [q[0], q[1] - h, q[2]], q, p); continue; }
    g.surf(g.hi ? 4 : 2, 1, (u, v) => { const t = mix3(p, q, u); const drop = h * (0.55 + 0.45 * (o.point ? 1 - Math.abs(u * 2 - 1) : Math.sin(u * Math.PI))); return [t[0], t[1] - drop * (1 - v), t[2]]; }, { uv: (u, v) => [(i + u) * W / n, v * h], pv: (u, v) => g.anim(AN.CANVAS, ph + i, 1.2, 1 - v) });
  }
  g.still(); g.c(1);
}

/** Striped pavilion canopy over a rectangle. */
function canopy(g, w, d, y, h, mats, o = {}) {
  const hw = w / 2, hd = d / 2, rx = o.rx ?? Math.max(0, hw - hd) * 0.8, ph = g.R() * 50;
  const C = [[-hw, y, hd], [hw, y, hd], [hw, y, -hd], [-hw, y, -hd]], T = [[-rx, y + h, 0], [rx, y + h, 0], [rx, y + h, 0], [-rx, y + h, 0]];
  for (let s = 0; s < 4; s++) {
    const a = C[s], b = C[(s + 1) % 4], ta = T[s], tb = T[(s + 1) % 4], L = dist(a, b);
    const n = g.lo ? 2 : Math.max(2, Math.round(L / 2.2)), nv = g.lo ? 1 : g.hi ? 6 : 3;
    for (let i = 0; i < n; i++) {
      g.m(mats[(i + s) % mats.length]); const k = 0.82 + ((i * 3 + s) % 4) * 0.05; g.c(k, k, k);
      g.surf(g.hi ? 3 : 1, nv, (u, v) => {
        const U = (i + u) / n, e = mix3(a, b, U), t = mix3(ta, tb, U), vv = Math.pow(v, 1.35);
        const sagv = Math.sin(U * Math.PI) * Math.sin(v * Math.PI) * (o.sag ?? 0.45) + (g.hi ? Math.sin(u * Math.PI) * 0.06 * Math.sin(v * Math.PI) : 0);
        return [lerp(e[0], t[0], v), lerp(e[1], t[1], vv) - sagv, lerp(e[2], t[2], v)];
      }, { uv: (u, v) => [((i + u) / n - 0.5) * L * (1 - v * 0.7), v * h * 1.3], pv: (u, v) => g.anim(AN.CANVAS, ph + s, 0.8, Math.sin(((i + u) / n) * Math.PI) * Math.sin(v * Math.PI)) });
    }
    g.still();
    valance(g, a, b, o.val ?? 0.8, [mats[1] || mats[0], mats[0]], { point: o.point });
  }
  g.c(1);
  return rx;
}

function timberPost(g, x, z, y0, y1, w, x1 = x, z1 = z) {
  g.jit(0.12, 0.85);
  if (g.hi) g.beam([x, y0, z], [x1, y1, z1], w, w, { ch: 0.04, skip: 'y' }); else g.beam([x, y0, z], [x1, y1, z1], w, w, { ch: 0, skip: 'yY' });
}
const brace = (g, a, b, w = 0.16, h = 0.2) => { g.jit(0.12, 0.85); g.beam(a, b, w, h, { ch: 0, skip: 'yY' }); };

/** Timber stair flight in local space rising from a to b. */
function flight(g, a, b, w = 1.4) {
  const d = sub(b, a), L = Math.hypot(d[0], d[2]), side = [-d[2] / L, 0, d[0] / L], yaw = Math.atan2(d[0], d[2]);
  g.m('timber_dark');
  for (const s of [-1, 1]) brace(g, mad(a, side, s * w / 2), mad(b, side, s * w / 2), 0.1, 0.3);
  g.m('planks_grey'); g.c(0.8);
  if (g.lo) { g.qo(mad(a, side, -w / 2), mad(a, side, w / 2), mad(b, side, w / 2), mad(b, side, -w / 2), [0, 1, 0]); g.qo(mad(a, side, -w / 2), mad(a, side, w / 2), mad(b, side, w / 2), mad(b, side, -w / 2), [0, -1, 0]); return; }
  const n = Math.max(2, Math.round(d[1] / (g.hi ? 0.22 : 0.6)));
  for (let i = 0; i < n; i++) { const p = mix3(a, b, (i + 0.5) / n); g.in(p[0], p[1], p[2], yaw, () => g.b(-w / 2, -0.03, -L / n / 2 - 0.02, w / 2, 0.03, L / n / 2 + 0.02, { ch: 0, grain: true })); }
  g.m('timber');
  for (const s of [-1, 1]) {
    const A = mad(a, side, s * w / 2), B = mad(b, side, s * w / 2);
    brace(g, add(A, [0, 1, 0]), add(B, [0, 1, 0]), 0.07, 0.08);
    if (g.hi) { const m = Math.ceil(L / 1.6); for (let i = 0; i <= m; i++) { const p = mix3(A, B, i / m); brace(g, p, add(p, [0, 1, 0]), 0.07, 0.07); } }
  }
}

/**
 * Raised stand. Local +z faces the pitch. spec: {w,d,deck,rows,house,kind,roof}
 */
function stand(g, sp, out) {
  const { w, d, deck, rows, house } = sp, D = dress(house), R = rng(sp.seed);
  const hw = w / 2, hd = d / 2, rise = 0.5, tread = 0.85, front = 1.3;
  const rake = rows * rise, top = deck + rake, eave = top + (sp.clear || 3.2);
  const splay = sp.splay ?? 0.7;
  const nb = Math.max(2, Math.round(w / 3.6)), bw = w / nb;
  const X = (i) => -hw + i * bw;
  const at = (i, sz, y) => { const k = (1 - clamp(y / deck, 0, 1)) * splay; return [X(i) * (1 + k / hw), y, sz * (hd + k)]; };
  const mats = sp.pattern === 1 ? [D.a, D.a, D.b] : sp.pattern === 2 ? [D.a, D.b] : [D.a, D.a, 'canvas_dirty'];
  const skirtM = sp.pattern === 2 ? [D.a, D.a, D.a, D.b] : [D.a, D.a, D.b, D.a];
  const wood = sp.wood || 'timber';

  // ---- trestle ----
  g.m(wood);
  const lifts = Math.max(1, Math.round(deck / 4.5)), lh = deck / lifts;
  for (let i = 0; i <= nb; i++) for (const sz of [-1, 1]) {
    if (g.lo && i % nb !== 0 && i !== (nb >> 1)) continue;
    const corner = i === 0 || i === nb;
    timberPost(g, ...[at(i, sz, 0)[0], at(i, sz, 0)[2]], -1.5, deck, corner ? 0.42 : 0.32, X(i), sz * hd);
    if (!g.lo) { const p = at(i, sz, 0); g.m('rubble_old'); g.c(0.9); g.bc(p[0], -1.5, p[2], 0.9, 1.95, 0.9, { ch: 0.06, skip: 'y' }); g.m(wood); }
  }
  if (!g.lo) for (const sx of [-1, 1]) timberPost(g, sx * (hw + splay), 0, -1.5, deck, 0.3, sx * hw, 0);
  for (let l = 1; l <= lifts; l++) {
    const y = l * lh, y0 = y - lh;
    for (const sz of [-1, 1]) {
      brace(g, at(0, sz, y - 0.15), at(nb, sz, y - 0.15), 0.24, 0.32);
      if (g.lo) continue;
      for (let i = 0; i < nb; i++) {
        const A = at(i, sz, Math.max(0.4, y0)), B = at(i + 1, sz, Math.max(0.4, y0)), C = at(i + 1, sz, y - 0.2), E = at(i, sz, y - 0.2);
        if (g.hi || (i + l) % 2) brace(g, A, C, 0.12, 0.2); if (g.hi || !((i + l) % 2)) brace(g, B, E, 0.12, 0.2);
      }
    }
    for (const i of [0, nb]) {
      brace(g, at(i, -1, y - 0.15), at(i, 1, y - 0.15), 0.24, 0.32);
      if (!g.lo) { brace(g, at(i, -1, Math.max(0.4, y0)), at(i, 1, y - 0.2), 0.12, 0.2); brace(g, at(i, 1, Math.max(0.4, y0)), at(i, -1, y - 0.2), 0.12, 0.2); }
    }
  }
  // outrigger struts on tall towers
  if (sp.struts) for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const foot = [sx * (hw + splay + 2.6), -1, sz * (hd + splay + 1.2)];
    g.m(wood); brace(g, foot, [sx * hw, deck * 0.75, sz * hd], 0.3, 0.3);
    if (!g.lo) { brace(g, mix3(foot, [sx * hw, deck * 0.75, sz * hd], 0.45), [sx * (hw + splay * 0.6), deck * 0.4, sz * (hd + splay * 0.6)], 0.16, 0.18); g.m('rubble_old'); g.c(0.9); g.bc(foot[0], -1.5, foot[2], 1.0, 2.0, 1.0, { ch: 0.06, skip: 'y' }); }
  }

  // ---- deck and terracing ----
  const ov = 0.5, z0 = hd + ov, z1 = -hd - 0.2;
  g.m('planks_dark'); g.c(0.9);
  g.b(-hw - ov, deck, z1, hw + ov, deck + 0.25, z0, { ch: 0.02, grain: true });
  const fl = deck + 0.25;
  const rowZ = (r) => z0 - front - r * tread;
  const backZ = rowZ(rows);
  g.m('planks'); 
  if (g.lo) {
    g.qo([-hw - ov, fl, rowZ(0)], [hw + ov, fl, rowZ(0)], [hw + ov, fl + rake, backZ], [-hw - ov, fl + rake, backZ], [0, 1, 0.5]);
  } else for (let r = 0; r < rows; r++) {
    const za = rowZ(r), zb = r === rows - 1 ? z1 : rowZ(r + 1), y = fl + (r + 1) * rise;
    g.m('planks_grey'); g.jit(0.1, 0.8);
    g.b(-hw - ov, y - rise, zb, hw + ov, y, za, { ch: 0, grain: true, skip: 'yz' });
    if (g.hi) { // bench
      g.m('timber'); g.jit(0.1, 0.85);
      const segs = Math.max(1, Math.round(w / 5));
      for (let s = 0; s < segs; s++) { const xa = lerp(-hw, hw, s / segs) + 0.5, xb = lerp(-hw, hw, (s + 1) / segs) - 0.5; g.b(xa, y + 0.4, za - 0.72, xb, y + 0.46, za - 0.4, { ch: 0, grain: true }); for (const x of [xa + 0.3, (xa + xb) / 2, xb - 0.3]) g.b(x - 0.04, y, za - 0.68, x + 0.04, y + 0.4, za - 0.44, { ch: 0, skip: 'yY' }); }
      // half step in the aisles
      g.m('planks'); for (let s = 0; s <= segs; s++) { const x = lerp(-hw, hw, s / segs); g.b(x - 0.45, y - rise, za, x + 0.45, y - rise / 2, za + 0.3, { ch: 0, skip: 'yz' }); }
    }
  }
  if (g.first) for (let r = 0; r < rows; r++) for (let x = -hw + 1; x < hw - 0.8; x += 1.6) out.seats.push([x, fl + (r + 1) * rise, rowZ(r) - 0.55]);
  // side cheeks and back wall
  g.m(sp.board || 'boards'); g.c(0.9);
  for (const s of [-1, 1]) {
    g.push(); g.transform([s * (hw + ov), 0, 0], -Math.PI / 2);
    g.slab([[z1, deck], [z0, deck], [z0, fl + 1.1], [rowZ(0), fl + 1.1], [backZ + tread, fl + rake + 1.1], [z1, fl + rake + 1.1]], -0.06, 0.06);
    g.pop();
  }
  g.b(-hw - ov, deck, z1 - 0.08, hw + ov, sp.open ? fl + rake + 1.2 : eave, z1 + 0.04, { ch: 0 });
  // front parapet
  g.m('planks'); g.c(0.85); g.b(-hw - ov, deck, z0 - 0.1, hw + ov, fl + 1.05, z0, { ch: 0 });
  g.m('timber_dark'); g.c(1); if (!g.lo) g.beam([-hw - ov - 0.05, fl + 1.1, z0 - 0.05], [hw + ov + 0.05, fl + 1.1, z0 - 0.05], 0.22, 0.1);

  // ---- upper frame ----
  g.m(wood);
  for (let i = 0; i <= nb; i++) {
    if (g.lo && i % nb) continue;
    timberPost(g, X(i), hd - 0.1, deck, eave, 0.28); timberPost(g, X(i), -hd + 0.1, deck, eave, 0.28);
    if (!g.lo) {
      if (i < nb) brace(g, [X(i), eave - 1.3, hd - 0.1], [X(i) + 1.1, eave - 0.15, hd - 0.1], 0.12, 0.16);
      if (i > 0) brace(g, [X(i), eave - 1.3, hd - 0.1], [X(i) - 1.1, eave - 0.15, hd - 0.1], 0.12, 0.16);
      if (i === 0 || i === nb) for (const s of [-1, 1]) brace(g, [X(i), eave - 1.3, s * (hd - 0.1)], [X(i), eave - 0.15, s * (hd - 1.2)], 0.12, 0.16);
    }
  }
  for (const s of [-1, 1]) { brace(g, [-hw - 0.6, eave - 0.1, s * (hd - 0.1)], [hw + 0.6, eave - 0.1, s * (hd - 0.1)], 0.24, 0.3); brace(g, [s * hw, eave - 0.1, -hd - 0.6], [s * hw, eave - 0.1, hd + 0.6], 0.24, 0.3); }
  if (g.hi) for (let i = 1; i < nb; i++) brace(g, [X(i), eave - 0.1, -hd], [X(i), eave - 0.1, hd], 0.16, 0.24);

  // ---- roof ----
  const rh = sp.roofH || Math.min(w, d) * 0.75;
  if (sp.roof === 'shingle') {
    hipRoof(g, w + 0.4, d + 0.4, eave + 0.3, rh, { mat: 'shingle', over: 0.8, flare: 0.6, hips: 'timber_dark', sag: 0.15 });
    const ye = eave + 0.3 - 0.8 * (rh / ((Math.min(w, d) + 0.4) / 2)) * 0.8, ex = hw + 1.0, ez = hd + 1.0;
    valance(g, [-ex, ye, ez], [ex, ye, ez], 0.8, [D.a, D.b]); valance(g, [ex, ye, ez], [ex, ye, -ez], 0.8, [D.a, D.b]); valance(g, [-ex, ye, -ez], [-ex, ye, ez], 0.8, [D.a, D.b]);
    const rx = Math.max(0, ex - ez);
    for (const s of [-1, 1]) { g.m('timber_dark'); g.rod([s * rx, eave + rh - 0.5, 0], [s * rx, eave + rh + 4, 0], 0.08, 0.05, 6); finial(g, s * rx, eave + rh + 4, 0, 0.7, 'gold'); if (g.first) out.flags.push([s * rx, eave + rh + 3.9, 0, 1]); }
  } else if (sp.roof === 'twin') {
    for (const s of [-1, 1]) g.in(s * hw / 2, 0, 0, 0, () => {
      canopy(g, hw + 0.8, d + 1.4, eave + 0.1, rh, mats, { rx: 0, point: true });
      g.m('timber_dark'); g.rod([0, eave + rh - 1, 0], [0, eave + rh + 4, 0], 0.08, 0.05, 6); if (!g.lo) { g.m('gold'); g.ball(0, eave + rh + 4.1, 0, 0.16, 8); }
      if (g.first) out.flags.push([s * hw / 2, eave + rh + 3.9, 0, 1]);
    });
  } else {
    const rx = canopy(g, w + 1.6, d + 1.6, eave + 0.1, rh, mats, { point: sp.pattern === 1, rx: sp.roof === 'spire' ? 0 : undefined });
    for (const s of rx > 0.5 ? [-1, 1] : [0]) { g.m('timber_dark'); g.rod([s * rx, eave - 0.1, 0], [s * rx, eave + rh + 4.5, 0], 0.1, 0.05, 6); if (!g.lo) { g.m('gold'); g.ball(s * rx, eave + rh + 0.15, 0, 0.3, 8); g.ball(s * rx, eave + rh + 4.6, 0, 0.16, 8); } if (g.first) out.flags.push([s * rx, eave + rh + 4.4, 0, 1.2]); }
  }

  // ---- dressing ----
  // parapet drape
  drape(g, [-hw - ov, fl + 1.05, z0 + 0.06], [hw + ov, fl + 1.05, z0 + 0.06], [hw + ov, deck - 0.6, z0 + 0.1], [-hw - ov, deck - 0.6, z0 + 0.1], mats, { sag: 0.08, stripe: 1.2, free: true, amp: 0.8 });
  // skirts below the deck
  const skirt = sp.skirt ?? Math.min(deck - 3, 7);
  const sk = (y) => (1 - clamp(y / deck, 0, 1)) * splay;
  const yb = deck - skirt;
  if (skirt > 1) {
    for (const s of [-1, 1]) drape(g, [s * (hw + 0.3), deck, s * hd], [s * (hw + 0.3), deck, -s * hd], [s * (hw + sk(yb) + 0.35), yb, -s * (hd + sk(yb))], [s * (hw + sk(yb) + 0.35), yb, s * (hd + sk(yb))], skirtM, { sag: 0.25, free: true, stripe: 2.4, fold: 0.12 });
    drape(g, [hw, deck, -hd - 0.3], [-hw, deck, -hd - 0.3], [-hw - sk(yb), yb, -hd - sk(yb) - 0.35], [hw + sk(yb), yb, -hd - sk(yb) - 0.35], skirtM, { sag: 0.25, free: true, stripe: 2.4, fold: 0.12 });
    if (!D.ban || sp.frontSkirt) drape(g, [-hw, deck, hd + 0.3], [hw, deck, hd + 0.3], [hw + sk(yb), yb, hd + sk(yb) + 0.35], [-hw - sk(yb), yb, hd + sk(yb) + 0.35], skirtM, { sag: 0.25, free: true, stripe: 2.4, fold: 0.12 });
  }
  // long heraldic banners on the front
  if (D.ban) {
    const nban = w > 16 ? 3 : w > 11 ? 2 : 1, bh = Math.min(deck - 2.5, sp.banH || 9), bwid = bh * 0.375;
    const zb = z0 + 0.35;
    for (let i = 0; i < nban; i++) {
      const x = nban === 1 ? 0 : lerp(-hw + bwid / 2 + 0.6, hw - bwid / 2 - 0.6, i / (nban - 1));
      banner(g, D.ban, x, deck + 0.2, bwid, bh, zb, { cell: D.cell, amp: 0.75, fold: 0.06 });
      if (!g.lo) { g.m('timber_dark'); g.c(1); g.rod([x - bwid / 2 - 0.3, deck + 0.22, zb], [x + bwid / 2 + 0.3, deck + 0.22, zb], 0.06, 0.06, 6); g.m('gold'); for (const s of [-1, 1]) g.ball(x + s * (bwid / 2 + 0.32), deck + 0.22, zb, 0.11, 6); }
    }
    // one on the back for the approach
    g.in(0, 0, -hd - sk(yb) - 0.75, Math.PI, () => banner(g, D.ban, 0, deck + 0.2, bwid * 0.8, bh * 0.8, 0, { cell: D.cell, amp: 0.6 }));
  }
  // swags under the eave
  if (!g.lo && sp.swag) for (let i = 0; i < nb; i++) {
    g.m(i % 2 ? D.b : D.a); g.c(1);
    g.surf(g.hi ? 8 : 4, 2, (u, v) => { const s = Math.sin(u * Math.PI); return [lerp(X(i), X(i + 1), u), eave - 0.3 - s * 0.9 - (1 - v) * (0.15 + s * 0.6), hd + 0.12 + Math.sin(v * Math.PI) * 0.12 * s]; }, { pv: (u, v) => g.anim(AN.CANVAS, i * 3, 0.6, Math.sin(u * Math.PI)) });
    g.still();
  }
  // side curtains tied back
  if (!g.lo && sp.curtains) for (const s of [-1, 1]) for (const e of [-1, 1]) {
    g.m(D.a); g.c(0.95);
    g.surf(g.hi ? 5 : 2, g.hi ? 6 : 2, (u, v) => { const tie = 1 - 0.75 * Math.exp(-((v - 0.4) ** 2) / 0.03); const wid = 2.2 * tie * (0.6 + v * 0.5); return [s * (hw + 0.2) + Math.sin(u * 12) * 0.08, lerp(fl + (e < 0 ? rake : 0) + 0.6, eave - 0.2, v), e * (hd - u * wid)]; }, { pv: (u, v) => g.anim(AN.CANVAS, s + e * 2 + 5, 0.8, u * (1 - v)) });
    g.still();
  }

  // ---- access stair behind ----
  if (!g.lo || sp.stairFar) {
    const zs = -hd - splay - 1.6, nF = Math.max(2, Math.ceil(deck / 4)), fh = fl / nF, run = Math.min(w - 2.5, fh * 1.5);
    for (let k = 0; k < nF; k++) {
      const dir = k % 2 ? -1 : 1, z = zs - (k % 2) * 1.6;
      const a = [-dir * run / 2, k * fh, z], b = [dir * run / 2, (k + 1) * fh, z];
      flight(g, a, b, 1.4);
      g.m('planks_dark'); g.c(0.9);
      const lx = b[0] + dir * 0.8, last = k === nF - 1;
      g.b(lx - 0.8, b[1] - 0.15, zs - 2.35, lx + 0.8, b[1], last ? z1 : zs + 0.75, 0);
      if (g.first) { out.ramps.push([a, b, 1.4]); out.boxes.push([lx - 0.8, b[1] - 0.3, zs - 2.35, lx + 0.8, b[1], last ? z1 + 0.3 : zs + 0.75]); }
    }
    g.m(wood);
    for (const s of [-1, 1]) for (const z of [zs + 0.75, zs - 2.35]) for (const o of [0, 1.6]) timberPost(g, s * (run / 2 + o), z, -1, fl + 1, 0.18);
    if (g.hi) for (const s of [-1, 1]) for (let y = 2; y < fl; y += 3) brace(g, [s * (run / 2 + 1.6), y - 2, zs + 0.75], [s * (run / 2 + 1.6), y, zs - 2.35], 0.08, 0.12);
  }

  // lanterns at the front corners
  for (const s of [-1, 1]) {
    const x = s * (hw + ov - 0.2), y = fl + 1.1;
    if (!g.lo) { g.m('iron'); g.c(1); g.rod([x, y, z0], [x, y + 1.3, z0], 0.04, 0.03, 5); }
    const lp = lantern(g, x, y + 1.3, z0, 1.3, out.grp, { ring: false });
    if (g.first) out.lamps.push(lp);
  }
  if (sp.staff) staffBox(g, sp, fl, z0, hw, out);
  if (g.first) out.boxes.push([-hw - ov, deck - 0.2, z1, hw + ov, fl, z0], [-hw - ov, fl, z0 - 0.15, hw + ov, fl + 1.1, z0], [-hw - ov, deck, z1 - 0.1, hw + ov, eave, z1 + 0.05]);
  out.eave = eave; out.top = eave + rh;
}

function staffBox(g, sp, fl, z0, hw, out) {
  // projecting commentator's pulpit with a brass megaphone, and a scoreboard above
  g.m('planks_dark'); g.c(0.9);
  g.prism([[-2, z0 - 0.2], [2, z0 - 0.2], [1.4, z0 + 1.8], [-1.4, z0 + 1.8]], fl - 0.3, fl + 0.1);
  g.m('cloth_staff'); g.c(1);
  const P = [[-2, z0], [-1.4, z0 + 1.8], [1.4, z0 + 1.8], [2, z0]];
  for (let i = 0; i < 3; i++) g.qo([P[i][0], fl - 0.8, P[i][1]], [P[i + 1][0], fl - 0.8, P[i + 1][1]], [P[i + 1][0], fl + 1.15, P[i + 1][1]], [P[i][0], fl + 1.15, P[i][1]], [P[i][0] + P[i + 1][0], 0, 2]);
  g.m('gold'); g.tube(P.map(([x, z]) => [x, fl + 1.18, z]), 0.07, { seg: 5 });
  if (!g.lo) {
    g.m('timber_dark'); for (const s of [-1, 1]) brace(g, [s * 1.2, fl - 2.5, z0 - 0.6], [s * 1.2, fl - 0.3, z0 + 1.6], 0.16, 0.2);
    g.m('brass'); g.c(1); g.along([0.4, fl + 1.5, z0 + 1.2], [0.5, fl + 1.8, z0 + 2.6]); g.rev([[0.05, 0], [0.08, 0.4], [0.2, 1.0], [0.45, 1.4], [0.42, 1.4], [0.15, 0.9]], 12, { crease: 60 }); g.pop();
    g.m('iron'); g.rod([0.45, fl + 1.1, z0 + 1.7], [0.45, fl + 1.6, z0 + 1.7], 0.03, 0.03, 4);
  }
  // scoreboard slung beneath
  g.m('timber_dark'); for (const s of [-1, 1]) brace(g, [s * 3.6, fl - 6.5, z0 + 0.2], [s * 3.6, fl, z0 + 0.2], 0.2, 0.2);
  g.m('planks_dark'); g.b(-3.8, fl - 6.2, z0 + 0.25, 3.8, fl - 3.2, z0 + 0.4, 0.02);
  signBoard(g, 'score', 0, fl - 4.4, 6.4, z0 + 0.46, { always: true });
  signBoard(g, 'gryffindor', -1.7, fl - 5.65, 2.8, z0 + 0.46); signBoard(g, 'slytherin', 1.7, fl - 5.65, 2.8, z0 + 0.46);
  if (g.first) out.boxes.push([-1.8, fl - 0.3, z0, 1.8, fl + 0.1, z0 + 1.6]);
}

/** Low open terrace linking two towers. */
function terrace(g, w, D, seed) {
  const hw = w / 2, rows = 5, base = 1.5;
  g.m('planks_grey'); g.c(0.8);
  if (g.lo) { g.qo([-hw, base, 3], [hw, base, 3], [hw, base + rows * 0.5, -2.5], [-hw, base + rows * 0.5, -2.5], [0, 1, 0.4]); g.q([-hw, 0, 3], [hw, 0, 3], [hw, base, 3], [-hw, base, 3]); g.q([hw, 0, -2.5], [-hw, 0, -2.5], [-hw, base + 3.6, -2.5], [hw, base + 3.6, -2.5]); }
  else {
    for (let r = 0; r < rows; r++) { const z = 3 - r * 1.1, y = base + r * 0.5 + 0.5; g.jit(0.1, 0.8); g.b(-hw, y - 0.5, z - 1.1, hw, y, z, { ch: 0, grain: true, skip: 'y' }); if (g.hi) { g.m('timber'); g.b(-hw + 0.3, y + 0.4, z - 0.95, hw - 0.3, y + 0.46, z - 0.62, { ch: 0, grain: true }); for (let x = -hw + 0.6; x < hw; x += 2.5) g.b(x - 0.04, y, z - 0.9, x + 0.04, y + 0.4, z - 0.67, { ch: 0, skip: 'yY' }); g.m('planks_grey'); } }
    g.m('timber'); const n = Math.max(2, Math.round(w / 3));
    for (let i = 0; i <= n; i++) { const x = lerp(-hw, hw, i / n); timberPost(g, x, 2.9, -1, base + 1.5, 0.22); timberPost(g, x, -2.5, -1, base + 3.7, 0.22); if (i < n) brace(g, [x, 0.2, -2.5], [x + w / n, base + 2, -2.5], 0.1, 0.14); }
    brace(g, [-hw, base + 3.6, -2.5], [hw, base + 3.6, -2.5], 0.12, 0.12); brace(g, [-hw, base + 1.5, 3], [hw, base + 1.5, 3], 0.12, 0.12);
    for (const s of [-1, 1]) brace(g, [s * hw, base + 1.5, 3], [s * hw, base + 3.6, -2.5], 0.1, 0.1);
  }
  drape(g, [-hw, base + 1.45, 3.08], [hw, base + 1.45, 3.08], [hw, 0.5, 3.12], [-hw, 0.5, 3.12], seed % 2 ? [D.a, D.a, D.b] : [D.a, 'canvas_dirty'], { sag: 0.1, stripe: 2, free: true, amp: 0.5 });
  drape(g, [hw, base + 3.6, -2.65], [-hw, base + 3.6, -2.65], [-hw, base + 1.2, -2.7], [hw, base + 1.2, -2.7], [D.a, D.a, D.b], { sag: 0.1, stripe: 2.5, free: true, amp: 0.5 });
}

/** Gilded goal post; hoop lies in the local XY plane. */
function goal(g, H, r) {
  const yb = H - r;
  g.m('trim'); g.c(0.9);
  g.rev(g.lo ? [[1.0, -0.5], [0.7, 0.8], [0, 0.8]] : [[1.15, -0.6], [1.15, 0.25], [0.95, 0.35], [0.9, 0.4], [0.75, 0.9], [0.85, 0.95], [0.85, 1.1], [0.5, 1.2], [0, 1.2]], 8, { flat: true, ph: Math.PI / 8 });
  g.m('gold'); g.c(1);
  const seg = g.lo ? 5 : g.hi ? 14 : 8, thick = g.lo ? 1.8 : 1;
  if (g.lo) g.rev([[0.3 * thick, 0.8], [0.18 * thick, yb]], seg);
  else {
    const prof = [[0.5, 1.2], [0.5, 1.35], [0.36, 1.5], [0.4, 1.7], [0.28, 2.1], [0.24, 2.6]];
    for (let y = 4.5; y < yb - 1.5; y += 3) { const rr = lerp(0.24, 0.15, (y - 2.6) / (yb - 2.6)); prof.push([rr, y - 0.2], [rr + 0.07, y - 0.1], [rr + 0.09, y], [rr + 0.07, y + 0.1], [rr - 0.005, y + 0.2]); }
    prof.push([0.15, yb - 1.0], [0.26, yb - 0.7], [0.3, yb - 0.55], [0.16, yb - 0.35], [0.2, yb]);
    g.rev(prof.map(([a, b]) => [a * 1.35, b]), seg, { crease: 50 });
    if (g.hi) for (let k = 0; k < 2; k++) { // barley twist up the lower shaft
      const pts = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * 14 + k * Math.PI; pts.push([Math.cos(a) * 0.33, 2.6 + t * 1.7, Math.sin(a) * 0.33]); }
      g.tube(pts, 0.035, { seg: 4 });
    }
  }
  g.push(); g.translate(0, H, 0); g.rotateX(Math.PI / 2);
  g.torus(0, 0, 0, r, 0.24 * thick, g.lo ? 14 : 40, 8);
  if (g.hi) { g.torus(0, 0, 0, r + 0.28, 0.04, 40, 4); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; g.push(); g.translate(Math.cos(a) * r, 0, Math.sin(a) * r); g.rotateY(-a); g.rotateX(Math.PI / 2); g.rev([[0.24, -0.14], [0.3, -0.07], [0.3, 0.07], [0.24, 0.14]], 8); g.pop(); } }
  g.pop();
  if (!g.lo) {
    for (const s of [-1, 1]) { g.tube(spline([[0, yb - 0.9, 0], [s * 0.5, yb - 0.5, 0], [s * 1.1, yb + 0.05, 0], [s * r * 0.62, H - r * 0.78, 0]], 8), (t) => 0.09 - t * 0.04, { seg: 6 }); if (g.hi) scroll(g, s * 0.75, yb - 0.75, 0.35, s > 0 ? Math.PI * 0.6 : Math.PI * 0.4, 1.1, -s, 0.04); }
    finial(g, 0, H + r + 0.1, 0, 0.9, 'gold');
  }
}

function flagMesh(g, D, L = 3.6, H = 1.5) {
  const nu = g.hi ? 10 : 4;
  for (let k = 0; k < 3; k++) {
    g.m(k === 1 ? D.b : D.a); g.c(1);
    g.surf(nu, 1, (u, v) => { const hh = H * (1 - u * 0.85), y = -H / 2 + ((k + v) / 3 - 0.5) * hh; return [0.06 + u * L, y, 0]; }, { uv: (u, v) => [u * L, (k + v) / 3 * H], pv: (u) => g.anim(AN.FLAG, 0, 1, u), nfn: () => [0, 0, 1] });
  }
  g.still();
}

function bunting(g, a, b, sag, mats) {
  const L = dist(a, b), at = (t) => { const p = mix3(a, b, t); p[1] -= Math.sin(t * Math.PI) * sag; return p; };
  g.m('rope'); g.c(0.8);
  g.tube(Array.from({ length: 11 }, (_, i) => at(i / 10)), 0.02, { seg: 3 });
  const n = Math.floor(L / (g.hi ? 0.9 : 1.8)), d = norm(sub(b, a)), nrm = norm([-d[2], 0, d[0]]);
  for (let i = 1; i < n; i++) {
    const p = at((i - 0.35) / n), q = at((i + 0.35) / n), m = at(i / n); m[1] -= 0.75;
    g.m(mats[i % mats.length]); g.c(0.95);
    const k = g.vcount; g.anim(AN.BANNER, i * 1.3, 0, 0); g.V(p, nrm, 0, 0.7); g.V(q, nrm, 0.6, 0.7); g.anim(AN.BANNER, i * 1.3, 0.3, 0.8); g.V(m, nrm, 0.3, 0); g.tri(k, k + 1, k + 2);
  }
  g.still(); g.c(1);
}

export function broom(g, a, b) {
  const d = norm(sub(b, a)), L = dist(a, b);
  g.m('timber'); g.c(0.7, 0.55, 0.45); g.rod(a, mad(a, d, L * 0.75), 0.018, 0.022, 5);
  g.m('straw_old'); g.c(0.7, 0.6, 0.5); g.along(mad(a, d, L * 0.62), b);
  g.rev([[0.025, 0], [0.05, 0.08], [0.09, L * 0.3], [0.1, L * 0.38], [0, L * 0.36]], g.seg(7, 4)); g.pop(); g.c(1);
}

export default function buildPitch(S, ctx) {
  const Q = S.plan.grounds.quidditch_pitch; if (!Q) return;
  const F = S.frame(Q.center[0], Q.center[1], Q.yaw, S.H(...Q.center)); F.tag = 'grounds:pitch';
  const hl = Q.size[0] / 2, hw = Q.size[1] / 2, [ex, ez] = Q.stands || [104, 56], HH = Q.hoopHeight || 15.24;
  const R = rng('pitch');
  const grp = S.group('pitch', 'lamp');

  // ---- turf ----
  S.build('pitch_turf', F, (g) => {
    g.m('pitch'); g._u0 = hl; g._u1 = hw;
    const n = g.hi ? 96 : 48, rings = g.hi ? 14 : 6;
    g.surf(n, rings, (u, v) => {
      const a = u * TAU, c = Math.cos(a), s = -Math.sin(a), t = 1 - v;
      // superelliptic margin reaching out under the stands
      const m = Math.pow(Math.pow(Math.abs(c), 3) + Math.pow(Math.abs(s), 3), -1 / 3);
      const rag = 1 + 0.04 * noise2(c * 3, s * 3);
      const ox = c * m * (hl + 16) * rag, oz = s * m * (hw + 17) * rag;
      const k = t < 0.8 ? 0 : (t - 0.8) / 0.2, inner = Math.min(1, t / 0.8) * 1.04;
      const x = lerp(c * hl * inner, ox, k), z = lerp(s * hw * inner, oz, k);
      return [x, F.g(x, z) + (v === 0 ? -0.25 : 0.07), z];
    }, { wrap: true, uv: (u, v, p) => [p[0], p[2]], nfn: () => [0, 1, 0] });
    g._u0 = g._u1 = 0;
  }, { lods: [400, 5000], ground: false, opts: { castShadow: false } });

  // ---- goals ----
  const gx = hl - 6, hoops = [];
  const goalSpec = [[-8, HH - 2.0, 2.5], [0, HH + 1.5, 2.7], [8, HH - 2.0, 2.5]];
  for (const s of [-1, 1]) {
    const GF = F.sub(s * gx, 0, 0, -s * Math.PI / 2); GF.tag = 'grounds:goal';
    S.build('goals' + (s > 0 ? 'E' : 'W'), GF, (g) => { for (const [x, h, r] of goalSpec) g.in(x, 0, 0, 0, () => goal(g, h, r)); }, { lods: [120, 500, 4000], shadow: 600 });
    for (const [x, h, r] of goalSpec) { GF.cyl(x, -0.5, 0, 0.35, h - r); GF.cyl(x, -0.5, 0, 1.0, 1.7); hoops.push({ position: GF.w(x, h, 0), radius: r, normal: F.dir(-s, 0), end: s }); }
  }

  // ---- stands ----
  for (let h = -1; h < 4; h++) { const D = dress(h); S.defProp('flag_' + D.id, (g) => flagMesh(g, D), { lods: [250, 1500], pad: 5, shadow: 150 }); }
  // approach gap
  const path = S.plan.pathById.to_pitch, pe = path ? path.samples[path.samples.length - 1] : F.w(-32, 0, 60);
  const [px, pz] = F.l(pe[0], pe[2]);
  // arc-length parameterisation of the stand ellipse
  const arc = [[0, 0]]; let acc = 0; const NA = 720;
  for (let i = 1; i <= NA; i++) { const a0 = ((i - 1) / NA) * TAU, a1 = (i / NA) * TAU; acc += Math.hypot(ex * (Math.cos(a1) - Math.cos(a0)), ez * (Math.sin(a1) - Math.sin(a0))); arc.push([acc, a1]); }
  const onArc = (s) => { s = ((s % acc) + acc) % acc; let i = 1; while (arc[i][0] < s) i++; const a = lerp(arc[i - 1][1], arc[i][1], (s - arc[i - 1][0]) / (arc[i][0] - arc[i - 1][0])); return a; };
  const arcOf = (x, z) => { let best = 0, bd = 1e9; for (const [s, a] of arc) { const dd = Math.hypot(Math.cos(a) * ex - x, Math.sin(a) * ez - z); if (dd < bd) { bd = dd; best = s; } } return best; };
  const gapS = arcOf(px, pz), staffS = arcOf(0, -ez);
  // lay stands out from the gap all the way round
  const kinds = [
    { w: 14, d: 9, deck: 14, rows: 7, roof: 'spire', roofH: 10, struts: true, curtains: true, pattern: 1 },
    { w: 24, d: 10, deck: 8, rows: 8, roof: 'twin', roofH: 7, swag: true, pattern: 0, skirt: 4 },
    { w: 10, d: 8, deck: 16, rows: 6, roof: 'spire', roofH: 11, struts: true, pattern: 2, banH: 11, skirt: 10 },
    { w: 21, d: 10, deck: 10, rows: 8, roof: 'canopy', roofH: 7.5, swag: true, curtains: true, pattern: 2 },
    { w: 11, d: 8, deck: 14, rows: 6, roof: 'shingle', roofH: 8, struts: true, pattern: 0, frontSkirt: false },
  ];
  const count = 17, usable = acc - 24, pitchA = usable / count;
  const specs = [];
  for (let i = 0; i < count; i++) {
    const s = gapS + 12 + (i + 0.5) * pitchA, a = onArc(s);
    let x = Math.cos(a) * ex, z = Math.sin(a) * ez;
    const sp = { ...kinds[i % kinds.length], seed: i * 31 + 7, i, s };
    sp.deck += R.range(-1, 1.2); sp.house = Math.floor(i / 4) % 4; sp.wood = R() < 0.5 ? 'timber' : 'timber_grey'; sp.board = R.pick(['boards', 'boards_grey', 'boards']);
    // keep clear of the touchline crowd
    const need = Math.abs(x) < 72 ? 47 : 0; if (Math.abs(z) < need) z = Math.sign(z) * need;
    sp.x = x; sp.z = z; specs.push(sp);
  }
  let staff = specs[0]; for (const sp of specs) if (Math.abs(sp.x) + (sp.z > 0 ? 999 : 0) < Math.abs(staff.x) + (staff.z > 0 ? 999 : 0)) staff = sp;
  Object.assign(staff, { w: 20, d: 9, deck: 12, rows: 7, roof: 'shingle', roofH: 7, house: -1, staff: true, struts: false, swag: true, pattern: 1, skirt: 5, clear: 3.6, wood: 'timber_dark' });
  // re-deal houses so each gets a fair share, grouped in pairs
  let k = 0; for (const sp of specs) if (!sp.staff) { sp.house = [0, 0, 0, 3, 3, 3, 2, 2, 2, 1, 1, 1, 3, 2, 1, 0][k++ % 16]; }

  const built = [];
  for (const sp of specs) {
    // face a point part-way to the centre so end stands look inward naturally
    const tx = sp.x * 0.45, yaw = Math.atan2(tx - sp.x, -sp.z);
    const SF = F.sub(sp.x, F.g(sp.x, sp.z), sp.z, yaw); SF.tag = 'grounds:stand';
    const out = { seats: [], flags: [], lamps: [], ramps: [], boxes: [], grp };
    S.build('stand' + sp.i, SF, (g) => { g.R = rng(sp.seed); stand(g, sp, out); }, { lods: [110, 450, 5000], shadow: 900, opts: { boundsPadding: 2 } });
    S.buildings++;
    const D = dress(sp.house);
    for (const f of out.flags) S.fprop(SF, 'flag_' + D.id, f[0], f[1], f[2], 0, f[3]);
    for (const b of out.boxes) SF.solid(...b);
    for (const [a, b, w] of out.ramps) SF.ramp(a, b, w);
    SF.solid(-sp.w / 2, -1, -sp.d / 2, sp.w / 2, sp.deck - 0.2, sp.d / 2, { walkable: false });
    for (let q = 0; q < sp.rows; q += 1) { const za = sp.d / 2 + 0.5 - 1.3 - q * 0.85; SF.solid(-sp.w / 2, sp.deck, -sp.d / 2, sp.w / 2, sp.deck + 0.25 + (q + 1) * 0.5, za); }
    out.seats.forEach((p, j) => { if (j % 2 === 0) { S.seat(SF.w(...p), SF.yaw, 'bench', 0.45); if (sp.house >= 0) S.seats[S.seats.length - 1].house = D.id; } });
    out.lamps.forEach((l, j) => S.light(SF.w(...l), { i: j ? 0 : 30, r: 22, group: grp, glow: 1.6, far: 600 }));
    built.push({ sp, SF, out, D });
    S.occupy(SF.x, SF.z, sp.w / 2 + 3);
  }

  // ---- low linking terraces between the towers ----
  const order = [...built].sort((p, q) => p.sp.s - q.sp.s);
  for (let i = 0; i < order.length - 1; i++) {
    const A = order[i], B = order[i + 1];
    const gap = dist([A.sp.x, 0, A.sp.z], [B.sp.x, 0, B.sp.z]) - (A.sp.w + B.sp.w) / 2 - (A.sp.struts ? 4 : 1.5) - (B.sp.struts ? 4 : 1.5);
    if (gap < 7) continue;
    const mx = (A.sp.x + B.sp.x) / 2, mz = (A.sp.z + B.sp.z) / 2, yaw = Math.atan2(mx * 0.45 - mx, -mz);
    const TF = F.sub(mx, F.g(mx, mz), mz, yaw); TF.tag = 'grounds:terrace';
    const w = Math.min(gap, 22), D = i % 2 ? A.D : B.D;
    S.build('terrace' + i, TF, (g) => terrace(g, w, D, i), { lods: [100, 400, 3000], shadow: 500 });
    TF.solid(-w / 2, -1, -3, w / 2, 3.2, 3);
    for (let x = -w / 2 + 1; x < w / 2 - 0.5; x += 2) S.seat(TF.w(x, 2.5, 1.0), TF.yaw);
  }

  // ---- perimeter: touchline rail, bunting, entrance arch ----
  const railPts = (a0, a1, n, off = 4.2) => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(a0, a1, i / n); return F.w2(Math.cos(a) * (hl + off), Math.sin(a) * (hw + off)); });
  const gapA = Math.atan2(pz / (hw + 4), px / (hl + 4));
  for (let q = 0; q < 4; q++) { const a0 = gapA + (q / 4) * TAU + 0.07, a1 = gapA + ((q + 1) / 4) * TAU - 0.07; fence(S, railPts(a0, a1, 24), { h: 1.0, rails: 2, step: 3, mat: 'timber', rough: 0.5, pw: 0.12, rh: 0.1, far: true, collide: false }); }

  const ring = [...built].sort((p, q) => p.sp.s - q.sp.s);
  S.build('pitch_bunting', F, (g) => {
    const loc = (p) => { const [x, z] = F.l(p[0], p[2]); return [x, p[1] - F.y, z]; };
    for (let i = 0; i < ring.length - 1; i++) {
      const A = ring[i], B = ring[i + 1];
      const pick = (M, O) => { const c = [-1, 1].map((s) => M.SF.w(s * M.sp.w / 2, M.sp.deck - 0.5, M.sp.d / 2)); return dist(c[0], [O.SF.x, c[0][1], O.SF.z]) < dist(c[1], [O.SF.x, c[1][1], O.SF.z]) ? c[0] : c[1]; };
      const a = loc(pick(A, B)), b = loc(pick(B, A));
      if (dist(a, b) < 60) bunting(g, a, b, dist(a, b) * 0.1, [A.D.a, A.D.b, B.D.a, B.D.b]);
    }
  }, { lods: [150, 450], ground: false, shadow: 100, opts: { layers: 'noReflect' } });

  // entrance arch
  const pp = path ? path.samples[path.samples.length - 3] : F.w(px - 3, 0, pz + 10);
  const [qx, qz] = F.l(pp[0], pp[2]);
  const gyaw = Math.atan2(qx - px, qz - pz);
  const EF = F.sub(lerp(px, qx, 0.4), 0, lerp(pz, qz, 0.4), gyaw); EF.y = S.H(EF.x, EF.z); EF.tag = 'grounds:pitchgate';
  const elamps = [];
  S.build('pitch_gate', EF, (g) => {
    for (const s of [-1, 1]) {
      g.m('rubble_old'); g.c(0.9); g.bc(s * 4.2, -1.5, 0, 1.4, 2.6, 1.4, { ch: 0.08, skip: 'y' });
      g.m('timber_dark'); g.c(1); g.beam([s * 4.2, 1, 0], [s * 4.2, 9, 0], 0.5, 0.5, { rough: 0.6 });
      brace(g, [s * 4.2, 5.2, 0], [s * 2.4, 7.2, 0], 0.22, 0.26);
      finial(g, s * 4.2, 9, 0, 1.2, 'gold');
      g.m('iron'); g.rod([s * 4.2, 5, 0], [s * 5.4, 5, 0], 0.04, 0.04, 5);
      const l = lantern(g, s * 5.3, 3.9, 0, 1.4, grp); if (g.first) elamps.push(l);
    }
    g.m('timber_dark'); g.beam([-5.2, 7.3, 0], [5.2, 7.3, 0], 0.4, 0.5, { rough: 0.6 }); g.beam([-4.6, 8.4, 0], [4.6, 8.4, 0], 0.3, 0.3);
    if (!g.lo) for (let x = -3.5; x <= 3.5; x += 1) brace(g, [x, 7.5, 0], [x + 0.5, 8.3, 0], 0.1, 0.12);
    g.push(); g.translate(0, 9.6, 0); g.rotateX(Math.PI / 2); g.m('gold'); g.torus(0, 0, 0, 1.1, 0.1, 28, 6); g.pop();
    for (let h = 0; h < 4; h++) { const D = dress(h); banner(g, D.ban, -2.7 + h * 1.8, 7.05, 1.1, 2.9, 0.25, { cell: D.cell, amp: 0.8 }); }
  }, { lods: [100, 400, 2000] });
  for (const s of [-1, 1]) EF.solid(s * 4.2 - 0.7, -1, -0.7, s * 4.2 + 0.7, 9, 0.7);
  for (const l of elamps) S.light(EF.w(...l), { i: 16, r: 15, group: grp, glow: 1.3 });

  // ---- changing rooms ----
  const clearOf = (c, r) => { // nudge a site off the path
    let [x, z] = c; for (let i = 0; i < 40 && S.clear(x, z) < r; i++) { const q = S.plan.geom.polylineNearest(x, z, path.samples), l = Math.hypot(x - q.x, z - q.z) || 1; x += ((x - q.x) / l) * 0.5; z += ((z - q.z) / l) * 0.5; } return [x, z];
  };
  const facePath = (c) => { const q = S.plan.geom.polylineNearest(c[0], c[1], path.samples); return Math.atan2(q.x - c[0], q.z - c[1]); };
  if (Q.changingRooms && path) {
    const c = clearOf(Q.changingRooms, 9);
    const CF = S.frame(c[0], c[1], facePath(c)); CF.tag = 'grounds:changing';
    const w = 20, d = 7, [lo, hi] = CF.range(w / 2, d / 2 + 2); const lift = lerp(lo, hi, 0.55); CF.y += lift; const foot = lo - lift - 1.5, fl = 0.5, H = 4.5;
    const cg = S.group('changing', 'lamp'); let flue; const lamps = [];
    S.build('changing_rooms', CF, (g) => {
      g.m('rubble'); g.c(0.9); g.b(-w / 2 - 0.1, foot, -d / 2 - 0.1, w / 2 + 0.1, fl, d / 2 + 2.4, { ch: 0.05, skip: 'y' });
      g.m('planks_grey'); g.c(0.85); g.b(-w / 2, fl, d / 2, w / 2, fl + 0.06, d / 2 + 2.4, { ch: 0, grain: true });
      sides(g, w, d, (i, L) => {
        g.m('boards'); g.c(0.95); g.shift();
        const hs = i === 0 ? [hole(-5, fl, 1.5, 2.4, { door: true, mat: 'paint_red' }), hole(5, fl, 1.5, 2.4, { door: true, mat: 'paint_green' }), ...[-8.2, -1.9, 1.9, 8.2].map((x) => hole(x, fl + 1.5, 1.6, 1.0))]
          : i === 2 ? [-7, -2.5, 2.5, 7].map((x) => hole(x, fl + 1.7, 1.6, 0.9)) : [hole(0, fl + 1.6, 1.4, 1.0)];
        if (g.lo) { wall(g, -L / 2, L / 2, fl, H); for (const h of hs) (h.door ? doorIn : windowIn)(g, h, { flat: true, group: cg, mat: h.mat }); return; }
        wall(g, -L / 2, L / 2, fl, H, hs, 0.15, { reveal: 'timber_dark' });
        for (const h of hs) h.door ? doorIn(g, h, { depth: 0.15, trim: 'paint_cream', tw: 0.14, mat: h.mat, double: true, step: false }) : windowIn(g, h, { depth: 0.15, trim: 'paint_cream', tw: 0.1, group: cg, mat: 'window' });
        g.m('timber_dark'); g.c(1);
        for (const x of [-L / 2, L / 2, 0]) g.beam([x, fl, 0.04], [x, H, 0.04], 0.22, 0.14, { up: [0, 0, 1] });
        g.beam([-L / 2, fl + 0.1, 0.04], [L / 2, fl + 0.1, 0.04], 0.14, 0.2); g.beam([-L / 2, H - 0.1, 0.04], [L / 2, H - 0.1, 0.04], 0.14, 0.2);
        if (i === 0) { signBoard(g, 'gryffindor', -5, fl + 2.95, 2.4, 0.12); signBoard(g, 'slytherin', 5, fl + 2.95, 2.4, 0.12); signBoard(g, 'notice', -6.65, fl + 1.6, 0.8, 0.1, { h: 0.8 }); }
      });
      const rf = gableRoof(g, w, d, H, 3.4, { mat: 'slate', gable: 'boards', over: 0.35, verge: 0.4, sag: 0.15, barge: 'paint_cream', rafters: true, mossy: 0.3 });
      flue = chimney(g, 0, -0.8, H + 1, H + 4.8, { mat: 'brick_old', w: 1.3, d: 0.8 });
      // louvred ridge vents
      for (const s of [-1, 1]) { g.m('paint_cream'); g.c(0.8); g.bc(s * 6, H + 2.9, 0, 1.1, 1.5, 1.1, 0.02); if (g.hi) { g.m('dark'); for (let k = 0; k < 4; k++) g.bc(s * 6, H + 3.6 + k * 0.18, 0, 1.14, 0.08, 1.14, 0); } g.in(s * 6, 0, 0, 0, () => hipRoof(g, 1.1, 1.1, H + 4.4, 1.1, { mat: 'slate', over: 0.25, hips: false })); finial(g, s * 6, H + 5.4, 0, 0.8); }
      // veranda
      g.m('paint_cream'); g.c(0.85);
      for (let i = 0; i <= 6; i++) { const x = lerp(-w / 2 + 0.2, w / 2 - 0.2, i / 6); g.beam([x, fl, d / 2 + 2.2], [x, 3.2, d / 2 + 2.2], 0.16, 0.16); if (g.hi) for (const s of [-1, 1]) if (Math.abs(x + s) < w / 2) brace(g, [x, 2.5, d / 2 + 2.2], [x + s * 0.6, 3.15, d / 2 + 2.2], 0.08, 0.1); }
      g.beam([-w / 2, 3.25, d / 2 + 2.2], [w / 2, 3.25, d / 2 + 2.2], 0.16, 0.2);
      g.m('shingle'); g.c(0.95); const A = [-w / 2 - 0.3, 3.3, d / 2 + 2.7], B = [w / 2 + 0.3, 3.3, d / 2 + 2.7], C = [w / 2 + 0.3, 3.95, d / 2], E = [-w / 2 - 0.3, 3.95, d / 2];
      g.qo(A, B, C, E, [0, 1, 0]); g.m('planks_dark'); g.ao(0.6); g.qo(...[A, B, C, E].map((p) => add(p, [0, -0.08, 0])), [0, -1, 0]); g.ao(1);
      if (!g.lo) { valance(g, A, [0, A[1], A[2]], 0.4, ['cloth_gryffindor', 'cloth2_gryffindor'], { w: 0.8 }); valance(g, [0, A[1], A[2]], B, 0.4, ['cloth_slytherin', 'cloth2_slytherin'], { w: 0.8 }); }
      // steps
      g.m('trim'); g.c(0.85);
      for (const x of [-5, 5]) { const drop = Math.max(0.3, fl - CF.g(x, d / 2 + 3.5)); g.push(); g.translate(x, fl, d / 2 + 2.4); steps(g, 3, drop, Math.max(1, Math.round(drop / 0.18)), 0.32, { foot: 1 }); g.pop(); }
      if (!g.lo) {
        for (const x of [-8.2, 8.2, 0]) g.in(x, fl + 0.05, d / 2 + 0.5, 0, () => bench(g, 1.8, { wood: true }));
        // broom rack and a ball crate
        g.m('timber'); g.beam([2.2, fl + 1.3, d / 2 + 0.25], [3.9, fl + 1.3, d / 2 + 0.25], 0.06, 0.1);
        for (let i = 0; i < 5; i++) broom(g, [2.4 + i * 0.33, fl + 1.75, d / 2 + 0.3], [2.45 + i * 0.33, fl + 0.1, d / 2 + 0.75]);
        g.in(-2.6, fl + 0.06, d / 2 + 1.2, 0.2, () => { g.m('leather'); g.b(-0.5, 0, -0.3, 0.5, 0.4, 0.3, 0.03); g.m('brass'); for (const s of [-0.3, 0.3]) g.b(s - 0.03, 0, -0.31, s + 0.03, 0.41, 0.31, 0); });
        for (const x of [-3.6, 3.6]) { const l = wallLamp(g, x, fl + 2.6, d / 2 + 0.05, cg); if (g.first) lamps.push(l); }
      }
    }, { lods: [90, 350, 2500] });
    CF.solid(-w / 2, foot, -d / 2, w / 2, H + 1.5, d / 2); CF.solid(-w / 2, foot, d / 2, w / 2, fl, d / 2 + 2.4);
    for (const x of [-5, 5]) { const gy = CF.g(x, d / 2 + 4); CF.ramp([x, gy, d / 2 + 2.4 + Math.max(0.6, (fl - gy) * 1.8)], [x, fl, d / 2 + 2.4], 3); }
    for (const l of lamps) S.light(CF.w(...l), { i: 10, r: 10, group: cg });
    S.smoke(CF.w(...flue), { s: 0.6, k: 0.5 });
    S.buildings++; S.occupy(CF.x, CF.z, 13);
    S.place('changing_rooms', 'Changing Rooms', CF.w(0, CF.g(0, 8), 8), { kind: 'building', door: CF.w(-5, fl, d / 2 + 1), radius: 12, yaw: CF.yaw });
    S.view('changing', CF.w(12, 3, 20), CF.w(0, 2.5, 0), 55);
    S.fput(CF, 'barrel_water', w / 2 + 0.8, 2); S.fput(CF, 'crate', -w / 2 - 1, 1, 0.3); S.fput(CF, 'crate_l', -w / 2 - 1.2, -0.6, 1.4); S.fput(CF, 'bench_wood', 0, d / 2 + 6, Math.PI);
  }
  if (Q.broomshed && path) {
    const c = clearOf(Q.broomshed, 6.5), BF = S.frame(c[0], c[1], facePath(c)); BF.tag = 'grounds:broomshed';
    const [lo, hi] = BF.range(3.5, 2.5); BF.y += hi;
    S.build('broomshed', BF, (g) => {
      const w = 6.5, d = 4.2, H = 2.9;
      g.m('rubble_old'); g.b(-w / 2 - 0.1, lo - hi - 1.5, -d / 2 - 0.1, w / 2 + 0.1, 0.3, d / 2 + 0.1, { ch: 0.05, skip: 'y' });
      sides(g, w, d, (i, L) => { g.m('boards_tar'); g.c(1); g.shift(); const hs = i === 0 ? [hole(-0.6, 0.3, 2.4, 2.2, { door: true })] : i === 1 ? [hole(0, 1.5, 1, 0.8)] : [];
        if (g.lo) { wall(g, -L / 2, L / 2, 0.3, H); return; } wall(g, -L / 2, L / 2, 0.3, H, hs, 0.12); for (const h of hs) h.door ? doorIn(g, h, { depth: 0.12, double: true, mat: 'planks', trim: 'timber_grey', tw: 0.14, stepDown: 1.5 }) : windowIn(g, h, { depth: 0.12, trim: 'timber_grey', tw: 0.1, mat: 'window_dark' });
        if (i === 0) signBoard(g, 'brooms', 2.0, 1.9, 1.6, 0.08); });
      gableRoof(g, w, d, H, 2.2, { mat: 'shingle', gable: 'boards_tar', over: 0.45, mossy: 0.6, sag: 0.12 });
      if (!g.lo) for (let i = 0; i < 4; i++) broom(g, [1.4 + i * 0.4, 1.9, d / 2 + 0.12], [1.5 + i * 0.42, 0.0, d / 2 + 0.7]);
    }, { lods: [70, 300, 1500] });
    BF.solid(-3.25, -2, -2.1, 3.25, 4, 2.1); S.buildings++; S.occupy(BF.x, BF.z, 6);
    S.place('broomshed', 'Broomshed', BF.w(-0.6, 0, 4), { kind: 'building', radius: 5, yaw: BF.yaw });
  }

  // ---- ground dressing ----
  S.build('pitch_tracks', null, (g) => {
    const ringP = []; for (let i = 0; i <= 64; i++) { const a = (i / 64) * TAU; ringP.push(F.w2(Math.cos(a) * (ex - 13), Math.sin(a) * (ez - 12))); }
    track(g, S, ringP, 5, { step: 6, lift: 0.1, rag: 0.3, tint: 0.9 });
    track(g, S, [[pe[0], pe[2]], F.w2(px * 0.8, pz * 0.72), F.w2(px * 0.6, pz * 0.5)], 4, { step: 3, lift: 0.1, taper: true });
  }, { lods: [300, 1500], ground: false, opts: { castShadow: false } });
  // team benches, ball crates, stores under stands
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const [x, z] = F.w2(s * (8 + i * 2.4), -hw - 2.6 + Math.abs(s * (8 + i * 2.4)) * 0.02); placeBench(S, x, z, F.yaw, 'bench_wood'); }
  for (const b of built) {
    if (R() < 0.6) S.fput(b.SF, R.pick(['crate_l', 'barrel', 'sacks', 'logpile']), b.sp.w / 2 + 4.5, R.range(-3, 1), R() * 6);
    if (R() < 0.4) S.fput(b.SF, 'barrel', -b.sp.w / 2 - 4.2, -2, 0);
  }
  if (path) { const sm = path.samples; for (let i = sm.length - 6, k2 = 0; i > sm.length - 40 && i > 0; i -= 6, k2++) { const a = sm[i], b = sm[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz), sd = k2 % 2 ? 1 : -1, x = a[0] - (dz / l) * 3.4 * sd, z = a[2] + (dx / l) * 3.4 * sd; if (S.free(x, z, -3)) placeLamp(S, x, z, Math.atan2(a[0] - x, a[2] - z), 'woodlamp', { group: grp }); } }

  S.place('quidditch_pitch', Q.name, F.w(0, 0, 0), { radius: 100, hoops, entrance: EF.w(0, 0, 0), stands: built.map((b) => ({ house: b.D.id, position: b.SF.w(0, b.sp.deck + 0.25, b.sp.d / 2 - 0.3), yaw: b.SF.yaw })) });
  S.view('pitch', F.w(-120, 62, 125), F.w(5, 6, 0), 52);
  S.view('pitch_ground', F.w(-30, 1.8, 14), F.w(40, 12, -20), 65);
  S.view('pitch_goals', F.w(gx - 32, 6, 16), F.w(gx, 11, 0), 55);
  const nb = built.find((b) => b.sp.house === 0) || built[0];
  S.view('pitch_stand', nb.SF.w(-16, 4, 32), nb.SF.w(0, 13, 0), 60);
  const st = built.find((b) => b.sp.staff); S.view('pitch_top', st.SF.w(6, st.sp.deck + 2.2, st.sp.d / 2), F.w(20, 6, 20), 65);
  S.view('pitch_far', F.w(-420, 160, 330), F.w(0, 0, 0), 40);
}

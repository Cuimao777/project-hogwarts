// Generator for crooked Highland cottages, town houses and shopfronts. Front faces +z, floor at y=0.
import { Geo, TAU, add, sub, mul, mad, cross, norm, lerp, clamp, smoothstep, noise2, rng, spline, dist, mix3, AN } from './geo.js';
import { sides, wall, hole, windowIn, doorIn, archFill, gableRoof, hipRoof, spire, finial, chimney, steps, quoins, crook, crookPt, keep } from './arch.js';
import { thatchRoof } from './hut.js';
import { lantern, wallLamp, signBoard, hangingSign, ivy, woodpile, barrel, pot } from './props.js';

const FOOT = -5;

/** Box-frame timbering over a facade. */
function framing(g, L, y0, y1, hs, R, style) {
  if (g.lo) return;
  g.m('timber_dark'); g.c(1);
  const z = 0.04, t = 0.18;
  const B = (a, b, c, d, w = t) => g.beam([a, b, z], [c, d, z], w, 0.1, { ch: 0, up: [0, 0, 1], skip: 'yY' });
  const H = (y, a = -L / 2, b = L / 2, w = t) => g.beam([a, y, z], [b, y, z], 0.1, w, { ch: 0, skip: 'yY' });
  H(y0 + 0.1); H(y1 - 0.1);
  const xs = [-L / 2 + 0.1, L / 2 - 0.1];
  for (const h of hs) { xs.push(h.x0 - 0.12, h.x1 + 0.12); H(h.y0 - 0.1, h.x0 - 0.12, h.x1 + 0.12, 0.14); H(h.y1 + 0.1, h.x0 - 0.12, h.x1 + 0.12, 0.14); }
  xs.sort((a, b) => a - b);
  const P = xs.filter((x, i) => i === 0 || x - xs[i - 1] > 0.25);
  for (const x of P) B(x, y0, x, y1);
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[i], b = P[i + 1], m = (a + b) / 2, w = b - a;
    if (hs.some((h) => m > h.x0 - 0.1 && m < h.x1 + 0.1) || w < 0.5) continue;
    if (style === 0) { const n = Math.floor(w / 0.55); for (let k = 1; k <= n; k++) B(a + (k * w) / (n + 1), y0, a + (k * w) / (n + 1), y1, 0.13); if (g.hi) H((y0 + y1) / 2, a, b, 0.12); }
    else if (style === 1) { H((y0 + y1) / 2, a, b, 0.14); if (g.hi) { B(a, y0 + 0.1, b, (y0 + y1) / 2, 0.13); B(b, (y0 + y1) / 2, a, y1 - 0.1, 0.13); } }
    else { B(a, y0 + 0.1, b, y1 - 0.1, 0.14); if (g.hi) B(b, y0 + 0.1, a, y1 - 0.1, 0.14); }
  }
}

function crowSteps(g, w, d, y, h, mat) {
  const hd = d / 2, n = Math.max(4, Math.round(h / 0.55)), sh = h / n, sw = hd / n;
  for (const s of [-1, 1]) {
    g.m(mat); g.c(0.95);
    const x = s * (w / 2 - 0.1);
    if (g.lo) { g.push(); g.transform([x, 0, 0], Math.PI / 2); g.slab([[-hd, y], [hd, y], [0, y + h + 0.4]], -0.25, 0.25); g.pop(); continue; }
    for (let i = 0; i < n; i++) for (const e of [-1, 1]) {
      const za = e * (hd - i * sw), zb = e * (hd - (i + 1) * sw), top = y + (i + 1) * sh + 0.35;
      g.m(mat); g.b(x - 0.25, y + i * sh - 0.3, za, x + 0.25, top, zb, { ch: 0, skip: 'y' });
      if (g.hi) { g.m('trim'); g.c(0.85); g.b(x - 0.3, top, za + e * 0.04, x + 0.3, top + 0.08, zb, { ch: 0, skip: 'y' }); g.c(0.95); }
    }
  }
}

function dormer(g, x, zf, y, w, h, depth, o) {
  // front at z = zf facing +z
  g.in(x, y, zf, 0, () => {
    const win = hole(0, 0.35, w * 0.55, h - 0.6);
    g.m(o.wall); g.c(1);
    if (g.lo) { g.b(-w / 2, -1, -depth, w / 2, h, 0, 'yz'); windowIn(g, win, { flat: true, group: o.grp, mat: o.win }); }
    else {
      wall(g, -w / 2, w / 2, -0.6, h, [win], 0.15);
      windowIn(g, win, { depth: 0.15, group: o.grp, mat: o.win, trim: o.trim || 'timber_dark', tw: 0.1 });
      g.m(o.cheek || o.wall); g.q([w / 2, -1, 0], [w / 2, -1, -depth], [w / 2, h, -depth], [w / 2, h, 0]); g.q([-w / 2, -1, -depth], [-w / 2, -1, 0], [-w / 2, h, 0], [-w / 2, h, -depth]);
    }
    g.in(0, 0, -depth / 2, -Math.PI / 2, () => gableRoof(g, depth, w, h, w * 0.75, { mat: o.roof, gable: o.wall, gableSide: 1, over: 0.2, verge: 0.25, sag: 0.04, ice: false, barge: 'timber_dark', thick: 0.1 }));
    if (o.finial && !g.lo) finial(g, 0, h + w * 0.75, 0.2, 0.6);
  });
}

function turret(g, x, z, y0, y1, r, o) {
  const seg = g.lo ? 6 : g.hi ? 14 : 8;
  g.m(o.wall); g.c(1);
  if (o.corbel) { g.m('trim'); g.c(0.85); g.rev(g.lo ? [[0.1, y0 - 1.8], [r, y0]] : [[0.15, y0 - 2], [r * 0.4, y0 - 1.5], [r * 0.45, y0 - 1.3], [r * 0.7, y0 - 0.9], [r * 0.75, y0 - 0.7], [r, y0 - 0.2], [r * 1.04, y0]], seg, { x, z }); g.m(o.wall); g.c(1); }
  g.rev([[r, o.corbel ? y0 : FOOT], [r, y1]], seg, { x, z });
  if (!g.lo) { g.m('trim'); g.c(0.85); g.rev([[r, y1 - 0.3], [r + 0.1, y1 - 0.2], [r + 0.1, y1]], seg, { x, z }); }
  const n = o.wins ?? 2;
  for (let i = 0; i < n; i++) for (let y = Math.max(y0, 0) + 1.2; y < y1 - 1.6; y += 3.1) {
    const a = (o.face ?? 0) + (i - (n - 1) / 2) * 1.3;
    g.in(x + Math.sin(a) * (r - 0.02), 0, z + Math.cos(a) * (r - 0.02), a, () => windowIn(g, hole(0, y, 0.6, 1.1), { flat: true, group: o.grp, mat: o.win || 'window_lead', tw: 0.1 }));
  }
  g.push(); g.translate(x, y1, z); if (o.bend) g.rotateZ(o.bend);
  spire(g, 0, -0.05, 0, r + 0.3, r * (o.tall || 3.2), { mat: o.roof, flare: 0.8, seg });
  g.pop();
}

function shopFront(g, cx, w, o) {
  // projecting bay window with painted fascia
  const d = 0.55, y0 = 0.7, y1 = 2.6, hw = w / 2, c = Math.min(0.5, w * 0.18);
  const P = [[cx - hw, 0], [cx - hw + c, d], [cx + hw - c, d], [cx + hw, 0]];
  g.m(o.paint); g.c(1);
  g.prism(P.map(([x, z]) => [x, z]), -0.3, y0, { top: false });
  for (let i = 0; i < 3; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az);
    g.push(); g.transform([ax, 0, az], Math.atan2(-(bz - az), bx - ax));
    g.m('window_shop'); g.group = o.grp; g.pane(0, y0, L, y1, 0); g.group = 0;
    if (!g.lo) { g.m(o.paint); g.b(-0.05, y0, -0.05, 0.06, y1, 0.06, 0); g.b(-0.05, y0 - 0.08, -0.05, L + 0.05, y0 + 0.02, 0.1, 0.01); }
    g.pop();
  }
  g.m(o.paint); g.prism(P.map(([x, z]) => [x, z + 0.06]), y1, y1 + 0.15, { bottom: true });
  if (g.hi) { g.c(0.75); g.b(cx - hw + c + 0.15, 0.15, d, cx + hw - c - 0.15, y0 - 0.15, d + 0.03, 0.01); g.c(1); for (const [x, z] of P) g.b(x - 0.07, -0.3, z - 0.07, x + 0.07, y0, z + 0.07, 0.01); }
  if (!g.lo) { g.m('lead'); g.qo([P[1][0], y1 + 0.15, d + 0.06], [P[2][0], y1 + 0.15, d + 0.06], [P[3][0], y1 + 0.5, 0], [P[0][0], y1 + 0.5, 0], [0, 1, 1]); g.t3([P[0][0], y1 + 0.15, 0], [P[1][0], y1 + 0.15, d + 0.06], [P[0][0], y1 + 0.5, 0], [-1, 1, 0]); g.t3([P[3][0], y1 + 0.15, 0], [P[2][0], y1 + 0.15, d + 0.06], [P[3][0], y1 + 0.5, 0], [1, 1, 0]); }
}

function awning(g, cx, w, y, col) {
  const n = Math.max(4, Math.round(w / 0.45));
  for (let i = 0; i < n; i++) {
    const a = cx - w / 2 + (i * w) / n, b = a + w / n;
    g.m('cloth'); if (i % 2) g.c(0.6, 0.56, 0.48); else g.c(...col);
    g.surf(1, g.hi ? 3 : 1, (u, v) => [lerp(a, b, u), y - (1 - v) * 0.7 - Math.sin(v * Math.PI) * 0.06, 0.1 + (1 - v) * 1.5], { pv: (u, v) => g.anim(AN.CANVAS, i, 0.5, 1 - v) });
    g.anim(AN.CANVAS, i, 0.8, 1); g.t3([a, y - 0.7, 1.6], [b, y - 0.7, 1.6], [(a + b) / 2, y - 0.95, 1.6], [0, 0, 1]); g.still();
  }
  g.c(1);
}

/**
 * spec: { seed, w, d, floors, style:'stone'|'harl'|'timber'|'board', wall, upper, roof, gableFront, crow, dormers, turret, wing, shop, jetty, lean, chimneys }
 * Returns metadata in `out`: flues, lamps, door, top, wins.
 */
export function cottage(g, sp, out = {}) {
  const R = rng(sp.seed), grp = sp.grp ?? 0;
  out.flues = []; out.lamps = []; out.wins = [];
  const front = !!sp.gableFront; // ridge perpendicular to the street
  // build in a canonical frame with the ridge along x; rotate afterwards
  const W = front ? sp.d : sp.w, D = front ? sp.w : sp.d;
  const fh = sp.fh || [3.1, 2.8, 2.7, 2.6], floors = sp.floors;
  const ys = [0]; for (let i = 0; i < floors; i++) ys.push(ys[i] + fh[Math.min(i, fh.length - 1)]);
  const H = ys[floors], rise = sp.rise || (D / 2) * (sp.pitch || R.range(1.15, 1.6));
  const jet = sp.style === 'timber' ? (sp.jetty ?? 0.4) : 0;
  const winMat = sp.win || (sp.style === 'timber' ? 'window_lead' : R() < 0.5 ? 'window' : 'window_lead');
  const fstyle = R.int(0, 2), shutters = sp.style !== 'timber' && R() < 0.45, boxes = R() < 0.4;
  const paint = sp.paint || 'paint';
  const frontSide = front ? 1 : 0; // canonical side facing the street
  const doorAt = sp.doorAt ?? R.range(-0.25, 0.25);

  g.push(); if (front) g.rotateY(-Math.PI / 2);
  const rec = (list, p) => { if (g.first) list.push(g.tp(...p)); };

  // plinth
  g.m(sp.plinth || 'rubble_dark'); g.c(0.9); g.shift();
  g.b(-W / 2 - 0.08, FOOT, -D / 2 - 0.08, W / 2 + 0.08, 0.35, D / 2 + 0.08, { ch: 0.04, skip: 'y' });

  for (let f = 0; f < floors; f++) {
    const e = jet * f, w = W + e * 2 * (front ? 1 : 0.5), d = D + e * 2, y0 = ys[f], y1 = ys[f + 1];
    const mat = f === 0 ? sp.wall : sp.upper || sp.wall, timbered = (sp.style === 'timber' && (f > 0 || sp.allTimber));
    if (f > 0 && jet > 0) { g.m('timber_dark'); g.c(1); g.b(-w / 2 - 0.05, y0 - 0.22, -d / 2 - 0.05, w / 2 + 0.05, y0 + 0.02, d / 2 + 0.05, { ch: 0.03, grain: true });
      if (g.hi) for (let x = -w / 2 + 0.3; x < w / 2; x += 0.6) for (const s of [-1, 1]) g.b(x - 0.07, y0 - 0.4, s * (d / 2 - jet - 0.1), x + 0.07, y0 - 0.22, s * d / 2, { ch: 0, skip: 'Y' }); }
    sides(g, w, d, (i, L) => {
      const isF = i === frontSide, r = rng(sp.seed * 31 + f * 7 + i);
      const hs = [];
      let n = Math.max(1, Math.floor((L - 0.8) / (sp.bay || 2.7))); if (sp.doorAt === 0 && isF && n % 2 === 0) n++; const bw = (L - 0.8) / n;
      const big = f === 0 && isF && sp.bigWin; const ww = big ? Math.min(2.2, bw * 0.66) : timbered ? Math.min(1.5, bw * 0.55) : Math.min(1.15, bw * 0.45), wh = big ? 1.7 : f === 0 ? 1.45 : 1.3, sill = y0 + (f === 0 ? (big ? 0.9 : 1.0) : 0.85);
      let doorI = -1;
      if (f === 0 && isF) doorI = clamp(Math.floor((doorAt + 0.5) * n), 0, n - 1);
      if (f === 0 && isF && sp.shop) {
        const dx = L / 2 - 1.5 - (sp.shopLeft ? L - 3 : 0), dh = hole(n > 2 && sp.centreDoor ? 0 : dx, 0.15, 1.3, 2.4, { door: true });
        hs.push(dh);
        const spans = sp.centreDoor && n > 2 ? [[-L / 2 + 0.6, -1.2], [1.2, L / 2 - 0.6]] : sp.shopLeft ? [[dx + 1.2, L / 2 - 0.6]] : [[-L / 2 + 0.6, dx - 1.2]];
        for (const [a, b] of spans) if (b - a > 1.2) { shopFront(g, (a + b) / 2, b - a, { paint, grp }); rec(out.wins, [(a + b) / 2, 1.7, 0.8]); if (sp.awning && !g.lo) awning(g, (a + b) / 2, b - a, 2.95, sp.awning); }
      } else for (let k = 0; k < n; k++) {
        const cx = -L / 2 + 0.4 + (k + 0.5) * bw + (sp.regular ? 0 : r.range(-0.2, 0.2));
        if (k === doorI) { hs.push(hole(cx, 0.15, sp.doorW || 1.15, 2.25, { door: true })); continue; }
        if (!isF && r() < (i % 2 && !front ? 0.5 : 0.22)) continue;
        if (isF && f > 0 && r() < 0.1) continue;
        if (isF && f === 1 && sp.sign && !sp.shop && Math.abs(cx) < 2.2 && sp.signGap) continue;
        if (isF && f >= 1 && sp.cross && Math.abs(cx - (sp.cross.x || 0)) < (sp.cross.w || 5) / 2 + 0.6) continue;
        if (sp.blank && sp.blank.includes(i)) continue;
        hs.push(hole(cx, sill + r.range(-0.05, 0.05), ww * r.range(0.85, 1.1), wh));
      }
      g.m(mat); g.c(sp.tint ?? 1); g.uo = sp.seed * 1.3 + i; g.vo = 0;
      const base = f === 0 ? 0 : y0;
      if (g.lo) { wall(g, -L / 2, L / 2, base, y1); for (const h of hs) if (!h.door) windowIn(g, h, { flat: true, group: grp, mat: winMat }); else doorIn(g, h, { flat: true }); }
      else if (g.lod === 1 && !sp.hero) { wall(g, -L / 2, L / 2, base, y1); for (const h of hs) h.door ? doorIn(g, h, { flat: true, mat: paint, trim: timbered ? 'timber_dark' : 'trim' }) : windowIn(g, h, { flat: true, group: grp, mat: winMat, tw: 0.14, trim: timbered ? null : 'trim' }); }
      else {
        wall(g, -L / 2, L / 2, base, y1, hs, timbered ? 0.12 : 0.22, timbered ? { reveal: 'timber_dark' } : {});
        for (const h of hs) {
          if (h.door) { doorIn(g, h, { depth: 0.2, mat: sp.doorMat || paint, trim: timbered ? 'timber_dark' : 'trim', tw: 0.18, double: h.w > 1.5, stepDown: 2.5 }); if (sp.arch) { g.m(mat); archFill(g, h, 0.5, 0.2, { ring: 'trim', pointed: sp.arch === 2 }); } }
          else windowIn(g, h, { depth: timbered ? 0.12 : 0.22, group: grp, mat: winMat, trim: timbered ? 'timber_dark' : 'trim', tw: timbered ? 0.08 : 0.16, surround: !timbered, mullion: timbered || big ? 'timber_dark' : undefined, shutters: shutters && isF && bw > ww * 2.1, shutterMat: paint, box: boxes && isF && f === 0 });
        }
        if (timbered) framing(g, L, y0, y1, hs, r, fstyle);
      }
      for (const h of hs) { if (h.door) { if (g.first) { out.door = g.tp(h.cx, 0, 1.2); } } else rec(out.wins, [h.cx, h.y0 + h.h / 2, 0.6]); }
      if (f === 0 && isF) {
        const dh = hs.find((h) => h.door);
        if (sp.shop) {
          const sw = Math.min(L - 1.2, 6.5);
          if (typeof sp.shop === 'string') { const sy = Math.max(3.35, y1 - 0.1) + (sp.signUp || 0), sh = Math.min(0.85, sw / 4.4); g.m(paint); g.c(0.9); g.b(-L / 2 + 0.3, sy - sh / 2 - 0.08, -0.05, L / 2 - 0.3, sy + sh / 2 + 0.08, 0.68 + jet, 0.02); if (!g.lo) for (const e of [-1, 1]) g.b(e * (L / 2 - 0.4) - 0.14, -0.3, -0.05, e * (L / 2 - 0.4) + 0.14, sy, 0.3, 0.02); g.c(1); signBoard(g, sp.shop, 0, sy, sw, 0.74 + jet, { h: sh }); if (!g.lo) hangingSign(g, sp.shop, (sp.shopLeft ? 1 : -1) * (L / 2 - 0.3), y1 + 1.6, jet + 0.05, 0.95); }
          else { g.m(paint); g.c(1); g.b(-L / 2 + 0.4, 2.95, 0, L / 2 - 0.4, 3.35, 0.7, 0.02); if (g.hi) { g.m('lining'); g.c(0.8); g.q([-L / 2 + 0.6, 3.13, 0.705], [L / 2 - 0.6, 3.13, 0.705], [L / 2 - 0.6, 3.17, 0.705], [-L / 2 + 0.6, 3.17, 0.705]); g.c(1); } }
        } else if (sp.sign) { signBoard(g, sp.sign, dh ? clamp(dh.cx, -L / 2 + 2.6, L / 2 - 2.6) : 0, y1 + 0.3, Math.min(sp.signW || 5, L - 1), 0.15 + jet, { h: 0.85 }); if (!g.lo) hangingSign(g, sp.sign, L / 2 - 0.4, y1 + 1.8, jet + 0.05, 1.1); }
        if (dh && (sp.lamp || sp.shop || sp.sign)) { const lx = dh.cx + (dh.cx > 0 ? -1 : 1) * (dh.w / 2 + 0.45) * (sp.shop ? -1 : 1); const l = wallLamp(g, clamp(lx, -L / 2 + 0.2, L / 2 - 0.2), 2.75, 0.02, grp); rec(out.lamps, l); }
        if (dh && sp.porch && !g.lo) { g.m('timber_dark'); for (const s of [-1, 1]) g.beam([dh.cx + s * 0.95, -1, 1.3], [dh.cx + s * 0.95, 2.5, 1.3], 0.14); g.in(dh.cx, 0, 0.75, -Math.PI / 2, () => gableRoof(g, 1.6, 2.1, 2.55, 1.0, { mat: sp.roof === 'thatch' ? 'shingle' : sp.roof, gable: 'planks', gableSide: 1, over: 0.15, verge: 0.15, ice: false, thick: 0.1 })); }
      }
      if (f === 0 && sp.ivy && i === (sp.ivy % 4) && !(isF && sp.shop)) ivy(g, r.range(-L / 4, L / 4), 0, L * 0.5, Math.min(H + 1, 6), { avoid: hs, mat: sp.ivy > 4 ? 'creeper' : 'ivy' });
    });
    if (f === 0 && !timbered && sp.style !== 'board' && sp.quoins !== false && (sp.quoins || sp.hero)) for (const sx of [-1, 1]) for (const sz of [-1, 1]) quoins(g, sx * w / 2, sz * d / 2, 0.35, sp.style === 'timber' ? y1 : H, sx, sz);
  }

  // ---- roof ----
  const e = jet * (floors - 1), RW = W + e * (front ? 1 : 0.5), RD = D + e * 2, upper = sp.upper || sp.wall;
  const gh = RD > 4.5 && rise > 2.6 ? [hole(0, H + 0.5, 0.8, 1.05)] : [];
  let roof;
  if (sp.roof === 'thatch') {
    roof = thatchRoof(g, RW, RD, H + 0.2, rise, { over: 0.55, th: 0.38, sag: 0.2, seed: sp.seed, hip: sp.hip || 0 });
    g.m(upper); g.c(1);
    for (const s of [1, -1]) { g.push(); g.transform([s * RW / 2, 0, 0], s * Math.PI / 2); const hs = s > 0 || !front ? gh : []; if (g.lo) g.t3([-RD / 2, H, 0], [RD / 2, H, 0], [0, H + rise, 0]); else { wall(g, -RD / 2, RD / 2, H - 0.01, H + rise, hs, 0.15, { top: (x) => roof.Y(s * RW / 2, Math.abs(x)) - 0.15, n: 4, kx: [0] }); for (const h of hs) windowIn(g, h, { depth: 0.15, group: grp, mat: winMat, tw: 0.1 }); } g.pop(); }
    g.b(-RW / 2 + 0.02, H - 0.05, -RD / 2 + 0.02, RW / 2 - 0.02, H + 0.3, RD / 2 - 0.02, 'yY');
  } else {
    const crow = sp.crow;
    roof = gableRoof(g, RW, RD, H, rise, { mat: sp.roof, gable: upper, over: crow ? 0.15 : 0.4, verge: crow ? -0.2 : 0.35, sag: sp.sag ?? R.range(0.12, 0.35), flare: sp.flare ?? (crow ? 0 : R.range(0, 0.5)), seed: sp.seed, mossy: 0.5,
      gableHoles: () => gh, group: grp, win: { mat: winMat, tw: 0.12, trim: sp.style === 'timber' ? 'timber_dark' : 'trim' }, barge: sp.style === 'timber' || sp.style === 'board' ? 'timber_dark' : undefined, rafters: !!sp.hero });
    if (crow) crowSteps(g, RW, RD, H, rise, upper);
    if (sp.style === 'timber' && g.hi) for (const s of [1, -1]) { g.push(); g.transform([s * RW / 2, 0, 0], s * Math.PI / 2); g.m('timber_dark'); g.beam([-RD / 2, H + 0.1, 0.04], [RD / 2, H + 0.1, 0.04], 0.1, 0.2, { ch: 0 }); for (const x of [-0.6, 0.6, -1.8, 1.8]) if (Math.abs(x) < RD / 2 - 0.5) g.beam([x, H, 0.04], [x, roof.Y(s * RW / 2, Math.abs(x)) - 0.2, 0.04], 0.15, 0.1, { ch: 0, up: [0, 0, 1] }); g.beam([-1.2, H + 1.9, 0.04], [1.2, H + 1.9, 0.04], 0.1, 0.16, { ch: 0 }); g.pop(); }
    if (!crow && !g.lo && (sp.style === 'timber' || sp.hero)) for (const s of [-1, 1]) finial(g, s * (RW / 2 + 0.3), H + rise - 0.1, 0, 0.9);
  }
  // dormers
  const nd = sp.dormers ?? 0;
  if (nd && sp.roof !== 'thatch') for (let i = 0; i < nd; i++) {
    const x = nd === 1 ? R.range(-0.5, 0.5) : lerp(-RW / 2 + 1.8, RW / 2 - 1.8, i / (nd - 1)), dw = 1.7;
    for (const s of sp.dormerBoth ? [1, -1] : [1]) if (!(sp.cross && s > 0 && Math.abs(x - (sp.cross.x || 0)) < (sp.cross.w || 5) / 2 + 1)) g.in(0, 0, 0, s > 0 ? 0 : Math.PI, () => dormer(g, x, RD / 2 - 0.5, H + 0.35, dw, 1.7, Math.min(3.2, RD / 2 - 0.4), { wall: upper, cheek: 'planks_dark', roof: sp.roof, grp, win: winMat, finial: sp.hero }));
  }
  // chimneys
  const nc = sp.chimneys ?? (W > 9 ? 2 : 1), cmat = sp.cmat || (sp.wall.startsWith('harl') ? sp.wall : R() < 0.3 ? 'brick_old' : 'rubble');
  const cside = R.sign();
  for (let i = 0; i < nc; i++) {
    const tall = H + rise + R.range(1.2, 2.8), cw = R.range(1.0, 1.8), pots = R.int(1, 3);
    let x, z;
    if (i === 0 && !front) { x = cside * (RW / 2 - 0.35); z = R.range(-0.3, 0.3); }
    else if (i === 0) { x = -RW / 2 + 0.4; z = 0; }
    else if (i === 1 && !front && W > 8) { x = -cside * (RW / 2 - 0.35); z = 0; }
    else { x = R.range(-RW / 4, RW / 4); z = -RD * 0.18; }
    const lean = R.range(-0.07, 0.07) * (sp.wonk ?? 1);
    g.push(); g.translate(x, H, z); g.rotateZ(lean); g.rotateY(Math.PI / 2);
    const top = chimney(g, 0, 0, i < 2 && Math.abs(x) > RW / 2 - 1 ? -H + (sp.breast ? -2 : 0) : 0, tall - H, { mat: cmat, w: cw, d: 0.8, pots, potH: R.range(0.55, 1.0) });
    rec(out.flues, top); g.pop();
  }
  g.pop();

  // ---- attachments in street frame ----
  const hw = sp.w / 2, hd = sp.d / 2;
  if (sp.turret) {
    const t = sp.turret, sx = t.side || 1;
    turret(g, sx * (hw - 0.1), hd - 0.3, t.ground ? 0 : ys[Math.min(1, floors)] + (t.lift || 0), H + (t.up ?? 2.5), t.r || 1.4, { wall: t.wall || sp.wall, roof: sp.roof === 'thatch' ? 'slate' : sp.roof, corbel: !t.ground, grp, face: sx * 0.78, bend: t.bend || 0, tall: t.tall, win: winMat });
  }
  if (sp.cross) { // projecting front gable
    const cw = sp.cross.w || 5, cx = sp.cross.x || 0, cd = 4, zf = hd + e + (sp.cross.out ?? 0.5), y0 = sp.cross.ground ? 0 : ys[1] || 0, ch = H + (sp.cross.up ?? 0.6);
    g.in(cx, 0, zf - cd / 2, -Math.PI / 2, () => {
      sides(g, cd, cw, (i, L) => { if (i === 3) return; g.m(upper); g.c(1); const hs = i === 1 ? [hole(0, (ys[1] || 0) + 0.85, 1.8, 1.4)] : [];
        if (g.lo) wall(g, -L / 2, L / 2, y0, ch); else wall(g, -L / 2, L / 2, y0, ch, hs, 0.12);
        for (const h of hs) { windowIn(g, h, { flat: g.lo, depth: 0.12, group: grp, mat: winMat, trim: 'timber_dark', tw: 0.1, mullion: 'timber_dark' }); rec(out.wins, [0, h.y0 + 0.7, 0.6]); }
        if (sp.style === 'timber' && i === 1) framing(g, L, y0, ch, hs, R, fstyle); });
      g.m('timber_dark'); g.b(-cd / 2, y0 - 0.25, -cw / 2 - 0.05, cd / 2 + 0.05, y0, cw / 2 + 0.05, 0.03); if (!g.lo) for (const z of [-cw / 2 + 0.3, cw / 2 - 0.3]) g.beam([cd / 2 - 1.2, y0 - 1.3, z], [cd / 2 - 0.1, y0 - 0.2, z], 0.16);
      gableRoof(g, cd, cw, ch, cw * 0.95, { mat: sp.roof === 'thatch' ? 'slate' : sp.roof, gable: upper, gableSide: 1, over: 0.35, verge: 0.45, sag: 0.1, flare: 0.4, barge: 'timber_dark', gableHoles: () => [hole(0, ch + 0.5, 0.8, 1.1)], group: grp, win: { mat: winMat, tw: 0.1, trim: 'timber_dark' } });
      if (!g.lo) finial(g, cd / 2 + 0.4, ch + cw * 0.95 - 0.1, 0, 1.2);
    });
  }
  if (sp.wing) { // cross wing or rear outshot
    const wg = sp.wing, ww = wg.w || 5, wd = wg.d || 5, wh = wg.h || ys[Math.min(floors, wg.floors || 1)];
    const x = wg.x ?? hw - ww / 2, z = wg.z ?? -hd - wd / 2 + 0.5;
    g.in(x, 0, z, wg.rot || 0, () => {
      g.m('rubble_dark'); g.c(0.9); g.b(-ww / 2 - 0.06, FOOT, -wd / 2 - 0.06, ww / 2 + 0.06, 0.3, wd / 2 + 0.06, { ch: 0, skip: 'y' });
      sides(g, ww, wd, (i, L) => { const hs = []; for (let y = 1; y < wh - 1.5; y += 2.9) if (i !== (wg.hide ?? 0)) hs.push(hole(0, y, 1.0, 1.25)); g.m(wg.wall || sp.wall); g.c(1); g.shift();
        if (g.hi) { wall(g, -L / 2, L / 2, 0, wh, hs, 0.2); for (const h of hs) windowIn(g, h, { depth: 0.2, group: grp, mat: winMat, tw: 0.14 }); } else { wall(g, -L / 2, L / 2, 0, wh); for (const h of hs) windowIn(g, h, { flat: true, group: grp, mat: winMat, tw: 0.14 }); }
        for (const h of hs) rec(out.wins, [0, h.y0 + 0.6, 0.6]); });
      const rm = wg.roof || (sp.roof === 'thatch' ? 'slate' : sp.roof);
      g.in(0, 0, 0, Math.PI / 2, () => gableRoof(g, wd, ww, wh, (ww / 2) * 1.35, { mat: rm, gable: wg.wall || sp.wall, over: 0.3, verge: 0.3, sag: 0.15, mossy: 0.5, ice: !!sp.hero }));
      if (wg.chimney) rec(out.flues, chimney(g, 0, -wd / 2 + 0.4, wh, wh + ww * 0.68 + 1.3, { mat: cmat, w: 1.1 }));
    });
  }
  if (sp.leanto && !g.lo) {
    const s = sp.leanto; g.in(s * hw, 0, -0.5, s * Math.PI / 2, () => {
      g.m('timber_grey'); for (const x of [-1.6, 1.6]) g.beam([x, -1.5, 1.6], [x, 2.1, 1.6], 0.14);
      g.m('shingle'); g.c(0.9); g.qo([-1.9, 2.1, 1.9], [1.9, 2.1, 1.9], [1.9, 2.9, 0], [-1.9, 2.9, 0], [0, 1, 0]); g.m('planks_dark'); g.qo([-1.9, 2.05, 1.9], [1.9, 2.05, 1.9], [1.9, 2.85, 0], [-1.9, 2.85, 0], [0, -1, 0]);
      g.in(0, -0.1, 0.5, 0, () => woodpile(g, 2.8, 1.4, 0.6));
    });
  }
  out.H = H; out.top = H + rise; out.hw = hw + e; out.hd = hd + e;
  // crookedness
  const k = sp.wonk ?? 1, r2 = rng(sp.seed + 99);
  const warp = { leanX: r2.range(-0.6, 0.6) * k * (H / 6), leanZ: r2.range(-0.1, 0.5) * k * (H / 6), twist: r2.range(-0.05, 0.05) * k, h: H + rise, bulge: 0.015 * k };
  if (k > 0) { crook(g, warp); if (g.first) { out.flues = out.flues.map((p) => crookPt(p, warp)); out.wins = out.wins.map((p) => crookPt(p, warp)); out.lamps = out.lamps.map((p) => crookPt(p, warp)); } }
  return out;
}

/** Catalogue of instanced archetypes. */
export function archetypes() {
  const R = rng('hogsmeade-types'), A = [];
  const stone = ['rubble', 'rubble_warm', 'rubble_dark', 'rubble'], harl = ['harl', 'harl_ochre', 'harl_rose', 'harl_grey', 'harl'], slate = ['slate', 'slate', 'slate_green', 'slate_purple'];
  const add_ = (o) => A.push({ seed: 100 + A.length * 17, cls: 'house', ...o });
  // low cottages
  add_({ cls: 'cot', w: 8, d: 5.5, floors: 1, style: 'stone', wall: 'rubble', roof: 'thatch', chimneys: 2, fh: [2.9] });
  add_({ cls: 'cot', w: 9, d: 5.5, floors: 1, style: 'harl', wall: 'harl', roof: 'thatch', chimneys: 2, hip: 0.25, fh: [2.9], leanto: 1 });
  add_({ cls: 'cot', w: 8.5, d: 6, floors: 1, style: 'stone', wall: 'rubble_warm', roof: 'slate', dormers: 2, chimneys: 2, fh: [3.2] });
  add_({ cls: 'cot', w: 7, d: 5.5, floors: 1, style: 'stone', wall: 'rubble_old', roof: 'stoneflag', dormers: 1, porch: true, fh: [3.2], pitch: 1.1 });
  add_({ cls: 'cot', w: 10, d: 6, floors: 1, style: 'stone', wall: 'rubble_dark', roof: 'slate_green', dormers: 2, crow: true, chimneys: 2, fh: [3.3], wing: { w: 4.5, d: 4 } });
  add_({ cls: 'cot', w: 6.5, d: 5.5, floors: 1, style: 'board', wall: 'boards', roof: 'shingle', fh: [3.0], pitch: 1.5, cmat: 'rubble' });
  // two-storey houses
  add_({ w: 8, d: 6.5, floors: 2, style: 'stone', wall: 'rubble', roof: 'slate', dormers: 1, quoins: true });
  add_({ w: 9, d: 6.5, floors: 2, style: 'harl', wall: 'harl', roof: 'slate_purple', crow: true, chimneys: 2, ivy: 2 });
  add_({ w: 7, d: 8, floors: 2, style: 'stone', wall: 'rubble_dark', roof: 'slate', gableFront: true, crow: true, pitch: 1.5, lamp: true });
  add_({ w: 11, d: 6.5, floors: 2, style: 'stone', wall: 'rubble', roof: 'stoneflag', dormers: 3, chimneys: 2, pitch: 1.2 });
  add_({ w: 7.5, d: 6.5, floors: 2, style: 'timber', wall: 'rubble', upper: 'daub', roof: 'shingle', dormers: 1 });
  add_({ w: 6, d: 8, floors: 2, style: 'timber', wall: 'rubble_warm', upper: 'daub', roof: 'slate', gableFront: true, pitch: 1.7 });
  add_({ w: 6.5, d: 8, floors: 2, style: 'harl', wall: 'harl_rose', roof: 'slate', gableFront: true, pitch: 1.6, lamp: true, wonk: 1.3 });
  add_({ w: 10, d: 7, floors: 2, style: 'stone', wall: 'rubble_warm', roof: 'slate', dormers: 2, wing: { w: 5, d: 5, floors: 2, x: -2.5 }, chimneys: 2 });
  add_({ w: 8, d: 6, floors: 2, style: 'stone', wall: 'rubble_warm', roof: 'thatch', chimneys: 2, fh: [2.9, 2.5] });
  add_({ w: 7, d: 6.5, floors: 2, style: 'timber', wall: 'rubble_dark', upper: 'harl_ochre', roof: 'shingle', turret: { side: -1, r: 1.2, up: 1.5, bend: 0.06 } });
  add_({ w: 8.5, d: 6.5, floors: 2, style: 'board', wall: 'rubble', upper: 'boards_grey', roof: 'shingle', dormers: 2, leanto: -1 });
  // tall narrow town houses for the core
  add_({ cls: 'tall', w: 6, d: 8.5, floors: 3, style: 'timber', wall: 'rubble', upper: 'daub', roof: 'slate', gableFront: true, shop: true, pitch: 1.8, fh: [3.5, 2.8, 2.6], wonk: 1.4 });
  add_({ cls: 'tall', w: 7, d: 8, floors: 3, style: 'harl', wall: 'harl_ochre', roof: 'slate_green', gableFront: true, shop: true, shopLeft: true, crow: true, fh: [3.5, 2.9, 2.7] });
  add_({ cls: 'tall', w: 9, d: 7.5, floors: 3, style: 'timber', wall: 'rubble_warm', upper: 'harl', roof: 'slate_purple', shop: true, centreDoor: true, dormers: 2, fh: [3.5, 2.8, 2.6], awning: [0.35, 0.08, 0.06] });
  add_({ cls: 'tall', w: 7.5, d: 7.5, floors: 3, style: 'stone', wall: 'rubble', roof: 'slate', turret: { side: 1, r: 1.4, up: 2.5, tall: 3.6 }, dormers: 1, quoins: true, lamp: true });
  add_({ cls: 'tall', w: 5.5, d: 7, floors: 4, style: 'timber', wall: 'rubble_dark', upper: 'daub', roof: 'shingle', gableFront: true, pitch: 2.0, jetty: 0.3, wonk: 1.6, fh: [3.2, 2.7, 2.6, 2.5], lamp: true });
  add_({ cls: 'tall', w: 8, d: 7, floors: 3, style: 'harl', wall: 'harl_grey', roof: 'tiles', shop: true, dormers: 2, fh: [3.5, 2.8, 2.6], awning: [0.08, 0.16, 0.12], chimneys: 2 });
  add_({ cls: 'tall', w: 6.5, d: 7.5, floors: 3, style: 'stone', wall: 'rubble_warm', upper: 'rubble_warm', roof: 'slate', gableFront: true, pitch: 1.9, wonk: 1.3, chimneys: 2, turret: { side: -1, r: 1.1, up: 1.8, bend: -0.08 } });
  add_({ cls: 'tall', w: 10, d: 7, floors: 3, style: 'timber', wall: 'rubble', upper: 'daub', roof: 'slate', cross: { w: 4.5, x: -1.8 }, dormers: 2, chimneys: 2, lamp: true, fh: [3.3, 2.8, 2.6] });
  return A;
}

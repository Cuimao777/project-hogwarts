// Stone flights: worn treads, moulded stringers, ribbed and haunched soffits, balustrades.
import { loft, stationsOf, stAt, balustrade, newel, post, MAT } from './kit.js';
import { v3, clamp, lerp, rng, hashString, TAU, archFn, curve } from '../../core/geo.js';
const ARCH = archFn(0.8);

export function flightStyle(f) {
  const R = rng(hashString(f.key));
  if (f.a === 0) return { rail: 1, tread: 'well_marble', body: 'well_body', trim: MAT.trim2, solid: true, carpet: f.kind === 'grand' };
  if (f.moving) return { rail: f.kind === 'sweep' ? 1 : 0, tread: 'well_tread2', body: 'well_body2', trim: MAT.trim2, mech: true, soffit: 'barrel' };
  if (f.kind === 'sweep') return { rail: 1, tread: MAT.tread, body: 'well_body', trim: MAT.trim, soffit: 'vault' };
  if (f.a >= 9) return { rail: R() < 0.5 ? 0 : 1, tread: MAT.tread, body: 'well_body', trim: MAT.trim, soffit: f.kind === 'grand' ? 'vault' : 'barrel' };
  return { rail: f.kind === 'grand' ? 0 : R.pick([0, 1, 2]), tread: MAT.tread, body: 'well_body', trim: MAT.trim, soffit: f.kind === 'grand' ? 'barrel' : R() < 0.5 ? 'steps' : 'vault' };
}

/**
 * Build flight f in its local frame. o.depth(s) -> extra soffit depth allowed below the slab at s.
 * o.lamps: array to receive lamp positions.
 */
export function buildFlight(g, f, o = {}) {
  const sh = f.sh, st = o.style || flightStyle(f), lod = g.lod, R = rng(hashString(f.key) + 1);
  const hw = sh.hw, kw = 0.28, iw = hw - kw, TH = st.mech ? 0.56 : 0.62;
  const P = (s, off, dy = 0) => { const q = sh.at(clamp(s, 0, sh.len)); return [q[0] + q[4] * off, q[1] + dy, q[2] - q[3] * off]; };
  const extra = o.depth || (() => 0);

  // ---- treads
  for (const p of sh.parts) {
    if (p.flat) {
      g.m(st.tread);
      const S = stationsOf(sh, p.s0, p.s0 + p.len, 0.8);
      loft(g, S, [[-iw, 0], [iw, 0]], { ctr: [0, -1] });
      if (st.carpet && !lod) { g.m('wool_red').c(0.9); loft(g, S, [[-iw * 0.55, 0.012], [iw * 0.55, 0.012]], { ctr: [0, -1] }); g.c(1); }
      continue;
    }
    const n = Math.max(2, Math.round(p.dy / (lod ? 0.4 : 0.2))), rise = p.dy / n, run = p.len / n;
    g.m(st.tread);
    for (let i = 0; i < n; i++) {
      const s0 = p.s0 + i * run, s1 = s0 + run, y = p.y0 + (i + 0.5) * rise + rise * 0.25;
      const top = i === n - 1 ? p.y0 + p.dy : y, bot = i === 0 ? p.y0 : p.y0 + (i - 0.5) * rise + rise * 0.25;
      const a = sh.at(s0), b = sh.at(s1);
      const A = (q, off, yy, fw = 0) => [q[0] + q[4] * off + q[3] * fw, yy, q[2] - q[3] * off + q[4] * fw];
      const k = 0.86 + R() * 0.14; g.c(k);
      const uo = R() * 3;
      const nb = [-a[3], 0, -a[4]];
      if (lod) {
        g.face(A(a, -iw, top), A(a, iw, top), A(b, iw, top), A(b, -iw, top), [0, 1, 0]);
        g.face(A(a, -iw, bot), A(a, iw, bot), A(a, iw, top), A(a, -iw, top), nb);
        continue;
      }
      const nose = 0.03;
      const cols = st.carpet ? [-iw, -iw * 0.55, iw * 0.55, iw] : [-iw, iw];
      for (let c = 0; c < cols.length - 1; c++) {
        const x0 = cols[c], x1 = cols[c + 1], carp = st.carpet && c === 1;
        if (carp) g.m('wool_red').c(0.9); else { g.m(st.tread).c(k); g.wear(0.3); }
        g.face(A(a, x0, top, nose), A(a, x1, top, nose), A(b, x1, top, 0.01), A(b, x0, top, 0.01), [0, 1, 0], [[x0 + uo, s0], [x1 + uo, s0], [x1 + uo, s1], [x0 + uo, s1]]);
        g.face(A(a, x0, top - nose), A(a, x1, top - nose), A(a, x1, top, nose), A(a, x0, top, nose), v3.norm([nb[0], 1, nb[2]]));
        g.wear(0);
        const v0 = g.vcount;
        g.face(A(a, x0, bot - 0.02, 0.015), A(a, x1, bot - 0.02, 0.015), A(a, x1, top - nose), A(a, x0, top - nose), nb);
        g.vao(v0, 0.55); g.vao(v0 + 1, 0.55);
      }
    }
    g.c(1);
  }

  // ---- body: stringers and soffit
  const S = stationsOf(sh, 0, sh.len, lod ? 2 : 1.0);
  // finer stations when the soffit depth varies
  const SF = o.depth ? stationsOf(sh, 0, sh.len, lod ? 1.6 : 0.8).flatMap((s, i, arr) => {
    if (!i) return [s]; const a = arr[i - 1], d = s.s - a.s, n = Math.ceil(d / (lod ? 1.6 : 0.8)); const r = [];
    for (let j = 1; j < n; j++) r.push(stAt(sh, a.s + (d * j) / n)); r.push(s); return r;
  }) : S;
  for (const s of SF) s.dep = st.solid ? s.y + 0.05 : TH + extra(s.s);
  const fy = (dy, s) => (dy <= -1 ? -Math.max(s.dep, 0.3) + (dy + 10) : dy);
  // kerb / stringer on each side. dy <= -1 encodes "relative to soffit"
  for (const sg of [-1, 1]) {
    g.m(st.trim);
    const kerb = lod ? [[iw, -0.2], [iw, 0.14], [hw, 0.14], [hw, -0.25]] : [[iw, -0.2], [iw, 0.1], [iw + 0.04, 0.14], [hw - 0.02, 0.14], [hw + 0.05, 0.08], [hw + 0.05, -0.02], [hw, -0.08], [hw, -0.25]];
    loft(g, S, kerb.map(([a, b]) => [a * sg, b]), { ctr: [sg * (hw - kw / 2), -0.05] });
    g.m(st.body);
    for (let i = 0; i < SF.length - 1; i++) {
      const a = SF[i], b = SF[i + 1], o2 = sg * hw;
      const A = [a.x + a.rx * o2, a.z + a.rz * o2], B = [b.x + b.rx * o2, b.z + b.rz * o2];
      const ya = a.y - Math.max(a.dep, 0.3) + 0.12, yb = b.y - Math.max(b.dep, 0.3) + 0.12;
      const v0 = g.vcount;
      g.face([A[0], ya, A[1]], [B[0], yb, B[1]], [B[0], b.y - 0.25, B[1]], [A[0], a.y - 0.25, A[1]], [a.rx * sg, 0, a.rz * sg], [[a.s, ya], [b.s, yb], [b.s, b.y - 0.25], [a.s, a.y - 0.25]]);
      g.vao(v0 + 2, 0.8); g.vao(v0 + 3, 0.8);
    }
    g.m(st.trim);
    loft(g, SF, [[sg * hw, -10 + 0.14], [sg * (hw + 0.04), -10 + 0.1], [sg * (hw + 0.04), -10], [sg * (hw - 0.3), -10], [sg * (hw - 0.34), -10 + 0.1]], { ctr: [sg * (hw - 0.15), -9.8], fy });
  }
  if (!st.solid) {
    const bw = hw - 0.34, kind = st.soffit || 'barrel', rise = kind === 'steps' ? 0.12 : 0.32;
    const dep = (s) => TH + extra(s);
    const Q = (s, t, dy = 0) => { const q = sh.at(clamp(s, 0, sh.len)), o = t * bw; return [q[0] + q[4] * o, q[1] - dep(s) + 0.1 + rise * ARCH(t) + dy, q[2] - q[3] * o]; };
    g.m(MAT.soffit);
    const nv = Math.max(2, SF.length - 1);
    g.surf(lod ? 2 : 6, nv, (u, v) => Q(v * sh.len, u * 2 - 1), { facing: [0, -1, 0], uv: (u, v) => [u * bw * 2, v * sh.len], ao: (u) => 0.55 + 0.4 * (1 - Math.abs(u * 2 - 1)) });
    g.m(st.mech ? 'iron' : 'well_rib');
    const ribP = (pts, w, d) => g.rib(pts, w, d, 'ribS');
    const across = (s, w, d) => ribP(curve(lod ? 2 : 6, (t) => Q(clamp(s, 0.12, sh.len - 0.12), t * 2 - 1, 0.03)), w, d);
    if (kind === 'vault') {
      // quadripartite bays
      const nr = Math.max(2, Math.round(sh.len / (bw * 2.6)));
      for (let i = 0; i <= nr; i++) {
        across((sh.len * i) / nr, 0.24, 0.16);
        if (i === nr || lod) continue;
        const s0 = (sh.len * i) / nr, s1 = (sh.len * (i + 1)) / nr;
        g.c(0.85);
        for (const sg of [-1, 1]) ribP(curve(6, (t) => Q(lerp(s0, s1, t), sg * (t * 2 - 1), 0.04)), 0.15, 0.11);
        g.c(1);
        const c = Q((s0 + s1) / 2, 0, -0.04);
        g.lathe([[0, -0.14], [0.12, -0.08], [0.17, 0], [0.12, 0.08]], { x: c[0], y: c[1], z: c[2], seg: 6 });
      }
    } else if (kind === 'barrel') {
      // barrel vault banded by transverse arches, with a ridge rib
      const nr = Math.max(2, Math.round(sh.len / (st.mech ? 2.3 : 3.4)));
      for (let i = 0; i <= nr; i++) across((sh.len * i) / nr, st.mech ? 0.14 : 0.3, st.mech ? 0.1 : 0.16);
      if (!lod) for (const t of st.mech ? [0] : [-0.5, 0, 0.5]) ribP(SF.map((s) => Q(s.s, t, 0.03)), 0.14, 0.09);
    } else if (!lod && !o.depth) {
      // corbelled courses: the undersides of the treads step down
      g.m('well_body');
      const n = Math.round(sh.len / 0.6);
      for (let i = 0; i < n; i++) {
        const s0 = (sh.len * i) / n, s1 = (sh.len * (i + 1)) / n, a = stAt(sh, s0), b = stAt(sh, s1);
        const y = a.y - dep(s0) + 0.02, yt = b.y - dep(s1) + 0.25;
        const C = (q, o, yy) => [q.x + q.rx * o, yy, q.z + q.rz * o];
        g.c(0.8 + R() * 0.15).ao(0.75);
        g.face(C(a, -bw, y), C(a, bw, y), C(b, bw, y), C(b, -bw, y), [0, -1, 0]);
        g.ao(0.6);
        g.face(C(b, -bw, y), C(b, bw, y), C(b, bw, yt), C(b, -bw, yt), [b.dx, 0, b.dz]);
      }
      g.c(1).ao(1);
    } else if (o.depth) { const nr = Math.max(2, Math.round(sh.len / 3)); for (let i = 0; i <= nr; i++) across((sh.len * i) / nr, 0.26, 0.14); }
    // voussoir band following the haunch on both flanks, and a pendant where a haunch ends in mid air
    if (o.depth) {
      if (!lod) for (const sg of [-1, 1]) {
        g.m('well_rib');
        loft(g, SF, [[sg * hw, -10 + 0.42], [sg * (hw + 0.025), -10 + 0.38], [sg * (hw + 0.025), -10 + 0.14]], { ctr: [0, -9.7], fy: (dy, s) => Math.min(-0.25, fy(dy, s)) });
      }
    }
    // end caps
    for (const [s, d] of [[0, -1], [sh.len, 1]]) {
      const q = stAt(sh, s), dep = Math.max(0.3, TH + extra(s));
      g.m(st.body);
      g.face(P(s, -hw, -dep), P(s, hw, -dep), P(s, hw, 0), P(s, -hw, 0), [q.dx * d, 0, q.dz * d]);
    }
  } else {
    g.m(st.body);
    g.face(P(sh.len, -hw, -sh.rise), P(sh.len, hw, -sh.rise), P(sh.len, hw, 0), P(sh.len, -hw, 0), [sh.at(sh.len)[3], 0, sh.at(sh.len)[4]]);
    // blind panels on the flanks
    if (!lod) {
      g.m(st.trim);
      for (let s = 3.5; s < sh.len - 0.8; s += 1.8) {
        const q = stAt(sh, s); if (q.y < 2.2) continue;
        for (const sg of [-1, 1]) {
          post(g, q, 0, q.y - 0.5, 0.14, 0.08, false, sg * (hw + 0.06));
          post(g, q, 0, 0.35, 0.2, 0.14, true, sg * (hw + 0.1));
        }
      }
    }
  }

  // ---- mechanism trim on moving flights
  if (st.mech) {
    g.m('bronze').c(0.8);
    for (const sg of [-1, 1]) loft(g, S, [[sg * (hw + 0.012), -0.36], [sg * (hw + 0.03), -0.33], [sg * (hw + 0.03), -0.27], [sg * (hw + 0.012), -0.24]], { ctr: [0, -0.3] });
    g.c(1);
    if (!lod) {
      g.m('iron');
      for (let s = 1; s < sh.len - 0.5; s += 2.3) { const q = stAt(sh, s); for (const sg of [-1, 1]) post(g, q, q.y - TH - 0.02, q.y - 0.1, 0.08, 0.05, false, sg * (hw + 0.03)); }
    }
    // keel boss under the middle
    const q = stAt(sh, sh.len / 2);
    g.m('iron');
    g.lathe([[0, -0.75], [0.12, -0.6], [0.1, -0.45], [0.35, -0.3], [0.5, -0.05], [0.55, 0.15]], { x: q.x, y: q.y - TH, z: q.z, seg: 8 });
    // inlaid runes; they kindle while the flight travels
    g.m('well_rune').c(1, 0.62, 0.28);
    g.lathe([[0.37, -0.31], [0.42, -0.24]], { x: q.x, y: q.y - TH, z: q.z, seg: 8 });
    for (const sg of [-1, 1]) for (let s = 0.5; s < sh.len - 0.5; s += 0.575) {
      const c = stAt(sh, s, sg * (hw + 0.036)), o = (a, b) => [c.x + c.dx * a, c.y - 0.3 + b + a * c.slope, c.z + c.dz * a];
      if (lod && Math.round(s / 0.575) % 2) continue;
      g.face(o(-0.16, 0), o(0, -0.035), o(0.16, 0), o(0, 0.035), [c.rx * sg, 0, c.rz * sg]);
    }
    g.c(1);
  }

  // ---- balustrades
  for (const sg of [-1, 1]) {
    const off = sg * (hw - kw / 2), s0 = 0.2, s1 = sh.len - 0.2;
    const RS = stationsOf(sh, s0, s1, lod ? 2 : 1.2, off).map((s) => ({ ...s, y: s.y + 0.12 }));
    balustrade(g, RS, (t) => { const s = stAt(sh, s0 + t, off); s.y += 0.12; return s; }, s1 - s0, { style: st.rail, mat: st.trim, h: 0.98, base: 0.1, caps: false });
    for (const s of [0.2, sh.len - 0.2]) {
      const q = stAt(sh, s, off), lamp = o.lamp && ((s < 1) === (sg > 0) || o.lamp > 1);
      newel(g, q.x, q.y, q.z, Math.atan2(q.dx, q.dz), { mat: st.trim, w: st.solid ? 0.5 : 0.36, h: 1.25, cap: lamp ? 'none' : st.rail === 1 ? 'ball' : 'pin' });
      if (lamp) { lampHead(g, q.x, q.y + 1.35, q.z, st.mech ? 'well_lamp2' : 'well_lamp'); o.lamps?.push([q.x, q.y + 1.75, q.z]); }
    }
    // intermediate posts on long flights
    if (sh.len > 14) { const q = stAt(sh, sh.len / 2, off); newel(g, q.x, q.y, q.z, Math.atan2(q.dx, q.dz), { mat: st.trim, w: 0.32, h: 1.3, cap: 'pin', ph: 0.5 }); }
  }
}

export function lampHead(g, x, y, z, mat = 'well_lamp') {
  g.m('iron');
  g.lathe([[0.1, 0], [0.05, 0.08], [0.05, 0.18], [0.14, 0.24]], { x, y, z, seg: 6 });
  g.lathe([[0.2, 0.56], [0.2, 0.6], [0.03, 0.78], [0, 0.9]], { x, y, z, seg: 6, flat: true });
  if (!g.lod) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; g.bx(x + Math.cos(a) * 0.15 - 0.012, y + 0.24, z + Math.sin(a) * 0.15 - 0.012, x + Math.cos(a) * 0.15 + 0.012, y + 0.57, z + Math.sin(a) * 0.15 + 0.012, 'yY'); }
  g.m(mat).c(1, 0.55, 0.22);
  g.lathe([[0.11, 0.24], [0.16, 0.56]], { x, y, z, seg: 6, flat: true });
  g.c(1);
}

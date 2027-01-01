// Door and passage resolution.
import * as G from './poly.js';
import { Space } from './space.js';
import { doorOwner } from '../../../world/ownership.js';

const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const add2 = (a, d, k) => [a[0] + d[0] * k, a[1] + d[1] * k];
const norm2 = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };

export function partOf(L, id, p) {
  const s = L.get(id); if (!s || !s.parts) return s;
  let best = s, bd = Infinity;
  for (const q of s.parts) { if (q.dead) continue; const d = q.dist(p[0], p[p.length - 1]); if (d < bd) { bd = d; best = q; } }
  return best;
}

/** Register a doorway on space S at boundary point p. */
export function addPortal(S, link, p, o = {}) {
  const ne = S.nearestEdge(p[0], p[1]);
  let q = ne.p, n = o.n || ne.n, w = o.width ?? link.width;
  if (ne.e && !o.free) {
    w = Math.min(w, Math.max(0.9, ne.e.len - 0.1));
    const t = Math.max(w / 2, Math.min(ne.e.len - w / 2, ne.t));
    if (ne.e.len > w) q = add2(ne.e.a, ne.e.d, t);
  }
  if (o.exact) q = p;
  const P = { link, space: S, p: q, n, width: w, height: Math.min(o.height ?? link.height, S.h - 0.15), kind: o.kind || link.kind, other: o.other || null, depth: o.depth ?? 0.3, y: o.y ?? S.y };
  P.inner = o.inner || S.clampIn(q[0] + n[0] * 1.0, q[1] + n[1] * 1.0, 0.45);
  S.portals.push(P); (link.portals ||= []).push(P);
  return P;
}

function portalClash(S, p, w, margin = 0.3) {
  for (const P of S.portals) if (d2(P.p, p) < (P.width + w) / 2 + margin) return P;
  for (const b of S.blocks) if (b.hard && blockDist(b, p[0], p[1]) < w / 2 + 0.2) return b;
  return null;
}
export const blockDist = (b, x, z) => (b.r !== undefined ? Math.hypot(x - b.c[0], z - b.c[1]) - b.r : G.sdf(b.poly, x, z));

// ------------------------------------------------------------------ candidate exits
function exits(S, toward, w, maxN = 14, hint) {
  const out = [];
  const push = (p, n) => { const o = [-n[0], -n[1]]; const q = add2(p, n, 0.8); if (!S.has(q[0], q[1]) && S.dist(q[0], q[1]) > 0.1) return; let c = toward.dist ? toward.dist(p[0], p[1]) : d2(p, toward); if (hint) c += d2(p, hint) * 0.5; out.push({ p, o, c }); };
  if (!S.clipped && S.shape === 'round' && !S.facets) {
    const N = Math.max(12, Math.round((S.r * 6.28) / 1.5));
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a); push([S.cx + dx * S.r, S.cz + dz * S.r], [-dx, -dz]); }
    const tc = toward.center2 ? toward.clampIn(S.cx, S.cz, 0) : toward; const u = norm2(tc[0] - S.cx, tc[1] - S.cz); push([S.cx + u[0] * S.r, S.cz + u[1] * S.r], [-u[0], -u[1]]);
    if (hint) { const v = norm2(hint[0] - S.cx, hint[1] - S.cz); push([S.cx + v[0] * S.r, S.cz + v[1] * S.r], [-v[0], -v[1]]); }
  } else {
    for (const e of S.edges) {
      if (e.len < Math.min(w, 1.6) + 0.2) continue;
      const m = Math.min(e.len / 2, w / 2 + 0.3), span = e.len - 2 * m, N = Math.max(0, Math.floor(span / 2));
      for (let i = 0; i <= N; i++) push(add2(e.a, e.d, m + (N ? (span * i) / N : span / 2)), e.n);
      const proj = (q) => { const t = (q[0] - e.a[0]) * e.d[0] + (q[1] - e.a[1]) * e.d[1]; if (t > m - 1 && t < e.len - m + 1) push(add2(e.a, e.d, Math.max(m, Math.min(e.len - m, t))), e.n); };
      if (hint) proj(hint);
      if (toward.center2) { proj(toward.center2()); const mid = add2(e.a, e.d, e.len / 2); proj(toward.clampIn(mid[0], mid[1], 1.5)); }
      else proj(toward);
    }
  }
  out.sort((a, b) => a.c - b.c);
  const pick = [];
  for (const c of out) { if (pick.length >= maxN) break; if (pick.some((k) => d2(k.p, c.p) < 1.2)) continue; pick.push(c); }
  return pick;
}

function rayX(p, d, q, e) { const den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 0.2) return null; const t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / den, u = ((q[0] - p[0]) * d[1] - (q[1] - p[1]) * d[0]) / den; return { t, u, x: add2(p, d, t) }; }

function shapes(a, b, w) {
  const res = [], D = d2(a.p, b.p), k = Math.min(w * 0.6 + 0.4, D / 2);
  res.push([a.p, b.p]);
  if (D > 3) {
    const X = rayX(a.p, a.o, b.p, b.o);
    if (X && X.t > k * 0.8 && X.u > k * 0.8 && X.t < 60 && X.u < 60) res.push([a.p, X.x, b.p]);
    res.push([a.p, add2(a.p, a.o, k), add2(b.p, b.o, k), b.p]);
    // Z in a's frame
    const rel = [b.p[0] - a.p[0], b.p[1] - a.p[1]], al = rel[0] * a.o[0] + rel[1] * a.o[1];
    if (al > 2 * k) for (const f of [0.5]) { const m = al * f, p1 = add2(a.p, a.o, m), side = [-a.o[1], a.o[0]], off = rel[0] * side[0] + rel[1] * side[1]; if (Math.abs(off) > 1) res.push([a.p, p1, add2(p1, side, off), b.p]); }
  }
  return res;
}

// ------------------------------------------------------------------ evaluation
function inBuilding(L, x, y, z) {
  for (const b of L._solids ||= L.plan.buildings.filter((b) => b.tier !== 'minor')) if (y > b.foundationY && y < b.topY && Math.abs(x - b.center[0]) < 70 && Math.abs(z - b.center[1]) < 70 && L.plan.geom.shapeSDF(b, x, z) < 0) return true;
  return false;
}
function crossCost(S, o) {
  if (S.external) return S.kind === 'stairwell' || o.noExt !== false ? 400 : 50;
  if (S.kind === 'core') return 200;
  if (S.kind === 'passage') return 0.5;
  if (S.circ) return 1.0;
  if (S.hero) return 60;
  if (S.named) return 25;
  return 4;
}
export function evalPath(L, A, B, pts, w, o = {}) {
  const y = (o.y ?? A.y) + 1.2;
  let cost = 0, len = 0, air = 0; const through = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], l = d2(a, b); if (l < 1e-3) continue;
    const n = Math.max(1, Math.ceil(l / 0.75)), st = l / n, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    len += l; cost += l;
    if (i > 0) { const p = pts[i - 1], v = norm2(a[0] - p[0], a[1] - p[1]), c = u[0] * v[0] + u[1] * v[1]; cost += (1 - c) * 4; if (c < -0.2) cost += 30; }
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      let S = null;
      for (const s of L.index.near(x, z)) if (!s.dead && y > s.y - 0.5 && y < s.y + s.h + 0.3 && s.has(x, z)) { S = s; if (s !== A && s !== B) break; }
      if (S === A || (S && S === B)) { if (S) cost += st * 3; continue; }
      if (S) {
        if (Math.abs(S.y - (y - 1.2)) > 0.4) { cost += st * 100; continue; }
        cost += st * crossCost(S, o);
        if ((S.circ || S.kind === 'passage') && !S.external && !through.includes(S)) through.push(S);
        if (S.blocks.length) for (const bl of S.blocks) if (bl.hard && blockDist(bl, x, z) < w / 2) cost += st * 40;
      } else {
        if (!o.under && !inBuilding(L, x, y, z)) { air += st; cost += st * (o.airCost ?? 5); }
        // grazing other rooms with the tunnel's width
        if (k % 2 === 0) for (const sd of [-1, 1]) { const qx = x - u[1] * sd * (w / 2 + 0.2), qz = z + u[0] * sd * (w / 2 + 0.2); for (const s of L.index.near(qx, qz)) if (s !== A && s !== B && !s.dead && y > s.y && y < s.y + s.h && s.has(qx, qz)) { cost += st * 2 * (s.external || s.kind === 'core' ? 30 : s.named ? 6 : s.circ ? 0.3 : 0.8); break; } }
      }
    }
    if (o.limit && cost > o.limit) return { cost: Infinity };
  }
  return { cost, len, air, through };
}

function alignPenalty(pts, a, b) {
  const u = norm2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]); let c = 0;
  const ca = u[0] * a.o[0] + u[1] * a.o[1]; c += (1 - ca) * 25; if (ca < 0.5) c += 60;
  if (b) { const n = pts.length, v = norm2(pts[n - 2][0] - pts[n - 1][0], pts[n - 2][1] - pts[n - 1][1]), cb = v[0] * b.o[0] + v[1] * b.o[1]; c += (1 - cb) * 25; if (cb < 0.5) c += 60; }
  return c;
}

/** Find a direct shared-wall doorway between A and B near hint. */
export function findShared(A, B, hint, w, maxGap = 1.3) {
  let best = null;
  const consider = (p, n, e) => {
    // march outward from A to B
    const o = [-n[0], -n[1]];
    for (let g = 0; g <= maxGap; g += 0.1) {
      const q = add2(p, o, g + 0.05);
      if (B.has(q[0], q[1])) {
        const nb = B.nearestEdge(q[0], q[1]);
        if (nb.n[0] * o[0] + nb.n[1] * o[1] < 0.85) return;
        // both jambs must land in B and in A
        const t = [-o[1], o[0]];
        for (const s of [-1, 1]) { const j = add2(p, t, (s * w) / 2); const ja = add2(j, n, 0.5), jb = add2(j, o, g + 0.6); if (A.dist(ja[0], ja[1]) > -0.2 || B.dist(jb[0], jb[1]) > -0.2) return; }
        const c = d2(p, hint) + g * 2 + (portalClash(A, p, w) || portalClash(B, nb.p, w) ? 50 : 0);
        if (!best || c < best.c) best = { c, pa: p, pb: nb.p, n, gap: d2(p, nb.p), clash: c >= 50 };
        return;
      }
    }
  };
  if (!A.clipped && A.shape === 'round' && !A.facets) {
    if (!B.clipped && B.shape === 'rect' || B.clipped || B.facets) { const r = findShared(B, A, hint, w, maxGap); return r && { ...r, pa: r.pb, pb: r.pa, n: [-r.n[0], -r.n[1]] }; }
    return null;
  }
  for (const e of A.edges) {
    if (e.len < w + 0.1) continue;
    if (G.segDist(hint[0], hint[1], e.a, e.b) > 40) continue;
    const m = w / 2 + 0.05, cl = (t) => Math.max(m, Math.min(e.len - m, t));
    const th = cl((hint[0] - e.a[0]) * e.d[0] + (hint[1] - e.a[1]) * e.d[1]);
    consider(add2(e.a, e.d, th), e.n, e);
    if (best && best.c < 1) break;
    const N = Math.min(60, Math.ceil(e.len / 1.0));
    for (let i = 0; i <= N; i++) consider(add2(e.a, e.d, cl((e.len * i) / N)), e.n, e);
  }
  return best;
}

export function planRoute(L, A, B, o = {}) {
  const w = o.width || 2.4, hint = o.hint;
  const sh = findShared(A, B, hint || A.clampIn(...B.center2(), 0), Math.min(w, 3), o.maxGap ?? 1.3);
  if (sh && !sh.clash && (!o.strict || sh.c < 6)) return { direct: sh, cost: sh.gap + sh.c * 0.1, pts: [sh.pa, sh.pb], len: sh.gap };
  const EA = exits(A, B, w, o.n || 10, hint), EB = exits(B, A, w, o.n || 10, hint);
  // add exits on B aligned with A's exits and vice versa
  const align = (src, T, dst) => { for (const a of src.slice(0, 8)) for (let t = 0.3; t < 40; t += 0.5) { const q = add2(a.p, a.o, t); if (T.has(q[0], q[1])) { const ne = T.nearestEdge(q[0], q[1]); if (ne.e && (ne.t < w / 2 || ne.e.len - ne.t < w / 2)) break; dst.push({ p: ne.p, o: [-ne.n[0], -ne.n[1]], c: t, pair: a }); break; } } };
  align(EA, B, EB); align(EB, A, EA);
  const cands = [];
  for (const a of EA) for (const b of EB) {
    if ((a.pair && a.pair !== b) || (b.pair && b.pair !== a)) continue;
    const D = d2(a.p, b.p); if (D > (o.maxLen || 70)) continue;
    for (const pts of D < 0.3 ? [[a.p, b.p]] : shapes(a, b, w)) {
      let len = 0; for (let i = 1; i < pts.length; i++) len += d2(pts[i - 1], pts[i]);
      let pre = len + (D < 0.3 ? 0 : alignPenalty(pts, a, b)) + (pts.length - 2) * 2;
      if (hint) pre += d2(a.p, hint) * (o.hintW ?? 0.15);
      if (portalClash(A, a.p, w)) pre += 25; if (portalClash(B, b.p, w)) pre += 25;
      cands.push({ pts, pre, a, b });
    }
  }
  cands.sort((x, y) => x.pre - y.pre);
  let best = null, tried = 0;
  for (const c of cands) {
    if (best && (c.pre >= best.cost || tried > 60)) break;
    if (tried++ > 200) break;
    const ev = evalPath(L, A, B, c.pts, w, { ...o, limit: best ? best.cost - c.pre : 0 });
    const extra = c.pre - ev.len;
    if (ev.cost + extra < (best?.cost ?? Infinity)) best = { ...ev, cost: ev.cost + extra, pts: c.pts, a: c.a, b: c.b };
  }
  if (!best && sh) return { direct: sh, cost: 50, pts: [sh.pa, sh.pb], len: sh.gap };
  return best;
}

// ------------------------------------------------------------------ committing
function mkLink(L, A, B, o) {
  const l = { id: o.id || `link_${++L.seq}`, door: o.door || null, A, B, kind: o.kind || 'arch', width: o.width || 2.4, height: o.height || 3.4, pts: [], tunnels: [], portals: [], len: 0, ...o.extra };
  return l;
}
function commit(L, l) { L.links.push(l); l.A.links?.push(l); l.B.links?.push(l); return l; }

export function connect(L, A, B, o = {}) {
  const route = o.route || planRoute(L, A, B, o);
  if (!route) return null;
  if (!o.force && o.maxCost && route.cost > o.maxCost) return null;
  return realize(L, A, B, route, o);
}

export function realize(L, A, B, route, o = {}) {
  const l = mkLink(L, A, B, o); l.cost = route.cost;
  if (route.direct) {
    const r = route.direct, w = Math.min(l.width, 3.2) === l.width ? l.width : l.width;
    const pa = addPortal(A, l, r.pa, { other: B, depth: Math.max(0.15, r.gap / 2), width: w, n: r.n, free: A.shape === 'round' });
    const pb = addPortal(B, l, r.pb, { other: A, depth: Math.max(0.15, r.gap / 2), width: w, n: [-r.n[0], -r.n[1]], free: B.shape === 'round' });
    pa.twin = pb; pb.twin = pa; pa.lead = true;
    l.pts = [pa.inner, pa.p, pb.p, pb.inner]; l.mid = [(pa.p[0] + pb.p[0]) / 2, (pa.p[1] + pb.p[1]) / 2]; l.dir = [-r.n[0], -r.n[1]]; l.gap = r.gap; l.len = 2 + r.gap;
    l.direct = true;
    return commit(L, l);
  }
  return carve(L, l, route.pts, o);
}

/** Build tunnel spaces along pts from inside/at A to B (B may be an exterior stub). */
export function carve(L, l, pts0, o = {}) {
  const A = l.A, B = l.B, y = o.y ?? A.y, w = l.width, hw = w / 2;
  let pts = pts0.filter((p, i) => i === 0 || d2(p, pts0[i - 1]) > 0.05);
  if (pts.length < 2) pts = [pts0[0], add2(pts0[0], [1, 0], 0.1)];
  // extend ends into the endpoint spaces
  const u0 = norm2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), n = pts.length, u1 = norm2(pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1]);
  const ext = o.ext ?? 1.2;
  const full = [add2(pts[0], u0, -ext), ...pts, ...(B.isSpaceEnd === false || o.openEnd ? [] : [add2(pts[n - 1], u1, ext)])];
  // sample and classify
  const S = []; let acc = 0;
  for (let i = 0; i < full.length - 1; i++) {
    const a = full[i], b = full[i + 1], len = d2(a, b), k = Math.max(1, Math.ceil(len / 0.25));
    for (let j = i ? 1 : 0; j <= k; j++) {
      const p = [a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k];
      let host = null;
      if (A.has(p[0], p[1])) host = A; else if (B.has && B.has(p[0], p[1])) host = B;
      else for (const s of L.index.near(p[0], p[1])) if (!s.dead && !s.external && (s.kind === 'passage' || (!o.noThrough && s.circ)) && s.kind !== 'core' && Math.abs(s.y - y) < 0.4 && s.has(p[0], p[1])) { host = s; break; }
      S.push({ p, s: acc + (len * j) / k, host, seg: i });
    }
    acc += len;
  }
  // runs
  const runs = [];
  for (let i = 0; i < S.length; i++) { const h = S[i].host, r = runs[runs.length - 1]; if (r && r.host === h) r.j = i; else runs.push({ host: h, i, j: i }); }
  // absorb tiny host runs in the middle (grazing) into tunnel
  for (let i = 1; i < runs.length - 1; i++) { const r = runs[i]; if (r.host && r.host !== A && r.host !== B && r.host.kind !== 'passage' && S[r.j].s - S[r.i].s < 1.5) r.host = null; }
  for (let i = runs.length - 1; i > 0; i--) if (runs[i].host === runs[i - 1].host) { runs[i - 1].j = runs[i].j; runs.splice(i, 1); }
  // drop leading/trailing non-host runs before A / after B
  while (runs.length > 1 && runs[0].host !== A && runs.some((r) => r.host === A)) runs.shift();
  if (B.has && !o.openEnd) while (runs.length > 1 && runs[runs.length - 1].host !== B && runs.some((r) => r.host === B)) runs.pop();

  const at = (s) => { let acc2 = 0; for (let i = 0; i < full.length - 1; i++) { const len = d2(full[i], full[i + 1]); if (s <= acc2 + len || i === full.length - 2) { const t = Math.max(0, Math.min(1, (s - acc2) / (len || 1))); return [full[i][0] + (full[i + 1][0] - full[i][0]) * t, full[i][1] + (full[i + 1][1] - full[i][1]) * t]; } acc2 += len; } };
  const sub = (s0, s1) => { const out = [at(s0)]; let acc2 = 0; for (let i = 0; i < full.length - 1; i++) { acc2 += d2(full[i], full[i + 1]); if (acc2 > s0 + 0.05 && acc2 < s1 - 0.05) out.push(full[i + 1]); } out.push(at(s1)); return out; };
  const refine = (i, j) => { // boundary between sample i (host h) and j
    const h = S[i].host || S[j].host; let a = S[i].s, b = S[j].s; const ina = !!S[i].host;
    for (let k = 0; k < 8; k++) { const m = (a + b) / 2, p = at(m); if (h.has(p[0], p[1]) === ina) a = m; else b = m; }
    return (a + b) / 2;
  };

  const path = [];
  const first = runs[0];
  l.chain = [];
  let prevHost = first.host;
  const startS = first.host ? Math.max(S[first.i].s, S[first.j].s - 1.0) : 0;
  path.push(at(startS));
  if (first.host) l.chain.push({ host: first.host, s0: startS });
  const H = Math.min(l.height + 0.4, o.maxH || (l.kind === 'double' ? 4.9 : 4.2));
  for (let ri = 0; ri < runs.length; ri++) {
    const r = runs[ri], next = runs[ri + 1];
    if (r.host) {
      if (ri > 0) { const seg = sub(S[r.i].s, next ? S[r.j].s : Math.min(S[r.j].s, S[r.i].s + 1.0)); path.push(...seg); }
      else path.push(...sub(startS, S[r.j].s).slice(1));
      if (next && next.host) { // direct hop between hosts
        const p = at(refine(r.j, next.i));
        const pa = addPortal(r.host, l, p, { other: next.host, width: w, free: true, depth: 0.2 }), pb = addPortal(next.host, l, p, { other: r.host, width: w, free: true, depth: 0.2 });
        pa.twin = pb; pb.twin = pa; pa.lead = true;
      }
      prevHost = r.host; continue;
    }
    const prev = runs[ri - 1];
    const s0 = prev ? refine(prev.j, r.i) : S[r.i].s, s1 = next ? refine(r.j, next.i) : S[r.j].s;
    const seg = sub(s0, s1);
    path.push(...seg);
    const glen = s1 - s0;
    const ua = norm2(seg[1][0] - seg[0][0], seg[1][1] - seg[0][1]), m = seg.length, ub = norm2(seg[m - 1][0] - seg[m - 2][0], seg[m - 1][1] - seg[m - 2][1]);
    if (glen < 0.7 && prev?.host && next?.host) {
      const pa = addPortal(prev.host, l, seg[0], { other: next.host, width: w, free: true, depth: glen / 2 + 0.05 }), pb = addPortal(next.host, l, seg[m - 1], { other: prev.host, width: w, free: true, depth: glen / 2 + 0.05 });
      pa.twin = pb; pb.twin = pa; pa.lead = true; pa.gap = glen; continue;
    }
    // tunnel polygon pieces
    const e0 = prev?.host ? hw + 0.6 : 0, e1 = next?.host ? hw + 0.6 : 0;
    let pieces = [];
    for (let i = 0; i < m - 1; i++) {
      if (d2(seg[i], seg[i + 1]) < 0.02) continue;
      pieces.push(G.segPoly(seg[i], seg[i + 1], hw, i === 0 ? e0 : 0, i === m - 2 ? e1 : 0));
      if (i > 0) pieces.push(G.circlePoly(seg[i][0], seg[i][1], hw * 1.08, 8, Math.PI / 8));
    }
    if (!pieces.length) continue;
    const hosts = [prev?.host, next?.host].filter(Boolean);
    // carve through other rooms
    const bb = pieces.map(G.bounds).reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
    const cutList = [];
    for (const s of L.index.query([bb[0] - 1, bb[1] - 1, bb[2] + 1, bb[3] + 1], y + 0.3, y + H)) {
      if (hosts.includes(s) && !s.clipped) continue;
      if (hosts.includes(s)) continue;
      if (s.external || s.kind === 'core' || (s.circ && !o.noThrough && Math.abs(s.y - y) < 0.4) || s.kind === 'passage') { cutList.push(s); continue; }
      let c = 0; for (const p of pieces) c += s.cut(G.expand(p, 0.35));
      if (c > 0) { (s.cutBy ||= []).push(A); (L.dirty ||= new Set()).add(s); L.note('carved', s.id, l.id); }
    }
    for (const h of [...hosts, ...cutList]) for (const q of h.pieces) pieces = G.subtractAll(pieces, q);
    pieces = pieces.filter((p) => G.area(p) > 0.01);
    // union pieces (remove mutual overlap)
    const uni = []; for (const p of pieces) { let rest = [p]; for (const q of uni) rest = G.subtractAll(rest, q); uni.push(...rest.filter((q) => G.area(q) > 0.01)); }
    if (!uni.length) { if (prev?.host && next?.host) { const pa = addPortal(prev.host, l, seg[0], { other: next.host, width: w, free: true }), pb = addPortal(next.host, l, seg[m - 1], { other: prev.host, width: w, free: true }); pa.twin = pb; pb.twin = pa; pa.lead = true; } continue; }
    const mid = at((s0 + s1) / 2), src = A.room ? A : B;
    let air = 0; for (let k = 0; k <= 4; k++) { const p = at(s0 + (glen * k) / 4); if (!inBuilding(L, p[0], y + 1, p[1])) air++; }
    const T = new Space({ id: `${l.id}.t${l.tunnels.length}`, kind: 'passage', shape: 'poly', base: uni[0], cx: mid[0], cz: mid[1], yaw: Math.atan2(-ua[1], ua[0]), hx: glen / 2, hz: hw, y, h: Math.min(H, Math.max(2.6, Math.min(prev?.host?.h ?? 9, next?.host?.h ?? 9))), building: src.building, bld: src.bld, floor: src.floor, lightGroup: src.lightGroup, underground: src.underground || !!o.under, prio: 70, name: 'Passage' });
    T.pieces = uni; T.clipped = true; T.refresh(); T.path = seg; T.width = w; T.link = l; T.exposed = air >= 2 && !T.underground; T.style = o.style || (src.underground ? 'under' : 'stone'); T.like = src;
    L.add(T); l.tunnels.push(T);
    const open = (h, p, u, isStart) => {
      const ne = h.nearestEdge(p[0], p[1]);
      const c = Math.abs(ne.n[0] * u[0] + ne.n[1] * u[1]);
      const ow = Math.min(w / Math.max(c, 0.45), w * 2.2);
      const P = addPortal(h, l, ne.p, { other: T, width: ow, height: Math.min(l.height, T.h - 0.1), free: true, exact: false, depth: 0.1, kind: o.portalKind || (l.kind === 'door' || l.kind === 'double' || l.kind === 'heavy' ? l.kind : 'arch') });
      P.tunnel = T; P.lead = true; P.axis = u;
      T.portals.push({ link: l, space: T, p, n: isStart ? u : [-u[0], -u[1]], width: ow, height: T.h, kind: 'open', other: h, twin: P, y });
      P.twin = T.portals[T.portals.length - 1];
      return P;
    };
    if (prev?.host) open(prev.host, seg[0], ua, true);
    if (next?.host) open(next.host, seg[m - 1], ub, false);
    else if (o.openEnd) { T.openEnd = { p: seg[m - 1], u: ub }; T.portals.push({ link: l, space: T, p: seg[m - 1], n: [-ub[0], -ub[1]], width: w, height: T.h, kind: 'open', other: null, y, end: true }); }
  }
  l.pts = path.filter((p, i) => i === 0 || d2(p, path[i - 1]) > 0.05);
  l.len = 0; for (let i = 1; i < l.pts.length; i++) l.len += d2(l.pts[i - 1], l.pts[i]);
  const P0 = l.portals[0];
  l.mid = P0 ? P0.p : l.pts[0]; l.dir = P0 ? [-P0.n[0], -P0.n[1]] : u0;
  l.through = runs.filter((r) => r.host && r.host !== A && r.host !== B).map((r) => r.host);
  for (const h of l.through) h.links.push(l);
  return commit(L, l);
}

// ------------------------------------------------------------------ main pass
const LEAF = new Set(['door', 'heavy', 'double', 'side_door', 'painting', 'great_door', 'round', 'hidden_wall', 'portrait', 'barrels']);
export const hasLeaf = (k) => LEAF.has(k);

export function solveLinks(L) {
  const { plan } = L;
  const dims = (d) => {
    let width = d.width, height = d.height;
    if (d.kind === 'door') { width = Math.min(width, 1.6); height = Math.min(height, 2.9); }
    if (d.kind === 'heavy') { width = 1.9; height = 3.0; }
    if (d.kind === 'double') { width = 3.2; height = 4.4; }
    if (d.kind === 'passage') { width = Math.min(width, 2.8); height = 3.4; }
    if (d.kind === 'arch' && d.auto) { width = 2.8; height = 3.6; }
    if (d.kind === 'bridge') { width = Math.min(width, 4); height = 3.8; }
    return { width, height };
  };
  const well = L.get('stair_well');
  const direct = [], autos = [], ext = [], bridges = [];
  for (const d of plan.doors) {
    const ra = plan.room(d.a), rb = plan.room(d.b);
    if (ra?.virtual || rb?.virtual) {
      const other = partOf(L, ra?.virtual ? d.b : d.a, d.pos); if (!other) continue;
      const l = mkLink(L, well, other, { id: d.id, door: d, kind: 'arch', width: d.width, height: d.height });
      l.well = ra?.virtual ? ra : rb; l.level = l.well.floor;
      let p = [d.pos[0], d.pos[2]];
      (L.wellDoors ||= []).push(l);
      continue;
    }
    if (d.kind === 'bridge') { bridges.push(d); continue; }
    if (!rb) { ext.push(d); continue; }
    const A = L.get(d.a), B = L.get(d.b);
    if (!A || !B) continue;
    if (doorOwner(d) === 'halls' && A.external && B.external) { const l = mkLink(L, A, B, { id: d.id, door: d, kind: d.kind, ...dims(d) }); l.foreign = true; l.pts = [[d.pos[0], d.pos[2]]]; l.len = 5; commit(L, l); continue; }
    if (A === B) { L.note('link_internal', d.id); continue; }
    // an absorbed passage should not punch a second, gaping arch into a hero room
    if ((A.id !== d.a && A.hero) || (B.id !== d.b && B.hero)) { if (plan.doors.some((q) => q !== d && (q.a === A.id || q.b === A.id || q.a === B.id || q.b === B.id) && [q.a, q.b].includes(A.id === d.a ? d.a : d.b))) { L.note('link_internal', d.id); continue; } }
    (d.auto ? autos : direct).push(d);
  }

  // well arches
  for (const l of L.wellDoors) {
    const d = l.door, S = l.B; let p = [d.pos[0], d.pos[2]], w = d.width;
    const spots = l.moved ? [[p[0] - 9, p[1]], [p[0] + 9, p[1]]] : [p];
    if (l.moved) w = 3.6;
    spots.forEach((q, i) => {
      const k = i ? mkLink(L, well, S, { id: d.id + 'b', door: null, kind: 'arch', width: w, height: d.height, extra: { well: l.well, level: l.level, twinOf: l } }) : l;
      k.width = w;
      const P = addPortal(S, k, q, { other: well, width: w, height: Math.min(d.height, 4.6), depth: 0.5, y: d.pos[1] });
      P.lead = true; P.wellSide = true;
      const inner = [q[0] - P.n[0] * 1.5, q[1] - P.n[1] * 1.5];
      k.pts = [inner, P.p, P.inner]; k.mid = P.p; k.dir = P.n; k.len = 3; k.y = d.pos[1]; k.direct = true;
      commit(L, k);
    });
  }

  // joins between overlapping circulation spaces
  const joined = new Set();
  const pk = (a, b) => (a.idx < b.idx ? a.idx + ':' + b.idx : b.idx + ':' + a.idx);
  for (const [W, S] of L.joins) {
    if (W.dead || S.dead || joined.has(pk(W, S))) continue;
    const door = autos.find((d) => { const a = L.get(d.a), b = L.get(d.b); return (a === W && (b === S || b === S.parent)) || (b === W && (a === S || a === S.parent)); });
    const hint = S.clampIn(W.cx, W.cz, 0);
    const r = findShared(S, W, hint, 2.6, 1.6) || findShared(S, W, hint, 1.8, 1.6);
    if (!r) continue;
    const used = door && !L.links.some((l) => l.door === door);
    const id = used ? door.id : `join_${++L.seq}`;
    const flip = used && L.get(door.a) === W;
    const width = 2.6;
    const route = flip ? { direct: { ...r, pa: r.pb, pb: r.pa, n: [-r.n[0], -r.n[1]] }, cost: 1 } : { direct: r, cost: 1 };
    realize(L, flip ? W : S, flip ? S : W, route, { id, door: used ? door : null, kind: 'arch', width, height: 3.6 });
    joined.add(pk(W, S)); L.note('joined', W.id, S.id);
  }

  // fixed direct doors that really are on a shared wall; the rest become routed
  const later = [];
  for (const d of direct) {
    const A = partOf(L, d.a, d.pos), B = partOf(L, d.b, d.pos), hint = [d.pos[0], d.pos[2]], dm = dims(d);
    const o = { id: d.id, door: d, kind: d.kind, ...dm, hint, extra: { secret: d.secret, foreign: doorOwner(d) === 'halls' } };
    if (A.external || B.external) { foreignLink(L, A, B, d, o); continue; }
    if (Math.abs(A.y - B.y) > 0.3) { stepLink(L, A, B, d, o); continue; }
    if (d.kind === 'open') {
      const r = findShared(A, B, hint, Math.min(d.width, 4.6) - 0.4, 1.0);
      if (r) { realize(L, A, B, { direct: r, cost: 0 }, { ...o, width: d.width, height: Math.min(A.h, B.h) }); continue; }
    }
    if (d.id === 'door_227') { realize(L, A, B, { pts: [[36.2, -40], [36.2, -41.9], [45.75, -41.9]], cost: 0 }, { ...o, width: 2.8, height: 3.6 }); flushDirty(L); continue; }
    if (d.id === 'door_231') { hint[0] += 0.6; dm.width = 3.0; o.width = 3.0; } // keep clear of the Room of Requirement door
    let r = findShared(A, B, hint, dm.width, 1.3);
    if (r && (r.c > 3 || r.clash) && d.kind === 'door') { later.push([A, B, o]); continue; }
    if (r && !r.clash) realize(L, A, B, { direct: r, cost: 0 }, o); else later.push([A, B, o]);
  }

  // bridges (fixed geometry)
  for (const d of bridges) bridgeLink(L, d, dims(d));

  // automatic links, cheapest first
  const cands = [];
  for (const d of autos) {
    if (L.links.some((l) => l.door === d)) continue;
    const pa = d.via?.[0] || d.pos, pb = d.via?.[d.via.length - 1] || d.pos;
    const A = partOf(L, d.a, pa), B = partOf(L, d.b, pb);
    if (!A || !B || A === B) continue;
    const dm = dims(d), o = { id: d.id, door: d, kind: d.kind === 'passage' ? 'arch' : d.kind, ...dm, hint: [d.pos[0], d.pos[2]], extra: { secret: d.secret, foreign: doorOwner(d) === 'halls', auto: true } };
    if (A.external || B.external) { foreignLink(L, A, B, d, o); continue; }
    if (joined.has(pk(A, B))) { L.note('link_dup', d.id); continue; }
    const route = planRoute(L, A, B, o);
    if (!route) { L.note('link_noroute', d.id); continue; }
    cands.push({ A, B, o, route });
  }
  cands.sort((a, b) => a.route.cost - b.route.cost);
  L.revive = (l) => { const { A, B, o } = l.cand; if (A.dead || B.dead) return false; const r = planRoute(L, A, B, o); if (!r) return false; L.links.splice(L.links.indexOf(l), 1); realize(L, A, B, r, o); flushDirty(L); return true; };
  for (const c of cands) {
    const { A, B, o } = c; let route = c.route;
    if (A.dead || B.dead) continue;
    const essential = o.door.kind === 'double' && o.door.a.includes('keep');
    const alt = graphDist(L, A, B, 200);
    const bad = route.cost > 45 || (route.air || 0) > 2.5 || route.through?.length > 0 && route.cost > 20;
    let drop = false;
    if (!essential) {
      if (route.through?.length && alt < 120) drop = true;
      else if (alt < Infinity && (bad ? alt < 160 : alt < 50 + route.len * 3 && route.cost > 14)) drop = true;
      else if (route.cost > 400 && alt < Infinity) drop = true;
      else if (!route.direct && route.cost > 90 && alt === Infinity && cands.some((k) => k !== c && !k.done && k.route.cost < route.cost)) drop = false;
    }
    // defer very bad links to the repair pass, which only builds what is needed
    if (!essential && !drop && (route.cost > 60 || (route.air || 0) > 4) ) drop = true;
    if (o.door.kind === 'double' && (route.air || 0) > 2) drop = true;
    c.done = true;
    if (drop) { const l = mkLink(L, A, B, o); l.off = true; l.cand = c; l.cost = route.cost; L.links.push(l); L.note('link_dropped', o.id, route.cost.toFixed(0)); continue; }
    if (!route.direct && route.cost > route.len + 8) route = planRoute(L, A, B, o) || route; // re-evaluate against tunnels built since
    realize(L, A, B, route, o); L.note(route.direct ? 'auto_direct' : 'auto_routed', o.id);
    flushDirty(L);
  }

  for (let [A, B, o] of later) {
    A = L.get(A.id) && (A.dead ? null : A); B = B.dead ? null : B; if (!A || !B) continue;
    const l = connect(L, A, B, { ...o, hintW: 0.5, maxGap: 1.5 });
    if (l) L.note('door_moved', o.id); else L.note('door_failed', o.id);
    flushDirty(L);
  }
  // reconnect islands through the cheapest deferred links (Kruskal over components)
  const comp = () => { const m = new Map(); let k = 0; const adj = new Map(); const ad = (a, b) => { (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); };
    for (const l of L.links) if (!l.off) { ad(l.A, l.B); for (const t of l.through || []) ad(l.A, t); }
    for (const s of L.plan.stairs) if (!s.hidden && !s.conditional) for (const f of s.flights) { const a = L.plan.room(f.a)?.virtual ? well : partOf(L, f.a, f.from), b = L.plan.room(f.b)?.virtual ? well : partOf(L, f.b, f.to); if (a && b) ad(a, b); }
    for (const s of L.spaces) { if (m.has(s) || s.dead) continue; k++; m.set(s, k); const q = [s]; while (q.length) for (const o of adj.get(q.pop()) || []) if (!m.has(o)) { m.set(o, k); q.push(o); } }
    return m; };
  let cm = comp(); const pairs = new Map();
  for (const l of L.links.filter((l) => l.off && l.cand).sort((a, b) => a.cost - b.cost)) {
    const ca = cm.get(l.A), cb = cm.get(l.B); if (ca === undefined || cb === undefined) continue;
    const key = [l.A.building, l.B.building].sort().join('|');
    if (ca !== cb) { if (L.revive(l)) { L.note('revived', l.id); pairs.set(key, 1); cm = comp(); } }
  }
  // keep a second storey of the revived connections so the main routes are not single-file
  for (const l of L.links.filter((l) => l.off && l.cand).sort((a, b) => a.cost - b.cost)) { const key = [l.A.building, l.B.building].sort().join('|'); if (pairs.get(key) === 1 && l.cost < 160 && L.revive(l)) { pairs.set(key, 2); L.note('revived', l.id); } }
  for (const d of ext) extLink(L, d, dims(d));
  flushDirty(L); relink(L);
}

export function flushDirty(L) {
  if (!L.dirty?.size) return;
  const list = [...L.dirty]; L.dirty.clear();
  for (const s of list) {
    if (s.dead) continue;
    const comps = G.components(s.pieces);
    const main = comps[0];
    // keep the component holding an existing portal if any
    let keep = main;
    if (comps.length > 1 && s.portals.length) { const sc = (c) => s.portals.filter((P) => c.some((p) => G.sdf(p, P.inner[0], P.inner[1]) < 0.3)).length * 1000 + G.totalArea(c); keep = comps.slice().sort((a, b) => sc(b) - sc(a))[0]; }
    if (!keep || (G.totalArea(keep) < 12 && !s.named)) { dropSpace(L, s); continue; }
    s.pieces = keep; s.refresh();
    if (!s.circ && !s.portals.length) s.tryRectify(0.75);
    const r = s.inner; if (!s.named && Math.min(r[2] - r[0], r[3] - r[1]) < 2.2) { dropSpace(L, s); continue; }
    // re-seat windows and portals
    for (const P of s.portals.slice()) { if (P.link.gate || P.link.off) continue; const q = add2(P.p, P.n, 0.5); if (s.dist(q[0], q[1]) > -0.1 || Math.abs(s.dist(P.p[0], P.p[1])) > 0.4) { if (L.relocate) L.relocate(P); else invalidate(L, P.link); } }
    s.windows = s.windows.filter((w) => { const q = add2(w.p, w.n, 0.3); return s.has(q[0], q[1]); });
    for (const w of s.windows) { const ne = s.nearestEdge(w.p[0], w.p[1]); w.e = ne.e; w.t = ne.t; }
  }
}
export function invalidate(L, l) {
  if (l.off || l.gate || l.foreign || l.bridge || l.well || l.steps || l.B.ext) return false;
  for (const Q of l.portals) { const k = Q.space.portals.indexOf(Q); if (k >= 0) Q.space.portals.splice(k, 1); }
  for (const t of l.tunnels) { L.kill(t); for (const Q of t.portals) { const k = Q.twin?.space.portals.indexOf(Q.twin) ?? -1; if (k >= 0) Q.twin.space.portals.splice(k, 1); } }
  for (const o of [l.A, l.B, ...(l.through || [])]) for (const Q of o.portals.slice()) if (Q.link === l) o.portals.splice(o.portals.indexOf(Q), 1);
  l.off = true; l.cand = null; (L.pendingRelink ||= []).push(l); return true;
}
export function relink(L) {
  for (let guard = 0; guard < 4 && L.pendingRelink?.length; guard++) {
    const list = L.pendingRelink; L.pendingRelink = [];
    for (const l of list) {
      if (l.A.dead || l.B.dead || l.B.ext) continue;
      const k = L.links.indexOf(l); if (k >= 0) L.links.splice(k, 1);
      const o = { id: l.id, door: l.door, kind: l.kind, width: l.width, height: l.height, hint: l.mid, hintW: 0.3, extra: { secret: l.secret, auto: l.auto } };
      const r = planRoute(L, l.A, l.B, o);
      if (r && r.cost < 120) {
        // a route that borrows a stair approach and then crosses a corridor already joined to B can simply end in that corridor
        const mid = l.auto && r.through?.some((t) => t.link?.gate) && r.through.find((t) => t.circ && t.kind === 'corridor' && !t.named && !t.hero && t !== l.A && t.links.some((k) => !k.off && k.direct && (k.A === l.B || k.B === l.B)));
        const r2 = mid && !l.A.named && !l.B.named ? planRoute(L, l.A, mid, o) : null;
        if (r2 && r2.cost < 120) { realize(L, l.A, mid, r2, o); L.note('relinked', l.id, '->', mid.id); }
        else { realize(L, l.A, l.B, r, o); L.note('relinked', l.id); }
        flushDirty(L);
      }
      else { l.cand = { A: l.A, B: l.B, o }; l.cost = 200; L.links.push(l); }
    }
  }
}
function dropSpace(L, s) {
  L.kill(s, s.cutBy?.[s.cutBy.length - 1]); L.note('absorbed', s.id, '(carved)');
  for (const l of s.links) { l.off = true; l.cand = null; for (const P of l.portals) { const i = P.space.portals.indexOf(P); if (i >= 0) P.space.portals.splice(i, 1); } for (const t of l.tunnels) L.kill(t); }
}

function graphDist(L, A, B, max) {
  const dist = new Map([[A, 0]]), q = [[0, A]];
  while (q.length) {
    q.sort((a, b) => a[0] - b[0]); const [d, s] = q.shift();
    if (s === B) return d; if (d > (dist.get(s) ?? Infinity)) continue;
    for (const l of s.links) { if (l.off) continue; for (const o of [l.A, l.B, ...(l.through || [])]) { if (o === s || !o.links) continue; const nd = d + l.len + 8; if (nd < max && nd < (dist.get(o) ?? Infinity)) { dist.set(o, nd); q.push([nd, o]); } } }
    for (const f of s.stairLinks || []) { const o = f.A === s ? f.B : f.A, nd = d + 25; if (nd < max && nd < (dist.get(o) ?? Infinity)) { dist.set(o, nd); q.push([nd, o]); } }
  }
  return Infinity;
}

/** Link where one side belongs to another team: honour the plan's door position and path. */
function foreignLink(L, A, B, d, o) {
  const mine = A.external ? B : A, theirs = A.external ? A : B, flip = mine === B;
  const hint = [d.pos[0], d.pos[2]];
  let pts;
  {
    const g = L.plan.geom, exact = Math.abs(d.normal[0]) > 0.999 || Math.abs(d.normal[1]) > 0.999;
    const edge = (R, p) => {
      if (R.shape === 'round') { const u = norm2(p[0] - R.center[0], p[1] - R.center[1]); return [R.center[0] + u[0] * R.radius, R.center[1] + u[1] * R.radius]; }
      const l = g.toLocal(R, p[0], p[1]), hx = R.size[0] / 2, hz = R.size[1] / 2, ex = Math.abs(l[0]) - hx, ez = Math.abs(l[1]) - hz;
      let useX = ex > ez;
      if (exact && Math.abs(ex - ez) < 1.5) { const hl = g.rot(d.normal[0], d.normal[1], -(R.yaw || 0)); if (Math.abs(hl[0]) > 0.9) useX = true; else if (Math.abs(hl[1]) > 0.9) useX = false; }
      const m = Math.min(d.width / 2 + 0.1, (useX ? hz : hx) - 0.01), cl = (v, a) => Math.max(-a, Math.min(a, v));
      return useX ? g.toWorld(R, (Math.sign(l[0]) || 1) * hx, cl(l[1], hz - m)) : g.toWorld(R, cl(l[0], hx - m), (Math.sign(l[1]) || 1) * hz);
    };
    let pa = d.via ? [d.via[0][0], d.via[0][2]] : hint, pb = d.via ? [d.via[d.via.length - 1][0], d.via[d.via.length - 1][2]] : hint;
    let a = edge(L.plan.room(d.a), pa), b = edge(L.plan.room(d.b), pb);
    if (flip) [a, b] = [b, a];
    pts = [a, b];
  }
  const l = mkLink(L, A, B, o); l.foreign = true; l.width = d.width; l.height = d.height;
  const gap = d2(pts[0], pts[pts.length - 1]);
  let ax = gap > 0.3 ? norm2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) : null;
  const ne = mine.nearestEdge(pts[0][0], pts[0][1]);
  const round = d.kind === 'round' || d.kind === 'portrait', rr = Math.max(d.width, d.height) / 2 + 0.05;
  const P = addPortal(mine, l, pts[0], { other: theirs, width: round ? rr * 2 : d.width, height: round ? rr * 2 - 0.12 : d.height, depth: Math.min(gap, 3), free: true });
  P.foreign = true; P.lead = false; P.fpts = pts; P.faxis = ax || [-ne.n[0], -ne.n[1]];
  if (ax) { const c = Math.abs(ax[0] * ne.n[0] + ax[1] * ne.n[1]); if (c < 0.97) { P.fwidth = P.width; P.width = Math.min(P.width / Math.max(c, 0.5), P.width * 2); } }
  const far = add2(pts[pts.length - 1], P.faxis, 1.2);
  let path = [P.inner, P.p, ...(gap > 0.1 ? pts.slice(1) : []), far];
  // walkable threshold across the gap (the other owner builds the visible passage)
  if (gap > 0.05) l.bridgeFloor = { pts: [P.p, ...pts.slice(1)], width: d.width, y: mine.y };
  l.pts = flip ? path.reverse() : path; l.mid = P.p; l.dir = [-P.n[0], -P.n[1]]; l.len = gap + 2; l.gap = gap;
  return commit(L, l);
}

function stepLink(L, A, B, d, o) {
  // 1 m level change between two passages: join with a short flight of steps inside the lower one
  const lo = A.y < B.y ? A : B, hi = lo === A ? B : A, hint = [d.pos[0], d.pos[2]];
  const l = mkLink(L, A, B, o);
  const pl = lo.nearestEdge(...hint), ph = hi.nearestEdge(...hint);
  const rise = hi.y - lo.y, run = rise / 0.4;
  const top = add2(pl.p, pl.n, 1.6), bot = add2(top, pl.n, run);
  l.steps = { lo: bot, hi: top, y0: lo.y, y1: hi.y, width: Math.min(d.width, 3.4), space: lo, landing: [top, pl.p, ph.p] };
  const a = addPortal(lo, l, pl.p, { other: hi, width: d.width, height: lo.h - rise, free: true, y: hi.y }), b = addPortal(hi, l, ph.p, { other: lo, width: d.width, height: hi.h, free: true });
  a.twin = b; b.twin = a; a.lead = true; a.inner = add2(bot, pl.n, 0.6);
  lo.blocks.push({ poly: G.segPoly(add2(pl.p, pl.n, -1), bot, 2.2), hard: false, steps: true });
  let path = [a.inner, bot, top, pl.p, ph.p, b.inner];
  l.pts = lo === A ? path : path.reverse(); l.mid = pl.p; l.dir = pl.n; l.len = run + 4;
  l.yAt = stepYAt({ bot, n: pl.n, run, lo, rise });
  return commit(L, l);
}
/** Height along a flight of steps. `$y` keeps the inputs so a cached layout can rebuild the function. */
export function stepYAt(y) {
  const { bot, n, run, lo, rise } = y;
  const f = (p) => { const t = ((p[0] - bot[0]) * -n[0] + (p[1] - bot[1]) * -n[1]) / run; return lo.y + rise * Math.max(0, Math.min(1, t)); };
  f.$y = y;
  return f;
}

function stub(id, p, y) { return { id, ext: true, p, y, links: [], portals: [], isSpaceEnd: false }; }

function bridgeLink(L, d, dm) {
  const v0 = [d.via[0][0], d.via[0][2]], v1 = [d.via[1][0], d.via[1][2]];
  const A = partOf(L, d.a, v0), B = partOf(L, d.b, v1); if (!A || !B) return;
  const u = norm2(v1[0] - v0[0], v1[1] - v0[1]);
  const l = mkLink(L, A, B, { id: d.id, door: d, kind: 'arch', ...dm, extra: { bridge: d.bridge } });
  const ends = [];
  for (const [S, v, dir] of [[A, v0, u], [B, v1, [-u[0], -u[1]]]]) {
    // walk back from the bridge end into S
    let p = null; for (let t = 0.5; t < 20; t += 0.2) { const q = add2(v, dir, -t); if (S.has(q[0], q[1])) { p = q; break; } }
    const sub = mkLink(L, S, stub('br', v, S.y), { id: d.id + (S === A ? '.a' : '.b'), kind: 'arch', ...dm });
    const start = p ? S.nearestEdge(p[0], p[1]).p : S.nearestEdge(v[0], v[1]).p;
    const endp = add2(v, dir, 0.3);
    if (d2(start, v) < 0.3 || S.has(v[0], v[1]) || (v[0] - start[0]) * dir[0] + (v[1] - start[1]) * dir[1] < 0.3) { const P = addPortal(S, sub, start, { width: dm.width, free: true }); P.lead = true; sub.pts = [P.inner, P.p, add2(P.p, dir, Math.max(0.5, (endp[0] - P.p[0]) * dir[0] + (endp[1] - P.p[1]) * dir[1]))]; }
    else { carve(L, sub, [start, endp], { openEnd: true, noThrough: false }); L.links.splice(L.links.indexOf(sub), 1); S.links.pop(); }
    for (const P of sub.portals) P.link = l; for (const t of sub.tunnels) { t.link = l; for (const P of t.portals) P.link = l; }
    l.portals.push(...sub.portals); l.tunnels.push(...sub.tunnels); ends.push(sub.pts);
  }
  l.pts = [...ends[0], ...ends[1].slice().reverse()]; l.deck = [v0, v1, d.width]; l.mid = v0; l.dir = u; l.len = d2(v0, v1) + 6;
  commit(L, l); flushDirty(L);
}

function extLink(L, d, dm) {
  const A = partOf(L, d.a, d.pos); if (!A) return;
  const p = [d.pos[0], d.pos[2]], n = norm2(d.normal[0], d.normal[1]);
  const E = stub(d.b, p, d.pos[1]);
  const l = mkLink(L, A, E, { id: d.id, door: d, kind: d.kind, ...dm, extra: { exterior: true } });
  if (A.external) { l.foreign = true; l.pts = [p]; l.len = 5; commit(L, l); return; }
  // find where the inward ray from the facade point meets A; snap to the wall normal when close
  let hit = null;
  for (let t = 0; t < 30; t += 0.2) { const q = add2(p, n, -t); if (A.has(q[0], q[1])) { hit = q; break; } }
  let ne = A.nearestEdge(...(hit || p));
  let start = ne.p, pts;
  const b = A.bld;
  // choose the facade crossing: straight out along the wall normal if that stays near the plan door
  const out = [-ne.n[0], -ne.n[1]];
  let f = null; for (let t = 0; t < 30; t += 0.1) { const q = add2(start, out, t); if (!b || L.plan.geom.shapeSDF(b, q[0], q[1]) > 0) { f = q; break; } }
  let end, dir;
  if (f && d2(f, p) < 3.5) { end = f; dir = out; pts = [start, end]; }
  else { end = p; dir = n; const k = add2(p, n, -Math.min(2, d2(start, p) / 2)); pts = d2(start, p) > 4 ? [start, add2(start, out, 1.5), k, end] : [start, end]; }
  const ev = evalPath(L, A, null, pts, dm.width, { airCost: 0 });
  if (portalClash(A, start, dm.width, 0.8)) { l.off = true; L.links.push(l); L.note('ext_dropped', d.id); return; }
  if (ev.cost > ev.len + 60 || ev.through.length) { l.off = true; L.links.push(l); L.note('ext_dropped', d.id); return; }
  // other rooms directly outside?
  const outside = add2(end, dir, 1.5);
  if (L.index.at(outside[0], d.pos[1] + 1, outside[1]) || inBuilding(L, outside[0], d.pos[1] + 1, outside[1])) { l.off = true; L.links.push(l); L.note('ext_dropped', d.id); return; }
  carve(L, l, pts, { openEnd: true, portalKind: 'arch' });
  l.facade = { p: end, dir }; l.mid = end; l.dir = dir;
  l.pts.push(add2(end, dir, 2.5));
  for (const t of l.tunnels) t.exposed = false;
  flushDirty(L);
}

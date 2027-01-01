// Discovers the cliff terraces and stairs generated after the courts, so open courts can meet them cleanly.
import * as cliff from '../cliff.js';
import { Geo, obb, circ, frame2, shapeD } from './util.js';

let cache = null;

function sandbox(C) {
  const S = Object.create(C);
  for (const k of Object.keys(C)) if (Array.isArray(C[k])) S[k] = [];
  S.counts = { ...C.counts }; S.views = {}; S._xm = new Map(); S._memo = new Map(); S.chunks = new Map();
  S.turrets = (C.turrets || []).slice();
  S.T = { addWindow: () => 1, palette: () => 0, addFacade: () => ({ id: 0, fresh: false, data: new Uint8ClampedArray(4), pw: 1, ph: 1, t: 1, u0: 0, v0: 0 }) };
  S.site = Object.create(C.site); S.site.extra = C.site.extra.slice();
  S.kits = new Map(); S.def = (n) => n; S.has = () => true; S.marks = [];
  S.put = (n, x, y, z) => { if (String(n).startsWith('merlon')) S.marks.push(S.g.tp(x, y + 1.3, z)); return null; };
  S.each = (name, fn) => {
    if (String(name).startsWith('enceinte')) return null;
    const g = new Geo(1024, 2); S.rec = true; S.lod = 2; S.g = g; S.chunk = { name, geos: [g] };
    fn(g, 2); S.chunks.set(name, S.chunk); return S.chunk;
  };
  return S;
}

/** Returns {decks:[{P,top}], stairs:[{o,F,top,head}], towers:[o]}. */
export function foreignWorks(C) {
  if (cache && cache.C === C) return cache.W;
  const W = { decks: [], stairs: [], towers: [], geos: [], marks: [], ramps: [] };
  cache = { C, W };
  try {
    if (!cliff.plan || !cliff.build) return W;
    const S = sandbox(C);
    cliff.plan(S);
    for (const R of S.runs || []) {
      if (!R.pts || !R.segs || Math.abs(R.y - 63.4) > 1.5) continue;
      for (const i of R.segs) { const A = R.pts[i], B = R.pts[i + 1]; if (A?.e && B?.e && A.b && B.b) W.decks.push({ P: [A.e, B.e, B.b, A.b], top: R.y, id: R.id }); }
    }
    for (const b of S.bastions || []) W.towers.push(circ(b.x, b.z, b.r + 2.5));
    // only the one-off works (stairs) need a dry run
    S.runs = []; S.bastions = []; S.enceinte = [];
    cliff.build(S);
    const ramps = (W.ramps = S.colliders.filter((c) => c.t === 'ramp'));
    for (const c of S.chunks.values()) W.geos.push(c.geos[0]);
    W.marks = S.marks;
    for (const c of S.colliders) {
      if (c.t !== 'box' || c.h[0] < 3 || c.h[2] < 2) continue;
      const o = obb(c.c[0], c.c[2], c.h[0], c.h[2], c.yaw), top = c.c[1] + c.h[1];
      const r = ramps.find((q) => Math.abs(q.b[1] - top) < 0.5 && shapeD(o, q.b[0], q.b[2]) < 3);
      if (!r) continue;
      const F = frame2(o.x, o.z, o.yaw), hl = F.l(r.b[0], r.b[2]);
      W.stairs.push({ o, F, top, head: hl[0], side: Math.sign(hl[0]) || -1 });
    }
  } catch (e) { console.warn('[castle] courts: cliff survey skipped', e?.message); }
  return W;
}

/** Coarse map of the highest foreign surface around a point. Returns (x,z) => top or -1e9. */
export function heightMap(W, cx, cz, ext, y0, y1, cs = 1) {
  const n = Math.ceil((ext * 2) / cs), A = new Float32Array(n * n).fill(-1e9);
  const put = (x, y, z) => { if (y < y0 || y > y1) return; const i = Math.floor((x - cx + ext) / cs), j = Math.floor((z - cz + ext) / cs); if (i < 0 || j < 0 || i >= n || j >= n) return; const k = j * n + i; if (y > A[k]) A[k] = y; };
  for (const m of W.marks) put(m[0], m[1], m[2]);
  for (const g of W.geos) {
    const F = g.F, I = g.I;
    for (let t = 0; t < g.ni; t += 3) {
      const a = I[t] * 16, b = I[t + 1] * 16, c = I[t + 2] * 16;
      const top = Math.max(F[a + 1], F[b + 1], F[c + 1]); if (top < y0 || Math.min(F[a + 1], F[b + 1], F[c + 1]) > y1) continue;
      if (Math.max(F[a], F[b], F[c]) < cx - ext || Math.min(F[a], F[b], F[c]) > cx + ext || Math.max(F[a + 2], F[b + 2], F[c + 2]) < cz - ext || Math.min(F[a + 2], F[b + 2], F[c + 2]) > cz + ext) continue;
      const l = Math.max(Math.hypot(F[b] - F[a], F[b + 2] - F[a + 2]), Math.hypot(F[c] - F[a], F[c + 2] - F[a + 2]), Math.hypot(F[c] - F[b], F[c + 2] - F[b + 2]));
      const m = Math.min(40, Math.max(1, Math.ceil(l / (cs * 0.9))));
      const vert = Math.abs((F[b] - F[a]) * (F[c + 2] - F[a + 2]) - (F[c] - F[a]) * (F[b + 2] - F[a + 2])) < 0.05;
      if (vert) { for (const [p, q] of [[a, b], [b, c], [c, a]]) for (let i = 0; i <= m; i++) { const u = i / m; put(F[p] + (F[q] - F[p]) * u, Math.min(y1, F[p + 1] + (F[q + 1] - F[p + 1]) * u), F[p + 2] + (F[q + 2] - F[p + 2]) * u); } continue; }
      for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) {
        const u = i / m, v = j / m, w = 1 - u - v;
        put(F[a] * w + F[b] * u + F[c] * v, Math.min(y1, F[a + 1] * w + F[b + 1] * u + F[c + 1] * v), F[a + 2] * w + F[b + 2] * u + F[c + 2] * v);
      }
    }
  }
  return (x, z) => { const i = Math.floor((x - cx + ext) / cs), j = Math.floor((z - cz + ext) / cs); return i < 0 || j < 0 || i >= n || j >= n ? -1e9 : A[j * n + i]; };
}

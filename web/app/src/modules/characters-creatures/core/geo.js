// Creature geometry accumulator: lofts, parametric patches, feather cards, skin weights.
import { add, sub, mul, mad, dot, cross, len, dist, norm, mix3, ortho, spline, clamp, sat, lerp, smooth, TAU, PI } from './util.js';

/** Surface kinds understood by the shared creature shader. */
export const K = {
  PLAIN: 0,     // vertex-tinted / palette plain surface
  FUR: 1,       // triplanar fur in rest space
  PLUMAGE: 2,   // overlapping contour feathers along uv
  FEATHER: 3,   // individual feather card (cutout)
  KERATIN: 4,   // beak, claw, hoof, horn
  EYE: 5,
  SKIN: 6,      // hide / skin / squid mantle
  SCALE: 7,     // fish scales
  MEMBRANE: 8,  // bat / thestral wing
  HAIR: 9,      // hair card (cutout)
  DISC: 10,     // owl facial disc
  PELT: 11,     // baked coat with shell fur (hero cat)
  SOLID: 12,    // literal vertex colour
  CHITIN: 13,
  FIN: 15,      // fin membrane with rays (uv.x across rays, uv.y root->edge)
  OWLCOAT: 14,  // plumage + facial disc evaluated in rest space
};

export const CUTOUT_KINDS = new Set([K.FEATHER, K.HAIR]);

/**
 * Vertex attributes:
 *  c[4] masks (meaning depends on kind), e[4] = ao + 3 extras, uv, param (float), kind, sub
 *  t = tangent (world-space flow / u direction), or for triplanar kinds the rest normal is sent instead.
 */
export class Geo {
  constructor(cap = 4096) {
    this.n = 0; this.cap = 0;
    this._grow(cap);
    this.idx = [];
    this.pen = { kind: K.PLAIN, sub: 0, c: [0, 0, 0, 0], e: [1, 0, 0, 0], param: 0, q: [0, 0, 0], bones: [0, 0, 0, 0], w: [1, 0, 0, 0], t: null, cls: -1 };
    this.xf = null; // optional transform fn(p)->p
    this.groups = {}; this.morph = null; // Map-like arrays: per vertex [x,y,z,bone,nx,ny,nz,ch] or null
  }
  _grow(cap) {
    const g = (T, k, old) => { const a = new T(cap * k); if (old) a.set(old.subarray(0, this.n * k)); return a; };
    this.P = g(Float32Array, 3, this.P); this.N = g(Float32Array, 3, this.N); this.T = g(Float32Array, 4, this.T);
    this.UV = g(Float32Array, 2, this.UV); this.C = g(Float32Array, 4, this.C); this.E = g(Float32Array, 4, this.E);
    this.PR = g(Float32Array, 1, this.PR); this.KD = g(Uint8Array, 2, this.KD); this.Q = g(Float32Array, 4, this.Q);
    this.B = g(Uint8Array, 4, this.B); this.W = g(Float32Array, 4, this.W); this.CL = g(Uint8Array, 1, this.CL);
    this.cap = cap;
  }
  kind(k, sub = 0) { const p = this.pen; p.kind = k; p.sub = sub; p.c = [0, 0, 0, 0]; p.e = [1, 0, 0, 0]; p.param = 0; p.q = [0, 0, 0]; p.t = null; p.cls = -1; return this; }
  bone(i, j = 0, w = 0) { this.pen.bones = [i, j, 0, 0]; this.pen.w = [1 - w, w, 0, 0]; return this; }
  skin(b, w) { this.pen.bones = b; this.pen.w = w; return this; }
  color(a, b = 0, c = 0, d = 0) { this.pen.c = Array.isArray(a) ? [a[0], a[1], a[2], a[3] ?? 0] : [a, b, c, d]; return this; }
  /** Literal colour surface. */
  solid(c, gloss = 0, metal = 0, glow = 0) { this.kind(K.SOLID); this.pen.c = [Math.sqrt(c[0]), Math.sqrt(c[1]), Math.sqrt(c[2]), 1]; this.pen.e = [1, gloss, metal, glow]; return this; }

  vert(p, n, u = 0, v = 0) {
    if (this.n >= this.cap) this._grow(this.cap * 2);
    const i = this.n++, s = this.pen;
    this.P[i * 3] = p[0]; this.P[i * 3 + 1] = p[1]; this.P[i * 3 + 2] = p[2];
    this.N[i * 3] = n[0]; this.N[i * 3 + 1] = n[1]; this.N[i * 3 + 2] = n[2];
    this.UV[i * 2] = u; this.UV[i * 2 + 1] = v;
    for (let k = 0; k < 4; k++) { this.C[i * 4 + k] = s.c[k] || 0; this.E[i * 4 + k] = s.e[k] || 0; this.B[i * 4 + k] = s.bones[k] || 0; this.W[i * 4 + k] = s.w[k] || 0; }
    this.PR[i] = s.param; this.KD[i * 2] = s.kind; this.KD[i * 2 + 1] = s.sub;
    this.Q[i * 4] = s.q[0] || 0; this.Q[i * 4 + 1] = s.q[1] || 0; this.Q[i * 4 + 2] = s.q[2] || 0; this.Q[i * 4 + 3] = s.q[3] || 0;
    if (s.t) { this.T[i * 4] = s.t[0]; this.T[i * 4 + 1] = s.t[1]; this.T[i * 4 + 2] = s.t[2]; this.T[i * 4 + 3] = s.t[3] ?? 1; }
    else { this.T[i * 4] = this.T[i * 4 + 1] = this.T[i * 4 + 2] = 0; this.T[i * 4 + 3] = 1; }
    this.CL[i] = s.cls >= 0 ? s.cls : CUTOUT_KINDS.has(s.kind) ? 1 : 0;
    return i;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  pos(i) { return [this.P[i * 3], this.P[i * 3 + 1], this.P[i * 3 + 2]]; }
  nrm(i) { return [this.N[i * 3], this.N[i * 3 + 1], this.N[i * 3 + 2]]; }
  get tris() { return this.idx.length / 3; }

  /** Recompute normals for a vertex/index range. */
  smoothNormals(v0 = 0, i0 = 0, v1 = this.n, i1 = this.idx.length) {
    const P = this.P, N = this.N, I = this.idx;
    N.fill(0, v0 * 3, v1 * 3);
    for (let i = i0; i < i1; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      N[a] += nx; N[a + 1] += ny; N[a + 2] += nz; N[b] += nx; N[b + 1] += ny; N[b + 2] += nz; N[c] += nx; N[c + 1] += ny; N[c + 2] += nz;
    }
    for (let i = v0; i < v1; i++) { const o = i * 3, l = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1; N[o] /= l; N[o + 1] /= l; N[o + 2] /= l; }
  }

  /**
   * Parametric patch. fn(u,v) -> [x,y,z]. Front face = cross(du, dv) unless flip.
   * o: { wrap, flip, uv(u,v,p)->[u,v], attr(pen,u,v,p,n), normal(u,v,p,n)->n, auto (orient outward from centre fn or point) }
   */
  patch(nu, nv, fn, o = {}) {
    const W = nu + 1, H = nv + 1, pts = new Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) pts[j * W + i] = fn(i / nu, j / nv);
    const at = (i, j) => {
      if (o.wrap) i = ((i % nu) + nu) % nu; else i = clamp(i, 0, nu);
      return pts[clamp(j, 0, nv) * W + i];
    };
    const nrmAt = (i, j) => {
      let du = sub(at(i + 1, j), at(i - 1, j));
      const dv = sub(at(i, j + 1), at(i, j - 1));
      if (len(du) < 1e-9) { const jj = j === 0 ? 1 : j === nv ? nv - 1 : Math.min(nv, j + 1); du = sub(at(i + 1, jj), at(i - 1, jj)); }
      return { n: norm(cross(du, dv)), du, dv };
    };
    let flip = !!o.flip;
    if (o.inside) {
      // choose orientation so normals point away from an interior reference
      let s = 0;
      for (let k = 1; k < 8; k++) {
        const i = Math.floor((nu * k) / 8), j = Math.floor((nv * ((k * 3) % 7 + 1)) / 8);
        const { n } = nrmAt(i, j), p = at(i, j), c = typeof o.inside === 'function' ? o.inside(i / nu, j / nv) : o.inside;
        s += dot(n, sub(p, c));
      }
      flip = s < 0; if (o.inward) flip = !flip;
    }
    const base = this.n, sg = flip ? -1 : 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const u = i / nu, v = j / nv, p = pts[j * W + i];
      let { n, du, dv } = nrmAt(i, j);
      n = mul(n, sg);
      if (o.normal) n = o.normal(u, v, p, n);
      const uv = o.uv ? o.uv(u, v, p) : [u, v];
      if (o.attr) o.attr(this.pen, u, v, p, n);
      if (!o.keepT) {
        let t = len(du) > 1e-10 ? norm(du) : [1, 0, 0];
        if (o.uv && o.uvT !== false) {
          // derive tangent handedness from uv
          const i2 = i < nu ? i + 1 : i - 1, j2 = j < nv ? j + 1 : j - 1;
          const a = o.uv(i2 / nu, v, at(i2, j)), b = o.uv(u, j2 / nv, at(i, j2));
          const su = (a[0] - uv[0]) * (i < nu ? 1 : -1), sv = (b[1] - uv[1]) * (j < nv ? 1 : -1);
          if (su < 0) t = mul(t, -1);
          const bt = cross(n, t);
          const h = dot(bt, dv) * (sv < 0 ? -1 : 1) < 0 ? -1 : 1;
          this.pen.t = [t[0], t[1], t[2], h];
        } else this.pen.t = [t[0], t[1], t[2], dot(cross(n, t), dv) < 0 ? -1 : 1];
      }
      this.vert(p, n, uv[0], uv[1]);
    }
    this.pen.t = null;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (o.skip && o.skip((i + 0.5) / nu, (j + 0.5) / nv)) continue;
      const a = base + j * W + i;
      if (flip) this.quad(a, a + W, a + W + 1, a + 1); else this.quad(a, a + 1, a + W + 1, a + W);
    }
    return { base, W, H, at: (i, j) => base + j * W + i };
  }

  /**
   * Loft along a spline. keys: [[x,y,z, rx, ry, ...extra]] ; rx = half width (side), ry = half height (up).
   * o: { seg, rings, up, side, shape(theta, t, key)->scale | [sx, sy], capStart, capEnd, uvScale, attr(pen, t, theta, p, n, key), twist }
   * theta = 0 on the +side, PI/2 on top (up), -PI/2 underneath.
   * Returns a sampler { frame(t), point(t, theta, k) }.
   */
  loft(keys, o = {}) {
    const L = makeLoft(keys, o);
    const seg = o.seg || 12, rings = o.rings || Math.max(4, keys.length * 4);
    const t0 = o.t0 ?? 0, t1 = o.t1 ?? 1;
    const circ = o.circ ?? L.circ, length = L.length;
    const uvs = o.uvScale ?? 1;
    const seam = o.seam ?? -PI / 2;
    const res = this.patch(seg, rings, (u, v) => L.point(lerp(t0, t1, v), seam + u * TAU), {
      wrap: true, inside: (u, v) => L.frame(lerp(t0, t1, v)).c,
      uv: o.uv || ((u, v) => [u * circ * uvs, v * length * uvs]),
      attr: o.attr ? (pen, u, v, p, n) => { const t = lerp(t0, t1, v); o.attr(pen, t, seam + u * TAU, p, n, L.frame(t).k); } : null,
      normal: o.normal,
    });
    L.res = res;
    return L;
  }

  /** Simple tapered tube through points with radii. */
  tube(pts, r0, r1 = r0, o = {}) {
    const keys = pts.map((p, i) => { const t = i / (pts.length - 1); const r = typeof r0 === 'function' ? r0(t) : lerp(r0, r1, t); return [p[0], p[1], p[2], Array.isArray(r) ? r[0] : r, Array.isArray(r) ? r[1] : r]; });
    return this.loft(keys, { seg: 8, rings: pts.length * 3, round: true, ...o });
  }

  /** Ellipsoid / deformed sphere. o: { axes:[X,Y,Z], deform(dir)->scale, seg, rings, attr } pole axis = axes[1] */
  blob(c, r, o = {}) {
    const [X, Y, Z] = o.axes || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const R = typeof r === 'number' ? [r, r, r] : r;
    const a0 = o.a0 ?? -PI / 2, a1 = o.a1 ?? PI / 2;
    const dirOf = (u, v) => { const th = u * TAU, ph = lerp(a0, a1, v); return [Math.cos(ph) * Math.cos(th), Math.sin(ph), Math.cos(ph) * Math.sin(th)]; };
    return this.patch(o.seg || 12, o.rings || 8, (u, v) => {
      const d = dirOf(u, v); let k = o.deform ? o.deform(d) : 1;
      const kk = Array.isArray(k) ? k : [k, k, k];
      const x = d[0] * R[0] * kk[0], y = d[1] * R[1] * kk[1], z = d[2] * R[2] * kk[2];
      return [c[0] + X[0] * x + Y[0] * y + Z[0] * z, c[1] + X[1] * x + Y[1] * y + Z[1] * z, c[2] + X[2] * x + Y[2] * y + Z[2] * z];
    }, { wrap: true, inside: c, uv: o.uv, attr: o.attr ? (pen, u, v, p, n) => o.attr(pen, dirOf(u, v), p, n, u, v) : null, inward: o.inward });
  }

  /**
   * Eyeball looking along `fwd`. uv = planar coords on the iris plane in units of eye radius.
   */
  eye(c, r, fwd, up = [0, 1, 0], o = {}) {
    const F = norm(fwd), X = norm(cross(up, F)), Y = cross(F, X);
    const seg = o.seg || 16, rings = o.rings || 8, maxA = o.maxA ?? 1.9, bulge = o.bulge ?? 0.08;
    return this.patch(seg, rings, (u, v) => {
      const a = Math.pow(v, 1.3) * maxA, th = u * TAU;
      const rr = r * (1 + bulge * Math.exp(-(a * a) / 0.25));
      const s = Math.sin(a), x = Math.cos(th) * s * rr, y = Math.sin(th) * s * rr, z = Math.cos(a) * rr;
      return [c[0] + X[0] * x + Y[0] * y + F[0] * z, c[1] + X[1] * x + Y[1] * y + F[1] * z, c[2] + X[2] * x + Y[2] * y + F[2] * z];
    }, {
      wrap: true, inside: c,
      uv: (u, v) => { const a = Math.pow(v, 1.3) * maxA, th = u * TAU, s = a < PI / 2 ? Math.sin(a) : 1 + (a - PI / 2); return [Math.cos(th) * s, Math.sin(th) * s]; },
      attr: o.attr, normal: (u, v, p) => norm(sub(p, c)),
    });
  }

  /**
   * Feather / leaf card. root, dir (along shaft), nrm (dorsal normal).
   * o: { len, wid (half width), asym (outer vane fraction), bend (droop along -nrm), sweep (sideways curve), cup, segs, cols, shape, twist }
   * uv: x = -1..1 across (0 = shaft), y = 0..1 root->tip.
   */
  feather(root, dir, nrm, o = {}) {
    const D = norm(dir), S = norm(cross(D, nrm)), N = cross(S, D); // S = D x N ; N = S x D
    const L = o.len, Wd = o.wid, segs = o.segs ?? 5, cols = o.cols ?? 2;
    const asym = o.asym ?? 0.5, bend = o.bend ?? 0.08, sweep = o.sweep ?? 0, cup = o.cup ?? 0.15, twist = o.twist ?? 0;
    const shape = o.shape || featherShape;
    const sideSign = o.side ?? 1;
    return this.patch(cols, segs, (u, v) => {
      const x = u * 2 - 1;
      const w = shape(v) * Wd;
      const outer = x * sideSign > 0;
      const ww = w * (outer ? asym * 2 : (1 - asym) * 2);
      let s = S, n = N;
      if (twist) { const a = twist * v, c = Math.cos(a), sn = Math.sin(a); s = add(mul(S, c), mul(N, sn)); n = add(mul(N, c), mul(S, -sn)); }
      const along = v * L, drop = -bend * L * v * v + (o.lift || 0) * L * Math.sin(v * PI), lat = sweep * L * v * v;
      const off = x * ww, cupd = -cup * Math.abs(x) * w + (o.ridge || 0) * (1 - Math.abs(x)) * w;
      let p = [root[0] + D[0] * along + s[0] * (off + lat) + n[0] * (drop + cupd), root[1] + D[1] * along + s[1] * (off + lat) + n[1] * (drop + cupd), root[2] + D[2] * along + s[2] * (off + lat) + n[2] * (drop + cupd)];
      if (o.warp) p = o.warp(p, x, v);
      return p;
    }, {
      inside: mad(mad(root, D, L * 0.5), N, -L),
      uv: (u, v) => [(u * 2 - 1) * sideSign, v],
      attr: o.attr ? (pen, u, v, p, n) => o.attr(pen, (u * 2 - 1) * sideSign, v, p, n) : null,
      normal: o.normal ? (u, v, p, n) => o.normal(p, n, v) : null,
    });
  }

  /** Mirror everything added since (v0,i0) across X. boneMap(i)->i */
  mirror(v0, i0, boneMap = (b) => b) {
    const v1 = this.n, i1 = this.idx.length, off = v1 - v0;
    while (this.n + off > this.cap) this._grow(this.cap * 2);
    const cp = (A, k) => A.copyWithin(v1 * k, v0 * k, v1 * k);
    if (this.morph) for (let i = v0; i < v1; i++) { const m = this.morph[i]; if (m) this.morph[i + off] = [-m[0], m[1], m[2], boneMap(m[3]), -m[4], m[5], m[6], m[7] === 0 && this.mirrorCh ? 1 : m[7]]; }
    cp(this.P, 3); cp(this.N, 3); cp(this.T, 4); cp(this.UV, 2); cp(this.C, 4); cp(this.E, 4); cp(this.PR, 1); cp(this.KD, 2); cp(this.Q, 4); cp(this.B, 4); cp(this.W, 4); cp(this.CL, 1);
    for (let i = v1; i < v1 + off; i++) {
      this.P[i * 3] *= -1; this.N[i * 3] *= -1; this.T[i * 4] *= -1; this.T[i * 4 + 3] *= -1;
      for (let k = 0; k < 4; k++) this.B[i * 4 + k] = boneMap(this.B[i * 4 + k]);
    }
    this.n += off;
    for (let i = i0; i < i1; i += 3) this.idx.push(this.idx[i] + off, this.idx[i + 2] + off, this.idx[i + 1] + off);
    return this;
  }
  /** Attach a morph target (bind-space position/normal carried by `bone`) to vertex i. ch 0|1 selects instParams.z|w. */
  setMorph(i, p, n, bone, ch = 0) { (this.morph ||= [])[i] = [p[0], p[1], p[2], bone, n[0], n[1], n[2], ch]; }
  /** Build fn() on +X and mirror to -X. */
  sym(fn, boneMap) { const v0 = this.n, i0 = this.idx.length; fn(); this.mirror(v0, i0, boneMap); return this; }

  transform(v0, fn, nfn) {
    for (let i = v0; i < this.n; i++) {
      const p = fn(this.pos(i), i); this.P.set(p, i * 3);
      if (nfn) { this.N.set(norm(nfn(this.nrm(i), i)), i * 3); const t = nfn([this.T[i * 4], this.T[i * 4 + 1], this.T[i * 4 + 2]], i); this.T[i * 4] = t[0]; this.T[i * 4 + 1] = t[1]; this.T[i * 4 + 2] = t[2]; }
    }
  }

  /** Assign skin weights from bone segments [{b, a, c, r, k}] for vertices >= v0. */
  autoSkin(segs, v0 = 0, v1 = this.n, o = {}) {
    const fall = o.falloff ?? 4, filter = o.filter;
    const ws = new Float32Array(segs.length);
    for (let i = v0; i < v1; i++) {
      const p = this.pos(i);
      if (filter && !filter(p, i)) continue;
      let best = Infinity;
      for (let s = 0; s < segs.length; s++) {
        const S = segs[s];
        if (S.when && !S.when(p, i)) { ws[s] = Infinity; continue; }
        const d = segDist(p, S.a, S.c || S.a) / (S.r || 1);
        ws[s] = d; if (d < best) best = d;
      }
      const acc = new Map();
      for (let s = 0; s < segs.length; s++) {
        if (ws[s] === Infinity) continue;
        const w = Math.exp(-(ws[s] - best) * fall) * (segs[s].k ?? 1);
        if (w > 0.01) acc.set(segs[s].b, (acc.get(segs[s].b) || 0) + w);
      }
      this.setWeights(i, acc);
    }
  }
  setWeights(i, acc) {
    const arr = [...acc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    let sum = 0; for (const e of arr) sum += e[1];
    for (let k = 0; k < 4; k++) { this.B[i * 4 + k] = arr[k] ? arr[k][0] : 0; this.W[i * 4 + k] = arr[k] ? arr[k][1] / (sum || 1) : 0; }
  }
  copyWeights(i, j) { for (let k = 0; k < 4; k++) { this.B[i * 4 + k] = this.B[j * 4 + k]; this.W[i * 4 + k] = this.W[j * 4 + k]; } }
  penWeightsFrom(j) { this.pen.bones = Array.from(this.B.subarray(j * 4, j * 4 + 4)); this.pen.w = Array.from(this.W.subarray(j * 4, j * 4 + 4)); }
}

export function segDist(p, a, b) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2];
  const l = bx * bx + by * by + bz * bz; const t = l > 0 ? sat((px * bx + py * by + pz * bz) / l) : 0;
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t);
}
export function segT(p, a, b) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const l = bx * bx + by * by + bz * bz; return l > 0 ? ((p[0] - a[0]) * bx + (p[1] - a[1]) * by + (p[2] - a[2]) * bz) / l : 0;
}

/** Default feather half-width profile. The alpha mask trims inside this. */
export function featherShape(v) {
  const rise = 0.35 + 0.65 * smooth(0, 0.25, v);
  const tip = v > 0.7 ? Math.sqrt(Math.max(0.0, 1 - ((v - 0.7) / 0.3) ** 2)) : 1;
  return rise * Math.max(tip, 0.25);
}
export const roundShape = (v) => (0.4 + 0.6 * smooth(0, 0.35, v)) * Math.max(0.3, v > 0.6 ? Math.sqrt(Math.max(0, 1 - ((v - 0.6) / 0.4) ** 2)) : 1);
export const pointShape = (v) => (0.45 + 0.55 * smooth(0, 0.3, v)) * Math.max(0.08, v > 0.45 ? 1 - ((v - 0.45) / 0.55) ** 1.5 : 1);
export const cardShape = (v) => 0.6 + 0.4 * smooth(0, 0.3, v) - 0.25 * smooth(0.6, 1, v);

/** Build a loft sampler without emitting geometry. */
export function makeLoft(keys, o = {}) {
  const M = 64;
  const samples = [];
  for (let i = 0; i <= M; i++) samples.push(spline(keys, i / M));
  // arc length
  const acc = [0];
  for (let i = 1; i <= M; i++) acc.push(acc[i - 1] + dist(samples[i], samples[i - 1]));
  const length = acc[M] || 1e-6;
  // frames
  const frames = [];
  let up = o.up || [0, 1, 0];
  const tan = (i) => norm(sub(samples[Math.min(M, i + 1)], samples[Math.max(0, i - 1)]));
  let T0 = tan(0);
  let side = o.side ? ortho(o.side, T0) : norm(cross(up, T0));
  if (!o.side && Math.abs(dot(up, T0)) > 0.98) side = norm(cross([0, 0, 1], T0));
  for (let i = 0; i <= M; i++) {
    const T = tan(i);
    if (o.fixedSide) side = ortho(o.side || [1, 0, 0], T); else side = ortho(side, T);
    const U = cross(T, side);
    frames.push({ c: samples[i].slice(0, 3), T, S: side, U, k: samples[i] });
  }
  let circ = 0; for (const s of samples) circ = Math.max(circ, PI * (s[3] + s[4]));
  const frame = (t) => {
    const f = clamp(t, 0, 1) * M, i = Math.min(M - 1, Math.floor(f)), u = f - i, A = frames[i], B = frames[i + 1];
    if (u < 1e-6) return A;
    return { c: mix3(A.c, B.c, u), T: norm(mix3(A.T, B.T, u)), S: norm(mix3(A.S, B.S, u)), U: norm(mix3(A.U, B.U, u)), k: A.k.map((x, j) => x + (B.k[j] - x) * u) };
  };
  const capS = o.capStart ?? (o.round ? 0.12 : 0), capE = o.capEnd ?? (o.round ? 0.12 : 0);
  const point = (t, th, scale = 1) => {
    const F = frame(t);
    let rx = Math.max(0, F.k[3]), ry = Math.max(0, F.k[4]);
    let cap = 1;
    if (capS > 0 && t < capS) { const q = 1 - t / capS; cap *= Math.sqrt(Math.max(0, 1 - q * q)); }
    if (capE > 0 && t > 1 - capE) { const q = 1 - (1 - t) / capE; cap *= Math.sqrt(Math.max(0, 1 - q * q)); }
    let cx = Math.cos(th), cy = Math.sin(th);
    if (o.expo) { const e = typeof o.expo === 'function' ? o.expo(t) : o.expo; cx = Math.sign(cx) * Math.abs(cx) ** e; cy = Math.sign(cy) * Math.abs(cy) ** e; }
    let x = cx * rx, y = cy * ry;
    if (o.shape) { const s = o.shape(th, t, F.k); if (Array.isArray(s)) { x *= s[0]; y *= s[1]; } else { x *= s; y *= s; } }
    x *= cap * scale; y *= cap * scale;
    let p = [F.c[0] + F.S[0] * x + F.U[0] * y, F.c[1] + F.S[1] * x + F.U[1] * y, F.c[2] + F.S[2] * x + F.U[2] * y];
    if (o.warp) p = o.warp(p, t, th, F);
    return p;
  };
  const normal = (t, th) => {
    const e = 0.01, a = point(t, th + 0.05), b = point(t, th - 0.05), c = point(Math.min(1, t + e), th), d = point(Math.max(0, t - e), th);
    let n = norm(cross(sub(a, b), sub(c, d)));
    if (dot(n, sub(point(t, th), frame(t).c)) < 0) n = mul(n, -1);
    return n;
  };
  return { frame, point, normal, length, circ, frames };
}

/** Chain skinning helper: given t along a chain and bone boundaries, set pen weights. stops = [[t, bone], ...] centres. */
export function chainSkin(pen, t, stops) {
  if (t <= stops[0][0]) { pen.bones = [stops[0][1], 0, 0, 0]; pen.w = [1, 0, 0, 0]; return; }
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i], b = stops[i + 1];
    if (t <= b[0]) { const w = smooth(a[0], b[0], t); pen.bones = [a[1], b[1], 0, 0]; pen.w = [1 - w, w, 0, 0]; return; }
  }
  pen.bones = [stops[stops.length - 1][1], 0, 0, 0]; pen.w = [1, 0, 0, 0];
}

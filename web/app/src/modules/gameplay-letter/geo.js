// Geometry builder for the letter renderer. 64-byte vertices.
import { m4, add, sub, mul, mad, dot, cross, len, norm, mix3, col, M, PI, TAU, clamp, lerp, sat } from './util.js';

export const STRIDE = 64;
export const VLAYOUT = {
  arrayStride: STRIDE,
  attributes: [
    { shaderLocation: 0, offset: 0, format: 'float32x3' },  // pos
    { shaderLocation: 1, offset: 12, format: 'float32x3' }, // nrm
    { shaderLocation: 2, offset: 24, format: 'float32x2' }, // uv
    { shaderLocation: 3, offset: 32, format: 'unorm8x4' },  // albedo (sqrt encoded), a = emissive/extra
    { shaderLocation: 4, offset: 40, format: 'uint8x4' },   // kind, rough, metal, ao
    { shaderLocation: 5, offset: 48, format: 'unorm8x4' },  // aux
    { shaderLocation: 6, offset: 52, format: 'uint8x4' },   // bones
    { shaderLocation: 7, offset: 56, format: 'unorm8x4' },  // weights
    { shaderLocation: 8, offset: 60, format: 'unorm8x4' },  // aux2
  ],
};
const u8 = (x) => (x <= 0 ? 0 : x >= 1 ? 255 : (x * 255 + 0.5) | 0);
const pk = (a, b, c, d) => (u8(a) | (u8(b) << 8) | (u8(c) << 16) | (u8(d) << 24)) >>> 0;
const pki = (a, b, c, d) => ((a & 255) | ((b & 255) << 8) | ((c & 255) << 16) | ((d & 255) << 24)) >>> 0;

export class Geo {
  constructor(cap = 4096) {
    this.n = 0; this.ni = 0; this._alloc(cap); this.idx = new Uint32Array(cap * 3);
    this.m = m4.create(); this.stack = []; this.flip = false; this.ident = true;
    this.kind = 0; this.rough = 0.6; this.metal = 0; this.aov = 1;
    this.c = [0.5, 0.5, 0.5]; this.e = 0;
    this._col = 0; this._mat = 0; this._aux = 0; this._aux2 = 0; this._b = 0; this._w = 255;
    this.uvOff = [0, 0]; this.uvS = 1; this.uvRot = false;
    this._pack();
  }
  _alloc(cap) {
    const b = new ArrayBuffer(cap * STRIDE);
    if (this.buf) new Uint8Array(b).set(new Uint8Array(this.buf, 0, this.n * STRIDE));
    this.buf = b; this.f = new Float32Array(b); this.u = new Uint32Array(b); this.cap = cap;
  }
  _pack() {
    const c = this.c;
    this._col = pk(Math.sqrt(sat(c[0])), Math.sqrt(sat(c[1])), Math.sqrt(sat(c[2])), this.e);
    this._mat = pki(this.kind, u8(this.rough), u8(this.metal), u8(this.aov));
    return this;
  }
  /** Set material: kind id, colour (hex or linear), roughness, metalness. */
  mat(kind, c, rough = 0.6, metal = 0, e = 0) { this.kind = kind; if (c !== undefined) this.c = col(c); this.rough = rough; this.metal = metal; this.e = e; return this._pack(); }
  color(c, k = 1) { const l = col(c); this.c = k === 1 ? l : [l[0] * k, l[1] * k, l[2] * k]; return this._pack(); }
  rgb(r, g, b) { this.c = [r, g, b]; return this._pack(); }
  ao(v) { this.aov = v; return this._pack(); }
  emit(v) { this.e = v; return this._pack(); }
  rgh(v) { this.rough = v; return this._pack(); }
  aux(a = 0, b = 0, c = 0, d = 0) { this._aux = pk(a, b, c, d); return this; }
  aux2(a = 0, b = 0, c = 0, d = 0) { this._aux2 = pk(a, b, c, d); return this; }
  bone(i, j = 0, w = 0) { this._b = pki(i, j, 0, 0); const q = u8(w); this._w = pki(255 - q, q, 0, 0); return this; }
  skin(list) { // [[bone, w], ...]
    const l = list.filter((x) => x[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const s = l.reduce((a, b) => a + b[1], 0) || 1;
    const q = l.map((x) => u8(x[1] / s)); while (q.length < 4) q.push(0);
    const ids = l.map((x) => x[0]); while (ids.length < 4) ids.push(0);
    this._b = pki(...ids); this._w = pki(...q); return this;
  }

  // ---- transforms
  _set(m) {
    this.m = m; this.ident = false;
    const det = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]);
    this.flip = det < 0;
  }
  push(m) { this.stack.push([this.m, this.flip, this.ident]); this._set(m4.multiply(this.m, m)); return this; }
  pop() { [this.m, this.flip, this.ident] = this.stack.pop(); return this; }
  at(p, r, fn, s = 1) { if (typeof r === 'function') { fn = r; r = 0; } this.push(m4.compose(p, r, s)); fn(this); return this.pop(); }
  in(m, fn) { this.push(m); fn(this); return this.pop(); }
  /** Place local +Y along direction d at origin o. */
  along(o, d, fn, up) {
    const y = norm(d); let ref = up || (Math.abs(y[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0]);
    const x = norm(cross(y, ref)), z = cross(x, y);
    return this.in(M.basis(x, y, z, o), fn);
  }
  tp(p) { return m4.transformPoint(this.m, p); }

  v(x, y, z, nx, ny, nz, u = 0, w = 0) {
    if (this.n >= this.cap) this._alloc(this.cap * 2);
    const i = this.n++, o = i * 16, f = this.f, U = this.u;
    if (!this.ident) {
      const m = this.m;
      const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], Z = m[2] * x + m[6] * y + m[10] * z + m[14];
      x = X; y = Y; z = Z;
      const a = 1 / (m[0] * m[0] + m[1] * m[1] + m[2] * m[2] || 1), b = 1 / (m[4] * m[4] + m[5] * m[5] + m[6] * m[6] || 1), c = 1 / (m[8] * m[8] + m[9] * m[9] + m[10] * m[10] || 1);
      const px = nx * a, py = ny * b, pz = nz * c;
      nx = m[0] * px + m[4] * py + m[8] * pz; ny = m[1] * px + m[5] * py + m[9] * pz; nz = m[2] * px + m[6] * py + m[10] * pz;
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    }
    f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = nx; f[o + 4] = ny; f[o + 5] = nz; f[o + 6] = u; f[o + 7] = w;
    U[o + 8] = this._col; U[o + 10] = this._mat; U[o + 12] = this._aux; U[o + 13] = this._b; U[o + 14] = this._w; U[o + 15] = this._aux2;
    return i;
  }
  vp(p, n, u, w) { return this.v(p[0], p[1], p[2], n[0], n[1], n[2], u, w); }
  tri(a, b, c) {
    if (this.ni + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    this.idx[this.ni++] = a;
    if (this.flip) { this.idx[this.ni++] = c; this.idx[this.ni++] = b; } else { this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  }
  qi(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  /** Flat quad, CCW from bottom-left. uv rect [u0,v0,u1,v1] with v0 at the bottom edge. */
  quad(a, b, c, d, uv) {
    const e1 = sub(b, a), e2 = sub(d, a), n = norm(cross(e1, e2));
    if (!uv) { const w = len(e1) * this.uvS, h = len(e2) * this.uvS; uv = [this.uvOff[0], this.uvOff[1], this.uvOff[0] + w, this.uvOff[1] + h]; }
    const i = this.vp(a, n, uv[0], uv[1]); this.vp(b, n, uv[2], uv[1]); this.vp(c, n, uv[2], uv[3]); this.vp(d, n, uv[0], uv[3]);
    this.qi(i, i + 1, i + 2, i + 3); return this;
  }
  /** Textured panel in local XY facing +Z, centred, with image-space rect r=[x0,y0,x1,y1] (y down). */
  panel(cx, cy, cz, w, h, r) {
    const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2;
    return this.quad([x0, y0, cz], [x1, y0, cz], [x1, y1, cz], [x0, y1, cz], [r[0], r[3], r[2], r[1]]);
  }
  /** Textured panel lying flat (facing +Y), image top toward -Z. */
  flat(cx, cy, cz, w, d, r) {
    const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
    return this.quad([x0, cy, z1], [x1, cy, z1], [x1, cy, z0], [x0, cy, z0], [r[0], r[3], r[2], r[1]]);
  }

  box(cx, cy, cz, sx, sy, sz) { return this.rbox(cx, cy, cz, sx, sy, sz, 0); }
  /** Box with base at y. */
  blk(cx, y, cz, sx, sy, sz, r = 0.004, seg = 2) { return this.rbox(cx, y + sy / 2, cz, sx, sy, sz, r, seg); }

  /** Rounded box. UVs in metres; grain (u) runs along the longest axis of each face unless o.grain given. */
  rbox(cx, cy, cz, sx, sy, sz, r = 0.005, seg = 2, o = {}) {
    const h = [sx / 2, sy / 2, sz / 2], c = [cx, cy, cz];
    r = Math.min(r, h[0] * 0.98, h[1] * 0.98, h[2] * 0.98);
    const ou = this.uvOff[0], ov = this.uvOff[1], S = this.uvS;
    const grain = o.grain ?? (sx >= sy && sx >= sz ? 0 : sy >= sz ? 1 : 2);
    const coords = (k) => {
      // list of [pos, dirComponent] along axis k
      const H = h[k], inner = H - r, out = [];
      if (r <= 0) return [[-H, -1], [H, 1]];
      for (let i = seg; i >= 0; i--) { const a = (i / seg) * (PI / 4); out.push([-inner - Math.tan(a) * r, -Math.tan(a)]); }
      const div = o.div ? Math.max(1, Math.round((inner * 2) / o.div)) : 1;
      for (let i = 1; i < div; i++) out.push([-inner + (2 * inner * i) / div, 0]);
      for (let i = 0; i <= seg; i++) { const a = (i / seg) * (PI / 4); out.push([inner + Math.tan(a) * r, Math.tan(a)]); }
      return out;
    };
    const C = [coords(0), coords(1), coords(2)];
    for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
      if (o.skip && o.skip.includes((sg > 0 ? '+' : '-') + 'xyz'[ax])) continue;
      const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
      const A = C[a1], B = C[a2], base = this.n;
      const swap = grain === a2 || (grain === ax && h[a2] > h[a1]);
      for (let j = 0; j < B.length; j++) for (let i = 0; i < A.length; i++) {
        const p = [0, 0, 0], n = [0, 0, 0];
        if (r <= 0) { p[ax] = sg * h[ax]; p[a1] = A[i][0]; p[a2] = B[j][0]; n[ax] = sg; }
        else {
          n[ax] = sg; n[a1] = A[i][1]; n[a2] = B[j][1];
          const l = Math.hypot(n[0], n[1], n[2]); n[0] /= l; n[1] /= l; n[2] /= l;
          p[ax] = sg * (h[ax] - r) + n[ax] * r;
          p[a1] = (A[i][1] ? Math.sign(A[i][1]) * (h[a1] - r) : A[i][0]) + n[a1] * r;
          p[a2] = (B[j][1] ? Math.sign(B[j][1]) * (h[a2] - r) : B[j][0]) + n[a2] * r;
        }
        const u = (swap ? p[a2] : p[a1]) * S + ou, w = (swap ? p[a1] : p[a2]) * S + ov + ax * 0.37 + p[ax] * 0.5;
        this.v(c[0] + p[0], c[1] + p[1], c[2] + p[2], n[0], n[1], n[2], u, w);
      }
      const W = A.length;
      for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < W - 1; i++) {
        const q = base + j * W + i;
        if (sg > 0) this.qi(q, q + 1, q + W + 1, q + W); else this.qi(q, q + W, q + W + 1, q + 1);
      }
    }
    return this;
  }

  /** Surface of revolution about Y. prof [[r,y],...] bottom->top. */
  lathe(prof, seg = 24, o = {}) {
    const n = prof.length, arc = o.arc ?? TAU, ph = o.phase || 0, sg = o.inward ? -1 : 1;
    const cx = o.x || 0, cy = o.y || 0, cz = o.z || 0;
    const sn = [], acc = [0];
    for (let i = 0; i < n - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; sn.push([dy / l, -dr / l]); acc.push(acc[i] + l); }
    const cr = Math.cos(((o.crease ?? 50) * PI) / 180);
    const maxR = Math.max(...prof.map((p) => p[0]), 0.005), circ = maxR * arc;
    const vn = (i, s) => { const a = sn[s], b = sn[s === i ? i - 1 : i]; if (!b || a[0] * b[0] + a[1] * b[1] < cr) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    const ring = (i, nn) => {
      const base = this.n, [r, y] = prof[i];
      if (o.onRing) o.onRing(this, i, prof[i]);
      for (let s = 0; s <= seg; s++) {
        const a = ph + (arc * s) / seg, c = Math.cos(a), z = -Math.sin(a);
        const rr = o.shape ? r * o.shape(a, i / (n - 1)) : r;
        let u = (circ * s) / seg * this.uvS + this.uvOff[0], w = acc[i] * this.uvS + this.uvOff[1];
        if (o.uv01) { u = s / seg; w = acc[i] / acc[n - 1]; }
        if (o.swapUV) [u, w] = [w, u];
        this.v(cx + c * rr, cy + y, cz + z * rr, c * nn[0] * sg, nn[1] * sg, z * nn[0] * sg, u, w);
      }
      return base;
    };
    let prev = -1, prevN = null;
    for (let i = 0; i < n - 1; i++) {
      const n0 = vn(i, i), n1 = vn(i + 1, i);
      const a = prev >= 0 && prevN[0] === n0[0] && prevN[1] === n0[1] ? prev : ring(i, n0);
      const b = ring(i + 1, n1); prev = b; prevN = n1;
      for (let s = 0; s < seg; s++) {
        if (sg > 0) { if (prof[i][0] > 1e-7) this.tri(a + s, a + s + 1, b + s + 1); if (prof[i + 1][0] > 1e-7) this.tri(a + s, b + s + 1, b + s); }
        else { if (prof[i][0] > 1e-7) this.tri(a + s, b + s + 1, a + s + 1); if (prof[i + 1][0] > 1e-7) this.tri(a + s, b + s, b + s + 1); }
      }
    }
    return this;
  }
  /** Cylinder with softened rims, base at y. */
  cyl(x, y, z, r, h, seg = 20, bev = 0, r1 = r) {
    bev = Math.min(bev, h / 2, r / 2, r1 / 2);
    const p = bev > 0 ? [[0, 0], [r - bev, 0], [r - bev * 0.3, bev * 0.3], [r, bev], [r1, h - bev], [r1 - bev * 0.3, h - bev * 0.3], [r1 - bev, h], [0, h]] : [[0, 0], [r, 0], [r1, h], [0, h]];
    return this.lathe(p, seg, { x, y, z, crease: bev > 0 ? 60 : 30 });
  }
  /** Rod between two points. */
  rod(a, b, r, seg = 10, r1 = r, caps = true) {
    const d = sub(b, a), l = len(d); if (l < 1e-6) return this;
    return this.along(a, d, () => this.lathe(caps ? [[0, 0], [r, 0], [r1, l], [0, l]] : [[r, 0], [r1, l]], seg, { crease: 30, swapUV: true }));
  }
  /** Beam between points. */
  beam(a, b, w, h, r = 0.003, up) {
    const d = sub(b, a), l = len(d); if (l < 1e-6) return this;
    return this.along(mix3(a, b, 0.5), d, () => this.rbox(0, 0, 0, w, l, h, r, 1, { grain: 1 }), up);
  }
  ball(x, y, z, r, seg = 16, sy = 1, sz = 1) {
    const rings = Math.max(4, seg >> 1);
    return this.at([x, y, z], 0, () => {
      const p = []; for (let i = 0; i <= rings; i++) { const a = -PI / 2 + (PI * i) / rings; p.push([i === 0 || i === rings ? 0 : Math.cos(a) * r, Math.sin(a) * r]); }
      this.lathe(p, seg, { crease: 89 });
    }, [1, sy, sz]);
  }
  torus(x, y, z, R, r, seg = 24, rs = 8, arc = TAU) {
    const p = []; for (let i = 0; i <= rs; i++) { const a = -PI / 2 + (TAU * i) / rs; p.push([R + Math.cos(a) * r, Math.sin(a) * r]); }
    return this.lathe(p, seg, { x, y, z, crease: 89, arc });
  }

  /** Tube along a path. radius number | fn(t). o.flat scales one axis. */
  tube(path, radius, seg = 8, o = {}) {
    const n = path.length, R = typeof radius === 'function' ? radius : () => radius;
    let T = norm(sub(path[1], path[0]));
    let N = o.side ? norm(mad(o.side, T, -dot(o.side, T))) : norm(cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const acc = [0]; for (let i = 1; i < n; i++) acc.push(acc[i - 1] + len(sub(path[i], path[i - 1])));
    const total = acc[n - 1] || 1, base = this.n, fl = o.flat || 1;
    for (let i = 0; i < n; i++) {
      T = norm(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
      if (o.side && o.fixed) N = norm(mad(o.side, T, -dot(o.side, T))); else N = norm(mad(N, T, -dot(N, T)));
      const B = cross(T, N), t = acc[i] / total, r = R(t, i);
      if (o.onRing) o.onRing(this, t, i);
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * TAU, c = Math.cos(a), q = Math.sin(a);
        const d = [N[0] * c + B[0] * q * fl, N[1] * c + B[1] * q * fl, N[2] * c + B[2] * q * fl];
        const nn = fl === 1 ? d : norm([N[0] * c * fl + B[0] * q, N[1] * c * fl + B[1] * q, N[2] * c * fl + B[2] * q]);
        const u = o.uv01 ? s / seg : (s / seg) * Math.max(R(0, 0), 0.005) * TAU, w = o.uv01 ? t : acc[i];
        this.v(path[i][0] + d[0] * r, path[i][1] + d[1] * r, path[i][2] + d[2] * r, nn[0], nn[1], nn[2], o.swapUV ? w : u, o.swapUV ? u : w);
      }
    }
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) { const a = base + i * (seg + 1) + s, b = a + seg + 1; this.qi(a, a + 1, b + 1, b); }
    if (o.caps) {
      for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
        const t = norm(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
        const c = this.vp(path[i], mul(t, sg), 0, 0);
        // reuse ring positions
        const rb = base + i * (seg + 1);
        for (let s = 0; s < seg; s++) { if (sg > 0) this.tri(c, rb + s, rb + s + 1); else this.tri(c, rb + s + 1, rb + s); }
      }
    }
    return this;
  }

  /** Parametric patch. fn(u,v)->p. Front = cross(du,dv). o: {uv(u,v,p), attr(g,u,v,p,n), wrap, flip, nrm(u,v,p,n), skip} */
  patch(nu, nv, fn, o = {}) {
    const W = nu + 1, H = nv + 1, P = new Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) P[j * W + i] = fn(i / nu, j / nv);
    const base = this.n, sg = o.flip ? -1 : 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const p = P[j * W + i];
      let il = i - 1, ir = i + 1;
      if (o.wrap) { if (il < 0) il = nu - 1; if (ir > nu) ir = 1; } else { il = Math.max(il, 0); ir = Math.min(ir, nu); }
      let du = sub(P[j * W + ir], P[j * W + il]);
      if (len(du) < 1e-9) { const jj = j === 0 ? 1 : j - 1; du = sub(P[jj * W + ir], P[jj * W + il]); }
      const dv = sub(P[Math.min(nv, j + 1) * W + i], P[Math.max(0, j - 1) * W + i]);
      let n = mul(norm(cross(du, dv)), sg);
      const u = i / nu, v = j / nv;
      if (o.nrm) n = o.nrm(u, v, p, n);
      if (o.attr) o.attr(this, u, v, p, n);
      const uv = o.uv ? o.uv(u, v, p) : [u * (o.su || 1) + this.uvOff[0], v * (o.sv || 1) + this.uvOff[1]];
      this.v(p[0], p[1], p[2], n[0], n[1], n[2], uv[0], uv[1]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (o.skip && o.skip((i + 0.5) / nu, (j + 0.5) / nv)) continue;
      const a = base + j * W + i;
      if (o.flip) this.qi(a, a + W, a + W + 1, a + 1); else this.qi(a, a + 1, a + W + 1, a + W);
    }
    return this;
  }

  /** Extrude a convex-ish 2D outline [[x,y]] in XY along Z from z0 to z1. */
  slab(poly, z0, z1, o = {}) {
    let area = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area < 0 ? poly.slice().reverse() : poly, n = P.length;
    let cx = 0, cy = 0; for (const p of P) { cx += p[0] / n; cy += p[1] / n; }
    for (const [z, s] of [[z1, 1], [z0, -1]]) {
      if (o.noBack && s < 0) continue;
      const c = this.v(cx, cy, z, 0, 0, s, cx, cy), b = this.n;
      for (const p of P) this.v(p[0], p[1], z, 0, 0, s, p[0], p[1]);
      for (let i = 0; i < n; i++) { const a = b + i, d = b + ((i + 1) % n); if (s > 0) this.tri(c, a, d); else this.tri(c, d, a); }
    }
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (o.smooth) {
        const nn = (k) => { const p0 = P[(k + n - 1) % n], p1 = P[(k + 1) % n]; return norm([p1[1] - p0[1], p0[0] - p1[0], 0]); };
        const na = nn(i), nb = nn(i + 1);
        const q = this.v(a[0], a[1], z0, na[0], na[1], 0, acc, z0); this.v(b[0], b[1], z0, nb[0], nb[1], 0, acc + l, z0); this.v(b[0], b[1], z1, nb[0], nb[1], 0, acc + l, z1); this.v(a[0], a[1], z1, na[0], na[1], 0, acc, z1);
        this.qi(q, q + 1, q + 2, q + 3);
      } else this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], [acc, z0, acc + l, z1]);
      acc += l;
    }
    return this;
  }

  /** Modify vertices added since `from`. fn(p, n, i) may mutate p. */
  warp(fn, from, recompute = false, ifrom = 0) {
    const f = this.f, p = [0, 0, 0], n = [0, 0, 0];
    for (let i = from; i < this.n; i++) {
      const o = i * 16; p[0] = f[o]; p[1] = f[o + 1]; p[2] = f[o + 2]; n[0] = f[o + 3]; n[1] = f[o + 4]; n[2] = f[o + 5];
      const r = fn(p, n, i) || p; f[o] = r[0]; f[o + 1] = r[1]; f[o + 2] = r[2];
    }
    if (recompute) this.normals(from, ifrom);
    return this;
  }
  normals(from = 0, ifrom = 0, weld = true) {
    const f = this.f, I = this.idx, acc = new Float32Array((this.n - from) * 3);
    for (let i = ifrom; i < this.ni; i += 3) {
      const a = I[i] * 16, b = I[i + 1] * 16, c = I[i + 2] * 16;
      const ux = f[b] - f[a], uy = f[b + 1] - f[a + 1], uz = f[b + 2] - f[a + 2], vx = f[c] - f[a], vy = f[c + 1] - f[a + 1], vz = f[c + 2] - f[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (let k = 0; k < 3; k++) { const o = (I[i + k] - from) * 3; acc[o] += nx; acc[o + 1] += ny; acc[o + 2] += nz; }
    }
    if (weld) {
      const map = new Map(), keys = [];
      for (let i = from; i < this.n; i++) {
        const o = i * 16, k = Math.round(f[o] * 4000) + ',' + Math.round(f[o + 1] * 4000) + ',' + Math.round(f[o + 2] * 4000);
        keys.push(k); let s = map.get(k); if (!s) map.set(k, (s = [0, 0, 0]));
        const q = (i - from) * 3; s[0] += acc[q]; s[1] += acc[q + 1]; s[2] += acc[q + 2];
      }
      keys.forEach((k, i) => { const s = map.get(k); acc[i * 3] = s[0]; acc[i * 3 + 1] = s[1]; acc[i * 3 + 2] = s[2]; });
    }
    for (let i = from; i < this.n; i++) {
      const q = (i - from) * 3, l = Math.hypot(acc[q], acc[q + 1], acc[q + 2]); if (l < 1e-20) continue;
      const o = i * 16 + 3; f[o] = acc[q] / l; f[o + 1] = acc[q + 1] / l; f[o + 2] = acc[q + 2] / l;
    }
    return this;
  }
  /** Soft pillow: a rounded box puffed in the middle. */
  pillow(cx, cy, cz, sx, sy, sz, o = {}) {
    const from = this.n, ifrom = this.ni;
    const saved = [this.m, this.flip, this.ident]; this.m = m4.create(); this.flip = false; this.ident = true;
    this.rbox(cx, cy, cz, sx, sy, sz, Math.min(sx, sy, sz) * 0.45, 3, { div: o.div || Math.max(sx, sz) / 10 });
    const k = o.puff ?? 0.5, ax = o.axis ?? 1, h = [sx / 2, sy / 2, sz / 2], c = [cx, cy, cz];
    const a1 = (ax + 1) % 3, a2 = (ax + 2) % 3;
    this.warp((p) => {
      const u = (p[a1] - c[a1]) / h[a1], v = (p[a2] - c[a2]) / h[a2];
      const e = Math.max(0, (1 - u * u) * (1 - v * v));
      const s = lerp(1 - k, 1 + k * 0.4, Math.sqrt(e));
      p[ax] = c[ax] + (p[ax] - c[ax]) * s;
      if (o.fn) o.fn(p, u, v);
    }, from, true, ifrom);
    [this.m, this.flip, this.ident] = saved;
    if (!this.ident) {
      const f = this.f;
      for (let i = from; i < this.n; i++) { const q = i * 16; const p = m4.transformPoint(this.m, [f[q], f[q + 1], f[q + 2]]), n = norm(m4.transformDir(this.m, [f[q + 3], f[q + 4], f[q + 5]])); f[q] = p[0]; f[q + 1] = p[1]; f[q + 2] = p[2]; f[q + 3] = n[0]; f[q + 4] = n[1]; f[q + 5] = n[2]; }
    }
    return this;
  }

  build() {
    return { vertices: new Uint8Array(this.buf, 0, this.n * STRIDE).slice(), indices: this.idx.slice(0, this.ni), count: this.n };
  }
}

/** Catmull-rom resample of a polyline. */
export function curve(pts, n = 16) {
  const out = [], m = pts.length;
  const P = (i) => pts[clamp(i, 0, m - 1)];
  for (let k = 0; k <= n; k++) {
    const f = (k / n) * (m - 1), i = Math.min(Math.floor(f), m - 2), u = f - i;
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    out.push(b.map((_, j) => 0.5 * (2 * b[j] + (-a[j] + c[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * u * u * u)));
  }
  return out;
}
/** Rounded rectangle outline. */
export function rrect(w, h, r, seg = 4) {
  const out = [], hx = w / 2 - r, hy = h / 2 - r;
  [[hx, hy, 0], [-hx, hy, 1], [-hx, -hy, 2], [hx, -hy, 3]].forEach(([x, y, q]) => { for (let i = 0; i <= seg; i++) { const a = (q + i / seg) * PI / 2; out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } });
  return out;
}

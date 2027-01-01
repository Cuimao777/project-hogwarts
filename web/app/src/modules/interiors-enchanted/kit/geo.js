// Geometry helpers on top of MeshBuilder: chamfered boxes, swept mouldings, lofts, lathes.
import { MeshBuilder, triangulate } from '../../../engine/geometry.js';
import { m4, v3, toLinear } from '../../../engine/math.js';

const TAU = Math.PI * 2;

export class Geo extends MeshBuilder {
  constructor(mats, cap = 4096) { super(cap); this.mats = mats; this.lod = 0; this.tint = [1, 1, 1]; }
  m(name, col) {
    const id = this.mats[name];
    if (id === undefined) throw new Error('unknown kit material ' + name);
    this.mat = id; this.mname = name;
    if (col !== undefined) this.c(col); else this.color(1, 1, 1, 1);
    return this;
  }
  c(col, k = 1) { const c = typeof col === 'number' ? [col, col, col] : toLinear(col); this.color(c[0] * k, c[1] * k, c[2] * k, 1); return this; }
  /** pen: ao, wear, grime */
  pen(ao = 1, wear = 0, grime = 0) { return this.extra(ao, 0, wear, grime); }
  seg(n, min = 4) { return this.lod ? Math.max(min, Math.round(n * (this.lod === 1 ? 0.5 : 0.3))) : n; }

  xf(pos, rot, fn, s = 1) { this.push(m4.compose(pos, rot || 0, s)); fn(this); this.pop(); return this; }
  /** quad with explicit 0..1 uv, bottom-left origin in XY plane facing +Z */
  card(x0, y0, x1, y1, z, uv = [0, 0, 1, 1]) { return this.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]); }

  /** Chamfered box centred at c. */
  cbox(cx, cy, cz, sx, sy, sz, b = 0.01, o = {}) {
    const h = [sx / 2, sy / 2, sz / 2]; b = Math.min(b, h[0] * 0.45, h[1] * 0.45, h[2] * 0.45);
    if (this.lod > 0 || b <= 0.0005) { this.box(cx, cy, cz, sx, sy, sz, o.skip || (o.skipBottom ? 'y' : '')); return this; }
    const C = [cx, cy, cz], ao0 = this._ao, w0 = this._wear, g0 = this._moss;
    const uo = o.uo ?? ((cx * 7.13 + cz * 3.71 + cy * 1.37) % 1);
    const P = (ax, s, u, su, v, sv, inset) => { const p = [0, 0, 0]; p[ax] = C[ax] + s * h[ax]; p[u] = C[u] + su * (h[u] - inset); p[v] = C[v] + sv * (h[v] - inset); return p; };
    // faces: for each axis choose (u,v) so that u x v = axis
    const AX = [[0, 2, 1, -1], [1, 0, 2, -1], [2, 0, 1, 1]];
    for (const [ax, u, v, sg] of AX) for (const s of [1, -1]) {
      if (o.skipBottom && ax === 1 && s < 0) continue;
      const k = s * sg;
      const q = [P(ax, s, u, -k, v, -1, b), P(ax, s, u, k, v, -1, b), P(ax, s, u, k, v, 1, b), P(ax, s, u, -k, v, 1, b)];
      const n = [0, 0, 0]; n[ax] = s;
      const i0 = this.vcount;
      for (const p of q) {
        let tu = (p[u] - C[u]) * k + uo, tv = p[v] - C[v] + uo * 0.7;
        if (o.grain && (h[u] > h[v] * 1.3)) [tu, tv] = [tv, tu];
        this.vertex(p[0], p[1], p[2], n[0], n[1], n[2], tu, tv);
      }
      this.quadIdx(i0, i0 + 1, i0 + 2, i0 + 3);
    }
    this.extra(ao0, 0, Math.max(w0, o.wear ?? 0.6), g0);
    // edges
    for (let e = 0; e < 3; e++) {
      const a = (e + 1) % 3, c = (e + 2) % 3;
      for (const sa of [1, -1]) for (const sc of [1, -1]) {
        const mk = (se, onA) => { const p = [0, 0, 0]; p[e] = C[e] + se * (h[e] - b); p[a] = C[a] + sa * (onA ? h[a] : h[a] - b); p[c] = C[c] + sc * (onA ? h[c] - b : h[c]); return p; };
        const n = [0, 0, 0]; n[a] = sa * Math.SQRT1_2; n[c] = sc * Math.SQRT1_2;
        let q = [mk(-1, true), mk(1, true), mk(1, false), mk(-1, false)];
        this._face(q, n, uo);
      }
    }
    for (const sx_ of [1, -1]) for (const sy_ of [1, -1]) for (const sz_ of [1, -1]) {
      const S = [sx_, sy_, sz_];
      const q = [0, 1, 2].map((ax) => [0, 1, 2].map((i) => C[i] + S[i] * (i === ax ? h[i] : h[i] - b)));
      this._face(q, S.map((v) => v * 0.57735), uo);
    }
    this.extra(ao0, 0, w0, g0);
    return this;
  }
  cblock(cx, y, cz, sx, sy, sz, b, o) { return this.cbox(cx, y + sy / 2, cz, sx, sy, sz, b, o); }
  _face(q, n, uo = 0) {
    const e1 = v3.sub(q[1], q[0]), e2 = v3.sub(q[2], q[0]);
    if (v3.dot(v3.cross(e1, e2), n) < 0) q = q.slice().reverse();
    const i0 = this.vcount;
    for (const p of q) this.vertex(p[0], p[1], p[2], n[0], n[1], n[2], p[0] + p[2] * 0.7 + uo, p[1] + p[2] * 0.3);
    this.tri(i0, i0 + 1, i0 + 2); if (q.length > 3) this.tri(i0, i0 + 2, i0 + 3);
  }
  /** flat polygon facing n (any winding) */
  face(q, n, uvf) {
    let cr = [0, 0, 0];
    for (let i = 1; i < q.length - 1; i++) cr = v3.add(cr, v3.cross(v3.sub(q[i], q[0]), v3.sub(q[i + 1], q[0])));
    if (v3.dot(cr, n) < 0) q = q.slice().reverse();
    const t = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : v3.norm(v3.cross([0, 1, 0], n)), bt = v3.cross(n, t);
    const i0 = this.vcount;
    for (const p of q) { const uv = uvf ? uvf(p) : [v3.dot(p, t), v3.dot(p, bt)]; this.vertex(p[0], p[1], p[2], n[0], n[1], n[2], uv[0], uv[1]); }
    for (let i = 1; i < q.length - 1; i++) this.tri(i0, i0 + i, i0 + i + 1);
    return this;
  }

  /**
   * Parametric surface with automatic outward orientation.
   * fn(u,v)->[x,y,z]; o.inside: point or fn(p)->point that lies behind the surface. o.out flips.
   */
  surf(nu, nv, fn, o = {}) {
    const W = nu + 1, P = new Float32Array(W * (nv + 1) * 3);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); const k = (j * W + i) * 3; P[k] = p[0]; P[k + 1] = p[1]; P[k + 2] = p[2]; }
    const at = (i, j) => (j * W + i) * 3;
    const N = new Float32Array(P.length);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      let il = i - 1, ir = i + 1;
      if (o.wrap) { if (il < 0) il = nu - 1; if (ir > nu) ir = 1; } else { il = Math.max(il, 0); ir = Math.min(ir, nu); }
      const jd = Math.max(j - 1, 0), ju = Math.min(j + 1, nv);
      let a = at(il, j), b = at(ir, j);
      let ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
      if (Math.abs(ux) + Math.abs(uy) + Math.abs(uz) < 1e-9) { const jj = j === 0 ? 1 : j - 1; a = at(il, jj); b = at(ir, jj); ux = P[b] - P[a]; uy = P[b + 1] - P[a + 1]; uz = P[b + 2] - P[a + 2]; }
      const c = at(i, jd), d = at(i, ju);
      const vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
      const k = at(i, j); N[k] = nx / l; N[k + 1] = ny / l; N[k + 2] = nz / l;
    }
    let flip = !!o.flip;
    if (o.inside || o.dir) {
      let acc = 0;
      for (let s = 1; s < 8; s++) {
        const i = Math.floor((nu * ((s * 0.37) % 1))), j = Math.min(nv, Math.max(0, Math.round(nv * (0.2 + 0.6 * ((s * 0.61) % 1))))), k = at(i, j);
        const p = [P[k], P[k + 1], P[k + 2]];
        const d = o.dir || v3.sub(p, typeof o.inside === 'function' ? o.inside(p) : o.inside);
        acc += d[0] * N[k] + d[1] * N[k + 1] + d[2] * N[k + 2];
      }
      flip = acc < 0; if (o.inward) flip = !flip;
    }
    const sg = flip ? -1 : 1, base = this.vcount;
    let su = 1, sv = 1;
    if (o.uvs) [su, sv] = o.uvs;
    else if (!o.uv) {
      const jm = nv >> 1, im = nu >> 1; su = 0; sv = 0;
      for (let i = 0; i < nu; i++) { const a = at(i, jm), b = at(i + 1, jm); su += Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); }
      for (let j = 0; j < nv; j++) { const a = at(im, j), b = at(im, j + 1); sv += Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); }
    }
    const save = [this._ao, this._wear, this._moss];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const k = at(i, j), u = i / nu, v = j / nv;
      if (o.pen) { const r = o.pen(u, v); this.extra(r[0], 0, r[1] || 0, r[2] || 0); }
      const uv = o.uv ? o.uv(u, v) : [u * su, v * sv];
      this.vertex(P[k], P[k + 1], P[k + 2], N[k] * sg, N[k + 1] * sg, N[k + 2] * sg, uv[0], uv[1]);
    }
    if (o.pen) this.extra(save[0], 0, save[1], save[2]);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      if (o.skip && o.skip((i + 0.5) / nu, (j + 0.5) / nv)) continue;
      const a = base + j * W + i;
      if (flip) this.quadIdx(a, a + W, a + W + 1, a + 1); else this.quadIdx(a, a + 1, a + W + 1, a + W);
    }
    return this;
  }

  /** Surface of revolution; prof = [[r,y],...] going up the outside. */
  rev(prof, o = {}) { return this.lathe(prof, { crease: 40, ...o, seg: o.fixed ? o.seg : this.seg(o.seg || 16, 5) }); }
  cyl(x, y, z, r0, r1, h, seg = 12, o = {}) { return this.cylinder(x, y, z, r0, r1, h, this.seg(seg, 4), o); }
  ball(x, y, z, r, seg = 12, sy = 1) { const s = this.seg(seg, 5); return this.sphere(x, y, z, r, s, Math.max(3, s >> 1), sy); }
  /** ellipsoid */
  ell(x, y, z, rx, ry, rz, seg = 12) { this.push(m4.compose([x, y, z], 0, [rx, ry, rz])); const s = this.seg(seg, 5); this.sphere(0, 0, 0, 1, s, Math.max(3, s >> 1)); return this.pop(); }
  rod(a, b, r0, r1 = r0, seg = 8, caps = false) {
    const d = v3.sub(b, a), L = v3.len(d); if (L < 1e-6) return this;
    this.push(alignY(a, d));
    const prof = caps ? [[0, 0], [r0, 0], [r1, L], [0, L]] : [[r0, 0], [r1, L]];
    this.lathe(prof, { seg: this.seg(seg, 3), crease: 30 });
    return this.pop();
  }
  pipe(pts, r, seg = 6, o = {}) { return this.tube(pts, r, { seg: this.seg(seg, 3), ...o }); }
  /** torus in XZ plane */
  ring(x, y, z, R, r, seg = 24, sides = 6, arc = TAU) {
    return this.surf(this.seg(seg, 8), this.seg(sides, 3), (u, v) => { const a = u * arc, b = v * TAU; const rr = R + Math.cos(b) * r; return [x + Math.cos(a) * rr, y + Math.sin(b) * r, z + Math.sin(a) * rr]; },
      { wrap: arc >= TAU, inside: (p) => { const a = Math.atan2(p[2] - z, p[0] - x); return [x + Math.cos(a) * R, y, z + Math.sin(a) * R]; } });
  }
  /** Chamfered beam between two points. */
  bar(a, b, w, h = w, bev = 0.01, o) {
    const d = v3.sub(b, a), L = v3.len(d); if (L < 1e-6) return this;
    this.push(alignY(v3.lerp(a, b, 0.5), d, o?.up)); this.cbox(0, 0, 0, w, L, h, bev, o); return this.pop();
  }

  /**
   * Sweep a 2D profile along a path lying in the XY plane (z toward viewer).
   * path: [[x,y],...]; prof: [[out, z], ...] from inner edge to outer edge. `out` is measured away from the enclosed region.
   */
  sweep(path, prof, o = {}) {
    const closed = o.closed ?? true, n = path.length;
    let area = 0; for (let i = 0; i < n; i++) { const a = path[i], b = path[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const sg = o.side || (area > 0 ? 1 : -1) * (o.flipSide ? -1 : 1); // CCW path => outward is to the right of travel
    const segs = closed ? n : n - 1;
    const sn = [], sl = [];
    for (let i = 0; i < segs; i++) {
      const a = path[i], b = path[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1e-9;
      sn.push([(dy / l) * sg, (-dx / l) * sg]); sl.push(l);
    }
    let total = 0; for (const l of sl) total += l;
    const sharpC = Math.cos(((o.corner ?? 35) * Math.PI) / 180);
    // stations: {p, off, nrm, len, brk}
    const st = []; let acc = 0;
    for (let i = 0; i <= segs; i++) {
      const p = path[i % n];
      const A = i > 0 ? sn[i - 1] : closed ? sn[segs - 1] : sn[0], B = i < segs ? sn[i] : closed ? sn[0] : sn[segs - 1];
      let mx = A[0] + B[0], my = A[1] + B[1]; const ml = Math.hypot(mx, my) || 1; mx /= ml; my /= ml;
      const dA = A[0] * B[0] + A[1] * B[1];
      const k = 1 / Math.max(0.4, mx * A[0] + my * A[1]);
      const off = [mx * k, my * k];
      if (dA < sharpC) { st.push({ p, off, n: A, len: acc }); st.push({ p, off, n: B, len: acc, brk: true }); }
      else st.push({ p, off, n: [mx, my], len: acc });
      if (i < segs) acc += sl[i];
    }
    const pn = [], pl = [0];
    for (let i = 0; i < prof.length - 1; i++) { const dx = prof[i + 1][0] - prof[i][0], dz = prof[i + 1][1] - prof[i][1], l = Math.hypot(dx, dz) || 1; pn.push([-dz / l, dx / l]); pl.push(pl[i] + l); }
    const save = [this._ao, this._wear, this._moss], mat0 = this.mat, col0 = this._color;
    const crease = Math.cos(((o.crease ?? 50) * Math.PI) / 180);
    for (let s = 0; s < prof.length - 1; s++) {
      const info = o.seg ? o.seg(s) : null;
      if (info?.skip) continue;
      this.mat = info?.mat ? this.mats[info.mat] : mat0;
      if (info?.col !== undefined) this.c(info.col); else this._color = col0;
      const vn = (t) => { const A = pn[s], B = pn[t]; if (!B || A[0] * B[0] + A[1] * B[1] < crease) return A; const x = A[0] + B[0], y = A[1] + B[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
      const na = vn(s - 1), nb = vn(s + 1);
      const base = this.vcount;
      const reps = info?.fit ? Math.max(1, Math.round(total / info.fit)) : 0;
      for (let i = 0; i < st.length; i++) {
        const q = st[i];
        for (let e = 0; e < 2; e++) {
          const f = prof[s + e], nn = e ? nb : na;
          if (f.length > 2) this.extra(f[2] ?? 1, 0, f[3] ?? 0, f[4] ?? 0);
          let u = q.len, v = pl[s + e];
          if (reps) { u = (q.len / total) * reps; v = info.v0 + (info.v1 - info.v0) * e; }
          else if (o.swapUV) { u = v; v = q.len; }
          this.vertex(q.p[0] + q.off[0] * f[0], q.p[1] + q.off[1] * f[0], f[1], q.n[0] * nn[0], q.n[1] * nn[0], nn[1], u, v);
        }
        if (i > 0 && !q.brk) {
          const a = base + (i - 1) * 2;
          if (sg > 0) this.quadIdx(a, a + 1, a + 3, a + 2); else this.quadIdx(a, a + 2, a + 3, a + 1);
        }
      }
    }
    this.mat = mat0; this._color = col0;
    this.extra(save[0], 0, save[1], save[2]);
    return this;
  }

  /** Extrude a 2D outline in XY from z0 to z1 (front cap at z1). */
  slab(poly, z0, z1, o = {}) {
    let area = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area < 0 ? poly.slice().reverse() : poly;
    const tris = triangulate(P);
    const cap = (z, s) => {
      const b = this.vcount;
      for (const p of P) { const uv = o.uv ? o.uv(p) : p; this.vertex(p[0], p[1], z, 0, 0, s, uv[0], uv[1]); }
      for (let i = 0; i < tris.length; i += 3) {
        const A = P[tris[i]], B = P[tris[i + 1]], C = P[tris[i + 2]];
        const cr = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
        if (cr * s > 0) this.tri(b + tris[i], b + tris[i + 1], b + tris[i + 2]); else this.tri(b + tris[i], b + tris[i + 2], b + tris[i + 1]);
      }
    };
    if (o.front !== false) cap(z1, 1);
    if (o.back) cap(z0, -1);
    if (o.sides !== false) {
      let u = 0;
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-9) continue;
        this.quad([a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1], [[u, z0], [u + l, z0], [u + l, z1], [u, z1]]); u += l;
      }
    }
    return this;
  }
}

/** Matrix taking local +Y onto direction d, origin at p. */
export function alignY(p, d, up) {
  const y = v3.norm(d);
  let ref = up || (Math.abs(y[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
  let x = v3.cross(y, ref); if (v3.len(x) < 1e-6) x = v3.cross(y, [1, 0, 0]);
  x = v3.norm(x); const z = v3.cross(x, y);
  return new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, p[0], p[1], p[2], 1]);
}

export function bezier(pts, n = 8) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n; let q = pts;
    while (q.length > 1) { const r = []; for (let j = 0; j < q.length - 1; j++) r.push(q[j].map((v, k) => v + (q[j + 1][k] - v) * t)); q = r; }
    out.push(q[0]);
  }
  return out;
}
/** Arch outline (x,y) from left foot over the top to right foot. rise/halfwidth: pointed 0 = semicircle. */
export function archPts(w, spring, pointed = 0.6, seg = 10, y0 = null) {
  const hw = w / 2, R = hw * (1 + pointed), cx = -hw + R, apex = Math.acos(Math.max(-1, Math.min(1, -cx / R)));
  const L = [];
  for (let i = 0; i <= seg; i++) { const a = Math.PI + (apex - Math.PI) * (i / seg); L.push([cx + Math.cos(a) * R, spring + Math.sin(a) * R]); }
  const out = []; if (y0 !== null) out.push([-hw, y0]);
  out.push(...L); for (let i = seg - 1; i >= 0; i--) out.push([-L[i][0], L[i][1]]);
  if (y0 !== null) out.push([hw, y0]);
  return out;
}
export const archRise = (w, pointed = 0.6) => { const hw = w / 2, R = hw * (1 + pointed), cx = R - hw; return Math.sqrt(R * R - cx * cx); };

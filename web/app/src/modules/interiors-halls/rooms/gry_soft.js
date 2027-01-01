// Layered rugs and wall hangings for the Gryffindor common room.
import { lerp, clamp, smoothstep, PI, TAU, noise2, rng } from '../kit.js';
import { tint, quad } from './gry_geo.js';
import { onCurve, R0 } from './gry_arch.js';

const sm = (a, b, x) => { const t = x <= a ? 0 : x >= b ? 1 : (x - a) / (b - a); return t * t * (3 - 2 * t); };
const edgeOf = (r, x, z) => {
  const dx = x - r.x, dz = z - r.z;
  if (r.kind === 'round') return r.r - Math.sqrt(dx * dx + dz * dz);
  const lx = Math.abs(dx * r.c - dz * r.s), lz = Math.abs(dx * r.s + dz * r.c);
  return Math.min(r.hw - lx, r.hd - lz);
};
const stackH = (list, x, z) => {
  let h = 0;
  for (let i = 0; i < list.length; i++) {
    const q = list[i];
    if (Math.abs(x - q.x) > q.ext + 0.1 || Math.abs(z - q.z) > q.ext + 0.1) continue;
    const e = edgeOf(q, x, z); if (e <= -0.08) continue;
    const v = (q.top + (q.under.length ? stackH(q.under, x, z) : 0)) * sm(-0.08, 0.06, e);
    if (v > h) h = v;
  }
  return h;
};

/** Stack of rugs; later rugs drape over earlier ones. */
export class Rugs {
  constructor(k, art) { this.k = k; this.art = art; this.list = []; this.R = rng('gryrugs'); this.shade = []; }
  heightAt(x, z) { return stackH(this.list, x, z); }
  /** queue a rug; geometry is emitted by build() so contact shading is known */
  rect(x, z, w, d, rot, mat, o = {}) { return this._prep({ kind: 'rect', x, z, w, d, rot, mat, o }); }
  round(x, z, r, mat, o = {}) { return this._prep({ kind: 'round', x, z, r, mat, o }); }
  _prep(r) {
    r.top = r.o.th || 0.016;
    if (r.kind === 'rect') { r.c = Math.cos(r.rot); r.s = Math.sin(r.rot); r.hw = r.w / 2; r.hd = r.d / 2; r.ext = Math.hypot(r.w, r.d) / 2; }
    else r.ext = r.r;
    r.under = this.list.filter((q) => Math.hypot(q.x - r.x, q.z - r.z) < q.ext + r.ext);
    this.list.push(r);
    return this;
  }
  build() {
    for (const r of this.list) {
      r.near = this.shade.filter((s) => Math.hypot(s[0] - r.x, s[1] - r.z) < r.ext + s[2] + 0.6);
      const emit = (k, mat) => (r.kind === 'rect' ? this._rect(k, r, mat) : this._round(k, r, mat));
      if (r.mat.startsWith('@')) this.art(this.k, r.mat.slice(1), (k, m) => emit(k, m)); else emit(this.k, r.mat);
    }
  }
  _ao(r, x, z) {
    let a = 1;
    for (const s of r.near) { const dx = x - s[0], dz = z - s[1], d = Math.sqrt(dx * dx + dz * dz) - s[2]; if (d < 0.6) a = Math.min(a, 0.5 + 0.5 * sm(-0.2, 0.6, d)); }
    return a;
  }
  _rect(k, r, mat) {
    const { w, d, o } = r, R = this.R, seed = R() * 50, th = r.top, has = r.under.length > 0;
    const res = has ? 0.3 : 0.5, nu = clamp(Math.round(w / res), 4, 18), nv = clamp(Math.round(d / res), 4, 22);
    const t = o.t ?? 0.85, tc = Array.isArray(t) ? t : [t, t, t];
    const X = [r.c, -r.s], Z = [r.s, r.c];
    const base = (x, z) => (has ? stackH(r.under, x, z) : 0);
    const G = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv;
      const lx = (u - 0.5) * w + Math.sin(v * 7 + seed) * 0.012, lz = (0.5 - v) * d + Math.sin(u * 6 + seed * 2) * 0.012;
      const x = r.x + lx * r.c + lz * r.s, z = r.z - lx * r.s + lz * r.c, b = base(x, z);
      G.push([x, th + b + 0.003 * (1 + Math.sin(x * 2.1 + seed) * Math.sin(z * 1.7)), z, b]);
    }
    const at = (i, j) => G[j * (nu + 1) + i];
    k.m(mat);
    const swap = o.swap ?? (!o.tile && w > d * 1.05);
    const uv = o.tile ? (u, v) => [u, (v * d) / w] : swap ? (u, v) => [v, o.flip ? u : 1 - u] : o.flip ? (u, v) => [1 - u, v] : [1, 1];
    k.surf(nu, nv, (u, v, i, j) => at(i, j), {
      face: [0, 1, 0], raw: true, uv,
      pen: (u, v, p) => {
        const ao = this._ao(r, p[0], p[2]);
        let s = (0.88 + 0.1 * Math.sin(p[0] * 1.3 + seed) * Math.sin(p[2] * 1.1 + seed * 0.7)) * (0.55 + 0.45 * ao);
        if (o.singe) { const q = Math.hypot((u - o.singe[0]) * w, (v - o.singe[1]) * d) + noise2(u * 8, v * 8, 5) * 0.3; s *= 0.3 + 0.7 * smoothstep(0.2, o.singe[2], q); }
        k.c(tc[0] * s, tc[1] * s, tc[2] * s); k.occ(ao);
      },
    });
    const e = this.k; e.m('cloth', tint(o.edge || '#3a1c16'));
    const side = (n, f, out) => {
      for (let i = 0; i < n; i++) {
        const a = f(i), b = f(i + 1);
        quad(e, [a[0] + out[0] * 0.012, a[3], a[2] + out[1] * 0.012], [b[0] + out[0] * 0.012, b[3], b[2] + out[1] * 0.012], b, a, out[0] * 0.8, 0.6, out[1] * 0.8);
      }
    };
    const nX = [-X[0], -X[1]], nZ = [-Z[0], -Z[1]];
    side(nu, (i) => at(i, 0), Z); side(nu, (i) => at(i, nv), nZ); side(nv, (j) => at(nu, j), X); side(nv, (j) => at(0, j), nX);
    if (o.fringe !== false) {
      e.m('linen', [0.55, 0.5, 0.42]);
      const len = swap ? d : w, n = Math.floor(len / 0.045), A = swap ? Z : X, O = swap ? X : Z;
      for (const sg of [1, -1]) for (let i = 0; i < n; i++) {
        const f = (i + 0.5) / n;
        let p;
        if (swap) { const g = f * nv, j = Math.min(nv - 1, g | 0), a = at(sg > 0 ? nu : 0, j), b = at(sg > 0 ? nu : 0, j + 1), q = g - j; p = [lerp(a[0], b[0], q), lerp(a[1], b[1], q), lerp(a[2], b[2], q), a[3]]; }
        else { const g = f * nu, ii = Math.min(nu - 1, g | 0), a = at(ii, sg > 0 ? 0 : nv), b = at(ii + 1, sg > 0 ? 0 : nv), q = g - ii; p = [lerp(a[0], b[0], q), lerp(a[1], b[1], q), lerp(a[2], b[2], q), a[3]]; }
        const l = 0.06 + R() * 0.03, jt = (R() - 0.5) * 0.03;
        const qx = p[0] + O[0] * sg * l + A[0] * jt, qz = p[2] + O[1] * sg * l + A[1] * jt, qy = p[3] + 0.004;
        quad(e, [p[0] - A[0] * 0.01, p[1] - 0.004, p[2] - A[1] * 0.01], [p[0] + A[0] * 0.01, p[1] - 0.004, p[2] + A[1] * 0.01], [qx + A[0] * 0.007, qy, qz + A[1] * 0.007], [qx - A[0] * 0.007, qy, qz - A[1] * 0.007], 0, 1, 0);
      }
    }
  }
  _round(k, r, mat) {
    const { o } = r, th = r.top, seg = r.r > 2 ? 56 : 40, rings = r.under.length ? 8 : 5, t = o.t ?? 0.85, rot = o.rot || 0;
    const tc = Array.isArray(t) ? t : [t, t, t];
    const G = [];
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU, rr = Math.max(0.001, j / rings) * r.r, x = r.x + Math.cos(a) * rr, z = r.z + Math.sin(a) * rr, b = r.under.length ? stackH(r.under, x, z) : 0;
      G.push([x, th + b + 0.003, z, b]);
    }
    const at = (i, j) => G[j * (seg + 1) + i];
    k.m(mat);
    k.surf(seg, rings, (u, v, i, j) => at(i, j), {
      face: [0, 1, 0], raw: true, uv: (u, v) => { const a = u * TAU + rot; return [0.5 + Math.cos(a) * v * 0.495, 0.5 - Math.sin(a) * v * 0.495]; },
      pen: (u, v, p) => { const ao = this._ao(r, p[0], p[2]), s = (0.9 + 0.08 * Math.sin(p[0] * 1.4) * Math.sin(p[2] * 1.2 + 1)) * (0.55 + 0.45 * ao); k.c(tc[0] * s, tc[1] * s, tc[2] * s); k.occ(ao); },
    });
    const e = this.k; e.m('cloth', tint(o.edge || '#3a1c16'));
    for (let i = 0; i < seg; i++) {
      const a = at(i, rings), b = at(i + 1, rings), an = ((i + 0.5) / seg) * TAU;
      quad(e, [a[0], a[3], a[2]], [b[0], b[3], b[2]], b, a, Math.cos(an), 0.3, Math.sin(an));
    }
  }
}

/** Tapestry hung on the curved wall. deg centre, y bottom. */
export function hanging(room, art, deg, y, w, h, name, o = {}) {
  const k = room.f, r = R0 - (o.off ?? 0.1), seed = deg * 0.37;
  const folds = Math.max(3, Math.round(w * 1.6)), amp = o.amp ?? 0.022, tabs = Math.max(3, Math.round(w / 0.6));
  const F = (u, v) => {
    const sc = Math.abs(Math.sin(u * PI * tabs)) * (o.sag ?? 0.03) * v * v;
    const z = (Math.sin(u * folds * TAU + seed + v * 1.2) * amp + Math.sin(u * folds * 2.3 * TAU + seed) * amp * 0.3) * (1.1 - v * 0.7) + 0.03 * (1 - v);
    return [(u - 0.5) * w, v * h - sc, z];
  };
  const emit = (q, m, live) => onCurve(room, q, deg, r, y, () => {
    q.m(m, o.t ?? 0.9);
    const flip = o.flip || (!live && o.alt);
    q.surf(Math.round(w * 7), 5, F, { face: [0, 0, 1], raw: true, uv: (u, v) => [flip ? 1 - u : u, v], pen: (u, v) => q.occ(0.8 + 0.2 * Math.sin(u * folds * TAU + seed + v * 1.2)) });
  });
  if (name.startsWith('@')) art(k, name.slice(1), emit); else emit(k, name, true);
  onCurve(room, k, deg, r, y, () => {
    k.m('gry_iron');
    const n = Math.ceil(w / 0.5), pts = []; for (let i = 0; i <= n; i++) pts.push([lerp(-w / 2 - 0.15, w / 2 + 0.15, i / n), h + 0.06, 0.01]);
    k.pipe(pts, 0.02, 5);
    k.m('gry_brass'); for (const s of [-1, 1]) { k.ball(s * (w / 2 + 0.18), h + 0.06, 0.01, 0.045, 1, 8); k.rod([s * w * 0.42, h + 0.06, 0.01], [s * w * 0.42, h + 0.06, -0.15], 0.015, 4); }
    k.m('cloth', tint('#4a1a14'));
    for (let i = 0; i <= tabs; i++) { const x = clamp((i / tabs - 0.5) * w, -w / 2 + 0.04, w / 2 - 0.04); k.bx(x, h + 0.03, 0.005, 0.07, 0.1, 0.05, 'z'); }
    if (o.fringe !== false) {
      k.m('cloth', tint(o.fringeCol || '#8a6a34'));
      const m = Math.round(w / 0.05);
      for (let i = 0; i < m; i++) { const p = F((i + 0.5) / m, 0), l = 0.07 + ((i * 7) % 3) * 0.008; quad(k, [p[0] - 0.012, p[1] + 0.005, p[2]], [p[0] + 0.012, p[1] + 0.005, p[2]], [p[0] + 0.008, p[1] - l, p[2] + 0.005], [p[0] - 0.008, p[1] - l, p[2] + 0.005], 0, 0, 1); }
    }
  });
}

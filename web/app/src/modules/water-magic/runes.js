// Volumetric rune strokes drawn in the air, plus original sigils for assisted inscription.
import { ST, SP, SW, VO, DI } from './fx.js';
import { R, rand, rng, v3, clamp, saturate, lerp, smoothstep, easeOut, easeInOut, damp, basis, randDir, catmullRom, TAU, PAL, mixc } from './util.js';

// ---------------------------------------------------------------- glyph vocabulary (original designs)
const arc = (cx, cy, r, a0, a1, n = 0, ry = r) => { n ||= Math.max(6, Math.ceil(Math.abs(a1 - a0) * r * 40)); const o = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * ry]); } return o; };
const line = (...p) => { const o = []; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 30)); for (let k = i ? 1 : 0; k <= n; k++) o.push([lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n)]); } return o; };
const spl = (p, n = 30) => [...Array(n + 1)].map((_, i) => catmullRom(p, i / n));
const xf = (s, x, y, sc, rot = 0) => { const c = Math.cos(rot), n = Math.sin(rot); return s.map(([a, b]) => [x + (a * c - b * n) * sc, y + (a * n + b * c) * sc]); };

// Angular stave-glyphs in a unit cell (x -0.5..0.5, y -0.5..0.5). Invented for this world.
const G = (r) => {
  const s = [], k = r.int(0, 7), j = () => r.range(-0.04, 0.04);
  const stem = line([0, -0.5], [0, 0.5]);
  switch (k) {
    case 0: s.push(stem, line([0, 0.1], [0.32, 0.42]), line([0, -0.15], [-0.3, 0.12]), arc(0, 0.5, 0.09, 0, TAU, 10)); break;
    case 1: s.push(line([-0.25, -0.5], [-0.25, 0.5], [0.25, 0.1], [0.25, -0.5]), line([-0.25, -0.1], [0.25, -0.3])); break;
    case 2: s.push(stem, line([0, 0.3], [0.28, 0.05], [0, -0.2], [-0.28, 0.05], [0, 0.3])); break;
    case 3: s.push(arc(0, 0.12, 0.3, -0.3, Math.PI + 0.3, 14), line([0, 0.42], [0, -0.5]), line([-0.2, -0.25], [0.2, -0.25])); break;
    case 4: s.push(line([-0.28, 0.5], [0.28, -0.5]), line([0.28, 0.5], [-0.28, -0.5]), line([-0.3, 0], [0.3, 0])); break;
    case 5: s.push(spl([[0.25, 0.45], [-0.2, 0.3], [0.15, -0.05], [-0.2, -0.45]], 16), line([-0.05, 0.5], [-0.05 + j(), 0.36]), arc(0.18, -0.32, 0.08, 0, TAU, 8)); break;
    case 6: s.push(stem, line([-0.3, 0.5], [0, 0.2], [0.3, 0.5]), line([-0.25, -0.5], [0, -0.25], [0.25, -0.5])); break;
    default: s.push(line([-0.3, -0.4], [0, 0.5], [0.3, -0.4]), arc(0, -0.12, 0.14, 0, TAU, 12), line([0, -0.26], [0, -0.5]));
  }
  return s;
};

/** Each sigil: list of {pts:[[x,y]], z (depth layer), w, spin, layer}. Coordinates in -1..1. */
export const SIGILS = {
  // "Warding Star": heptagram in concentric rings with a band of staves
  ward(r) {
    const S = [], add = (pts, o = {}) => S.push({ pts, z: 0, w: 1, spin: 0, ...o });
    add(arc(0, 0, 1, Math.PI / 2, Math.PI / 2 + TAU), { w: 1.3 });
    add(arc(0, 0, 0.78, -Math.PI / 2, -Math.PI / 2 - TAU), { w: 1.0, z: 0.03 });
    const n = 7, P = (i, rr = 0.76) => { const a = Math.PI / 2 + (i / n) * TAU; return [Math.cos(a) * rr, Math.sin(a) * rr]; };
    add(line(...[0, 3, 6, 9, 12, 15, 18, 21].map((i) => P(i))), { w: 0.9, z: 0.08, spin: 0.05 });
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + 0.11; for (const g of G(r)) add(xf(g, Math.cos(a) * 0.89, Math.sin(a) * 0.89, 0.13, a - Math.PI / 2), { w: 0.55, spin: -0.04, minor: true }); }
    for (let i = 0; i < n; i++) { const [x, y] = P(i, 0.76); add(arc(x, y, 0.05, 0, TAU, 12), { w: 0.6, z: 0.08, spin: 0.05, minor: true }); }
    add(arc(0, 0, 0.3, 0, TAU), { z: 0.16, w: 0.9 });
    // eye of the ward
    add(spl([[-0.24, 0], [0, 0.13], [0.24, 0]], 16), { z: 0.2 }); add(spl([[-0.24, 0], [0, -0.13], [0.24, 0]], 16), { z: 0.2 });
    add(arc(0, 0, 0.075, 0, TAU, 16), { z: 0.24, w: 1.1 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; add(arc(0, 0, 1.1, a - 0.4, a + 0.4), { w: 0.7, z: -0.08, spin: 0.08 }); add(line([Math.cos(a) * 1.04, Math.sin(a) * 1.04], [Math.cos(a) * 1.2, Math.sin(a) * 1.2]), { w: 0.9, z: -0.08, spin: 0.08 }); }
    return S;
  },
  // "Moon Gate": crescent cradling a rising spire, framed by a pointed arch
  moon(r) {
    const S = [], add = (pts, o = {}) => S.push({ pts, z: 0, w: 1, spin: 0, ...o });
    const arch = (w, h, y0) => { const L = [[-w, y0], [-w, y0 + h * 0.45]]; const a = arc(w * 0.6, y0 + h * 0.45, w * 1.6, Math.PI, Math.acos(-0.6 / 1.6)); const left = [...line(L[0], L[1]), ...a]; return [...left, ...left.slice(0, -1).reverse().map(([x, y]) => [-x, y])]; };
    add(arch(0.62, 1.9, -0.95), { w: 1.3 }); add(arch(0.52, 1.68, -0.88), { w: 0.7, z: 0.05 });
    add(line([-0.8, -0.95], [0.8, -0.95]), { w: 1.1 });
    // crescent
    const outer = arc(0, 0.12, 0.36, Math.PI * 0.80, Math.PI * 2.20), inner = spl([outer[outer.length - 1], [0.2, -0.02], [0, -0.08], [-0.2, -0.02], outer[0]], 30);
    add([...outer, ...inner], { w: 1.2, z: 0.14 });
    add(line([0, -0.85], [0, -0.26]), { z: 0.1 }); add(line([0, 0.0], [0, 0.62]), { z: 0.18, w: 0.9 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, l = i % 2 ? 0.09 : 0.17; add(line([Math.cos(a) * 0.04, 0.3 + Math.sin(a) * 0.04], [Math.cos(a) * l, 0.3 + Math.sin(a) * l]), { w: 0.7, z: 0.22, minor: true }); }
    for (const s of [-1, 1]) {
      add(spl([[0, -0.7], [s * 0.2, -0.62], [s * 0.34, -0.45], [s * 0.3, -0.32], [s * 0.2, -0.36], [s * 0.22, -0.45]], 30), { w: 0.8, z: 0.08 });
      add(spl([[0, -0.5], [s * 0.12, -0.42], [s * 0.14, -0.3]], 12), { w: 0.6, z: 0.1, minor: true });
      for (let i = 0; i < 5; i++) for (const g of G(r)) add(xf(g, s * 0.76, -0.75 + i * 0.2, 0.13), { w: 0.5, minor: true, z: -0.05 });
    }
    for (let i = 0; i < 3; i++) add(arc(0, -0.95, 0.2 + i * 0.14, Math.PI * 1.15, Math.PI * 1.85), { w: 0.5, minor: true, z: -0.04 * i });
    return S;
  },
  // "Orrery": interlocking orbital ellipses around a radiant seed — genuinely three-dimensional
  orrery(r) {
    const S = [], add = (pts, o = {}) => S.push({ pts, z: 0, w: 1, spin: 0, ...o });
    add(arc(0, 0, 0.16, 0, TAU), { w: 1.4, z: 0.1 }); add(arc(0, 0, 0.09, 0, TAU, 16), { w: 0.8, z: 0.16 });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; add(spl([[Math.cos(a) * 0.2, Math.sin(a) * 0.2], [Math.cos(a + 0.12) * 0.27, Math.sin(a + 0.12) * 0.27], [Math.cos(a) * (i % 2 ? 0.31 : 0.38), Math.sin(a) * (i % 2 ? 0.31 : 0.38)]], 8), { w: 0.6, z: 0.1, spin: 0.15, minor: true }); }
    for (let i = 0; i < 3; i++) add(arc(0, 0, 0.62 + i * 0.17, 0, TAU), { w: 1.0 - i * 0.15, tilt: [0.9 - i * 0.5, i * 1.05, 0], spin: (i % 2 ? -1 : 1) * (0.25 - i * 0.05), orbit: true });
    for (let i = 0; i < 3; i++) { const rr = 0.62 + i * 0.17, a = r() * TAU; add(arc(Math.cos(a) * rr, Math.sin(a) * rr, 0.06, 0, TAU, 14), { w: 1.1, tilt: [0.9 - i * 0.5, i * 1.05, 0], spin: (i % 2 ? -1 : 1) * (0.25 - i * 0.05), orbit: true }); }
    add(arc(0, 0, 1.08, 0, TAU), { w: 0.8, z: -0.1 });
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU, l = i % 5 ? 0.03 : 0.08; if (i % 5 === 0 || i % 2 === 0) add(line([Math.cos(a) * 1.08, Math.sin(a) * 1.08], [Math.cos(a) * (1.08 + l), Math.sin(a) * (1.08 + l)]), { w: 0.5, z: -0.1, minor: true }); }
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; for (const g of G(r)) add(xf(g, Math.cos(a) * 1.3, Math.sin(a) * 1.3, 0.16, a - Math.PI / 2), { w: 0.6, z: -0.1, minor: true }); }
    return S;
  },
  // "Thistle Knot": a threefold interlace, the Highland knot
  knot(r) {
    const S = [], add = (pts, o = {}) => S.push({ pts, z: 0, w: 1, spin: 0, ...o });
    const k = [], k2 = [];
    for (let i = 0; i <= 240; i++) { const t = (i / 240) * TAU; const x = Math.sin(t) + 2 * Math.sin(2 * t), y = Math.cos(t) - 2 * Math.cos(2 * t); k.push([x * 0.27, y * 0.27, Math.sin(3 * t) * 0.12]); }
    for (let i = 0; i <= 240; i++) { const t = (i / 240) * TAU; k2.push([(Math.sin(t) + 2 * Math.sin(2 * t)) * 0.235, (Math.cos(t) - 2 * Math.cos(2 * t)) * 0.235, Math.sin(3 * t) * 0.12]); }
    add(k, { w: 1.4 }); add(k2, { w: 0.6 });
    const c = []; for (let i = 0; i <= 120; i++) { const t = (i / 120) * TAU; c.push([Math.cos(t) * 0.5, Math.sin(t) * 0.5, -Math.sin(3 * t + 0.0) * 0.1 * 0 + Math.cos(6 * t) * 0.08]); }
    add(c, { w: 1.0 });
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i / 3) * TAU;
      for (let j = -2; j <= 2; j++) add(spl(xf([[0, 0.86], [j * 0.05, 1.0], [j * 0.11, 1.14 - Math.abs(j) * 0.03]], 0, 0, 1, a - Math.PI / 2), 8), { w: 0.6, minor: true });
      const b = a + Math.PI / 3; for (const g of G(r)) add(xf(g, Math.cos(b) * 0.72, Math.sin(b) * 0.72, 0.16, b - Math.PI / 2), { w: 0.6, minor: true, z: 0.05 });
    }
    return S;
  },
};
export const SIGIL_NAMES = Object.keys(SIGILS);

// ---------------------------------------------------------------- rune canvas
export class Runes {
  constructor(M) { this.M = M; this.groups = []; this.life = 40; this.cur = null; this.sigilN = 0; this.maxPts = 5000; }

  _group(center, normal, o = {}) {
    const n = v3.norm(normal); let right = v3.cross([0, 1, 0], n); right = v3.len(right) < 1e-3 ? [1, 0, 0] : v3.norm(right); const up = v3.cross(n, right);
    const g = { center: center.slice(), n, right, up, strokes: [], t: 0, idle: 0, life: o.life ?? this.life, color: o.color || [1.0, 0.64, 0.26], color2: o.color2 || [1.0, 0.8, 0.5], scale: o.scale || 1, fade: 1, spinT: 0, done: false, queue: null, power: 1, flash: 0, seed: R() * 10 };
    g.fx = this.M.effects.add({ dur: Infinity, tag: 'runes', update: (dt) => this._update(g, dt), draw: (fx) => this._draw(g, fx), end: () => { this.groups = this.groups.filter((x) => x !== g); if (this.cur?.g === g) this.cur = null; } });
    this.groups.push(g);
    // budget
    let total = this.groups.reduce((s, q) => s + q.strokes.reduce((a, k) => a + k.pts.length, 0), 0);
    for (const q of this.groups) { if ((total > this.maxPts || this.groups.length > 10) && q !== g && !q.dying) { q.dying = true; total -= q.strokes.reduce((a, k) => a + k.pts.length, 0); } }
    return g;
  }

  // ---- freehand ----
  /** Find or create a drawing plane in front of the viewer. */
  planeFor(o, d, dist = 2.2) {
    for (const g of this.groups) {
      if (g.queue || g.sigil || g.dying) continue;
      const den = v3.dot(d, g.n); if (den > -0.3) continue;
      const t = v3.dot(v3.sub(g.center, o), g.n) / den; if (t < 0.5 || t > 6) continue;
      if (v3.dist(v3.mad(o, d, t), g.center) < 2.5) return g;
    }
    const h = this.M.world.ray(o, d, dist + 0.3);
    let c, n;
    if (h && h.distance < dist + 0.3) { n = h.normal; c = v3.mad(h.point, n, 0.12); if (h.distance < 0.8) { c = v3.mad(o, d, Math.max(0.5, h.distance - 0.1)); n = v3.scale(d, -1); } }
    else { c = v3.mad(o, d, dist); n = v3.norm([-d[0], -d[1] * 0.5, -d[2]]); }
    return this._group(c, n, { scale: clamp(v3.dist(o, c) / 2.2, 0.5, 1.5) });
  }
  hit(g, o, d) { const den = v3.dot(d, g.n); if (Math.abs(den) < 1e-3) return null; const t = v3.dot(v3.sub(g.center, o), g.n) / den; return t > 0.1 && t < 12 ? v3.mad(o, d, t) : null; }
  begin(o, d) {
    const g = this.planeFor(o, d), p = this.hit(g, o, d); if (!p) return false;
    const s = { pts: [p], w: 1, born: [g.t], len: 0, seed: R() * 10, free: true };
    g.strokes.push(s); g.idle = 0; this.cur = { g, s, p, sm: p.slice(), moved: 0, t: 0 };
    this.M.audio('magic_cast', p, 0.25);
    return true;
  }
  extend(o, d, dt = 1 / 60) {
    const c = this.cur; if (!c) return; const p = this.hit(c.g, o, d); if (!p) return;
    c.t += dt; c.g.idle = 0;
    c.sm = v3.lerp(c.sm, p, 1 - Math.exp(-30 * dt));
    const s = c.s, last = s.pts[s.pts.length - 1], L = v3.dist(last, c.sm), step = 0.018 * c.g.scale;
    if (L < step) return;
    const n = Math.min(20, Math.floor(L / step));
    for (let i = 1; i <= n; i++) {
      const q = v3.lerp(last, c.sm, i / n); s.len += L / n;
      // a gentle swell in depth so freehand strokes are not perfectly planar
      s.pts.push(q); s.born.push(c.g.t);
    }
    c.moved += L; c.p = c.sm;
    // relax the newest points
    const P = s.pts; for (let i = Math.max(1, P.length - n - 3); i < P.length - 1; i++) P[i] = v3.lerp(P[i], v3.lerp(P[i - 1], P[i + 1], 0.5), 0.5);
    if (R() < 0.8) this._sparks(c.sm, c.g, 2);
  }
  finish() {
    const c = this.cur; if (!c) return 0; this.cur = null;
    if (c.s.pts.length < 3) { c.g.strokes.splice(c.g.strokes.indexOf(c.s), 1); if (!c.g.strokes.length) c.g.fx.kill(); return 0; }
    // resample-smooth
    let P = c.s.pts; for (let it = 0; it < 3; it++) P = P.map((p, i) => (i === 0 || i === P.length - 1 ? p : v3.lerp(p, v3.lerp(P[i - 1], P[i + 1], 0.5), 0.6)));
    c.s.pts = P; c.g.flash = Math.max(c.g.flash, 0.35);
    this._sparks(P[P.length - 1], c.g, 10);
    return c.moved;
  }

  /** Programmatic freehand stroke through world points. */
  stroke(points, o = {}) {
    if (!points || points.length < 2) return null;
    const c = points.reduce((a, p) => v3.add(a, p), [0, 0, 0]).map((v) => v / points.length);
    const n = o.normal || v3.norm(v3.sub(this.M.ctx.camera.position, c));
    const g = this._group(c, n, o);
    const N = clamp(points.length * 8, 16, 200), pts = [...Array(N + 1)].map((_, i) => catmullRom(points, i / N));
    this._enqueue(g, [{ world: pts, w: 1, free: true }], o.duration ?? 1.2);
    return g;
  }

  // ---- assisted ----
  inscribe(center, normal, { name, size = 0.9, duration = 2.6, color, color2, life, follow } = {}) {
    name = SIGILS[name] ? name : SIGIL_NAMES[this.sigilN++ % SIGIL_NAMES.length];
    if (!color && name === 'moon') { color = [0.62, 0.76, 1.0]; color2 = [0.9, 0.95, 1.0]; }
    if (!color && name === 'orrery') { color = [1.0, 0.72, 0.36]; }
    const g = this._group(center, normal, { color, color2, life, scale: size / 0.9 });
    g.sigil = name; g.size = size;
    const list = SIGILS[name](rng(name + Math.floor(R() * 1000)));
    this._enqueue(g, list.map((s) => ({ ...s, local: s.pts.map((p) => [p[0] * size, p[1] * size, ((p[2] || 0) + s.z) * size]) })), duration);
    return g;
  }
  _enqueue(g, list, duration) {
    let total = 0;
    for (const s of list) { const P = s.world || s.local; let L = 0; s.acc = [0]; for (let i = 1; i < P.length; i++) { L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); s.acc.push(L); } s.len = L; s.cost = s.minor ? L * 0.25 : L; s.c0 = total; total += s.cost; s.seed = R() * 10; s.reveal = 0; s.pts = P; }
    g.strokes.push(...list); g.queue = { t: 0, duration, total, heads: [] };
  }
  _world(g, s, p) {
    if (s.world || s.free) return p;
    return this._xf(this._mat(g, s), p, [0, 0, 0]);
  }
  /** Affine map from sigil space to the world for one stroke this frame. */
  _mat(g, s) {
    let m = [1, 0, 0, 0, 1, 0, 0, 0, 1]; // rows
    const mul = (a) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * m[j] + a[i * 3 + 1] * m[3 + j] + a[i * 3 + 2] * m[6 + j]); m = o; };
    if (s.spin) { const a = s.spin * g.spinT * (s.orbit ? 3 : 1), c = Math.cos(a), n = Math.sin(a); mul([c, -n, 0, n, c, 0, 0, 0, 1]); }
    if (s.tilt) {
      const [tx, ty] = s.tilt, open = easeOut(saturate(g.spinT / 2 + 0.15));
      let c = Math.cos(tx * open), n = Math.sin(tx * open); mul([1, 0, 0, 0, c, -n, 0, n, c]);
      const b = ty + g.spinT * 0.1; c = Math.cos(b); n = Math.sin(b); mul([c, 0, n, 0, 1, 0, -n, 0, c]);
    }
    const br = 1 + (g.flash || 0) * 0.03, dz = Math.sin(g.t * 0.8 + g.seed) * 0.01, o = s._m || (s._m = new Float64Array(12));
    for (let i = 0; i < 3; i++) {
      const R = g.right[i] * br, U = g.up[i] * br, N = g.n[i];
      for (let j = 0; j < 3; j++) o[i * 4 + j] = R * m[j] + U * m[3 + j] + N * m[6 + j];
      o[i * 4 + 3] = g.center[i] + N * dz;
    }
    return o;
  }
  _xf(o, p, out) { const x = p[0], y = p[1], z = p[2]; out[0] = o[0] * x + o[1] * y + o[2] * z + o[3]; out[1] = o[4] * x + o[5] * y + o[6] * z + o[7]; out[2] = o[8] * x + o[9] * y + o[10] * z + o[11]; return out; }
  _sparks(p, g, n) {
    const fx = this.M.fx;
    for (let i = 0; i < n; i++) fx.emit({ p, v: v3.add(v3.scale(randDir(), rand(0.3, 1.4)), [0, 0.4, 0]), life: rand(0.3, 0.9), size: 0.006, size1: 0.003, c: g.color2, c1: g.color, a: 4, kind: SP.STREAK, stretch: 0.04, grav: 3.5, drag: 1.5, floor: g.floor ?? (g.floor = this.M.world.ground(g.center)) });
  }

  _update(g, dt) {
    g.t += dt; g.flash = damp(g.flash, 0, 2.5, dt);
    const fx = this.M.fx;
    if (g.queue) {
      const q = g.queue; q.t += dt; const prog = (q.t / q.duration) * q.total; q.heads.length = 0;
      for (const s of g.strokes) {
        if (s.c0 === undefined) continue;
        const r = saturate((prog - s.c0) / Math.max(s.cost, 1e-6));
        // minor glyphs ignite in parallel bursts slightly ahead
        s.reveal = s.minor ? saturate((prog - s.c0 + q.total * 0.08) / (q.total * 0.12)) : r;
        if (s.reveal > 0 && s.reveal < 1) { const i = Math.min(s.pts.length - 1, Math.floor(s.reveal * (s.pts.length - 1))); const h = this._world(g, s, s.pts[i]); if (!s.minor || q.heads.length < 3) q.heads.push(h); }
      }
      if (q.heads[0]) { g.head = q.heads[0]; for (const h of q.heads.slice(0, 2)) if (R() < 0.7) this._sparks(h, g, 1); }
      if (q.t >= q.duration) {
        g.queue = null; g.done = true; g.flash = 1; g.head = null; for (const s of g.strokes) s.reveal = 1;
        this.M.audio('magic_chime', g.center, 0.6);
        const sz = g.size || 0.8;
        fx.swarm({ mode: SW.RING, pos: g.center, axis: g.n, count: 160, kind: SP.MIX, color: g.color2, color2: g.color, intensity: 2.5, size: 0.02, p: [sz * 1.5, 0.08, 1.0], life: 1.4 });
        fx.spawnLight({ position: v3.mad(g.center, g.n, 0.4), color: g.color, intensity: 16, radius: 10, life: 1.2, attack: 0.05 });
        g.onDone?.(g);
      }
    } else { g.idle += dt; g.spinT += dt; }
    // ambient embers drifting off strokes
    if (g.strokes.length && !g.dying) {
      g.acc = (g.acc || 0) + dt * 14 * fx.density;
      while (g.acc > 1) { g.acc--; const s = g.strokes[Math.floor(R() * g.strokes.length)]; if (s.reveal !== undefined && s.reveal < 0.5) continue; const p = this._world(g, s, s.pts[Math.floor(R() * s.pts.length)]);
        fx.emit({ p, v: [rand(-0.05, 0.05), rand(0.05, 0.25), rand(-0.05, 0.05)], life: rand(1, 2.5), size: 0.012, size1: 0.003, c: g.color2, c1: g.color, a: 2.2, drag: 0.5, turb: 0.4, twinkle: 0.4 }); }
    }
    if (g.idle > g.life) g.dying = true;
    if (g.dying) {
      if (!g.d0) { g.d0 = true; let k = 0; for (const s of g.strokes) for (let i = 0; i < s.pts.length && k < 500; i += 4, k++) fx.emit({ p: this._world(g, s, s.pts[i]), v: v3.add(v3.scale(randDir(), 0.25), [0, 0.3, 0]), life: rand(1, 2.6), size: 0.014, size1: 0.002, c: g.color, c1: PAL.ember, a: 2.5, drag: 1, turb: 0.8, delay: R() * 1.2 }); }
      g.fade -= dt / 1.6; if (g.fade <= 0) g.fx.kill();
    }
  }

  _draw(g, fx) {
    const cam = this.M.ctx.camera.position; if (v3.dist(cam, g.center) > 120) return;
    const A = g.fade * g.fade * (1 + g.flash * 1.2) * (0.93 + 0.07 * Math.sin(g.t * 2.3 + g.seed)), sc = g.scale;
    let cx = 0, cy = 0, cz = 0, cn = 0, energy = 0;
    const far = v3.dist(cam, g.center) > 25;
    for (const s of g.strokes) {
      const P = s.pts; let n = P.length; if (n < 2) continue;
      if (s.reveal !== undefined) { if (s.reveal <= 0) continue; n = Math.max(2, Math.ceil(s.reveal * n)); }
      const stride = far ? 3 : 1, w = (s.free ? 0.036 : 0.03) * sc * s.w;
      let W;
      if (s.world || s.free) { if (stride === 1 && n === P.length) W = P; else { W = []; for (let i = 0; i < n; i += stride) W.push(P[i]); if ((n - 1) % stride) W.push(P[n - 1]); } }
      else {
        const X = this._mat(g, s), buf = (s._w ||= P.map(() => [0, 0, 0])); W = s._v ||= []; W.length = 0;
        for (let i = 0; i < n; i += stride) W.push(this._xf(X, P[i], buf[i])); if ((n - 1) % stride) W.push(this._xf(X, P[n - 1], buf[n - 1]));
      }
      const m = W.length;
      // core tube + halo
      if (!fx.strand(ST.RUNE, s.seed, !s.minor || !far)) return;
      for (let i = 0; i < m; i++) {
        const u = i / (m - 1), taper = s.free || s.reveal < 1 || !s.orbit ? Math.min(1, 0.35 + Math.min(i, m - 1 - i) / 5) : 1;
        const heat = s.born ? Math.exp(-(g.t - s.born[Math.min(n - 1, i * stride)]) * 2.5) : s.reveal < 1 ? smoothstep(0.6, 1, u) * 1.5 : 0;
        const depth = s.free ? Math.sin(i * 0.15 + s.seed) * 0.012 * sc : 0;
        const p = W[i];
        fx.pt(p[0] + g.n[0] * depth, p[1] + g.n[1] * depth, p[2] + g.n[2] * depth, w * taper * (1 + heat * 0.4), heat > 0.05 ? mixc(g.color, g.color2, saturate(heat)) : g.color, (1.5 + heat * 2.5) * A);
      }
      cx += W[m >> 1][0]; cy += W[m >> 1][1]; cz += W[m >> 1][2]; cn++; energy += s.len * (s.reveal ?? 1);
      // braided filaments give the stroke body from every angle
      if (!s.minor && !far && m > 6 && s.w >= 1.0) {
        const F = (s._f && s._f.length >= m * 7) ? s._f : (s._f = new Float32Array(m * 7 + 70));
        const gn = g.n; let acc = 0;
        for (let i = 0; i < m; i++) {
          const a = W[i ? i - 1 : 0], b = W[i < m - 1 ? i + 1 : i], p = W[i];
          if (i) acc += v3.dist(p, a);
          let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= tl; ty /= tl; tz /= tl;
          let sx = ty * gn[2] - tz * gn[1], sy = tz * gn[0] - tx * gn[2], sz = tx * gn[1] - ty * gn[0]; const sl = Math.sqrt(sx * sx + sy * sy + sz * sz);
          if (sl < 1e-3) { sx = g.right[0]; sy = g.right[1]; sz = g.right[2]; } else { sx /= sl; sy /= sl; sz /= sl; }
          const o = i * 7; F[o] = sx; F[o + 1] = sy; F[o + 2] = sz; F[o + 3] = sy * tz - sz * ty; F[o + 4] = sz * tx - sx * tz; F[o + 5] = sx * ty - sy * tx; F[o + 6] = acc;
        }
        const step = s.free && m > 60 ? 2 : 1, rk = w * (s.free ? 0.9 : 0.6), ak = (s.free ? 1.3 : 0.8) * A;
        for (let k = 0; k < 2; k++) {
          if (!fx.strand(ST.FIL, s.seed + k)) return;
          for (let i = 0; i < m; i += step) {
            const p = W[i], o = i * 7, ac = F[o + 6];
            const an = ac * 16 / sc - g.t * 1.8 + k * Math.PI + Math.sin(ac * 3 + k) * 1.5, e = Math.max(0, Math.sin(Math.PI * (i / (m - 1)))), r = rk * (0.4 + 0.6 * Math.sqrt(e)) * (1 + 0.5 * Math.sin(ac * 5 + g.t + k * 2));
            const c = Math.cos(an) * r, d = Math.sin(an) * r;
            fx.pt(p[0] + F[o] * c + F[o + 3] * d, p[1] + F[o + 1] * c + F[o + 4] * d, p[2] + F[o + 2] * c + F[o + 5] * d, 0.004 * sc, g.color2, ak * Math.min(1, e * 3));
          }
        }
        if (s.free || s.w > 1.15) { if (fx.strand(ST.WISP, s.seed)) for (let i = 0; i < m; i += 2) { const u = i / (m - 1); fx.ptv(W[i], w * 3.2, g.color, 0.22 * A * Math.sin(Math.PI * u)); } }
      }
    }
    const heads = g.queue ? g.queue.heads : this.cur?.g === g ? [this.cur.sm] : [];
    heads.slice(0, 3).forEach((h, i) => { fx.mote(h, 0.07 * sc, g.color2, 6); fx.glint(h, 0.16 * sc, g.color2, 2.5, (g.t * 0.37 + i * 0.3) % 1); if (i === 0) { fx.halo(h, 0.6 * sc, g.color, 0.8, 0.05); fx.light(v3.mad(h, g.n, 0.15), g.color, 3, 6, 0.4); } });
    if (cn) {
      const c = g.sigil ? g.center : [cx / cn, cy / cn, cz / cn], k = saturate(energy / 3);
      const I = (3 + 6 * k) * Math.min(A, 1.5);
      fx.light(v3.mad(c, g.n, 0.35), g.color, I, 7 + 4 * k, 0.9 * sc);
      if (g.sigil) { fx.light(v3.mad(c, g.n, -0.35), g.color, I * 0.6, 7, 0.5); fx.halo(c, (g.size || 1) * 1.8, g.color, 0.25 * A * k, (g.size || 1) * 0.5); }
      else fx.halo(c, 1.2 * sc + k, g.color, 0.18 * A * k, 0.4);
    }
  }
  clear(all = true) { for (const g of [...this.groups]) { if (all) g.fx.kill(); else g.dying = true; } }
  dismissLast() { const g = [...this.groups].reverse().find((q) => !q.dying); if (g) g.dying = true; return !!g; }
}

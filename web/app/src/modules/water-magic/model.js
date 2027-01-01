// Modelling helpers and the shared prop shader.
import { v3, m4, clamp, saturate, lerp, smoothstep, TAU, noise2, rng } from './util.js';

export const K = { WOOD: 0, METAL: 1, GLAZE: 2, LEATHER: 3, PAPER: 4, WAX: 5, STONE: 6, CLOTH: 7, GLOW: 8, ROPE: 9, CLAY: 10, INLAY: 11, GILT: 12, GLASS: 13 };

/** Set pen: kind, linear albedo, aux. */
export function pen(b, kind, c, aux = 0, wear = 0) { b.user(kind, aux); b.color(c[0], c[1], c[2], 1); b.extra(1, 0, wear, 0); return b; }

/**
 * Rounded box centred at c with half extents h and bevel r. Grain runs along `grain` axis (0 x,1 y,2 z).
 */
export function rbox(b, c, h, r = 0.01, { seg = 2, grain = -1, uvo = 0, taper = null, div = 1 } = {}) {
  r = Math.min(r, h[0] * 0.95, h[1] * 0.95, h[2] * 0.95);
  if (grain < 0) grain = h[0] >= h[1] && h[0] >= h[2] ? 0 : h[1] >= h[2] ? 1 : 2;
  const inner = [h[0] - r, h[1] - r, h[2] - r];
  const coords = (k) => {
    const a = [];
    for (let i = seg; i >= 1; i--) a.push(-inner[k] - r * Math.tan((i / seg) * Math.PI / 4));
    for (let i = 0; i <= div; i++) a.push(-inner[k] + (2 * inner[k] * i) / div);
    for (let i = 1; i <= seg; i++) a.push(inner[k] + r * Math.tan((i / seg) * Math.PI / 4));
    return a;
  };
  const C = [coords(0), coords(1), coords(2)];
  const wear0 = b._wear;
  for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, base = b.vcount, cu = C[u], cv = C[v];
    for (let j = 0; j < cv.length; j++) for (let i = 0; i < cu.length; i++) {
      const p = [0, 0, 0]; p[ax] = sg * h[ax]; p[u] = cu[i]; p[v] = cv[j];
      const q = [clamp(p[0], -inner[0], inner[0]), clamp(p[1], -inner[1], inner[1]), clamp(p[2], -inner[2], inner[2])];
      let n = [p[0] - q[0], p[1] - q[1], p[2] - q[2]]; const l = Math.hypot(...n) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
      const P = [q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r];
      const edge = 1 - Math.abs(n[ax]);
      b.extra(b._ao, b._wind, Math.max(wear0, saturate(edge * 3)), b._moss);
      const ga = grain === ax ? u : grain, oa = [0, 1, 2].find((k) => k !== ga && k !== ax);
      let X = P[0], Y = P[1], Z = P[2];
      if (taper) [X, Y, Z] = taper(X, Y, Z);
      b.vertex(c[0] + X, c[1] + Y, c[2] + Z, n[0], n[1], n[2], P[oa] + uvo + ax * 0.37 + sg * 0.11, P[ga] + uvo * 1.7);
    }
    const W = cu.length;
    for (let j = 0; j < cv.length - 1; j++) for (let i = 0; i < W - 1; i++) {
      const a = base + j * W + i;
      if (sg > 0) b.quadIdx(a, a + 1, a + W + 1, a + W); else b.quadIdx(a, a + W, a + W + 1, a + 1);
    }
  }
  b.extra(b._ao, b._wind, wear0, b._moss);
  return b;
}

/** Beam between two points as a rounded box. */
export function rbeam(b, p, q, w, h, r = 0.006, o = {}) {
  const d = v3.sub(q, p), L = v3.len(d), y = v3.scale(d, 1 / L);
  const ref = Math.abs(y[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0];
  const x = v3.norm(v3.cross(y, ref)), z = v3.cross(x, y), c = v3.lerp(p, q, 0.5);
  b.push(new Float32Array([x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, c[0], c[1], c[2], 1]));
  rbox(b, [0, 0, 0], [w / 2, L / 2, h / 2], r, { grain: 1, ...o });
  b.pop(); return b;
}

/**
 * General surface of revolution about Y with optional radial modulation.
 * prof: [[r,y],...] bottom->top. mod(a, y, i) -> radius multiplier. Smooth normals from the grid.
 */
export function revolve(b, prof, { seg = 24, mod = null, at = [0, 0, 0], onV = null, uvSwap = false, flat = false, a0 = 0, a1 = TAU, sx = 1, sz = 1 } = {}) {
  const n = prof.length, P = [], acc = [0];
  for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  const maxR = Math.max(...prof.map((p) => p[0]), 0.005);
  for (let i = 0; i < n; i++) for (let j = 0; j <= seg; j++) {
    const a = a0 + ((a1 - a0) * j) / seg; let r = prof[i][0], y = prof[i][1];
    if (mod) { const m = mod(a, y, i / (n - 1), r); if (Array.isArray(m)) { r *= m[0]; y += m[1]; } else r *= m; }
    P.push([at[0] + Math.cos(a) * r * sx, at[1] + y, at[2] - Math.sin(a) * r * sz]);
  }
  const W = seg + 1, base = b.vcount, closed = Math.abs(a1 - a0 - TAU) < 1e-4;
  for (let i = 0; i < n; i++) for (let j = 0; j <= seg; j++) {
    const jl = j > 0 ? j - 1 : closed ? seg - 1 : 0, jr = j < seg ? j + 1 : closed ? 1 : seg;
    const ii = Math.min(n - 1, Math.max(0, i));
    let du = v3.sub(P[ii * W + jr], P[ii * W + jl]);
    if (v3.len(du) < 1e-9) { const k = i === 0 ? 1 : i - 1; du = v3.sub(P[k * W + jr], P[k * W + jl]); }
    const dv = v3.sub(P[Math.min(n - 1, i + 1) * W + j], P[Math.max(0, i - 1) * W + j]);
    let nr = v3.cross(du, dv); nr = v3.len(nr) < 1e-14 ? [0, i === 0 ? -1 : 1, 0] : v3.norm(nr);
    const p = P[i * W + j];
    if (onV) onV(b, (j / seg), i / (n - 1), p, a0 + ((a1 - a0) * j) / seg);
    const u = (j / seg) * maxR * (a1 - a0), v = acc[i];
    b.vertex(p[0], p[1], p[2], nr[0], nr[1], nr[2], uvSwap ? v : u, uvSwap ? u : v);
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * W + j; b.quadIdx(a, a + 1, a + W + 1, a + W); }
  return b;
}

/** Lathe with crisp creases, using the engine lathe but keeping our pen. */
export function turned(b, prof, o = {}) { return b.lathe(prof, { seg: 20, ...o }); }

/** Sweep an elliptical / custom section along a path. sec(t) -> r | [rx, ry]. */
export function sweep(b, path, sec, { seg = 10, up = null, caps = true, onV = null, shape = null, closed = false } = {}) {
  const n = path.length, base = b.vcount;
  const S = typeof sec === 'function' ? sec : () => sec;
  let T = v3.norm(v3.sub(path[1], path[0]));
  let N = up ? v3.norm(v3.mad(up, T, -v3.dot(up, T))) : v3.norm(v3.cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  if (!up) N = v3.norm(v3.cross(N, T)); // N ~ up-ish
  let acc = 0; const total = path.reduce((s, p, i) => (i ? s + v3.dist(p, path[i - 1]) : 0), 0) || 1;
  const frames = [];
  for (let i = 0; i < n; i++) {
    if (i) acc += v3.dist(path[i], path[i - 1]);
    const pa = closed ? path[(i - 1 + n - 1) % (n - 1)] : path[Math.max(0, i - 1)], pb = closed ? path[(i + 1) % (n - 1)] : path[Math.min(n - 1, i + 1)];
    T = v3.norm(v3.sub(pb, pa));
    if (up) N = v3.norm(v3.mad(up, T, -v3.dot(up, T))); else N = v3.norm(v3.mad(N, T, -v3.dot(N, T)));
    const B = v3.cross(T, N), t = acc / total; let r = S(t, i); const rx = Array.isArray(r) ? r[0] : r, ry = Array.isArray(r) ? r[1] : r;
    frames.push([T, N, B, rx, ry]);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU; let c = Math.cos(a), s = Math.sin(a), m = 1;
      if (shape) m = shape(a, t);
      // c along B (x), s along N (y)
      const ox = c * rx * m, oy = s * ry * m;
      let nx = c / Math.max(rx, 1e-6), ny = s / Math.max(ry, 1e-6); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const p = [path[i][0] + B[0] * ox + N[0] * oy, path[i][1] + B[1] * ox + N[1] * oy, path[i][2] + B[2] * ox + N[2] * oy];
      if (onV) onV(b, t, j / seg, p);
      b.vertex(p[0], p[1], p[2], B[0] * nx + N[0] * ny, B[1] * nx + N[1] * ny, B[2] * nx + N[2] * ny, (j / seg) * (rx + ry) * 3.14, acc);
    }
  }
  // winding: going around from B toward N. cross(B, N) = cross(cross(T,N), N) = -T?  B = T x N ; B x N = (T x N) x N = -T.
  // quad (a, a+1, a+W+1): e1 = dAngle (B->N ... at a=0 moving toward N), e2 = T. cross(N, T) = -B  => inward. So reverse.
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j; b.quadIdx(a, a + seg + 1, a + seg + 2, a + 1); }
  if (caps && !closed) for (const [i, sg] of [[0, -1], [n - 1, 1]]) {
    const [T, N, B, rx, ry] = frames[i]; if (rx < 1e-5) continue;
    const c0 = b.vertex(path[i][0], path[i][1], path[i][2], T[0] * sg, T[1] * sg, T[2] * sg, 0, 0);
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * TAU, c = Math.cos(a) * rx, s = Math.sin(a) * ry; b.vertex(path[i][0] + B[0] * c + N[0] * s, path[i][1] + B[1] * c + N[1] * s, path[i][2] + B[2] * c + N[2] * s, T[0] * sg, T[1] * sg, T[2] * sg, c, s); }
    for (let j = 0; j < seg; j++) sg > 0 ? b.tri(c0, c0 + 2 + j, c0 + 1 + j) : b.tri(c0, c0 + 1 + j, c0 + 2 + j);
  }
  return b;
}

export function torus(b, c, R, r, { seg = 24, sides = 8, axis = 'y', a0 = 0, a1 = TAU } = {}) {
  const pts = [], full = Math.abs(a1 - a0 - TAU) < 1e-4;
  for (let i = 0; i <= seg; i++) { const a = a0 + ((a1 - a0) * i) / seg, x = Math.cos(a) * R, y = Math.sin(a) * R; pts.push(axis === 'y' ? [c[0] + x, c[1], c[2] + y] : axis === 'x' ? [c[0], c[1] + x, c[2] + y] : [c[0] + x, c[1] + y, c[2]]); }
  return sweep(b, pts, r, { seg: sides, up: axis === 'y' ? [0, 1, 0] : axis === 'x' ? [1, 0, 0] : [0, 0, 1], closed: full, caps: !full });
}

export function ellipsoid(b, c, r, seg = 16, rings = 10, o = {}) {
  const prof = []; for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + (Math.PI * i) / rings; prof.push([Math.max(1e-4, Math.cos(a)) * r[0], Math.sin(a) * r[1]]); }
  return revolve(b, prof, { seg, at: c, sz: r[2] / r[0], ...o });
}

/** Smooth a profile [[r,y]..] with Catmull-Rom. */
export function smoothProf(ctrl, n = 24) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const f = (i / n) * (ctrl.length - 1), k = Math.min(ctrl.length - 2, Math.floor(f)), u = f - k;
    const p0 = ctrl[Math.max(0, k - 1)], p1 = ctrl[k], p2 = ctrl[k + 1], p3 = ctrl[Math.min(ctrl.length - 1, k + 2)];
    out.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (-p0[d] + p2[d]) * u + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * u * u + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * u * u * u)).map((v, d) => (d === 0 ? Math.max(0, v) : v)));
  }
  return out;
}

// ------------------------------------------------------------------ shader
// Vertex: user.x = kind, user.y = part parameter. extra = (ao, tintMask, wear, cavity)
// Instance: color.rgb = tint applied where extra.y=1 ; color.a unused-> packed? 
// instParams: x = enchant glow (0..), y = articulation (book open / flutter), z = emissive level (lit), w = glow hue + 10*interior
const PROP_CODE = /* wgsl */`
fn mgpHue(h: f32) -> vec3f {
  // 0 gold, 1 silver, 2 ember, 3 verdigris
  let k = fract(h / 10.0) * 10.0;
  if (k < 1.0) { return mix(vec3f(1.0, 0.62, 0.25), vec3f(0.65, 0.8, 1.0), k); }
  if (k < 2.0) { return mix(vec3f(0.65, 0.8, 1.0), vec3f(1.0, 0.35, 0.08), k - 1.0); }
  return mix(vec3f(1.0, 0.35, 0.08), vec3f(0.5, 0.9, 0.7), saturate1(k - 2.0));
}
fn mgpGain() -> f32 { return 0.7 * pow(1.0 / clamp(world.world.y, 0.05, 40.0), 0.85); }
`;
const PROP_VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let inst = instances[(*v).instIndex];
  let tint = inst.color.rgb;
  let raw = (*v).color.rgb / max(tint, vec3f(0.004));
  (*v).color = vec4f(mix(raw, raw * tint, (*v).extra.y), 1.0);
  let prm = (*v).instParams;
  let part = (*v).user.y;
  // articulation for books: part encodes hinge weight. 0 static. 
  // Book local frame: spine along Z at x = -0.08, covers in XZ, thickness along Y.
  // part in (0,1]: leaf parameter s (0 bottom cover .. 1 top cover). part 2..3: same but rigid cover.
  if (part > 0.001 && part < 3.5 && prm.y > 0.001) {
    var lp = (*v).localPos; var ln = (*v).localNormal;
    let rigid = part > 1.5; let s = select(part, part - 2.0, rigid);
    let open = prm.y;
    let t = world.time.x + dot((*v).origin, vec3f(1.3, 2.1, 0.7));
    let hinge = vec2f(-0.085, 0.0);
    var rel = lp.xy - hinge;
    let d = max(rel.x, 0.0);
    let side = s * 2.0 - 1.0; // -1..1
    let flap = sin(t * 9.0) * 0.35;
    var ang = side * (open * (1.25 + flap)) ;
    // close the gap: when open the block thickness collapses toward the spine
    if (!rigid) {
      let ph = t * 16.0 + s * 23.0;
      ang = side * open * (1.15 + flap) * 0.92 + sin(ph) * 0.22 * open * (1.0 - abs(side) * 0.6);
      ang += sin(d * 22.0 - t * 20.0 + s * 10.0) * 0.25 * open * smoothstep(0.0, 0.16, d);
    }
    rel.y *= mix(1.0, 0.25, saturate1(open) * smoothstep(0.0, 0.05, d) * select(1.0, 0.0, rigid));
    if (rigid) { rel.y -= side * 0.018 * saturate1(open); }
    let c = cos(ang); let sn = sin(ang);
    lp = vec3f(hinge.x + rel.x * c - rel.y * sn, hinge.y + rel.x * sn + rel.y * c, lp.z);
    ln = vec3f(ln.x * c - ln.y * sn, ln.x * sn + ln.y * c, ln.z);
    let M = (*v).model;
    (*v).worldPos = (M * vec4f(lp, 1.0)).xyz;
    (*v).worldNormal = normalize((M * vec4f(ln, 0.0)).xyz);
  }
  // letter wings: part 4..5 => flex about local Z
  if (part > 3.9 && part < 5.1) {
    var lp = (*v).localPos; let w = part - 4.0;
    let t = world.time.x * 11.0;
    lp.y += sin(t - abs(lp.x) * 18.0) * 0.018 * w * prm.y + abs(lp.x) * 0.12 * w * prm.y;
    (*v).worldPos = ((*v).model * vec4f(lp, 1.0)).xyz;
  }
}`;
const PROP_SURF = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let kind = i32(si.user.x + 0.5);
  var col = si.color.rgb;
  let uv = si.uv; let lp = si.localPos;
  let wear = si.extra.z; let cav = si.extra.w;
  let prm = si.instParams;
  var rough = 0.6; var metal = 0.0; var g = vec2f(0.0); var emis = vec3f(0.0);
  let fine = detailFade(si, 0.004); let mid = detailFade(si, 0.02);
  let n0 = tnoise(uv * 1.3 + lp.zx * 0.7);
  let n1 = tnoise(uv * 6.0 + 0.31);
  switch (kind) {
    case 0: { // wood, grain along v
      let warp = tnoise(vec2f(uv.x * 2.0, uv.y * 0.4)).r;
      let gr = tnoise(vec2f(uv.x * 9.0 + warp * 1.5, uv.y * 0.35)).g;
      let rings = 0.5 + 0.5 * sin((uv.x * 160.0 + warp * 30.0 + gr * 6.0));
      let pores = tnoise(vec2f(uv.x * 40.0, uv.y * 3.0)).a;
      let k = mix(0.5, gr * 0.6 + rings * 0.4, mid);
      col *= 0.62 + 0.7 * k;
      col *= mix(1.0, 0.85 + 0.3 * pores, fine);
      col = mix(col, col * 1.5 + vec3f(0.03, 0.025, 0.02), wear * (0.4 + 0.6 * n0.r));
      rough = mix(0.72, 0.5, k) - wear * 0.15 + si.mat.params.x;
      g = vec2f((k - 0.5) * 0.5, (pores - 0.5) * 0.1) * mid;
      if (si.mat.params.y > 0.0) { rough = si.mat.params.y + (k - 0.5) * 0.15; }
    }
    case 1, 12: { // metal / gilt
      let tar = smoothstep(0.35, 0.75, n0.g * 0.7 + n1.r * 0.5);
      let hammer = tnoise(uv * 3.0 + lp.xy).rg - 0.5;
      metal = 1.0 - tar * 0.5 * (1.0 - wear);
      col = mix(col, col * vec3f(0.45, 0.38, 0.3), tar * 0.7 * (1.0 - wear));
      col *= 1.0 + wear * 0.3;
      rough = 0.32 + tar * 0.3 + (n1.a - 0.5) * 0.15 - wear * 0.1;
      if (kind == 12) { rough = 0.3 + n1.r * 0.2; metal = 1.0; }
      g = hammer * 0.25 * mid;
    }
    case 2: { // glazed ceramic: glaze thins on edges, pooled in cavities, throwing rings
      let thr = sin(lp.y * 420.0 + n0.r * 4.0) * 0.5 + 0.5;
      col *= 0.8 + 0.35 * n0.r + 0.08 * thr * mid;
      col = mix(col, col * 1.6 + 0.04, wear * 0.6);
      let spk = step(0.93, n1.a) * fine; col *= 1.0 - spk * 0.4;
      rough = 0.16 + n0.g * 0.15;
      g = (n1.rg - 0.5) * 0.06 + vec2f(0, (thr - 0.5) * 0.08 * mid);
      (*s).specular = 0.6;
    }
    case 3: { // leather
      let cell = tnoise(uv * 5.0 + lp.zy * 2.0);
      let pebble = smoothstep(0.2, 0.7, cell.b);
      col *= 0.7 + 0.45 * n0.r + 0.15 * (cell.a - 0.5) * fine;
      col = mix(col, col * 1.8 + vec3f(0.04, 0.03, 0.02), wear * smoothstep(0.3, 0.7, n0.g + 0.2));
      rough = 0.55 - wear * 0.15 + (cell.g - 0.5) * 0.25;
      g = (cell.rg - 0.5) * 0.5 * mid + (vec2f(pebble) - 0.5) * 0.2 * fine;
    }
    case 4: { // paper; user.y>0 pages. lines across
      col *= 0.85 + 0.2 * n0.r;
      let edgeLines = 0.5 + 0.5 * sin(lp.y * 2600.0 + n1.r * 3.0);
      col *= mix(1.0, 0.8 + 0.25 * edgeLines, detailFade(si, 0.0024));
      if (si.user.y > 0.001 && si.user.y < 1.5) {
        // ink lines on leaves
        let q = vec2f(lp.x + 0.08, lp.z + 0.11);
        let inside = step(0.02, q.x) * step(q.x, 0.145) * step(0.02, q.y) * step(q.y, 0.2);
        let row = floor(q.y * 110.0); let ln = step(0.55, fract(q.y * 110.0));
        let words = step(0.42, tnoise(vec2f(q.x * 9.0, row * 0.137)).a);
        col *= 1.0 - inside * ln * words * 0.6 * detailFade(si, 0.006);
      }
      rough = 0.85; (*s).translucency = 0.35;
      if (si.user.y > 3.9) { // the flying letter glows from within
        let e2 = max(abs(lp.x) / 0.11, abs(lp.z) / 0.075);
        emis += col * vec3f(1.0, 0.72, 0.42) * prm.z * (0.9 + 1.6 * smoothstep(0.75, 1.0, e2));
        (*s).translucency = 0.1;
      }
    }
    case 5: { // wax
      rough = 0.38; (*s).translucency = 0.6;
      col *= 0.92 + 0.1 * n0.r;
      let lit = prm.z;
      emis += vec3f(1.0, 0.5, 0.18) * lit * smoothstep(0.75, 1.0, cav) * 0.5;
    }
    case 6: { // stone
      let r3 = tnoise3(lp * 1.7); let r4 = tnoise3(lp * 7.0);
      col *= 0.65 + 0.6 * r3.r + 0.25 * (r4.g - 0.5) * mid;
      col = mix(col, col * 1.35, wear * 0.5);
      rough = 0.85; g = (r4.rg - 0.5) * 0.9 * mid + (r3.rg - 0.5) * 0.5;
      let moss = smoothstep(0.55, 0.7, r3.g + si.normal.y * 0.15) * (1.0 - step(9.5, prm.w));
      col = mix(col, vec3f(0.06, 0.07, 0.035), moss * 0.35 * si.mat.params.z);
    }
    case 7: { // cloth
      let wv = sin(uv.x * 2400.0) * sin(uv.y * 2400.0);
      col *= 0.8 + 0.35 * n0.r + 0.08 * wv * detailFade(si, 0.003);
      rough = 0.92; (*s).sheen = 0.5; (*s).specular = 0.3;
      g = (n1.rg - 0.5) * 0.4;
    }
    case 8: { emis = col * prm.z * 6.0; col *= 0.2; rough = 0.4; }
    case 9: { // rope / wicker
      let tw = 0.5 + 0.5 * sin((uv.x + uv.y) * 500.0);
      col *= 0.6 + 0.6 * mix(0.5, tw, mid) ; rough = 0.95; g = vec2f(tw - 0.5) * 0.6 * mid;
    }
    case 10: { // terracotta / unglazed
      col *= 0.75 + 0.45 * n0.r + 0.2 * (n1.a - 0.5) * fine;
      col = mix(col, vec3f(dot(col, vec3f(0.33))) * 1.3, smoothstep(0.55, 0.8, n0.g) * 0.35);
      rough = 0.88; g = (n1.rg - 0.5) * 0.35 * mid;
    }
    case 11: { // inlay that lights up with enchantment
      metal = 1.0; rough = 0.28;
      let fl = 0.6 + 0.4 * sin(lp.z * 90.0 - world.time.x * 8.0 + lp.y * 60.0);
      emis += mgpHue(prm.w) * prm.x * fl * 1.2;
    }
    default: { rough = 0.08; (*s).specular = 0.8; emis += vec3f(1.0, 0.55, 0.2) * prm.z * 1.5; }
  }
  if (kind != 5) { col *= 1.0 - cav * 0.6; }
  (*s).albedo = col; (*s).roughness = clamp(rough, 0.05, 1.0); (*s).metallic = metal;
  (*s).normal = perturbNormal(si, g);
  (*s).ao = si.extra.x * (1.0 - select(cav, 0.0, kind == 5) * 0.5);
  let interior = max(step(9.5, prm.w), select(0.0, world.camInterior.w, si.mat.params.w > 0.5));
  (*s).interior = interior;
  if (interior > 0.5 || si.mat.params.w > 0.5) { (*s).snowMask = 0.0; (*s).wetMask = select(0.0, 0.5, si.mat.params.w > 0.5 && interior < 0.5); }
  // enchantment sheen
  if (prm.x > 0.001 && kind != 11 && si.mat.params.w < 0.5) {
    let fr = pow(1.0 - saturate1(dot(si.normal, si.V)), 3.0);
    let flow = tnoise3(lp * 1.3 + vec3f(0, -world.time.x * 0.25, 0)).r;
    let veins = pow(saturate1(1.0 - abs(flow - 0.5) * 9.0), 3.0);
    emis += mgpHue(prm.w) * prm.x * (fr * 0.45 + veins * 0.10 + 0.015);
  }
  (*s).emissive = emis * mgpGain();
}`;

export async function createPropShader(ctx) {
  const sh = await ctx.renderer.createShader({ name: 'magic_props', code: PROP_CODE, vertex: PROP_VERT, surface: PROP_SURF });
  const M = ctx.materials;
  M.register('magic_prop', { color: [1, 1, 1], roughness: 0.6, shader: sh, params: [0, 0, 1, 0], snow: 0.6 });
  M.register('magic_prop2s', { color: [1, 1, 1], roughness: 0.6, shader: sh, params: [0, 0, 0, 0], doubleSided: true, snow: 0.3 });
  M.register('magic_wand', { color: [1, 1, 1], roughness: 0.4, shader: sh, params: [0, 0.36, 0, 1], snow: 0, wet: 0.3 });
  return sh;
}

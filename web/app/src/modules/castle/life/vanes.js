// Copper weathervanes: a fixed compass cross and a rotating silhouette that hunts about the wind.
import { triangulate, area2 } from '../core/geo.js';
import { list, num, clamp, seedOf, rawGeo, chan, regMat, LIFE_WGSL, TAU } from './util.js';

const KINDS = { arrow: 0, cockerel: 1, rooster: 1, cock: 1, dragon: 2, owl: 3 };

const CODE = LIFE_WGSL + /* wgsl */`
// damped hunting: bursts of oscillation that die away, over a slow wander
fn castleLife_hunt(t: f32, seed: f32) -> f32 {
  let per = 7.0 + seed * 5.0;
  let x = t / per + seed * 10.0;
  let i = floor(x); let fr = (x - i) * per;
  let r = castleLife_h(i - 256.0 * floor(i / 256.0) + seed * 17.0) - 0.5;
  let kick = r * 2.0 * exp(-fr * 0.9) * sin(fr * 3.4) * smoothstep(0.0, 0.25, fr);
  let wander = sin(t * 0.21 + seed * 40.0) * 0.6 + sin(t * 0.53 + seed * 13.0) * 0.4;
  let tremble = sin(t * 5.3 + seed * 70.0) * sin(t * 1.7 + seed * 9.0) * 0.12;
  return kick * 1.6 + wander * 0.7 + tremble;
}`;

const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams; // x first pulled vertex (in vec4 units), y seed, z scale, w pulled vertex count
  var ch = (*v).color;      // r gilt, g wear, b cavity
  var lp = (*v).localPos;
  let o = (*v).origin;
  (*v).localPos = lp + vec3f(ip.y * 31.0, ip.y * 17.0, 0.0);
  if ((*v).user.x < -0.5) { (*v).extra = vec4f(1.0 - ch.b * 0.5, 0.0, 0.0, 0.0); return; }
  // rotating head: vertices are fetched per kind so all four designs share one draw
  let vi = (*v).user.x;
  if (vi >= ip.w) { (*v).worldPos = o; (*v).extra = vec4f(1.0, 0.0, 0.0, 0.0); return; }
  let bi = u32(ip.x) + u32(vi) * 2u + u32((*v).user.y);
  let A = bones[bi]; let B = bones[bi + 1u];
  if (A.w < 0.0) { (*v).worldPos = o; (*v).extra = vec4f(1.0, 0.0, 0.0, 0.0); return; }
  let pk = u32(A.w);
  ch = vec4f(f32(pk & 255u), f32((pk >> 8u) & 255u), f32((pk >> 16u) & 255u), 255.0) / 255.0;
  (*v).color = ch;
  (*v).extra = vec4f(1.0 - ch.b * 0.5, 0.0, 0.0, 0.0);
  (*v).localPos = A.xyz + vec3f(ip.y * 31.0, ip.y * 17.0, 0.0);
  let w = castleLife_wind(o + vec3f(0.0, 2.0 * ip.z, 0.0));
  let ws = length(w);
  let d = castleLife_dir(w);
  // the head points into the wind
  var a = atan2(-d.y, -d.x);
  let t = world.time.x;
  let hold = smoothstep(0.2, 2.5, ws);
  let rest = (ip.y - 0.5) * 1.6 * (1.0 - hold);
  a += rest + castleLife_hunt(t, ip.y) * (0.10 + 0.16 * world.wind.w) * (0.4 + 0.6 * hold);
  let c = cos(a); let s = sin(a);
  (*v).worldPos = o + castleLife_rotY(A.xyz * ip.z, c, s);
  (*v).worldNormal = castleLife_rotY(B.xyz, c, s);
}`;

const SURF = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let q = si.localPos;
  let gilt = si.color.r; let wear = si.color.g; let cav = si.color.b;
  let age = si.instParams.y;
  let lod = max(0.0, log2(si.footprint * 1500.0));
  let uv = vec2f(q.x + q.z * 0.7, q.y + q.z * 0.3);
  let n1 = c_det(uv * 0.6, 0, lod);
  let n2 = c_det(uv * vec2f(0.6, 0.3), 2, lod);
  let n3 = c_det(uv * 1.3, 1, lod + 1.0);
  // verdigris gathers in hollows and runs downward; rubbed edges stay bright
  let pv = n1.r * 0.9 + n2.r * 0.3 + (n2.b - 0.5) * 0.7 + cav * 0.45 - wear * 0.4 + (age - 0.5) * 0.25 + 0.1;
  let patina = smoothstep(0.52, 0.9, pv) * 0.9 * (1.0 - gilt * 0.8);
  let copper = mix(vec3f(0.50, 0.25, 0.13), vec3f(0.27, 0.14, 0.08), smoothstep(0.3, 0.7, n1.g));
  let gold = mix(vec3f(0.72, 0.50, 0.22), vec3f(0.52, 0.36, 0.16), smoothstep(0.4, 0.7, n1.g));
  var metalC = mix(copper, gold, gilt);
  metalC = mix(metalC, mix(vec3f(0.72, 0.40, 0.22), vec3f(0.9, 0.68, 0.34), gilt), wear * 0.5);
  let verd = mix(vec3f(0.08, 0.17, 0.14), vec3f(0.14, 0.26, 0.21), saturate1(n1.g * 0.7 + n3.b * 0.4));
  (*s).albedo = mix(metalC, verd, patina);
  (*s).metallic = mix(0.8, 0.05, patina);
  (*s).roughness = clamp(mix(mix(0.42, 0.36, gilt), 0.75, patina) + (n3.b - 0.5) * 0.15 - wear * 0.08, 0.15, 1.0);
  let T = si.tangent.xyz; let B = cross(si.normal, T);
  let k = (1.0 - gilt * 0.6) * saturate1(1.5 - si.footprint * 60.0);
  (*s).normal = normalize(si.normal + (T * (n3.x - 0.5) + B * (n3.y - 0.5)) * 0.9 * k);
  (*s).alpha = 1.0;
}`;

// ------------------------------------------------------------------ modelling helpers
/** Catmull-Rom smoothing of a closed outline. Points with a third element stay sharp. */
function smooth(pts, sub = 3) {
  if (sub <= 1) return pts.map((p) => [p[0], p[1]]);
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    out.push([p1[0], p1[1]]);
    const m1 = p1[2] ? [0, 0] : [(p2[0] - p0[0]) * 0.5, (p2[1] - p0[1]) * 0.5];
    const m2 = p2[2] ? [0, 0] : [(p3[0] - p1[0]) * 0.5, (p3[1] - p1[1]) * 0.5];
    if (p1[2] && p2[2]) continue;
    for (let k = 1; k < sub; k++) {
      const t = k / sub, t2 = t * t, t3 = t2 * t;
      const a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, d = t3 - t2;
      out.push([a * p1[0] + b * m1[0] + c * p2[0] + d * m2[0], a * p1[1] + b * m1[1] + c * p2[1] + d * m2[1]]);
    }
  }
  return out;
}
const pen = (g, gilt = 0, wear = 0.2, cav = 0) => chan(g, gilt, wear, cav, 1);

/** Extruded plate in XY centred on z, with a chamfered rim. */
function plate(g, pts, th, z = 0, o = {}) {
  let P = area2(pts) < 0 ? pts.slice().reverse() : pts.slice();
  P = P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-4; });
  const gilt = o.gilt || 0, n = P.length, T = triangulate(P);
  const lod = g.lod;
  const bev = lod === 0 ? Math.min(th * 0.5, o.bev ?? 0.012) : 0;
  // inset outline
  const N = P.map((p, i) => {
    const a = P[(i + n - 1) % n], b = P[(i + 1) % n];
    let ax = p[0] - a[0], ay = p[1] - a[1], bx = b[0] - p[0], by = b[1] - p[1];
    const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1; ax /= la; ay /= la; bx /= lb; by /= lb;
    let nx = ay + by, ny = -ax - bx; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    const k = Math.min(1.8, 1 / Math.max(0.5, nx * ay - ny * ax));
    return [nx, ny, k * Math.min(1, Math.min(la, lb) / (bev * 3 + 1e-6) + 0.3)];
  });
  const I = bev ? P.map((p, i) => [p[0] - N[i][0] * bev * N[i][2], p[1] - N[i][1] * bev * N[i][2]]) : P;
  const hz = th / 2;
  for (const s of [1, -1]) {
    pen(g, gilt, o.wear ?? 0.15, o.cav ?? 0.1);
    const b = g.nv;
    for (const p of I) g.v(p[0], p[1], z + s * hz, 0, 0, s);
    for (let i = 0; i < T.length; i += 3) {
      const A = I[T[i]], B = I[T[i + 1]], C = I[T[i + 2]];
      const ccw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
      if (ccw === s > 0) g.tri(b + T[i], b + T[i + 1], b + T[i + 2]); else g.tri(b + T[i], b + T[i + 2], b + T[i + 1]);
    }
    if (bev) {
      pen(g, gilt, 0.9, 0);
      const c = g.nv;
      for (let i = 0; i < n; i++) {
        const nx = N[i][0] * 0.7, ny = N[i][1] * 0.7, nz = s * 0.7;
        g.v(P[i][0], P[i][1], z + s * (hz - bev), nx, ny, nz); g.v(I[i][0], I[i][1], z + s * hz, nx, ny, nz);
      }
      for (let i = 0; i < n; i++) { const a = c + i * 2, d = c + ((i + 1) % n) * 2; if (s > 0) g.qi(a, d, d + 1, a + 1); else g.qi(a, a + 1, d + 1, d); }
    }
  }
  if (lod < 2) {
    pen(g, gilt, 0.8, 0);
    const c = g.nv, e = hz - bev;
    for (let i = 0; i < n; i++) { g.v(P[i][0], P[i][1], z - e, N[i][0], N[i][1], 0); g.v(P[i][0], P[i][1], z + e, N[i][0], N[i][1], 0); }
    for (let i = 0; i < n; i++) { const a = c + i * 2, d = c + ((i + 1) % n) * 2; g.qi(a, d, d + 1, a + 1); }
  }
}

/** Flattened ellipsoid for repoussé volume. rot about z. */
function boss(g, x, y, rx, ry, rz, rot = 0, o = {}) {
  if (g.lod > 1 && Math.max(rx, ry) < 0.15) return;
  if (g.lod > 0 && Math.max(rx, ry) < 0.06) return;
  pen(g, o.gilt || 0, o.wear ?? 0.35, o.cav ?? 0);
  const seg = g.lod ? 6 : (o.seg || 10);
  g.push().move(x, y, o.z || 0).rotZ(rot).rotX(Math.PI / 2).scale(rx, rz * 0.42, ry);
  g.ball(0, 0, 0, 1, seg);
  g.pop();
}
/** Appliqué standing proud of both faces. */
function both(g, pts, z, th, o) { if (g.lod > 1) return; plate(g, pts, z * 2 + th, 0, o); }
/** Tapered stroke as an outline. */
function stroke(path, w0, w1, sub = 3) {
  let C = path;
  if (sub > 1 && path.length > 2) {
    C = [];
    for (let i = 0; i < path.length - 1; i++) {
      const p0 = path[Math.max(0, i - 1)], p1 = path[i], p2 = path[i + 1], p3 = path[Math.min(path.length - 1, i + 2)];
      for (let k = 0; k < sub; k++) {
        const t = k / sub, t2 = t * t, t3 = t2 * t;
        C.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    C.push(path[path.length - 1]);
  }
  const L = [], R = [], n = C.length;
  for (let i = 0; i < n; i++) {
    const a = C[Math.max(0, i - 1)], b = C[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const t = i / (n - 1), w = (typeof w0 === 'function' ? w0(t) : w0 + (w1 - w0) * t) / 2;
    L.push([C[i][0] - dy * w, C[i][1] + dx * w]); R.push([C[i][0] + dy * w, C[i][1] - dx * w]);
  }
  return L.concat(R.reverse());
}
const bar = (g, path, w0, w1, th, o = {}) => plate(g, stroke(path, w0, w1, g.lod ? 1 : 3), th, o.z || 0, { bev: 0.006, ...o });
const disc = (x, y, r, n = 12) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * TAU) * r, y + Math.sin((i / n) * TAU) * r]);

// ------------------------------------------------------------------ heads (face +X, arrow axis at y=0)
function arrow(g, len = 1, y = 0, o = {}) {
  const S = g.lod ? 1 : 2, x0 = -0.85 * len, x1 = 0.8 * len;
  pen(g, 0, 0.4, 0);
  g.push().move(0, y, 0).rotZ(-Math.PI / 2); g.cyl(0, x0, 0, 0.022, 0.022, x1 - x0, g.lod ? 4 : 8, { top: false }); g.pop();
  // barbed head
  plate(g, smooth([[x1 + 0.32, y, 1], [x1 + 0.08, y + 0.07], [x1 - 0.1, y + 0.17, 1], [x1 - 0.03, y + 0.04], [x1 - 0.08, y, 1], [x1 - 0.03, y - 0.04], [x1 - 0.1, y - 0.17, 1], [x1 + 0.08, y - 0.07]], S), 0.03, 0, { gilt: 1 });
  if (o.tail === false) return;
  const th = o.tailH || 0.24, tl = o.tailL || 0.5;
  const tail = [[x0 + tl + 0.04, y + 0.02, 1], [x0 + tl - 0.1, y + th * 0.62], [x0 + tl * 0.4, y + th * 0.9], [x0 - 0.14, y + th * 1.05, 1], [x0 - 0.03, y + th * 0.45], [x0 + 0.08, y, 1], [x0 - 0.03, y - th * 0.45], [x0 - 0.14, y - th * 1.05, 1], [x0 + tl * 0.4, y - th * 0.9], [x0 + tl - 0.1, y - th * 0.62], [x0 + tl + 0.04, y - 0.02, 1]];
  plate(g, smooth(tail, g.lod ? 1 : 3), 0.025, 0, { gilt: o.gilt ?? 0 });
  if (g.lod === 0) {
    for (let i = 0; i < 4; i++) { const x = x0 + 0.1 + i * (tl - 0.24) / 4; for (const s of [1, -1]) bar(g, [[x + 0.1, y], [x - 0.03, y + s * th * (0.88 - i * 0.07)]], 0.018, 0.01, 0.04, { gilt: 1 }); }
    boss(g, x0 + tl + 0.04, y, 0.04, 0.04, 0.04, 0, { gilt: 1, seg: 8 });
    boss(g, x1 - 0.12, y, 0.035, 0.035, 0.035, 0, { gilt: 1, seg: 8 });
  }
}

function headArrow(g) {
  const S = g.lod ? 1 : 3;
  arrow(g, 1.15, 0, { tailH: 0.3, tailL: 0.62 });
  // pierced-looking scrollwork and a crescent with star above the pivot
  if (g.lod < 2) for (const s of [1, -1]) {
    const sp = []; for (let i = 0; i <= 9; i++) { const t = i / 9, a = -Math.PI / 2 + t * 5.2, r = 0.16 * (1 - t * 0.7); sp.push([0.28 + Math.cos(a) * r, s * (0.17 + Math.sin(a) * r)]); }
    bar(g, [[0.02, 0], ...sp], 0.035, 0.018, 0.025);
    const sq = []; for (let i = 0; i <= 8; i++) { const t = i / 8, a = -Math.PI / 2 - t * 5, r = 0.12 * (1 - t * 0.7); sq.push([-0.2 + Math.cos(a) * r, s * (0.13 + Math.sin(a) * r)]); }
    bar(g, [[-0.02, 0], ...sq], 0.03, 0.016, 0.025);
  }
  // crescent moon and star
  bar(g, [[0, 0], [0, 0.42]], 0.04, 0.03, 0.03);
  const cr = []; const n = g.lod ? 6 : 12;
  for (let i = 0; i <= n; i++) { const a = Math.PI * (0.95 + (i / n) * 1.1); cr.push([Math.cos(a) * 0.26, 0.66 + Math.sin(a) * 0.26]); }
  for (let i = n - 1; i > 0; i--) { const a = Math.PI * (0.95 + (i / n) * 1.1); cr.push([Math.cos(a) * 0.23, 0.72 + Math.sin(a) * 0.2]); }
  plate(g, cr, 0.03, 0, { gilt: 1 });
  const st = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? 0.05 : i % 4 ? 0.1 : 0.16; st.push([Math.cos(a) * r, 0.74 + Math.sin(a) * r]); }
  plate(g, st, 0.03, 0, { gilt: 1, bev: 0.004 });
  void S;
}

function legs(g, xs, top, gilt = 0) { for (const x of xs) bar(g, [[x, 0], [x + 0.02, top * 0.5], [x - 0.01, top]], 0.045, 0.06, 0.035, { gilt }); }

function headCockerel(g) {
  const S = g.lod === 0 ? 3 : g.lod === 1 ? 2 : 1;
  arrow(g, 1, 0, { tailH: 0.13, tailL: 0.36 });
  legs(g, [-0.06, 0.08], 0.3);
  g.push().move(0, 0.22, 0);
  // tail plumes
  const plumes = [[[-0.2, 0.3], [-0.42, 0.72], [-0.72, 0.78], [-0.86, 0.5]], [[-0.22, 0.26], [-0.5, 0.58], [-0.78, 0.52], [-0.84, 0.22]], [[-0.22, 0.22], [-0.48, 0.4], [-0.68, 0.28], [-0.7, 0.05]], [[-0.16, 0.34], [-0.3, 0.78], [-0.52, 0.95], [-0.7, 0.9]]];
  plumes.forEach((p, i) => { if (g.lod > 1 && i === 3) return; plate(g, stroke(p, (t) => 0.03 + 0.15 * Math.sin(Math.PI * Math.min(1, t * 0.85 + 0.12)) * (1 - t * 0.5), 0, g.lod ? 2 : 4), 0.03 + i * 0.008, 0, { gilt: i === 3 ? 1 : 0, cav: 0.15 * (i % 2) }); });
  // body, breast, neck, head
  plate(g, smooth([[-0.34, 0.3], [-0.2, 0.1], [0.05, 0.04], [0.28, 0.12], [0.4, 0.3], [0.38, 0.48], [0.36, 0.62], [0.42, 0.72], [0.36, 0.82], [0.24, 0.8], [0.16, 0.66], [0.1, 0.5], [-0.08, 0.42], [-0.26, 0.44]], S), 0.07);
  boss(g, 0.06, 0.25, 0.3, 0.19, 0.1, 0.15);
  
  boss(g, 0.26, 0.6, 0.1, 0.17, 0.065, -0.3);
  boss(g, 0.32, 0.74, 0.09, 0.08, 0.06);
  // wing
  both(g, smooth([[0.2, 0.3], [0.08, 0.35], [-0.1, 0.32], [-0.3, 0.21, 1], [-0.18, 0.2, 1], [-0.22, 0.15, 1], [-0.1, 0.16, 1], [-0.11, 0.12, 1], [0.06, 0.16], [0.18, 0.22]], S), 0.043, 0.012, { wear: 0.4, cav: 0.25 });
  // comb, beak, wattle
  plate(g, smooth([[0.22, 0.8], [0.17, 0.92, 1], [0.25, 0.88], [0.26, 1.0, 1], [0.31, 0.9], [0.35, 1.01, 1], [0.37, 0.89], [0.44, 0.95, 1], [0.41, 0.8]], S > 1 ? 2 : 1), 0.03, 0, { gilt: 1, bev: 0.005 });
  plate(g, [[0.39, 0.78], [0.54, 0.73], [0.4, 0.7]], 0.04, 0, { gilt: 1, bev: 0.005 });
  plate(g, smooth([[0.38, 0.71], [0.45, 0.64], [0.42, 0.56], [0.36, 0.62]], S), 0.035, 0, { gilt: 1, bev: 0.005 });
  if (g.lod === 0) boss(g, 0.34, 0.755, 0.018, 0.018, 0.075, 0, { gilt: 1, seg: 6 });
  g.pop();
}

function headDragon(g) {
  const S = g.lod === 0 ? 3 : g.lod === 1 ? 2 : 1;
  arrow(g, 1.1, 0, { tailH: 0.12, tailL: 0.34 });
  legs(g, [-0.18, 0.2], 0.24);
  g.push().move(0, 0.16, 0);
  // tail with spade tip
  plate(g, stroke([[-0.15, 0.2], [-0.45, 0.14], [-0.68, 0.2], [-0.8, 0.38], [-0.74, 0.52], [-0.86, 0.6]], 0.17, 0.03, g.lod ? 2 : 4), 0.04);
  plate(g, [[-0.82, 0.56], [-0.84, 0.7], [-1.0, 0.66], [-0.92, 0.52]], 0.03, 0, { gilt: 1, bev: 0.005 });
  // body + neck + head
  plate(g, smooth([[-0.3, 0.2], [-0.15, 0.08], [0.1, 0.08], [0.3, 0.14], [0.42, 0.28], [0.46, 0.44], [0.56, 0.5], [0.74, 0.47, 1], [0.6, 0.55, 1], [0.8, 0.56, 1], [0.78, 0.62], [0.62, 0.68], [0.52, 0.72], [0.42, 0.66], [0.34, 0.5], [0.26, 0.36], [0.05, 0.32], [-0.18, 0.32]], S), 0.07);
  boss(g, 0.04, 0.2, 0.3, 0.12, 0.085, 0.05);
  boss(g, 0.26, 0.24, 0.13, 0.12, 0.085, 0.5);
  boss(g, -0.16, 0.17, 0.12, 0.11, 0.09);
  boss(g, 0.52, 0.62, 0.1, 0.075, 0.06, -0.2);
  // horns and spines
  plate(g, [[0.5, 0.7], [0.3, 0.86], [0.44, 0.66]], 0.03, 0, { gilt: 1, bev: 0.004 });
  plate(g, [[0.46, 0.64], [0.26, 0.7], [0.42, 0.58]], 0.03, 0, { gilt: 1, bev: 0.004 });
  if (g.lod < 2) for (let i = 0; i < 6; i++) { const t = i / 5, x = 0.36 - t * 0.95 + (i < 2 ? 0 : 0), y = i === 0 ? 0.52 : i === 1 ? 0.4 : 0.3 - (i - 2) * 0.035; const xx = i === 0 ? 0.35 : i === 1 ? 0.3 : 0.0 - (i - 2) * 0.16; void x; plate(g, [[xx + 0.05, y - 0.03], [xx - 0.06, y + 0.1], [xx - 0.05, y - 0.03]], 0.025, 0, { gilt: 1, bev: 0.003 }); }
  // raised bat wing with scalloped trailing edge
  const sh = [0.14, 0.3], wr = [0.12, 0.78], tips = [[-0.12, 1.08], [-0.42, 0.98], [-0.6, 0.74], [-0.56, 0.48]];
  const wing = [[sh[0] + 0.06, sh[1]], [0.2, 0.55], [wr[0] + 0.04, wr[1]], tips[0]];
  for (let i = 1; i <= tips.length; i++) {
    const a = tips[i - 1], b = tips[i] || [-0.16, 0.3];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c = [m[0] + (wr[0] - m[0]) * 0.35, m[1] + (wr[1] - m[1]) * 0.35];
    const k = g.lod ? 2 : 4;
    for (let j = 1; j <= k; j++) { const t = j / k, u = 1 - t; wing.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
  }
  plate(g, wing, 0.022, 0, { cav: 0.45, wear: 0 });
  if (g.lod < 2) {
    bar(g, [sh, [0.18, 0.55], wr], 0.07, 0.045, 0.05, { wear: 0.6 });
    for (const t of tips) bar(g, [wr, [(wr[0] + t[0]) / 2 + 0.02, (wr[1] + t[1]) / 2 + 0.04], t], 0.035, 0.012, 0.04, { wear: 0.6 });
    plate(g, [[wr[0], wr[1] - 0.02], [wr[0] + 0.12, wr[1] + 0.1], [wr[0] - 0.02, wr[1] + 0.03]], 0.03, 0, { gilt: 1, bev: 0.003 });
  }
  if (g.lod === 0) {
    boss(g, 0.57, 0.645, 0.018, 0.014, 0.075, 0, { gilt: 1, seg: 6 });
    // flame from the jaws
    plate(g, smooth([[0.7, 0.52, 1], [0.84, 0.56], [0.92, 0.53], [1.04, 0.6, 1], [0.96, 0.5], [1.02, 0.45, 1], [0.86, 0.47]], 2), 0.02, 0, { gilt: 1, bev: 0.003 });
  }
  g.pop();
}

function headOwl(g) {
  const S = g.lod === 0 ? 3 : g.lod === 1 ? 2 : 1;
  arrow(g, 1.1, 0, { tailH: 0.14, tailL: 0.34 });
  legs(g, [-0.04, 0.1], 0.16, 1);
  g.push().move(0, 0.1, 0);
  // perched owl in three-quarter profile: tail down-left, broad body, round head with ear tufts
  plate(g, smooth([[-0.14, 0.3], [-0.34, 0.16], [-0.56, -0.02, 1], [-0.45, -0.03, 1], [-0.46, -0.08, 1], [-0.34, -0.05, 1], [-0.32, -0.09, 1], [-0.08, 0.06]], S), 0.04, 0, { cav: 0.2 });
  plate(g, smooth([[-0.26, 0.2], [-0.12, 0.04], [0.1, 0.02], [0.26, 0.14], [0.32, 0.36], [0.3, 0.56], [0.36, 0.7], [0.34, 0.86], [0.38, 1.04, 1], [0.24, 0.94], [0.1, 0.95], [-0.02, 0.94], [-0.14, 1.04, 1], [-0.12, 0.86], [-0.14, 0.7], [-0.2, 0.56], [-0.28, 0.38]], S), 0.08);
  
  boss(g, 0.12, 0.76, 0.24, 0.19, 0.1, 0, { seg: 12 });
  // folded wing
  plate(g, smooth([[0.1, 0.56], [-0.1, 0.56], [-0.26, 0.38], [-0.36, 0.02, 1], [-0.24, 0.08, 1], [-0.24, 0.0, 1], [-0.1, 0.1, 1], [-0.06, 0.06, 1], [0.1, 0.24], [0.16, 0.42]], S), 0.05, 0, { wear: 0.35, cav: 0.25 });
  both(g, smooth([[0.08, 0.52], [-0.06, 0.52], [-0.18, 0.38], [-0.2, 0.16, 1], [-0.12, 0.2, 1], [-0.1, 0.12, 1], [-0.02, 0.18, 1], [0.02, 0.14, 1], [0.1, 0.28], [0.13, 0.42]], S), 0.045, 0.012, { wear: 0.4, cav: 0.3 });
  // facial discs and eyes on both faces
  if (g.lod < 2) for (const s of [1, -1]) for (const ex of [0.03, 0.22]) {
    plate(g, disc(ex, 0.76, 0.09, g.lod ? 8 : 14), 0.04, s * 0.04, { gilt: 1, bev: 0.005 });
    if (g.lod === 0) { plate(g, disc(ex, 0.76, 0.042, 10), 0.02, s * 0.058, { cav: 1, wear: 0, bev: 0.004 }); }
  }
  if (g.lod < 2) plate(g, [[0.095, 0.72], [0.155, 0.72], [0.125, 0.62]], 0.14, 0, { gilt: 1, bev: 0.005 });
  g.pop();
}

// ------------------------------------------------------------------ fixed mast and compass
const GLYPH = {
  N: [[[0, 0], [0, 1]], [[0, 1], [0.7, 0]], [[0.7, 0], [0.7, 1]]],
  E: [[[0.65, 1], [0, 1]], [[0, 1], [0, 0]], [[0, 0], [0.65, 0]], [[0, 0.5], [0.5, 0.5]]],
  S: [[[0.65, 0.95], [0.1, 1]], [[0.1, 1], [0.02, 0.6]], [[0.02, 0.6], [0.65, 0.42]], [[0.65, 0.42], [0.6, 0.02]], [[0.6, 0.02], [0, 0.05]]],
  W: [[[0, 1], [0.22, 0]], [[0.22, 0], [0.45, 0.65]], [[0.45, 0.65], [0.68, 0]], [[0.68, 0], [0.9, 1]]],
};
const PIVOT = 1.42;

function mast(g) {
  const seg = [10, 6, 4][g.lod];
  g.user(-1, 0);
  pen(g, 0, 0.3, 0.1);
  if (g.lod === 2) g.cyl(0, -0.6, 0, 0.06, 0.04, PIVOT + 0.6, 4, { top: false });
  else g.lathe([[0.13, -0.6], [0.12, 0.05], [0.06, 0.22], [0.04, 0.4], [0.035, PIVOT - 0.05], [0.05, PIVOT], [0, PIVOT + 0.02]], { seg });
  pen(g, 1, 0.4, 0);
  if (g.lod < 2) { g.ball(0, 0.42, 0, 0.13, seg + 2); g.ball(0, 0.86, 0, 0.06, seg); if (!g.lod) { g.ball(0, 0.24, 0, 0.07, 8, 0.5); g.ball(0, 1.2, 0, 0.05, 8, 0.6); } }
  else g.ball(0, 0.42, 0, 0.14, 4);
  // compass: north = -Z, east = +X
  const dirs = [['E', 0], ['S', 1], ['W', 2], ['N', 3]];
  for (const [ch, i] of dirs) {
    g.push().move(0, 0.86, 0).rotY((-i * Math.PI) / 2);
    pen(g, 0, 0.4, 0);
    g.box(0, -0.016, -0.016, g.lod < 2 ? 0.86 : 0.62, 0.016, 0.016, 'x');
    if (g.lod < 2) {
      const h = 0.2, w = ch === 'W' ? 0.9 : 0.68;
      if (g.lod === 0) {
        for (const [a, b] of GLYPH[ch]) {
          const A = [0.68 + a[0] * h, 0.02 + a[1] * h], B = [0.68 + b[0] * h, 0.02 + b[1] * h];
          const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy), ex = (dx / l) * 0.012, ey = (dy / l) * 0.012;
          plate(g, stroke([[A[0] - ex, A[1] - ey], [B[0] + ex, B[1] + ey]], 0.034, 0.034, 1), 0.025, 0, { gilt: 1, bev: 0 });
        }
        bar(g, [[0.1, -0.2], [0.25, -0.08], [0.45, -0.01]], 0.025, 0.02, 0.02);
      } else plate(g, [[0.68, 0], [0.68 + w * h, 0], [0.68 + w * h, h], [0.68, h]], 0.025, 0, { gilt: 1 });
      g.push().rotY(Math.PI / 4); pen(g, 0, 0.4, 0); g.box(0, -0.01, -0.01, 0.36, 0.01, 0.01, 'x'); g.pop();
    }
    g.pop();
  }
}

const HEADS = [headArrow, headCockerel, headDragon, headOwl];
function headGeo(k, lod) {
  const g = rawGeo(0, 4096); g.lod = lod;
  g.push().move(0, PIVOT + (k === 0 ? 0.12 : 0.05), 0);
  pen(g, 0, 0.4, 0); g.cyl(0, -0.2, 0, 0.045, 0.045, 0.24, lod ? 4 : 8);
  HEADS[k](g); g.pop();
  return g;
}

export async function createVanes(C, ctx, M) {
  const recs = list(C.vanes);
  const out = { count: recs.length, batch: null, tris: [] };
  if (!recs.length) return out;
  const sh = await M.makeShader({ name: 'castle_life_vane', code: CODE, vertex: VERT, surface: SURF });
  if (sh.failed) return out;
  const mat = regMat(ctx, 'vane', sh, { color: [0.6, 0.3, 0.17], roughness: 0.4, metallic: 0.8, snow: 0.5, wet: 0.6 });
  const kindOf = (r) => { const k = typeof r.kind === 'string' ? KINDS[r.kind.toLowerCase()] ?? +r.kind : num(r.kind, 0); return isFinite(k) ? ((Math.round(k) % 4) + 4) % 4 : 0; };
  const used = [...new Set(recs.map(kindOf))];
  const DIST = [45, 160, 1400];
  const heads = DIST.map((_, l) => Object.fromEntries(used.map((k) => [k, headGeo(k, l)])));
  const maxV = heads.map((hs) => Math.max(...used.map((k) => hs[k].ni)));
  const per = maxV.reduce((a, b) => a + b, 0) * 2; // vec4 per kind
  // the engine's bone palette doubles as a vertex store readable from a shared-binding shader
  const store = ctx.scene.allocBones(Math.ceil((per * used.length) / 3) + 1);
  const F = store.data, base = store.offset / 4, slot = {};
  used.forEach((k, ui) => {
    slot[k] = base + ui * per; let off = 0;
    DIST.forEach((_, l) => {
      const g = heads[l][k];
      for (let i = 0; i < maxV[l]; i++) {
        const o = (slot[k] + off + i * 2) * 4;
        if (i >= g.ni) { F[o + 3] = -1; continue; }
        const s = g.I[i] * 16;
        F[o] = g.F[s]; F[o + 1] = g.F[s + 1]; F[o + 2] = g.F[s + 2]; F[o + 3] = g.U[s + 10] & 0xffffff;
        F[o + 4] = g.F[s + 4]; F[o + 5] = g.F[s + 5]; F[o + 6] = g.F[s + 6]; F[o + 7] = 0;
      }
      off += maxV[l] * 2;
    });
  });
  store.markDirty();
  let off = 0;
  const lods = DIST.map((distance, l) => {
    const g = rawGeo(mat, 8192); g.lod = l; mast(g);
    const b = g.nv;
    for (let i = 0; i < maxV[l]; i++) { g.user(i, off); g.vraw(0, PIVOT, 0, 0, 1, 0, 0, 0); }
    for (let i = 0; i < maxV[l]; i += 3) g.tri(b + i, b + i + 1, b + i + 2);
    off += maxV[l] * 2;
    return { mesh: g.build(), distance };
  });
  out.tris = lods.map((l) => l.mesh.indices.length / 3);
  const inst = recs.map((r) => { const s = clamp(num(r.s, 1), 0.2, 10); return { position: r.p, scale: s, params: [slot[kindOf(r)], seedOf(r.p, 11), s, 1e9] }; });
  out.batch = ctx.scene.addInstances(lods, { name: 'castle.life.vanes', material: mat, instances: inst, bounds: [0, 1.3, 0, 1.8], castShadow: true, shadowDistance: 120, shelter: false });
  return out;
}

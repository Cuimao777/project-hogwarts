// The merpeople settlement: crude algae-furred dwellings huddled in uneven hamlets around a
// half-buried, broken idol. Walled weed gardens, tethered floats and husks, silt drifts.
// The layout is invented.
import { rng, m4, v3, clamp, lerp, smoothstep, noise2, fbm2 } from '../../engine/math.js';
import { spline, n3 } from './geo.js';
import { pen, setPen, hewn, flag, lump, cobble, shell, cord, strand } from './villageGeo.js';
import { idol, idolFragment } from './idol.js';

const COOL = [0.42, 0.78, 0.86], WARM = [0.95, 0.72, 0.38];

export function buildVillage(ctx, W, zone, A) {
  const R = rng('merpeople-deep');
  const [cx, cz] = zone.center, G0 = A.ground;
  const chunks = new Map();
  const chunk = (x, z, kind = 's') => {
    const k = kind + Math.floor(x / 40) + ',' + Math.floor(z / 40);
    let b = chunks.get(k); if (!b) { b = ctx.mesh(6000); b.kind = kind; chunks.set(k, b); }
    b.material(kind === 'f' ? 'water_fur' : 'water_ruin'); b.color(1, 1, 1);
    pen.ao = 1; pen.sway = 0; pen.silt = 0; pen.algae = 0.6; pen.siltH = 0.9;
    return b;
  };
  const lights = [], homes = [], taken = [], drifts = [];

  // approach from the castle side
  const yawIn = Math.atan2(220, -700);
  const fx = Math.sin(yawIn), fz = Math.cos(yawIn), rx = fz, rz = -fx;
  /** layout frame: a metres toward the approach, s metres to the side */
  const L = (a, s) => [cx + fx * a + rx * s, cz + fz * a + rz * s];

  // ---- silt: a height offset over the terrain, built from drifts banked against things ----
  const cur = [Math.cos(0.9), Math.sin(0.9)]; // prevailing bottom current
  const drift = (x, z, r, h, stretch = 1.6) => drifts.push({ x, z, r, h, stretch });
  const siltAt = (x, z) => {
    let h = 0.1 + 0.3 * Math.max(0, fbm2(x * 0.06, z * 0.06, 3, 41) + 0.15), acc = 0;
    // long low dunes across the current
    const u = x * cur[0] + z * cur[1], w = -x * cur[1] + z * cur[0];
    h += 0.22 * Math.pow(0.5 + 0.5 * Math.sin(u * 0.45 + noise2(w * 0.08, u * 0.05, 7) * 4), 2) * smoothstep(-0.2, 0.3, noise2(x * 0.04, z * 0.04, 9));
    for (const d of drifts) {
      const dx = x - d.x, dz = z - d.z; if (Math.abs(dx) > d.r * 3 || Math.abs(dz) > d.r * 3) continue;
      let a = dx * cur[0] + dz * cur[1]; const b = -dx * cur[1] + dz * cur[0];
      a /= a > 0 ? d.stretch : 1;
      const q = (a * a + b * b) / (d.r * d.r);
      if (q < 6) { const e = d.h * Math.exp(-q * 1.3); acc = Math.max(acc, e) + Math.min(acc, e) * 0.25; }
    }
    return h + acc;
  };
  const FLOOR = 62;
  const floorK = (x, z) => 1 - smoothstep(FLOOR - 16, FLOOR - 2, Math.hypot(x - cx, z - cz) + noise2(x * 0.05, z * 0.05, 3) * 8);
  const FS = 1.25, FN = Math.round((FLOOR * 2) / FS), FH = new Float32Array((FN + 1) * (FN + 1));
  let baked = false;
  const G = (x, z) => {
    const u = (x - cx + FLOOR) / FS, v = (z - cz + FLOOR) / FS;
    if (!baked || u < 0 || v < 0 || u >= FN || v >= FN) return G0(x, z);
    const i = u | 0, j = v | 0, a = u - i, c = v - j, k = j * (FN + 1) + i, W1 = FN + 1;
    return (FH[k] * (1 - a) + FH[k + 1] * a) * (1 - c) + (FH[k + W1] * (1 - a) + FH[k + W1 + 1] * a) * c;
  };
  pen.ground = G;

  const tint = (b, lo = 0.7, hi = 1) => { const t = R.range(lo, hi), w = R.range(-0.06, 0.06); b.color(t * (1 + w), t, t * (1 - w)); };
  const stoneB = (x, z, algae = 0.6) => { const b = chunk(x, z); pen.algae = algae; tint(b); return b; };
  const free = (x, z, r) => !taken.some((t) => Math.hypot(t[0] - x, t[1] - z) < t[2] + r);
  const claim = (x, z, r) => taken.push([x, z, r]);

  // ---- growth ----
  /** Beard of algae hanging from a ledge. out = outward horizontal direction. */
  function beard(p, out, len, n = 5, spread = 0.5, wid = 0.16) {
    const b = chunk(p[0], p[2], 'f'); const t = R.range(0.6, 1); b.color(t, t, t * R.range(0.8, 1));
    const side = [-out[1], 0, out[0]];
    for (let i = 0; i < n; i++) {
      const o = R.range(-spread, spread), l = len * R.range(0.45, 1.2), ph = R() * 6, push = R.range(0.1, 0.35) * Math.min(1.5, l);
      const path = [];
      for (let k = 0; k <= 5; k++) {
        const u = k / 5, d = push * Math.sin(u * 2.2) + 0.03;
        path.push([p[0] + side[0] * o + out[0] * d + cur[0] * u * u * l * 0.25 + Math.sin(u * 4 + ph) * 0.06 * l, p[1] - u * l, p[2] + side[2] * o + out[1] * d + cur[1] * u * u * l * 0.25]);
      }
      const a = R.range(-0.7, 0.7), sd = [side[0] * Math.cos(a) - side[2] * Math.sin(a), 0, side[0] * Math.sin(a) + side[2] * Math.cos(a)];
      const w = wid * R.range(0.7, 1.4);
      strand(b, path, (u) => w * (1 - u * 0.5), sd, 0, Math.min(1, 0.25 + l * 0.2));
    }
  }
  /** Tuft of short filaments standing off a surface. */
  function tuft(p, n, len, count = 6, wid = 0.1) {
    const b = chunk(p[0], p[2], 'f'); const t = R.range(0.6, 1); b.color(t, t, t);
    for (let i = 0; i < count; i++) {
      const a = R() * 6.283, l = len * R.range(0.5, 1.3), o = [p[0] + R.range(-0.2, 0.2), p[1] - 0.05, p[2] + R.range(-0.2, 0.2)];
      const d = v3.norm([n[0] + R.range(-0.5, 0.5), n[1] + 0.6, n[2] + R.range(-0.5, 0.5)]);
      const path = [0, 0.33, 0.66, 1].map((u) => [o[0] + d[0] * l * u + cur[0] * l * u * u * 0.6, o[1] + d[1] * l * u, o[2] + d[2] * l * u + cur[1] * l * u * u * 0.6]);
      strand(b, path, (u) => wid * (1 - u * 0.4), [Math.cos(a), 0, Math.sin(a)], 0, 0.3);
    }
  }

  // ---- lights ----
  function glow(p, r, c = [1, 1, 1], sy = 1.2) {
    const b = chunk(p[0], p[2]); b.material('water_lamp'); b.color(...c); b.extra(1, pen.sway, 0, 0);
    b.sphere(p[0], p[1], p[2], r, 8, 5, sy); b.material('water_ruin'); b.color(1, 1, 1);
  }
  const light = (p, i, r, c = COOL, o = {}) => lights.push({ p, i, r, c, ...o });

  const seat = (x, z, r, face) => Math.max(G0(x, z), (G(x + Math.sin(face) * r, z + Math.cos(face) * r) * 2 + G(x, z)) / 3 - 0.1);

  // =====================================================================
  // Dwellings
  // =====================================================================
  function doorway(x, y, z, face, w, h, depth, lit) {
    const dx = Math.sin(face), dz = Math.cos(face), sx = dz, sz = -dx;
    const at = (s, u, f) => [x + sx * s + dx * f, y + u, z + sz * s + dz * f];
    const b = stoneB(x, z, 0.7);
    // jambs of stacked or single uprights, leaning inward
    for (const s of [-1, 1]) {
      tint(b);
      if (R() < 0.6) hewn(b, R, at(s * (w + 0.3), h / 2 - 0.2, 0), [0.32, h / 2 + 0.3, depth], { rot: [0, face, s * 0.1], taper: 0.2, seg: [1, 3, 2], chip: 0.3 });
      else for (let k = 0; k < 3; k++) { tint(b); hewn(b, R, at(s * (w + 0.32 - k * 0.05), (k + 0.5) * (h / 3) - 0.1, R.range(-0.05, 0.1)), [0.36, h / 6 + 0.03, depth * R.range(0.8, 1.1)], { rot: [0, face + R.range(-0.15, 0.15), 0], n: 1 }); }
    }
    tint(b, 0.8, 1);
    hewn(b, R, at(R.range(-0.1, 0.1), h + 0.22, 0.05), [w + 0.85, 0.28, depth + 0.15], { rot: [0.05, face + R.range(-0.08, 0.08), R.range(-0.1, 0.1)], seg: [3, 1, 2], chip: 0.3 });
    // black throat
    b.color(0.12, 0.12, 0.12); pen.ao = 0.15; pen.algae = 0;
    shell(b, 6, 3, (u, v) => { const a = (u - 0.5) * Math.PI * 1.3; return at(Math.sin(a) * (w + 0.1), -0.3 + v * (h + 0.4), -0.2 - Math.cos(a) * 1.3); }, { flip: false });
    pen.ao = 1; pen.algae = 0.6;
    if (lit) {
      const warm = R() < 0.55, c = warm ? WARM : COOL;
      glow(at(R.range(-0.2, 0.2), 0.55, -1.0), 0.13, warm ? [1, 0.8, 0.45] : [0.6, 0.9, 1]);
      light(at(0, 0.9, -0.5), 7, 7, c, { glint: 0.5 });
      light(at(0, 1.0, 1.2), 1.6, 6, c, { quiet: true });
    }
    // growth over the lintel, and strings of holed pebbles
    if (R() < 0.8) beard(at(R.range(-0.4, 0.4), h + 0.05, depth + 0.1), [dx, dz], R.range(0.5, 1.1), 6, w);
    if (R() < 0.6) {
      const m = chunk(x, z); m.material('water_shell'); pen.algae = 0.2;
      for (let i = 0; i < 4; i++) {
        const s = lerp(-w * 0.8, w * 0.8, (i + R()) / 4), len = R.range(0.4, 1.0), top = at(s, h - 0.02, depth);
        cord(m, [top, at(s, h - len * 0.5, depth + 0.02), at(s + 0.03, h - len, depth + 0.04)], 0.012, { seg: 3, sway: (t) => t * 0.3 });
        for (let k = 1; k <= 3; k++) { pen.sway = (k / 3) * 0.3; const q = at(s, h - (len * k) / 3.2, depth + 0.03); tint(m, 0.6, 1); lump(m, 0, (d) => [q[0] + d[0] * 0.06, q[1] + d[1] * 0.045, q[2] + d[2] * 0.06]); }
        pen.sway = 0;
      }
    }
    return at;
  }

  /** Squat, lopsided mound of rough stone, half swallowed by growth. */
  function mound(x, z, rad, face, o = {}) {
    const y = seat(x, z, rad, face) - 0.35, H = rad * R.range(1.15, 1.5) + 0.4, el = R.range(1.0, 1.4), seed = R() * 40;
    const lean = [R.range(-0.6, 0.6), R.range(-0.6, 0.6)], pw = R.range(1.5, 2.6);
    const dx = Math.sin(face), dz = Math.cos(face), sx = dz, sz = -dx;
    const ruin = o.ruin || 0;
    const prof = (t) => Math.pow(Math.max(0, 1 - Math.pow(t, pw)), 0.6) * (1 + 0.12 * (1 - t) * (1 - t));
    const P = (a, t, k = 1) => {
      const ca = Math.cos(a), sa = Math.sin(a);
      const wob = 1 + 0.2 * n3(ca * 1.1 + seed, t * 1.3, sa * 1.1, 4) + 0.07 * Math.sin(a * 3 + seed) + 0.05 * n3(ca * 3 + seed, t * 4, sa * 3, 6);
      const r = rad * prof(t) * wob * k, ls = sa * r, lf = ca * r * el;
      return [x + sx * ls + dx * lf + lean[0] * t * t * rad * 0.5, y + t * H, z + sz * ls + dz * lf + lean[1] * t * t * rad * 0.5];
    };
    const doorW = 0.6, doorH = Math.min(2.1, H * 0.6);
    const keep = (a) => (ruin ? 1 - ruin * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(a + seed))) : 1.1);
    const ang = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    const inDoor = (a, t) => t * H < doorH + 0.1 && ang(a) * rad < doorW + 0.2;
    const b = stoneB(x, z, 1);
    // encrusted body
    b.color(0.8, 0.8, 0.78); pen.algae = 0.8;
    const core = (k, flip) => shell(b, 22, 10, (u, v) => { const p = P(u * 6.2832, Math.min(v, 0.995), k); if (v === 0) p[1] -= 1.5; return p; }, { wrap: true, flip, skip: (u, v) => inDoor(u * 6.2832, v) || v > keep(u * 6.2832), attr: (u, v) => 0.55 + 0.45 * v });
    core(0.95, false);
    if (ruin) { b.color(0.3); pen.algae = 0.3; core(0.86, true); }
    const frame = (am, tm, k) => {
      const p = P(am, tm, k), q = P(am, Math.min(0.99, tm + 0.06), k), q2 = P(am + 0.05, tm, k);
      const T = v3.norm(v3.sub(q2, p)), U = v3.norm(v3.sub(q, p));
      const N = v3.norm(v3.cross(T, U)), U2 = v3.cross(N, T);
      return new Float32Array([T[0], T[1], T[2], 0, U2[0], U2[1], U2[2], 0, N[0], N[1], N[2], 0, p[0], p[1], p[2], 1]);
    };
    // ragged courses of overlapping slabs showing through the growth
    let t = 0.04;
    while (t < 0.9) {
      const ch = R.range(0.25, 0.6), dt = ch / H;
      const circ = 6.283 * rad * prof(t) * (1 + el) / 2;
      let a = R() * 6.283; const a0 = a;
      while (a < a0 + 6.283 - 0.05) {
        const len = R.range(0.7, 1.7), da = Math.min((len / circ) * 6.283, a0 + 6.283 - a), am = a + da / 2; a += da;
        const tm = t + dt / 2 + R.range(-0.03, 0.03);
        if (da * circ < 1.5 || inDoor(am, tm) || tm > keep(am) + R.range(-0.08, 0.08)) continue;
        const bare = n3(Math.cos(am) * 1.5 + seed, tm * 2.5, Math.sin(am) * 1.5, 13) + 0.3 - tm * 0.5;
        if (!ruin && bare < -0.05 + R() * 0.2) continue;
        tint(b, 0.6, 1); pen.algae = clamp(0.4 + tm * 0.6 + R.range(-0.25, 0.3), 0, 1); pen.ao = 0.8 + 0.2 * tm;
        const M = m4.multiply(frame(am, tm, 0.95), m4.compose([0, 0, 0], [-0.25 + R.range(-0.1, 0.1), R.range(-0.1, 0.1), R.range(-0.12, 0.12)]));
        hewn(b, R, null, [((da / 6.283) * circ) / 2 + 0.08, ch * 0.62, R.range(0.18, 0.3)], { M, n: 1, chip: 0.4, skew: 0.2, cuts: 1, round: 0.6 });
      }
      t += dt * R.range(0.9, 1.3);
    }
    pen.ao = 1; pen.algae = 0.85;
    // big orthostats around the foot
    const no = R.int(4, 8);
    for (let i = 0; i < no; i++) {
      const a = 0.7 + ((i + R()) / no) * 4.9, p = P(a, 0.1, 1.0), hh = H * R.range(0.18, 0.32);
      const yaw = Math.atan2(p[0] - x, p[2] - z);
      tint(b); hewn(b, R, [p[0], y + hh * 0.8, p[2]], [R.range(0.45, 0.8), hh, 0.22], { rot: [-0.28, yaw + R.range(-0.2, 0.2), R.range(-0.1, 0.1)], taper: 0.3, seg: [2, 3, 1], top: 0.3, chip: 0.35 });
    }
    if (!ruin) {
      const top = P(0, 0.96);
      tint(b); hewn(b, R, [top[0], top[1] + 0.05, top[2]], [rad * 0.36, 0.18, rad * 0.3], { rot: [R.range(-0.2, 0.2), R() * 3, R.range(-0.2, 0.2)], seg: [3, 1, 3], chip: 0.45 });
      const f = R();
      if (f < 0.4) { tint(b, 0.6, 0.9); hewn(b, R, [top[0] + 0.1, top[1] + 0.8, top[2]], [0.26, R.range(0.6, 1.3), 0.18], { rot: [R.range(-0.3, 0.3), R() * 3, R.range(-0.3, 0.3)], taper: 0.65, seg: [1, 3, 1], top: 0.4 }); }
      else if (f < 0.75) {
        // ribs of old bone arching over the crown
        const rb = chunk(x, z); rb.material('water_shell'); pen.algae = 0.6; rb.color(0.7, 0.68, 0.62);
        for (let i = -1; i <= 1; i++) {
          const a = 1.57 + i * 0.45, p0 = P(a, 0.35, 1.02), p1 = P(a, 0.75, 1.12), p2 = P(a, 0.97, 1), p3 = P(a + 3.14, 0.8, 1.1);
          cord(rb, spline([p0, p1, [p2[0], p2[1] + 0.5, p2[2]], p3], 10), (u) => 0.13 * (1 - u * 0.8), { seg: 5 });
        }
      }
    } else rubble(x, z, rad * 1.5, 14, 0.5);
    const dp = P(0, 0.12, 1.0);
    if (!ruin || R() < 0.5) doorway(dp[0], y + 0.3, dp[2], face, doorW, doorH, 0.5, !ruin && o.lit);
    // fur
    const nf = Math.round(rad * 5);
    for (let i = 0; i < nf; i++) {
      const a = R.range(0.45, 5.85), tt = R.range(0.35, 0.95); if (tt > keep(a)) continue;
      const p = P(a, tt, 1.0), l = Math.hypot(p[0] - x, p[2] - z) || 1, out = [(p[0] - x) / l, (p[2] - z) / l];
      if (i % 2) beard([p[0] + out[0] * 0.2, p[1], p[2] + out[1] * 0.2], out, R.range(0.6, 1.6), 5, 0.6, 0.22);
      else tuft(p, [out[0] * 0.6, 1, out[1] * 0.6], R.range(0.4, 1.0), 7, 0.16);
    }
    return { H, top: P(0, 0.95) };
  }

  /** Long barrow: upright slabs carrying a heavy, sagging roof of capstones. */
  function barrow(x, z, rad, face, o = {}) {
    const y = seat(x, z, rad * 1.4, face) - 0.25, len = rad * 1.5, wid = rad * 0.75, H = R.range(2.3, 3.0);
    const dx = Math.sin(face), dz = Math.cos(face), sx = dz, sz = -dx;
    const at = (s, u, f) => [x + sx * s + dx * f, y + u, z + sz * s + dz * f];
    const b = stoneB(x, z, 0.8);
    const n = Math.round((len * 2) / 1.1);
    const ruin = o.ruin || 0;
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      const f = lerp(-len, len, (i + 0.5) / n), bulge = 1 - 0.25 * Math.pow(Math.abs(f) / len, 2), h = H * R.range(0.9, 1.08);
      tint(b); pen.algae = R.range(0.4, 0.9);
      hewn(b, R, at(s * wid * bulge, h / 2 - 0.5, f), [0.32, h / 2 + 0.6, (len / n) * 1.1], { rot: [R.range(-0.06, 0.06), face + R.range(-0.1, 0.1), s * R.range(0.12, 0.25)], taper: 0.15, seg: [1, 3, 2], chip: 0.3 });
    }
    tint(b); hewn(b, R, at(0, H / 2 - 0.2, -len), [wid * 0.85, H / 2 + 0.3, 0.35], { rot: [0.15, face, 0], seg: [3, 3, 1], taper: 0.15 });
    // roof
    const m = Math.round((len * 2) / 1.5);
    for (let i = 0; i < m; i++) {
      const f = lerp(-len, len, (i + 0.5) / m);
      if (ruin && i > 0 && i < m - 1 && R() < ruin + 0.3) { tint(b); hewn(b, R, at(R.range(-0.5, 0.5), 0.7, f), [wid, 0.25, 0.8], { rot: [0.3, face + 0.4, 0.5], seg: [3, 1, 2] }); continue; }
      tint(b, 0.7, 1); pen.algae = 1;
      const c = at(R.range(-0.2, 0.2), H + 0.15 + R.range(-0.08, 0.1), f);
      hewn(b, R, c, [wid + R.range(0.3, 0.7), R.range(0.22, 0.34), (len / m) * 1.1], { rot: [R.range(-0.08, 0.08), face + R.range(-0.12, 0.12), R.range(-0.1, 0.1)], seg: [4, 1, 2], chip: 0.35, rough: 0.08 });
      for (const s of [-1, 1]) if (R() < 0.7) beard(at(s * (wid + 0.45), H, f), [sx * s, sz * s], R.range(0.7, 1.8), 6, 0.7, 0.22);
      if (R() < 0.6) tuft([c[0], c[1] + 0.25, c[2]], [0, 1, 0], R.range(0.5, 1.2), 8, 0.16);
    }
    // piled stones along the spine
    for (let i = 0; i < 5; i++) { const p = at(R.range(-0.6, 0.6), H + 0.5, R.range(-len, len) * 0.8); if (!ruin) { tint(b); cobble(b, R, p, R.range(0.3, 0.55)); } }
    // dark fill
    b.color(0.15); pen.ao = 0.2; pen.algae = 0;
    if (!ruin) hewn(b, R, at(0, H / 2 - 0.2, -0.6), [wid * 0.8, H / 2, len - 0.9], { yaw: face, n: 1, cuts: 0, skew: 0 });
    pen.ao = 1; pen.algae = 0.7;
    for (const s of [-1, 1]) { tint(b); hewn(b, R, at(s * wid * 0.62, H / 2 - 0.2, len), [wid * 0.3, H / 2 + 0.2, 0.3], { rot: [0, face, s * 0.1], seg: [1, 3, 1] }); }
    const d = at(0, 0.2, len + 0.2);
    doorway(d[0], d[1], d[2], face, 0.6, Math.min(1.9, H - 0.3), 0.4, !ruin && o.lit);
    // flanking portal stones
    for (const s of [-1, 1]) if (R() < 0.7) { const p = at(s * (wid + 0.6), 0, len + 0.8); menhir(p[0], p[2], R.range(1.8, 3.2), 0.2); }
    return { H: H + 0.5, top: at(0, H + 0.4, 0) };
  }

  /** Crooked tower of stacked drums, like a cairn grown hollow. */
  function spire(x, z, rad, face, o = {}) {
    const y = seat(x, z, rad, face) - 0.35, H = rad * R.range(2.4, 3.2), seed = R() * 30;
    const bend = [R.range(-1, 1), R.range(-1, 1)];
    const axis = (t) => [x + bend[0] * t * t * 1.6, y + t * H, z + bend[1] * t * t * 1.6];
    const rr = (t) => rad * (1 - 0.72 * Math.pow(t, 1.2));
    const b = stoneB(x, z, 0.7);
    const ruin = o.ruin || 0, top = 1 - ruin * 0.5;
    b.color(0.4); shell(b, 12, 8, (u, v) => { const t = v * top * 0.97, c = axis(t), a = u * 6.2832, r = rr(t) * 0.88; return [c[0] + Math.sin(a) * r, c[1] - (v === 0 ? 1.5 : 0), c[2] + Math.cos(a) * r]; }, { wrap: true, skip: (u, v) => v * top * H < 2.2 && Math.abs(Math.atan2(Math.sin(u * 6.2832 - face), Math.cos(u * 6.2832 - face))) < 0.4 });
    let h = 0;
    while (h < H * top) {
      const t = h / H, ch = R.range(0.45, 0.8), r = rr(t), c = axis(t + (ch / H) / 2), n = Math.max(3, Math.round((r * 6.283) / R.range(0.9, 1.4)));
      const a0 = R() * 6.283;
      for (let i = 0; i < n; i++) {
        const a = a0 + ((i + R.range(-0.15, 0.15)) / n) * 6.283, da = Math.abs(Math.atan2(Math.sin(a - face), Math.cos(a - face)));
        if (h < 2.1 && da * r < 0.9) continue;
        if (h > 3 && h < H * 0.7 && R() < 0.07) continue; // slit
        tint(b, 0.55, 0.95); pen.algae = clamp(0.55 + 0.4 * Math.sin(t * 9 + seed) + R.range(-0.2, 0.3), 0, 1);
        const k = r * R.range(0.92, 1.06);
        hewn(b, R, [c[0] + Math.sin(a) * k, c[1] + R.range(-0.06, 0.06), c[2] + Math.cos(a) * k], [(r * 3.14) / n + 0.08, ch / 2 + 0.03, 0.35], { rot: [0.1, a, R.range(-0.08, 0.08)], n: 1, chip: 0.35, skew: 0.2 });
      }
      if (R() < 0.3 && t > 0.25) { const a = R() * 6.283; beard([c[0] + Math.sin(a) * (r + 0.35), c[1], c[2] + Math.cos(a) * (r + 0.35)], [Math.sin(a), Math.cos(a)], R.range(1, 2.4), 6, 0.6, 0.22); }
      h += ch * 0.93;
    }
    const c = axis(top);
    if (!ruin) { tint(b); hewn(b, R, [c[0], c[1] + 0.6, c[2]], [0.4, 1.1, 0.35], { rot: [0.2, R() * 3, 0.15], taper: 0.75, seg: [1, 3, 1], top: 0.5 }); }
    else rubble(x, z, rad * 2, 12, 0.5);
    const dx = Math.sin(face), dz = Math.cos(face);
    doorway(x + dx * rad, y + 0.3, z + dz * rad, face, 0.6, 2.0, 0.45, !ruin && o.lit);
    return { H: H * top, top: c };
  }

  function rubble(x, z, r, n, s) {
    const b = stoneB(x, z, 0.5);
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, d = Math.abs(R.gauss()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, k = s * (0.3 + Math.pow(R(), 2) * 1.3);
      tint(b, 0.6, 1);
      if (k > 0.35 && R() < 0.4) hewn(b, R, [px, G(px, pz) + k * 0.05, pz], [k, k * 0.5, k * 0.7], { rot: [R.range(-0.5, 0.5), R() * 3, R.range(-0.5, 0.5)], n: 1, chip: 0.4, round: 0.7 });
      else cobble(b, R, [px, G(px, pz), pz], k, { sub: k > 0.6 ? 2 : 1 });
    }
  }

  function menhir(x, z, h, lean = 0.12, yaw = R() * 6.283) {
    const y = G0(x, z), b = stoneB(x, z, R.range(0.5, 1)); pen.siltH = 1.2;
    const w = h * R.range(0.13, 0.2), d = w * R.range(0.5, 0.8);
    const rot = [R.range(-lean, lean), yaw, R.range(-lean, lean)];
    const M = m4.compose([x, y + h * 0.4, z], rot);
    hewn(b, R, null, [w, h * 0.6, d], { M, taper: R.range(0.3, 0.65), seg: [2, 6, 2], chip: 0.4, top: R.range(0.1, 0.3), rough: 0.14, cuts: 2, round: 0.8 });
    if (h > 3 && R() < 0.7) { const p = m4.transformPoint(M, [0, h * 0.45, d * 0.8]); beard(p, [Math.sin(yaw), Math.cos(yaw)], h * R.range(0.25, 0.5), 6, w * 0.7, 0.2); }
    return m4.transformPoint(M, [0, h * 0.5, 0]);
  }
  function fallen(x, z, h) {
    const b = stoneB(x, z, 0.9); pen.siltH = 0.7;
    const yaw = R() * 6.283, w = h * 0.16;
    hewn(b, R, [x, G(x, z) + w * 0.05, z], [w, w * 0.65, h * 0.3], { rot: [R.range(-0.1, 0.1), yaw, R.range(-0.2, 0.2)], seg: [2, 1, 4], chip: 0.45, rough: 0.14, round: 0.8 });
    const o = h * 0.55, a = yaw + R.range(-0.6, 0.6), px = x + Math.sin(yaw) * o, pz = z + Math.cos(yaw) * o;
    hewn(b, R, [px, G(px, pz) + w * 0.1, pz], [w * 0.85, w * 0.55, h * 0.2], { rot: [0.1, a, 0.25], seg: [2, 1, 3], chip: 0.45, rough: 0.14, round: 0.8 });
  }

  // =====================================================================
  // Tethered things
  // =====================================================================
  function stake(x, z, h = 2) {
    const y = G(x, z), b = chunk(x, z); b.material('water_stake'); pen.algae = 0.5; tint(b);
    const lx = R.range(-0.3, 0.3), lz = R.range(-0.3, 0.3);
    const top = [x + lx, y + h, z + lz];
    cord(b, spline([[x, y - 0.5, z], [x + lx * 0.3 + 0.05, y + h * 0.4, z + lz * 0.3], [x + lx * 0.7, y + h * 0.75, z + lz * 0.7 - 0.04], top], 6), (t) => 0.09 * (1 - t * 0.6) * (h / 2.5 + 0.4), { seg: 5, caps: true });
    return top;
  }
  const ropeB = (p) => { const b = chunk(p[0], p[2]); b.material('water_rope'); pen.algae = 0.3; pen.ground = null; return b; };
  const done = () => { pen.ground = G; pen.sway = 0; };

  /** A line rising from an anchor to something buoyant. */
  function tether(x, z, len, kind = R.pick([0, 0, 1, 2, 2, 3])) {
    const anchor = R() < 0.6 ? stake(x, z, R.range(1.2, 2.2)) : (() => { const y = G(x, z), b = stoneB(x, z); cobble(b, R, [x, y + 0.1, z], 0.45, { sub: 1 }); return [x, y + 0.35, z]; })();
    anchor[1] -= 0.2;
    const pull = len * R.range(0.15, 0.4), ph = R() * 6;
    const at = (t) => [anchor[0] + cur[0] * pull * t * t + Math.sin(t * 5 + ph) * 0.08, anchor[1] + len * t, anchor[2] + cur[1] * pull * t * t];
    const sw = (t) => t * Math.min(1, 0.4 + len * 0.1);
    let b = ropeB(anchor);
    const path = []; for (let i = 0; i <= 8; i++) path.push(at(i / 8));
    cord(b, path, 0.022, { seg: 3, sway: sw });
    const E = at(1); pen.sway = sw(1);
    b.material('water_husk'); pen.algae = 0.3; tint(b, 0.7, 1);
    const seed = R() * 20;
    if (kind === 0) {
      // cluster of gas bladders
      const n = R.int(2, 5);
      for (let i = 0; i < n; i++) {
        const r = R.range(0.18, 0.42), a = i * 2.4, o = i ? r * 1.3 : 0, c = [E[0] + Math.cos(a) * o, E[1] + r * 1.3 + i * 0.12, E[2] + Math.sin(a) * o];
        tint(b, 0.6, 1);
        lump(b, 2, (d) => { const k = 1 + 0.08 * Math.sin(Math.atan2(d[2], d[0]) * 7 + seed) - 0.35 * Math.max(0, -d[1]); return [c[0] + d[0] * r * k, c[1] + d[1] * r * 1.35, c[2] + d[2] * r * k]; }, { ao: (p, nn, d) => 0.6 + 0.4 * (d[1] * 0.5 + 0.5) });
      }
      if (R() < 0.45) { const s = pen.sway; glow([E[0], E[1] - 0.25, E[2]], 0.09); pen.sway = s; light([E[0], E[1] - 0.3, E[2]], 5, 10, COOL); }
    } else if (kind === 1) {
      // a bound, shrouded bundle with trailing limbs: something kept on a leash
      const s = R.range(0.55, 0.8), yaw = Math.atan2(cur[0], cur[1]) + R.range(-0.5, 0.5);
      const M = m4.compose([E[0], E[1] + 0.5 * s, E[2]], [-0.9, yaw, 0.2], s);
      b.color(0.5, 0.55, 0.5);
      lump(b, 2, (d) => { const k = 1 + n3(d[0] * 2 + seed, d[1] * 2, d[2] * 2, 2) * 0.2; return m4.transformPoint(M, [d[0] * 0.32 * k * (1 - d[2] * 0.3), d[1] * 0.28 * k, d[2] * 0.6]); });
      lump(b, 1, (d) => m4.transformPoint(M, [d[0] * 0.2, d[1] * 0.2 + 0.05, d[2] * 0.22 + 0.68]));
      for (const sd of [-1, 1]) cord(b, [m4.transformPoint(M, [sd * 0.08, 0.15, 0.75]), m4.transformPoint(M, [sd * 0.16, 0.38, 0.8])], (t) => 0.04 * (1 - t * 0.8), { seg: 4 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.283, p0 = m4.transformPoint(M, [Math.cos(a) * 0.15, Math.sin(a) * 0.12, -0.45]), l = R.range(0.8, 1.5) * s;
        const pts = [0, 0.25, 0.5, 0.75, 1].map((u) => [p0[0] + Math.cos(a) * 0.3 * u + cur[0] * u * l * 0.5 + Math.sin(u * 6 + i) * 0.1, p0[1] - u * l * 0.8, p0[2] + Math.sin(a) * 0.3 * u + cur[1] * u * l * 0.5]);
        cord(b, pts, (t) => 0.05 * s * (1 - t * 0.85), { seg: 4 });
      }
    } else if (kind === 2) {
      // string of floats and charms
      for (let i = 0; i < 6; i++) {
        const t = 0.35 + i * 0.13, p = at(t), r = 0.1 + i * 0.035; pen.sway = sw(t);
        b.material(i % 2 ? 'water_shell' : 'water_husk'); tint(b, 0.6, 1);
        lump(b, 1, (d) => [p[0] + d[0] * r, p[1] + d[1] * r * 1.3, p[2] + d[2] * r]);
      }
      pen.sway = sw(1); b.material('water_husk'); tint(b);
      lump(b, 2, (d) => [E[0] + d[0] * 0.4, E[1] + 0.5 + d[1] * 0.55, E[2] + d[2] * 0.4]);
    } else {
      // wicker trap or cage float
      b.material('water_stake');
      const c = [E[0], E[1] + 0.7, E[2]], r = R.range(0.45, 0.7);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; cord(b, [0, 0.2, 0.4, 0.6, 0.8, 1].map((u) => { const q = Math.sin(u * Math.PI) * r; return [c[0] + Math.cos(a) * q, c[1] + (u - 0.5) * r * 2.6, c[2] + Math.sin(a) * q]; }), 0.025, { seg: 3 }); }
      for (const u of [0.3, 0.55, 0.8]) { const q = Math.sin(u * Math.PI) * r, ring = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * 6.2832; ring.push([c[0] + Math.cos(a) * q, c[1] + (u - 0.5) * r * 2.6, c[2] + Math.sin(a) * q]); } cord(b, ring, 0.02, { seg: 3 }); }
      b.material('water_husk'); lump(b, 1, (d) => [c[0] + d[0] * r * 0.5, c[1] + r * 1.5 + d[1] * r * 0.5, c[2] + d[2] * r * 0.5]);
      if (R() < 0.6) { const s = pen.sway; glow(c, 0.1, [1, 0.85, 0.55]); pen.sway = s; light(c, 5, 11, WARM, { glint: 0.6 }); }
    }
    done();
    if (kind !== 1 && R() < 0.7) { const f = chunk(E[0], E[2], 'f'); for (let i = 0; i < 4; i++) { const a = i * 1.6, l = R.range(0.6, 1.4); strand(f, [0, 0.5, 1].map((u) => [E[0] + Math.cos(a) * 0.2 + cur[0] * u * 0.5, E[1] + 0.1 - u * l, E[2] + Math.sin(a) * 0.2 + cur[1] * u * 0.5]), 0.08, [Math.cos(a), 0, Math.sin(a)], sw(1), Math.min(1, sw(1) + 0.2)); } }
  }

  /** Sagging line strung between two points, hung with charms and weed. */
  function garland(p, q, sag = 1.2) {
    const len = v3.dist(p, q); if (len > 22 || len < 3) return;
    const at = (t) => { const m = v3.lerp(p, q, t); m[1] -= Math.sin(t * Math.PI) * sag; return m; };
    const sw = (t) => Math.sin(t * Math.PI) * 0.35;
    const b = ropeB(p);
    const path = []; for (let i = 0; i <= 12; i++) path.push(at(i / 12));
    cord(b, path, 0.025, { seg: 3, sway: sw });
    const n = Math.floor(len / 0.9);
    for (let i = 1; i < n; i++) {
      const t = (i + R.range(-0.3, 0.3)) / n, m = at(t), r = R();
      if (r < 0.4) {
        const l = R.range(0.3, 1.0), e = [m[0], m[1] - l, m[2]];
        b.material('water_rope'); b.color(1); cord(b, [m, e], 0.012, { seg: 3, sway: (u) => sw(t) + u * 0.2 });
        pen.sway = sw(t) + 0.2; b.material('water_shell'); tint(b, 0.6, 1);
        const s = R.range(0.06, 0.13);
        if (R() < 0.5) lump(b, 0, (d) => [e[0] + d[0] * s, e[1] + d[1] * s * 1.4, e[2] + d[2] * s]);
        else cord(b, [[e[0], e[1] + 0.05, e[2]], [e[0] + 0.03, e[1] - 0.3, e[2]]], (u) => 0.035 * (1 - u * 0.6), { seg: 4 });
        pen.sway = 0;
      } else if (r < 0.75) {
        const f = chunk(m[0], m[2], 'f'); const l = R.range(0.5, 1.6), d = v3.norm(v3.sub(q, p));
        strand(f, [0, 0.33, 0.66, 1].map((u) => [m[0] + cur[0] * u * 0.4, m[1] - u * l, m[2] + cur[1] * u * 0.4]), 0.14, d, sw(t), Math.min(1, sw(t) + 0.4));
      } else if (r < 0.8) { pen.sway = sw(t); glow([m[0], m[1] - 0.15, m[2]], 0.07); pen.sway = 0; }
    }
    done();
  }

  // =====================================================================
  // Gardens
  // =====================================================================
  function garden(x, z, r, yaw) {
    claim(x, z, r);
    const el = R.range(1.2, 1.8), c = Math.cos(yaw), s = Math.sin(yaw), seed = R() * 10;
    const at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
    const edge = (a) => 1 + 0.18 * Math.sin(a * 2 + seed) + 0.1 * Math.sin(a * 3 + seed * 2);
    const b = stoneB(x, z, 0.7);
    // broken kerb of set stones
    const n = Math.round(r * 7);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283; if (Math.sin(a * 2 + seed * 3) > 0.75 || R() < 0.15) continue;
      const e = edge(a), [px, pz] = at(Math.cos(a) * r * el * e, Math.sin(a) * r * e);
      tint(b, 0.6, 1);
      const k = R.range(0.25, 0.5);
      if (R() < 0.3) hewn(b, R, [px, G(px, pz) + 0.2, pz], [k, k * 1.3, k * 0.4], { rot: [R.range(-0.3, 0.3), -a + yaw + 1.57, 0], n: 1, taper: 0.3 });
      else cobble(b, R, [px, G(px, pz) + 0.05, pz], k, { sub: 1 });
    }
    // tended rows, each bed one crop
    const crops = [[A.sets.cropA, 1.2], [A.sets.cropB, 1.0], [A.sets.cropC, 1.0], [A.sets.pondS, 0.9], [A.sets.grassS, 1.1]];
    const rows = Math.max(3, Math.round((r * 2) / 1.0));
    let crop = R.pick(crops);
    for (let j = 0; j < rows; j++) {
      if (j % 2 === 0) crop = R.pick(crops);
      const v = lerp(-r, r, (j + 0.5) / rows) * 0.85;
      for (let u = -r * el; u <= r * el; u += R.range(0.55, 0.9)) {
        const a = Math.atan2(v / r, u / (r * el)), q = Math.hypot(u / (r * el), v / r);
        if (q > edge(a) * 0.85 || R() < 0.15) continue;
        const [px, pz] = at(u, v + Math.sin(u * 0.8 + seed) * 0.25);
        A.put(crop[0], px, pz, crop[1] * R.range(0.75, 1.25), { y: G(px, pz) });
      }
    }
    // a few marker poles with lines between them
    const poles = [];
    for (let i = 0; i < 3; i++) { const a = seed + i * 2.1 + R() * 0.5, [px, pz] = at(Math.cos(a) * r * el, Math.sin(a) * r); poles.push(stake(px, pz, R.range(2.2, 3.4))); }
    garland(poles[0], poles[1], 0.6);
    if (R() < 0.6) { const [px, pz] = at(0, 0); A.put(A.sets.glowS, px, pz, 0.8, { y: G(px, pz) }); }
  }

  // =====================================================================
  // Layout
  // =====================================================================
  const camL = [30, -3];                       // review viewpoint in layout coordinates
  const [camX, camZ] = L(...camL);
  claim(cx, cz, 11);
  // keep the sightline from the viewpoint and the merfolk gathering spot open
  for (let a = 12; a <= 32; a += 4) { const [x, z] = L(a, lerp(0, camL[1], a / 30)); claim(x, z, 3); }
  claim(cx + 5, cz - 20, 3); claim(cx + 9, cz - 13, 3);

  // idol and its debris
  const idolYaw = yawIn + 0.12;
  drift(cx - cur[0] * 2, cz - cur[1] * 2, 8.5, 2.4, 1.8);
  const [frX, frZ] = L(10, 6.5);
  drift(frX, frZ, 5, 1.0, 1.5); claim(frX, frZ, 5);

  // hamlets: [along, side, count]
  const hamlets = [[11, -12, 4, 'mound'], [4, 14, 3, 'mound'], [-5, -16, 4, 'spire'], [-12, 12, 4, 'barrow'], [-22, -5, 3, 'spire'], [27, 22, 3], [33, -28, 3], [-32, 36, 3], [0, 44, 3], [-10, -46, 3]];
  const plan = [];
  for (const [ha, hs, n, lead] of hamlets) {
    const [hx, hz] = L(ha + R.range(-2, 2), hs + R.range(-2, 2));
    const group = [];
    for (let tries = 0; tries < 60 && group.length < n; tries++) {
      const first = !group.length;
      const kind = first ? lead || (R() < 0.3 ? 'spire' : R() < 0.5 ? 'barrow' : 'mound') : R() < 0.65 ? 'mound' : R() < 0.7 ? 'barrow' : 'spire';
      const rad = kind === 'spire' ? R.range(2.2, 2.9) : first ? R.range(3.4, 4.2) : R.range(2.3, 3.4);
      const foot = kind === 'barrow' ? rad * 1.5 : rad * 1.15;
      let x, z;
      if (first) { const j = tries ? 1 + tries * 0.15 : 0; x = hx + R.range(-j, j); z = hz + R.range(-j, j); }
      else { const p = R.pick(group), a = R() * 6.283, d = p.foot + foot + R.range(0.3, 3.5); x = p.x + Math.cos(a) * d; z = p.z + Math.sin(a) * d; }
      if (!free(x, z, foot) || Math.hypot(x - cx, z - cz) > zone.radius * 0.85) continue;
      claim(x, z, foot);
      // doors turn loosely toward the idol or the heart of the hamlet
      const pick = R() < 0.4, [mx, mz] = lead ? L(ha + 8, 0) : [cx, cz];
      const tx = first || pick ? mx : hx, tz = first || pick ? mz : hz;
      const face = Math.atan2(tx - x, tz - z) + R.range(-0.5, 0.5) * (lead && first ? 0.5 : 1.4);
      const h = { x, z, rad, foot, kind, face, ruin: !first && R() < 0.3 ? R.range(0.4, 0.8) : 0, lit: (lead && first) || R() < (first ? 0.7 : 0.35) };
      group.push(h); plan.push(h);
      drift(x - Math.sin(face) * rad * 0.6, z - Math.cos(face) * rad * 0.6, foot * 1.1, R.range(0.35, 0.7));
    }
    if (group.length) group[0].group = group;
  }
  // loose dunes
  for (let i = 0; i < 26; i++) { const a = R() * 6.283, d = R.range(8, 55); const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (free(x, z, 2)) drift(x, z, R.range(3, 7), R.range(0.4, 1.1), R.range(1.5, 3)); }

  // ---- silt floor ----
  {
    const step = FS, N = FN, H = FH, K = new Float32Array((N + 1) * (N + 1));
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const x = cx - FLOOR + i * step, z = cz - FLOOR + j * step, k = floorK(x, z), q = j * (N + 1) + i;
      K[q] = k; H[q] = G0(x, z) + (k > 0 ? siltAt(x, z) * k : 0) - (1 - k) * 0.8 - 0.02;
    }
    baked = true;
    const C = 25;
    for (let cj = 0; cj < N; cj += C) for (let ci = 0; ci < N; ci += C) {
      const ni = Math.min(C, N - ci), nj = Math.min(C, N - cj);
      const b = chunk(cx - FLOOR + (ci + ni / 2) * step, cz - FLOOR + (cj + nj / 2) * step, 'g');
      b.material('water_silt'); pen.ground = null; pen.algae = 0;
      shell(b, ni, nj, (u, v, i, j) => [cx - FLOOR + (ci + i) * step, H[(cj + j) * (N + 1) + ci + i], cz - FLOOR + (cj + j) * step], {
        flip: true, skip: (u, v) => { const i = ci + Math.floor(u * ni), j = cj + Math.floor(v * nj); return K[j * (N + 1) + i] <= 0 && K[(j + 1) * (N + 1) + i + 1] <= 0; },
        attr: (u, v, p) => { let o = 1; for (const h of plan) { const d = Math.hypot(p[0] - h.x, p[2] - h.z) - h.rad; if (d < 3) o = Math.min(o, 0.45 + 0.55 * smoothstep(-0.5, 3, d)); } const d = Math.hypot(p[0] - cx, p[2] - cz); return Math.min(o, 0.5 + 0.5 * smoothstep(4, 10, d)); },
      });
      pen.ground = G;
    }
  }

  // ---- the idol ----
  {
    const y = G0(cx, cz) - 1.2, SC = 1.15;
    const b = chunk(cx, cz, 'i'); pen.siltH = 2.2;
    const M = m4.compose([cx, y, cz], idolYaw, SC), P = (p) => m4.transformPoint(M, p), Nn = (n) => v3.norm(m4.transformDir(M, n));
    const I = idol();
    I.S.mesh(b, P, Nn, (p, n, ao) => {
      const w = P(p), wn = Nn(n);
      const t = (0.8 + 0.15 * n3(p[0] * 0.3, p[1] * 0.3, p[2] * 0.3, 77)) * (0.55 + 0.45 * ao);
      b.color(t, t, t);
      pen.algae = clamp(0.15 + Math.max(0, wn[1]) * 0.7 + (1 - ao) * 0.5 + 0.35 * n3(p[0] * 0.25, p[1] * 0.15, p[2] * 0.25, 5) - (p[1] > 11 && n[2] > 0.3 ? 0.3 : 0), 0, 1);
      setPen(b, ao, w);
    });
    const F = idolFragment(), fy = G0(frX, frZ) - 0.5, M2 = m4.compose([frX, fy, frZ], [0.12, idolYaw + 1.9, 0.1]);
    pen.siltH = 1.6;
    F.mesh(b, (p) => m4.transformPoint(M2, p), (n) => m4.transformDir(M2, n), (p, n, ao) => { const w = m4.transformPoint(M2, p); b.color(0.85); pen.algae = clamp(0.4 + n[1] * 0.6, 0, 1); setPen(b, ao, w); });
    pen.algae = 0.6; pen.siltH = 0.9;
    // weed hanging from the ledges
    for (const l of I.ledges.filter((_, i) => i < 5 || i > 7)) {
      // settle onto the surface
      let q = l.slice(); for (let k = 0; k < 12 && I.S.at(q[0], q[1], q[2]) > 0.1; k++) q[1] -= 0.25;
      const w = P(q), o = v3.norm([l[0] * 0.5, 0, l[2] + 0.5]), ow = Nn(o);
      beard([w[0] + ow[0] * 0.3, w[1], w[2] + ow[2] * 0.3], [ow[0], ow[2]], R.range(2, 5), 7, 0.9, 0.3);
    }
    // one socket keeps a dying ember
    const e = P(I.eyes[0]);
    glow(e, 0.2, [0.45, 0.7, 0.75], 0.8);
    // cold raking light from high on one side; the rest is left to the murk
    light(P([-13, 25, 15]), 800, 70, COOL, { quiet: true, key: true });
    light(P([12, 22, -10]), 450, 55, COOL, { quiet: true, key: true });
    ctx.collision.addCylinder([cx, y, cz], 5.5, 23, { tag: 'water:statue' });
    ctx.collision.addCylinder([frX, fy, frZ], 3, 3, { tag: 'water:statue' });
    // offerings and votive stones at its foot, scattered without order
    for (let i = 0; i < 9; i++) {
      const a = idolYaw + R.range(-1.3, 1.3), d = R.range(8, 13), x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d;
      if (i % 3 === 0) menhir(x, z, R.range(1.2, 2.6), 0.3); else rubble(x, z, 1.2, 5, 0.45);
    }
    rubble(cx, cz, 9, 40, 0.9);
    for (const [a, s] of [[10.5, -2.5], [9.5, 1.5]]) {
      const [x, z] = L(a, s), g = G(x, z), sb = stoneB(x, z);
      flag(sb, R, [x, g + 0.25, z], 0.8, 0.6, { el: 1.2 });
      for (let k = 0; k < 5; k++) glow([x + R.range(-0.4, 0.4), g + 0.36, z + R.range(-0.3, 0.3)], R.range(0.05, 0.1), [1, 0.8, 0.5]);
      light([x, g + 1.2, z], 5, 10, WARM, { glint: 0.6 });
    }
  }

  // ---- dwellings ----
  const build = { mound, barrow, spire };
  for (const h of plan) {
    const r = build[h.kind](h.x, h.z, h.rad, h.face, h);
    Object.assign(h, r);
    homes.push([h.x, h.z, h.rad]);
    ctx.collision.addCylinder([h.x, G0(h.x, h.z) - 0.5, h.z], h.rad, h.H, { tag: 'water:dwelling' });
  }
  for (const h of plan) if (h.group) light([h.x - 6, h.top[1] + 9, h.z - 4], 40, 26, COOL, { quiet: true, fill: true });
  for (let i = 0; i < 4; i++) {
    const h = plan[i * 5]; if (!h) break;
    const a = i * 1.7, x = h.x + Math.cos(a) * (h.rad + 3), z = h.z + Math.sin(a) * (h.rad + 3);
    const top = stake(x, z, 1.6), b = ropeB(top);
    cord(b, spline([top, [x + 0.6, top[1] - 0.9, z + 0.3], [x + 1.4, G(x + 1.4, z + 0.5) + 0.05, z + 0.5], [x + 2.2, G(x + 2.2, z) + 0.05, z]], 8), 0.025, { seg: 3 });
    done(); claim(x, z, 2);
  }

  // ---- gardens beside the hamlets ----
  let gardens = 0;
  const tryGarden = (x, z, r, force) => { if (!force && !free(x, z, r * 1.3)) return false; garden(x, z, r, R() * 3.14); gardens++; return true; };
  for (const [a, s, r] of [[19, 6.5, 3.0], [20, -13, 2.8], [1, -11.5, 2.4]]) { const [x, z] = L(a, s); if (!plan.some((h) => Math.hypot(h.x - x, h.z - z) < h.foot + r)) tryGarden(x, z, r, true); }
  for (const h of plan) {
    if (!h.group || gardens > 11) continue;
    for (let k = 0; k < 10; k++) { const a = R() * 6.283, r = R.range(2.5, 4), d = h.foot + r * 1.5 + 1; if (tryGarden(h.x + Math.cos(a) * d, h.z + Math.sin(a) * d, r)) break; }
  }

  // ---- tethers and lines ----
  for (const [a, s, len, k] of [[17, -7.5, 5, 0], [12, 11, 7, 1], [3, -10, 8, 3], [15, -6.5, 3, 2], [20, -9.5, 3.6, 3], [-2, 10, 10, 0], [12, 15, 9, 2]]) { const [x, z] = L(a, s); tether(x, z, len, k); }
  for (const h of plan) {
    if (R() < 0.55) { const a = h.face + R.sign() * R.range(0.6, 1.4), d = h.foot + R.range(1, 2.5); tether(h.x + Math.sin(a) * d, h.z + Math.cos(a) * d, R.range(3, 9)); }
    if (h.group) for (let i = 1; i < h.group.length; i++) {
      const o = h.group[i]; if (h.ruin || o.ruin || R() < 0.3) continue;
      garland([h.top[0], h.top[1] - 0.6, h.top[2]], [o.top[0], o.top[1] - 0.4, o.top[2]], R.range(0.6, 1.4));
    }
    // weed crowding the back walls
    for (let i = 0; i < 4; i++) { const a = h.face + R.range(1.2, 5), d = h.foot + R.range(0, 1.5), x = h.x + Math.sin(a) * d, z = h.z + Math.cos(a) * d; A.put(R() < 0.5 ? A.sets.tallGrass : A.sets.grassS, x, z, R.range(0.6, 1.1), { y: G(x, z) }); }
  }

  // ---- remnants of paving: broken flags in loose patches, mostly swallowed by silt ----
  {
    const patches = [[15, -2, 4.5], [22, -3, 3.5], [8, -7, 3], [-12, 6, 5], [-2, 12, 3], [30, -8, 3]];
    for (const [a, s, r] of patches) {
      const [px, pz] = L(a, s), b = stoneB(px, pz, 0.5); pen.siltH = 0.25;
      const n = Math.round(r * r * 0.6), placed = [];
      for (let i = 0; i < n * 2 && placed.length < n; i++) {
        const an = R() * 6.283, d = Math.sqrt(R()) * r, x = px + Math.cos(an) * d * 1.3, z = pz + Math.sin(an) * d;
        const k = R.range(0.35, 1.1) * (1 - (d / r) * 0.4);
        if (placed.some((q) => Math.hypot(q[0] - x, q[1] - z) < (q[2] + k) * 1.05)) continue;
        if (noise2(x * 0.3, z * 0.3, 12) < -0.15) continue;
        placed.push([x, z, k]); tint(b, 0.55, 0.95);
        flag(b, R, [x, G(x, z) + R.range(-0.02, 0.1), z], k, 0.4, { tilt: [R.range(-0.12, 0.12), R.range(-0.12, 0.12)] });
      }
    }
    pen.siltH = 0.9;
  }

  // ---- standing stones: a broken processional line and strays ----
  for (const [a, s, hh] of [[16, -10, 3.0], [13, 3.5, 1.8], [23, 1.5, 0], [24, -6.5, 0], [10, 13, 5], [25.5, 3, 1.3]]) { const [x, z] = L(a, s); if (hh) menhir(x, z, hh, 0.18); else rubble(x, z, 1.5, 7, 0.5); }
  for (let i = 4; i < 12; i++) {
    const a = 16 + i * 5.5 + R.range(-1.5, 1.5), s = (i % 2 ? 1 : -1) * R.range(5.5, 8) - a * 0.2;
    const [x, z] = L(a, s);
    if (taken.some((t, k) => (k === 0 || k > 8) && Math.hypot(t[0] - x, t[1] - z) < t[2] + 0.5)) continue;
    const r = R();
    if (r < 0.3) fallen(x, z, R.range(4, 7)); else menhir(x, z, r < 0.55 ? R.range(1.5, 2.5) : R.range(4, 8), R.range(0.05, 0.3));
  }
  // a toppled gateway off to one side
  {
    const [x, z] = L(-16, -10), yaw = yawIn + 0.8, ax = Math.cos(yaw), az = -Math.sin(yaw), b = stoneB(x, z, 0.8); pen.siltH = 1.5;
    const y = G0(x, z);
    hewn(b, R, [x - ax * 3, y + 3.5, z - az * 3], [1.0, 4.5, 0.8], { rot: [0.05, yaw, 0.06], seg: [2, 6, 2], taper: 0.2, chip: 0.3, rough: 0.1 });
    hewn(b, R, [x + ax * 3, y + 1.5, z + az * 3], [1.0, 2.5, 0.8], { rot: [0, yaw, -0.1], seg: [2, 4, 2], top: 0.4, chip: 0.4, rough: 0.1 });
    hewn(b, R, [x, y + 5.6, z], [4.6, 0.7, 0.9], { rot: [0, yaw, -0.52], seg: [6, 2, 2], chip: 0.3, rough: 0.1 });
    beard([x - ax * 1.5, y + 6, z - az * 1.5], [-az, ax], 3.5, 10, 1.5, 0.3);
  }
  for (let i = 0; i < 16; i++) {
    const a = R() * 6.283, d = R.range(14, zone.radius), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (!free(x, z, 1.5)) continue;
    if (R() < 0.4) fallen(x, z, R.range(3, 7)); else menhir(x, z, R.range(2.5, 8), R.range(0.05, 0.35));
    if (R() < 0.5) rubble(x, z, 2.5, 8, 0.5);
  }
  // scattered shingle in drifts
  for (let i = 0; i < 30; i++) { const a = R() * 6.283, d = R.range(10, 58); rubble(cx + Math.cos(a) * d, cz + Math.sin(a) * d, R.range(1, 3), R.int(4, 9), R.range(0.15, 0.4)); }

  // ---- wild growth and outlying crags ----
  for (let i = 0; i < 46; i++) {
    const a = R() * 6.283, d = R.range(16, zone.radius * 1.15), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (!free(x, z, 2)) continue;
    const kind = R.pick([A.sets.tallGrass, A.sets.tallGrass, A.sets.kelpS2, A.sets.grassS, A.sets.kelpS]);
    if (kind === A.sets.kelpS && d < 35) continue;
    A.cluster(x, z, R.int(4, 10), 3, (px, pz) => A.put(kind, px, pz, R.range(0.6, 1.3), { y: G(px, pz) }));
    if (R() < 0.2) A.put(A.sets.glowS, x, z, R.range(0.7, 1.1), { y: G(x, z) });
  }
  for (let i = 0; i < 22; i++) {
    const a = R() * 6.283, d = R.range(zone.radius * 0.7, zone.radius * 1.25), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (!free(x, z, 4)) continue;
    const s = R.range(2, 6); A.putRock(x, z, s); A.cluster(x, z, 3, s * 1.5, (px, pz) => A.putRock(px, pz, s * R.range(0.2, 0.5)));
  }
  for (const [a, s] of [[25, -11], [25, 8], [14, 14], [-1, -12], [-9, 9], [-12, -8]]) { const [x, z] = L(a, s); A.cluster(x, z, 5, 1.5, (px, pz) => A.put(A.sets.tallGrass, px, pz, R.range(0.6, 1.1), { y: G(px, pz) })); }
  // tall weed behind the idol closes the backdrop
  for (let i = 0; i < 24; i++) { const [x, z] = L(R.range(-40, -16), R.range(-30, 30)); if (free(x, z, 1)) A.put(A.sets.kelpS, x, z, R.range(0.9, 1.6), { y: G(x, z) }); }
  pen.ground = null;

  // ---- bake lamplight into the vertices (cool and warm channels) ----
  let verts = 0;
  for (const b of chunks.values()) {
    verts += b.vcount;
    const f = b.f32; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0; i < b.vcount; i++) { const o = i * 16; x0 = Math.min(x0, f[o]); x1 = Math.max(x1, f[o]); z0 = Math.min(z0, f[o + 2]); z1 = Math.max(z1, f[o + 2]); }
    const near = lights.filter((l) => l.p[0] > x0 - l.r && l.p[0] < x1 + l.r && l.p[2] > z0 - l.r && l.p[2] < z1 + l.r);
    const soft = b.kind === 'f';
    for (const l of near) {
      if ((l.key || l.fill) && b.kind === 'g') continue;
      if (l.fill && b.kind === 'i') continue;
      const warm = l.c[0] > l.c[1], r2 = l.r * l.r, ch = warm ? 15 : 14, gain = l.key && b.kind !== 'i' ? 0.25 : 1;
      for (let i = 0; i < b.vcount; i++) {
        const o = i * 16, dx = l.p[0] - f[o], dy = l.p[1] - f[o + 1], dz = l.p[2] - f[o + 2], d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= r2) continue;
        const d = Math.sqrt(d2) + 1e-4, x = d2 / r2, win = (1 - x * x) ** 2;
        const nd = (dx * f[o + 4] + dy * f[o + 5] + dz * f[o + 6]) / d;
        const lam = soft ? 0.6 : l.key ? Math.max(0, nd) ** 1.5 : l.fill ? Math.max(0, nd) : Math.max(0, nd * 0.75 + 0.25);
        f[o + ch] += ((l.i * gain * win) / (d2 + 1.5) / Math.PI) * lam;
      }
    }
  }
  const batches = [...chunks.values()].filter((b) => b.icount).map((b, i) => ctx.scene.add(b, { name: 'water.village' + i, castShadow: false, layers: 'noReflect', maxDistance: b.kind === 'f' ? 90 : 200, boundsPadding: 1 }));
  const glints = lights.filter((l) => !l.quiet).map((l) => { const k = l.i * 0.8 * (l.glint ?? 1); return { x: l.p[0], y: l.p[1], z: l.p[2], r: l.c[0] * k, g: l.c[1] * k, b: l.c[2] * k, size: 0.4, d: 0 }; });
  return {
    batches, homes, verts, plan,
    view: { position: [camX, G(camX, camZ) + 4.5, camZ], target: [cx + rx * 0.5, G0(cx, cz) + 8.8, cz + rz * 0.5] },
    update(vis) {
      const c = ctx.camera.position;
      if (vis && Math.hypot(c[0] - cx, c[2] - cz) < 220) for (const g of glints) { g.d = Math.hypot(g.x - c[0], g.y - c[1], g.z - c[2]); if (g.d < 70) W.staticGlints.push(g); }
    },
  };
}

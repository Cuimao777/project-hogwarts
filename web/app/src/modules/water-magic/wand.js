// First-person wand: carved walnut with a silver inlay, optional gloved hand, spring-driven sway and recoil.
import { v3, m4, Q, clamp, saturate, lerp, smoothstep, damp, TAU, noise2, Spring3, easeOut, easeInOut } from './util.js';
import { K, pen, revolve, sweep, smoothProf, ellipsoid, torus } from './model.js';

const LEN = 0.37, GRIP = 0.075; // model built along +Y from the pommel; grip centre at GRIP

// shaft centreline wander
const wander = (y) => { const k = smoothstep(0.13, 0.37, y); return [Math.sin(y * 21 + 1) * 0.0016 * k + noise2(y * 9, 3.3) * 0.002 * k, Math.cos(y * 17) * 0.0013 * k]; };
const shaftR = (y) => { const u = saturate((y - 0.135) / (LEN - 0.135)); return lerp(0.0082, 0.0036, u ** 0.85) + 0.0009 * Math.exp(-(((y - 0.215) / 0.008) ** 2)) + 0.0006 * Math.exp(-(((y - 0.29) / 0.006) ** 2)); };

function buildWand(ctx) {
  const b = ctx.mesh(30000); b.material('magic_wand');
  // local: wand points down -Z, grip at origin. model (x,y,z) -> (x, z, -(y-GRIP)) ... rotate -90 about X maps +Y to -Z.
  b.push(m4.compose([0, 0, GRIP], [-Math.PI / 2, 0, 0]));
  const wood = [0.115, 0.058, 0.03], dark = [0.06, 0.03, 0.018], pale = [0.2, 0.12, 0.065], silver = [0.75, 0.72, 0.66];

  // pommel: fluted bud
  pen(b, K.WOOD, dark);
  const pom = smoothProf([[0.0005, 0.0], [0.006, 0.002], [0.0105, 0.008], [0.0122, 0.015], [0.0105, 0.022], [0.0082, 0.026]], 28);
  revolve(b, pom, { seg: 64, mod: (a, y, u) => 1 + 0.07 * Math.cos(a * 8 + u * 2.5) * Math.sin(u * Math.PI), onV: (b, s, u, p, a) => { const c = Math.cos(a * 8 + u * 2.5); b.extra(0.75 + 0.25 * c, 0, saturate(c) * 0.7, saturate(-c) * 0.5); } });
  pen(b, K.METAL, silver, 0, 0.3);
  revolve(b, smoothProf([[0.0004, -0.0035], [0.003, -0.0025], [0.0045, 0.0], [0.0052, 0.0022]], 8), { seg: 24 });
  const bead = (y, r, h, c = silver, kind = K.METAL) => { pen(b, kind, c, 0, 0.4); revolve(b, [[r * 0.9, y - h], [r, y - h * 0.7], [r * 1.06, y - h * 0.3], [r * 1.07, y], [r * 1.06, y + h * 0.3], [r, y + h * 0.7], [r * 0.9, y + h]], { seg: 40 }); };
  bead(0.0275, 0.0098, 0.0022);

  // grip: twisted rope carving
  pen(b, K.WOOD, wood);
  const gp = []; for (let i = 0; i <= 90; i++) { const u = i / 90, y = lerp(0.029, 0.118, u); gp.push([0.0098 + 0.0016 * Math.sin(u * Math.PI) - 0.0012 * Math.exp(-(((u - 0.72) / 0.12) ** 2)) + 0.0006 * Math.cos(u * 9), y]); }
  const twist = (a, u) => { const ph = a * 5 + u * 13; const lobe = Math.abs(Math.sin(ph * 0.5)); return lobe; };
  revolve(b, gp, { seg: 80, mod: (a, y, u) => { const f = smoothstep(0, 0.08, u) * smoothstep(1, 0.92, u); const l = twist(a, u); const fine = Math.sin(a * 20 - u * 60) * 0.012; return 1 + f * (0.13 * Math.sqrt(l) - 0.08 + fine * l); },
    onV: (b, s, u, p, a) => { const f = smoothstep(0, 0.08, u) * smoothstep(1, 0.92, u), l = twist(a, u); b.extra(1 - f * 0.5 * (1 - l), 0, f * smoothstep(0.7, 1, l) * 0.8, f * (1 - smoothstep(0, 0.5, l)) * 0.8); } });

  // collar
  pen(b, K.WOOD, dark, 0, 0.3);
  revolve(b, [[0.0095, 0.117], [0.0118, 0.1185], [0.0128, 0.121], [0.0128, 0.1235], [0.0112, 0.125], [0.0100, 0.1255], [0.0104, 0.127], [0.0112, 0.1285], [0.0104, 0.130], [0.0092, 0.131], [0.0086, 0.136]], { seg: 48 });
  bead(0.1222, 0.0129, 0.0011);
  pen(b, K.INLAY, silver); revolve(b, [[0.0099, 0.1248], [0.0106, 0.1252], [0.0106, 0.1262], [0.0101, 0.1266]], { seg: 48 });
  // tiny studs around the collar
  pen(b, K.METAL, silver, 0, 0.5);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; ellipsoid(b, [Math.cos(a) * 0.0112, 0.1285, -Math.sin(a) * 0.0112], [0.0011, 0.0011, 0.0011], 8, 5); }

  // shaft with carved spiral groove and organic knots
  pen(b, K.WOOD, [0.14, 0.075, 0.04]);
  const sp = []; const N = 220; for (let i = 0; i <= N; i++) { const y = lerp(0.134, LEN - 0.004, i / N); sp.push([shaftR(y), y]); }
  for (let i = 1; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; sp.push([Math.max(0.0002, shaftR(LEN - 0.004) * Math.cos(a)), LEN - 0.004 + Math.sin(a) * 0.004]); }
  // a single meandering vine carved along the shaft, with a fainter companion
  const vine = (y, k) => { const u = (y - 0.134); return u * 26 + Math.sin(u * 70 + k * 2) * 0.35 + k * Math.PI; };
  const groove = (a, y) => { let g = 0; for (let k = 0; k < 2; k++) { const d = Math.abs(Math.atan2(Math.sin(a - vine(y, k)), Math.cos(a - vine(y, k)))); g = Math.max(g, (1 - smoothstep(0.0, 0.3, d)) * (k ? 0.7 : 1)); } return g * smoothstep(0.136, 0.15, y) * smoothstep(0.27, 0.21, y); };
  const knot = (a, y) => { let k = 0; for (const [ka, ky, s] of [[1.0, 0.215, 1], [3.6, 0.29, 0.8], [5.0, 0.18, 0.6], [2.2, 0.33, 0.5]]) { const da = Math.atan2(Math.sin(a - ka), Math.cos(a - ka)); k += s * Math.exp(-(da * da) / 0.5 - ((y - ky) ** 2) / 0.00004); } return k; };
  const v0 = b.vcount;
  revolve(b, sp, { seg: 48, mod: (a, y) => 1 - 0.16 * groove(a, y) + 0.22 * knot(a, y) + 0.035 * noise2(Math.cos(a) * 1.5 + y * 30, Math.sin(a) * 1.5) + 0.02 * Math.sin(a * 7 + y * 20),
    onV: (b, s, u, p, a) => { const g = groove(a, p[1]), k = knot(a, p[1]); const c = v3.lerp([0.15, 0.08, 0.042], pale, smoothstep(0.2, 0.37, p[1]) * 0.6); const cc = v3.scale(c, 1 - 0.45 * saturate(k)); b.color(cc[0], cc[1], cc[2]); b.extra(1 - g * 0.5, 0, 0.25 * smoothstep(0.25, 0.37, p[1]), g * 0.7); } });
  // inlaid silver threads lying in the grooves
  pen(b, K.INLAY, [0.42, 0.36, 0.27]);
  for (let k = 0; k < 2; k++) {
    const pts = []; for (let i = 0; i <= 120; i++) { const y = lerp(0.142, k ? 0.22 : 0.26, i / 120), a = vine(y, k), r = shaftR(y) * (1 - 0.16 * groove(a, y)) + 0.00015; pts.push([Math.cos(a) * r, y, -Math.sin(a) * r]); }
    sweep(b, pts, (t) => (k ? 0.00028 : 0.0004) * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) ** 0.5 + 0.00005, { seg: 5, caps: false });
  }
  // small carved leaves budding off the vine
  for (let i = 0; i < 9; i++) { const y = 0.152 + i * 0.011, a = vine(y, 0) + (i % 2 ? 0.55 : -0.55), r = shaftR(y) * 0.99; ellipsoid(b, [Math.cos(a) * r, y + 0.002, -Math.sin(a) * r], [0.0006, 0.0016 * (1 - i / 14), 0.0006], 8, 5); }
  // apply wander to shaft verts (already transformed: model y -> local -z)
  b.displace((p) => { const y = GRIP - p[2]; const w = wander(y); return [p[0] + w[0], p[1] + w[1], p[2]]; }, v0);
  b.pop();
  return b;
}

function buildHand(ctx) {
  // Right hand in a dark leather glove, pencil grip. Wand axis = -Z, +Y up, +X right.
  const b = ctx.mesh(20000); b.material('magic_wand');
  const glove = [0.045, 0.03, 0.022], glove2 = [0.06, 0.04, 0.028];
  pen(b, K.LEATHER, glove);
  const R = 0.0115;
  const finger = (pts, r0, r1) => {
    const path = []; const n = 16;
    for (let i = 0; i <= n; i++) path.push(cr(pts, i / n));
    // rounded tip
    const T = v3.norm(v3.sub(path[n], path[n - 1]));
    for (let i = 1; i <= 4; i++) path.push(v3.mad(path[n], T, (r1 * i) / 4));
    sweep(b, path, (t) => { const L = 1; const tipT = 0.9; let r = lerp(r0, r1, t / tipT); r *= 1 + 0.07 * Math.sin(t * 16); if (t > tipT) r = r1 * Math.sqrt(Math.max(0.02, 1 - ((t - tipT) / (1 - tipT)) ** 2)); return [r, r * 0.92]; }, { seg: 14, caps: false,
      onV: (b, t) => b.extra(0.7 + 0.3 * Math.sin(Math.min(1, t * 1.2) * Math.PI), 0, 0.25 * Math.max(0, Math.sin(t * 16)), 0) });
  };
  // around-the-wand helper: angle 0 = +X (right), 90 = top, 180 = left, 270 = bottom
  const A = (deg, z, out) => { const a = (deg * Math.PI) / 180, r = R + out; return [Math.cos(a) * r, Math.sin(a) * r, z]; };
  // index finger extended along the top-right of the shaft
  finger([[0.030, -0.004, 0.030], [0.022, 0.006, 0.004], A(40, -0.022, 0.0085), A(55, -0.045, 0.0075), A(62, -0.058, 0.0068)], 0.0098, 0.0074);
  // middle, ring, little curl under and around to the left
  const curl = (z, r, reach, kx) => finger([[kx, -0.012 - (z) * 0.3, z + 0.022], A(-35, z + 0.004, r + 0.006), A(-95, z - 0.004, r), A(-150, z - 0.006, r * 0.95), A(-150 - reach, z - 0.004, r * 0.9)], r * 1.12, r * 0.86);
  curl(0.000, 0.0088, 45, 0.034); curl(0.019, 0.0084, 50, 0.034); curl(0.037, 0.0074, 45, 0.031);
  // thumb along the left side
  finger([[0.022, -0.030, 0.062], [0.004, -0.022, 0.040], A(200, 0.012, 0.012), A(178, -0.012, 0.0095), A(165, -0.030, 0.0085)], 0.0125, 0.0085);
  // palm / back of hand
  pen(b, K.LEATHER, glove2);
  const palm = [[0.030, -0.010, 0.012], [0.033, -0.016, 0.035], [0.034, -0.026, 0.062], [0.036, -0.036, 0.088], [0.040, -0.046, 0.11]].map((p) => p);
  const pp = []; for (let i = 0; i <= 14; i++) pp.push(cr(palm, i / 14));
  sweep(b, pp, (t) => { const w = 0.012 + 0.026 * Math.sin(Math.min(1, t * 2.2) * Math.PI / 2) * (1 - 0.25 * smoothstep(0.5, 1, t)); const th = 0.008 + 0.009 * Math.sin(Math.min(1, t * 2.5) * Math.PI / 2) + 0.004 * t; return [w, th]; },
    { seg: 20, up: v3.norm([0.8, 0.6, 0.1]), onV: (b, t, s) => b.extra(0.85, 0, 0.15, 0) });
  // thenar mass filling between thumb and palm
  ellipsoid(b, [0.022, -0.030, 0.052], [0.016, 0.014, 0.026], 16, 10);
  ellipsoid(b, [0.027, -0.022, 0.030], [0.013, 0.016, 0.026], 16, 10);
  // glove cuff
  pen(b, K.LEATHER, [0.035, 0.024, 0.018], 0, 0.2);
  const armDir = v3.norm([0.22, -0.42, 0.88]), w0 = [0.039, -0.044, 0.104];
  const along = (d) => v3.mad(w0, armDir, d);
  sweep(b, [along(-0.012), along(0.0), along(0.02), along(0.045), along(0.06)], (t) => { const r = lerp(0.027, 0.036, t); return [r * 1.1, r * 0.9]; }, { seg: 24, up: [0.3, 1, 0.3] });
  pen(b, K.METAL, [0.6, 0.45, 0.22], 0, 0.4);
  // sleeve of a heavy wool robe
  pen(b, K.CLOTH, [0.018, 0.018, 0.022]);
  const sl = []; for (let i = 0; i <= 24; i++) { const t = i / 24; sl.push(v3.add(along(0.03 + t * 0.5), [0, -0.012 * t - 0.01, 0])); }
  const folds = (a, t) => 1 + 0.06 * Math.sin(a * 5 + t * 7) + 0.04 * Math.sin(a * 9 - t * 13) + 0.05 * Math.sin(t * 30 + a * 2) * (1 - t);
  sweep(b, sl, (t) => { const r = lerp(0.052, 0.07, t) + 0.006 * Math.exp(-t * 12); return [r, r * 1.05]; }, { seg: 40, up: [0, 1, 0], caps: false, shape: folds, onV: (b, t, s) => { const f = folds(s * TAU, t); b.extra(clamp(0.4 + (f - 0.9) * 4, 0.4, 1), 0, 0, 0); } });
  // inner lining and cuff rim
  pen(b, K.CLOTH, [0.09, 0.012, 0.012]);
  const rim = sl[0];
  sweep(b, [along(0.075), along(0.05), v3.add(along(0.031), [0, -0.01, 0])].map((p, i) => (i < 2 ? v3.add(p, [0, -0.01, 0]) : p)), (t) => { const r = lerp(0.04, 0.057, t); return [r, r * 1.05]; }, { seg: 40, up: [0, 1, 0], caps: false, shape: (a, t) => lerp(1, folds(a, 0), t) });
  return b;
}
function cr(P, t) {
  const n = P.length - 1, f = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i;
  const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n, i + 2)];
  return [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u));
}

// Gesture offsets: [x, y, z, pitch, yaw, roll] in camera space, keyed over the cast.
const GESTURES = {
  flick: { wind: [0.02, 0.05, 0.04, 0.45, -0.1, -0.2], hit: [-0.03, -0.01, -0.07, -0.12, 0.12, 0.1] },
  thrust: { wind: [0.01, 0.0, 0.08, 0.12, 0, 0], hit: [-0.04, 0.02, -0.12, -0.02, 0.12, 0] },
  lift: { wind: [0, -0.04, 0.02, -0.2, 0, 0], hit: [-0.02, 0.06, -0.04, 0.35, 0.05, 0] },
  pull: { wind: [-0.03, 0.02, -0.09, 0.0, 0.1, 0], hit: [0.03, 0.03, 0.08, 0.4, -0.1, -0.3] },
  sweep: { wind: [0.07, 0.03, 0.03, 0.25, -0.45, -0.4], hit: [-0.10, 0.0, -0.06, 0.0, 0.55, 0.4] },
  raise: { wind: [0, -0.03, 0.03, -0.1, 0, 0], hit: [-0.05, 0.10, -0.06, 0.85, 0.15, 0] },
  skyward: { wind: [0.01, -0.04, 0.05, -0.15, 0, -0.1], hit: [-0.03, 0.03, -0.08, 0.22, 0.1, 0] },
  circle: { wind: [0.03, 0.04, 0.02, 0.3, -0.25, -0.3], hit: [-0.03, 0.0, -0.06, 0.05, 0.15, 0.5] },
  tap: { wind: [0, 0.02, 0.02, 0.2, 0, 0], hit: [-0.01, 0.0, -0.03, -0.05, 0.05, 0] },
};

export class Wand {
  constructor(M) {
    this.M = M; this.ctx = M.ctx;
    const opt = { name: 'magic_wand', dynamic: true, castShadow: false, layers: 'noReflect', noCull: true, visible: false };
    this.batch = this.ctx.scene.add(buildWand(this.ctx), opt);
    this.hand = this.ctx.scene.add(buildHand(this.ctx), { ...opt, name: 'magic_hand' });
    this.showHand = this.ctx.params.has('hand') && this.ctx.params.get('hand') !== '0';
    this.visible = false; this.raise = 0;
    this.off = new Spring3(); this.rot = new Spring3();
    this.tip = [0, 0, 0]; this.base = [0, 0, 0]; this.dir = [0, 0, -1];
    this.glow = 0; this.glowT = 0; this.hue = 0;
    this.g = null; this.t = 0; this.prev = null; this.sway = [0, 0]; this.bob = 0; this.bobAmt = 0;
    this.aim = null; this.aimW = 0; this.hold = 0; this.m = m4.create();
    this.retract = 0;
  }
  get tipFn() { return () => this.tip; }

  /** Play a casting gesture. wind = anticipation seconds. */
  gesture(name = 'flick', wind = 0.25, power = 1, hue = 0) { this.g = { G: GESTURES[name] || GESTURES.flick, t: 0, wind: Math.max(0.05, wind), power, fired: false }; this.glowT = 1; this.hue = hue; }
  setVisible(v) { this.want = v; }

  /** Camera-space rest pose -> world. */
  update(dt, frozen) {
    const cam = this.ctx.camera;
    if (frozen) { // keep the wand where it was; hide if the observer leaves the body? It stays in the world as a frozen object.
      return;
    }
    this.t += dt;
    this.raise = damp(this.raise, this.want ? 1 : 0, this.want ? 7 : 10, dt);
    if (this.snap) { this.raise = this.want ? 1 : 0; this.snap = false; }
    const vis = this.raise > 0.02;
    if (vis !== this.visible || this._hv !== this.showHand) { this.visible = vis; this._hv = this.showHand; this.batch.visible = vis; this.hand.visible = vis && this.showHand; }

    const f = cam.forward, cp = cam.position; let r = cam.right, u = cam.up;
    if (cam.roll) { const c = Math.cos(cam.roll), s = Math.sin(cam.roll), u2 = v3.add(v3.scale(u, c), v3.scale(r, s)); r = v3.cross(f, u2); u = u2; }
    // look sway & walk bob
    if (this.prev && dt > 0) {
      let dyaw = cam.yaw - this.prev.yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      const dp = cam.pitch - this.prev.pitch, mv = v3.dist(cp, this.prev.p) / dt;
      if (Math.abs(dyaw) < 0.5 && mv < 60) {
        this.sway[0] = damp(this.sway[0], clamp(dyaw / dt * 0.012, -0.04, 0.04), 10, dt);
        this.sway[1] = damp(this.sway[1], clamp(-dp / dt * 0.012, -0.04, 0.04), 10, dt);
        this.bobAmt = damp(this.bobAmt, saturate(mv / 4) * (mv < 12 ? 1 : 0.3), 6, dt);
        this.bob += dt * (4 + Math.min(mv, 8) * 1.3);
      }
    }
    this.prev = { yaw: cam.yaw, pitch: cam.pitch, p: cp.slice() };

    // gesture
    let to = [0, 0, 0], tr = [0, 0, 0], k = 160, z = 0.75;
    const g = this.g;
    if (g) {
      g.t += dt;
      const P = g.power;
      if (g.t < g.wind) { const w = g.G.wind; to = w.slice(0, 3).map((x) => x * P); tr = w.slice(3).map((x) => x * P); k = 220; z = 0.9; }
      else {
        if (!g.fired) { g.fired = true; const h = g.G.hit; for (let i = 0; i < 3; i++) { this.off.v[i] += (h[i] - g.G.wind[i]) * 28 * P; this.rot.v[i] += (h[i + 3] - g.G.wind[i + 3]) * 28 * P; } this.glow = 1.6; }
        const hold = g.t - g.wind;
        if (hold < 0.16) { const h = g.G.hit; to = h.slice(0, 3).map((x) => x * P); tr = h.slice(3).map((x) => x * P); k = 500; z = 0.6; }
        else { k = 90; z = 0.55; this.glowT = 0; if (hold > 1.2) this.g = null; }
      }
    }
    if (this.hold > 0) { to = [to[0] - 0.03, to[1] + 0.03 + Math.sin(this.t * 3) * 0.004, to[2] - 0.05]; tr = [tr[0] + 0.12, tr[1] + 0.1, tr[2] + Math.sin(this.t * 2.1) * 0.08]; }
    if (dt > 0) { this.off.step(to, k, z, dt); this.rot.step(tr, k, z, dt); }
    this.glow = damp(this.glow, Math.max(this.glowT * 0.8, this.hold * 0.7, this.idleGlow || 0), this.glowT > this.glow ? 12 : 3.5, dt);

    // keep out of walls
    let near = 0;
    if (vis) { const h = this.M.world.ray(cp, f, 0.75); if (h) near = saturate(1 - (h.distance - 0.25) / 0.5); }
    this.retract = damp(this.retract, near, 10, dt);

    const t = this.t, br = Math.sin(t * 1.6) * 0.0025, aspect = clamp(cam.aspect / 1.78, 0.6, 1.2);
    const fovK = Math.tan((cam.fov * Math.PI) / 360) / Math.tan((55 * Math.PI) / 360);
    const low = (1 - easeOut(this.raise)) ;
    const bare = this.showHand ? 0 : 1;
    const px = ((0.165 + bare * 0.012) * aspect + this.sway[0] + Math.sin(this.bob) * 0.006 * this.bobAmt) * fovK + this.off.x[0];
    const py = (-0.165 - bare * 0.012 + br + this.sway[1] + Math.abs(Math.cos(this.bob)) * 0.007 * this.bobAmt) * fovK + this.off.x[1] - low * 0.25 - this.retract * 0.03;
    const pz = 0.36 - bare * 0.05 - this.off.x[2] * -1 - this.retract * 0.12;
    // rest orientation: tip toward the centre of the screen, slightly up
    let pitch = 0.20 + bare * 0.06 + this.rot.x[0] + this.sway[1] * 3 - low * 0.8 + this.retract * 0.9 + Math.sin(t * 1.6 + 1) * 0.008;
    let yaw = 0.24 + this.rot.x[1] + this.sway[0] * 3;
    const roll = -0.25 + this.rot.x[2];
    const base = [cp[0] + r[0] * px + u[0] * py + f[0] * pz, cp[1] + r[1] * px + u[1] * py + f[1] * pz, cp[2] + r[2] * px + u[2] * py + f[2] * pz];
    // aim toward a world point (drawing runes, carrying)
    this.aimW = damp(this.aimW, this.aim ? 1 : 0, 12, dt);
    if (this.aim) this._aim = this.aim;
    if (this._aim && this.aimW > 0.01) {
      const d = v3.norm(v3.sub(this._aim, base)), lx = v3.dot(d, r), ly = v3.dot(d, u), lz = Math.max(0.2, v3.dot(d, f));
      yaw = lerp(yaw, clamp(Math.atan2(-lx, lz), -0.9, 0.9), this.aimW); pitch = lerp(pitch, clamp(Math.atan2(ly, Math.hypot(lx, lz)), -0.7, 0.9), this.aimW);
    }
    // camera basis as quaternion: local x=right, y=up, z=-forward
    const qc = Q.fromBasis(r, u, [-f[0], -f[1], -f[2]]);
    const q = Q.mul(qc, Q.euler(pitch, yaw, roll));
    this.base = base; this.dir = Q.rot(q, [0, 0, -1]);
    const w = wander(LEN);
    this.tip = v3.add(base, Q.rot(q, [w[0], w[1], -(LEN - GRIP)]));
    this.q = q;
    if (vis) {
      m4.fromQuat(base, q, 1, this.m);
      this.batch.setMatrix(0, this.m); this.batch.setParams(0, this.glow, 0, 0, this.hue);
      if (this.showHand) { this.hand.setMatrix(0, this.m); this.hand.setParams(0, 0, 0, 0, 0); }
    }
  }
}

// Shared helpers, materials and small props for the house dormitories.
import { Kit, PROF, TURN, v3, lerp, clamp, saturate, smoothstep, PI, TAU, noise2, rng, bez, qbez, spline, arc2, circle2, opening, wallM, basis } from '../kit.js';
import * as P from '../props.js';

export const T = P.tint;
export const mul = (c, k) => { c = T(c); return [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)]; };
export const D2R = PI / 180;
export const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const polar = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
export const inward = (a) => Math.atan2(-Math.cos(a), -Math.sin(a));
export const faceTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

// ------------------------------------------------------------------ materials
export function defineMats(W) {
  const M = W.mats;
  if (M.ids.has('dorm_velvet')) return;
  const def = (n, ...a) => { if (!M.ids.has(n)) M.define(n, ...a); };
  const cloth = (o = {}) => ({ mode: 'cloth', sheen: 0.6, spec: 0.25, bump: 0.5, ...o });
  // double-sided drapery, tinted per vertex
  def('dorm_velvet', 'velvet', 0.9, [0.8, 0.8, 0.8], [0.62, 0.62, 0.62], 0.85, cloth({ sheen: 0.55, spec: 0.15, ds: true }));
  def('dorm_silk', 'linen', 0.7, [0.8, 0.8, 0.8], [0.72, 0.72, 0.72], 0.5, cloth({ sheen: 0.5, spec: 0.4, ds: true, trans: 0.12 }));
  def('dorm_cloth', 'cloth', 0.35, [0.8, 0.8, 0.8], [0.68, 0.68, 0.68], 0.92, cloth({ sheen: 0.4, bump: 1, ds: true }));
  def('dorm_sheer', 'linen', 0.8, [0.8, 0.8, 0.8], [0.74, 0.74, 0.74], 0.6, cloth({ sheen: 0.5, spec: 0.3, ds: true, trans: 0.35, bump: 0.35 }));
  // Gryffindor
  def('dorm_g_spread', 'damask', 1.0, '#5c1411', '#7e2a1a', 0.8, cloth({ sheen: 0.5, spec: 0.25 }));
  def('dorm_upholstery', 'velvet', 0.7, [0.8, 0.8, 0.8], [0.64, 0.64, 0.64], 0.88, cloth({ sheen: 0.45, spec: 0.15, bump: 0.6 }));
  def('dorm_g_floor', 'planks', 2.4, '#5e4330', '#43301f', 0.6, { mac: 0.22, wear: 0.8 });
  def('dorm_g_wall', 'rubble', 3.2, '#857260', '#6a5a4a', 0.9, { mac: 0.24 });
  def('dorm_g_trim', 'trim', 2.2, '#7e6e5a', '#6c5e4c', 0.8, { mac: 0.15, wear: 0.5 });
  def('dorm_g_ceil', 'planks', 2.0, '#4e3a2c', '#3a2b20', 0.75, { mac: 0.15 });
  def('dorm_iron', 'hammered', 0.7, [0.05, 0.047, 0.045], [0.06, 0.035, 0.025], 0.62, { mode: 'metal', x: 0.4, metal: 0.45, bump: 0.5, wear: 0.3 });
  def('dorm_castiron', 'hammered', 0.6, [0.022, 0.021, 0.02], [0.03, 0.02, 0.016], 0.7, { mode: 'metal', x: 0.35, metal: 0.3, bump: 0.6, wear: 0.2, spec: 0.3 });
  def('dorm_mirror', 'flat', 1, [0.05, 0.055, 0.055], null, 0.35, { mode: 'flat', metal: 1 });
  def('dorm_brass', 'metal', 0.6, [0.55, 0.4, 0.2], [0.26, 0.19, 0.1], 0.42, { mode: 'metal', x: 0.6 });
  // Ravenclaw
  def('dorm_r_wall', 'ashlar', 4.0, '#a39d92', '#8f897f', 0.8, { mac: 0.14, bump: 0.8 });
  def('dorm_r_floor', 'herring', 2.6, '#6e5640', '#54402e', 0.42, { mac: 0.14 });
  def('dorm_r_wood', 'wood', 1.4, '#5e4634', '#43301f', 0.4, {});
  def('dorm_r_eider', 'linen', 1.2, '#7aa3c8', '#7199be', 0.5, cloth({ sheen: 0.7, spec: 0.4, bump: 0.2, val: 0.5 }));
  def('dorm_r_silk', 'damask', 0.9, '#24304e', '#5e4c3a', 0.62, cloth({ sheen: 0.45, spec: 0.3, x: 0.4, ds: true }));
  def('dorm_r_stars', 'stars', 3.4, '#1a2238', '#8a7656', 0.85, cloth({ sheen: 0.2, x: 0.4 }));
  def('dorm_r_stars_s', 'stars', 1.3, '#18244a', '#b0905a', 0.8, cloth({ sheen: 0.5, x: 0.5 }));
  // Slytherin
  def('dorm_s_wall', 'rubble', 3.4, '#5a564d', '#403e38', 0.85, { mac: 0.3, x: 0.15 });
  def('dorm_s_trim', 'trim', 2.2, '#5c5a52', '#4a4942', 0.78, { mac: 0.2, wear: 0.5 });
  def('dorm_s_floor', 'flag', 3.6, '#3e3c37', '#2f2e2b', 0.6, { mac: 0.25, x: 0.1, rv: 1.2 });
  def('dorm_s_wood', 'wood', 1.5, '#3a2c22', '#241b15', 0.58, { mac: 0.2, wear: 0.6 });
  def('dorm_s_carved', 'carved', 0.5, '#382c23', '#281f19', 0.55, { wear: 0.6, val: 0.8 });
  def('dorm_s_spread', 'damask', 0.7, '#173024', '#5a625e', 0.72, cloth({ sheen: 0.35, spec: 0.25, x: 0.55 }));
  def('dorm_s_silk', 'linen', 1.1, '#163c28', '#123222', 0.58, cloth({ sheen: 0.25, spec: 0.25, ds: true, trans: 0.05, bump: 0.25, val: 0.6 }));
  def('dorm_silver', 'metal', 0.6, [0.55, 0.55, 0.53], [0.24, 0.25, 0.24], 0.38, { mode: 'metal', x: 0.55 });
  // Hufflepuff
  def('dorm_h_wall', 'plaster', 3.0, '#b09a78', '#9c8664', 0.92, { mac: 0.16 });
  def('dorm_h_floor', 'planks', 1.8, '#8a6038', '#6c4828', 0.48, { mac: 0.14, wear: 0.8 });
  def('dorm_h_wood', 'wood', 1.4, '#9a6a3a', '#7c5228', 0.42, { mac: 0.08 });
  def('dorm_h_wood2', 'wood', 1.4, '#7a5230', '#5e3c22', 0.5, { mac: 0.1 });
  def('dorm_h_check', 'tartan', 0.5, [0.85, 0.85, 0.85], [0.5, 0.5, 0.5], 0.92, cloth({ sheen: 0.3 }));
  def('dorm_h_tick', 'stripe', 0.4, [0.85, 0.85, 0.85], [0.5, 0.48, 0.45], 0.92, cloth({ sheen: 0.3 }));
  def('dorm_copper', 'hammered', 0.45, [0.85, 0.46, 0.28], [0.42, 0.22, 0.13], 0.36, { mode: 'metal', x: 0.4, bump: 0.5 });
  // light sources
  def('dorm_lamp', 'flat', 1, [0.06, 0.05, 0.04], null, 0.6, { mode: 'glow', em: [1, 1, 1], ei: 0.7, grp: 0.85, fl: 0.04, rim: 1.0, spec: 0.15 });
  def('dorm_lamp_soft', 'flat', 1, [0.3, 0.27, 0.22], null, 0.7, { mode: 'glow', em: [1, 1, 1], ei: 0.45, grp: 0.9, fl: 0.02, rim: 0.6, spec: 0.2 });
  def('dorm_lake', 'flat', 1, [0.02, 0.05, 0.04], null, 0.5, { mode: 'glow', em: [1, 1, 1], ei: 0.5, grp: 0, fl: 0.03, rim: 0 });
  def('dorm_ember', 'bark', 0.5, '#1a1410', '#0e0b0a', 0.9, { mode: 'ember', x: 1.1 });
  def('dorm_coal', 'rock', 0.4, '#161311', '#0e0c0b', 0.9, { mode: 'ember', x: 1.0, spec: 0.2 });
}

// ------------------------------------------------------------------ templates & placement
/** Cached template. */
export function tpl(W, name, fn, o = {}) {
  return W.tpl('dorm_' + name, (k) => { fn(k); k.pen(); }, { maxDist: 60, cap: 4096, ...o });
}
/** Small clutter template. */
export const dtpl = (W, name, fn, o = {}) => tpl(W, name, fn, { maxDist: 28, tier: 2, cap: 1024, ...o });

/** A local frame on the floor. */
export class Frame {
  constructor(room, x, z, yaw = 0, y = 0) { this.room = room; this.x = x; this.z = z; this.y = y; this.yaw = yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); }
  p(lx, lz) { return [this.x + lx * this.c + lz * this.s, this.z - lx * this.s + lz * this.c]; }
  sub(lx, lz, dyaw = 0, ly = 0) { const [x, z] = this.p(lx, lz); return new Frame(this.room, x, z, this.yaw + dyaw, this.y + ly); }
  inst(t, lx = 0, ly = 0, lz = 0, dyaw = 0, s = 1, o) { const [x, z] = this.p(lx, lz); return this.room.inst(t, x, this.y + ly, z, Array.isArray(dyaw) ? [dyaw[0], dyaw[1] + this.yaw, dyaw[2]] : this.yaw + dyaw, s, o); }
  at(lx, ly, lz) { const [x, z] = this.p(lx, lz); return [x, this.y + ly, z]; }
  light(lx, ly, lz, o) { return this.room.light(...this.at(lx, ly, lz), o); }
  fx(kind, lx, ly, lz, w, h, o = {}) { return this.room.fx(kind, ...this.at(lx, ly, lz), w, h, { ...o, yaw: (o.yaw || 0) + this.yaw + this.room.yaw }); }
  col(lx, lz, sx, sy, sz, ly = 0) { const [x, z] = this.p(lx, lz); return this.room.col(x, this.y + ly, z, sx, sy, sz, this.yaw); }
  reserve(lx, lz, r) { const [x, z] = this.p(lx, lz); this.room.reserve(x, z, r); }
  seat(lx, lz, dyaw, kind, h) { const [x, z] = this.p(lx, lz); return this.room.seat(x, this.y, z, this.yaw + dyaw, kind, h); }
}
/** Frame on a round wall at angle a, facing the centre. */
export const wallFrame = (room, a, inset = 0) => { const [x, z] = polar(a, room.r - inset); return new Frame(room, x, z, inward(a)); };

/** Place an instanced candle group and make it interactable. */
export function litInst(F, t, lx, ly, lz, dyaw = 0, o = {}) {
  const r = F.inst(t, lx, ly, lz, dyaw, o.s || 1);
  const room = F.room;
  if (r && r.flames.length) {
    const p = r.flames[0].p;
    if (o.light) r.lights.push(room.lightW([p[0], p[1] + (o.up ?? 0.25), p[2]], { i: o.light, r: o.r || 6, color: o.color || [1, 0.6, 0.28], size: o.size ?? 0.15, flicker: o.flicker ?? 0.07, mode: o.mode, vol: o.vol ?? 0.4 }));
    if (o.interact !== false) room.candleItem(p, r.flames, r.lights);
  }
  return r;
}

/** Shared architectural mesh shown with the shell tier. */
export function fabric(room, t, yaw = 0, o = {}) {
  const W = room.world;
  const b = W.ctx.scene.addInstances(W.tplMesh(t), {
    name: `halls.${room.id}.${t.name}`, layers: 'interior', castShadow: o.shadow ?? true, shadowDistance: 60,
    instances: [{ position: room.W(0, 0, 0), rotation: yaw + room.yaw, lightGroup: room.gid, color: o.color }],
  });
  room.addBatch(b, o.tier ?? 0);
  W.stats.instances++;
  return b;
}

// ------------------------------------------------------------------ geometry helpers
/** Bend geometry built on the tangent plane z = -R (facing +z, i.e. toward the origin) onto the cylinder of radius R. */
export function bend(k, from, R) {
  const f = k.f32;
  for (let i = from; i < k.vcount; i++) {
    const o = i * 16, x = f[o], rad = -f[o + 2];
    const a = x / R, c = Math.cos(a), s = Math.sin(a);
    f[o] = s * rad; f[o + 2] = -c * rad;
    const nx = f[o + 4], nz = f[o + 6];
    f[o + 4] = nx * c - nz * s; f[o + 6] = nx * s + nz * c;
  }
}
/** Build fn in a wall frame at angle a (origin on the wall, +z inward) inside a kit centred on the room. */
export function onWall(k, a, R, y, fn, doBend = false) {
  if (doBend) {
    // build at angle -PI/2 then rotate into place
    const from = k.vcount;
    k.tf(0, y, -R, 0, fn);
    bend(k, from, R);
    const rot = a + PI / 2, c = Math.cos(rot), s = Math.sin(rot), f = k.f32;
    for (let i = from; i < k.vcount; i++) {
      const o = i * 16, x = f[o], z = f[o + 2], nx = f[o + 4], nz = f[o + 6];
      f[o] = x * c - z * s; f[o + 2] = x * s + z * c;
      f[o + 4] = nx * c - nz * s; f[o + 6] = nx * s + nz * c;
    }
  } else k.tf(Math.cos(a) * R, y, Math.sin(a) * R, inward(a), fn);
}
/** Inward-facing cylindrical band. */
export function cylBand(k, R, y0, y1, a0 = 0, a1 = TAU, o = {}) {
  const n = o.seg || Math.max(2, Math.round(((a1 - a0) * R) / 0.7)), m = o.rows || 1, base = k.vcount;
  const sg = o.out ? 1 : -1;
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const a = lerp(a0, a1, i / n), y = lerp(y0, y1, j / m), c = Math.cos(a), s = Math.sin(a);
    if (o.pen) o.pen(a, y, i / n, j / m);
    k.v((o.x || 0) + c * R, y, (o.z || 0) + s * R, c * sg, 0, s * sg, (o.out ? -a : a) * R, y + (o.v || 0));
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i; k.q(q, q + 1, q + n + 2, q + n + 1); }
  if (o.pen) k.pen();
}
/** Ring moulding; prof [up, inward]. */
export function ring(k, R, y, prof, a0 = 0, a1 = TAU, o = {}) {
  const n = o.seg || Math.max(3, Math.round(((a1 - a0) * R) / 0.8));
  if (o.out) return k.lathe2(o.x || 0, y, o.z || 0, prof.map(([u, d]) => [R + d, u]), { seg: n, fixed: true, arc: a1 - a0, phase: a0, crease: 40 });
  return k.lathe2(o.x || 0, y, o.z || 0, prof.map(([u, d]) => [R - d, u]), { seg: n, fixed: true, arc: a1 - a0, phase: a0, inward: true, crease: 40 });
}
/** Disc floor with optional circular hole, built from rings so that vertex AO is smooth. */
export function disc(k, R, y, s = 1, o = {}) {
  const seg = o.seg || 48, rings = o.rings || [0, 0.35, 0.65, 0.85, 0.95, 1];
  const hole = o.hole;
  const uv = o.uv || ((x, z) => [x, z]);
  const ao = o.ao || ((x, z) => lerp(0.6, 1, smoothstep(0, 1.6, R - Math.hypot(x, z))));
  if (!hole) {
    const base = k.vcount;
    for (let j = 0; j < rings.length; j++) for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU, x = Math.cos(a) * rings[j] * R, z = Math.sin(a) * rings[j] * R;
      k.occ(ao(x, z)); k.v(x, y, z, 0, s, 0, ...uv(x, z));
    }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const q = base + j * (seg + 1) + i; k.q(q, q + 1, q + seg + 2, q + seg + 1); }
    k.occ(1); return;
  }
  // rays from the hole centre out to the disc boundary
  const n = 40, m = 6, base = k.vcount;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU, c = Math.cos(a), d = Math.sin(a);
    const b = hole.x * c + hole.z * d, cc = hole.x * hole.x + hole.z * hole.z - R * R;
    const far = Math.max(hole.r, -b + Math.sqrt(Math.max(0, b * b - cc)));
    for (let j = 0; j <= m; j++) {
      const t = Math.pow(j / m, 1.3), r = lerp(hole.r, far, t), x = hole.x + c * r, z = hole.z + d * r;
      k.occ(ao(x, z)); k.v(x, y, z, 0, s, 0, ...uv(x, z));
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = base + i * (m + 1) + j; k.q(q, q + 1, q + m + 2, q + m + 1); }
  k.occ(1);
}

/** Art quad in XY facing +z. crop = [u0,v0,u1,v1] with v up. */
export function artQuad(k, mat, cx, cy, z, w, h, crop = [0, 0, 1, 1], tint = 1) {
  k.m(mat, tint);
  const a = k.vertex(cx - w / 2, cy - h / 2, z, 0, 0, 1, crop[0], crop[1]);
  k.vertex(cx + w / 2, cy - h / 2, z, 0, 0, 1, crop[2], crop[1]);
  k.vertex(cx + w / 2, cy + h / 2, z, 0, 0, 1, crop[2], crop[3]);
  k.vertex(cx - w / 2, cy + h / 2, z, 0, 0, 1, crop[0], crop[3]);
  k.q(a, a + 1, a + 2, a + 3);
}
export function artFloor(k, mat, w, d, y = 0.012, rep = 1, tint = 1) {
  k.m(mat, tint);
  const a = k.vertex(-w / 2, y, d / 2, 0, 1, 0, 0, 0);
  k.vertex(w / 2, y, d / 2, 0, 1, 0, 1, 0); k.vertex(w / 2, y, -d / 2, 0, 1, 0, 1, rep); k.vertex(-w / 2, y, -d / 2, 0, 1, 0, 0, rep);
  k.q(a, a + 1, a + 2, a + 3);
}
export function rug(k, w, d, mat, o = {}) {
  const y = o.y ?? 0.012;
  artFloor(k, mat, w, d, y, o.rep || 1, o.tint ?? 1);
  k.m('cloth', T(o.edge || '#3a2420')); k.bx(0, y / 2, 0, w, y, d, 'yY');
  if (o.fringe !== false) {
    k.m('linen', o.fringeTint ?? 0.5);
    for (const s of [-1, 1]) for (let x = -w / 2 + 0.02; x < w / 2 - 0.03; x += 0.045) {
      const L = 0.05 + k.R() * 0.025, j = (k.R() - 0.5) * 0.02;
      k.face([x, 0.005, (s * d) / 2], [x + 0.016, 0.005, (s * d) / 2], [x + 0.016 + j, 0.003, s * (d / 2 + L)], [x + j, 0.003, s * (d / 2 + L)], [0, 1, 0]);
    }
  }
}

/** Roman numeral built from strokes, centred at origin in XY. */
export function numeral(k, n, h, z = 0, d = 0.012) {
  const S = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][n] || 'I';
  const sw = h * 0.13, wid = (ch) => (ch === 'I' ? h * 0.3 : h * 0.62);
  let tot = 0; for (const ch of S) tot += wid(ch);
  let x = -tot / 2;
  const stroke = (x0, y0, x1, y1, w) => {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2;
    k.slab([[x0 - nx, y0 - ny], [x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny]], z, z + d);
  };
  for (const ch of S) {
    const w = wid(ch), cx = x + w / 2;
    if (ch === 'I') { stroke(cx, -h / 2, cx, h / 2, sw); k.bx(cx, h / 2 - sw * 0.25, z + d / 2, sw * 2.2, sw * 0.5, d); k.bx(cx, -h / 2 + sw * 0.25, z + d / 2, sw * 2.2, sw * 0.5, d); }
    else { stroke(cx - w * 0.4, h / 2, cx - sw * 0.2, -h / 2, sw * 1.1); stroke(cx + w * 0.4, h / 2, cx + sw * 0.1, -h / 2, sw * 0.7); for (const s of [-1, 1]) k.bx(cx + s * w * 0.38, h / 2 - sw * 0.25, z + d / 2, sw * 2, sw * 0.5, d); }
    x += w;
  }
}

/** Turned knob projecting +z. */
export function knob(k, x, y, z, r = 0.016) { k.tf(x, y, z, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[r * 0.9, 0], [r * 0.45, r * 0.6], [r, r * 1.3], [r * 0.7, r * 1.9], [0, r * 2]], { seg: 6, crease: 80 })); }
/** Ring pull on a backplate, projecting +z. */
export function ringPull(k, x, y, z, r = 0.03) {
  k.tf(x, y, z, [PI / 2, 0, 0], () => { k.cyl(0, 0, 0, r * 0.9, r * 0.8, 0.006, 8); k.torus(0, 0.014, r * 0.7, r, r * 0.16, 10, 4); });
}
/** Tassel hanging down from (x,y,z). */
export function tassel(k, x, y, z, s = 1) {
  k.lathe2(x, y - 0.16 * s, z, [[0.03, 0], [0.026, 0.03], [0.014, 0.1], [0.02, 0.115], [0.018, 0.135], [0.006, 0.15], [0.005, 0.2]].map(([r, v]) => [r * s, v * s]), { seg: 6, crease: 70 });
}
/** Cheap candle. */
export function cheapCandle(k, x, y, z, h = 0.16, r = 0.014, o = {}) { P.candle(k, x, y, z, h, r, { seg: 6, drips: o.drips ?? 1, ...o }); }

/** Lighter book lying flat. */
export function book(k, x, y, z, w = 0.17, t = 0.04, h = 0.24, rot = 0, color) {
  const c = color ? T(color) : P.bookColor(k.R);
  k.tf(x, y, z, rot, () => {
    k.m('leather', c);
    k.bx(0, 0.003, 0, w, 0.006, h, 'y'); k.bx(0, t - 0.003, 0, w, 0.006, h);
    k.rb(-w / 2 + 0.005, t / 2, 0, 0.012, t, h, 0.005, 1, 'X');
    k.m('pages', 0.9); k.bx(0.004, t / 2, 0, w - 0.016, t - 0.012, h - 0.012, 'yYx');
    k.m('gold_old'); for (const f of [-0.3, 0.3]) k.rectZY(h * f - 0.004, t * 0.1, h * f + 0.004, t * 0.9, -w / 2 - 0.0015, -1);
  });
  return y + t;
}
export function stack(k, x, y, z, n = 4, o = {}) {
  const R = k.R; let yy = y;
  for (let i = 0; i < n; i++) {
    const s = (o.s || 1) * R.range(0.85, 1.2) * (1 - i * 0.025), t = R.range(0.03, 0.065) * (o.s || 1);
    yy = book(k, x + R.range(-0.015, 0.015), yy, z + R.range(-0.015, 0.015), 0.17 * s, t, 0.24 * s, (o.rot || 0) + R.range(-0.35, 0.35), o.colors && R.pick(o.colors));
  }
  return yy;
}

// ------------------------------------------------------------------ soft goods
/**
 * Cloth draped over a box top. The flat region spans x in [-hw,hw], z in [z0,z1] at height y.
 * o: { drop, dropF, r, flare, wrinkle, seed, nu, nv, puff(x,z), lift, uv, skew, fold }
 * Returns the mapping function f(cx, cz) in cloth coordinates.
 */
export function coverMap(o) {
  const hw = o.hw, z1 = o.z1, r = o.r ?? 0.06, seed = o.seed ?? 1, wr = o.wrinkle ?? 0.01, flare = o.flare ?? 0.03, foldA = o.fold ?? 0.012;
  const ix = hw - r, iz = z1 - r, arc = (r * PI) / 2;
  return (cx, cz) => {
    const ax = Math.abs(cx), sx = cx < 0 ? -1 : 1;
    const dx = Math.max(0, ax - ix), dz = o.dropF === 0 ? 0 : Math.max(0, cz - iz);
    const d = Math.hypot(dx, dz);
    let x = Math.min(ax, ix), z = o.dropF === 0 ? cz : Math.min(cz, iz), y = o.y, hang = 0;
    if (d > 1e-6) {
      let out, down;
      if (d < arc) { const a = d / r; out = r * Math.sin(a); down = r * (1 - Math.cos(a)); }
      else { hang = d - arc; out = r + flare * hang * 3; down = r + hang; }
      const along = dx > 0 && dz > 0 ? (cz + ax) : dz > 0 ? cx : cz;
      const corner = dx > 0 && dz > 0 ? Math.min(dx, dz) / d : 0;
      out += (Math.sin(along * 16 + seed) * 0.6 + Math.sin(along * 27 + seed * 2) * 0.4) * foldA * Math.min(1, hang * 6) + corner * hang * 0.25;
      if (corner) down -= corner * hang * 0.35;
      x += (dx / d) * out; z += (dz / d) * out; y -= down;
    }
    x *= sx;
    const flat = 1 - saturate(d / (arc + 0.05));
    let lift = 0;
    if (flat > 0) {
      lift = (noise2(cx * 3.1 + seed, cz * 3.4, 3) * wr + noise2(cx * 8 + seed, cz * 5, 7) * wr * 0.4) * flat;
      if (o.puff) lift += o.puff(x, z) * flat;
    }
    return [x, y + lift, z, hang];
  };
}
export function cover(k, o) {
  const f = o.map || coverMap(o);
  const drop = o.drop ?? 0.3, dropF = o.dropF ?? drop, r = o.r ?? 0.06, arc = (r * PI) / 2;
  const X = o.hw - r + arc + drop, Z0 = o.z0, Z1 = dropF === 0 ? o.z1 : o.z1 - r + arc + dropF;
  const nu = o.nu || 22, nv = o.nv || 18, lift = o.lift || 0;
  const g = (u, v) => {
    let cx = (u * 2 - 1) * X, cz = lerp(Z0, Z1, v);
    if (o.skew) cz += o.skew * cx * (1 - v * 0.5);
    const p = f(cx, cz);
    if (lift) { const e = saturate(p[3] * 10); p[1] += lift * (1 - e); p[0] += Math.sign(p[0]) * lift * e * (Math.abs(cx) > o.hw - r ? 1 : 0); if (cz > o.z1 - r) p[2] += lift * e; }
    return p;
  };
  k.surf(nu, nv, g, {
    face: [0, 1, 0], uv: (u, v) => [(u * 2 - 1) * X, v * (Z1 - Z0)],
    pen: (u, v) => { const p = g(u, v); k.occ(1 - 0.35 * saturate(p[3] / 0.4)); if (o.pen) o.pen(u, v, p); },
  });
  return f;
}

/**
 * Curtain panel in local XY. Anchored at x=0 (the post side) and extending toward +x by w at the top.
 * y from 0 (hem) to h. o: { tie (0..1 height or null), pinch, folds, amp, flare, seed, closed, sway }
 */
export function curtain(k, w, h, o = {}) {
  const folds = o.folds || Math.max(3, Math.round(w / 0.16)), amp = o.amp ?? 0.035, seed = o.seed ?? k.R() * 10;
  const tie = o.tie, pinch = o.pinch ?? 0.22, flare = o.flare ?? 0.5, dir = o.dir || 1;
  const width = (v) => {
    if (tie == null) return 1;
    if (v >= tie) { const t = (v - tie) / (1 - tie); return pinch + (1 - pinch) * Math.pow(t, o.curve ?? 1.6); }
    const t = (tie - v) / tie; return pinch + (flare - pinch) * Math.pow(t, 0.8);
  };
  const nu = o.nu || folds * 5, nv = o.nv || (tie == null ? 6 : 12);
  const F = (u, v) => {
    const g = width(v);
    // irregular folds that wander down the drop
    const uu = u + 0.035 * Math.sin(u * 9 + seed) + 0.02 * Math.sin(u * 17 + seed * 3);
    const ph = uu * folds * TAU + seed + Math.sin(v * 3.2 + seed + u * 4) * (1.1 - v) * 1.2;
    const f = Math.sin(ph) * 0.8 + 0.35 * Math.sin(ph * 1.93 + seed * 1.3) + 0.45 * Math.sin(ph * 0.47 + seed * 2.1 + v * 2);
    const vary = 0.65 + 0.45 * Math.sin(u * 5.3 + seed * 1.7) * Math.sin(u * 2.1 + seed);
    let a = amp * (tie == null ? 0.55 + 0.9 * (1 - v) : 0.8 + (1 - g) * 1.0) * vary;
    let grip = 0;
    if (tie != null) { grip = Math.exp(-((((v - tie) * h) / 0.16) ** 2)); a *= 1 - 0.55 * grip; }
    let x = u * w * g + (o.x0 || 0);
    let y = v * h;
    let bulge = 0;
    if (tie != null) {
      bulge = Math.sin(u * PI) * (1 - g) * 0.07 * (1 - 0.6 * grip);
      // the free edge sags in a swag above the tie
      if (v > tie) { const t = (v - tie) / (1 - tie); y -= Math.sin(t * PI) * u * u * 0.12 * h * 0.5; bulge += Math.sin(t * PI) * u * 0.04; }
      else { const t = 1 - v / tie; x += t * t * u * 0.03; }
    } else {
      bulge = Math.sin(u * PI) * 0.03 * (1 - v) + 0.02 * Math.sin(u * 3 + seed);
      y += 0.025 * (0.5 + 0.5 * Math.sin(u * 11 + seed)) * (1 - v) ** 3;
    }
    return [dir * x, y, f * a + bulge + (o.z ? o.z(u, v) : 0), f];
  };
  k.surf(nu, nv, F, {
    face: [0, 0, 1], uv: [w * 1.3, h],
    pen: (u, v) => { const p = F(u, v); k.occ((0.6 + 0.4 * saturate(0.5 + 0.45 * p[3])) * lerp(0.78, 1, smoothstep(0, 0.3, v)) * lerp(1, 0.7, smoothstep(0.82, 1, v))); if (o.sway) k.sway(o.sway * (tie == null ? (1 - v) ** 1.5 : v < tie ? (1 - v / tie) : 0)); },
  });
  const res = { tieX: dir * (w * pinch * 0.5 + (o.x0 || 0)), tieY: (tie ?? 0) * h, tieW: w * pinch, z0: 0, z1: 0 };
  if (tie != null) { res.z0 = 9; res.z1 = -9; for (let i = 0; i <= 24; i++) { const z = F(i / 24, tie)[2]; res.z0 = Math.min(res.z0, z); res.z1 = Math.max(res.z1, z); } }
  return res;
}
/** Cord cinched around a gathered curtain. c = result of curtain(); back = x of the anchor (post or hook). */
export function tieBack(k, c, col, o = {}) {
  const r = o.r || 0.011, pad = r * 0.6, dir = Math.sign(c.tieX) || 1;
  const x1 = c.tieX + dir * (c.tieW / 2 + pad), x0 = o.back ?? c.tieX - dir * (c.tieW / 2 + pad);
  const zc = (c.z0 + c.z1) / 2, hz = (c.z1 - c.z0) / 2 + pad, cx = (x0 + x1) / 2, hx = Math.abs(x1 - x0) / 2;
  k.m('cloth', T(col));
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * TAU, ca = Math.cos(a), sa = Math.sin(a);
    const ex = Math.sign(ca) * Math.abs(ca) ** 0.7, ez = Math.sign(sa) * Math.abs(sa) ** 0.8;
    pts.push([cx + ex * hx, c.tieY - ex * dir * 0.012, zc + ez * hz]);
  }
  k.pipe(pts, r, 4, { loop: true });
  if (o.tassel !== false) {
    const kx = cx + dir * hx * 0.55, kz = zc + hz * 0.95;
    k.ball(kx, c.tieY - 0.006, kz, r * 1.7, 1, 6);
    tassel(k, kx, c.tieY - 0.01, kz + 0.012, o.tassel || 0.9);
  }
}

/** Plump pillow with a little sag. */
export function pillow(k, x, y, z, w, t, d, rot = 0, o = {}) {
  k.tf(x, y, z, rot, () => k.pillow(0, 0, 0, w, t, d, { n: o.n || 7, pinch: o.pinch ?? 0.1 }));
}

/** Striped knitted scarf hanging over an edge. Path of points; width across `side`. */
export function scarf(k, path, wid, c1, c2, side = [1, 0, 0]) {
  const pts = spline(path, 5), n = pts.length - 1;
  const A = T(c1), B = T(c2);
  k.m('dorm_cloth');
  for (let i = 0; i < n; i++) {
    const c = Math.floor(i / 2) % 2 ? B : A; k.c(c);
    const p = pts[i], q = pts[i + 1];
    const w0 = wid / 2 * (0.9 + 0.1 * Math.sin(i * 0.7));
    const L0 = v3.mad(p, side, -w0), R0 = v3.mad(p, side, w0), L1 = v3.mad(q, side, -w0), R1 = v3.mad(q, side, w0);
    const nrm = v3.cross(side, v3.sub(q, p));
    k.face(L0, R0, R1, L1, nrm);
  }
}

// ------------------------------------------------------------------ small props
export function boots(k, x = 0, z = 0, rot = 0, col = '#3a2618') {
  k.tf(x, 0, z, rot, () => {
    for (const s of [-1, 1]) k.tf(s * 0.07, 0, s * 0.03, s * 0.18, () => {
      k.m('leather', T(col));
      k.soft(0, 0.045, 0.05, 0.09, 0.08, 0.25, 0.035, 0.005, { seg: 1, sub: 2 });
      k.lathe2(0, 0.05, -0.02, [[0.045, 0], [0.043, 0.08], [0.048, 0.17], [0.042, 0.17], [0.038, 0.12]], { seg: 8, crease: 70 });
      k.m('leather_black'); k.rb(0, 0.01, 0.05, 0.095, 0.02, 0.26, 0.008);
    });
  });
}
export function slippers(k, x, z, rot, col) {
  k.tf(x, 0, z, rot, () => {
    for (const s of [-1, 1]) k.tf(s * 0.065, 0, s * 0.04, s * 0.25, () => {
      k.m('wool', T(col)); k.soft(0, 0.035, 0.06, 0.09, 0.06, 0.14, 0.028, 0.008, { seg: 1, sub: 1 });
      k.m('leather_brown'); k.rb(0, 0.01, 0.01, 0.09, 0.02, 0.24, 0.008);
    });
  });
}
/** Folded pile of clothes. */
export function folded(k, x, y, z, cols, rot = 0, s = 1) {
  let yy = y;
  cols.forEach((c, i) => {
    k.m(i % 2 ? 'wool' : 'cloth', T(c));
    const t = 0.045 * s;
    k.tf(x + (k.R() - 0.5) * 0.03, yy + t / 2, z + (k.R() - 0.5) * 0.03, rot + (k.R() - 0.5) * 0.3, () => k.soft(0, 0, 0, 0.32 * s, t, 0.26 * s, t * 0.45, 0.008, { seg: 1, sub: 2 }));
    yy += t * 0.95;
  });
  return yy;
}
/** Robe hanging from a peg at origin, falling down, +z out of wall. */
export function hangingRobe(k, len = 1.1, col = '#1e1c1c', lining = '#7a1612') {
  const c = T(col), L = T(lining), seed = k.R() * 5;
  // body: gathered at the peg, slumping shoulders, loose vertical folds
  const fold = (th, v) => Math.sin(th * 6 + seed + v * 1.2) * 0.7 + Math.sin(th * 11 + seed * 2) * 0.3;
  const F = (u, v) => {
    const th = lerp(TAU - 0.12 - v * 0.16, 0.12 + v * 0.16, u); // gap at the front
    const w = lerp(0.025, 0.17, smoothstep(0, 0.2, v) ** 0.7) + 0.08 * v, d = lerp(0.02, 0.06, smoothstep(0, 0.18, v)) + 0.025 * v;
    const f = 1 + 0.16 * fold(th, v) * smoothstep(0.05, 0.45, v);
    return [Math.sin(th) * w * f + 0.015 * Math.sin(v * 3 + seed), -v * len + 0.04 * Math.sin(th * 2 + seed) * v * v - 0.03 * Math.abs(Math.sin(th)) * (1 - v), 0.09 + Math.cos(th) * d * (1 + (f - 1) * 2.2)];
  };
  k.m('dorm_cloth', c);
  k.surf(20, 9, F, { face: (p) => [p[0], 0, p[2] - 0.09], uv: [1, len], pen: (u, v) => k.occ(0.7 + 0.3 * (0.5 + 0.5 * fold(lerp(TAU - 0.12 - v * 0.16, 0.12 + v * 0.16, u), v))) });
  // lining glimpsed through the opening
  k.m('dorm_cloth', mul(L, 0.45));
  k.surf(3, 5, (u, v) => { const vv = 0.12 + v * 0.86, a = F(1, vv), b = F(0, vv); return [lerp(a[0], b[0], u) * 1.6, a[1], Math.min(a[2], b[2]) - 0.06]; }, { face: [0, 0, 1], uv: [0.2, len] });
  // sleeves hanging flat against the sides
  for (const e of [-1, 1]) {
    const sl = len * (e > 0 ? 0.62 : 0.58);
    const S = (u, v) => { const a = u * TAU, r = 0.04 + v * 0.025; return [e * (0.13 + 0.09 * smoothstep(0, 0.35, v) + 0.02 * v) + Math.cos(a) * r * 0.8, -0.12 - v * sl + (v > 0.9 ? Math.cos(a) * 0.02 * e : 0), 0.1 + 0.03 * v + Math.sin(a) * r * 0.6]; };
    k.m('dorm_cloth', c); k.surf(8, 5, (u, v) => S(u, v * 0.9), { wrap: true, face: (p) => [p[0] - e * 0.2, 0, p[2] - 0.11], uv: [0.3, sl] });
    k.m('dorm_cloth', mul(L, 0.7)); k.surf(8, 1, (u, v) => S(u, 0.93 + v * 0.07), { wrap: true, face: (p) => [p[0] - e * 0.24, 0, p[2] - 0.13], uv: [0.3, 0.05] });
  }
  // hood slumped over the shoulders
  k.m('dorm_cloth', mul(c, 1.15));
  k.surf(10, 5, (u, v) => { const a = lerp(-1.5, 1.5, u), w = 0.03 + 0.11 * Math.sin(Math.min(1, v * 1.2) * PI * 0.62); return [Math.sin(a) * w, -0.01 - v * 0.3 * (1 - 0.35 * Math.abs(Math.sin(a))), 0.1 + Math.cos(a) * (0.04 + 0.1 * Math.sin(v * PI * 0.8))]; }, { face: [0, 0, 1], uv: [0.4, 0.3] });
  k.m('dorm_cloth', mul(L, 0.7));
  k.surf(10, 1, (u, v) => { const a = lerp(-1.5, 1.5, u), vv = 0.9 + v * 0.1, w = 0.03 + 0.11 * Math.sin(PI * 0.62) + 0.004; return [Math.sin(a) * w, -0.01 - vv * 0.3 * (1 - 0.35 * Math.abs(Math.sin(a))), 0.1 + Math.cos(a) * (0.046 + 0.1 * Math.sin(vv * PI * 0.8))]; }, { face: [0, 0, 1], uv: [0.4, 0.05] });
}
export function satchel(k, x, y, z, rot = 0, col = '#5a3a22') {
  k.tf(x, y, z, rot, () => {
    k.m('leather', T(col));
    k.soft(0, 0.13, 0, 0.34, 0.26, 0.1, 0.03, 0.015, { seg: 1, sub: 2 });
    k.c(mul(col, 0.8)); k.soft(0, 0.19, 0.058, 0.34, 0.16, 0.02, 0.008, 0.004, { seg: 1, sub: 1 });
    k.m('brass'); for (const s of [-1, 1]) k.bx(s * 0.09, 0.12, 0.072, 0.03, 0.035, 0.008);
    k.m('leather', mul(col, 0.7)); k.pipe(spline([[-0.17, 0.22, 0], [-0.22, 0.1, 0.06], [-0.1, 0.01, 0.16], [0.12, 0.01, 0.15], [0.22, 0.1, 0.05], [0.17, 0.22, 0]], 3), 0.008, 4);
  });
}
/** Wash basin. */
export function basin(k, x, y, z, r = 0.19, col = '#d8d2c4', band = '#3a5a8a') {
  k.m('ceramic', T(col));
  k.lathe2(x, y, z, [[0, 0], [r * 0.45, 0], [r * 0.5, 0.015], [r * 0.8, 0.06], [r, 0.11], [r * 1.04, 0.12], [r * 0.95, 0.118], [r * 0.75, 0.065], [r * 0.4, 0.025], [0, 0.022]], { seg: 18, crease: 60 });
  k.m('ceramic', T(band)); k.torus(x, y + 0.119, z, r * 1.0, 0.005, 18, 3);
  k.m('gloss', [0.12, 0.14, 0.15]); k.disc(x, y + 0.07, z, r * 0.77, 16);
}
/** Bed warmer: round pan with long handle. Origin at pan centre, lid up, handle along +z. */
export function bedWarmer(k, mat = 'dorm_copper', len = 0.8) {
  k.m(mat);
  k.lathe2(0, -0.035, 0, [[0, 0], [0.1, 0], [0.125, 0.012], [0.135, 0.04], [0.148, 0.05], [0.148, 0.058], [0.132, 0.06], [0.12, 0.075], [0.08, 0.095], [0, 0.102]], { seg: 18, crease: 55 });
  k.torus(0, 0.045, 0, 0.105, 0.005, 18, 3);
  k.ball(0, 0.07, 0, 0.016, 0.8, 8);
  // pierced lid
  k.m('black');
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.tf(Math.cos(a) * 0.06, 0.0635, Math.sin(a) * 0.06, -a, () => k.tf(0, 0, 0, [0, 0, -0.15], () => k.ell(0, 0, 0, 0.022, 0.004, 0.009, 6))); }
  // hinge and socket
  k.m(mat); k.rb(0, 0.025, 0.145, 0.05, 0.02, 0.03, 0.006);
  k.tf(0, 0.0, 0.12, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[0.03, 0], [0.022, 0.06], [0.016, 0.14], [0.024, 0.15], [0.024, 0.17], [0.018, 0.18]], { seg: 8 }));
  k.m('walnut'); k.tf(0, 0.0, 0.29, [PI / 2, 0, 0], () => k.turn(0, 0, 0, 0.02, len - 0.29, [[0.9, 0], [1.25, 0.04], [0.85, 0.09], [0.9, 0.55], [1.2, 0.85], [0.85, 0.92], [1.3, 0.96], [0, 1]], 8));
}
/** Bed warmer hung on a wall hook at the origin, pan hanging below. */
export function hungWarmer(k, mat = 'dorm_copper', len = 0.86) {
  // handle (+z in warmer space) points up; lid (+y) faces out of the wall
  k.tm(basis([-1, 0, 0], [0, 0, 1], [0, 1, 0], [0, -len - 0.06, 0.06]), () => bedWarmer(k, mat, len));
  k.m('leather_brown'); k.tf(0, -0.025, 0.06, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.022, 0.006, 10, 4, { sz: 1.8 }));
  k.m('dorm_iron'); k.rod([0, 0, -0.06], [0, 0.005, 0.09], 0.008, 5); k.rod([0, 0.005, 0.09], [0, 0.035, 0.1], 0.008, 5);
}
export function apple(k, x, y, z, col = '#8a2a1a') { k.m('gloss', T(col)); k.ball(x, y + 0.033, z, 0.038, 0.88, 8); }
export function fruitBowl(k, x, y, z, mat = 'ceramic', col = '#b8a888') {
  P.bowl(k, x, y, z, 0.14, { mat, tint: T(col) });
  const C = ['#8a2a1a', '#9a7a2a', '#6a7a2a', '#7a2018'];
  for (let i = 0; i < 5; i++) { const a = i * 1.4; apple(k, x + Math.cos(a) * (i ? 0.055 : 0), y + (i ? 0.03 : 0.08), z + Math.sin(a) * (i ? 0.055 : 0), C[i % 4]); }
}
export function basket(k, x, y, z, r = 0.22, h = 0.3) {
  k.m('wicker');
  k.lathe2(x, y, z, [[0, 0.01], [r * 0.75, 0], [r * 0.8, 0.02], [r, h], [r * 0.94, h], [r * 0.75, 0.04], [0, 0.04]], { seg: 14, crease: 60 });
  k.torus(x, y + h, z, r * 0.98, 0.015, 14, 4);
}
/** Small framed picture standing on a surface. */
export function photo(k, x, y, z, rot, mat = 'art_land1') {
  k.tf(x, y, z, rot, () => k.tf(0, 0, 0, [-0.2, 0, 0], () => {
    k.m('walnut'); k.rb(0, 0.09, 0, 0.14, 0.18, 0.015, 0.004);
    artQuad(k, mat, 0, 0.09, 0.009, 0.11, 0.15, [0.15, 0, 0.85, 1]);
  }));
}
/** Poster pinned to a wall (XY, centred). */
export function poster(k, w, h, o = {}) {
  const seed = k.R() * 9, curl = o.curl ?? 0.012;
  const F = (u, v) => [(u - 0.5) * w, (v - 0.5) * h, 0.004 + curl * Math.pow(Math.abs(u - 0.5) * 2, 2) * (1 - v) * (0.6 + 0.4 * Math.sin(seed))];
  if (o.art) {
    k.m(o.art, o.tint ?? 0.9); const c = o.crop || [0, 0, 1, 1];
    k.surf(4, 4, F, { face: [0, 0, 1], raw: true, uv: (u, v) => [lerp(c[0], c[2], u), lerp(c[1], c[3], v)] });
  } else {
    // quidditch-style poster: coloured field, hoops and a ball
    k.m('paint', T(o.bg || '#c8b48a')); k.surf(4, 4, F, { face: [0, 0, 1], uv: [w, h] });
    const z = 0.008;
    k.m('paint', T(o.fg || '#8a2a1a')); k.rectXY(-w * 0.42, h * 0.22, w * 0.42, h * 0.42, z);
    k.m('paint', T(o.fg2 || '#c8902a')); k.rectXY(-w * 0.42, -h * 0.42, w * 0.42, -h * 0.3, z);
    for (let i = 0; i < 5; i++) k.rectXY(-w * 0.36 + i * w * 0.15, h * 0.28, -w * 0.36 + i * w * 0.15 + w * 0.1, h * 0.36, z + 0.002);
    k.m('paint', T('#3a2a20'));
    for (const [hx, hy] of [[-0.24, -0.02], [0, 0.06], [0.24, -0.02]]) {
      k.rectXY(hx * w - 0.006, -h * 0.28, hx * w + 0.006, hy * h - w * 0.09, z);
      k.tf(hx * w, hy * h, z, [PI / 2, 0, 0], () => k.torus(0, 0, 0, w * 0.09, 0.007, 12, 3, { sy: 0.3 }));
    }
    k.m('paint', T(o.fg || '#8a2a1a')); k.poly(circle2(w * 0.12, -h * 0.16, w * 0.07, 10), z + 0.003);
  }
  k.m('brass'); for (const s of [-1, 1]) k.ball(s * (w / 2 - 0.02), h / 2 - 0.02, 0.008, 0.007, 1, 4);
}
/** Triangular pennant on a wall, hanging from its left edge. */
export function pennant(k, len, h, c1, c2) {
  k.m('dorm_cloth', T(c1));
  k.surf(6, 1, (u, v) => [u * len, (v - 0.5) * h * (1 - u * 0.97) - u * u * 0.04, 0.01 + Math.sin(u * 8) * 0.006], { face: [0, 0, 1], uv: [len, h] });
  k.m('dorm_cloth', T(c2)); k.rectXY(0.0, -h / 2, len * 0.08, h / 2, 0.018);
  k.poly(circle2(len * 0.25, 0, h * 0.16, 10), 0.02);
}

/** Small brass telescope on a tabletop tripod, pointing toward +z and up. */
export function smallScope(k, s = 1, o = {}) {
  k.tf(0, 0, 0, 0, () => {
    const h = o.h || 0.32;
    k.m(o.wood || 'walnut');
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; k.rod([Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13], [0, h - 0.04, 0], 0.009, 5, 0.012); }
    k.m('brass'); k.lathe2(0, h - 0.07, 0, [[0.015, 0], [0.025, 0.02], [0.02, 0.05], [0.012, 0.07], [0.014, 0.1]], { seg: 8 });
    k.tf(0, h + 0.04, 0, [PI / 2 - (o.pitch ?? 0.45), 0, 0], () => {
      k.m('brass');
      k.lathe2(0, -0.26, 0, [[0, 0], [0.014, 0], [0.014, 0.08], [0.022, 0.085], [0.024, 0.2], [0.03, 0.205], [0.034, 0.5], [0.04, 0.505], [0.04, 0.56], [0.034, 0.56], [0.034, 0.54]], { seg: 10, crease: 50 });
      k.m('leather', T(o.leather || '#2a3450')); k.cyl(0, -0.03, 0, 0.0325, 0.0355, 0.24, 10, 0);
      k.m('gloss', [0.05, 0.07, 0.1]); k.disc(0, 0.285, 0, 0.034, 10);
      k.m('brass'); k.rod([0.045, -0.05, 0], [0.045, 0.12, 0], 0.008, 5);
    });
  }, s);
}
/** Collapsed spyglass lying on a surface. */
export function spyglass(k, x, y, z, rot) {
  k.tf(x, y + 0.028, z, [PI / 2, rot, 0], () => {
    k.m('brass'); k.lathe2(0, -0.18, 0, [[0, 0], [0.016, 0], [0.018, 0.1], [0.023, 0.1], [0.025, 0.2], [0.028, 0.2], [0.03, 0.36], [0, 0.36]], { seg: 8 });
    k.m('leather_brown'); k.cyl(0, 0.04, 0, 0.0305, 0.0315, 0.12, 8, 0);
  });
}
/** Desk globe. */
export function deskGlobe(k, x, y, z, r = 0.11, mat = 'art_globe') {
  k.m('walnut'); k.lathe2(x, y, z, [[0, 0], [r * 0.7, 0], [r * 0.7, 0.015], [r * 0.15, 0.04], [r * 0.12, 0.08]], { seg: 10 });
  k.tf(x, y + 0.09 + r, z, [0, 0.6, 0.4], () => {
    k.m(mat);
    k.surf(14, 8, (u, v) => { const a = u * TAU, b = (v - 0.5) * PI; return [Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r, -Math.sin(a) * Math.cos(b) * r]; }, { wrap: true, raw: true, face: (p) => p });
    k.m('brass'); k.tf(0, 0, 0, [PI / 2, 0, 0], () => k.torus(0, 0, 0, r * 1.1, 0.006, 16, 3, { arc: PI * 1.2, phase: -PI * 0.1 + PI }));
  });
}
/** Wall shelf with brackets; origin at wall, top of shelf at y=0. */
export function wallShelf(k, w, d, wood, metal) {
  k.m(wood); k.jitterUV(); k.rb(0, -0.018, d / 2, w, 0.036, d, 0.008);
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.15);
    if (metal) { k.m(metal); k.rod([x, -0.04, 0.01], [x, -0.04, d - 0.04], 0.008, 4); k.rod([x, -0.04, 0.01], [x, -0.24, 0.01], 0.008, 4); k.pipe(qbez([x, -0.22, 0.01], [x, -0.08, 0.04], [x, -0.045, d - 0.06], 4), 0.007, 4); }
    else { k.m(wood, 0.9); k.tf(x, -0.036, 0, -PI / 2, () => k.slab([[0, 0], [d - 0.04, 0], [d - 0.06, -0.04], [0.08, -0.1], [0.04, -0.2], [0, -0.22]], -0.015, 0.015, { back: true })); }
  }
}

/** Simple writing table. */
export function writeTable(k, w, d, wood, o = {}) {
  const h = o.h || 0.76;
  k.m(o.top || wood); k.jitterUV();
  k.rb(0, h - 0.02, 0, w, 0.04, d, 0.012);
  k.m(wood, 0.92);
  k.rb(0, h - 0.1, 0, w - 0.1, 0.12, d - 0.1, 0.008, 1, 'Y');
  const ix = w / 2 - 0.08, iz = d / 2 - 0.08;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn(sx * ix, 0, sz * iz, 0.03, h - 0.15, TURN.leg, 7);
  if (o.stretch !== false) { for (const s of [-1, 1]) k.rb(s * ix, 0.16, 0, 0.03, 0.035, d - 0.16, 0.006); k.rb(0, 0.16, 0, w - 0.16, 0.035, 0.03, 0.006); }
  const nd = w > 1.2 ? 2 : 1;
  for (let i = 0; i < nd; i++) {
    const dw = (w - 0.24) / nd, x = -w / 2 + 0.12 + dw * (i + 0.5);
    k.m(wood); k.rb(x, h - 0.1, d / 2 - 0.045, dw - 0.03, 0.09, 0.02, 0.006);
    k.m(o.metal || 'brass'); knob(k, x, h - 0.1, d / 2 - 0.035, 0.013);
  }
  if (o.col !== false) k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h;
}

/** Bedside cabinet. Returns top height. */
export function nightstand(k, o = {}) {
  const w = o.w || 0.5, d = o.d || 0.42, h = o.h || 0.66, wood = o.wood || 'oak', metal = o.metal || 'brass';
  k.m(wood); k.jitterUV();
  const legH = o.legH ?? 0.1;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn(sx * (w / 2 - 0.04), 0, sz * (d / 2 - 0.04), 0.03, legH + 0.01, [[0.6, 0], [1, 0.4], [0.8, 0.8], [1, 1]], 6);
  k.rb(0, (h - 0.03 + legH) / 2, 0, w - 0.02, h - 0.03 - legH, d - 0.02, 0.01, 1, 'Y');
  k.rb(0, h - 0.017, 0.005, w + 0.04, 0.034, d + 0.04, 0.012);
  if (o.top) { k.m(o.top); k.rb(0, h + 0.006, 0.005, w + 0.02, 0.014, d + 0.02, 0.005); k.m(wood); }
  const fz = d / 2 - 0.01, body = h - 0.03 - legH;
  // drawer
  k.m(wood, 0.95); k.rb(0, h - 0.11, fz + 0.006, w - 0.08, 0.11, 0.02, 0.006);
  const dh = body - 0.22;
  k.rb(0, legH + 0.04 + dh / 2, fz + 0.006, w - 0.08, dh, 0.02, 0.006);
  if (o.arch) { k.m(wood, 0.85); k.tf(0, legH + 0.08, fz + 0.016, 0, () => k.slab(opening(w - 0.18, dh - 0.08, o.arch === 'tudor' ? 'ell' : o.arch, o.arch === 'round' ? 0 : o.arch === 'tudor' ? 0.08 : (w - 0.18) * 0.5, 5), 0, 0.012, { bevel: 0.006 })); }
  else { k.m(wood, 0.88); k.rb(0, legH + 0.04 + dh / 2, fz + 0.018, w - 0.18, dh - 0.1, 0.015, 0.007); }
  k.m(metal);
  if (o.pull) ringPull(k, 0, h - 0.1, fz + 0.016, 0.022); else knob(k, 0, h - 0.11, fz + 0.016);
  knob(k, w / 2 - 0.09, legH + 0.04 + dh * 0.6, fz + 0.016, 0.013);
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h + (o.top ? 0.013 : 0);
}

/** School trunk with a flat-topped or domed lid. Returns top height. */
export function trunk(k, o = {}) {
  const w = o.w || 0.92, h = o.h || 0.44, d = o.d || 0.5, dome = o.dome ?? 0.06;
  const body = o.mat || 'leather', c = o.mat ? 1 : T(o.color || '#5a3a22'), band = o.band || 'oak_dark', metal = o.metal || 'brass';
  k.m(body, c); k.jitterUV();
  k.rb(0, h / 2 + 0.01, 0, w, h - 0.02, d, 0.018, 1, 'y');
  const lid = (u) => { const q = Math.abs(u * 2 - 1); return dome * Math.sqrt(Math.max(0, 1 - q * q * q * q)); };
  k.surf(8, 1, (u, v) => [(v - 0.5) * (w - 0.004), h - 0.005 + lid(u), (0.5 - u) * (d - 0.004)], { face: [0, 1, 0], uv: [d, w] });
  for (const s of [-1, 1]) k.tf(s * (w / 2 - 0.002), h - 0.005, 0, (s * PI) / 2, () => k.poly(Array.from({ length: 9 }, (_, i) => [((i / 8) - 0.5) * (d - 0.01), lid(i / 8)]), 0));
  // seam
  k.m('black'); k.bx(0, h - 0.1, 0, w + 0.004, 0.008, d + 0.004, 'yY');
  k.m(band, o.bandTint ?? 1);
  for (const x of [-0.27, 0.27]) {
    k.bx(x * w, h / 2 + 0.01, 0, 0.05, h - 0.02, d + 0.012, 'yY');
    k.surf(8, 1, (u, v) => [x * w + (v - 0.5) * 0.05, h + 0.002 + lid(u), (0.5 - u) * (d + 0.012)], { face: [0, 1, 0], uv: [d, 0.05] });
  }
  k.bx(0, 0.03, 0, w + 0.014, 0.05, d + 0.014, 'y');
  k.m(metal);
  k.rb(0, h - 0.1, d / 2 + 0.008, 0.08, 0.1, 0.016, 0.006);
  for (const x of [-0.27, 0.27]) k.rb(x * w, h - 0.1, d / 2 + 0.012, 0.04, 0.07, 0.014, 0.004);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.rb(sx * (w / 2 - 0.03), 0.04, sz * (d / 2 - 0.03), 0.08, 0.08, 0.08, 0.012, 1, 'y'); k.rb(sx * (w / 2 - 0.025), h - 0.03, sz * (d / 2 - 0.025), 0.065, 0.065, 0.065, 0.012); }
  k.m('leather_black'); for (const s of [-1, 1]) k.pipe(qbez([s * w / 2, h * 0.62, -0.08], [s * (w / 2 + 0.06), h * 0.5, 0], [s * w / 2, h * 0.62, 0.08], 5), 0.012, 4);
  if (o.col !== false) k.mark('col', 0, 0, 0, { sx: w, sy: h + dome, sz: d });
  return h + dome;
}

/** Wardrobe / armoire. Back at z = -d/2. */
export function armoire(k, o = {}) {
  const w = o.w || 1.3, h = o.h || 2.2, d = o.d || 0.6, wood = o.wood || 'oak_dark', metal = o.metal || 'brass';
  k.m(wood); k.jitterUV();
  k.rb(0, 0.07, 0, w + 0.04, 0.14, d + 0.04, 0.015, 1, 'y');
  k.rb(0, h / 2 + 0.05, 0, w, h - 0.1, d, 0.012, 1, 'yY');
  k.rb(0, h - 0.02, 0.01, w + 0.06, 0.08, d + 0.06, 0.015);
  k.rb(0, h + 0.06, 0.02, w + 0.14, 0.08, d + 0.1, 0.02);
  const fz = d / 2;
  // plinth drawer
  k.rb(0, 0.27, fz + 0.008, w - 0.14, 0.18, 0.025, 0.008);
  const y0 = 0.42, dh = h - 0.52, dw = (w - 0.12) / 2;
  for (const s of [-1, 1]) {
    const x = s * (dw / 2 + 0.005);
    k.m(wood); k.rb(x, y0 + dh / 2, fz + 0.01, dw - 0.01, dh, 0.03, 0.008);
    k.m(o.panel || wood, o.panel ? 1 : 0.85);
    const kind = o.arch || 'seg';
    k.tf(x, y0 + 0.5, fz + 0.025, 0, () => k.slab(opening(dw - 0.16, dh - 0.6, kind, kind === 'seg' ? 0.1 : kind === 'round' ? 0 : (dw - 0.16) * 0.7, 6), 0, 0.015, { bevel: 0.008 }));
    k.rb(x, y0 + 0.25, fz + 0.03, dw - 0.16, 0.32, 0.02, 0.01);
    k.m(metal); knob(k, s * 0.06, y0 + dh * 0.45, fz + 0.025, 0.018); knob(k, s * w * 0.25, 0.27, fz + 0.02, 0.018);
    k.m(wood, 0.95); k.turn(s * (w / 2), 0.14, fz - 0.01, 0.035, h - 0.2, TURN.post, 6);
  }
  if (o.crest !== false) {
    k.m(wood);
    const cw = w * 0.7;
    k.tf(0, h + 0.1, fz, 0, () => k.slab([[-cw / 2, 0], ...spline([[-cw / 2, 0.02], [-cw * 0.25, 0.1], [0, 0.24], [cw * 0.25, 0.1], [cw / 2, 0.02]], 3), [cw / 2, 0]], -0.04, 0.02, { bevel: 0.01, back: true }));
    if (o.finial) { k.m(o.finial); for (const s of [-1, 1]) k.turn(s * (w / 2 - 0.05), h + 0.1, fz - 0.05, 0.04, 0.18, TURN.finial, 6); }
  }
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
}

/** Washstand with basin, towel rail and mirror. */
export function washstand(k, o = {}) {
  const w = 1.0, d = 0.5, h = 0.8, wood = o.wood || 'oak';
  k.m(wood); k.jitterUV();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn(sx * (w / 2 - 0.05), 0, sz * (d / 2 - 0.05), 0.03, h - 0.04, TURN.leg, 7);
  k.rb(0, h - 0.1, 0, w - 0.06, 0.13, d - 0.06, 0.008);
  k.rb(0, 0.18, 0, w - 0.1, 0.03, d - 0.1, 0.008);
  k.rb(0, h + 0.12, -d / 2 + 0.02, w, 0.24, 0.03, 0.01);
  k.m(o.top || 'marble'); k.rb(0, h - 0.015, 0, w + 0.04, 0.035, d + 0.03, 0.01);
  k.m(o.metal || 'brass'); knob(k, -0.22, h - 0.1, d / 2 - 0.03); knob(k, 0.22, h - 0.1, d / 2 - 0.03);
  // towel rail on the side
  k.rod([w / 2 + 0.08, h - 0.08, -0.18], [w / 2 + 0.08, h - 0.08, 0.18], 0.01, 5);
  for (const s of [-1, 1]) k.rod([w / 2 - 0.03, h - 0.08, s * 0.18], [w / 2 + 0.08, h - 0.08, s * 0.18], 0.008, 4);
  k.m('dorm_cloth', T(o.towel || '#cfc6b0'));
  k.surf(6, 8, (u, v) => { const t = v * 2 - 1, a = Math.abs(t); const z = (u - 0.5) * 0.28; const x = w / 2 + 0.08 + Math.sign(t) * (0.015 + a * 0.01) + Math.sin(u * 12) * 0.006 * a; return [x, h - 0.065 - a * (t > 0 ? 0.42 : 0.32), z]; }, { face: [1, 0, 0], uv: [0.3, 0.8] });
  basin(k, -0.12, h, 0.03, 0.2, o.china || '#d8d2c4', o.band || '#3a5a8a');
  folded(k, 0.2, 0.195, 0, [o.towel || '#cfc6b0', '#b8b0a0'], 0.1, 0.9);
  // mirror above
  if (o.mirror !== false) k.tf(0, h + 0.75, -d / 2 + 0.01, 0, () => {
    const pts = circle2(0, 0, 0.28, 20, 0.36);
    k.m('dorm_mirror'); k.poly(pts, 0.02);
    k.m(o.frame || wood); k.mould(pts.slice().reverse(), [[-0.01, 0], [0, 0.04], [0.03, 0.05], [0.06, 0.03], [0.065, 0]], 0, { loop: true, inside: [0.03, -0.05] });
  });
  k.mark('col', 0, 0, 0, { sx: w, sy: h, sz: d });
  return h;
}

/** Peg rail with hanging things. Origin on wall at rail height. */
export function pegRail(k, w, wood, items = []) {
  k.m(wood); k.rb(0, 0, 0.015, w, 0.1, 0.03, 0.008);
  const n = Math.max(items.length, Math.round(w / 0.35));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / n;
    k.m(wood, 0.9); k.rod([x, 0, 0.03], [x, 0.03, 0.12], 0.012, 5); k.ball(x, 0.032, 0.125, 0.02, 1, 6);
    if (items[i]) k.tf(x, 0.02, 0.03, 0, () => items[i](k));
  }
}
export function hangScarf(k, c1, c2) {
  scarf(k, [[-0.03, -0.7, 0.06], [-0.04, -0.3, 0.07], [0, 0.02, 0.07], [0.05, -0.3, 0.1], [0.06, -0.55, 0.11]], 0.13, c1, c2);
}

/** Cheaper chair. */
export function chair(k, wood, seat, o = {}) { P.chair(k, { wood, seat, ...o }); }

/** Upholstered armchair, lighter than the stock one. */
export function armchair(k, o = {}) {
  const mat = o.mat || 'dorm_upholstery', c = T(o.color || (o.mat ? null : '#6e1a16')), w = 0.86, d = 0.84;
  const S = { seg: 1, sub: 3 };
  k.m(o.wood || 'walnut');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.turn(sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1), 0.035, 0.12, [[0.6, 0], [1, 0.6], [0.8, 1]], 6);
  k.m(mat, c); k.jitterUV();
  k.keep(() => { k.aoK = 0.8; k.occ(1); k.soft(0, 0.22, 0, w - 0.04, 0.22, d - 0.04, 0.05, 0.01, { seg: 1, sub: 2 }); });
  k.tf(0, 0.3, -d / 2 + 0.12, [-0.16, 0, 0], () => {
    k.soft(0, 0.38, 0, w - 0.14, 0.78, 0.2, 0.09, 0.04, S);
    k.tf(0, 0.74, 0, [0, 0, PI / 2], () => k.lathe2(0, -(w - 0.16) / 2, 0, [[0, 0], [0.09, 0.03], [0.11, 0.1], [0.11, w - 0.26], [0.09, w - 0.19], [0, w - 0.16]], { seg: 10, crease: 80 }));
  });
  for (const s of [-1, 1]) {
    const x = s * (w / 2 - 0.1);
    k.soft(x, 0.4, 0.02, 0.18, 0.4, d - 0.06, 0.06, 0.012, { seg: 1, sub: 2 });
    k.tf(x + s * 0.015, 0.6, 0.02, [PI / 2, 0, 0], () => k.lathe2(0, -d / 2 + 0.06, 0, [[0, 0], [0.09, 0.02], [0.115, 0.1], [0.115, d - 0.18], [0.1, d - 0.11], [0.05, d - 0.09], [0, d - 0.1]], { seg: 10, crease: 80 }));
    if (o.wing) k.tf(x, 0.82, -0.2, [0, s * 0.25, 0], () => k.soft(0, 0, 0, 0.12, 0.46, 0.4, 0.055, 0.02, { seg: 1, sub: 2 }));
  }
  k.soft(0, 0.39, 0.08, w - 0.36, 0.14, d - 0.24, 0.06, 0.025, S);
  if (o.pillow) { k.m(o.pillowMat || 'brocade', T(o.pillow)); pillow(k, 0.04, 0.64, -0.13, 0.4, 0.15, 0.4, [1.2, 0.25, 0.1]); }
  k.mark('seat', 0, 0, 0.08, { seat: 'chair', h: 0.46 });
  k.mark('col', 0, 0, 0, { sx: w, sy: 0.8, sz: d });
}

/** Round side table. */
export function sideTable(k, r, h, wood) {
  k.m(wood);
  k.lathe2(0, h - 0.035, 0, [[0, 0], [r - 0.015, 0], [r, 0.012], [r, 0.025], [r - 0.01, 0.035], [0, 0.035]], { seg: 20, crease: 50 });
  k.turn(0, 0.12, 0, 0.04, h - 0.15, TURN.baluster, 8);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = Math.cos(a), s = Math.sin(a); k.sweep(PROF.rect(0.045, 0.045, 0.3), bez([0, 0.2, 0], [c * r * 0.3, 0.2, s * r * 0.3], [c * r * 0.5, 0.03, s * r * 0.5], [c * r * 0.8, 0.025, s * r * 0.8], 5), { closed: true, caps: true, crease: 70 }); }
  k.mark('cyl', 0, 0, 0, { r, h });
  return h;
}

/** Chamberstick, cheaper. */
export function chamberstick(k, x, y, z, mat = 'brass', o = {}) {
  k.m(mat);
  k.lathe2(x, y, z, [[0, 0], [0.05, 0], [0.078, 0.018], [0.074, 0.02], [0.05, 0.008], [0.022, 0.01], [0.02, 0.05], [0.016, 0.05]], { seg: 10, crease: 60 });
  k.tf(x + 0.088, y + 0.025, z, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.017, 0.004, 8, 3));
  cheapCandle(k, x, y + 0.04, z, o.ch || 0.11, 0.015, o);
}
export function candlestick(k, x, y, z, mat = 'brass', o = {}) {
  const h = o.h || 0.2, s = h / 0.2;
  k.m(mat);
  k.lathe2(x, y, z, [[0, 0], [0.055, 0], [0.056, 0.01], [0.02, 0.04], [0.013, 0.07], [0.022, 0.1], [0.012, 0.13], [0.012, 0.17], [0.032, 0.195], [0.016, 0.2]].map(([r, v]) => [r * s, v * s]), { seg: 8, crease: 60 });
  cheapCandle(k, x, y + h - 0.005, z, o.ch || 0.16, 0.012, o);
}
export function candleGroup(k, x, y, z, mat = 'pewter', n = 3, o = {}) {
  k.m(mat); k.lathe2(x, y, z, [[0, 0], [0.1, 0], [0.125, 0.015], [0.12, 0.018], [0.1, 0.006], [0, 0.006]], { seg: 12 });
  const H = [0.22, 0.14, 0.1, 0.17];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.4; cheapCandle(k, x + Math.cos(a) * 0.05, y + 0.006, z + Math.sin(a) * 0.05, H[i % 4] * (o.s || 1), 0.024, { drips: 2, ...o }); }
}

/** Chain as a cheap twisted rod with a few links. */
export function chain(k, a, b, r = 0.012) {
  const L = v3.dist(a, b);
  if (L > 1.6) { k.rod(a, b, r * 0.8, 4); return; }
  P.chain(k, a, b, r * 3);
}

/**
 * Pull the room's nav node back from the centre toward the entrance so a centrepiece can stand there.
 * Returns true when the centre is free of nav paths.
 */
export function clearCentre(room, dist) {
  const nav = room.ctx.nav, n = nav?.getNode?.(room.id);
  if (!n) return room.navDist(0, 0) > dist;
  const l = room.L(n.pos);
  if (Math.hypot(l[0], l[2]) > 0.5) return room.navDist(0, 0) > dist * 0.8;
  const edges = nav.adj.get(room.id) || [];
  let dx = 0, dz = 0, lim = dist;
  const dirs = [];
  for (const e of edges) {
    const pts = e.points || [], q = e.a === room.id ? pts[0] || nav.getNode(e.b).pos : pts[pts.length - 1] || nav.getNode(e.a).pos;
    const p = room.L(q), d = Math.hypot(p[0], p[2]) || 1;
    dirs.push([p[0] / d, p[2] / d]); dx += p[0] / d; dz += p[2] / d; lim = Math.min(lim, d - 0.8);
  }
  const dl = Math.hypot(dx, dz);
  if (!edges.length || dl < 1e-3 || lim < 1) return !edges.length;
  dx /= dl; dz /= dl;
  if (dirs.some((d) => d[0] * dx + d[1] * dz < 0.9)) return false;
  n.pos = room.W(dx * lim, 0, dz * lim);
  for (const e of edges) if (e.length > lim) e.length -= lim;
  room.navSegs = room.collectNav();
  return true;
}

/** Daylight shaft that stays dark after dusk. */
export function sunShaft(room, a, b, o) {
  room.shaft(a, b, { ...o, mode: 0 });
  if (room._shaftGate) return;
  room._shaftGate = true;
  let on = true;
  room.updaters.push(() => {
    const want = (room.ctx.world.daylight ?? 0) > 0.05 && !room.ctx.world.env?.lightIsMoon;
    if (want === on) return;
    const e = room.batches.find((q) => q.b.name === `halls.${room.id}.shafts`);
    if (e) { on = want; room.toggle(e.b, on); }
  });
}

/** Scale a light down in daylight. */
export function dayDim(room, l, k = 0.4) { const w = room.ctx.world; room.updaters.push(() => { l.k = lerp(1, k, saturate(w.daylight ?? 0)); }); }

/** Spawn points on open floor near candidate positions. */
export function spawns(room, pts) {
  for (const [x, z] of pts) if (room.free(x, z, 0.35, 0)) room.spawn(x, 0, z, Math.atan2(-x, -z) + room.R.range(-0.6, 0.6));
}

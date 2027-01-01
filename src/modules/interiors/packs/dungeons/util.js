// Layout helpers shared by the smaller rooms.
import { archFn } from '../../lib.js';
import { PI, clamp, lerp, opening, shift } from './common.js';
import { dtorch, respond, voussoirs } from './dress.js';

/** The four walls of a rectangular room keyed by the side they are on. */
export function sides(R) {
  return { n: R.wallFacing(0, 1), s: R.wallFacing(0, -1), w: R.wallFacing(1, 0), e: R.wallFacing(-1, 0) };
}
/** Wall coordinate u of a room point. */
export const uOf = (w, x, z) => (x - w.x) * w.tx + (z - w.z) * w.tz;

/** Height of the vault where it meets wall w at u. */
export function wallTop(R, w, u) {
  const C = R.cell.ceil;
  if (C.custom) return C.custom(w, u);
  if ((C.type === 'rib' || C.type === 'groin') && C.nx) {
    const p = w.pt(u), f = archFn(C.pointed), alongX = Math.abs(w.nz) > 0.7;
    const t = alongX ? (p[0] - R.x0) / C.bx : (p[1] - R.z0) / C.bz, k = clamp(t, 0, (alongX ? C.nx : C.nz) - 1e-6);
    return C.ys + C.rise * 0.94 * f((k - Math.floor(k)) * 2 - 1);
  }
  if (C.type === 'barrel') { const p = w.pt(u, 0.01); return R.ceilAt(p[0], p[1]); }
  return R.ceilAt(...w.pt(u, 0.3));
}
/** Bay boundaries along a wall, in ascending u. */
export function bays(R, w) {
  const C = R.cell.ceil, out = [-w.len / 2];
  if (C.nx && (C.type === 'rib' || C.type === 'groin')) {
    const alongX = Math.abs(w.nz) > 0.7, n = alongX ? C.nx : C.nz, b = alongX ? C.bx : C.bz, m = [];
    for (let i = 1; i < n; i++) m.push(alongX ? uOf(w, R.x0 + i * b, w.z) : uOf(w, w.x, R.z0 + i * b));
    out.push(...m.sort((a, b2) => a - b2));
  }
  out.push(w.len / 2);
  return out;
}
export const nearDoor = (w, u, m) => w.doors.some((d) => u > d.u0 - m && u < d.u1 + m);

/** Engaged piers at bay divisions (use with style.shafts=false). */
export function responds(R, o = {}) {
  const C = R.cell.ceil, list = [];
  if (!C.nx) return list;
  for (const w of R.walls) {
    const b = bays(R, w);
    for (let i = 1; i < b.length - 1; i++) {
      const u = b[i], wd = o.w || 0.6, d = o.d || 0.3;
      if (nearDoor(w, u, wd / 2 + 0.4) || w.slots.some((s) => Math.abs(s.u - u) < s.o.w / 2 + 0.4)) continue;
      w.used.push([u - wd / 2 - 0.05, u + wd / 2 + 0.05]);
      list.push({ w, u, d });
      w.at(u, () => { if (d > 0.25) R.solid(0, d / 2, wd, d, 2.5, 0, { shadow: false }); R.geo((g) => respond(g, 0, wd, d, C.ys, { mat: o.mat || R.style.trim, shaft: o.shaft, cap: o.cap || 0.4, shaftR: o.shaftR })); });
    }
  }
  return list;
}

/** Subtract intervals. */
export function cut(iv, cuts) {
  let res = iv.map((q) => q.slice());
  for (const [a, b] of cuts) { const nx = []; for (const [p, q] of res) { if (b <= p || a >= q) { nx.push([p, q]); continue; } if (a > p) nx.push([p, a]); if (b < q) nx.push([b, q]); } res = nx; }
  return res;
}
/** Free spans of a wall. */
export const spans = (w, o = {}) => w.free({ margin: o.margin ?? 0.4, edge: o.edge ?? 0.1, h: o.h ?? 3 }).filter(([a, b]) => b - a >= (o.min ?? 1));

/** Heavier surround for a doorway, drawn in the door's wall frame. */
export function doorCase(R, d, o = {}) {
  if (d.secret) return;
  const spec = R.W.doorSpec(d.P), pts = spec.pts;
  R.onWall(d, () => R.geo((g) => {
    g.m(o.mat || R.style.trim);
    const big = pts.map((p) => [p[0] * ((spec.w + 0.5) / spec.w), p[1] + (p[1] > 0.01 ? 0.25 : 0)]);
    if (o.voussoir !== false) voussoirs(g, big, 0, 0, 0.02, o.vw || 0.32, 0.1);
    const spring = big[1][1], hw = spec.w / 2 + 0.25;
    for (const s of [-1, 1]) { let y = 0, i = 0; while (y < spring - 0.1) { const h = Math.min(0.42, spring - y), ww = (i++ % 2 ? 0.26 : 0.4); g.jit(0.2); g.bmm(s > 0 ? hw : -hw - ww, y + 0.005, 0, s > 0 ? hw + ww : -hw, y + h - 0.005, 0.1, 0.02); y += h; } }
    g.c(1);
  }));
}

/** Torches spread along the walls. */
export function wallTorches(R, n, o = {}) {
  const y = o.y || 2.2, cands = [];
  for (const w of o.walls || R.walls) for (const [a, b] of spans(w, { min: 0.8, edge: 0.8, margin: 0.5 })) { const k = Math.max(1, Math.floor((b - a) / 3)); for (let i = 0; i < k; i++) cands.push({ w, u: lerp(a + 0.3, b - 0.3, (i + 0.5) / k) }); }
  const chosen = [];
  for (let i = 0; i < n && cands.length; i++) {
    let best = null, bs = -1;
    for (const c of cands) { const p = c.w.pt(c.u); let dmin = 1e9; for (const q of [...chosen, ...(o.avoid || [])]) dmin = Math.min(dmin, Math.hypot(q[0] - p[0], q[1] - p[1])); if (!chosen.length && !o.avoid) dmin = -Math.hypot(p[0] - (o.x ?? R.cx), p[1] - (o.z ?? R.cz)) + 100; if (dmin > bs) { bs = dmin; best = c; } }
    if (!best || (chosen.length && bs < (o.sep || 3))) break;
    cands.splice(cands.indexOf(best), 1); chosen.push(best.w.pt(best.u));
    best.w.used.push([best.u - 0.35, best.u + 0.35]);
    best.w.at(best.u, () => dtorch(R, 0, y, o.z || 0, 0, o));
  }
  return chosen;
}

/** A frame for furnishing: origin at room centre, +Z toward the wall opposite the main door. */
export function frontFrame(R) {
  const d = R.doors.find((q) => !q.secret) || { x: R.cx, z: R.z1, nx: 0, nz: -1 };
  const yaw = Math.round(Math.atan2(d.nx, d.nz) / (PI / 2)) * (PI / 2);
  const swap = Math.abs(Math.sin(yaw)) > 0.5;
  const hw = (swap ? R.dp : R.w) / 2, hd = (swap ? R.w : R.dp) / 2;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const toL = (x, z) => { const dx = x - R.cx, dz = z - R.cz; return [dx * c - dz * s, dx * s + dz * c]; };
  const toW = (x, z) => [R.cx + x * c + z * s, R.cz - x * s + z * c];
  return { yaw, hw, hd, door: toL(d.x, d.z), toL, toW, run: (fn) => R.at(R.cx, 0, R.cz, yaw, fn), front: R.wallFacing(-d.nx, -d.nz), back: R.wallFacing(d.nx, d.nz) };
}
void shift; void opening;

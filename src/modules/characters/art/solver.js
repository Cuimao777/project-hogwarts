// Skeleton solver: turns a pose vector into skinning matrices. Allocation free.
import { B, NBONES, BIND, BIND_F, armDir, UPPER_LEN, FORE_LEN, THIGH_LEN, SHIN_LEN, SKIRT_N, SKIRT_ANG, SKIRT_TOP, SKIRT_MID, SKIRT_END, HIP } from './rig.js';
import { P, arm, leg, prop, A_POS, A_POLE, A_SPACE, A_FING, A_PALM, A_ORIENT, A_GRIP, A_TWIST, L_POS, L_POLE, L_PITCH, L_YAW, L_TOE, L_ROLL, R_POS, R_FWD, R_UP, R_ATTACH, R_SPACE, R_SCALE } from './pose.js';

const { sin, cos, sqrt, abs, atan2, acos, PI } = Math;
const max = (a, b) => (a > b ? a : b), min = (a, b) => (a < b ? a : b);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const sstep = (a, b, x) => { let t = (x - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

// Global (model-space) bone transforms. R: 9 floats, columns = images of X,Y,Z axes.
export const GR = new Float32Array(NBONES * 9);
export const GT = new Float32Array(NBONES * 3);
export const GS = new Float32Array(NBONES * 3); // per-axis scale in bone space

const M1 = new Float32Array(9), M2 = new Float32Array(9), M3 = new Float32Array(9), M4 = new Float32Array(9);

/** R = Ry * Rx * Rz */
export function euler(o, oo, x, y, z) {
  let cx = 1, sx = 0, cy = 1, sy = 0, cz = 1, sz = 0;
  if (x !== 0) { cx = cos(x); sx = sin(x); }
  if (y !== 0) { cy = cos(y); sy = sin(y); }
  if (z !== 0) { cz = cos(z); sz = sin(z); }
  o[oo] = cy * cz + sy * sx * sz; o[oo + 1] = cx * sz; o[oo + 2] = -sy * cz + cy * sx * sz;
  o[oo + 3] = -cy * sz + sy * sx * cz; o[oo + 4] = cx * cz; o[oo + 5] = sy * sz + cy * sx * cz;
  o[oo + 6] = sy * cx; o[oo + 7] = -sx; o[oo + 8] = cy * cx;
}
/** o = a * b (o may alias neither... handled via temps) */
function mmul(o, oo, a, ao, b, bo) {
  const a0 = a[ao], a1 = a[ao + 1], a2 = a[ao + 2], a3 = a[ao + 3], a4 = a[ao + 4], a5 = a[ao + 5], a6 = a[ao + 6], a7 = a[ao + 7], a8 = a[ao + 8];
  let x = b[bo], y = b[bo + 1], z = b[bo + 2];
  o[oo] = a0 * x + a3 * y + a6 * z; o[oo + 1] = a1 * x + a4 * y + a7 * z; o[oo + 2] = a2 * x + a5 * y + a8 * z;
  x = b[bo + 3]; y = b[bo + 4]; z = b[bo + 5];
  o[oo + 3] = a0 * x + a3 * y + a6 * z; o[oo + 4] = a1 * x + a4 * y + a7 * z; o[oo + 5] = a2 * x + a5 * y + a8 * z;
  x = b[bo + 6]; y = b[bo + 7]; z = b[bo + 8];
  o[oo + 6] = a0 * x + a3 * y + a6 * z; o[oo + 7] = a1 * x + a4 * y + a7 * z; o[oo + 8] = a2 * x + a5 * y + a8 * z;
}
function axisAngle(o, x, y, z, ang) { axisCS(o, x, y, z, cos(ang), sin(ang)); }
function axisCS(o, x, y, z, c, s) {
  const t = 1 - c;
  o[0] = t * x * x + c; o[1] = t * x * y + s * z; o[2] = t * x * z - s * y;
  o[3] = t * x * y - s * z; o[4] = t * y * y + c; o[5] = t * y * z + s * x;
  o[6] = t * x * z + s * y; o[7] = t * y * z - s * x; o[8] = t * z * z + c;
}
const V = new Float32Array(12);
/** rotate vector by bone b's rotation into V[i..] */
function rotv(b, x, y, z, i = 0) {
  const o = b * 9;
  V[i] = GR[o] * x + GR[o + 3] * y + GR[o + 6] * z;
  V[i + 1] = GR[o + 1] * x + GR[o + 4] * y + GR[o + 7] * z;
  V[i + 2] = GR[o + 2] * x + GR[o + 5] * y + GR[o + 8] * z;
}
/** transform a bind-space point by bone b into V[i..] */
export function xform(b, x, y, z, out = V, i = 0) {
  const o = b * 9, t = b * 3;
  const dx = (x - BIND_F[t]) * GS[t], dy = (y - BIND_F[t + 1]) * GS[t + 1], dz = (z - BIND_F[t + 2]) * GS[t + 2];
  out[i] = GT[t] + GR[o] * dx + GR[o + 3] * dy + GR[o + 6] * dz;
  out[i + 1] = GT[t + 1] + GR[o + 1] * dx + GR[o + 4] * dy + GR[o + 7] * dz;
  out[i + 2] = GT[t + 2] + GR[o + 2] * dx + GR[o + 5] * dy + GR[o + 8] * dz;
  return out;
}
function place(b, par, ox = 0, oy = 0, oz = 0) {
  const t = b * 3, q = par * 3, o = par * 9;
  const dx = (BIND_F[t] + ox - BIND_F[q]) * GS[q], dy = (BIND_F[t + 1] + oy - BIND_F[q + 1]) * GS[q + 1], dz = (BIND_F[t + 2] + oz - BIND_F[q + 2]) * GS[q + 2];
  GT[t] = GT[q] + GR[o] * dx + GR[o + 3] * dy + GR[o + 6] * dz;
  GT[t + 1] = GT[q + 1] + GR[o + 1] * dx + GR[o + 4] * dy + GR[o + 7] * dz;
  GT[t + 2] = GT[q + 2] + GR[o + 2] * dx + GR[o + 5] * dy + GR[o + 8] * dz;
}
function child(b, par, x, y, z) { // local euler
  euler(M1, 0, x, y, z); mmul(GR, b * 9, GR, par * 9, M1, 0); place(b, par);
}
function copyR(b, par) { const o = b * 9, q = par * 9; for (let i = 0; i < 9; i++) GR[o + i] = GR[q + i]; }

/** Build frame with primary axis d (col 1) and secondary hint h (col 2). */
function frame(o, dx, dy, dz, hx, hy, hz) {
  let l = sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l;
  let k = hx * dx + hy * dy + hz * dz; hx -= dx * k; hy -= dy * k; hz -= dz * k;
  l = sqrt(hx * hx + hy * hy + hz * hz);
  if (l < 1e-5) { hx = -dz; hy = 0; hz = dx; if (abs(dy) > 0.9 || (hx === 0 && hz === 0)) { hx = 1 - dx * dx; hy = -dx * dy; hz = -dx * dz; } l = sqrt(hx * hx + hy * hy + hz * hz) || 1; }
  hx /= l; hy /= l; hz /= l;
  o[0] = dy * hz - dz * hy; o[1] = dz * hx - dx * hz; o[2] = dx * hy - dy * hx;
  o[3] = dx; o[4] = dy; o[5] = dz; o[6] = hx; o[7] = hy; o[8] = hz;
}
/** R = F * Fb^T */
function frameTo(b, F, Fb) {
  const o = b * 9, f0 = F[0], f1 = F[1], f2 = F[2], f3 = F[3], f4 = F[4], f5 = F[5], f6 = F[6], f7 = F[7], f8 = F[8];
  let x = Fb[0], y = Fb[3], z = Fb[6];
  GR[o] = f0 * x + f3 * y + f6 * z; GR[o + 1] = f1 * x + f4 * y + f7 * z; GR[o + 2] = f2 * x + f5 * y + f8 * z;
  x = Fb[1]; y = Fb[4]; z = Fb[7];
  GR[o + 3] = f0 * x + f3 * y + f6 * z; GR[o + 4] = f1 * x + f4 * y + f7 * z; GR[o + 5] = f2 * x + f5 * y + f8 * z;
  x = Fb[2]; y = Fb[5]; z = Fb[8];
  GR[o + 6] = f0 * x + f3 * y + f6 * z; GR[o + 7] = f1 * x + f4 * y + f7 * z; GR[o + 8] = f2 * x + f5 * y + f8 * z;
}

// bind frames
const F_ARM = [new Float32Array(9), new Float32Array(9)], F_HAND = [new Float32Array(9), new Float32Array(9)], F_LEG = new Float32Array(9);
const ADIR = [armDir(1), armDir(-1)];
for (let k = 0; k < 2; k++) {
  const d = ADIR[k], s = k ? -1 : 1;
  frame(F_ARM[k], d[0], d[1], d[2], 0, 0, -1); // elbow points backward in bind
  // palm normal in bind: inward
  const px = -s * cos(Math.atan2(abs(d[0]), -d[1])), py = -abs(d[0]);
  frame(F_HAND[k], d[0], d[1], d[2], px, py, 0);
}
frame(F_LEG, 0, -1, 0, 0, 0, 1);
const PALM_B = [0, 1].map((k) => [F_HAND[k][6], F_HAND[k][7], F_HAND[k][8]]);
// the slight give at the wrist of a hand left to itself
const GIVE = [0, 1].map((k) => { const d0 = ADIR[k], pb = PALM_B[k], m = new Float32Array(9); axisAngle(m, d0[1] * pb[2] - d0[2] * pb[1], d0[2] * pb[0] - d0[0] * pb[2], d0[0] * pb[1] - d0[1] * pb[0], 0.10); return m; });
const wrap = (a) => (a > PI || a < -PI ? (abs(a) < 3 * PI ? a - (a > 0 ? 2 : -2) * PI : atan2(sin(a), cos(a))) : a);

const IK = new Float32Array(9); // mid3, end3, bend3
function ik2(sx, sy, sz, tx, ty, tz, a, b, px, py, pz) {
  let dx = tx - sx, dy = ty - sy, dz = tz - sz;
  let d = sqrt(dx * dx + dy * dy + dz * dz);
  if (d < 1e-5) { dx = 0; dy = -1; dz = 0; d = 1e-5; } else { dx /= d; dy /= d; dz /= d; }
  const maxd = (a + b) * 0.9995;
  // soft reach limit
  const soft = (a + b) * 0.96;
  if (d > soft) { const r = maxd - soft; d = soft + r * (1 - Math.exp(-(d - soft) / r)); }
  d = max(d, abs(a - b) + 0.02);
  const x = (a * a + d * d - b * b) / (2 * d), h = sqrt(max(a * a - x * x, 0));
  let k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k;
  let l = sqrt(px * px + py * py + pz * pz);
  if (l < 1e-4) { px = -dy; py = dx; pz = 0; l = sqrt(px * px + py * py) || 1; if (l < 1e-4) { px = 1; l = 1; } }
  px /= l; py /= l; pz /= l;
  IK[0] = sx + dx * x + px * h; IK[1] = sy + dy * x + py * h; IK[2] = sz + dz * x + pz * h;
  IK[3] = sx + dx * d; IK[4] = sy + dy * d; IK[5] = sz + dz * d;
  IK[6] = px; IK[7] = py; IK[8] = pz;
}

function setT(b, x, y, z) { GT[b * 3] = x; GT[b * 3 + 1] = y; GT[b * 3 + 2] = z; }

// scratch for legs
const KNEE = new Float32Array(6), ANK = new Float32Array(6), HIPP = new Float32Array(6);
export const OUT = { hand: new Float32Array(6), head: new Float32Array(3), tip: new Float32Array(3) };

/**
 * ctx: per-character solve inputs
 *  c.girth, c.headScale, c.shoulderW, c.hipW
 *  c.sway[3] (model space displacement tendency, metres at hem), c.sway2[3] lighter/faster for hair & scarf
 *  c.twist (skirt twist rad), c.lookYaw, c.lookPitch, c.lookW
 *  c.skirtLen, c.flare, c.time
 */
export function solve(p, c) {
  GS.fill(1);
  // ---------------- torso
  const g = c.girth;
  setT(B.pelvis, p[P.root], p[P.root + 1], p[P.root + 2]);
  euler(GR, B.pelvis * 9, p[P.rootR], p[P.rootR + 1], p[P.rootR + 2]);
  if (p[P.twist] !== 0) { euler(M1, 0, 0, p[P.twist], 0); mmul(GR, B.pelvis * 9, GR, B.pelvis * 9, M1, 0); }
  child(B.spine, B.pelvis, p[P.spine], p[P.spine + 1], p[P.spine + 2]);
  const br = p[P.breath];
  child(B.chest, B.spine, p[P.chest] - br * 0.012, p[P.chest + 1], p[P.chest + 2]);
  GS[B.chest * 3] = 1 + br * 0.008; GS[B.chest * 3 + 2] = 1 + br * 0.018;

  // head with look-at
  let hx = p[P.head], hy = p[P.head + 1], hz = p[P.head + 2];
  const lw = c.lookW * p[P.look];
  if (lw > 0.001) {
    // express desired model-space look relative to chest
    const o = B.chest * 9;
    const cyaw = atan2(GR[o + 6], GR[o + 8]), cpit = -Math.asin(clamp(GR[o + 7], -1, 1));
    let ry = wrap(c.lookYaw - cyaw);
    ry = clamp(ry, -1.25, 1.25);
    const rx = clamp(c.lookPitch - cpit, -0.75, 0.6);
    hy += (ry - hy) * lw; hx += (rx - hx) * lw; hz *= 1 - lw * 0.6;
  }
  child(B.neck, B.chest, hx * 0.4, hy * 0.4, hz * 0.4);
  child(B.head, B.neck, hx * 0.6, hy * 0.6, hz * 0.6);
  const hs = c.headScale;
  GS[B.head * 3] = hs * c.headW; GS[B.head * 3 + 1] = hs; GS[B.head * 3 + 2] = hs;

  xform(B.head, 0, 1.60, 0.02, OUT.head, 0);

  // ---------------- arms
  for (let k = 0; k < 2; k++) {
    const s = k ? -1 : 1, a = arm(k);
    const shrug = p[P.shrug + k] + br * 0.01, reach = p[P.reach + k];
    child(B.clav[k], B.chest, 0, -s * reach, s * shrug);
    const up = B.upper[k], fo = B.fore[k], ha = B.hand[k];
    place(up, B.clav[k], s * (c.shoulderW + g * 0.022), 0, 0);
    const sx = GT[up * 3], sy = GT[up * 3 + 1], sz = GT[up * 3 + 2];
    // target
    const sp = p[a + A_SPACE];
    let tx = p[a + A_POS], ty = p[a + A_POS + 1], tz = p[a + A_POS + 2];
    let px = p[a + A_POLE], py = p[a + A_POLE + 1], pz = p[a + A_POLE + 2];
    let fx = p[a + A_FING], fy = p[a + A_FING + 1], fz = p[a + A_FING + 2];
    let nx = p[a + A_PALM], ny = p[a + A_PALM + 1], nz = p[a + A_PALM + 2];
    if (sp < 0.999) {
      // widen with girth in chest space
      const wx = tx + s * (max(g, -0.5) * 0.045 + c.belly * 0.03) * (1 - sstep(1.3, 1.6, ty)) ;
      const wz = tz + (tz > 0.05 ? (max(g, 0) * 0.04 + c.belly * 0.09) * sstep(1.45, 1.1, ty) : 0);
      xform(B.chest, wx, ty, wz, V, 0);
      const w = 1 - sp;
      tx += (V[0] - tx) * w; ty += (V[1] - ty) * w; tz += (V[2] - tz) * w;
      rotv(B.chest, px, py, pz, 3); px += (V[3] - px) * w; py += (V[4] - py) * w; pz += (V[5] - pz) * w;
      if (p[a + A_ORIENT] > 0.001) {
        rotv(B.chest, fx, fy, fz, 3); fx += (V[3] - fx) * w; fy += (V[4] - fy) * w; fz += (V[5] - fz) * w;
        rotv(B.chest, nx, ny, nz, 3); nx += (V[3] - nx) * w; ny += (V[4] - ny) * w; nz += (V[5] - nz) * w;
      }
    }
    ik2(sx, sy, sz, tx, ty, tz, UPPER_LEN, FORE_LEN, px, py, pz);
    const ex = IK[0], ey = IK[1], ez = IK[2], wx = IK[3], wy = IK[4], wz = IK[5];
    frame(M2, ex - sx, ey - sy, ez - sz, IK[6], IK[7], IK[8]);
    frameTo(up, M2, F_ARM[k]);
    setT(fo, ex, ey, ez); setT(ha, wx, wy, wz);
    let dx = (wx - ex) / FORE_LEN, dy = (wy - ey) / FORE_LEN, dz = (wz - ez) / FORE_LEN;
    frame(M2, dx, dy, dz, IK[6], IK[7], IK[8]);
    frameTo(fo, M2, F_ARM[k]);
    // default hand = forearm frame + twist
    const tw = p[a + A_TWIST] * s;
    if (tw !== 0) { axisAngle(M3, dx, dy, dz, tw); mmul(GR, ha * 9, M3, 0, GR, fo * 9); } else copyR(ha, fo);
    const ow = p[a + A_ORIENT];
    if (ow < 0.999) {
      // a hand left to itself hangs with a slight give at the wrist
      if (ow === 0) mmul(GR, ha * 9, GR, ha * 9, GIVE[k], 0);
      else {
        const d0 = ADIR[k], pb = PALM_B[k];
        axisAngle(M3, d0[1] * pb[2] - d0[2] * pb[1], d0[2] * pb[0] - d0[0] * pb[2], d0[0] * pb[1] - d0[1] * pb[0], 0.10 * (1 - ow));
        mmul(GR, ha * 9, GR, ha * 9, M3, 0);
      }
    }
    let twist = tw;
    if (ow > 0.001) {
      const pb = PALM_B[k];
      rotv(ha, pb[0], pb[1], pb[2], 0);
      let gx = dx + (fx - dx) * ow, gy = dy + (fy - dy) * ow, gz = dz + (fz - dz) * ow;
      // limit wrist bend
      let l = sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l;
      const dt = gx * dx + gy * dy + gz * dz;
      if (dt < 0.2) { const q = 0.2 - dt; gx += dx * q * 1.5; gy += dy * q * 1.5; gz += dz * q * 1.5; }
      const mx = V[0] + (nx - V[0]) * ow, my = V[1] + (ny - V[1]) * ow, mz = V[2] + (nz - V[2]) * ow;
      frame(M4, gx, gy, gz, mx, my, mz);
      frameTo(ha, M4, F_HAND[k]);
      // share twist with the forearm
      rotv(fo, pb[0], pb[1], pb[2], 0);
      const qx = M4[6], qy = M4[7], qz = M4[8];
      const cx = V[1] * qz - V[2] * qy, cy = V[2] * qx - V[0] * qz, cz = V[0] * qy - V[1] * qx;
      twist = atan2(cx * dx + cy * dy + cz * dz, V[0] * qx + V[1] * qy + V[2] * qz);
    }
    if (twist !== 0) { axisAngle(M3, dx, dy, dz, twist * 0.55); mmul(GR, fo * 9, M3, 0, GR, fo * 9); }
    // fingers curl about the hand's width axis
    const grip = p[a + A_GRIP];
    const hsc = c.handScale;
    if (hsc !== 1) { GS[ha * 3] = GS[ha * 3 + 1] = GS[ha * 3 + 2] = hsc; }
    // curl axis in bind = cross(dir, palm)
    const d0 = ADIR[k], pb = PALM_B[k];
    const ax = d0[1] * pb[2] - d0[2] * pb[1], ay = d0[2] * pb[0] - d0[0] * pb[2], az = d0[0] * pb[1] - d0[1] * pb[0];
    const f1 = B.fing[k], f2 = B.fing2[k];
    // light grips stay soft and open; firm grips close fully around what they hold
    const firm = sstep(0.35, 0.85, grip), gc = grip * (0.55 + 0.45 * firm);
    axisAngle(M3, ax, ay, az, gc * 1.3); mmul(GR, f1 * 9, GR, ha * 9, M3, 0); place(f1, ha);
    axisAngle(M3, ax, ay, az, gc * 1.35 + 0.06); mmul(GR, f2 * 9, GR, f1 * 9, M3, 0); place(f2, f1);
    if (hsc !== 1) for (let i = 0; i < 3; i++) { GS[f1 * 3 + i] = hsc; GS[f2 * 3 + i] = hsc; }
    // grip point
    const gl = 0.075;
    xform(ha, BIND_F[ha * 3] + d0[0] * gl + pb[0] * 0.03, BIND_F[ha * 3 + 1] + d0[1] * gl + pb[1] * 0.03, BIND_F[ha * 3 + 2], OUT.hand, k * 3);

    // sleeve drape: hang toward gravity
    if (!(c.use & 16)) continue;
    const sl = B.sleeve[k];
    place(sl, fo);
    // bind "down" for the drape is the inward/back direction; rotate forearm frame so that the underside points down
    rotv(fo, -s * 0.8, -0.35, -0.3, 0);
    let ux = V[0], uy = V[1], uz = V[2]; let l = sqrt(ux * ux + uy * uy + uz * uz); ux /= l; uy /= l; uz /= l;
    let gx = c.sway[0] * 2.5, gy = -1 + c.sway[1] * 2, gz = c.sway[2] * 2.5;
    l = sqrt(gx * gx + gy * gy + gz * gz); gx /= l; gy /= l; gz /= l;
    // remove most of the along-arm component so the sleeve doesn't invert through the arm
    const al = gx * dx + gy * dy + gz * dz;
    const keep = 0.35;
    gx -= dx * al * (1 - keep); gy -= dy * al * (1 - keep); gz -= dz * al * (1 - keep);
    l = sqrt(gx * gx + gy * gy + gz * gz) || 1; gx /= l; gy /= l; gz /= l;
    const dd = ux * gx + uy * gy + uz * gz;
    const amt = 0.75 * (1 - p[P.lie]) * (dd < 0.3 ? 0.55 + 0.45 * sstep(-0.6, 0.3, dd) : 1);
    gx = ux + (gx - ux) * amt; gy = uy + (gy - uy) * amt; gz = uz + (gz - uz) * amt;
    rotBetween(M3, ux, uy, uz, gx, gy, gz);
    mmul(GR, sl * 9, M3, 0, GR, fo * 9);
  }

  // ---------------- legs
  for (let k = 0; k < 2; k++) {
    const s = k ? -1 : 1, a = leg(k);
    const th = B.thigh[k], sh = B.shin[k], ft = B.foot[k], to = B.toe[k];
    place(th, B.pelvis, s * g * 0.012, 0, 0);
    const sx = GT[th * 3], sy = GT[th * 3 + 1], sz = GT[th * 3 + 2];
    ik2(sx, sy, sz, p[a + L_POS], p[a + L_POS + 1], p[a + L_POS + 2], THIGH_LEN, SHIN_LEN, p[a + L_POLE], p[a + L_POLE + 1], p[a + L_POLE + 2]);
    frame(M2, IK[0] - sx, IK[1] - sy, IK[2] - sz, IK[6], IK[7], IK[8]); frameTo(th, M2, F_LEG);
    setT(sh, IK[0], IK[1], IK[2]);
    frame(M2, IK[3] - IK[0], IK[4] - IK[1], IK[5] - IK[2], IK[6], IK[7], IK[8]); frameTo(sh, M2, F_LEG);
    setT(ft, IK[3], IK[4], IK[5]);
    HIPP[k * 3] = sx; HIPP[k * 3 + 1] = sy; HIPP[k * 3 + 2] = sz;
    KNEE[k * 3] = IK[0]; KNEE[k * 3 + 1] = IK[1]; KNEE[k * 3 + 2] = IK[2];
    ANK[k * 3] = IK[3]; ANK[k * 3 + 1] = IK[4]; ANK[k * 3 + 2] = IK[5];
    // foot orientation: in model space normally; follows the shin frame when lying/flying
    euler(M1, 0, p[a + L_PITCH], s * p[a + L_YAW], s * p[a + L_ROLL]);
    const follow = max(max(p[P.lie], p[P.fly]), p[P.footF]);
    if (follow > 0.001) {
      mmul(M3, 0, GR, sh * 9, M1, 0);
      blendR(ft, M1, M3, follow);
    } else for (let i = 0; i < 9; i++) GR[ft * 9 + i] = M1[i];
    child(to, ft, -p[a + L_TOE], 0, 0);
  }

  solveSkirt(p, c);
  solveSecondary(p, c);
  if (c.propA || c.propB) solveProps(p, c);
}

function blendR(b, A, Bm, t) {
  // lerp two axes and re-orthonormalise
  const o = b * 9;
  let yx = A[3] + (Bm[3] - A[3]) * t, yy = A[4] + (Bm[4] - A[4]) * t, yz = A[5] + (Bm[5] - A[5]) * t;
  const zx = A[6] + (Bm[6] - A[6]) * t, zy = A[7] + (Bm[7] - A[7]) * t, zz = A[8] + (Bm[8] - A[8]) * t;
  frame(M4, yx, yy, yz, zx, zy, zz);
  for (let i = 0; i < 9; i++) GR[o + i] = M4[i];
}

function rotBetween(o, ax, ay, az, bx, by, bz) {
  let l = sqrt(bx * bx + by * by + bz * bz) || 1; bx /= l; by /= l; bz /= l;
  const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
  const s = sqrt(cx * cx + cy * cy + cz * cz), d = ax * bx + ay * by + az * bz;
  if (s < 1e-5) { o[0] = 1; o[1] = 0; o[2] = 0; o[3] = 0; o[4] = 1; o[5] = 0; o[6] = 0; o[7] = 0; o[8] = 1; return; }
  const n = sqrt(s * s + d * d);
  axisCS(o, cx / s, cy / s, cz / s, d / n, s / n);
}

// ------------------------------------------------------------------ skirt
const LA = SKIRT_TOP - 0.04 - SKIRT_MID, LB = SKIRT_MID - SKIRT_END;
const SK_C = Float32Array.from(SKIRT_ANG, (a) => cos(a)), SK_S = Float32Array.from(SKIRT_ANG, (a) => sin(a));
const legB = new Float32Array(2);
const legA = new Float32Array(8); // per leg: thigh fwd angle, thigh side angle, shin fwd, shin side

function solveSkirt(p, c) {
  if (c.noSkirt) return;
  const sit = p[P.sit], fly = p[P.fly], lie = p[P.lie];
  // reference yaw frame of the pelvis
  const o = B.pelvis * 9;
  // robust heading from the pelvis X axis
  const hl0 = sqrt(GR[o] * GR[o] + GR[o + 2] * GR[o + 2]) || 1;
  const cy = GR[o] / hl0, sy = -GR[o + 2] / hl0;
  // leg angles in heading frame (forward positive)
  for (let k = 0; k < 2; k++) {
    const i = k * 3;
    let dx = KNEE[i] - HIPP[i], dy = KNEE[i + 1] - HIPP[i + 1], dz = KNEE[i + 2] - HIPP[i + 2];
    let lx = dx * cy - dz * sy, lz = dx * sy + dz * cy;
    legA[k * 4] = atan2(lz, -dy);
    legA[k * 4 + 1] = Math.asin(clamp(lx / THIGH_LEN, -1, 1));
    dx = ANK[i] - KNEE[i]; dy = ANK[i + 1] - KNEE[i + 1]; dz = ANK[i + 2] - KNEE[i + 2];
    lx = dx * cy - dz * sy; lz = dx * sy + dz * cy;
    legA[k * 4 + 2] = atan2(lz, -dy); legA[k * 4 + 3] = Math.asin(clamp(lx / SHIN_LEN, -1, 1));
  }
  const tL = legA[0], tR = legA[4], sL = legA[2], sR = legA[6];
  // sway in heading frame
  const swx = c.sway[0] * cy - c.sway[2] * sy, swz = c.sway[0] * sy + c.sway[2] * cy, swy = c.sway[1];
  const lenB = max(0.05, (0.95 - (0.95 - SKIRT_END) * c.skirtLen) < SKIRT_MID ? SKIRT_MID - (0.95 - (0.95 - SKIRT_END) * c.skirtLen) : 0.05);
  const ground = p[P.ground];
  const stiff = c.clothK;
  const tMax = max(tL, tR), tMin = min(tL, tR);
  // backward swing the lower panel needs to clear each shin, allowing for the slack inside the hem
  for (let k = 0; k < 2; k++) {
    const i = k * 3;
    const kz = (KNEE[i] - HIPP[i]) * sy + (KNEE[i + 2] - HIPP[i + 2]) * cy, ky = HIPP[i + 1] - KNEE[i + 1];
    const az = (ANK[i] - HIPP[i]) * sy + (ANK[i + 2] - HIPP[i + 2]) * cy, ay = HIPP[i + 1] - ANK[i + 1];
    const mz = min(kz + 0.06, 0) * 0.88, my = LA;
    // aim at a point part-way down the shin
    const qz = kz + (az - kz) * 0.75, qy = ky + (ay - ky) * 0.75;
    legB[k] = clamp(atan2(qz - mz + 0.06, max(qy - my, 0.12)), -1.3, 0.6);
  }
  const backB = min(legB[0], legB[1]);
  const sOfMax = tL > tR ? sL : sR, sOfMin = tL > tR ? sR : sL;
  const slope = c.moveW > 0 && sit < 0.5 ? clamp(c.slope, -0.9, 0.9) * min(1, c.moveW) : 0;
  const onStairs = sstep(0.15, 0.35, abs(slope));
  const floorK = p[P.floor] * sit, asym = p[P.cross] * floorK;
  const moveW = c.moveW, moving = moveW > 0;
  const lag0 = moving ? 0.05 * min(1, moveW) * cos(c.phase * 6.2832 - 0.9) * min(1.5, c.gv || 0) : 0;
  const slack = 0.07 * (1 - min(1, moveW || 0)), spread = p[P.spread];
  const stretch = moving ? min(0.6, tMax - tMin) * min(1, moveW) : 0;
  const k1 = stiff * (1 - sit * 0.8);
  const twist = c.twist, twistA = twist * 0.5;
  const tcA = twist !== 0 ? cos(twistA) : 1, tsA = twist !== 0 ? sin(twistA) : 0, tcB = twist !== 0 ? cos(twist) : 1, tsB = twist !== 0 ? sin(twist) : 0;
  const slopeC = moving ? clamp(c.slope, -0.9, 0.9) : 0, seatFloor = max(0, p[P.seatY] - 0.04) * floorK;

  for (let i = 0; i < SKIRT_N; i++) {
    const ca = SK_C[i], sa = SK_S[i];
    const ba = B.skirtA[i], bb = B.skirtB[i];
    place(ba, B.pelvis);
    const ox = GT[ba * 3], oz = GT[ba * 3 + 2]; let oy = GT[ba * 3 + 1];
    // side weight: +1 left leg, 0 right leg
    const wl = sa > 0.1 ? 1 : sa < -0.1 ? 0 : 0.5;
    const front = max(ca, 0), backw = max(-ca, 0), side = abs(sa);

    // ---- locomotion / standing solution: pitch (fwd +) for upper and lower
    let pa, pb, ra, rb;
    const tS = tL * wl + tR * (1 - wl), sS = sL * wl + sR * (1 - wl);
    // shin-driven extension: how far forward the lower leg pushes
    if (i === 0) { // centre front follows the leading leg
      pa = max(tMax - 0.02, 0) * 0.92 + min(tMax, 0) * 0.3;
      pb = max(max(sOfMax - 0.04, pa * 0.15), max(sL, sR) * 0.7);
      if (tMax < 0.05) pb = max(pb * 0.5, -0.05);
      // deep crouches: let the cloth drape over the knee instead of tenting
      if (tMax > 0.7) { const cr = sstep(0.7, 1.3, tMax); pb = mixf(pb, max(sOfMax, 0) + 0.1, cr); }
    } else if (i === 4) {
      pa = min(tMin + 0.04, 0) * 0.9 + max(tMin, 0) * 0.3;
      pb = clamp(min(mixf(pa, backB, 0.8), pa + 0.05), pa - 0.7, 0.3);
    } else {
      const fw = front, bw = backw;
      const fwdA = max(tS - 0.01, 0) * 1.02 + min(tS, 0) * 0.35;
      const bakA = min(tS + 0.03, 0) * 0.95 + max(tS, 0) * 0.25;
      const sidA = tS * 0.7;
      pa = (fw > 0 ? mixf(sidA, fwdA, min(1, fw * 1.3)) : mixf(sidA, bakA, min(1, bw * 1.3)));
      const cr = sstep(0.7, 1.3, tS);
      // heavy wool falls from the knee that pushes it, lagging a little behind the swing
      const lag = sa > 0 ? lag0 : -lag0;
      const fwdB = max(sS - 0.02, pa * 0.12 * (1 - cr) + 0.08 * cr) + max(lag, 0) * 0.6, bakB = clamp(min(mixf(pa, legB[0] * wl + legB[1] * (1 - wl), 0.95), pa + 0.05) + min(lag, 0), pa - 0.8, 1), sidB = max(mixf(sS, pa, 0.5) + lag, pa - 0.5);
      pb = fw > 0 ? mixf(sidB, fwdB, min(1, fw * 1.3)) : mixf(sidB, bakB, min(1, bw * 1.3));
    }
    // small stance offsets are absorbed by the slack in the cloth
    { if (slack > 0) { pa = pa > 0 ? max(0, pa - slack) : min(0, pa + slack); pb = pb > 0 ? max(0, pb - slack) : min(0, pb + slack); } }
    if (onStairs > 0 && ca > -0.3) {
      // on stairs the knee juts out but the foot stays under the body: let the cloth fall back from the knee
      const tt = i === 0 ? tMax : tS, sm = i === 0 ? sOfMax : sS, w = onStairs * (ca > 0.3 ? 1 : 0.6);
      if (tt > 0) {
        pa = mixf(pa, max(tt - 0.08, 0) * (ca > 0.3 ? 0.85 : 0.5), w);
        // aim the hem just ahead of the foot it covers
        const k = i === 0 ? (tL > tR ? 0 : 3) : sa > 0 ? 0 : 3;
        const fz = (ANK[k] - HIPP[k]) * sy + (ANK[k + 2] - HIPP[k + 2]) * cy;
        const want = atan2(fz + 0.06 - sin(pa) * LA, max(HIPP[k + 1] - ANK[k + 1] - cos(pa) * LA, 0.15));
        pb = mixf(pb, clamp(max(want, sm * 0.5), -0.35, 0.4) * (ca > 0.3 ? 1 : 0.6), w);
      }
    }
    const rS = legA[1] * wl + legA[5] * (1 - wl), rS2 = legA[3] * wl + legA[7] * (1 - wl);
    // outward only for side chains
    ra = (sa > 0.1 ? max(rS - 0.04, -0.05) : sa < -0.1 ? min(rS + 0.04, 0.05) : rS * 0.5) * (0.4 + 0.6 * side);
    rb = (sa > 0.1 ? max(rS2 - 0.04, -0.05) : sa < -0.1 ? min(rS2 + 0.04, 0.05) : rS2 * 0.5) * (0.4 + 0.6 * side);
    ra += sa * spread; pa += ca * spread * 0.5; rb += sa * spread;
    // a stride stretches the cloth front to back and draws the sides in
    if (moving) { rb -= sa * stretch * 0.10; ra -= sa * stretch * 0.04; }

    // directions in heading frame
    let ax = sin(ra), ay = -cos(pa) * cos(ra), az = sin(pa) * cos(ra);
    let bx = sin(rb), by = -cos(pb) * cos(rb), bz = sin(pb) * cos(rb);

    // sway
    // cloth on the windward side is blocked by the legs
    const push = (swx * sa + swz * ca);
    const block = push < 0 ? 0.2 : 1.0;
    ax += (swx / 0.8) * 0.45 * k1 * block; az += (swz / 0.8) * 0.45 * k1 * block; ay += swy * 0.5 * k1;
    bx += (swx / 0.8) * 1.1 * k1 * block; bz += (swz / 0.8) * 1.1 * k1 * block; by += swy * 1.2 * k1;
    // don't let sway drive the front panel back through the legs
    if (ca > 0.3 && sit < 0.5) { const lim = sin(max(i === 0 ? tMax : tS, -0.2)) ; if (az < lim * 0.95 - 0.02) az = lim * 0.95 - 0.02; }

    let lenKa = 1, lenKb = 1, flat = 1, wide = 1;

    // ---- seated
    if (sit > 0.001) {
      let sax, say, saz, sbx, sby, sbz, ska = 1, skb = 1, sfl = 1, swd = 1;
      const tm = i === 0 || i === 4 ? (tL + tR) * 0.5 : tS;
      const sm = i === 0 || i === 4 ? (sL + sR) * 0.5 : sS;
      const lat = clamp(rS, -0.5, 0.6);
      if (ca > 0.3) {
        // over the lap, then down the shins
        sax = lat * 0.9 + sa * 0.02; say = -cos(tm); saz = sin(tm);
        const lp = sm + 0.06;
        sbx = sa * 0.06 + rS2 * 0.5; sby = -cos(lp); sbz = sin(lp);
        sfl = 0.62; swd = 0.8;
      } else if (ca > -0.3) {
        // beside the thigh, sagging
        const pitch = tm - 0.22;
        sax = lat + sa * 0.10; say = -cos(pitch); saz = sin(pitch);
        const lp = sm - 0.12;
        sbx = sa * 0.10; sby = -cos(lp); sbz = sin(lp);
        sfl = 0.7; swd = 0.62; ska = 0.95;
      } else if (ca > -0.9) {
        // gathered under and beside the hip
        sax = sa * 0.22; say = -0.62; saz = 0.75;
        sbx = sa * 0.12; sby = -1; sbz = 0.35;
        ska = 0.62; skb = 0.75; sfl = 0.6; swd = 0.7;
      } else {
        sax = 0; say = -0.8; saz = 0.45;
        sbx = 0; sby = -0.8; sbz = 0.6;
        ska = 0.4; skb = 0.5; sfl = 0.5; swd = 0.8;
      }
      if (asym > 0.001 && ca > -0.3) {
        // one leg stretched out: the centre panel spans between the knees, the cloth beside the straight leg lies flat
        const q = p[P.cross], tc = i === 0 ? mixf(tm, tMax, 0.5) : tS, sc2 = i === 0 ? mixf(sm, sOfMax, 0.3) : sS;
        const flatLeg = 1 - sstep(1.75, 2.1, tc);
        const ua = ca > 0.3 ? tc : mixf(tc - 0.22, tc - 0.08, flatLeg), la = mixf(sc2 + (ca > 0.3 ? 0.06 : -0.12), sc2, flatLeg);
        say = mixf(say, -cos(ua), q); saz = mixf(saz, sin(ua), q); sby = mixf(sby, -cos(la), q); sbz = mixf(sbz, sin(la), q);
        sfl = mixf(sfl, 0.5, q * flatLeg);
      }
      if (floorK > 0.001 && ca < -0.3) {
        // sitting on the ground: the back of the robe gathers around the hips
        const q = p[P.floor];
        sax = mixf(sax, sa * 0.4, q); say = mixf(say, -0.5, q); saz = mixf(saz, 0.75, q);
        sbx = mixf(sbx, sa * 0.5, q); sby = mixf(sby, -0.5, q); sbz = mixf(sbz, 0.7, q);
        ska = mixf(ska, ca < -0.9 ? 0.35 : 0.55, q); skb = mixf(skb, 0.5, q);
      }
      const curl = p[P.curl];
      if (curl > 0.001) {
        // drawn-up knees: the cloth wraps snugly over the lap and down the shins
        let qx, qy, qz, rx, ry, rz, qa = 1, qb = 0.85, qf = 0.55, qw = 0.8;
        const lt = clamp(rS, -0.7, 0.7), lt2 = clamp(rS2, -0.7, 0.7);
        if (ca > 0.3) { qx = lt + sa * 0.02; qy = -cos(tm); qz = sin(tm); rx = lt2 + sa * 0.04; ry = -cos(sm + 0.05); rz = sin(sm + 0.05); qf = 0.6; qb = 0.95; }
        else if (ca > -0.3) { const u = tm - 0.12; qx = lt + sa * 0.06; qy = -cos(u); qz = sin(u); rx = lt2 + sa * 0.05; ry = -cos(sm - 0.05); rz = sin(sm - 0.05); qw = 0.68; qa = 0.97; qb = 0.9; }
        else { qx = sa * 0.3; qy = -0.45; qz = 0.85; rx = sa * 0.35; ry = -0.4; rz = 0.85; qa = ca < -0.9 ? 0.35 : 0.55; qb = 0.5; }
        sax = mixf(sax, qx, curl); say = mixf(say, qy, curl); saz = mixf(saz, qz, curl);
        sbx = mixf(sbx, rx, curl); sby = mixf(sby, ry, curl); sbz = mixf(sbz, rz, curl);
        ska = mixf(ska, qa, curl); skb = mixf(skb, qb, curl); sfl = mixf(sfl, qf, curl); swd = mixf(swd, qw, curl);
      }
      wide += (swd - 1) * sit;
      ax += (sax - ax) * sit; ay += (say - ay) * sit; az += (saz - az) * sit;
      bx += (sbx - bx) * sit; by += (sby - by) * sit; bz += (sbz - bz) * sit;
      lenKa += (ska - 1) * sit; lenKb += (skb - 1) * sit; flat += (sfl - 1) * sit;
    }
    // ---- flying
    if (fly > 0.001) {
      const stream = c.stream; // 0..1
      let fax, fay, faz, fbx, fby, fbz;
      const ph = c.time * 9 + i * 0.9;
      const wav = (sin(ph) * 0.09 + sin(ph * 0.53 + 1.3) * 0.07) * (0.3 + stream);
      const wav2 = (sin(ph - 1.4) * 0.16 + sin(ph * 0.53) * 0.10) * (0.3 + stream);
      const bankX = clamp(c.bank || 0, -1, 1) * 0.25;
      let ffl = 0.6, fwd = 0.9, fka = 1, fkb = 1;
      if (c.cloak) {
        // a cloak lifts off the back and streams out behind in one sheet
        const st = 0.3 + 0.7 * stream;
        const ua = mixf(-0.6, -1.50, st) + side * 0.10 + wav * 0.6, la = mixf(-0.5, -1.52, st) + side * 0.06 + wav2;
        fax = sa * 0.12 + bankX * 0.5; fay = -cos(ua); faz = sin(ua);
        fbx = sa * (0.18 + 0.16 * st) + bankX + sin(ph * 0.7) * 0.06; fby = -cos(la); fbz = sin(la);
        ffl = mixf(0.7, 0.35, st); fwd = 1.1 + 0.3 * st; fkb = 1 + 0.35 * st; fka = 1 + 0.15 * st;
        GT[ba * 3 + 1] = oy = oy + 0.06 * st * fly; // the cloak leaves from the small of the back
      } else if (ca > 0.3) {
        const tm = i === 0 ? (tL + tR) * 0.5 : tS, sm = i === 0 ? (sL + sR) * 0.5 : sS;
        // front panels lie along the thighs and are blown back beside the shins
        const ua = tm - 0.1 * stream;
        fax = sa * (0.10 + 0.10 * stream) + rS * 0.9; fay = -cos(ua); faz = sin(ua);
        const lp = max(mixf(sm - 0.1, -1.45, stream * 0.6), -1.7) + wav2;
        fbx = sa * 0.14 + bankX; fby = -cos(lp); fbz = sin(lp);
        ffl = 0.55; fwd = 0.85; fka = 0.9; fkb = 0.85;
      } else if (ca > -0.3) {
        const tm = mixf(tS * 0.5, -0.9, 0.35 + stream * 0.5);
        fax = sa * 0.12; fay = -cos(tm); faz = sin(tm);
        const lp = mixf(-0.6, -1.5, stream) + wav2;
        fbx = sa * 0.16 + bankX; fby = -cos(lp); fbz = sin(lp);
        fwd = 0.8; ffl = 0.6;
      } else {
        const ua = mixf(-0.6, -1.35, stream) + wav * 0.6, la = mixf(-0.5, -1.6, stream) + wav2;
        fax = sa * 0.12; fay = -cos(ua); faz = sin(ua);
        fbx = sa * (0.16 + 0.1 * stream) + bankX; fby = -cos(la); fbz = sin(la);
        ffl = mixf(0.75, 0.5, stream);
      }
      flat += (ffl - flat) * fly; wide += (fwd - wide) * fly; lenKa += (fka - 1) * fly; lenKb += (fkb - 1) * fly;
      ax += (fax - ax) * fly; ay += (fay - ay) * fly; az += (faz - az) * fly;
      bx += (fbx - bx) * fly; by += (fby - by) * fly; bz += (fbz - bz) * fly;
    }

    // normalise & to model space
    let l = sqrt(ax * ax + ay * ay + az * az) || 1; ax /= l; ay /= l; az /= l;
    l = sqrt(bx * bx + by * by + bz * bz) || 1; bx /= l; by /= l; bz /= l;
    let dax = ax * cy + az * sy, day = ay, daz = -ax * sy + az * cy;
    let dbx = bx * cy + bz * sy, dby = by, dbz = -bx * sy + bz * cy;
    // reference "forward" of the chain frame
    let hx = sy, hy = 0, hz = cy;

    if (lie > 0.001) {
      // follow the body: use leg directions in model space
      const k = sa < -0.1 ? 1 : 0;
      let tx, ty, tz, ux, uy, uz;
      if (abs(sa) < 0.1) {
        tx = (KNEE[0] + KNEE[3] - HIPP[0] - HIPP[3]); ty = (KNEE[1] + KNEE[4] - HIPP[1] - HIPP[4]); tz = (KNEE[2] + KNEE[5] - HIPP[2] - HIPP[5]);
        ux = (ANK[0] + ANK[3] - KNEE[0] - KNEE[3]); uy = (ANK[1] + ANK[4] - KNEE[1] - KNEE[4]); uz = (ANK[2] + ANK[5] - KNEE[2] - KNEE[5]);
      } else {
        const j = k * 3;
        tx = KNEE[j] - HIPP[j]; ty = KNEE[j + 1] - HIPP[j + 1]; tz = KNEE[j + 2] - HIPP[j + 2];
        ux = ANK[j] - KNEE[j]; uy = ANK[j + 1] - KNEE[j + 1]; uz = ANK[j + 2] - KNEE[j + 2];
      }
      l = sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l;
      l = sqrt(ux * ux + uy * uy + uz * uz) || 1; ux /= l; uy /= l; uz /= l;
      dax += (tx - dax) * lie; day += (ty - day) * lie; daz += (tz - daz) * lie;
      dbx += (ux - dbx) * lie; dby += (uy - dby) * lie; dbz += (uz - dbz) * lie;
      hx += (GR[o + 6] - hx) * lie; hy += (GR[o + 7] - hy) * lie; hz += (GR[o + 8] - hz) * lie;
      // gravity collapses the cloth onto the legs
      const onSide = abs(GR[o + 1]);
      flat += (mixf(0.45, 0.8, onSide) - flat) * lie; wide += (mixf(0.9, 0.6, onSide) - wide) * lie;
      dby -= 0.12 * lie * (ca > 0 ? 1 : 0.3);
      l = sqrt(dax * dax + day * day + daz * daz) || 1; dax /= l; day /= l; daz /= l;
      l = sqrt(dbx * dbx + dby * dby + dbz * dbz) || 1; dbx /= l; dby /= l; dbz /= l;
    }

    // ground clamp for the lower segment
    const la = LA * lenKa;
    const mx = ox + dax * la, my = oy + day * la, mz = oz + daz * la;
    if (ground > 0.5 && lie < 0.5 && onStairs > 0 && dby < -0.2) {
      // gather the hem where it would cut into the steps above
      const lb = lenB * lenKb, hz = mz + dbz * lb + (-sa * sy + ca * cy) * 0.17;
      const gy = slope * hz + 0.03 + 0.04 * onStairs;
      const ey = my + dby * lb;
      if (ey < gy) lenKb *= mixf(1, clamp((my - gy) / (-dby * lb), 0.55, 1), onStairs);
    }
    if (ground > 0.5 && lie < 0.5) {
      const lb = lenB * lenKb, floor = 0.03 + (moving ? min(0, slopeC * mz) - onStairs * 0.2 : 0) + seatFloor;
      if (my + dby * lb < floor && my > floor - 0.2) {
        const ny = clamp((floor - my) / lb, -1, 1);
        let hl = sqrt(dbx * dbx + dbz * dbz);
        let qx = dbx, qz = dbz;
        if (hl < 0.05) { qx = sa * cy + ca * sy; qz = -sa * sy + ca * cy; hl = 1; }
        const hr = sqrt(max(0, 1 - ny * ny));
        dbx = (qx / hl) * hr; dbz = (qz / hl) * hr; dby = ny;
      }
    }

    // Build rotations. Bind chain points down (0,-1,0) with forward +Z.
    // To keep twist stable when the chain swings forward, derive the hint by transporting.
    skirtRot(ba, dax, day, daz, hx, hy, hz, tcA, tsA);
    setT(bb, mx, my, mz);
    skirtRot(bb, dbx, dby, dbz, hx, hy, hz, tcB, tsB);
    if (lenKa !== 1 || flat !== 1 || wide !== 1) { GS[ba * 3 + 1] = lenKa; GS[ba * 3 + 2] = flat; GS[ba * 3] = wide; }
    if (lenKb !== 1 || flat !== 1 || wide !== 1) { GS[bb * 3 + 1] = lenKb; GS[bb * 3 + 2] = mixf(1, flat, 0.7 + 0.5 * lie); GS[bb * 3] = wide; }
  }
}
const mixf = (a, b, t) => a + (b - a) * t;
const F_DOWN = new Float32Array(9); frame(F_DOWN, 0, -1, 0, 0, 0, 1);
function skirtRot(b, dx, dy, dz, hx, hy, hz, c, s) {
  // X axis = cross(down_bind_ref). Use a stable side axis: side = cross(h, up) ...
  // side axis s = normalize(cross(Y_ref, h)) ; here we compute from h and d robustly:
  // right-handed: bind X=(1,0,0), bind dir=(0,-1,0), h=(0,0,1): cross(h, dir) = (1,0,0)? cross((0,0,1),(0,-1,0)) = (1,0,0). yes.
  // Prefer side axis derived from heading so that forward swings keep X fixed.
  let ux = 0, uy = 1, uz = 0;
  // side = cross(up, h) ... for lying, up reference degenerates; blend using d
  let sx = uy * hz - uz * hy, sy = uz * hx - ux * hz, sz = ux * hy - uy * hx;
  let l = sqrt(sx * sx + sy * sy + sz * sz);
  if (l < 0.3) { sx = hy * dz - hz * dy; sy = hz * dx - hx * dz; sz = hx * dy - hy * dx; l = sqrt(sx * sx + sy * sy + sz * sz) || 1; }
  sx /= l; sy /= l; sz /= l;
  // Y axis of bone = -d ; re-orthogonalise X against Y
  const yx = -dx, yy = -dy, yz = -dz;
  const k = sx * yx + sy * yy + sz * yz; sx -= yx * k; sy -= yy * k; sz -= yz * k;
  l = sqrt(sx * sx + sy * sy + sz * sz) || 1; sx /= l; sy /= l; sz /= l;
  if (s !== 0) {
    // rotate X about Y
    const cx = yy * sz - yz * sy, cyy = yz * sx - yx * sz, cz = yx * sy - yy * sx;
    sx = sx * c + cx * s; sy = sy * c + cyy * s; sz = sz * c + cz * s;
  }
  const o = b * 9;
  GR[o] = sx; GR[o + 1] = sy; GR[o + 2] = sz;
  GR[o + 3] = yx; GR[o + 4] = yy; GR[o + 5] = yz;
  GR[o + 6] = sy * yz - sz * yy; GR[o + 7] = sz * yx - sx * yz; GR[o + 8] = sx * yy - sy * yx;
}

// ------------------------------------------------------------------ scarf, hair, beard
function hang(b, par, gx, gy, gz, amt, minZ, maxZ, restX, restY, restZ) {
  // rest dir in parent space; gravity target in model space. minZ/maxZ clamp the forward component in parent space.
  place(b, par);
  const o = par * 9;
  // target into parent space
  let tx = GR[o] * gx + GR[o + 1] * gy + GR[o + 2] * gz, ty = GR[o + 3] * gx + GR[o + 4] * gy + GR[o + 5] * gz, tz = GR[o + 6] * gx + GR[o + 7] * gy + GR[o + 8] * gz;
  let l = sqrt(tx * tx + ty * ty + tz * tz) || 1; tx /= l; ty /= l; tz /= l;
  tx = restX + (tx - restX) * amt; ty = restY + (ty - restY) * amt; tz = restZ + (tz - restZ) * amt;
  tz = clamp(tz, minZ, maxZ); tx = clamp(tx, -0.8, 0.8);
  if (ty > -0.15 && amt < 2) ty = min(ty, -0.15 + max(0, abs(tz) - 0.6));
  rotBetween(M3, restX, restY, restZ, tx, ty, tz);
  mmul(GR, b * 9, GR, o, M3, 0);
}

function solveSecondary(p, c) {
  const lie = p[P.lie], fly = p[P.fly];
  const sx = c.sway2[0], sy = c.sway2[1], sz = c.sway2[2];
  const k = 4.0;
  let gx = sx * k, gy = -1 + sy * k, gz = sz * k;
  const live = 1 - lie;
  // scarf hangs on the chest front; can't go backward into the body
  const fwd = c.stream * fly, use = c.use;
  if (use & 2) {
  hang(B.scarfA, B.chest, gx, gy, gz, 0.8 * live, 0.12 - fwd * 1.2, 1.0, 0.05, -0.96, 0.27);
  hang(B.scarfB, B.scarfA, gx * 1.3 + sin(c.time * 11) * 0.3 * fwd, gy, gz * 1.3, 0.9 * live, -0.25 - fwd, 1.0, 0, -1, 0);
  if (fwd > 0.01) {
    // streaming back over the shoulder
    streamBack(B.scarfA, B.chest, 0.35, 0.25, -1, fwd, c.time, 0);
    streamBack(B.scarfB, B.scarfA, 0.1, 0.1, -1, fwd, c.time, 1.3);
  }
  }
  // hair
  const hs = c.headScale;
  if (use & 4) {
  hang(B.hairA, B.head, gx * 0.8, gy, gz * 0.8, 0.75 * live, -1.0, c.hairFront, 0, -0.97, -0.24);
  for (let i = 0; i < 3; i++) GS[B.hairA * 3 + i] = 1 + (hs - 1) * 0.5;
  hang(B.hairB, B.hairA, gx * 1.2, gy, gz * 1.2, 0.85 * live, -1.0, 0.15, 0, -1, 0);
  if (fwd > 0.01) {
    streamBack(B.hairA, B.head, 0, 0.1, -1, fwd * 0.85, c.time, 2.1);
    streamBack(B.hairB, B.hairA, 0, 0, -1, fwd, c.time, 3.0);
  }
  if (lie > 0.01) { // spread on the pillow
    GS[B.hairA * 3 + 1] *= 1 - 0.5 * lie; GS[B.hairA * 3] *= 1 + 0.3 * lie;
  }
  }
  if (use & 8) {
    hang(B.beard, B.head, gx * 0.5, gy, gz * 0.5, 0.7 * live, 0.25, 1.0, 0, -0.95, 0.31);
    GS[B.beard * 3] = GS[B.beard * 3 + 1] = GS[B.beard * 3 + 2] = hs;
  }
}
function streamBack(b, par, x, y, z, w, t, ph) {
  place(b, par);
  const o = b * 9;
  // current down axis
  const cx = -GR[o + 3], cy = -GR[o + 4], cz = -GR[o + 5];
  x += sin(t * 17 + ph) * 0.12; y += sin(t * 13 + ph * 2) * 0.12;
  const l = sqrt(x * x + y * y + z * z);
  rotBetween(M3, cx, cy, cz, cx + (x / l - cx) * w, cy + (y / l - cy) * w, cz + (z / l - cz) * w);
  mmul(GR, o, M3, 0, GR, o);
}

// ------------------------------------------------------------------ props
// Prop local frame: +Z = R_FWD, +Y = R_UP.
const PB = [B.propA, B.propB];
function solveProps(p, c) {
  for (let k = 0; k < 2; k++) {
    if (!(k ? c.propB : c.propA)) continue;
    const r = prop(k), b = PB[k];
    let x = p[r + R_POS], y = p[r + R_POS + 1], z = p[r + R_POS + 2];
    let fx = p[r + R_FWD], fy = p[r + R_FWD + 1], fz = p[r + R_FWD + 2];
    let ux = p[r + R_UP], uy = p[r + R_UP + 1], uz = p[r + R_UP + 2];
    const att = p[r + R_ATTACH] | 0;
    let along = 0;
    if ((att === 1 || att === 2) && p[r + R_SPACE] > 1.5) { along = z; x = y = z = 0; }
    if (att >= 1 && att <= 2) {
      // held in hand: offsets and axes given in hand space (x = across/thumb, y = fingers, z = palm) encoded via handFrame
      const h = att - 1;
      handAxes(h);
      const hx = OUT.hand[h * 3], hy = OUT.hand[h * 3 + 1], hz = OUT.hand[h * 3 + 2];
      const X = hx + HA[0] * x + HA[3] * y + HA[6] * z, Y = hy + HA[1] * x + HA[4] * y + HA[7] * z, Z = hz + HA[2] * x + HA[5] * y + HA[8] * z;
      x = X; y = Y; z = Z;
      if (p[r + R_SPACE] < 0.5) {
        let a = HA[0] * fx + HA[3] * fy + HA[6] * fz, bb = HA[1] * fx + HA[4] * fy + HA[7] * fz, cc = HA[2] * fx + HA[5] * fy + HA[8] * fz; fx = a; fy = bb; fz = cc;
        a = HA[0] * ux + HA[3] * uy + HA[6] * uz; bb = HA[1] * ux + HA[4] * uy + HA[7] * uz; cc = HA[2] * ux + HA[5] * uy + HA[8] * uz; ux = a; uy = bb; uz = cc;
      }
    } else if (att === 3) { // between hands
      x += (OUT.hand[0] + OUT.hand[3]) * 0.5; y += (OUT.hand[1] + OUT.hand[4]) * 0.5; z += (OUT.hand[2] + OUT.hand[5]) * 0.5;
      if (p[r + R_SPACE] < 0.5) { rotv(B.chest, fx, fy, fz, 0); fx = V[0]; fy = V[1]; fz = V[2]; rotv(B.chest, ux, uy, uz, 0); ux = V[0]; uy = V[1]; uz = V[2]; }
    } else if (att === 4) { // chest space
      xform(B.chest, x, y, z, V, 0); x = V[0]; y = V[1]; z = V[2];
      rotv(B.chest, fx, fy, fz, 0); fx = V[0]; fy = V[1]; fz = V[2]; rotv(B.chest, ux, uy, uz, 0); ux = V[0]; uy = V[1]; uz = V[2];
    }
    // frame(): col1 = primary, col2 = secondary. We want Z = fwd, Y = up.
    frame(M2, fx, fy, fz, ux, uy, uz);
    setT(b, x + M2[3] * along, y + M2[4] * along, z + M2[5] * along);
    const o = b * 9;
    // M2: col1=fwd(Z), col2=up(Y), col0 = cross(fwd, up) = -X
    GR[o] = -M2[0]; GR[o + 1] = -M2[1]; GR[o + 2] = -M2[2];
    GR[o + 3] = M2[6]; GR[o + 4] = M2[7]; GR[o + 5] = M2[8];
    GR[o + 6] = M2[3]; GR[o + 7] = M2[4]; GR[o + 8] = M2[5];
    const sc = p[r + R_SCALE];
    GS[b * 3] = GS[b * 3 + 1] = GS[b * 3 + 2] = sc;
  }
  // propC: child of propA, hinged about local Z (page turn) 
  const o = B.propA * 9;
  const pg = p[P.page];
  euler(M1, 0, 0, 0, -pg);
  mmul(GR, B.propC * 9, GR, o, M1, 0);
  setT(B.propC, GT[B.propA * 3], GT[B.propA * 3 + 1] , GT[B.propA * 3 + 2]);
  xform(B.propA, 0, c.hingeY, 0, GT, B.propC * 3);
  for (let i = 0; i < 3; i++) GS[B.propC * 3 + i] = GS[B.propA * 3 + i];
  xform(B.propA, 0, 0, c.tipZ, OUT.tip, 0);
}
// hand axes in model space: col0 = thumb side, col1 = fingers, col2 = palm normal
const HA = new Float32Array(9);
function handAxes(k) {
  const d = ADIR[k], pb = PALM_B[k], h = B.hand[k];
  rotv(h, 0, 0, 1, 0); HA[0] = V[0]; HA[1] = V[1]; HA[2] = V[2];
  rotv(h, d[0], d[1], d[2], 0); HA[3] = V[0]; HA[4] = V[1]; HA[5] = V[2];
  rotv(h, pb[0], pb[1], pb[2], 0); HA[6] = V[0]; HA[7] = V[1]; HA[8] = V[2];
}

/** Pin the solved head to a point and gather loose hair and the neck root out of sight under the bedding. */
export function pinHead(x, y, z) {
  xform(B.head, 0, 1.62, 0.0, V, 0);
  const dx = x - V[0], dy = y - V[1], dz = z - V[2];
  for (let i = 0; i < NBONES * 3; i += 3) { GT[i] += dx; GT[i + 1] += dy; GT[i + 2] += dz; }
  OUT.head[0] += dx; OUT.head[1] += dy; OUT.head[2] += dz;
  GS[B.hairA * 3 + 1] *= 0.6; GS[B.hairB * 3 + 1] *= 0.3; GS[B.hairB * 3] *= 0.6; GS[B.hairB * 3 + 2] *= 0.6;
  GS[B.beard * 3 + 1] *= 0.6;
  // draw the flared base of the neck in and down
  GS[B.chest * 3] *= 0.6; GS[B.chest * 3 + 2] *= 0.6; GT[B.chest * 3 + 1] -= 0.04;
}

/** Write skinning matrices (3 rows of 4) into out at float offset. */
export function writeBones(out, off) {
  for (let b = 0; b < NBONES; b++) {
    const o = b * 9, t = b * 3, q = off + b * 12;
    const sx = GS[t], sy = GS[t + 1], sz = GS[t + 2];
    const m00 = GR[o] * sx, m10 = GR[o + 1] * sx, m20 = GR[o + 2] * sx;
    const m01 = GR[o + 3] * sy, m11 = GR[o + 4] * sy, m21 = GR[o + 5] * sy;
    const m02 = GR[o + 6] * sz, m12 = GR[o + 7] * sz, m22 = GR[o + 8] * sz;
    const bx = BIND_F[t], by = BIND_F[t + 1], bz = BIND_F[t + 2];
    out[q] = m00; out[q + 1] = m01; out[q + 2] = m02; out[q + 3] = GT[t] - (m00 * bx + m01 * by + m02 * bz);
    out[q + 4] = m10; out[q + 5] = m11; out[q + 6] = m12; out[q + 7] = GT[t + 1] - (m10 * bx + m11 * by + m12 * bz);
    out[q + 8] = m20; out[q + 9] = m21; out[q + 10] = m22; out[q + 11] = GT[t + 2] - (m20 * bx + m21 * by + m22 * bz);
  }
}

/** Convert chest-space arm targets into model space in place (needed before blending poses authored in different spaces). */
export function resolveArms(p, c) {
  let need = false;
  for (let k = 0; k < 2; k++) if (p[arm(k) + A_SPACE] < 0.999) need = true;
  if (!need) return;
  GS.fill(1, 0, 9);
  setT(B.pelvis, p[P.root], p[P.root + 1], p[P.root + 2]);
  euler(GR, 0, p[P.rootR], p[P.rootR + 1], p[P.rootR + 2]);
  if (p[P.twist] !== 0) { euler(M1, 0, 0, p[P.twist], 0); mmul(GR, 0, GR, 0, M1, 0); }
  child(B.spine, B.pelvis, p[P.spine], p[P.spine + 1], p[P.spine + 2]);
  child(B.chest, B.spine, p[P.chest], p[P.chest + 1], p[P.chest + 2]);
  const g = c.girth;
  for (let k = 0; k < 2; k++) {
    const a = arm(k), s = k ? -1 : 1, w = 1 - p[a + A_SPACE];
    if (w <= 0.001) continue;
    const tx = p[a], ty = p[a + 1], tz = p[a + 2];
    const wx = tx + s * (max(g, -0.5) * 0.045 + c.belly * 0.03) * (1 - sstep(1.3, 1.6, ty));
    const wz = tz + (tz > 0.05 ? (max(g, 0) * 0.04 + c.belly * 0.09) * sstep(1.45, 1.1, ty) : 0);
    xform(B.chest, wx, ty, wz, V, 0);
    for (let i = 0; i < 3; i++) p[a + i] += (V[i] - p[a + i]) * w;
    for (let j = 0; j < 3; j++) {
      const q = a + (j === 0 ? A_POLE : j === 1 ? A_FING : A_PALM);
      rotv(B.chest, p[q], p[q + 1], p[q + 2], 3);
      for (let i = 0; i < 3; i++) p[q + i] += (V[3 + i] - p[q + i]) * w;
    }
    p[a + A_SPACE] = 1;
  }
}

// ------------------------------------------------------------------ forward kinematics for authoring contact poses
/** Solve torso, head and legs of a pose so that generators can aim hands at real body points. */
export function fk(p, c) {
  GS.fill(1, 0, 15);
  setT(B.pelvis, p[P.root], p[P.root + 1], p[P.root + 2]);
  euler(GR, 0, p[P.rootR], p[P.rootR + 1], p[P.rootR + 2]);
  if (p[P.twist] !== 0) { euler(M1, 0, 0, p[P.twist], 0); mmul(GR, 0, GR, 0, M1, 0); }
  child(B.spine, B.pelvis, p[P.spine], p[P.spine + 1], p[P.spine + 2]);
  child(B.chest, B.spine, p[P.chest] - p[P.breath] * 0.012, p[P.chest + 1], p[P.chest + 2]);
  let hx = p[P.head], hy = p[P.head + 1], hz = p[P.head + 2];
  const lw = (c.lookW || 0) * p[P.look];
  if (lw > 0.001) {
    const o = B.chest * 9;
    const cyaw = atan2(GR[o + 6], GR[o + 8]), cpit = -Math.asin(clamp(GR[o + 7], -1, 1));
    let ry = wrap(c.lookYaw - cyaw);
    ry = clamp(ry, -1.25, 1.25);
    const rx = clamp(c.lookPitch - cpit, -0.75, 0.6);
    hy += (ry - hy) * lw; hx += (rx - hx) * lw; hz *= 1 - lw * 0.6;
  }
  child(B.neck, B.chest, hx * 0.4, hy * 0.4, hz * 0.4);
  child(B.head, B.neck, hx * 0.6, hy * 0.6, hz * 0.6);
  const hs = c.headScale || 1;
  GS[B.head * 3] = hs * (c.headW || 1); GS[B.head * 3 + 1] = hs; GS[B.head * 3 + 2] = hs;
  for (let k = 0; k < 2; k++) {
    const s = k ? -1 : 1, a = leg(k), th = B.thigh[k], sh = B.shin[k];
    GS[th * 3] = GS[th * 3 + 1] = GS[th * 3 + 2] = 1;
    place(th, B.pelvis, s * c.girth * 0.012, 0, 0);
    ik2(GT[th * 3], GT[th * 3 + 1], GT[th * 3 + 2], p[a], p[a + 1], p[a + 2], THIGH_LEN, SHIN_LEN, p[a + L_POLE], p[a + L_POLE + 1], p[a + L_POLE + 2]);
    setT(sh, IK[0], IK[1], IK[2]);
  }
}
export function fkPoint(b, x, y, z, out) { xform(b, x, y, z, V, 0); out[0] = V[0]; out[1] = V[1]; out[2] = V[2]; return out; }
export function fkDir(b, x, y, z, out) { rotv(b, x, y, z, 0); out[0] = V[0]; out[1] = V[1]; out[2] = V[2]; return out; }
export function fkJoint(b, out) { out[0] = GT[b * 3]; out[1] = GT[b * 3 + 1]; out[2] = GT[b * 3 + 2]; return out; }

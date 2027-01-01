// Composition of the castle's night lights: lamps gather in inhabited clusters, whole stretches stay dim,
// and a few landmarks burn as focal points. Lives in per-window gain so it survives any group schedule.
import { hash, clamp, sstep, groupId } from './geo.js';

function vnoise(x, y, z, s) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const H = (a, b, c) => hash(i + a + s * 31.7, j + b + s * 7.3, k + c);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(H(0, 0, 0), H(1, 0, 0), u), L(H(0, 1, 0), H(1, 1, 0), u), v), L(L(H(0, 0, 1), H(1, 0, 1), u), L(H(0, 1, 1), H(1, 1, 1), u), v), w);
}

// Inhabited quarters: [x, y, z, radius]. Placed so that each side of the castle has a few lit groups
// separated by dark stretches.
const QUARTERS = [
  [-140, 88, 32, 24], [-86, 66, 68, 16], [-60, 78, 34, 16], [-124, 146, -76, 22], [-175, 128, 8, 14],
  [-12, 112, 46, 16], [100, 86, 44, 22], [134, 96, 0, 22], [66, 142, -52, 22], [30, 180, -80, 22],
  [96, 120, -168, 24], [80, 96, -120, 26], [150, 84, -90, 20], [-85, 96, -88, 26], [-150, 82, -40, 22],
  [-96, 96, -20, 20], [10, 100, -50, 20], [236, 78, 42, 20], [290, 112, -20, 18], [40, 112, 0, 18], [95, 100, -57, 20],
];
/** 0 (dark stretch) .. 1 (heart of a lit cluster). Clusters run wider than tall, like occupied floors. */
export function cluster(p) {
  const n = vnoise(p[0] / 14, p[1] / 9, p[2] / 14, 2) - 0.5;
  let best = 0;
  for (const q of QUARTERS) {
    const dx = p[0] - q[0], dy = (p[1] - q[1]) * 1.5, dz = p[2] - q[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / (q[3] * 1.5) + n * 0.4;
    const c = 1 - sstep(0.7, 1.05, d); if (c > best) best = c;
  }
  return best;
}
/** Shared warmth of a neighbourhood. */
export const warmth = (p) => clamp((vnoise(p[0] / 26, p[1] / 14, p[2] / 26, 3) - 0.5) * 2.2 + 0.45, 0, 1);
/** Decorative lights of one cluster go to bed together. */
export const clusterGroup = (p) => 'castle:glow' + (1 + Math.floor(hash(Math.floor(p[0] / 22), Math.floor(p[1] / 14), Math.floor(p[2] / 22)) * 5));

export function warmRGB(t, k = 1) {
  const a = [1, 0.2, 0.03], b = [1, 0.46, 0.13], c = [1, 0.8, 0.56];
  const [p, q, f] = t < 0.5 ? [a, b, t * 2] : [b, c, (t - 0.5) * 2];
  return [0, 1, 2].map((i) => (p[i] + (q[i] - p[i]) * f) * k);
}

// landmark buildings: gain and warmth
const FOCAL = {
  great_hall: [5.0, 0.5], stair_tower: [4.5, 0.55], entrance_block: [2.6, 0.5], library_wing: [2.6, 0.45],
  bell_tower: [3.2, 0.6],
};
const FOCAL_ROOM = { gryffindor_common: [4.5, 0.2], ravenclaw_common: [4.5, 0.95], headmaster_office: [4.5, 0.6], library: [5.0, 0.45], astronomy_classroom: [3.5, 0.9] };

/** Gain and warmth for a plan window. */
export function windowLight(w, room, r, r2, r3) {
  const f = FOCAL_ROOM[w.room] || FOCAL[w.building];
  if (w.hero) return { gain: 1.6, temp: 0.5, focal: 1 };
  // drowned windows glow regardless of the hour and stay out of the composition
  if (!f && w.glass === 'thick') return { gain: 0.7 + r3 * 0.8, temp: 0.5, focal: 0 };
  if (f) return { gain: f[0] * (0.8 + r3 * 0.4), temp: clamp(f[1] + (r - 0.5) * 0.2, 0, 1), focal: 1 };
  const c = cluster(w.pos);
  let temp = clamp(warmth(w.pos) * 0.85 + (r - 0.5) * 0.5 + 0.06, 0, 1);
  if (room?.house === 'gryffindor') temp = 0.05 + temp * 0.5; else if (room?.house === 'ravenclaw') temp = 0.55 + temp * 0.45;
  // lit clusters burn bright; elsewhere only the odd candle
  let gain;
  if (c > 0.35 && r2 < 0.94) gain = (1.4 + 2.2 * c) * (0.5 + 1.3 * r3 * r3 + 0.2 * r3);
  else if (r2 < 0.1) gain = 0.6 + r3 * 0.9;
  else gain = 0.04 + c * 0.3 * r3;
  if (room?.tags?.includes('hero')) gain = Math.max(gain, 0.6);
  return { gain, temp, focal: 0 };
}

/**
 * Tag vertices emitted since v0 (in g's current window frame) with lamplight spill.
 * z0 = depth of the glazing, reach = distance over which the spill dies out.
 */
export function spill(g, v0, rec, group, z0, reach, w, h, k = 1) {
  const M = g.M, F = g.F, U = g.U;
  const lx = M[0] ** 2 + M[1] ** 2 + M[2] ** 2, ly = M[3] ** 2 + M[4] ** 2 + M[5] ** 2, lz = M[6] ** 2 + M[7] ** 2 + M[8] ** 2;
  const grp = rec && group != null ? ((groupId(group) & 0xffff) << 16) : 0;
  const hw = w / 2;
  for (let i = v0; i < g.nv; i++) {
    const o = i << 4, dx = F[o] - M[9], dy = F[o + 1] - M[10], dz = F[o + 2] - M[11];
    const x = (dx * M[0] + dy * M[1] + dz * M[2]) / lx, y = (dx * M[3] + dy * M[4] + dz * M[5]) / ly, z = (dx * M[6] + dy * M[7] + dz * M[8]) / lz;
    const ex = Math.max(0, Math.abs(x) - hw), ey = Math.max(0, -y, y - h), ez = Math.max(0, z - z0);
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez * 0.6);
    let s = Math.max(0, 1 - d / reach);
    // faces turned toward the opening catch the most; outward faces only a little
    const nz = (F[o + 4] * M[6] + F[o + 5] * M[7] + F[o + 6] * M[8]) / Math.sqrt(lz);
    s = s * (1 - 0.7 * clamp(nz, 0, 1)) * (0.55 + 0.45 * (1 - clamp(y / h, 0, 1))) * k;
    F[o + 14] = rec || 0; F[o + 15] = Math.max(0.002, s);
    if (grp) U[o + 3] = ((U[o + 3] & 0xffff) | grp) >>> 0;
  }
}

/** Soft halos over the landmarks, so they read as focal points from across the lake. */
export function landmarkGlows(C) {
  const by = new Map();
  for (const w of C.plan.windows) {
    const key = FOCAL_ROOM[w.room] ? w.room : FOCAL[w.building] ? w.building : null; if (!key || !w.lightGroup || w.hero) continue;
    if (key === 'library_wing' || key === 'entrance_block') continue;
    if (!by.has(key)) by.set(key, []); by.get(key).push(w);
  }
  for (const [key, ws] of by) {
    const f = FOCAL_ROOM[key] || FOCAL[key], hall = key === 'great_hall';
    // one halo per facade side, centred on that side's openings
    const sides = new Map();
    for (const w of ws) { const s = ((Math.round(Math.atan2(w.normal[0], w.normal[2]) / 1.5708) % 4) + 4) % 4; if (!sides.has(s)) sides.set(s, []); sides.get(s).push(w); }
    const share = 1 / Math.sqrt(sides.size);
    for (const list of sides.values()) {
      let A = 0; const p = [0, 0, 0], n = [0, 0];
      for (const w of list) { const a = w.width * w.height; A += a; p[0] += w.pos[0] * a; p[1] += (w.sill + w.height * 0.45) * a; p[2] += w.pos[2] * a; n[0] += w.normal[0] * a; n[1] += w.normal[2] * a; }
      if (A < 6) continue;
      const l = Math.hypot(n[0], n[1]) || 1, off = hall ? 8 : 5;
      C.glows.push({ p: [p[0] / A + (n[0] / l) * off, p[1] / A, p[2] / A + (n[1] / l) * off], c: warmRGB(f[1], (hall ? 0.16 : 0.07) * share), s: hall ? 10 : 7, group: list[0].lightGroup, focal: 2 });
    }
  }
}

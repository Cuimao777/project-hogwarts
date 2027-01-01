// Looking up through the surface: the refraction mapping and the capture of the world above.
// The mapping is Snell's law with an adjustable critical angle (k = 0 is physical). The same
// formula lives in REFRACT_WGSL.
import { clamp, lerp, v3, DEG } from '../../engine/math.js';

const HALF = Math.PI / 2;
export const DOME_MAX = 1.66; // radians from zenith covered by the dome cache

/** Critical incidence angle (from vertical) for openness k. */
export const critInc = (ior, k) => lerp(Math.asin(1 / ior), 1.30, clamp(k, 0, 1));

/** Outgoing angle from vertical for incidence i. */
export function refractOut(i, ior, k) {
  k = clamp(k, 0, 1);
  const ic = critInc(ior, k);
  const phys = Math.asin(clamp(Math.sin(Math.min(i, ic)) / Math.sin(ic), 0, 1));
  // gentler curve: scenery near the rim is compressed about 1.5x and stays legible
  const u = clamp(1 - i / ic, 0, 1), v = 1 - u;
  const art = HALF * (1 - (0.72 * Math.pow(u, 1.15) + 0.28 * (1 - Math.pow(v, 2.2))));
  const w = clamp(k * 1.6, 0, 1);
  return lerp(phys, art, w * w * (3 - 2 * w));
}

export const REFRACT_WGSL = /* wgsl */`
const LK_DOME: f32 = ${DOME_MAX};
fn lkCritInc() -> f32 { return mix(asin(1.0 / lkU.tune2.y), 1.30, clamp(lkU.misc3.y, 0.0, 1.0)); }
fn lkRefractOut(i: f32, ic: f32) -> f32 {
  let phys = asin(clamp(sin(min(i, ic)) / sin(ic), 0.0, 1.0));
  let u = clamp(1.0 - i / ic, 0.0, 1.0);
  let art = 1.5707963 * (1.0 - (0.72 * pow(u, 1.15) + 0.28 * (1.0 - pow(1.0 - u, 2.2))));
  return mix(phys, art, smoothstep(0.0, 0.625, lkU.misc3.y));
}
// azimuthal equidistant map of the upper hemisphere
fn lkDomeUV(d: vec3f) -> vec2f {
  let l = length(d.xz);
  let r = atan2(l, d.y) / LK_DOME;
  return vec2f(0.5) + d.xz / max(l, 1e-5) * min(r, 1.0) * 0.5;
}
`;

export const DOME_WGSL = /* wgsl */`
fn domeDir(uv: vec2f) -> vec3f {
  let q = (uv - 0.5) * 2.0; let r = length(q);
  let th = min(r, 1.0) * ${DOME_MAX};
  let h = q / max(r, 1e-5) * sin(th);
  return vec3f(h.x, cos(th), h.y);
}`;

const TILES = 3, TILE_PITCH = 38 * DEG, TILE_FOV = 112;

/**
 * Chooses where the secondary camera looks. One fitted frustum when the visible part of the
 * window fits in it; otherwise a cycle of fixed tiles accumulated into the dome cache.
 */
export function createRefractPlanner() {
  const P = { tiled: false, frame: 0, tile: 0, filled: [0, 0, 0], anchor: null };
  const tiles = Array.from({ length: TILES }, (_, i) => {
    const a = (i / TILES) * Math.PI * 2 + 0.4;
    return [Math.sin(a) * Math.cos(TILE_PITCH), Math.sin(TILE_PITCH), Math.cos(a) * Math.cos(TILE_PITCH)];
  });
  const dirs = [];

  P.plan = (cam, level, depth, ior, k, aspect, lift) => {
    const f = cam.forward, r = cam.right, u = cam.up, t = Math.tan((cam.fov * DEG) / 2);
    const ic = critInc(ior, k), minY = Math.cos(Math.min(ic + 0.08, 1.55));
    dirs.length = 0;
    let cx = 0, cy = 0, cz = 0;
    for (let j = 0; j <= 8; j++) for (let i = 0; i <= 12; i++) {
      const x = ((i / 12) * 2 - 1) * t * cam.aspect, y = ((j / 8) * 2 - 1) * t;
      const d = v3.norm([f[0] + r[0] * x + u[0] * y, f[1] + r[1] * x + u[1] * y, f[2] + r[2] * x + u[2] * y]);
      if (d[1] < minY) continue;
      const o = Math.min(refractOut(Math.acos(clamp(d[1], -1, 1)), ior, k), HALF - 0.03);
      const l = Math.hypot(d[0], d[2]) || 1;
      const T = [(d[0] / l) * Math.sin(o), Math.cos(o), (d[2] / l) * Math.sin(o)];
      dirs.push(T); cx += T[0]; cy += T[1]; cz += T[2];
    }
    if (!dirs.length) return null;
    let C = v3.norm([cx, cy, cz]);
    if (C[1] < 0.2) C = v3.norm([C[0], 0.25, C[2]]);

    // fit a frustum around C
    let fit = null;
    for (let it = 0; it < 2; it++) {
      const upv = Math.abs(C[1]) > 0.97 ? r : [0, 1, 0];
      const X = v3.norm(v3.cross(C, upv)), Y = v3.cross(X, C);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, ok = true;
      for (const d of dirs) {
        const z = v3.dot(d, C); if (z < 0.15) { ok = false; break; }
        const px = v3.dot(d, X) / z, py = v3.dot(d, Y) / z;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      if (!ok) { fit = null; break; }
      if (it === 0) { C = v3.norm(v3.add(C, v3.add(v3.scale(X, (x0 + x1) / 2), v3.scale(Y, (y0 + y1) / 2)))); continue; }
      const m = 0.12; // margin for wave wobble
      const ty = Math.max(Math.max(-y0, y1), Math.max(-x0, x1) / aspect) + m;
      fit = { dir: C, up: upv, fov: (2 * Math.atan(ty)) / DEG };
    }
    const lim = P.tiled ? 118 : 128;
    P.tiled = !fit || fit.fov > lim;

    const hl = Math.hypot(f[0], f[2]);
    const reach = P.tiled ? 0 : Math.min(depth / Math.tan(Math.max(Math.asin(clamp(f[1], -1, 1)), 0.4)), 30);
    const eye = [cam.position[0] + (hl > 1e-3 ? (f[0] / hl) * reach : 0), level + lift, cam.position[2] + (hl > 1e-3 ? (f[2] / hl) * reach : 0)];
    if (!P.anchor || Math.hypot(P.anchor[0] - eye[0], P.anchor[2] - eye[2]) > 60) { P.anchor = eye; P.filled = [0, 0, 0]; P.reset = true; }

    if (!P.tiled) return { eye, dir: fit.dir, up: fit.up, fov: clamp(fit.fov, 50, 128), tiled: false };
    // which tiles are needed
    const need = [0, 0, 0];
    for (const d of dirs) { let b = 0, bd = -2; for (let i = 0; i < TILES; i++) { const q = v3.dot(d, tiles[i]); if (q > bd) { bd = q; b = i; } } need[b]++; }
    let pick = -1, best = -1;
    for (let i = 0; i < TILES; i++) {
      if (!need[i]) continue;
      const s = (P.filled[i] ? P.frame - P.filled[i] : 1e6) + need[i] * 0.01;
      if (s > best) { best = s; pick = i; }
    }
    P.frame++; P.filled[pick] = P.frame; P.tile = pick;
    // a narrow viewport needs a taller frustum to close the ring
    const fov = aspect < 1.6 ? Math.min(140, (2 * Math.atan(Math.tan(68 * DEG) / aspect)) / DEG) : TILE_FOV;
    return { eye, dir: tiles[pick], up: [0, 1, 0], fov: Math.max(fov, TILE_FOV), tiled: true };
  };
  return P;
}

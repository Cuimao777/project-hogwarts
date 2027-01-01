// Shared helpers for the castle's living dressing.
import { Geo, hash, pack4, clamp, sat, lerp, sstep, TAU } from '../core/geo.js';
import { rng, hashString, noise2, fbm2 } from '../../../engine/math.js';

export { Geo, hash, pack4, clamp, sat, lerp, sstep, TAU, rng, hashString, noise2, fbm2 };

export const num = (x, d) => (typeof x === 'number' && isFinite(x) ? x : d);
export const okP = (p) => p && p.length >= 3 && isFinite(p[0]) && isFinite(p[1]) && isFinite(p[2]);
export const list = (a) => (Array.isArray(a) ? a.filter((r) => r && okP(r.p)) : []);
export const seedOf = (p, k = 0) => hash(p[0] + k * 13.37, p[1] - k * 3.1, p[2] + 0.123);

const HOUSES = { gryffindor: 0, gryff: 0, slytherin: 1, slyth: 1, ravenclaw: 2, raven: 2, hufflepuff: 3, huff: 3, school: 4, hogwarts: 4 };
export function houseOf(h) {
  if (typeof h === 'string') { const k = HOUSES[h.toLowerCase()]; if (k !== undefined) return k; h = +h; }
  return isFinite(h) ? clamp(Math.round(h), 0, 4) : 0;
}

/** Raw-colour Geo bound to one material. */
export function rawGeo(mat, cap = 1024) { const g = new Geo(cap); g.raw = true; g.tint(1, 1, 1); g.mat(mat); return g; }
/** Set raw per-vertex channels for following vertices. */
export function chan(g, r, gg, b, a, e0 = 1, e1 = 0, e2 = 0, e3 = 0) { g.col = pack4(r, gg, b, a); g.ext = pack4(e0, e1, e2, e3); return g; }

/** n camera-facing quads; corner in pos.xy, index in user.x. */
export function spriteMesh(mat, n, tag = 0, g = rawGeo(mat, n * 4)) {
  for (let i = 0; i < n; i++) {
    g.user(i, tag);
    const b = g.vraw(-1, -1, 0, 0, 0, 1, -1, -1);
    g.vraw(1, -1, 0, 0, 0, 1, 1, -1); g.vraw(1, 1, 0, 0, 0, 1, 1, 1); g.vraw(-1, 1, 0, 0, 0, 1, -1, 1);
    g.qi(b, b + 1, b + 2, b + 3);
  }
  return g;
}

export const f = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(+x.toFixed(5)));

export const NO_SURFACE = 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { (*s).snowMask = 0.0; (*s).wetMask = 0.0; }';

/** WGSL helpers usable with or without the castle COMMON block. */
export const LIFE_WGSL = /* wgsl */`
fn castleLife_h(x: f32) -> f32 { return fract(sin(x * 91.3458 + 17.13) * 47453.5453); }
fn castleLife_h2(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// material of the instance being built (batches set a material override)
fn castleLife_vmat(idx: u32) -> Material { return materials[min(instances[idx].ids.y, arrayLength(&materials) - 1u)]; }
// world size of one pixel at distance d (shadow views get a fixed small value)
fn castleLife_px(d: f32) -> f32 { return select(d * 2.0 * view.camFwd.w * view.viewport.w, 0.01, view.info.x == 3u); }
fn castleLife_fog(p: vec3f) -> vec4f {
  if (world.render.y > 0.5) { return fogEval(view.camPos.xyz, p); }
  return vec4f(0.0, 0.0, 0.0, 1.0);
}
// Steady horizontal wind (m/s): the shared field with its fast turbulence damped, local sources kept.
fn castleLife_wind(p: vec3f) -> vec2f {
  let base = world.wind.xy * (world.wind.z * 6.0);
  let w = windAt(p).xz;
  return mix(base, w, 0.45);
}
fn castleLife_dir(w: vec2f) -> vec2f {
  let b = w + world.wind.xy * 0.35;
  let l = length(b);
  return select(vec2f(1.0, 0.0), b / l, l > 1e-4);
}
fn castleLife_rotY(p: vec3f, c: f32, s: f32) -> vec3f { return vec3f(p.x * c - p.z * s, p.y, p.x * s + p.z * c); }
fn castleLife_right(V: vec3f) -> vec3f { let r = cross(vec3f(0.0, 1.0, 0.0), V); let l = length(r); return select(view.camRight.xyz, r / l, l > 1e-3); }
`;

/** Register a material; returns id. */
export function regMat(ctx, name, shader, def = {}) {
  return ctx.materials.register('castle_life_' + name, { moss: 0, season: 0, ...def, shader });
}

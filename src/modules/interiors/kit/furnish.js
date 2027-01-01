// Placement helpers shared by generic and hero dressers.
import { TAU, clamp } from '../core/geo.js';
import { CLOTH_COLS, BOOK_COLS, POTION_COLS } from './props.js';
import { fireplace, candles, candelabra, clutter } from './fixtures.js';

export const PI = Math.PI;
export const sizeOf = (R, name) => R.W.kit.defs.get(name)?.size || [1, 1, 1];

/** Shuffled list of walls, longest first-ish. */
export function wallsBy(R, score) { return R.walls.map((w) => [score ? score(w) : w.len + R.rng() * 4, w]).sort((a, b) => b[0] - a[0]).map((q) => q[1]); }

/**
 * Place something against any wall. fn(spot) runs in the wall frame (origin on the wall, +Z into the room).
 * o: {h, walls, near, center, gap, margin}
 */
export function againstWall(R, w, d, fn, o = {}) {
  const h = o.h ?? 2.2;
  if (R.round && !R.S.facets) {
    for (let k = 0; k < 6; k++) {
      const a = R.ringSpot(w / 2 + 0.1, o.a ?? R.rng() * TAU, h, { mark: false }); if (a === null) return null;
      const inset = R.r - Math.sqrt(Math.max(0, R.r * R.r - (w / 2) ** 2)) + 0.03, f = R.ring(a, inset);
      const cx = f.x + f.nx * (d / 2 + 0.02), cz = f.z + f.nz * (d / 2 + 0.02);
      if (d > 0.05 && !R.fits(cx, cz, w, d, f.yaw, { wall: true, ...o })) { if (o.a !== undefined) o = { ...o, a: undefined }; continue; }
      (R._ringUsed ||= []).push([a, w / 2 + 0.1]);
      const spot = { ...f, a };
      R.at(f.x, 0, f.z, f.yaw, () => fn(spot)); return spot;
    }
    return null;
  }
  for (const wall of o.walls || wallsBy(R)) {
    const u = wall.spot(w, d, { h, ...o }); if (u === null) continue;
    const p = wall.pt(u), spot = { x: p[0], z: p[1], nx: wall.nx, nz: wall.nz, yaw: wall.yaw, wall, u };
    wall.at(u, () => fn(spot)); return spot;
  }
  return null;
}
/** Put a kit prop with its back to a wall. */
export function wallProp(R, name, o = {}) {
  const [w, h, d] = sizeOf(R, name);
  return againstWall(R, w, d, (s) => { R.prop(name, 0, 0, d / 2 + 0.04, 0, o); o.then?.(s, w, h, d); }, { h, ...o });
}
/** Put a kit prop near (x,z) if there is room. */
export function put(R, name, x, z, yaw = 0, o = {}) {
  const [w, , d] = sizeOf(R, name), p = o.max === 0 ? (R.fits(x, z, w, d, yaw, o) ? [x, z] : null) : R.find(x, z, w, d, yaw, { max: 3, ...o });
  if (!p) return null; R.prop(name, p[0], 0, p[1], yaw, o); return p;
}
export function scatter(R, name, n = 1, o = {}) {
  const out = [];
  for (let i = 0; i < n; i++) { const nm = Array.isArray(name) ? R.rng.pick(name) : name, [w, , d] = sizeOf(R, nm), yaw = o.yaw ?? R.rng() * TAU, p = R.anywhere(w, d, yaw, { gap: 0.4, ...o }); if (p) { R.prop(nm, p[0], 0, p[1], yaw, o); out.push(p); } }
  return out;
}
/** A group footprint near (x,z); fn runs in its frame. */
export function group(R, x, z, w, d, yaw, fn, o = {}) {
  const p = o.max === 0 ? (R.fits(x, z, w, d, yaw, o) ? [x, z] : null) : R.find(x, z, w, d, yaw, { max: 4, ...o });
  if (!p) return null; R.at(p[0], 0, p[1], yaw, () => fn(p)); R.occupy(p[0], p[1], w, d, yaw); return p;
}
export function hearth(R, o = {}) {
  const w = o.w || 2.4, d = o.depth || 0.7;
  return againstWall(R, w + 0.3, d + (o.front ?? 1.6), (s) => {
    const top = o.top ?? (R.cell.ceil.type === 'rib' || R.cell.ceil.type === 'groin' ? R.h : R.ceilAt(s.x, s.z) + 0.3);
    fireplace(R, 0, 0, 0, { w, depth: d, top, mat: R.style.trim, ...o });
    if (o.mantel !== false) { const h = (o.h || 1.7) + 0.12; candelabra(R, -w * 0.32, h, d * 0.55, 0, { light: false, interact: false }); R.breakable('vase', w * 0.32, h, d * 0.55, 0, { s: 0.8, tint: R.rng.pick([[0.3, 0.4, 0.7], [0.8, 0.75, 0.6], [0.3, 0.5, 0.35]]) }); }
    o.then?.(s);
  }, { h: 3.5, center: true, ...o });
}
/** Writing desk with chair behind it, facing +Z of the group... the sitter faces -Z. */
export function deskSet(R, x, z, yaw, o = {}) {
  return group(R, x, z, 2.2, 2.2, yaw, () => {
    R.prop('writing_desk', 0, 0, -0.3, 0);
    R.prop(o.chair || 'chair_tall', 0, 0, 0.55, PI, { tint: o.tint || R.rng.pick(CLOTH_COLS), seatOpts: o.seatOpts });
    clutter(R, 0, 0.803, -0.35, 1.3, 0.5, o.kind || 'study', 5);
    candles(R, 0.65, 0.8, -0.55, { light: o.light ?? 4 });
    R.movable('book', -0.6, 0.8, -0.1, 0.4, { tint: R.rng.pick(BOOK_COLS) });
  }, o);
}
export const palette = (R) => { const a = R.rng.pick(CLOTH_COLS); return { a, b: R.rng.pick(CLOTH_COLS), rug: R.rng.pick([[1, 1, 1], [0.8, 0.9, 1], [1, 0.85, 0.7], [0.75, 0.85, 0.75], [0.9, 0.8, 0.9]]) }; };
export const potion = (R) => R.rng.pick(POTION_COLS).map((v) => v * 0.6);
export { clamp };

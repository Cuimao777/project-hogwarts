// Placement of arcades. Pure data shared by collision and rendering.
import * as G from '../../layout/poly.js';
import * as M from './geom.js';

const { E } = M;
export const rot4 = (x, z, k) => { for (let i = 0; i < (k & 3); i++) [x, z] = [-z, x]; return [x, z]; };
// edge frame for side k: u along the edge, v = distance from centre. Matches SIDES in setup.js.
export const edgeP = (k, u, v) => rot4(u, -v, k);

// bay divisions along one side: a broad central bay frames the doorway, two narrower bays either side
export const BAYS = [-E, -8.2, -4.0, 4.0, 8.2, E];
const V = E + 0.3;

/** Pier positions of the ground-floor cloister, fixed before the floor nav is laid so that paths pass between them. */
export function groundPiers(model) {
  const out = [];
  for (let k = 0; k < 4; k++) for (let i = 0; i < BAYS.length - 1; i++) {
    const p = edgeP(k, BAYS[i], V);
    if (model.levels[0].docks.some((d) => Math.hypot(d.path[1][0] - p[0], d.path[1][1] - p[1]) < 3 || Math.hypot(d.path[0][0] - p[0], d.path[0][1] - p[1]) < 3.2)) continue;
    if (!model.clear(p[0], p[1], 0.9, 0, 5)) continue;
    out.push(p);
  }
  return out;
}

export function planDecor(well) {
  const { model } = well;
  const D = (well.decor = { arcades: [], piers: [] });
  const has = (l, p) => l === 0 || (model.levels[l] && model.levels[l].gallery.some((g) => G.inside(g, p[0], p[1], 1e-3)));
  const pierKey = new Set();
  const gp = well.groundPiers || [];
  const isGP = (p) => gp.some((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) < 0.01);
  for (let l = 0; l < 16; l++) {
    const Lv = model.levels[l];
    for (let k = 0; k < 4; k++) {
      // rhythm: full cloister at the bottom, then staggered runs
      const style = l === 0 || l === 4 || l === 8 ? 2 : l < 9 ? ((l + k) % 3 ? 1 : 0) : l < 12 ? ((l + k) % 2 ? 0 : 1) : 0;
      if (!style) continue;
      for (let i = 0; i < BAYS.length - 1; i++) {
        if (style === 1 && i === 2 && l % 2 !== 0) continue;
        const u0 = BAYS[i], u1 = BAYS[i + 1], v = V;
        const a = edgeP(k, u0, v), b = edgeP(k, u1, v), mid = edgeP(k, (u0 + u1) / 2, v);
        if (![a, b, mid].every((p) => has(l, p) && has(l + 1, p))) continue;
        if (l === 0) { if (!isGP(a) || !isGP(b)) continue; } else {
          // keep clear of docks on this level and flights hugging the edge
          const zone = G.ccw([edgeP(k, u0 - 0.5, E - 0.8), edgeP(k, u1 + 0.5, E - 0.8), edgeP(k, u1 + 0.5, E + 0.8), edgeP(k, u0 - 0.5, E + 0.8)]);
          if (Lv.docks.some((d) => d.pieces.some((p) => G.intersect(p, zone)))) continue;
          const probe = M.group([M.flatSlice(G.ccw([edgeP(k, u0 - 0.3, E - 0.4), edgeP(k, u1 + 0.3, E - 0.4), edgeP(k, u1 + 0.3, E + 0.5), edgeP(k, u0 - 0.3, E + 0.5)]), Lv.y + 0.5, 0, 5)]);
          if (model.flights.some((f) => M.clash(probe, f.swept || f.poses[0].occ))) continue;
          if (M.hitsChannel(zone, Lv.y, Lv.y + 6)) continue;
        }
        D.arcades.push({ l, k, i, u0, u1, v, y: Lv.y, h: 6, wide: u1 - u0 > 6 });
        for (const [u, p] of [[u0, a], [u1, b]]) {
          const key = `${l}:${p[0].toFixed(1)}:${p[1].toFixed(1)}`;
          if (pierKey.has(key)) continue; pierKey.add(key);
          D.piers.push({ l, k, u, p, y: Lv.y });
        }
      }
    }
  }
  return D;
}

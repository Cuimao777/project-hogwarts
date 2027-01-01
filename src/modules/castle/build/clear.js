// Post-pass: keep exterior geometry, kit instances and colliders out of interior volumes and the harbour.
import { Geo, matId } from '../core/geo.js';
import { interiorVolumes, harbourVolumes, clipGeo, Volumes } from '../core/clip.js';
import { shapeSDF } from './site.js';
import { doorOwner } from '../../../world/ownership.js';

export function clearInteriors(C) {
  const plan = C.plan, S = C.site, t0 = performance.now();
  const V = interiorVolumes(plan);
  // passages joining rooms of different buildings
  const enclosed = (x, y, z) => { for (const b of S.solids) if (y > b.minY - 1 && y < b.topY && Math.abs(x - b.center[0]) < 80 && Math.abs(z - b.center[1]) < 80 && shapeSDF(b, x, z) < 0.3) return true; for (const l of C.links || []) if (y > l.y0 - 1 && y < l.y1 + 5 && shapeSDF(l.occ, x, z) < 0) return true; return false; };
  for (const l of S.links) {
    const d = l.d, foreign = doorOwner(d) === 'halls';
    if (d.secret && !foreign) continue;
    const len = Math.hypot(l.b[0] - l.a[0], l.b[2] - l.a[2]); if (len < 0.2) continue;
    const hw = (foreign ? d.width : Math.min(d.width, 3.2)) / 2 + 0.15, h = (foreign ? d.height : Math.min(d.height + 0.4, 4.2)) + 0.1;
    const nx = -(l.b[2] - l.a[2]) / len, nz = (l.b[0] - l.a[0]) / len;
    let ok = true;
    for (let t = 0; t <= 1.001 && ok; t += 0.2) for (const s of [-1, 1]) { const x = l.a[0] + (l.b[0] - l.a[0]) * t + nx * s * (hw + 0.3), z = l.a[2] + (l.b[2] - l.a[2]) * t + nz * s * (hw + 0.3); if (!enclosed(x, l.a[1] + 1.5, z)) { ok = false; break; } }
    if (ok) V.seg(l.a, l.b, hw, h, 'link:' + d.id, 0.5, 0.05);
  }
  const H = harbourVolumes(plan, new Volumes());
  // tunnels of drowned windows, and the water just outside them, stay free of other buildings' foundations
  const drowned = new Map();
  for (const w of plan.windows) {
    if (!w.tags?.includes('underwater')) continue;
    if (!drowned.has(w.building)) drowned.set(w.building, new Volumes());
    const [x, , z] = w.pos, [nx, , nz] = w.normal, back = (w.depth || 2) + 0.5, m = 1.0;
    drowned.get(w.building).seg([x - nx * back, w.sill - m, z - nz * back], [x + nx * 8, w.sill - m, z + nz * 8], w.width / 2 + m, w.height + m * 2, 'win:' + w.id);
  }
  C.volumes = V;
  const glass = matId('glass');
  let n = 0;
  for (const c of C.chunks.values()) {
    if (c.opts.noClip || c.name.startsWith('harbour')) continue;
    const harb = true;
    for (const g of c.geos) { if (g.lod >= 2) continue; n += clipGeo(g, V, { skip: (m) => m === glass }); if (harb) n += clipGeo(g, H); for (const [own, D] of drowned) if (own !== c.name) n += clipGeo(g, D); }
  }
  // kit instances standing inside rooms
  let dropped = 0;
  for (const k of C.kits.values()) {
    if (!k.inst.length || k.name.startsWith('win') || k.o.noClip) continue;
    let pts = k.o.sculpt ? k.o.sculpt.slice() : null;
    if (!pts) {
    const g = new Geo(256, 2); k.gen(g, 2); if (!g.ni) { g.lod = 1; k.gen(g, 1); } if (!g.ni) continue;
    const F = g.F; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = 0; i < g.nv; i++) { const q = i * 16; x0 = Math.min(x0, F[q]); x1 = Math.max(x1, F[q]); y0 = Math.min(y0, F[q + 1]); y1 = Math.max(y1, F[q + 1]); z0 = Math.min(z0, F[q + 2]); z1 = Math.max(z1, F[q + 2]); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cy = (y0 + y1) / 2;
    pts = [[cx, cy, cz], [cx, y0 + (y1 - y0) * 0.8, cz], [cx, y0 + (y1 - y0) * 0.2, cz]];
    }
    if (k.name.startsWith('dorm') || k.name.startsWith('lucarne')) pts.splice(0, 3, [0, 1.2, -0.3], [0, 1.2, -2.5], [0, 2.5, -1.5]);
    if (k.name.startsWith('ch_')) pts.splice(0, 3, [0, 1, 0], [0, 4, 0], [0, -2, 0]);
    if (k.name.startsWith('chs_')) pts.splice(0, 3, [0, 1, 0], [0, 4, 0]);
    const before = k.inst.length;
    k.inst = k.inst.filter((it) => {
      const M = it.matrix;
      for (const [x, y, z] of pts) if (V.inside(M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14])) return false;
      return true;
    });
    dropped += before - k.inst.length;
    // chimneys whose buried shaft would reach a room use the shallow variant
    const alt = k.name.startsWith('ch_') && C.kits.get('chs_' + k.name.slice(3));
    if (alt) k.inst = k.inst.filter((it) => { const M = it.matrix; for (const y of [-4, -6, -7.8]) if (V.inside(M[12], M[5] * y + M[13], M[14])) { alt.inst.push(it); return false; } return true; });
  }
  // colliders of decorative masses must not obstruct rooms, routes or the harbour
  const R = routeVolumes(C), out = [], cand = [];
  const inFoot = (c, px, pz, m) => {
    const dx = px - c.c[0], dz = pz - c.c[2];
    if (c.t === 'cyl') return dx * dx + dz * dz < (c.r + m) ** 2;
    const co = Math.cos(c.yaw), si = Math.sin(c.yaw);
    return Math.abs(dx * co - dz * si) < c.h[0] + m && Math.abs(dx * si + dz * co) < c.h[2] + m;
  };
  for (const c of C.colliders) {
    if (c.t === 'ramp') { out.push(c); continue; }
    const [x, y, z] = c.c, r = c.t === 'cyl' ? c.r : Math.hypot(c.h[0], c.h[2]);
    const ya = c.t === 'cyl' ? y : y - c.h[1], yb = c.t === 'cyl' ? y + c.h : y + c.h[1];
    // highest point at which a route passes through this collider
    let route = -1e9;
    if (c.tag === 'castle' || c.tag === 'castle.court' || c.tag === 'castle.terrace') {
      for (const v of R.query(x - r, ya, z - r, x + r, yb, z + r, cand)) {
        const [a, b] = v.ab, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.5));
        for (let i = 0; i <= n; i++) {
          const t = i / n, py = a[1] + (b[1] - a[1]) * t;
          if (py + 0.6 > yb || py + 1.8 < ya || py + 2 <= route) continue;
          if (inFoot(c, a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t, 0.4)) route = py + 2;
        }
      }
    }
    if (c.tag !== 'castle') { if (route < -1e8) out.push(c); continue; }
    const ring = [];
    if (c.t === 'cyl') for (let i = 0; i < 12; i++) ring.push([x + Math.cos(i * 0.5236) * r, z + Math.sin(i * 0.5236) * r]);
    else { const co = Math.cos(c.yaw), si = Math.sin(c.yaw); for (const u of [-1, -0.5, 0, 0.5, 1]) for (const w of [-1, 0, 1]) { const lx = u * c.h[0] * 0.95, lz = w * c.h[2] * 0.95; ring.push([x + lx * co + lz * si, z - lx * si + lz * co]); } }
    ring.push([x, z]);
    const hitAt = (yy) => { if (yy < route) return true; for (const [px, pz] of ring) if (V.inside(px, yy, pz) || H.inside(px, yy, pz)) return true; return false; };
    let bad = -1; for (let yy = yb - 0.2; yy > ya; yy -= 1.5) if (hitAt(yy)) { bad = yy; break; }
    if (bad < 0) { out.push(c); continue; }
    const ny = bad + 2; // keep the part above the obstruction
    if (yb - ny < 1) continue;
    if (c.t === 'cyl') out.push({ ...c, c: [x, ny, z], h: yb - ny }); else out.push({ ...c, c: [x, (ny + yb) / 2, z], h: [c.h[0], (yb - ny) / 2, c.h[2]] });
  }
  C.colliders = out;
  // dressing records left behind by dropped instances
  for (const k of ['vanes', 'fires', 'smoke', 'flags', 'banners', 'glows']) C[k] = C[k].filter((r) => !r.p || !V.inside(r.p[0], r.p[1], r.p[2]));
  C.cleared = { tris: n, instances: dropped, ms: Math.round(performance.now() - t0) };
}

/** Walkable nav segments as clearance volumes. */
function routeVolumes(C) {
  const R = new Volumes(), nav = C.nav; if (!nav?.edges) return R;
  for (const e of nav.edges.values()) {
    if (e.kind === 'fly' || e.kind === 'swim' || e.kind === 'secret' || e.kind === 'moving') continue;
    const A = nav.getNode(e.a), B = nav.getNode(e.b); if (!A || !B) continue;
    const pts = [A.pos, ...(e.points || []), B.pos];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if (Math.max(a[0], b[0]) < -260 || Math.min(a[0], b[0]) > 360 || Math.max(a[2], b[2]) < -260 || Math.min(a[2], b[2]) > 200) continue;
      const v = R.seg(a, b, 0.5, 2, e.id, 0.5); if (v) v.ab = [a, b];
    }
  }
  return R;
}

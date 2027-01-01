// Draw-call reduction: kit variants used only a handful of times are baked into merged per-chunk meshes.
import { Geo, matId } from './geo.js';

const SLOTS = ['$wall', '$trim', '$roof', '$accent'];

function kitGeo(k, i) {
  const lod = k.o.lodMap ? k.o.lodMap[i] : i, g = new Geo(1024, lod);
  k.gen(g, lod); return g;
}

/** Bake one instance of `src` into `dst`, resolving palette slots, window records and light groups. */
function bake(dst, src, it, C, slots, winMats) {
  const m = it.matrix, base = dst.nv;
  dst.M.set([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10], m[12], m[13], m[14]]);
  dst.flip = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0;
  dst.append(src, it.color ? { tint: it.color } : undefined);
  const [pal, win, damp] = it.params, P = pal ? C.T.palettes[pal] : null, grp = ((it.lightGroup || 0) & 0xffff) << 16;
  const U = dst.U, F = dst.F, shift = win ? 0 : ((m[12] * 0.137 + m[14] * 0.291) % 1 + 1) % 1 * 8;
  for (let i = base; i < dst.nv; i++) {
    const o = i << 4; let mm = U[o + 3] & 0xffff, gg = U[o + 3] & 0xffff0000;
    if (it.material !== undefined) mm = it.material; else if (P) { const s = slots.indexOf(mm); if (s >= 0) mm = P[s]; }
    if (grp) gg = grp;
    U[o + 3] = (mm | gg) >>> 0;
    if (win) { if (winMats.includes(mm) || F[o + 15] > 0) F[o + 14] = win; } else F[o + 8] += shift;
    if (damp > 0) { const e = U[o + 7], d = Math.max(e >>> 24, Math.round(damp * 255)); U[o + 7] = ((e & 0xffffff) | (d << 24)) >>> 0; }
  }
}

/** Fold sparse kit variants into merged geometry. */
export function mergeSparse(C, o = {}) {
  const limit = o.limit ?? 28, budget = o.budget ?? 70000;
  const slots = SLOTS.map(matId), winMats = ['window', 'glass'].map(matId);
  const bins = new Map(); let merged = 0;
  for (const k of C.kits.values()) {
    const n = k.inst.length;
    if (!n || n > limit || k.o.keep || k.o.layers || k.o.pad || /^(garg|grot|stat|beast|relief)/.test(k.name)) continue;
    if (k.inst.some((it) => !it.chunk || !C.chunks.has(it.chunk))) continue;
    const geos = k.dist.map((_, i) => kitGeo(k, i));
    if (geos[0].tris * n > budget) { k.geos = geos; continue; }
    const far = k.dist[k.dist.length - 1], cls = far > 1000 ? 'far' : far > 250 ? 'mid' : 'near';
    for (const it of k.inst) {
      const src = C.chunks.get(it.chunk);
      let dst;
      if ((cls === 'far' || !src.name.startsWith('court') && !src.name.startsWith('harbour')) && src.geos.length === 3 && !src.opts.layers) {
        // long-range parts ride along in their building's own chunk
        dst = src.geos;
        for (let l = 0; l < 3; l++) { if (cls !== 'far' && (l >= geos.length || (cls === 'near' && l > 0))) break; const g = geos[Math.min(l, geos.length - 1)]; if (g.ni) bake(dst[l], g, it, C, slots, winMats); }
        continue;
      }
      const key = it.chunk + ':' + cls;
      let b = bins.get(key);
      if (!b) {
        const nl = cls === 'near' ? 2 : 3;
        b = { name: 'props_' + key, geos: Array.from({ length: nl }, (_, i) => new Geo(4096, i)), dists: cls === 'near' ? [35] : [40, 130], lods: nl,
          opts: { max: cls === 'near' ? 140 : Math.min(far, 900), shadowDistance: 80, shelter: false, ...(src.opts.layers ? { layers: src.opts.layers, castShadow: false } : {}) } };
        bins.set(key, b);
      }
      for (let l = 0; l < b.lods; l++) { const g = geos[Math.min(l, geos.length - 1)]; if (g.ni && (l < geos.length || cls !== 'near')) bake(b.geos[l], g, it, C, slots, winMats); }
    }
    k.inst = []; merged++;
  }
  for (const b of bins.values()) if (b.geos[0].ni) C.chunks.set(b.name, b);
  for (const c of C.chunks.values()) for (const g of c.geos) g.resetM();
  return merged;
}

// Post pass over the generated castle: per-building stone and roof casts, and the macro occlusion volume.
import { matTable } from '../mat/materials.js';
import { KIND } from '../mat/shaderCommon.js';
import { buildingTint } from './styles.js';
import { bakeVolume } from '../core/volume.js';
import { landmarkGlows } from '../core/night.js';

export function finish(C, o = {}) {
  const T = matTable(), cls = new Map();
  for (const [id, m] of T) {
    const k = m.userId & 255;
    if (m.interior || m.name === 'flags' || m.name === 'setts' || m.name === 'steps' || m.name === 'shaft') continue;
    if (k === KIND.masonry || k === KIND.harl) cls.set(id, m.name.startsWith('footing') ? 3 : 1);
    else if (k === KIND.trim) cls.set(id, 3);
    else if (k === KIND.slate) cls.set(id, 2);
  }
  const tints = new Map();
  for (const B of C.B.values()) {
    if (B.b.underground) continue;
    const t = buildingTint(B.b), half = t.wall.map((v) => 1 + (v - 1) * 0.5);
    const set = [null, t.wall, t.roof, half]; tints.set(B.id, set);
    const ch = C.chunks.get(B.id); if (!ch) continue;
    for (const g of ch.geos) {
      const U = g.U;
      for (let i = 0, o = 0; i < g.nv; i++, o += 16) {
        const c = cls.get(U[o + 3] & 0xffff); if (!c) continue;
        const k = set[c], v = U[o + 10];
        U[o + 10] = (Math.min(255, (v & 255) * k[0]) | (Math.min(255, ((v >>> 8) & 255) * k[1]) << 8) | (Math.min(255, ((v >>> 16) & 255) * k[2]) << 16) | (v & 0xff000000)) >>> 0;
      }
    }
  }
  for (const kit of C.kits.values()) {
    if (/^(garg|grot|stat|beast|relief|lantern|lamp|brazier|torch|lhead|finial|crest|tie|shutters|ct_)/.test(kit.name)) continue;
    const c = /^(dorm|lucarne)/.test(kit.name) ? 2 : /^(win|pin|head|balcony|apron|corbel)/.test(kit.name) ? 3 : 1;
    for (const it of kit.inst) {
      const set = tints.get(it.chunk); if (!set || it.color) continue;
      const k = set[c]; it.color = [k[0], k[1], k[2], 1];
    }
  }
  if (!o.only) landmarkGlows(C);
  if (o.volume !== false) C.T.volume = bakeVolume(C);
}

// Grows one ivy site and keeps only what creepers.js reads afterwards.
import { growSite } from './ivyGrow.js';

export const cellOf = (s, cell) => Math.max(cell, Math.max(s.w, s.h) / 1500);

/** Only what creepers.js reads afterwards. */
export function growPacked(s, cell) {
  growSite(s, cellOf(s, cell));
  const o = { gw: s.gw, gh: s.gh, cu: s.cu, cv: s.cv, area: s.area };
  if (!(s.area > 0.2)) return o;
  const stems = s.stems.filter((st) => !(!s.creeper && (st.depth > 2 || st.r0 < 0.009)));
  let n = 0; for (const st of stems) n += st.pts.length;
  const pts = new Float64Array(n * 2), meta = new Float64Array(stems.length * 4);
  let k = 0;
  stems.forEach((st, i) => { meta.set([st.r0, st.r1, st.depth, st.pts.length], i * 4); for (const p of st.pts) { pts[k++] = p[0]; pts[k++] = p[1]; } });
  Object.assign(o, { cov: s.cov, thick: s.thick, data: s.data, pts, meta, twigs: s.twigs });
  if (s.strands) { o.strands = s.strands; o.hangArea = s.hangArea; }
  return o;
}

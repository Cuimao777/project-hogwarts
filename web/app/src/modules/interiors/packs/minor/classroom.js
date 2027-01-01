// Shared classroom layout for the `minor` pack.
import { PI, HP, TAU, lerp, CANDLE, LAMPC, HOUSES, SPINES, fbox, wrapMould, panel, turned, finial, knob, sheet, bookStack, openBookG, scrollG, mul } from './common.js';
import { writingDeskG, tableG } from './props.js';
import { candleGroup, candelabrum } from './fittings.js';

/**
 * Rows of two-seat desks in the current frame. Students face -Z; the block starts at z=0 and runs toward +Z.
 * cols: x centres of the desks.
 */
export function deskRows(R, cols, rows, o = {}) {
  const pitch = o.pitch || 1.55, r = R.sub(o.key || 'desks'), desk = o.desk || 'minor_desk', chair = o.chair || 'minor_chair';
  let n = 0;
  for (let j = 0; j < rows; j++) for (const [i, x] of cols.entries()) {
    if (o.skip && o.skip(i, j)) continue;
    const z = j * pitch, yaw = (r() - 0.5) * 0.04 + (o.splay ? x * o.splay : 0), zz = z + (o.arc ? -x * x * o.arc : 0);
    R.at(x, 0, zz, yaw, () => {
      R.prop(desk, 0, 0, 0, 0);
      for (const s of [-1, 1]) {
        const cx = s * 0.35 + (r() - 0.5) * 0.06, cz = 0.58 + r() * 0.12;
        R.prop(chair, cx, 0, cz, PI + (r() - 0.5) * 0.35);
        n++;
        const q = r();
        if (o.kit) o.kit(R, s * 0.35, 0.76, 0.03, r, n);
        else if (q < 0.8) R.prop('minor_kit' + ((r() * 4) | 0), s * 0.35, 0.76, 0.05, (r() - 0.5) * 0.2);
      }
      if (r() < (o.bags ?? 0.3)) R.prop('minor_satchel', (r() < 0.5 ? -1 : 1) * 0.82, 0, 0.2 + r() * 0.3, HP + (r() - 0.5) * 0.8, { tint: r.pick([[0.3, 0.16, 0.08], [0.18, 0.1, 0.06], [0.25, 0.2, 0.12], [0.12, 0.1, 0.1]]) });
    });
  }
  return n;
}

/** Raised teaching platform against the wall in the current frame (wall at z=0). */
export function platform(R, w, d, h = 0.25, o = {}) {
  const mat = o.mat || 'minor_oakd';
  R.floor(-w / 2, 0, w / 2, d, h, { th: h });
  R.geo((g) => {
    g.m(mat); g.bx(-w / 2, 0, 0, w / 2, h - 0.04, d, 'yzY');
    g.bmm(-w / 2 - 0.03, h - 0.05, 0, w / 2 + 0.03, h, d + 0.04, 0.015);
    g.m(o.top || 'minor_boards').hrect(-w / 2, 0, w / 2, d, h + 0.003);
    g.m(mat); const n = Math.round(w / 1.2); for (let i = 0; i < n; i++) fbox(g, -w / 2 + (i * w) / n + 0.08, 0.05, d, -w / 2 + ((i + 1) * w) / n - 0.08, h - 0.08, d + 0.015, 0.008);
    if (o.step !== false) g.bmm(-1.2, 0, d, 1.2, h / 2, d + 0.35, 0.015, { skip: 'y' });
  });
  if (o.step !== false) R.floor(-1.2, d, 1.2, d + 0.35, h / 2, { th: h / 2 });
}

/** Teacher's desk and chair; the teacher sits at -Z of this frame looking toward +Z. */
export function teacherDesk(R, x, y, z, yaw = 0, o = {}) {
  R.at(x, y, z, yaw, () => {
    R.solid(0, 0, 1.9, 0.9, 0.78);
    R.geo((g, r) => {
      g.in(0, 0, 0, PI, () => writingDeskG(g, 1.9, 0.9, o.mat || 'minor_walnut', { leather: o.leather }));
      g.in(0.05, 0.783, -0.1, PI + 0.1, () => openBookG(g, 0.46, 0.32, SPINES[0]));
      bookStack(g, -0.65, 0.783, 0.15, 4, 1.1, r);
      sheet(g, 0.5, 0.786, -0.15, 0.3); sheet(g, 0.55, 0.79, -0.1, -0.2);
    });
    R.prop(o.chair || 'minor_throne', 0, 0, -0.85, 0, { tint: o.tint || [0.35, 0.05, 0.05], seatOpts: { teacher: true } });
    R.prop('inkwell', 0.4, 0.783, 0.15, 0);
    if (o.light !== 0) candelabrum(R, 0.72, 0.783, 0.25, 0.3, { n: 3, s: 0.8, light: o.light || 5 });
    R.movable('tome', -0.6, 0.783, -0.22, 0.3, { tint: [0.35, 0.12, 0.08] });
    if (o.extra) o.extra(R);
  });
  R.spawn(x + Math.sin(yaw) * 1.2, z + Math.cos(yaw) * 1.2, yaw, { teacher: true, y });
}
export { tableG, candleGroup, CANDLE, LAMPC, HOUSES, TAU, HP, lerp, wrapMould, panel, turned, finial, knob, scrollG, mul };

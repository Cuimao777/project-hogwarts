// Accretions on the dormitory stages of the two house towers. Every dorm window is see-through,
// so the devices frame windows, sit in the 6 m gaps between columns, or tie neighbours together.
import * as H from './common.js';
import { bay, companions, couple, stack, wallTurret, leanTo, brokenCourse, ivyMass } from '../accrete.js';
const { K, L, W } = H;

function grid(F, y0, y1) {
  const ws = F.holes.filter((h) => h.win && h.y > y0 && h.y < y1).sort((a, b) => a.x - b.x);
  const cols = [];
  for (const h of ws) { const c = cols[cols.length - 1]; if (c && h.x - c.u < 2) c.holes.push(h); else cols.push({ u: h.x, holes: [h] }); }
  for (const c of cols) c.holes.sort((a, b) => a.y - b.y);
  return cols;
}

/** Devices shared by both towers. `G` lists what goes on each column and gap. */
function dress(C, B, F, cols, base, G, o) {
  const g = C.g, n = cols.length, pitch = F.len / n, Y = (k) => base + k * 6;
  const col = (i) => cols[((i % n) + n) % n], gap = (i) => col(i).u + pitch / 2;
  const at = (i, k) => col(i).holes.find((h) => Math.abs(h.y - Y(k) - 1.3) < 1);
  for (const [t, i, k0, k1, x] of G) {
    const c = col(i);
    if (t === 'bay') bay(C, B, F, c.u, 2.9, Y(k0) + 0.6, Y(k1) + (x.up || 0.2), { d: 1.3, crown: 'shed', short: true, ...o.bay, ...x });
    else if (t === 'stack') stack(C, B, F, gap(i), Y(k0), x.top ?? Y(k1), { w: 3.6, d: 2.0, ...o.stack, ...x });
    else if (t === 'turret') wallTurret(C, B, F, gap(i), Y(k0), Y(k1), 2.1, { out: 1.0, corbelH: 4, roofH: 8, t: { ...o.turret, ...x } });
    else if (t === 'lean') leanTo(C, B, F, gap(i), 4.6, Y(k0) + 0.5, 4.2, 2.2, { timber: true, rh: 1.8, ...x });
    else if (t === 'butt') {
      F.at(g, gap(i), Y(k0), 0);
      const T = K.buttress(g, { w: 1.8, d: 2.4, h: (k1 - k0) * 6, kind: o.butt, wall: o.bay.wall, trim: B.st.trim, stages: 3, top: x.pin ? 'flat' : 'slope' });
      g.mat(B.st.trim); K.corbelFoot(g, 1.8, 2.4, 3, { back: -0.5 });
      if (x.pin) L.pin(C, 0, T.y, T.z, x.pin, 'crocketed', { w: 1.2 });
      g.pop(); F.take(gap(i) - 1.2, Y(k0) - 3, gap(i) + 1.2, Y(k1)); W.occlude(F, gap(i) - 1, Y(k0), gap(i) + 1, Y(k1), 3, 0.8);
    } else if (t === 'banner') { F.at(g, gap(i), Y(k1), 0); C.addBanner(0, -0.5, 0.9, 3.6, (k1 - k0) * 6 - 1, x.h); g.pop(); F.take(gap(i) - 2, Y(k0), gap(i) + 2, Y(k1)); }
    else if (t === 'pair') for (let k = k0; k < k1; k++) { const h = at(i, k); if (h) companions(C, B, F, h, x.side ?? 0, { name: o.small, s: 1.25, gap: 0.8, lift: 0.5 }); }
    else if (t === 'couple') for (let k = k0; k < k1; k++) { const a = at(i, k), b = at(i + 1, k); if (a && b && b.x > a.x) couple(C, B, F, a, b, { name: o.small, panel: o.bay.wall }); }
    else if (t === 'head') for (let k = k0; k < k1; k++) {
      const h = at(i, k); if (!h) continue;
      F.at(g, h.x, h.y + h.op.h + 0.5, 0); g.mat(B.st.trim);
      const w = h.op.w / 2 + 0.7;
      if (o.gablet) { g.sweep([[-w, -1.2], [0, 1.3], [w, -1.2]], [[-0.15, -0.4], [-0.15, 0.4], [0.1, 0.45], [0.3, -0.4]]); if (g.lod < 2) g.cone(0, 1.3, 0.2, 0.2, 0.8, 5); }
      else { g.slab([[-w, 0], [w, 0], [0, 1.3]], -0.4, 0.35); g.box(-w - 0.15, -0.2, -0.4, w + 0.15, 0.05, 0.45, 'z'); }
      g.pop();
    }
    else if (t === 'ivy') ivyMass(C, F, c.u - 6, 16, Y(k0), (k1 - k0) * 6);
  }
  for (const k of o.courses) brokenCourse(C, B, F, Y(k) - 0.2, F.uoff, { kind: o.course, k: 0.7 });
}

export function gryffindorStage(C, B, F) {
  const cols = grid(F, 112, 154); if (cols.length !== 9) return false;
  // columns 0, 1, 2 and 8 face the castle_gryffindor view
  dress(C, B, F, cols, 112, [
    ['bay', 0, 3, 7, { crown: 'crow', up: 0.3, closed: true, reach: 0.5, wall: 'baronial', pitch: 0.6 }],
    ['pair', 0, 0, 2, { side: 0 }],
    ['stack', 0, 0, 10, { top: 173, up: 13, wall: 'rubble', knee: 0.45 }],
    ['couple', 1, 1, 3, {}],
    ['head', 1, 4, 7, {}],
    ['bay', 2, 4, 6, { crown: 'battle', wall: 'rubble', d: 1.5, up: -0.4 }],
    ['turret', 8, 2, 5, { crown: 'pepper', mat: 'lead', wall: 'sand' }],
    ['pair', 8, 0, 1, { side: -1 }], ['pair', 8, 5, 7, { side: -1 }],
    ['banner', 7, 3, 6, { h: 0 }],
    ['lean', 7, 1, 2, { roof: 'shingle' }],
    ['stack', 2, 2, 10, { top: 173, up: 10, kind: 'cluster', wall: 'sand' }],
    ['bay', 3, 0, 3, { crown: 'shed', wall: 'rubble' }],
    ['pair', 3, 4, 7, { side: 1 }],
    ['turret', 3, 3, 6, { kind: 'bell', mat: 'slate_warm', wall: 'baronial' }],
    ['head', 4, 0, 3, {}],
    ['bay', 4, 4, 7, { crown: 'crow', up: 0.4, closed: true, reach: 0.5, wall: 'sand', pitch: 0.6, chimney: true }],
    ['stack', 4, 1, 10, { top: 173, up: 12, wall: 'towerhouse' }],
    ['couple', 5, 2, 5, {}],
    ['pair', 5, 5, 7, { side: -1 }],
    ['bay', 6, 0, 2, { crown: 'shed', wall: 'baronial' }],
    ['turret', 6, 3, 6, { crown: 'hoard', mat: 'shingle' }],
    ['bay', 7, 1, 4, { crown: 'battle', wall: 'rubble' }],
    ['head', 7, 5, 7, {}],
    ['ivy', 1, -1, 2, {}], ['ivy', 5, -1, 2, {}],
  ], { bay: { wall: 'rubble', arch: 'flat' }, stack: { kind: 'stack' }, turret: { kind: 'bell', mat: 'slate_warm' }, small: 'xwin_f', courses: [2, 4, 6], course: 'roll', butt: 'stepped' });
  return true;
}

export function ravenclawStage(C, B, F) {
  const cols = grid(F, 130, 166); if (cols.length !== 9) return false;
  // columns 4, 5, 6 face the castle_ravenclaw view
  dress(C, B, F, cols, 130, [
    ['bay', 5, 1, 4, { crown: 'shed', tall: true, wall: 'decorated' }],
    ['head', 5, 4, 5, {}],
    ['butt', 5, 0, 4, { pin: 6 }],
    ['couple', 6, 0, 2, {}],
    ['bay', 6, 3, 6, { crown: 'gable', up: 0.3, closed: true, reach: 0.5, wall: 'earlyEnglish', pitch: 0.7, roof: 'copper' }],
    ['turret', 6, 2, 4, { kind: 'bell', mat: 'copper' }],
    ['pair', 4, 0, 3, { side: -1 }],
    ['banner', 4, 3, 6, { h: 2 }],
    ['bay', 4, 3, 5, { crown: 'shed', wall: 'granite' }],
    ['butt', 3, 0, 3, { pin: 5 }],
    ['bay', 3, 0, 3, { crown: 'shed', tall: true, wall: 'decorated' }],
    ['pair', 3, 4, 6, { side: 0 }],
    ['turret', 2, 2, 4, { crown: 'pepper', mat: 'lead' }],
    ['couple', 1, 3, 5, {}],
    ['bay', 2, 0, 2, { crown: 'shed', up: 0.3, closed: true, reach: 0.5, wall: 'earlyEnglish', pitch: 0.7, roof: 'copper' }],
    ['head', 1, 0, 2, {}],
    ['butt', 0, 0, 4, { pin: 6 }],
    ['bay', 0, 2, 5, { crown: 'shed', tall: true, wall: 'decorated' }],
    ['banner', 8, 2, 5, { h: 2 }],
    ['pair', 8, 0, 2, { side: -1 }],
    ['bay', 8, 3, 5, { crown: 'battle', wall: 'granite' }],
    ['turret', 7, 1, 4, { kind: 'ogee', mat: 'copper' }],
    ['head', 7, 3, 5, {}],
  ], { bay: { wall: 'decorated', arch: 'gothic' }, stack: {}, turret: { sides: 8, mat: 'copper' }, small: 'xwin', courses: [1, 3, 5], course: 'string', butt: 'gabled', gablet: true });
  return true;
}

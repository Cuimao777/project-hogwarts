// Furniture, lighting and enchantments of the library.
import { candle, candles, candelabra, CANDLE } from '../../lib.js';
import { TAU, PI, lerp, curve, OAK, OAK2, GILT, BRASS, AMBER, LAMPC, MOON, fy, fz, annulus, bookPile, press, fbox } from './common.js';
import { X0, X1, Z0, Z1, G, WINS, ST } from './layout.js';
import { ceilAt } from './ceiling.js';
import { grandChandelier, flyingBook, driftBook, armillary, hoop } from './fittings.js';
import { readingTable, librarianDesk, floorCandles, eagleLectern, turningPage, displayCase, tintBook, LEATHERS } from './furniture.js';

export const DESK_YAW = -PI / 2; // public front faces west, toward the main entrance

export function furnish(R) {
  const r = R.sub('furnish');
  librarianDesk(R, 0, 0, DESK_YAW);

  // reading tables, running north-south toward the windows
  const T = [[-14.3, 5.1, 5.7], [-10.16, 4.75, 4.75], [-6.0, 5.1, 5.7], [6.3, 5.0, 5.7], [10.3, 5.0, 5.7], [14.6, 5.0, 5.7]];
  T.forEach(([x, z, L], i) => readingTable(R, x, z, PI / 2, L, { id: i, lights: 2, i: 6.5, r: 5 }));

  orrery(R, 1.2, 6.6);

  // globes and lecterns
  R.prop('library_globe', -20.6, 0, 8.8, 0.5);
  R.prop('library_cglobe', 18.6, 0, 3.2, 2.0);
  R.prop('library_globe', -3.0, 0, 7.6, 1.0, { s: 0.9 });
  // low dwarf presses edging the nave, with globes between
  dwarfPress(R, 8.3, -2.45, 2.6, 0);
  dwarfPress(R, 12.9, -2.45, 2.6, 1);
  R.prop('library_globe', 10.6, 0, -2.45, 2.4, { s: 0.85 });
  R.at(18.4, 0, 6.4, -PI / 2, () => { R.post(0, 0, 0.35, 1.2); R.geo((g) => eagleLectern(g)); turningPage(R, 0, 1.14 + 0.075, 0.03, 0); });
  R.at(-15.6, 0, -6.3, PI + 0.3, () => { R.post(0, 0, 0.35, 1.2); R.geo((g) => eagleLectern(g)); turningPage(R, 0, 1.14 + 0.075, 0.03, 0, { ph: 2.2 }); });

  // reading nooks
  nook(R, 17.6, -6.9, 0.15, 0);
  nook(R, -17.9, 6.0, PI * 0.75, 1);

  // dwarf bookcase tucked beneath the upper flight
  R.at(-17.6, 0, ST.z, 0, () => {
    R.geo((g, rnd) => {
      for (const s of [0, PI]) g.in(0, 0, 0, s, () => press(g, -1.3, 1.3, 0, 1.5, rnd, { d: 0.4, nb: 2, crown: false, near: 2, pil: false }));
      g.m(OAK2); g.bmm(-1.36, 1.5, -0.46, 1.36, 1.56, 0.46, 0.015);
      for (const s of [-1, 1]) { g.m(OAK); g.bmm(s * 1.3 - 0.04, 0, -0.42, s * 1.3 + 0.04, 1.5, 0.42, 0.01, { skip: 'y' }); }
      bookPile(g, -0.7, 1.56, 0, 4, rnd); bookPile(g, 0.5, 1.56, 0.1, 3, rnd);
    });
  });

  // trolleys, steps, piles
  R.prop('library_trolley', 4.0, 0, -6.4, PI / 2 + 0.1);
  R.prop('library_trolley', 3.9, 0, 2.6, 0.5);
  R.prop('library_steps', 9.6, 0, -8.3, -PI / 2);
  R.prop('library_steps', -20.9, 0, -6.2, PI / 2);
  R.prop('library_steps', 12.3, 0, -5.6, -PI / 2);
  const piles = [[-4.55, -4.9], [3.4, -9.3], [6.05, -5.0], [8.7, -9.3], [11.35, -4.9], [14.05, -5.4], [-21.1, -8.6], [-21.1, 4.0], [21.0, 8.9], [-1.6, 9.2], [4.6, 9.2], [-9.4, 9.2], [20.9, -4.6]];
  piles.forEach(([x, z], i) => {
    const dz = z < 0 ? 1 : -1;
    R.prop(i % 3 ? 'library_pile2' : 'library_pile', x, 0, z, r() * 6);
    R.shadow(x, z, 0.35, 0.35, 0.35);
    if (i % 2 === 0) R.prop('library_pile', x + 0.04, 0, z + dz * 0.42, r() * 6);
    R.movable(i % 2 ? 'library_folio' : 'tome', x + 0.05, 0, z + dz * (i % 2 ? 0.45 : 0.85), r() * 6, { tint: tintBook(r) });
  });
  // loose books left on window seats
  WINS.forEach((x, i) => R.movable(i % 2 ? 'book' : 'library_vol', x + 0.5, 0.535, Z1 - 0.36, r() * 3, { tint: tintBook(r) }));

  floorCandles(R, -10.75, -8.9, { light: false });
  floorCandles(R, -6.05, -8.6, { light: 7, r: 6.5 });
  floorCandles(R, 20.9, -5.6, { light: 7, r: 6.5 });

  // gallery dressing
  R.prop('library_cglobe', -20.9, G, -9.1, 1, { s: 0.85 });
  R.prop('library_pile2', 14.3, G, -9.35, 1);
  R.prop('library_pile', -11.5, G, -9.4, 2);
  R.movable('library_folio', 3.5, G, -9.35, 0.4, { tint: [0.35, 0.1, 0.05] });
  R.movable('tome', -21.1, G, 5.5, 1.4, { tint: [0.1, 0.15, 0.3] });

  for (const [x, z, yaw] of [[-3.97, -7.5, PI / 2], [6.6, -8.0, -PI / 2], [9.3, -5.6, PI / 2], [11.9, -8.4, -PI / 2], [-12.0, -8.8, PI], [-20.6, 5.0, -PI / 2], [17, 8.0, 0], [-8.2, 0.5, 0.5], [16, -2.6, PI], [-17.2, -8.2, PI / 2]]) R.spawn(x, z, yaw);
}

function dwarfPress(R, x, z, L, i) {
  R.at(x, 0, z, 0, () => {
    const h = 0.95, hl = L / 2;
    R.solid(0, 0, L, 0.7, h);
    R.geo((g, rnd) => {
      for (const s of [0, PI]) g.in(0, 0, 0, s, () => press(g, -hl + 0.05, hl - 0.05, 0, h - 0.05, rnd, { d: 0.32, nb: 2, crown: false, base: 0.12, near: 2, pil: false }));
      g.m(OAK2); g.bmm(-hl - 0.04, h - 0.05, -0.38, hl + 0.04, h, 0.38, 0.015);
      g.m(OAK); for (const s of [-1, 1]) { g.bmm(s * (hl - 0.03) - 0.04, 0, -0.35, s * (hl - 0.03) + 0.04, h - 0.05, 0.35, 0.01, { skip: 'y' }); g.in(s * (hl + 0.01), 0, 0, (s * PI) / 2, () => { g.m(OAK2); fbox(g, -0.25, 0.15, 0, 0.25, h - 0.15, 0.015, 0.01); }); g.m(OAK); }
      bookPile(g, -0.8, h, 0.05, 3 + i, rnd);
    });
    R.prop('library_lamp', 0.1, h, -0.12, 0);
    R.glow(0.1, h + 0.01, 0.1, 0.5, [0, 1, 0], LAMPC, 0.1);
    R.light(0.1, h + 1.0, 0.3, { i: 4, r: 4.5, color: LAMPC, flicker: 0.01, size: 0.4, vol: 0.05 });
    R.prop('library_open', 0.75, h, 0.05, 0.15);
    R.movable('library_folio', -0.35, h, 0.05, 1.3 + i, { tint: i ? [0.1, 0.2, 0.12] : [0.35, 0.08, 0.05] });
    if (i) candle(R, 1.12, h, -0.2); else R.prop('library_scrolls', 1.12, h, -0.1, 0.3, { s: 0.8 });
  });
}

function nook(R, x, z, yaw, i) {
  R.at(x, 0, z, yaw, () => {
    R.rug(0, 0, 2.8, 3.8, PI / 2, i ? [0.7, 0.75, 0.8] : [0.9, 0.85, 0.8]);
    R.prop('library_club', -1.15, 0, -0.2, PI / 2 - 0.45, { tint: LEATHERS[i ? 1 : 0] });
    R.prop('library_club', 1.15, 0, -0.2, -PI / 2 + 0.45, { tint: LEATHERS[i ? 1 : 0] });
    R.prop('table_round', 0, 0, 0.1, 0, { s: [0.8, 0.8, 0.8] });
    candles(R, 0.1, 0.608, 0.0, { light: 6, r: 6, yaw: i });
    R.movable('library_vol', -0.18, 0.608, 0.2, 0.7, { tint: [0.12, 0.2, 0.12] });
    R.prop('library_pile2', 0.25, 0.018, -1.0, 0.5);
    R.movable('book', -0.3, 0.018, -0.9, 2, { tint: [0.4, 0.1, 0.06] });
  });
}

function orrery(R, x, z) {
  const y = 2.45, r = 1.1;
  R.post(x, z, 1.15, 1.2, { walk: false });
  R.post(x, z, 0.6, 3.4);
  R.geo((g) => g.in(x, 0, z, 0, () => {
    g.m('marble_green'); g.lathe([[1.3, 0], [1.3, 0.12], [1.25, 0.16], [1.05, 0.16], [1.05, 0.3], [1.0, 0.34], [0, 0.34]], { seg: 8, phase: PI / 8, flat: true });
    g.m(OAK); g.lathe([[0.5, 0.34], [0.5, 0.45], [0.36, 0.55], [0.22, 0.7], [0.3, 0.85], [0.16, 1.05], [0.14, 1.2], [0, 1.22]], { seg: 16 });
    g.m(BRASS);
    for (let i = 0; i < 4; i++) g.in(0, 0, 0, (i * PI) / 2 + PI / 4, () => g.tube(curve(12, (t) => [lerp(0.15, r * 1.13, Math.sin(t * PI / 2)), lerp(0.95, y, Math.pow(t, 1.5)), 0]), 0.03, { seg: 6 }));
    g.in(0, y, 0, 0, () => { hoop(g, r * 1.2, 0.06, 0.14, 64); g.m(GILT); for (let i = 0; i < 24; i++) g.in(0, 0.032, 0, (i / 24) * TAU, () => fy(g, r * 1.08, -0.008, r * 1.18, 0.008, 0)); });
    g.m(BRASS); g.in(0, y, 0, [PI / 2, 0.5, 0], () => hoop(g, r * 1.1, 0.05, 0.05, 64));
  }));
  const st = armillary(R, x, y, z, r * 0.92);
  const wp = R.toWorld(x, y, z);
  R.use(x, 1.4, z - 1.1, '转动浑天仪 Spin the orrery', () => { st.boost = 1; R.W.ctx?.events.emit('audio:play', { name: 'magic_chime', position: wp, volume: 0.5 }); }, { id: 'orrery', r: 1.4, state: st });
  R.light(x, y, z, { i: 9, r: 7, color: [1, 0.68, 0.36], mode: 'always', flicker: 0.03, size: 0.4, vol: 0.1 });
  R.sprite('sparkle', x, y, z, 1.3, 1.3, { i: 0.5, color: [1, 0.8, 0.5], always: true });
}

export function lightsAndMagic(R) {
  const top = (x, z) => ceilAt(x, z) - 0.2;
  // one great corona over the desk; lesser ones hang in pairs off the axis so the vista to the clock stays open
  grandChandelier(R, 1.53, 7.5, 0, top(1.53, 0) - 1.2, { r: 1.7, tiers: 3, i: 75, range: 13, vol: 0.1 });
  // lesser coronas: only a staggered few carry real light, so the hall falls into pools
  for (const x of [-6.27, 9.32]) for (const s of [-1, 1]) {
    const z = s * 4.08, lit = (x < 0) === (s > 0);
    grandChandelier(R, x, 6.9, z, top(x, z), { r: 0.95, tiers: 2, i: lit ? 16 : 7, range: lit ? 11 : 7 });
  }
  grandChandelier(R, -14.05, 6.9, 4.08, top(-14.05, 4.08), { r: 0.95, tiers: 2, i: 14, range: 11 });
  grandChandelier(R, 17.7, 6.9, -4.08, top(17.7, -4.08), { r: 0.95, tiers: 2, i: 9, range: 9 });

  R.windows.forEach((w, i) => {
    R.light(w.x + w.nx * 2.5, 5.0, w.z + w.nz * 2.5, { mode: 'day', i: 45, r: 14, size: 2.5, flicker: 0, vol: 0.3 });
    if (w.nz < -0.7 && i % 2 === 0) R.light(w.x + w.nx * 1.0, 6.5, w.z + w.nz * 1.0, { mode: 'night', i: 22, r: 12, color: MOON, size: 1.5, flicker: 0, vol: 0.3, dir: [w.nx, -0.9, w.nz], angle: 40 });
  });
  // accent on the great clock
  R.light(-16.5, 8.6, 0, { i: 28, r: 10, color: [1, 0.75, 0.5], flicker: 0.02, size: 1, dir: [-1, -0.1, 0], angle: 38, vol: 0.05 });
  R.light(-20.2, 3.3, 5.0, { i: 6, r: 5.5, color: AMBER, flicker: 0.05, vol: 0.05 });

  // drifting books
  const loop = (cx, cy, cz, ax, az, ay, sp, ph) => (t) => { const u = t * sp + ph; return [cx + Math.sin(u) * ax, cy + Math.sin(u * 2 + ph) * ay + Math.sin(t * 1.3 + ph) * 0.08, cz + Math.sin(u * 2) * az]; };
  const ring = (cx, cy, cz, rx, rz, ay, sp, ph) => (t) => { const u = t * sp + ph; return [cx + Math.cos(u) * rx, cy + Math.sin(u * 3 + ph) * ay, cz + Math.sin(u) * rz]; };
  flyingBook(R, [0.5, 4.2, 0], ring(0.5, 4.0, 0, 4.2, 3.0, 0.5, 0.22, 0), { ci: 0, ph: 0 });
  flyingBook(R, [0.5, 4.2, 0], ring(0.5, 4.7, 0, 3.4, 2.6, 0.4, 0.22, 2.4), { ci: 1, ph: 1.3 });
  flyingBook(R, [0.5, 4.2, 0], ring(0.5, 3.6, 0, 4.8, 3.3, 0.3, 0.22, 4.1), { ci: 2, ph: 2.1, s: 1.0 });
  flyingBook(R, [9, 4.3, -0.5], loop(9, 4.3, -0.5, 4.5, 1.8, 0.6, 0.15, 1), { ci: 3, ph: 0.7, bank: 0.1 });
  flyingBook(R, [-9, 4.4, 0.6], loop(-9, 4.4, 0.6, 4.5, 1.8, 0.7, -0.15, 2), { ci: 4, ph: 2.9, bank: 0.1 });
  driftBook(R, -4.5, 3.3, -2.6, { ci: 0, ph: 0 });
  driftBook(R, 4.6, 3.5, -2.8, { ci: 1, ph: 2 });
  driftBook(R, 10.5, 3.4, -3.2, { ci: 2, ph: 4 });
  driftBook(R, 2.5, 7.6, -6.0, { ci: 4, ph: 1, amp: [2, 0.3, 0.4] });

  for (const x of WINS) R.emit(x, 3.5, 6.5, { rate: 3, box: [1.5, 2.5, 2.5], velocity: [0.02, -0.01, -0.03], speed: 0.05, life: 7, size: 0.018, sizeEnd: 0.018, color: [1, 0.85, 0.6], intensity: 0.8, alpha: 0.5, alphaEnd: 0, fadeIn: 1.5, drag: 0.2, turbulence: 0.05, shape: 'glow' });
}

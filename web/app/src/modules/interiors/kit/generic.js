// Baseline furnishing for filler rooms.
import { TAU, clamp } from '../core/geo.js';
import { CLOTH_COLS, BOOK_COLS } from './props.js';
import { candles, clutter, diningSet, curtains, cobwebs, cauldron, hanging } from './fixtures.js';
import { PI, againstWall, wallProp, put, scatter, group, hearth, deskSet, palette, wallsBy } from './furnish.js';

export function genericDress(R) {
  if (R.S.outdoor || R.area < 10) return;
  const f = KINDS[R.kind] || KINDS.study;
  f(R, palette(R));
}

function classroom(R, P) {
  const long = R.w >= R.dp, L = long ? R.w : R.dp, D = long ? R.dp : R.w;
  const door = R.doors[0];
  // teach from the end farther from the door
  let s = R.rng.sign(); if (door) { const u = long ? door.x - R.cx : door.z - R.cz; if (Math.abs(u) > 1) s = -Math.sign(u); }
  const yaw = long ? (s > 0 ? PI / 2 : -PI / 2) : s > 0 ? 0 : PI; // +Z of frame points at the board
  R.at(R.cx, 0, R.cz, yaw, () => {
    const front = L / 2;
    put(R, 'blackboard', 0, front - 0.6, PI, { max: 2 });
    deskSet(R, 0, front - 2.6, 0, { seatOpts: { teacher: true }, tint: P.a, max: 2.5 });
    R.seat(1.4, front - 2.4, PI, 'stand', { teacher: true });
    const cols = clamp(Math.floor((D - 2) / 2.4), 1, 5), rows = clamp(Math.floor((L - 5.5) / 1.9), 1, 6);
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const x = (j - (cols - 1) / 2) * 2.4 + (cols % 2 ? 0 : Math.sign(j - (cols - 1) / 2) * 0.3), z = front - 5 - i * 1.9;
      if (!R.fits(x, z - 0.2, 1.6, 1.3, 0, { clear: 0.55, gap: 0 })) continue;
      R.prop('desk', x, 0, z, 0);
      for (const k of [-0.38, 0.38]) { R.prop('stool', x + k, 0, z - 0.5, 0); if (R.rng() < 0.4) R.prop(R.rng.pick(['book', 'papers', 'book_open']), x + k, 0.79, z + 0.05, R.rng(), { tint: R.rng.pick(BOOK_COLS) }); }
    }
  });
  for (let i = 0; i < 3; i++) wallProp(R, R.rng.pick(['bookcase', 'bookcase_b', 'cabinet', 'bookcase_low']));
  scatter(R, ['globe', 'easel', 'plant'], 2);
}

function study(R, P) {
  const h = hearth(R, { then: () => { R.rug(0, 2.4, 3, 2.4, 0, P.rug); R.prop('armchair', -1.1, 0, 2.3, PI - 0.6, { tint: P.a }); R.prop('armchair', 1.1, 0, 2.3, PI + 0.6, { tint: P.a }); } });
  deskSet(R, R.cx, R.cz, R.rng.int(0, 3) * PI / 2, { tint: P.b, max: 6 });
  const n = clamp(Math.round(R.area / 25), 2, 8);
  for (let i = 0; i < n; i++) wallProp(R, R.rng.pick(['bookcase', 'bookcase_b', 'bookcase', 'cabinet']));
  if (R.area > 120) group(R, R.cx + 3, R.cz + 2, 2.4, 2.8, R.rng() * 3, () => { diningSet(R, 0, 0, 0); candles(R, 0, 0.78, 0); }, { max: 6 });
  scatter(R, ['globe', 'plant', 'lectern'], 2);
  if (!h) R.rug(R.cx, R.cz, 3, 4, 0, P.rug);
  for (const w of R.windows) curtains(R, w, { tint: P.a });
}

function quarters(R, P) {
  wallProp(R, R.area > 80 ? 'bed_four' : 'bed', { tint: P.a, center: true });
  hearth(R, { then: () => { R.rug(0, 2.2, 2.6, 2, 0, P.rug); R.prop('armchair', 0.9, 0, 2.2, PI + 0.7, { tint: P.b }); } });
  wallProp(R, 'wardrobe'); wallProp(R, 'dresser', { then: () => { candles(R, -0.4, 0.95, 0.3); R.breakable('vase', 0.4, 0.95, 0.3, 0, { s: 0.8, tint: [0.4, 0.5, 0.8] }); } });
  wallProp(R, 'chest'); wallProp(R, 'bookcase');
  group(R, R.cx, R.cz, 2.4, 2.4, R.rng() * 3, () => { R.prop('table_round', 0, 0, 0); clutter(R, 0, 0.76, 0, 0.5, 0.5, 'tea', 4); R.prop('chair', 0, 0, 0.9, PI); R.prop('chair', 0.9, 0, 0, -PI / 2); });
  scatter(R, ['plant', 'coat_rack'], 2);
  for (const w of R.windows) curtains(R, w, { tint: P.a });
}

function store(R) {
  const n = clamp(Math.round(R.area / 18), 2, 10);
  for (let i = 0; i < n; i++) wallProp(R, R.rng.pick(['shelf', 'shelf', 'jarshelf', 'workbench', 'chest']));
  for (let i = 0; i < n; i++) againstWall(R, 1.8, 1, () => { const k = R.rng(); if (k < 0.4) { R.prop('barrel', -0.4, 0, 0.45, R.rng() * 3); R.prop('barrel', 0.4, 0, 0.5, R.rng() * 3); } else if (k < 0.75) { R.prop('crate', -0.4, 0, 0.5, 0.1); R.prop('crate', -0.35, 0.8, 0.5, 0.5, { s: 0.7, solid: false }); R.prop('crate', 0.5, 0, 0.5, -0.2, { s: 0.8 }); } else { R.prop('sack', -0.4, 0, 0.4); R.prop('sack', 0.2, 0, 0.5, 1); R.prop('basket', 0.7, 0, 0.4); } }, { h: 1.5 });
  scatter(R, ['crate', 'barrel', 'broom', 'bucket'], 3);
}

function disused(R) {
  scatter(R, ['covered', 'covered', 'crate', 'rubble', 'chest'], clamp(Math.round(R.area / 30), 2, 8));
  for (let i = 0; i < 3; i++) wallProp(R, R.rng.pick(['cabinet', 'wardrobe', 'bookcase_low', 'dresser']));
  scatter(R, ['chair', 'papers', 'books'], 4);
  cobwebs(R, 4, 1.2);
}

function gallery(R, P) {
  const long = R.w >= R.dp;
  R.rug(R.cx, R.cz, long ? R.w * 0.7 : 2.4, long ? 2.4 : R.dp * 0.7, 0, P.rug);
  for (let i = 0; i < 6; i++) againstWall(R, 0.8, 0.8, () => { R.prop('plinth', 0, 0, 0.5); if (R.rng() < 0.5) R.prop('bust', 0, 1.1, 0.5); else R.breakable('vase', 0, 1.1, 0.5, 0, { tint: P.a.map((v) => v + 0.3) }); });
  for (let i = 0; i < 3; i++) wallProp(R, 'bench');
  scatter(R, 'plant', 2);
}

function corridor(R) {
  const L = Math.max(R.w, R.dp);
  if (Math.min(R.w, R.dp) < 3.8) return;
  for (let i = 0; i < L / 14; i++) {
    const k = R.rng();
    if (k < 0.35) wallProp(R, 'bench');
    else if (k < 0.6) againstWall(R, 0.8, 0.7, () => { R.prop('plinth', 0, 0, 0.4); R.prop('bust', 0, 1.1, 0.4); });
    else if (k < 0.8) againstWall(R, 0.6, 0.6, () => R.breakable('urn', 0, 0, 0.35, 0, { s: 1.4 }), { h: 1 });
    else if (!R.slots.length) againstWall(R, 1.8, 0.01, () => hanging(R, 0, 1.2, 0, 0, 1.6, 2.2), { h: 3.6 });
  }
}

function landing(R, P) {
  if (R.area < 40) return;
  wallProp(R, 'bench'); if (R.rng() < 0.6) wallProp(R, R.rng.pick(['chest', 'bookcase_low', 'dresser']));
  scatter(R, ['plant', 'barrel', 'urn'], 1);
  if (R.kind === 'tower_room') { group(R, R.cx, R.cz, 2.4, 2.4, R.rng() * 3, () => { R.prop('table_round', 0, 0, 0); candles(R, 0, 0.76, 0); clutter(R, 0.1, 0.76, 0.1, 0.5, 0.5); R.prop('armchair', 0, 0, 1.0, PI, { tint: P.a }); }); wallProp(R, 'bookcase'); }
}

function cellar(R) {
  store(R);
  for (let i = 0; i < 4; i++) group(R, R.cx + R.rng.range(-5, 5), R.cz + R.rng.range(-5, 5), 2, 1.2, 0, () => { for (const x of [-0.6, 0.1, 0.8]) R.prop('barrel', x - 0.1, 0, 0, x); });
}

const KINDS = { classroom, study, office: study, staff: study, library: study, quarters, store, disused, attic: disused, secret: disused, gallery, antechamber: gallery, corridor, landing, tower_room: landing, cellar, hall: cellar, kitchen: store, hospital: quarters, bathroom: gallery, belfry: disused, owlery: landing };
void wallsBy; void cauldron; void CLOTH_COLS; void TAU;

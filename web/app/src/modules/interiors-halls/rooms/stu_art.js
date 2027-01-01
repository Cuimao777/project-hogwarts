// Generated ink artwork and the close-up surface shader for the hero desk.
import { rng, noise2 } from '../kit.js';
import { COMMON_WGSL } from '../shader.js';
import { startPaint, takePaint } from '../paintjobs.js';
import { budgetFor } from '../texstore.js';
import { Pen, flow, word, measure, smoothPath } from './stu_hand.js';

const S = 2048, TAU = Math.PI * 2;
// Atlas layout (uv rects u0,v0,u1,v1; v down as in canvas)
export const ATLAS = {
  hero: { layer: 0, r: [0, 0, 0.75, 1] },
  note: { layer: 0, r: [0.75, 0, 1, 0.36] },
  note2: { layer: 0, r: [0.75, 0.36, 1, 0.7] },
  spread: { layer: 1, r: [0, 0, 1, 0.62] },
  letter: { layer: 1, r: [0, 0.62, 0.3, 1] },
  draft: { layer: 1, r: [0.68, 0.62, 1, 1] },
};

const ESSAY = `n the Properties of Moonstone and its Use in Calming Draughts. | ` +
  `Of all the stones gathered beneath a winter sky none holds the cold light so faithfully as moonstone. The old herbals of the north country tell us that it must be lifted from the stream bed at the full of the moon, dried for three nights upon linen, and ground in a mortar of plain agate, never of brass, lest the powder take on a bitter and quarrelsome temper. | ` +
  `Master Aldous, in his seventh commentary, insists that the powdered stone be added against the turning of the sun, seven measures to one of hellebore syrup. I have compared his tables with those kept in the east tower and find that they differ chiefly in the hour appointed for the stirring. Where Aldous writes midnight, the tower ledger plainly reads the third hour before dawn, and a later hand has set beside it the figure of a waning crescent. | ` +
  `It seems to me therefore that the virtue lies less in the weight of the powder than in the patience of the brewer. A draught hurried over a fierce flame clouds like milk and brings uneasy dreams, while one kept barely trembling for the space of an hour clears to the colour of rain water and gives off a faint silver vapour. | ` +
  `Observe also the influence of weather. During the long storm of last December every cauldron in the lower rooms simmered unevenly, and the snow lay so thick against the high windows that we worked by candle from breakfast until supper. Those who shielded their flames with a screen of pierced copper obtained by far the steadiest results, which persuades me that moving air disturbs the virtue of the stone as surely as excess of heat. | I propose in the coming term to repeat the trial with three grades of powder, keeping one vessel in darkness and another beneath the open sky, and to set down each evening the colour, the scent and the`;

const NOTES = `The phases of the lesser planets govern the hour of cutting. Roots taken in autumn keep their strength through two winters if hung in a dry and shadowed loft. Leaves of the silver fern curl toward running water and so betray hidden springs beneath the moor. | Whoever would read the old star tables must first correct for the wandering of the pole star, which the founders reckoned at one part in ninety for each generation of scholars.`;
const LETTER = `Dearest Margaret, | The snow has not ceased since Tuesday and the owls refuse to fly beyond the lake. I write by the fire in the little study under the library, where the cat has claimed my best cushion and will not be moved. Tell mother that my essay is nearly finished and that I have kept the green scarf close. | With love`;
const DRAFT = `seven measures of moonstone | three of hellebore, or four if dried | stir widdershins until silver | query the hour in the tower ledger | return Aldous before Friday | ask whether frost alters the temper of agate`;

// ------------------------------------------------------------------ drawing helpers
function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
function hand(pen, R, pts, k = 0.7, j = 1.5) { // slightly unsteady ruled/curved line
  const out = []; for (let i = 0; i < pts.length; i += 2) out.push(pts[i] + (R() - 0.5) * j, pts[i + 1] + (R() - 0.5) * j);
  pen.stroke(smoothPath(out, 6), k);
}
function ring(pen, R, x, y, r, k = 0.6, a0 = 0, a1 = TAU, ry = r) {
  const n = Math.max(16, Math.round(r / 4)), p = [], ph = R() * 6;
  for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n, rr = 1 + 0.006 * Math.sin(a * 3 + ph); p.push(x + Math.cos(a) * r * rr, y + Math.sin(a) * ry * rr); }
  pen.stroke(p, k, a1 - a0 < 6);
}
function line(pen, R, x0, y0, x1, y1, k = 0.6) { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 30)), p = []; for (let i = 0; i <= n; i++) p.push(x0 + ((x1 - x0) * i) / n + (R() - 0.5), y0 + ((y1 - y0) * i) / n + (R() - 0.5)); pen.stroke(p, k); }
function starP(g, x, y, r, n = 5, k = 0.4, rot = -Math.PI / 2) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, rr = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }
function text(pen, R, s, x, y, xh, o) { for (const w of s.split(' ')) { x = word(pen, R, w, x, y, xh, o) + xh * 0.9; } return x; }
function ctext(pen, R, s, x, y, xh, o) { const w = s.split(' ').reduce((a, q) => a + measure(q, xh) + xh * 0.9, 0); return text(pen, R, s, x - w / 2, y, xh, o); }
function blot(g, R, x, y, r, col) {
  g.fillStyle = col; g.beginPath();
  const n = 18, ph = R() * 9;
  for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, rr = r * (1 + 0.18 * noise2(Math.cos(a) * 1.5 + ph, Math.sin(a) * 1.5, 3) + (R() < 0.12 ? 0.35 : 0)); g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.fill();
  for (let i = 0; i < 9; i++) { const a = R() * TAU, d = r * (1.3 + R() * 2.2); circ(g, x + Math.cos(a) * d, y + Math.sin(a) * d, r * (0.05 + R() * 0.16)); g.fill(); }
}
function leaf(pen, R, x, y, len, a, k = 0.6) {
  const c = Math.cos(a), s = Math.sin(a), P = (u, v) => [x + c * u * len - s * v * len, y + s * u * len + c * v * len];
  hand(pen, R, [...P(0, 0), ...P(0.3, 0.2), ...P(0.7, 0.16), ...P(1, 0)], k, 0.5);
  hand(pen, R, [...P(0, 0), ...P(0.3, -0.2), ...P(0.7, -0.16), ...P(1, 0)], k, 0.5);
  hand(pen, R, [...P(0, 0), ...P(0.5, 0.02), ...P(0.9, 0)], k * 0.5, 0.3);
  for (let i = 1; i < 5; i++) for (const e of [-1, 1]) hand(pen, R, [...P(i * 0.17, 0), ...P(i * 0.17 + 0.14, e * 0.13)], 0.2, 0.2);
}
function flourish(pen, R, x, y, w, k = 0.8) {
  hand(pen, R, [x, y, x + w * 0.2, y - w * 0.05, x + w * 0.45, y + w * 0.02, x + w * 0.7, y - w * 0.03, x + w, y - w * 0.01], k);
  hand(pen, R, [x + w * 0.3, y + w * 0.03, x + w * 0.5, y + w * 0.06, x + w * 0.62, y + w * 0.02, x + w * 0.55, y - w * 0.01, x + w * 0.5, y + w * 0.03], k * 0.7);
}
const INK = (a = 1) => `rgba(255,0,0,${a})`, RED = (a = 1) => `rgba(0,255,0,${a})`, WET = (a = 1) => `rgba(255,0,255,${a})`;

function moonDiagram(g, pen, red, R, cx, cy, r, xh) {
  ring(pen, R, cx, cy, r, 0.7); ring(pen, R, cx, cy, r * 0.93, 0.3); ring(pen, R, cx, cy, r * 0.55, 0.5); ring(red, R, cx, cy, r * 0.74, 0.5);
  for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, l = i % 6 ? 0.03 : 0.07; pen.stroke([cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93, cx + Math.cos(a) * r * (0.93 - l), cy + Math.sin(a) * r * (0.93 - l)], 0.3, false); }
  // heptagram
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU - Math.PI / 2, b = (((i + 3) % 7) / 7) * TAU - Math.PI / 2; line(pen, R, cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.55, cx + Math.cos(b) * r * 0.55, cy + Math.sin(b) * r * 0.55, 0.25); }
  // phases
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2, x = cx + Math.cos(a) * r * 0.74, y = cy + Math.sin(a) * r * 0.74, m = r * 0.085;
    g.save(); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; circ(g, x, y, m * 1.25); g.fill(); g.restore();
    ring(pen, R, x, y, m, 0.6);
    const ph = i / 8; // 0 new .. 0.5 full
    g.fillStyle = INK(0.85); g.beginPath();
    const lit = ph <= 0.5 ? ph * 2 : (1 - ph) * 2, sg = ph <= 0.5 ? 1 : -1;
    for (let j = 0; j <= 16; j++) { const t = -Math.PI / 2 + (j / 16) * Math.PI; g.lineTo(x - sg * Math.cos(t) * m, y + Math.sin(t) * m); }
    for (let j = 16; j >= 0; j--) { const t = -Math.PI / 2 + (j / 16) * Math.PI; g.lineTo(x - sg * Math.cos(t) * m * (lit * 2 - 1), y + Math.sin(t) * m); }
    g.fill();
  }
  // crystal at centre
  const cr = [[0, -1], [0.45, -0.45], [0.4, 0.5], [0, 1], [-0.4, 0.5], [-0.45, -0.45]].map(([a, b]) => [cx + a * r * 0.3, cy + b * r * 0.3]);
  for (let i = 0; i < 6; i++) { const a = cr[i], b = cr[(i + 1) % 6]; line(pen, R, a[0], a[1], b[0], b[1], 0.8); }
  const q = [cx + r * 0.03, cy - r * 0.08], q2 = [cx - r * 0.02, cy + r * 0.12];
  for (const i of [0, 1, 5]) line(pen, R, q[0], q[1], cr[i][0], cr[i][1], 0.4);
  for (const i of [2, 3, 4]) line(pen, R, q2[0], q2[1], cr[i][0], cr[i][1], 0.4);
  line(pen, R, q[0], q[1], q2[0], q2[1], 0.4);
  for (let i = 0; i < 9; i++) { const t = i / 9; line(pen, R, cx + r * 0.04 + t * r * 0.08, cy - r * 0.06 + t * r * 0.0, cx + r * 0.0 + t * r * 0.1, cy + r * 0.12, 0.15); }
  if (xh) { ctext(pen, R, 'Luna plena', cx, cy + r + xh * 3.2, xh); }
}

function initial(g, R, x, y, s) {
  // illuminated O in a diapered square
  g.strokeStyle = RED(0.95); g.lineWidth = s * 0.025; g.strokeRect(x, y, s, s); g.lineWidth = s * 0.01; g.strokeRect(x + s * 0.05, y + s * 0.05, s * 0.9, s * 0.9);
  g.save(); g.beginPath(); g.rect(x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88); g.clip();
  g.strokeStyle = INK(0.45); g.lineWidth = s * 0.008; g.beginPath();
  for (let i = -10; i < 20; i++) { g.moveTo(x + i * s * 0.1, y); g.lineTo(x + i * s * 0.1 + s, y + s); g.moveTo(x + i * s * 0.1, y); g.lineTo(x + i * s * 0.1 - s, y + s); }
  g.stroke(); g.restore();
  const cx = x + s / 2, cy = y + s / 2;
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; circ(g, cx, cy, s * 0.4); g.fill(); g.globalCompositeOperation = 'lighter';
  g.fillStyle = RED(1); g.beginPath(); g.ellipse(cx, cy, s * 0.36, s * 0.38, 0, 0, TAU); g.ellipse(cx, cy, s * 0.2, s * 0.29, 0.25, 0, TAU, true); g.fill('evenodd');
  const pen = new Pen(g, { w: s * 0.022 });
  ring(pen, R, cx, cy, s * 0.375, 0.5, 0, TAU, s * 0.395);
  // vine inside
  hand(pen, R, [cx, cy + s * 0.26, cx - s * 0.06, cy + s * 0.1, cx + s * 0.05, cy - s * 0.05, cx, cy - s * 0.24], 0.8, 0.5);
  for (let i = 0; i < 5; i++) { const t = i / 4, yy = cy + s * (0.18 - t * 0.36), e = i % 2 ? 1 : -1; leaf(pen, R, cx, yy, s * 0.13, e > 0 ? -0.5 : Math.PI + 0.5, 0.6); }
  pen.flush(INK(0.9));
  g.fillStyle = RED(1); for (const [a, b] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]]) { starP(g, x + a * s, y + b * s, s * 0.06, 4, 0.4, 0); g.fill(); }
}

function paintHero(g) {
  const R = rng('stu-hero-ms'), W = 1536, H = 2048;
  const xh = 16.5, lh = 54, x0 = 190, x1 = W - 140;
  const pen = new Pen(g, { w: 5.4, min: 0.32 }), red = new Pen(g, { w: 5.2, min: 0.35 }), fine = new Pen(g, { w: 2.6, min: 0.4 });
  // faint ruling
  g.fillStyle = RED(0.16); g.fillRect(x0 - 22, 120, 2, H - 240); g.fillRect(x0 - 30, 120, 2, H - 240); g.fillRect(x1 + 18, 120, 2, H - 240);
  // header
  ctext(red, R, 'A Winter Treatise', W / 2 + 20, 250, 24, { slant: 0.25 });
  flourish(red, R, W / 2 - 260, 282, 560, 0.9);
  text(fine, R, 'fol. xii', x1 - 110, 200, 11);
  const top = 345, isz = 200;
  initial(g, R, x0, top, isz);
  // marginal vine down the left
  const vine = []; for (let i = 0; i <= 16; i++) vine.push(x0 - 75 + Math.sin(i * 0.9) * 16, top + isz * 0.5 + i * 70);
  hand(red, R, [x0, top + isz * 0.6, x0 - 50, top + isz * 0.62, ...vine.slice(2)], 0.8);
  for (let i = 2; i < 16; i += 1) { const e = i % 2 ? 1 : -1; leaf(i % 3 ? fine : red, R, vine[i * 2], vine[i * 2 + 1], 34 + R() * 14, e > 0 ? 0.5 : Math.PI - 0.5, 0.7); if (i % 4 === 0) red.dot(vine[i * 2] - e * 22, vine[i * 2 + 1] + 20, 6); }

  // body with ink density varying per dip of the quill
  const [title, ...rest] = ESSAY.split(' | ');
  const left = (y) => (y < top + isz + 10 ? x0 + isz + 30 : x0);
  let r1 = flow(red, R, title, x0, top + 40, x1, 2000, xh * 1.12, lh, { left, indent: 0 });
  red.flush(RED(0.95));
  const body = rest.join(' | ');
  // diagram zone lower left; text wraps around it
  const dcx = x0 + 215, dcy = 1640, dr = 200;
  let dip = 0, count = 0, wetOn = false;
  const res = flow(pen, R, body, x0, r1.y + lh * 1.25, x1, 1900, xh, lh, {
    stop: (x, y) => y > 1700 && x > 1050,
    left: (y) => (y > dcy - dr - 30 && y < dcy + dr + 70 ? dcx + dr + 50 : left(y)),
    onWord: (w, x, y) => {
      if (y > 1640) { if (!wetOn) { pen.flush(INK(0.85)); wetOn = true; } return; }
      if (++count > dip) { pen.flush(INK(0.72 + 0.28 * R())); dip = 5 + Math.floor(R() * 9); count = 0; }
    },
  });
  pen.flush(WET(1));
  moonDiagram(g, fine, red, R, dcx, dcy, dr, 13);
  // marginal stars
  g.fillStyle = RED(0.9); starP(g, x1 + 60, 760, 20, 6, 0.45); g.fill(); starP(g, x1 + 60, 1130, 14, 4, 0.4); g.fill();
  fine.flush(INK(0.85)); red.flush(RED(0.9));
  // ink spatter near where the writing stopped
  blot(g, R, Math.min(res.x + 30, x1 - 30), Math.min(res.y + 75, 1930), 11, WET(1));
  for (let i = 0; i < 10; i++) { g.fillStyle = INK(0.5 + R() * 0.5); circ(g, x0 + R() * 120 - 60, 300 + R() * 1500, 1 + R() * R() * 4); g.fill(); }
  return res;
}

function region(g, key, fn) {
  const r = ATLAS[key].r, x = r[0] * S, y = r[1] * S, w = (r[2] - r[0]) * S, h = (r[3] - r[1]) * S;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); fn(w, h); g.restore();
}

function paintLayer0(g) {
  paintHero(g);
  const R = rng('stu-notes');
  region(g, 'note', (w, h) => {
    const pen = new Pen(g, { w: 3.4 });
    text(pen, R, 'Memoranda', 60, 110, 18);
    DRAFT.split(' | ').forEach((l, i) => { flow(pen, R, l, 60, 190 + i * 82, w - 50, 400 + i * 82, 12, 36, { indent: 0 }); });
    line(pen, R, 60, 178, 330, 172, 0.8); line(pen, R, 55, 425, 300, 420, 0.8);
    pen.flush(INK(0.85));
  });
  region(g, 'note2', (w, h) => {
    const pen = new Pen(g, { w: 3 }), red = new Pen(g, { w: 3 });
    // botanical study
    const st = [w / 2, h - 90, w / 2 - 20, h * 0.6, w / 2 + 15, h * 0.4, w / 2, 150];
    hand(pen, R, st, 1);
    for (let i = 0; i < 7; i++) { const y = h - 160 - i * 62, e = i % 2 ? 1 : -1; leaf(pen, R, w / 2 - 5, y, 150 - i * 12, e > 0 ? -0.45 : Math.PI + 0.45, 0.9); }
    for (let i = 0; i < 6; i++) leaf(red, R, w / 2, 150, 60, (i / 6) * TAU, 1);
    ctext(pen, R, 'Asphodelus lunaris', w / 2, h - 40, 13);
    text(pen, R, 'root', w / 2 + 60, h - 110, 10); text(pen, R, 'cut in frost', 40, 90, 10);
    pen.flush(INK(0.85)); red.flush(RED(0.9));
  });
}

function paintLayer1(g) {
  const R = rng('stu-pages');
  region(g, 'spread', (w, h) => {
    const pen = new Pen(g, { w: 3.3, min: 0.45 }), red = new Pen(g, { w: 3.6 }), fine = new Pen(g, { w: 2.4, min: 0.5 });
    const o = { slant: 0.12, sub: 2 };
    for (const s of [0, 1]) {
      const x0 = s * 1024 + (s ? 110 : 130), x1 = s * 1024 + (s ? 894 : 914);
      ctext(red, R, s ? 'Liber Secundus' : 'De Natura Rerum', (x0 + x1) / 2, 110, 14, o);
      line(fine, R, x0, 135, x1, 135, 0.5);
      const long = NOTES + ' | ' + ESSAY.slice(60).replace(/^[^|]*/, '') + ' | ' + NOTES;
      if (!s) {
        initial(g, R, x0, 180, 150);
        flow(pen, R, long.replace(/^[ |]+/, ''), x0, 215, x1, h - 130, 11.5, 37, { ...o, indent: 0, left: (y) => (y < 340 ? x0 + 175 : x0) });
      } else {
        flow(pen, R, NOTES + ' ' + NOTES, x0, 200, x1, 520, 11.5, 37, o);
        g.strokeStyle = INK(0.8); g.lineWidth = 3; g.strokeRect(x0 + 60, 580, x1 - x0 - 120, 520);
        // armillary-like figure
        const cx = (x0 + x1) / 2, cy = 840;
        ring(fine, R, cx, cy, 220, 1); ring(fine, R, cx, cy, 220, 0.8, 0, TAU, 70); ring(fine, R, cx, cy, 90, 0.8, 0, TAU, 220); ring(red, R, cx, cy, 160, 0.8);
        for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; line(fine, R, cx + Math.cos(a) * 40, cy + Math.sin(a) * 40, cx + Math.cos(a) * 220, cy + Math.sin(a) * 220, 0.3); g.fillStyle = i % 3 ? INK(0.9) : RED(1); starP(g, cx + Math.cos(a + 0.26) * 190, cy + Math.sin(a + 0.26) * 190, 11, 5); g.fill(); }
        g.fillStyle = RED(1); circ(g, cx, cy, 26); g.fill();
      }
      ctext(pen, R, s ? '143' : '142', (x0 + x1) / 2, h - 70, 12, o);
    }
    pen.flush(INK(0.9)); red.flush(RED(0.95)); fine.flush(INK(0.85));
  });
  region(g, 'letter', (w, h) => { const pen = new Pen(g, { w: 3.4 }); flow(pen, R, LETTER, 70, 120, w - 60, h - 80, 12.5, 42, { indent: 0 }); flourish(pen, R, 250, h - 110, 220); pen.flush(INK(0.88)); });
  region(g, 'draft', (w, h) => {
    const pen = new Pen(g, { w: 3.4 });
    flow(pen, R, NOTES + ' | ' + NOTES, 70, 110, w - 60, h - 80, 12, 40, { sub: 3 });
    for (let i = 0; i < 4; i++) { const y = 104 + Math.floor(R() * 12) * 40.5, x = 90 + R() * 250; hand(pen, R, [x, y, x + 60, y - 6, x + 120, y + 2, x + 170, y - 4], 1); }
    pen.flush(INK(0.8));
  });
}

// ------------------------------------------------------------------ shader
export const MAXOCC = 12;
// uniform layout (vec4):
// 0 candle flame local pos, w = on
// 1 candle colour * gain, w = room-light share
// 2 desk x axis (world), w = shadow softness
// 3 window dir local, w = time-independent gain
// 4 occluder count, flicker
// 5, 6 quill capsule (5.w radius, 6.w enables the leather inlay)
// 7 ink stain
// 8.. occluders: [x, z, r|hx, h], [hz, rot, type, y0]
// last: wet-ink strip (v offset, v scale)
const WETU = 8 + MAXOCC * 2, NU = WETU + 1;

const CODE = COMMON_WGSL + /* wgsl */`
@group(3) @binding(1) var sInk: texture_2d_array<f32>;
@group(3) @binding(2) var sSmp: sampler;
@group(3) @binding(3) var<uniform> sU: array<vec4f, ${NU}>;
@group(3) @binding(4) var sWet: texture_2d<f32>;

var<private> gGlow: vec3f;
var<private> gSheen: f32;
var<private> gTrans: f32;
var<private> gCoat: f32;
var<private> gSelf: f32;
var<private> gEnv: f32;

fn sToLocal(d: vec3f) -> vec3f { let ax = sU[2].xyz; return vec3f(d.x * ax.x + d.z * ax.z, d.y, -d.x * ax.z + d.z * ax.x); }
fn sToWorld(d: vec3f) -> vec3f { let ax = sU[2].xyz; return vec3f(d.x * ax.x - d.z * ax.z, d.y, d.x * ax.z + d.z * ax.x); }

// signed distance in plan to occluder i
fn sOccD(i: i32, p: vec2f) -> f32 {
  let a = sU[8 + i * 2]; let b = sU[9 + i * 2];
  let q = p - a.xy;
  if (b.z < 0.5) { return length(q) - a.z; }
  let c = cos(b.y); let s = sin(b.y);
  let l = vec2f(q.x * c - q.y * s, q.x * s + q.y * c);
  let e = abs(l) - vec2f(a.z, b.x);
  return length(max(e, vec2f(0.0))) + min(max(e.x, e.y), 0.0);
}
// soft visibility of the flame from local point p
fn sShadow(p: vec3f) -> f32 {
  let Lp = sU[0].xyz;
  let n = i32(sU[4].x);
  var vis = 1.0;
  let d = Lp - p;
  let len = length(d.xz);
  if (len < 1e-4) { return 1.0; }
  let dir = d.xz / len;
  for (var i = 0; i < n; i++) {
    let a = sU[8 + i * 2]; let b = sU[9 + i * 2];
    if (p.y > a.w) { continue; }
    let rad = select(a.z, max(a.z, b.x) * 1.3, b.z > 0.5);
    let t0 = dot(a.xy - p.xz, dir);
    if (t0 < -rad || t0 > len + rad) { continue; }
    let perp = abs((a.x - p.x) * dir.y - (a.z - p.z) * dir.x);
    if (perp > rad + 0.06) { continue; }
    if (sOccD(i, p.xz) < 0.004) { continue; } // the object itself
    // march the span near the occluder
    var o = 1.0;
    let ta = max(t0 - rad - 0.01, 0.0); let tb = min(t0 + rad + 0.01, len);
    for (var k = 0; k < 6; k++) {
      let t = mix(ta, tb, (f32(k) + 0.5) / 6.0);
      let q = p + d * (t / len);
      let sd = max(sOccD(i, q.xz), max(q.y - a.w, b.w - q.y));
      let pen = 0.002 + t * sU[2].w;
      o = min(o, smoothstep(-pen, pen, sd));
    }
    vis *= o;
  }
  // quill: a soft capsule from sU[5] to sU[6]
  let qa = sU[5].xyz; let qb = sU[6].xyz;
  if (sU[5].w > 0.0) {
    // closest approach between segments p->Lp and qa->qb
    let u = d; let v = qb - qa; let w = p - qa;
    let A = dot(u, u); let B = dot(u, v); let C = dot(v, v); let D = dot(u, w); let E = dot(v, w);
    let den = max(A * C - B * B, 1e-9);
    var sc = clamp((B * E - C * D) / den, 0.0, 1.0);
    let tc = clamp((B * sc + E) / C, 0.0, 1.0);
    sc = clamp((B * tc - D) / A, 0.0, 1.0);
    let dist = length(w + u * sc - v * tc);
    let r = sU[5].w * (0.25 + sin(clamp(tc * 1.1 - 0.1, 0.0, 1.0) * PI));
    let pen = 0.003 + sc * length(d) * sU[2].w;
    if (sc > 0.03) { vis *= 1.0 - 0.6 * (1.0 - smoothstep(r - pen, r + pen, dist)); }
  }
  return vis;
}
fn sContact(p: vec3f) -> f32 {
  let n = i32(sU[4].x); var ao = 1.0;
  for (var i = 0; i < n; i++) {
    let a = sU[8 + i * 2]; let b = sU[9 + i * 2];
    if (b.w > 0.01) { continue; }
    let sd = sOccD(i, p.xz);
    if (sd < 0.0) { if (p.y < 0.004) { ao *= 0.35; } continue; }
    let h = min(a.w, 0.08);
    ao *= 1.0 - 0.6 * exp(-sd / (h * 0.35 + 0.004)) * (1.0 - smoothstep(0.0, h, p.y));
  }
  return ao;
}

fn sGGX(N: vec3f, V: vec3f, L: vec3f, f0: vec3f, rough: f32) -> vec3f {
  let nl = dot(N, L); if (nl <= 0.0) { return vec3f(0.0); }
  let H = normalize(L + V); let nh = saturate1(dot(N, H)); let nv = max(dot(N, V), 1e-3); let vh = saturate1(dot(V, H));
  let a = max(rough * rough, 0.002); let a2 = a * a; let dd = nh * nh * (a2 - 1.0) + 1.0;
  let D = a2 / (PI * dd * dd);
  let vis = 0.5 / max(nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2), 1e-4);
  let F = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
  return min(D * vis, 400.0) * F * nl;
}
fn sEnvAB(f0: vec3f, rough: f32, nv: f32) -> vec3f {
  let c0 = vec4f(-1.0, -0.0275, -0.572, 0.022); let c1 = vec4f(1.0, 0.0425, 1.04, -0.04);
  let r = rough * c0 + c1; let a004 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  let ab = vec2f(-1.04, 1.04) * a004 + r.zw;
  return f0 * ab.x + ab.y;
}

// Local reflection environment around the desk, in desk space.
fn sEnv(p: vec3f, R: vec3f, rough: f32, amb: vec3f, glow: vec3f) -> vec3f {
  let bl = rough * rough * 1.5 + 0.02;
  // below horizon: warm desktop; above: dim room
  var c = mix(vec3f(0.16, 0.10, 0.06) * (amb * 3.0 + sU[1].rgb * sU[0].w * 0.6), amb * 2.6 + glow * 0.03, smoothstep(-0.2 - bl, 0.25 + bl, R.y));
  c *= 1.0 - 0.5 * exp(-abs(R.y - 0.02) * (9.0 / (1.0 + bl * 8.0)));
  let az = atan2(R.z, R.x);
  let bays = 0.5 + 0.5 * sin(az * 4.0 + 0.7);
  let band = smoothstep(-0.05 - bl, 0.1 + bl, R.y) * (1.0 - smoothstep(0.3 - bl, 0.6 + bl, R.y));
  c += glow * 0.06 * mix(smoothstep(0.2, 1.0, bays), 0.4, saturate1(bl * 3.0)) * band;
  // hearth glow far to the back-left and chandelier overhead
  let fireD = normalize(vec3f(-0.75, 0.05, -0.65));
  c += glow * 0.9 * smoothstep(0.93 - bl, 1.0, dot(R, fireD)) / (1.0 + bl * 6.0);
  let chD = normalize(vec3f(0.1, 0.8, -0.6));
  c += glow * 1.6 * smoothstep(0.95 - bl, 1.0, dot(R, chD)) / (1.0 + bl * 6.0);
  let chD2 = normalize(vec3f(-0.6, 0.55, -0.55));
  c += glow * 0.8 * smoothstep(0.96 - bl, 1.0, dot(R, chD2)) / (1.0 + bl * 6.0);
  // cool window
  let wd = sU[3].xyz;
  let wq = dot(R, wd);
  let night = world.skyHorizon.w;
  let wc = mix(vec3f(0.5, 0.6, 0.75) * 1.2, vec3f(0.10, 0.13, 0.2), night);
  c += wc * smoothstep(0.86 - bl, 0.93, wq) * (1.0 - bl * 0.5);
  // a soft overhead card so curved metal always carries one long highlight
  let strip = (1.0 - smoothstep(0.0, 0.12 + bl, abs(R.x * 0.8 + R.z * 0.3 - 0.25))) * smoothstep(0.2, 0.6, R.y);
  c += glow * 0.12 * strip;
  let strip2 = (1.0 - smoothstep(0.0, 0.08 + bl, abs(sin(az * 1.5 + 2.0)) * 0.6)) * smoothstep(-0.1, 0.2, R.y) * (1.0 - smoothstep(0.5, 0.9, R.y));
  c += glow * 0.12 * strip2;
  return c;
}

fn sFlicker() -> f32 { return sU[4].y; }

`;

const SURF = /* wgsl */`
fn sBumpW(N: vec3f, g: vec3f) -> vec3f { return normalize(N - (g - N * dot(g, N))); }

fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat; let mode = i32(m.params.x + 0.5);
  let lp = si.localPos; let fp = si.footprint;
  let tint = si.color.rgb;
  (*s).interior = 1.0; (*s).alpha = 1.0;
  gGlow = vec3f(0.0); gSheen = 0.0; gTrans = 0.0; gCoat = 0.0; gSelf = 0.0; gEnv = 1.0;
  var N = sToLocal(si.normal);
  var col = m.baseColor.rgb * tint;
  var rough = m.pbr.x; var metal = m.pbr.y; var ao = si.extra.x;

  switch mode {
    case 0: { // parchment. uv = atlas; user = sheet coords in metres; extra.z = edge proximity; extra.w = underside
      let layer = i32(m.params.y + 0.5);
      let q = si.user + m.params.w * 3.7;
      let lod = max(log2(max(fp * m.params.z * f32(textureDimensions(sInk).x) / 2048.0, 1e-6)) - 0.4, 0.0);
      let n1 = tnoise(q * 1.3); let n2 = tnoise(q * 5.1 + 0.3); let n3 = tnoise(q * 23.0 + 0.7);
      let fine = saturate1(1.0 - fp * 2500.0);
      let fib = vnoise2(vec2f(q.x * 900.0, q.y * 260.0) + n2.rg * 6.0) * 0.5 + vnoise2(vec2f(q.x * 300.0, q.y * 1100.0)) * 0.5;
      var base = mix(m.baseColor.rgb, m.color2.rgb, saturate1((n1.r - 0.5) * 2.2 + 0.45 + (n2.g - 0.5) * 0.8));
      base *= 0.94 + 0.12 * n3.r + (fib - 0.5) * 0.10 * fine;
      // foxing spots
      let vs = voronoi2(q * 90.0);
      let fox = (1.0 - smoothstep(0.05, 0.3, vs.x)) * step(0.93, vs.z) * (0.4 + 0.6 * n2.r);
      base *= mix(vec3f(1.0), vec3f(0.72, 0.55, 0.38), fox * 0.6);
      // aged edges
      let e = saturate1(si.extra.z + (n2.r - 0.5) * 0.5 * si.extra.z + (n1.g - 0.5) * 0.6);
      base *= mix(vec3f(1.0), vec3f(0.62, 0.45, 0.28), smoothstep(0.2, 1.0, e) * 0.85);
      // veins of the skin
      let vein = 1.0 - smoothstep(0.0, 0.012, abs(tnoise(q * 2.2 + n1.rg * 0.2).g - 0.5));
      base *= 1.0 - vein * 0.06;
      col = base * tint;
      // ink with slight bleed into fibres
      let wob = (n3.rg - 0.5) * 0.0006;
      let iuv = si.uv + wob;
      let ink = textureSampleLevel(sInk, sSmp, iuv, layer, lod).rg;
      var wetK = 0.0;
      if (layer == 0) { let ws = sU[${WETU}]; let wv = (iuv.y - ws.x) * ws.y; if (wv > 0.0) { wetK = textureSampleLevel(sWet, sSmp, vec2f(iuv.x, wv), lod).r; } }
      let halo = textureSampleLevel(sInk, sSmp, si.uv + wob, layer, lod + 2.5);
      let under = si.extra.w;
      let grain = 0.82 + 0.3 * (n3.g - 0.5) + (fib - 0.5) * 0.25;
      var k = saturate1(ink.r * grain * 1.15) * (1.0 - under);
      let kr = saturate1(ink.g * grain * 1.1) * (1.0 - under);
      let wet = saturate1(wetK * 1.5) * (1.0 - under);
      col *= mix(vec3f(1.0), vec3f(0.78, 0.66, 0.55), saturate1(halo.r * 1.6) * (0.55 + under * -0.2));
      let inkC = mix(vec3f(0.06, 0.034, 0.02), vec3f(0.018, 0.012, 0.01), saturate1(k * 1.2 - 0.2 + wet));
      col = mix(col, inkC, k * 0.96);
      col = mix(col, vec3f(0.36, 0.045, 0.025), kr * 0.92);
      rough = mix(0.78 + (n2.r - 0.5) * 0.2, 0.5, k * 0.7);
      rough = mix(rough, 0.16, wet * k);
      gCoat = wet * k;
      // cockling + tooth
      let e2 = 0.004;
      let h0 = tnoise(q * 9.0).r; let hx = tnoise(q * 9.0 + vec2f(e2, 0.0)).r; let hy = tnoise(q * 9.0 + vec2f(0.0, e2)).r;
      let t0 = tnoise(q * 40.0).g; let tx = tnoise(q * 40.0 + vec2f(e2, 0.0)).g; let ty = tnoise(q * 40.0 + vec2f(0.0, e2)).g;
      let gg = vec3f(hx - h0, 0.0, hy - h0) * 5.0 + vec3f(tx - t0, 0.0, ty - t0) * 2.5 * fine;
      N = sBumpW(N, gg);
      gTrans = 0.35;
    }
    case 1: { // waxed walnut desktop; grain along x
      let q = lp.xz;
      let bw = 0.3;
      let board = floor((q.y + 3.0) / bw);
      let bo = hash11(board + 3.0) * 10.0;
      let w1 = tnoise(vec2f(q.x * 0.12 + bo, q.y * 0.5)).r;
      let w2 = tnoise(vec2f(q.x * 0.4 + bo, q.y * 2.5)).g;
      let ringc = (q.y + bo) * 90.0 + w1 * 14.0 + w2 * 1.2;
      let rf = fract(ringc);
      let ringv = smoothstep(0.1, 0.75, rf) * smoothstep(1.0, 0.85, rf);
      let fine = saturate1(1.5 - fp * 1500.0);
      let fib = tnoise(vec2f(q.x * 0.6 + bo, q.y * 30.0)).r;
      let fib2 = vnoise2(vec2f(q.x * 25.0 + bo, q.y * 1800.0 + w2 * 30.0));
      let pore = smoothstep(0.78, 0.95, vnoise2(vec2f(q.x * 260.0 + bo * 7.0, q.y * 2600.0 + w2 * 40.0))) * fine * (0.4 + 0.6 * ringv);
      col = mix(m.baseColor.rgb, m.color2.rgb, saturate1(0.25 + ringv * 0.35 + (fib - 0.5) * 1.3 + (w1 - 0.5) * 1.2));
      col *= (0.9 + 0.2 * hash11(board * 1.7)) * (1.0 + (fib2 - 0.5) * 0.22 * fine) * (1.0 - pore * 0.3) * tint;
      let seam = 1.0 - smoothstep(0.0, 0.0008 + fp, abs(fract((q.y + 3.0) / bw + 0.5) - 0.5) * bw);
      col *= 1.0 - seam * 0.5;
      let wear = tnoise(q * 1.3 + 0.5).g;
      let rub = 1.0 - smoothstep(0.1, 0.45, length((q - vec2f(0.05, -0.2)) * vec2f(0.8, 1.4)));
      col *= 1.0 + rub * 0.15;
      rough = m.pbr.x + (wear - 0.5) * 0.3 + pore * 0.15 + (fib - 0.5) * 0.12 - rub * 0.06;
      N = sBumpW(N, vec3f(0.0, 0.0, (fib - 0.5) * 0.025 + (fib2 - 0.5) * 0.02 * fine));
      let st = sU[7];
      let sd = length(q - st.xy);
      let sn = tnoise(q * 10.0).r;
      let stain = (1.0 - smoothstep(st.z * 0.3, st.z, sd + (sn - 0.5) * 0.08)) * st.w;
      col = mix(col, vec3f(0.012, 0.01, 0.012), saturate1(stain * 0.45));
      // inlaid leather writing surface with a gilt tooled border, flush with the wood
      let ib = sU[6].w;
      if (ib > 0.0) {
        let ic = vec2f(0.12, 0.04); let ih = vec2f(0.69, 0.335);
        let e = abs(q - ic) - ih; let sdI = max(e.x, e.y);
        let aa = max(fp, 0.0004);
        // cross-banding line
        let bandl = 1.0 - smoothstep(0.001, 0.001 + aa, abs(sdI - 0.025));
        col = mix(col, vec3f(0.2, 0.12, 0.06), bandl * 0.5);
        if (sdI < aa) {
          let lq = q;
          let big = tnoise(lq * 1.6 + 0.4); let mid = mix(tnoise(lq * 11.0), vec4f(0.5), saturate1(fp * 1000.0 - 0.3));
          let lf = saturate1(1.5 - fp * 3000.0);
          let vv = voronoi2((lq + (mid.rg - 0.5) * 0.002) * 900.0);
          let cell = smoothstep(0.0, 0.4, vv.y);
          var lc = mix(vec3f(0.020, 0.040, 0.025), vec3f(0.010, 0.021, 0.014), saturate1((big.r - 0.5) * 3.0 + 0.5));
          lc *= (0.9 + 0.2 * mid.r) * mix(1.0, 0.8 + 0.28 * cell, lf);
          let worn = (1.0 - smoothstep(0.05, 0.4, length((q - vec2f(0.1, -0.15)) * vec2f(0.7, 1.2)))) * (0.5 + big.g);
          lc = mix(lc, vec3f(0.045, 0.042, 0.025), saturate1(worn) * 0.4);
          lc = mix(lc, vec3f(0.008, 0.008, 0.01), saturate1(stain * 0.7));
          let dI = -sdI;
          let l1 = 1.0 - smoothstep(0.0009, 0.0009 + aa, abs(dI - 0.01));
          let l2 = 1.0 - smoothstep(0.0004, 0.0004 + aa, abs(dI - 0.0145));
          let l3 = 1.0 - smoothstep(0.0004, 0.0004 + aa, abs(dI - 0.026));
          // repeating tooled motif between the rules
          let along = select(q.x, q.y, e.x > e.y);
          let mq = vec2f((fract(along / 0.012) - 0.5) * 0.012, dI - 0.0202);
          let dia = abs(mq.x) * 0.8 + abs(mq.y);
          let mot = 1.0 - smoothstep(0.0003, 0.0003 + aa, abs(dia - 0.0028));
          let mot2 = 1.0 - smoothstep(0.0007, 0.0007 + aa, length(mq));
          let gm = saturate1(max(max(l1, l2), max(l3, max(mot, mot2) * 0.8))) * (0.35 + 0.5 * smoothstep(0.3, 0.65, mid.g + big.g * 0.25));
          let lr = 0.6 + (big.g - 0.5) * 0.2 - worn * 0.08;
          let inside = 1.0 - smoothstep(-aa, aa, sdI);
          let e4 = 0.003; let g0 = tnoise(lq * 20.0).g; let gx = tnoise(lq * 20.0 + vec2f(e4, 0.0)).g; let gy = tnoise(lq * 20.0 + vec2f(0.0, e4)).g;
          col = mix(col, mix(lc, vec3f(0.55, 0.38, 0.17), gm), inside);
          rough = mix(rough, mix(lr, 0.4, gm), inside);
          metal = gm * 0.8 * inside;
          N = normalize(mix(N, sBumpW(vec3f(0.0, 1.0, 0.0), vec3f(gx - g0, 0.0, gy - g0) * 0.5), inside));
        }
        col *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.001 + aa, abs(sdI)));
      }
    }
    case 2: { // leather
      let q = si.uv + lp.xz * 0.37;
      let fine = saturate1(1.5 - fp * 3000.0);
      let wq = q + (tnoise(q * 12.0).rg - 0.5) * 0.0015;
      let v = voronoi2(wq * 1100.0);
      let cell = smoothstep(0.0, 0.4, v.y);
      let big = tnoise(q * 2.5 + 0.2);
      let mid = mix(tnoise(q * 14.0 + 0.6), vec4f(0.5), saturate1(fp * 1200.0 - 0.3));
      col = mix(m.baseColor.rgb, m.color2.rgb, saturate1((big.r - 0.5) * 2.2 + 0.5 + (mid.r - 0.5) * 0.8)) * tint;
      col *= mix(1.0, 0.8 + 0.28 * cell, fine);
      col = col * (1.0 + si.extra.z * 0.5) + si.extra.z * vec3f(0.012, 0.008, 0.005);
      rough = m.pbr.x + (big.g - 0.5) * 0.15 + (1.0 - cell) * 0.12 * fine - si.extra.z * 0.06;
      let e3 = 0.004; let b0 = tnoise(q * 8.0).r; let bx = tnoise(q * 8.0 + vec2f(e3, 0.0)).r; let by = tnoise(q * 8.0 + vec2f(0.0, e3)).r;
      N = sBumpW(N, vec3f(bx - b0, (by - b0) * 0.7, by - b0) * 0.6 * saturate1(1.5 - fp * 1500.0));
      // gilt tooling mask in extra.w
      let gilt = si.extra.w;
      let gw = gilt * (0.5 + 0.4 * smoothstep(0.3, 0.55, mid.g)); col = mix(col, vec3f(0.62, 0.43, 0.2), gw); metal = gw * 0.8; rough = mix(rough, 0.4, gw);
    }
    case 3: { // turned brass. uv.y along the profile
      if (m.params.z > 0.0) { gEnv = m.params.z; }
      let q = lp * 1.0;
      let n1 = tnoise3(q * 9.0); let n2 = tnoise3(q * 40.0);
      let lathe = vnoise2(vec2f(si.uv.y * 2500.0, 3.0)) * 0.6 + vnoise2(vec2f(si.uv.y * 700.0, 9.0)) * 0.4;
      let fine = saturate1(1.5 - fp * 2000.0);
      let tarn = saturate1(0.15 + (n1.r - 0.5) * 1.4 + (n2.g - 0.5) * 0.5 + si.extra.w * 1.2 + (1.0 - si.extra.x) * 1.2 - si.extra.z * 0.8) * m.params.y;
      col = mix(m.baseColor.rgb, m.color2.rgb, tarn) * tint * (0.93 + 0.14 * (lathe - 0.5) * fine);
      metal = 1.0 - tarn * 0.35;
      rough = m.pbr.x + tarn * 0.3 + (lathe - 0.5) * 0.08 * fine + (n2.r - 0.5) * 0.08;
      N = sBumpW(N, vec3f(n2.r - 0.5, n1.g - 0.5, n2.g - 0.5) * 0.03 + vec3f(0.0, (lathe - 0.5) * 0.04 * fine, 0.0));
    }
    case 4: { // ink pool. user = offset from quill entry (metres)
      let r = length(si.user);
      let t = world.time.x;
      let rip = sin(r * 1400.0 - t * 5.0) * exp(-r * 160.0) * 0.02;
      let dir = si.user / max(r, 1e-5);
      N = sBumpW(N, vec3f(dir.x, 0.0, dir.y) * rip);
      col = m.baseColor.rgb; rough = 0.04; gCoat = 1.0;
    }
    case 5: { // beeswax. user.x = closeness to flame 0..1, user.y = molten
      let n1 = tnoise3(lp * 30.0); let n2 = tnoise3(lp * 120.0);
      let streak = vnoise2(vec2f((lp.x + lp.z) * 500.0, lp.y * 40.0));
      col = mix(m.baseColor.rgb, m.color2.rgb, saturate1((n1.r - 0.5) * 2.0 + 0.5)) * tint * (0.97 + 0.05 * streak);
      let drip = si.extra.w;
      col *= mix(vec3f(0.86, 0.8, 0.72), vec3f(1.08, 1.06, 1.04), drip);
      let gl = si.user.x; let molten = si.user.y;
      rough = mix(m.pbr.x + (n2.r - 0.5) * 0.15 - drip * 0.1, 0.08, molten);
      col *= mix(1.0, 0.8, molten);
      gCoat = molten;
      N = sBumpW(N, vec3f(n2.r - 0.5, n1.r - 0.5, n2.g - 0.5) * 0.04 * (1.0 - molten));
      let g2 = gl * gl;
      gGlow = mix(vec3f(1.0, 0.22, 0.035), vec3f(1.0, 0.45, 0.12), g2 * g2) * (pow(gl, 6.0) * 0.75 + g2 * g2 * 0.28 + g2 * 0.04) * m.params.y * sU[0].w * sFlicker() * (0.85 + 0.3 * n1.g) * (1.0 - drip * 0.35);
      gSelf = 1.0;
      gTrans = -1.0; // thick scattering
    }
    case 6: { // feather. uv = (across barb -1..1, along barb 0..1); user = (vane t, barb hash)
      let across = si.uv.x; let along = si.uv.y;
      let fine = saturate1(1.5 - fp * 3000.0);
      // barbules
      let bb = sin((along * 260.0 - abs(across) * 3.0)) * 0.5 + 0.5;
      col = tint * m.baseColor.rgb * (0.86 + 0.14 * (1.0 - abs(across))) * mix(1.0, 0.9 + 0.2 * bb, fine);
      col *= 0.95 + 0.1 * si.user.y;
      rough = m.pbr.x;
      gTrans = 0.45; gSheen = 0.35;
      N = sBumpW(N, vec3f(0.0, (si.user.y - 0.5) * 0.12, (fract(si.user.y * 7.0) - 0.5) * 0.12));
    }
    case 7: { // generic: horn, sealing wax, paper edges, wick. params.y = noise scale, z = variation, w = kind
      let q = lp * m.params.y;
      let n1 = tnoise3(q); let n2 = tnoise3(q * 4.0);
      col = mix(m.baseColor.rgb, m.color2.rgb, saturate1((n1.r - 0.5) * 2.5 * m.params.z + 0.5)) * tint;
      rough = m.pbr.x + (n2.g - 0.5) * 0.2 * m.params.z;
      let kind = i32(m.params.w + 0.5);
      if (kind == 1) { // page edges: fine lines along user.x
        let l = vnoise2(vec2f(si.user.x * 2500.0, si.user.y * 8.0));
        let l2 = vnoise2(vec2f(si.user.x * 400.0, 1.0));
        let fine = saturate1(1.5 - fp * 2500.0);
        col *= mix(0.9, 0.7 + 0.4 * l, fine) * (0.85 + 0.25 * l2);
      } else if (kind == 2) { // quill shaft: lengthwise striation in uv
        let st = vnoise2(vec2f(si.uv.x * 40.0, si.uv.y * 30.0));
        col *= 0.9 + 0.2 * st; gTrans = 0.3;
        let inked = si.extra.w;
        col = mix(col, vec3f(0.015, 0.012, 0.02), inked); rough = mix(rough, 0.12, inked); gCoat = inked;
      } else if (kind == 3) { // wick
        let tw = sin(si.uv.x * 3.0 * TAU + si.uv.y * 2500.0) * 0.5 + 0.5;
        col *= 0.6 + 0.6 * tw;
        gGlow = vec3f(1.0, 0.3, 0.05) * si.user.x * si.user.x * 6.0 * sU[0].w * sFlicker();
        gSelf = 1.0;
      } else if (kind == 4) { // sealing wax
        N = sBumpW(N, vec3f(n2.r - 0.5, n1.g - 0.5, n2.g - 0.5) * 0.12); gTrans = 0.15;
      } else {
        N = sBumpW(N, vec3f(n2.r - 0.5, n1.g - 0.5, n2.g - 0.5) * 0.1 * m.params.z);
      }
    }
    case 8: { // dark glass
      let n1 = tnoise3(lp * 60.0);
      N = sBumpW(N, vec3f(n1.r - 0.5, 0.0, n1.g - 0.5) * 0.03);
      col = m.baseColor.rgb * tint; rough = m.pbr.x; gCoat = 1.0;
    }
    default: {}
  }
  (*s).albedo = max(col, vec3f(0.0));
  (*s).roughness = clamp(rough, 0.03, 1.0);
  (*s).metallic = metal;
  (*s).normal = sToWorld(N);
  (*s).ao = ao;
}`;

const SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let room = hRoom(si.group);
  let P = si.worldPos; let lp = si.localPos;
  let N = s.normal; let V = si.V; let nv = max(dot(N, V), 1e-3);
  let Nl = sToLocal(N); let Vl = sToLocal(V);
  let rough = s.roughness;
  let diff = s.albedo * (1.0 - s.metallic);
  let f0 = mix(vec3f(0.08 * s.specular), s.albedo, s.metallic);
  var ao = s.ao * sContact(lp);
  if (view.info.x == 0u && world.render.x > 0.0) { ao *= mix(1.0, textureSampleLevel(aoTex, linearClamp, si.fragCoord * view.viewport.zw, 0.0).r, world.render.x * 0.7); }

  var c = vec3f(0.0);
  let flameW = P + sToWorld(sU[0].xyz - lp);
  // ---- candle, evaluated privately with soft shadows
  let on = sU[0].w;
  if (on > 0.001) {
    let dv = sU[0].xyz - lp; let d2 = dot(dv, dv); let dist = sqrt(d2); let L = dv / dist;
    let rad = sU[1].rgb * on * sFlicker() / (d2 + 0.006);
    var vis = 1.0;
    if (gSelf < 0.5) { vis = mix(0.25, 1.0, sShadow(lp + Nl * 0.0015)); }
    let nl = dot(Nl, L);
    if (gTrans < 0.0) {
      let w = saturate1((nl + 0.5) / 1.5);
      c += diff / PI * rad * (w * w * 0.14 + 0.02);
      c += sGGX(Nl, Vl, L, f0, max(rough, 0.1)) * rad * mix(0.25, 0.6, gCoat);
    } else {
      let lr = rad * vis * mix(1.0, ao, 0.5);
      c += diff / PI * lr * max(nl, 0.0);
      c += sGGX(Nl, Vl, L, f0, max(rough, mix(0.07, 0.34, s.metallic))) * lr * mix(1.0, 0.3 * gEnv, s.metallic);
      if (gTrans > 0.0) { c += diff * diff / PI * rad * mix(vis, 1.0, 0.5) * gTrans * (max(-nl, 0.0) * 0.8 + 0.12 + pow(saturate1(dot(Vl, -L)), 6.0) * 0.8); }
      if (gSheen > 0.0) { c += (diff + 0.1) * lr * gSheen * pow(1.0 - nv, 3.0) * saturate1(nl + 0.5) * 0.25; }
    }
    // bounce off the lit parchment and desktop
    c += diff * sU[1].rgb * on * vec3f(0.9, 0.7, 0.5) * 0.35 * saturate1(0.6 - Nl.y * 0.6) / (1.0 + d2 * 12.0) * ao;
  }
  // ---- other room lights
  let ci = clusterIndex(si.fragCoord, dot(P - view.camPos.xyz, view.camFwd.xyz));
  let cnt = min(clusterCount(ci), 16u);
  var lc = vec3f(0.0);
  for (var i = 0u; i < cnt; i++) {
    let l = clusterLight(ci, i);
    let dv = l.posRadius.xyz - P;
    if (distance(l.posRadius.xyz, flameW) < 0.08) { continue; }
    let att = lightAttenuation(l, P); if (att <= 0.0) { continue; }
    let dist = length(dv); let L = dv / max(dist, 1e-4);
    let rad = l.color.rgb * att; let nl = dot(N, L);
    lc += diff / PI * rad * max(nl, 0.0) + sGGX(N, V, L, f0, clamp(rough + l.color.w / (2.0 * max(dist, 0.1)), rough, 1.0)) * rad;
    if (gTrans > 0.0) { lc += diff / PI * rad * gTrans * max(-nl, 0.0) * 0.5; }
  }
  let share = select(1.0, 0.6, gTrans < 0.0);
  c += lc * mix(1.0, ao, 0.5) * sU[1].w * share;
  // ---- sun / moon
  let sl = world.lightDir.xyz; let snl = dot(N, sl);
  if (snl > 0.0 && world.lightColor.w < 0.5 && dot(world.lightColor.rgb, vec3f(1.0)) > 0.01) {
    let sh = sunShadow(P, si.normal, si.fragCoord);
    c += (diff / PI * snl + sGGX(N, V, sl, f0, max(rough, 0.1))) * world.lightColor.rgb * sh;
  }
  // ---- ambient, matching the halls room model
  let r2 = hR(room, 2u); let r3 = hR(room, 3u); let r5 = hR(room, 5u); let r6 = hR(room, 6u); let r7 = hR(room, 7u);
  let wdir = normalize(vec3f(r6.x, 0.35, r6.y) + vec3f(1e-4, 0, 0));
  let amb = mix(r3.rgb, r2.rgb, N.y * 0.5 + 0.5) + r5.rgb * r7.y * saturate1(dot(N, wdir) * 0.6 + 0.4) + ambientDiffuse(P, N, 1.0);
  c += diff * amb * ao * sU[3].w * share;
  if (gTrans > 0.0) { c += diff * amb * gTrans * 0.3 * ao; }
  if (gSheen > 0.0) { c += (diff + 0.03) * gSheen * pow(1.0 - nv, 4.0) * amb * ao; }
  // ---- reflections
  let Rl = reflect(-Vl, Nl);
  let glow = hR(room, 4u).rgb;
  let envW = sEnvAB(f0, rough, nv) * max(max(s.metallic, gCoat), 1.0 - smoothstep(0.35, 0.75, rough));
  if (max(envW.r, max(envW.g, envW.b)) > 0.002) {
    let so = saturate1(ao * 1.2 - 0.1 + (1.0 - rough) * 0.15);
    var env = sEnv(lp, Rl, rough, amb, glow);
    // reflection of the flame itself as an emissive teardrop
    if (on > 0.001 && gSelf < 0.5) {
      let fc = sU[0].xyz + vec3f(0.0, 0.004, 0.0);
      let tc = fc - lp; let tca = dot(tc, Rl);
      if (tca > 0.0) {
        var o = Rl * tca - tc; o.y *= 0.45;
        let dd = length(o); let fr = 0.006 + rough * rough * tca * 1.5;
        let k = (1.0 - smoothstep(fr * 0.3, fr * 1.3, dd)) * min(1.0, 0.00008 / (fr * fr));
        env += vec3f(1.0, 0.6, 0.25) * k * 30.0 * on * sFlicker();
      }
    }
    c += env * envW * so * gEnv;
  }
  c += gGlow;
  return vec4f(applyFog(c, P), 1.0);
}`;

/** Box-filtered mip chain, packed one level after another. */
function chain(base, w, h, c) {
  let total = 0; for (let a = w, b = h; ; a = Math.max(1, a >> 1), b = Math.max(1, b >> 1)) { total += a * b * c; if (a === 1 && b === 1) break; }
  const out = new Uint8Array(total); out.set(base);
  let o = 0;
  while (w > 1 || h > 1) {
    const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), n = o + w * h * c, row = w * c;
    for (let y = 0; y < nh; y++) {
      const r0 = o + Math.min(h - 1, y * 2) * row, r1 = o + Math.min(h - 1, y * 2 + 1) * row;
      for (let x = 0; x < nw; x++) {
        const x0 = Math.min(w - 1, x * 2) * c, x1 = Math.min(w - 1, x * 2 + 1) * c, d = n + (y * nw + x) * c;
        for (let k = 0; k < c; k++) out[d + k] = (out[r0 + x0 + k] + out[r0 + x1 + k] + out[r1 + x0 + k] + out[r1 + x1 + k] + 2) >> 2;
      }
    }
    o = n; w = nw; h = nh;
  }
  return out;
}

/** Paint one layer. rg = ink and red ink; wet = the strip of rows holding fresh ink. */
export function bakeInk(i) {
  const g = new OffscreenCanvas(S, S).getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'lighter';
  [paintLayer0, paintLayer1][i](g);
  const d = g.getImageData(0, 0, S, S).data, rg = new Uint8Array(S * S * 2);
  let top = S;
  for (let p = 0, q = 0; p < d.length; p += 4, q += 2) { rg[q] = d[p]; rg[q + 1] = d[p + 1]; if (d[p + 2] && top === S) top = (p >> 2) / S | 0; }
  const out = { rg: chain(rg, S, S, 2), top: S };
  if (i === 0) {
    // keep a power-of-two strip at the bottom, with a margin above the first wet row
    let h = 512; while (h < S && S - h > top - 64) h *= 2;
    const y0 = S - h, wet = new Uint8Array(S * h);
    for (let p = 0; p < wet.length; p++) wet[p] = d[(y0 * S + p) * 4 + 2];
    out.wet = chain(wet, S, h, 1); out.top = y0;
  }
  return out;
}
const job = () => ['ink', import.meta.url, 'bakeInk', bakeInk, [[0], [1]]];
export const prewarmDeskArt = () => { if (typeof OffscreenCanvas !== 'undefined') startPaint(...job()); };

export function createDeskArt(W) {
  if (!W._stuArt) W._stuArt = makeDeskArt(W);
  return W._stuArt;
}
async function makeDeskArt(W) {
  const ctx = W.ctx, { gpu, renderer, materials } = ctx;
  const U = GPUTextureUsage, usage = U.TEXTURE_BINDING | U.COPY_DST;
  const blank = gpu.createTexture({ label: 'stu.ink0', size: [1, 1, 2], format: 'rg8unorm', usage });
  const blankV = blank.createView({ dimension: '2d-array' }), blankW = blank.createView({ dimension: '2d', arrayLayerCount: 1 });
  const data = new Float32Array(NU * 4);
  const buf = gpu.createBuffer({ label: 'stu.u', size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const smp = gpu.device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
  const M = W.mats;
  const pending = renderer.createShader({
    name: 'stu_desk', code: CODE, vertex: 'fn customVertex(v: ptr<function, VertexData>) {}', surface: SURF, shade: SHADE,
    bindings: [{ type: 'storage', resource: M.buf }, { type: 'textureArray', resource: blankV }, { type: 'sampler', resource: smp }, { type: 'uniform', resource: buf }, { type: 'texture', resource: blankW }],
  });
  const [shader, px] = await Promise.all([pending, takePaint(...job())]);
  const api = { ok: !shader.failed, shader, data, tex: null };
  api.mat = (name, mode, d = {}) => {
    const full = 'stu_d_' + name;
    if (!M.ids.has(full)) {
      const p = d.p || [];
      M.ids.set(full, materials.register('halls_' + full, { interior: true, shader, castShadow: false, roughness: 0.6, specular: 0.5, ...d, params: [mode, p[0] || 0, p[1] || 0, p[2] || 0] }));
    }
    return full;
  };
  api.set = (i, a, b = 0, c = 0, d = 0) => { data[i * 4] = a; data[i * 4 + 1] = b; data[i * 4 + 2] = c; data[i * 4 + 3] = d; };
  api.flush = () => gpu.write(buf, data);
  api.attach = () => {};
  if (!api.ok || !shader.setBinding) return api;

  const wh = S - px[0].top;
  api.set(WETU, px[0].top / S, S / wh);
  api.flush();
  let drop = budgetFor(M.quality).ink, wetT = null;
  const levels = (w, h) => Math.log2(Math.max(w, h)) + 1;
  const upload = (texture, src, w, h, c, layer) => {
    let o = 0;
    for (let m = 0, n = levels(w, h); m < n; m++) {
      const a = Math.max(1, w >> m), b = Math.max(1, h >> m), len = a * b * c;
      if (m >= drop) gpu.device.queue.writeTexture({ texture, mipLevel: m - drop, origin: [0, 0, layer] }, src, { offset: o, bytesPerRow: a * c }, [a, b, 1]);
      o += len;
    }
  };
  const bind = (a, b) => { shader.bindings[1] = a; shader.bindings[4] = b; shader.bindGroup = shader.makeBindGroup(shader.bindings); };
  const load = () => {
    if (api.tex) return;
    api.tex = gpu.createTexture({ label: 'stu.ink', size: [S >> drop, S >> drop, 2], format: 'rg8unorm', mipLevelCount: levels(S, S) - drop, usage });
    wetT = gpu.createTexture({ label: 'stu.inkwet', size: [S >> drop, wh >> drop], format: 'r8unorm', mipLevelCount: levels(S, wh) - drop, usage });
    px.forEach((l, i) => upload(api.tex, l.rg, S, S, 2, i));
    upload(wetT, px[0].wet, S, wh, 1, 0);
    bind(api.tex.createView({ dimension: '2d-array' }), wetT.createView());
  };
  const unload = () => { if (!api.tex) return; bind(blankV, blankW); api.tex.destroy(); wetT.destroy(); api.tex = wetT = null; };
  M.onQuality?.push((B) => { if (B.ink === drop) return; const was = !!api.tex; unload(); drop = B.ink; if (was) load(); });

  // The ink lives on the GPU only while the desk can be drawn. It is uploaded before the frame that needs it.
  api.attach = (batch) => {
    if (!renderer.onBeforeRender) { load(); return; }
    let idle = 0;
    renderer.onBeforeRender(() => {
      if (batch.visible) { idle = 0; load(); }
      else if (api.tex && ++idle > (ctx.isCapture ? 0 : 600)) unload();
    });
  };
  return api;
}

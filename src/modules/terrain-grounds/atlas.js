// Canvas-painted atlas: foliage cards, heraldic masks and painted signs.
import { rng } from '../../engine/math.js';

const W = 4096, HMAX = 4096;

export const SIGNS = {
  three_broomsticks: ['The Three Broomsticks', '#2a1c12', '#d9b56a', 'broom'],
  honeydukes: ['Honeydukes', '#5a2a3a', '#f0d9a8', 'sweet'],
  hogs_head: ["The Hog's Head", '#241c16', '#b8a888', 'hog'],
  post_office: ['Post Office', '#1e2a3a', '#e0d0a0', 'owl'],
  zonkos: ["Zonko's Joke Shop", '#6a2a14', '#f2d060', 'star'],
  dervish: ['Dervish and Banges', '#1f3328', '#d8c890', 'gear'],
  scrivenshafts: ["Scrivenshaft's Quills", '#2c2438', '#e6dcc0', 'quill'],
  puddifoots: ["Madam Puddifoot's", '#7a4a52', '#fbe8e0', 'cup'],
  gladrags: ['Gladrags Wizardwear', '#233a44', '#e8d8b0', 'hat'],
  tomes: ['Tomes and Scrolls', '#3a2416', '#dcc08a', 'book'],
  dogweed: ['Dogweed and Deathcap', '#26301c', '#c8d0a0', 'leaf'],
  station: ['HOGSMEADE', '#1c2a24', '#e8e0c8', ''],
  waiting: ['Waiting Room', '#1c2a24', '#e8e0c8', ''],
  wayout: ['Way Out', '#1c2a24', '#e8e0c8', ''],
  gh1: ['Greenhouse One', '#22302a', '#e6dcc0', ''],
  gh2: ['Greenhouse Two', '#22302a', '#e6dcc0', ''],
  gh3: ['Greenhouse Three', '#3a1a14', '#e6c8a0', ''],
  gh4: ['Greenhouse Four', '#22302a', '#e6dcc0', ''],
  danger: ['Dangerous Plants', '#4a1610', '#e8d8b8', ''],
  keepout: ['Keep Out', '#3a2c20', '#cfc0a0', ''],
  gryffindor: ['Gryffindor', '#5a1410', '#e0b050', ''],
  slytherin: ['Slytherin', '#14301f', '#c8ccd0', ''],
  ravenclaw: ['Ravenclaw', '#18264a', '#c89860', ''],
  hufflepuff: ['Hufflepuff', '#1e1a14', '#e0b840', ''],
  brooms: ['Broomshed', '#3a2c20', '#d8c8a8', ''],
  p_castle: ['Castle', '#4a3a2a', '#e8dcc0', ''],
  p_hogsmeade: ['Hogsmeade', '#4a3a2a', '#e8dcc0', ''],
  p_pitch: ['Quidditch Pitch', '#4a3a2a', '#e8dcc0', ''],
  p_lake: ['The Lake', '#4a3a2a', '#e8dcc0', ''],
  p_hut: ["Keeper's Hut", '#4a3a2a', '#e8dcc0', ''],
  p_green: ['Greenhouses', '#4a3a2a', '#e8dcc0', ''],
  p_station: ['Station', '#4a3a2a', '#e8dcc0', ''],
  p_boats: ['To the Boats', '#4a3a2a', '#e8dcc0', ''],
  p_forest: ['Forest - Keep Out', '#4a2a20', '#e8c8b0', ''],
  p_paddock: ['Paddock', '#4a3a2a', '#e8dcc0', ''],
  loco: ['Caledon Wyrm', '#5a1010', '#e8c070', ''],
  score: ['120  :  90', '#1a1a18', '#e8e0c8', ''],
};

function leaf(g, x, y, len, wid, ang, fill, vein) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.fillStyle = fill; g.beginPath(); g.moveTo(0, 0);
  g.bezierCurveTo(len * 0.25, -wid, len * 0.7, -wid * 0.8, len, 0);
  g.bezierCurveTo(len * 0.7, wid * 0.8, len * 0.25, wid, 0, 0); g.fill();
  if (vein) {
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.25, wid, len * 0.7, wid * 0.8, len, 0); g.fill();
    g.strokeStyle = vein; g.lineWidth = Math.max(1, wid * 0.08); g.beginPath(); g.moveTo(0, 0); g.lineTo(len * 0.95, 0); g.stroke();
  }
  g.restore();
}
const grey = (v, r = 1, gg = 1, b = 1) => `rgb(${Math.min(255, v * r) | 0},${Math.min(255, v * gg) | 0},${Math.min(255, v * b) | 0})`;

// Foliage cards are painted near-neutral so materials can tint them. Canvas y=0 is the top (v=1).
const FOLIAGE = {
  willow(g, w, h, R) {
    // strands fan out from a narrow attachment so the card never shows a straight top edge
    for (let s = 0; s < 11; s++) {
      const sp = (s / 10 - 0.5) * 2 + R.range(-0.1, 0.1), x0 = w / 2 + sp * w * 0.08, x1 = w / 2 + sp * w * 0.4, y0 = R.range(0, 60) + Math.abs(sp) * 60;
      const len = h * R.range(0.55, 0.97) * (1 - Math.abs(sp) * 0.3), ph = R() * 6, amp = R.range(5, 14);
      const pts = []; for (let y = y0; y <= len; y += 9) { const t = (y - y0) / (len - y0); pts.push([x0 + (x1 - x0) * (1 - Math.exp(-t * 5)) + Math.sin(y * 0.012 + ph) * amp * t, y]); }
      g.strokeStyle = grey(110, 1.2, 1, 0.7); g.lineWidth = 3; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke();
      for (let i = 1; i < pts.length; i++) {
        const [px, py] = pts[i], side = i % 2 ? 1 : -1, v = R.range(130, 250), t = i / pts.length;
        if (R() < 0.15) continue;
        leaf(g, px, py, R.range(30, 50) * (1 - t * 0.4), R.range(5, 8), Math.PI / 2 + side * R.range(0.25, 0.75), grey(v, 1, 1, R.range(0.85, 1)), 'rgba(255,255,255,0.2)');
      }
    }
  },
  spray(g, w, h, R) { // rounded fountain of willow foliage
    for (let s = 0; s < 46; s++) {
      const a = -Math.PI / 2 + R.range(-1.5, 1.5), L = w * R.range(0.25, 0.45), x0 = w / 2 + R.range(-30, 30), y0 = h * 0.62;
      let x = x0, y = y0, vx = Math.cos(a), vy = Math.sin(a); const n = 16, st = L / n * 1.3;
      for (let i = 0; i < n; i++) {
        x += vx * st; y += vy * st; vy += 0.16; vx *= 0.97;
        if (x < 20 || x > w - 20 || y > h - 30 || y < 15) break;
        const dir = Math.atan2(vy, vx), v = 110 + (s / 46) * 110 + R.range(-20, 25);
        for (const sd of [-1, 1]) leaf(g, x, y, R.range(26, 42), R.range(5, 7), dir + sd * R.range(0.3, 0.8), grey(v, 1, 1, 0.92));
      }
    }
  },
  broad(g, w, h, R) {
    const cx = w / 2, cy = h / 2;
    for (let b = 0; b < 9; b++) {
      const a = (b / 9) * 6.283 + R() * 0.5, L = w * R.range(0.25, 0.4);
      g.strokeStyle = grey(90, 1.3, 1, 0.7); g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L); g.stroke();
    }
    for (let i = 0; i < 260; i++) {
      const a = R() * 6.283, r = Math.sqrt(R()) * w * 0.38 * (0.8 + 0.2 * Math.sin(a * 5));
      const v = 110 + (i / 260) * 130 + R.range(-20, 15);
      leaf(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, R.range(40, 64), R.range(13, 20), a + R.range(-1, 1), grey(v, R.range(0.9, 1.1), 1, 0.9), 'rgba(255,255,240,0.25)');
    }
  },
  ivy(g, w, h, R) {
    for (let i = 0; i < 150; i++) {
      const a = R() * 6.283, r = Math.sqrt(R()) * w * 0.4;
      const x = w / 2 + Math.cos(a) * r, y = h / 2 + Math.sin(a) * r, s = R.range(18, 30), v = 120 + (i / 150) * 120;
      g.save(); g.translate(x, y); g.rotate(R() * 6.28); g.fillStyle = grey(v, 0.95, 1, 0.95);
      g.beginPath(); for (let k = 0; k <= 10; k++) { const t = (k / 10) * 6.283, rr = s * (k % 2 ? 0.6 : 1.15); g.lineTo(Math.cos(t) * rr, Math.sin(t) * rr); } g.fill();
      g.strokeStyle = 'rgba(255,255,230,0.3)'; g.lineWidth = 1.5; g.beginPath(); for (let k = 0; k < 10; k += 2) { const t = (k / 10) * 6.283; g.moveTo(0, 0); g.lineTo(Math.cos(t) * s, Math.sin(t) * s); } g.stroke();
      g.restore();
    }
  },
  fern(g, w, h, R) {
    const cx = w / 2;
    g.strokeStyle = grey(170); g.lineWidth = 5; g.beginPath(); g.moveTo(cx, h); g.lineTo(cx, 10); g.stroke();
    for (let i = 0; i < 34; i++) {
      const t = i / 34, y = h - 30 - t * (h - 50), L = (w * 0.48) * Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) + 8;
      for (const s of [-1, 1]) {
        const a = s > 0 ? -0.35 : Math.PI + 0.35;
        for (let k = 0; k < 9; k++) {
          const d = (k / 9) * L, px = cx + Math.cos(a) * d, py = y + Math.sin(a) * d, ll = 16 * (1 - k / 11) + 5;
          leaf(g, px, py, ll, 6, a - 0.9, grey(R.range(170, 240))); leaf(g, px, py, ll, 6, a + 0.9, grey(R.range(150, 220)));
        }
      }
    }
  },
  grass(g, w, h, R) {
    for (let i = 0; i < 110; i++) {
      const x = w * (0.5 + R.gauss() * 0.22), L = h * R.range(0.35, 0.97), bend = R.range(-0.3, 0.3) * w + (x - w / 2) * 0.6, bw = R.range(4, 8);
      g.fillStyle = grey(R.range(130, 250), R.range(0.95, 1.15), 1, 0.85);
      g.beginPath(); g.moveTo(x - bw, h); g.quadraticCurveTo(x + bend * 0.2 - bw, h - L * 0.6, x + bend, h - L); g.quadraticCurveTo(x + bend * 0.2 + bw, h - L * 0.6, x + bw, h); g.fill();
    }
  },
  flowers(g, w, h, R) {
    for (let i = 0; i < 70; i++) leaf(g, w * R.range(0.1, 0.9), h * R.range(0.55, 1), R.range(40, 70), 12, -Math.PI / 2 + R.range(-1, 1), grey(R.range(110, 170), 0.6, 1, 0.45));
    for (let i = 0; i < 26; i++) {
      const x = w * R.range(0.12, 0.88), y = h * R.range(0.12, 0.65), r = R.range(14, 24);
      g.strokeStyle = grey(120, 0.6, 1, 0.4); g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + R.range(-20, 20), h); g.stroke();
      g.fillStyle = grey(R.range(210, 255));
      for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * 1.047) * r * 0.6, y + Math.sin(k * 1.047) * r * 0.6, r * 0.55, r * 0.35, k * 1.047, 0, 7); g.fill(); }
      g.fillStyle = 'rgb(230,170,60)'; g.beginPath(); g.arc(x, y, r * 0.3, 0, 7); g.fill();
    }
  },
  twigs(g, w, h, R) {
    const br = (x, y, a, L, wd, d) => {
      const x2 = x + Math.cos(a) * L, y2 = y + Math.sin(a) * L;
      g.strokeStyle = grey(R.range(150, 230)); g.lineWidth = wd; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke();
      if (d > 0) for (let i = 0; i < 3; i++) br(x + (x2 - x) * (0.5 + i * 0.25), y + (y2 - y) * (0.5 + i * 0.25), a + R.range(-0.7, 0.7), L * 0.65, wd * 0.65, d - 1);
    };
    br(w / 2, h, -Math.PI / 2, h * 0.35, 10, 4);
  },
  withy(g, w, h, R) { // bare willow whips
    for (let s = 0; s < 16; s++) {
      const x = w * (0.08 + 0.84 * R()), len = h * R.range(0.5, 0.99), ph = R() * 6, x0 = w / 2 + (x - w / 2) * 0.2;
      g.strokeStyle = grey(R.range(160, 250)); g.lineWidth = R.range(3, 6); g.beginPath();
      for (let y = 0; y <= len; y += 10) g.lineTo(x0 + (x - x0) * (1 - Math.exp(-y / 150)) + Math.sin(y * 0.01 + ph) * 14 * (y / h), y); g.stroke();
    }
  },
  bigleaf(g, w, h, R) {
    const cx = w / 2;
    const grd = g.createLinearGradient(0, 0, w, 0); grd.addColorStop(0, grey(170)); grd.addColorStop(0.5, grey(240)); grd.addColorStop(1, grey(160));
    g.fillStyle = grd; g.beginPath(); g.moveTo(cx, h - 20);
    g.bezierCurveTo(w * 1.15, h * 1.05, w * 1.05, h * 0.3, cx, 6); g.bezierCurveTo(-w * 0.05, h * 0.3, -w * 0.15, h * 1.05, cx, h - 20); g.fill();
    g.strokeStyle = 'rgba(255,255,230,0.6)'; g.lineWidth = 7; g.beginPath(); g.moveTo(cx, h); g.lineTo(cx, 20); g.stroke();
    g.lineWidth = 3;
    for (let i = 1; i < 10; i++) { const y = h - i * h * 0.09, L = w * 0.36 * Math.sin((i / 10) * Math.PI); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx, y); g.quadraticCurveTo(cx + s * L * 0.6, y - 20, cx + s * L, y - 80); g.stroke(); } }
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(60,60,40,0.12)'; g.beginPath(); g.arc(cx + R.range(-0.3, 0.3) * w, h * R.range(0.3, 0.85), R.range(5, 20), 0, 7); g.fill(); }
  },
  palm(g, w, h, R) {
    const cx = w / 2; g.strokeStyle = grey(200); g.lineWidth = 8; g.beginPath(); g.moveTo(cx, h); g.lineTo(cx, 20); g.stroke();
    for (let i = 0; i < 30; i++) { const t = i / 30, y = h - 40 - t * (h - 80), L = w * 0.55 * Math.sin(Math.min(1, t + 0.15) * Math.PI) + 20;
      for (const s of [-1, 1]) leaf(g, cx, y, L, 11, s > 0 ? -0.7 : Math.PI + 0.7, grey(R.range(170, 250)), 'rgba(255,255,255,0.3)'); }
  },
  vine(g, w, h, R) {
    for (let s = 0; s < 4; s++) {
      const x0 = w * (0.2 + s * 0.2), ph = R() * 6, len = h * R.range(0.7, 0.97);
      g.strokeStyle = grey(120, 0.9, 1, 0.7); g.lineWidth = 5; g.beginPath();
      for (let y = 0; y < len; y += 8) g.lineTo(x0 + Math.sin(y * 0.02 + ph) * 25, y); g.stroke();
      for (let y = 10; y < len; y += 22) { const x = x0 + Math.sin(y * 0.02 + ph) * 25; leaf(g, x, y, R.range(36, 56) * (1 - (y / h) * 0.4), 16, Math.PI / 2 + (R() < 0.5 ? -1 : 1) * R.range(0.5, 1.2), grey(R.range(150, 250)), 'rgba(255,255,255,0.3)'); }
    }
  },
  herbs(g, w, h, R) {
    for (let i = 0; i < 40; i++) {
      const a = -Math.PI / 2 + R.range(-1.1, 1.1), L = h * R.range(0.4, 0.9), x = w / 2 + R.range(-40, 40);
      g.strokeStyle = grey(140); g.lineWidth = 3; g.beginPath(); g.moveTo(x, h); g.lineTo(x + Math.cos(a) * L, h + Math.sin(a) * L); g.stroke();
      for (let k = 3; k < 12; k++) { const d = (k / 12) * L; leaf(g, x + Math.cos(a) * d, h + Math.sin(a) * d, 30, 10, a + (k % 2 ? 0.8 : -0.8), grey(R.range(150, 250))); }
    }
  },
  yew(g, w, h, R) {
    for (let i = 0; i < 900; i++) {
      const a = R() * 6.283, r = Math.sqrt(R()) * w * 0.42;
      leaf(g, w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r, R.range(22, 36), 5, R() * 6.28, grey(100 + (i / 900) * 150));
    }
  },
};

// Heraldry masks: red = secondary colour, green = accent, blue = dark detail. Alpha = cloth shape.
function heraldry(g, w, h, house) {
  g.fillStyle = 'rgb(0,0,0)';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(w / 2, h * 0.86); g.lineTo(0, h); g.closePath(); g.fill();
  g.save(); g.clip();
  const S = 'rgb(255,0,0)', A = 'rgb(0,255,0)', D = 'rgb(0,0,255)';
  g.strokeStyle = S; g.lineWidth = w * 0.05; g.strokeRect(w * 0.07, -10, w * 0.86, h * 1.2);
  g.beginPath(); g.moveTo(0, h * 0.93); g.lineTo(w / 2, h * 0.79); g.lineTo(w, h * 0.93); g.stroke();
  g.fillStyle = S; g.fillRect(0, h * 0.04, w, h * 0.035);
  const cx = w / 2, cy = h * 0.4, s = w * 0.3;
  // shield
  const shield = (k) => { g.beginPath(); g.moveTo(cx - s * k, cy - s * 1.1 * k); g.lineTo(cx + s * k, cy - s * 1.1 * k); g.lineTo(cx + s * k, cy + s * 0.2 * k); g.quadraticCurveTo(cx + s * k, cy + s * k, cx, cy + s * 1.45 * k); g.quadraticCurveTo(cx - s * k, cy + s * k, cx - s * k, cy + s * 0.2 * k); g.closePath(); };
  g.fillStyle = S; shield(1.12); g.fill(); g.fillStyle = 'rgb(0,0,0)'; shield(1); g.fill();
  g.save(); shield(1); g.clip(); g.fillStyle = S; g.strokeStyle = S; g.lineCap = 'round'; g.lineJoin = 'round';
  const P = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](cx + x * s, cy + y * s)); g.closePath(); g.fill(); };
  const E = (x, y, rx, ry, r = 0) => { g.beginPath(); g.ellipse(cx + x * s, cy + y * s, rx * s, ry * s, r, 0, 7); g.fill(); };
  const Ln = (pts, lw) => { g.lineWidth = lw * s; g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](cx + x * s, cy + y * s)); g.stroke(); };
  if (house === 0) { // rampant lion
    E(0.05, 0.15, 0.24, 0.5, 0.35); E(-0.12, -0.5, 0.3, 0.3);
    for (let i = 0; i < 12; i++) { const a = i * 0.52; P([[-0.12 + Math.cos(a - 0.3) * 0.25, -0.5 + Math.sin(a - 0.3) * 0.25], [-0.12 + Math.cos(a) * 0.45, -0.5 + Math.sin(a) * 0.45], [-0.12 + Math.cos(a + 0.3) * 0.25, -0.5 + Math.sin(a + 0.3) * 0.25]]); }
    P([[-0.3, -0.65], [-0.62, -0.55], [-0.6, -0.42], [-0.3, -0.38]]);
    Ln([[-0.1, -0.2], [-0.5, -0.25], [-0.7, -0.05]], 0.15); Ln([[-0.05, 0.0], [-0.45, 0.15], [-0.65, 0.3]], 0.15);
    Ln([[0.1, 0.5], [-0.25, 0.7], [-0.4, 1.05]], 0.17); Ln([[0.25, 0.5], [0.45, 0.8], [0.3, 1.1]], 0.17);
    Ln([[0.25, 0.5], [0.7, 0.3], [0.6, -0.2], [0.75, -0.6]], 0.09); E(0.75, -0.65, 0.1, 0.14);
    g.fillStyle = D; E(-0.3, -0.56, 0.05, 0.04);
  } else if (house === 1) { // serpent
    g.lineWidth = 0.2 * s; g.beginPath(); g.moveTo(cx - 0.3 * s, cy - 0.6 * s);
    g.bezierCurveTo(cx + 0.9 * s, cy - 0.9 * s, cx + 0.7 * s, cy, cx, cy); g.bezierCurveTo(cx - 0.8 * s, cy, cx - 0.7 * s, cy + 0.7 * s, cx, cy + 0.65 * s); g.stroke();
    g.lineWidth = 0.1 * s; g.beginPath(); g.moveTo(cx, cy + 0.65 * s); g.quadraticCurveTo(cx + 0.6 * s, cy + 0.6 * s, cx + 0.1 * s, cy + 1.15 * s); g.stroke();
    E(-0.38, -0.58, 0.24, 0.16, -0.2); Ln([[-0.6, -0.52], [-0.8, -0.45], [-0.88, -0.52]], 0.04);
    g.fillStyle = D; E(-0.42, -0.62, 0.05, 0.04);
  } else if (house === 2) { // eagle displayed
    E(0, 0.1, 0.2, 0.45); E(0.02, -0.5, 0.17, 0.17); P([[-0.1, -0.58], [-0.4, -0.48], [-0.1, -0.42]]);
    for (const k of [-1, 1]) {
      P([[0.1 * k, -0.2], [0.5 * k, -0.75], [0.95 * k, -0.85], [0.8 * k, -0.2], [0.15 * k, 0.25]]);
      for (let i = 0; i < 5; i++) Ln([[(0.3 + i * 0.12) * k, -0.1 - i * 0.1], [(0.45 + i * 0.13) * k, 0.55 - i * 0.16]], 0.1);
      Ln([[0.1 * k, 0.4], [0.4 * k, 0.75]], 0.1);
    }
    P([[-0.1, 0.4], [0.1, 0.4], [0.3, 1.1], [0, 1.0], [-0.3, 1.1]]);
  } else { // badger
    g.fillRect(cx - s, cy - s * 1.2, s, s * 1.3); g.fillRect(cx, cy + s * 0.1, s, s * 1.5);
    g.fillStyle = 'rgb(0,0,0)'; E(0, 0.1, 0.72, 0.72);
    g.fillStyle = A; E(0.05, 0.2, 0.5, 0.3, -0.15); P([[-0.3, 0.0], [-0.68, 0.22], [-0.3, 0.38]]);
    for (const x of [-0.25, -0.05, 0.25, 0.42]) { g.strokeStyle = A; Ln([[x, 0.35], [x - 0.05, 0.62]], 0.12); }
    g.strokeStyle = D; Ln([[-0.6, 0.2], [-0.25, 0.1]], 0.07);
  }
  g.restore();
  g.fillStyle = S;
  for (let i = 0; i < 3; i++) { const y = h * (0.64 + i * 0.045); g.beginPath(); g.moveTo(w * 0.25, y); g.lineTo(cx, y + h * 0.03); g.lineTo(w * 0.75, y); g.lineTo(w * 0.75, y + h * 0.018); g.lineTo(cx, y + h * 0.048); g.lineTo(w * 0.25, y + h * 0.018); g.fill(); }
  g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * 0.628, r = i % 2 ? w * 0.04 : w * 0.1; g.lineTo(cx + Math.cos(a) * r, h * 0.15 + Math.sin(a) * r); } g.fill();
  g.restore();
}

function icon(g, kind, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 0.1; g.lineCap = 'round'; g.lineJoin = 'round';
  const L = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const C = (a, b, r) => { g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); };
  const Pg = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
  switch (kind) {
    case 'broom': for (const a of [-0.5, 0, 0.5]) { g.save(); g.rotate(a); L(0, -0.9, 0, 0.3); Pg(-0.08, 0.25, 0.08, 0.25, 0.25, 0.9, -0.25, 0.9); g.restore(); } break;
    case 'sweet': C(0, 0, 0.4); Pg(0.3, 0, 0.9, -0.4, 0.9, 0.4); Pg(-0.3, 0, -0.9, -0.4, -0.9, 0.4); break;
    case 'hog': g.beginPath(); g.ellipse(0, -0.1, 0.6, 0.55, 0, 0, 7); g.fill(); g.fillRect(-0.3, 0.2, 0.6, 0.55); Pg(-0.5, -0.4, -0.7, -0.9, -0.2, -0.6); Pg(0.5, -0.4, 0.7, -0.9, 0.2, -0.6); L(-0.3, 0.6, -0.6, 0.4, -0.6, 0.1); L(0.3, 0.6, 0.6, 0.4, 0.6, 0.1); break;
    case 'owl': g.beginPath(); g.ellipse(0, 0.2, 0.5, 0.65, 0, 0, 7); g.fill(); C(0, -0.4, 0.45); Pg(-0.45, -0.5, -0.45, -0.95, -0.1, -0.75); Pg(0.45, -0.5, 0.45, -0.95, 0.1, -0.75); g.fillStyle = '#1e2a3a'; C(-0.18, -0.42, 0.12); C(0.18, -0.42, 0.12); break;
    case 'star': g.beginPath(); for (let i = 0; i < 10; i++) { const a = -1.57 + i * 0.628, r = i % 2 ? 0.38 : 0.9; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); break;
    case 'gear': g.lineWidth = 0.25; g.beginPath(); g.arc(0, 0, 0.5, 0, 7); g.stroke(); for (let i = 0; i < 8; i++) { g.rotate(0.785); g.fillRect(-0.12, 0.55, 0.24, 0.3); } break;
    case 'quill': g.beginPath(); g.moveTo(-0.6, 0.8); g.quadraticCurveTo(-0.6, -0.6, 0.7, -0.9); g.quadraticCurveTo(0.5, 0.3, -0.6, 0.8); g.fill(); break;
    case 'cup': Pg(-0.6, -0.3, 0.4, -0.3, 0.3, 0.5, -0.5, 0.5); g.beginPath(); g.arc(0.45, 0.05, 0.22, -1.5, 1.5); g.stroke(); L(-0.8, 0.7, 0.6, 0.7); L(-0.2, -0.5, -0.1, -0.9); L(0.1, -0.5, 0.2, -0.85); break;
    case 'hat': Pg(-0.9, 0.6, 0.9, 0.6, 0.4, 0.4, 0.2, -0.9, -0.4, 0.4); break;
    case 'book': Pg(-0.85, -0.6, -0.05, -0.45, -0.05, 0.7, -0.85, 0.55); Pg(0.85, -0.6, 0.05, -0.45, 0.05, 0.7, 0.85, 0.55); break;
    case 'leaf': g.beginPath(); g.arc(0, 0, 0.8, Math.PI, 0); g.fill(); g.fillRect(-0.18, 0, 0.36, 0.8); break;
  }
  g.restore();
}

function sign(g, w, h, [text, bg, fg, ic], R) {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,240,220'},${R.range(0.02, 0.07)})`; g.fillRect(0, R() * h, w, R.range(1, 5)); }
  g.strokeStyle = fg; g.globalAlpha = 0.7; g.lineWidth = 3; g.strokeRect(8, 8, w - 16, h - 16); g.globalAlpha = 1;
  let x0 = 24, x1 = w - 24;
  if (ic) { icon(g, ic, 62, h / 2, 36, fg); x0 = 112; }
  let fs = h * 0.56; const font = (f) => `bold ${f}px Georgia, 'Times New Roman', serif`;
  g.font = font(fs); const tw = g.measureText(text).width; if (tw > x1 - x0) { fs *= (x1 - x0) / tw; g.font = font(fs); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillText(text, (x0 + x1) / 2 + 2, h / 2 + 5);
  g.fillStyle = fg; g.fillText(text, (x0 + x1) / 2, h / 2 + 3);
  for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(30,22,15,${R.range(0.05, 0.25)})`; g.fillRect(R() * w, R() * h, R.range(1, 8), R.range(1, 3)); }
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(0,0,0,0.25)'); gr.addColorStop(0.3, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(20,15,10,0.3)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
}

function hanging(g, w, h, [text, bg, fg, ic], R) {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(12, 12, w - 24, h - 24); g.lineWidth = 2; g.strokeRect(22, 22, w - 44, h - 44);
  icon(g, ic, w / 2, h * 0.42, w * 0.28, fg);
  const t = text.replace(/^The /, '').split(' ').slice(0, 2).join(' ');
  let fs = 30; g.font = `bold ${fs}px Georgia, serif`; const tw = g.measureText(t).width; if (tw > w - 60) { fs *= (w - 60) / tw; g.font = `bold ${fs}px Georgia, serif`; }
  g.fillStyle = fg; g.textAlign = 'center'; g.fillText(t, w / 2, h * 0.84);
  for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(20,15,10,${R.range(0.05, 0.2)})`; g.fillRect(R() * w, R() * h, R.range(1, 6), R.range(1, 4)); }
}

function clockFace(g, w, h) {
  g.fillStyle = '#2a2622'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#d8d0bc'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.47, 0, 7); g.fill();
  g.strokeStyle = '#1a1816'; g.fillStyle = '#1a1816'; g.lineWidth = 5; g.beginPath(); g.arc(w / 2, h / 2, w * 0.44, 0, 7); g.stroke();
  const rn = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  g.font = `bold ${w * 0.09}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 - 1.5708; g.fillText(rn[i], w / 2 + Math.cos(a) * w * 0.35, h / 2 + Math.sin(a) * w * 0.35); }
  g.lineCap = 'round'; g.lineWidth = 8; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w * 0.36, h * 0.38); g.stroke();
  g.lineWidth = 5; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w * 0.72, h * 0.34); g.stroke();
}

function notice(g, w, h, R) {
  g.fillStyle = '#4a3828'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9; i++) {
    g.save(); g.translate(R.range(50, w - 50), R.range(50, h - 50)); g.rotate(R.range(-0.15, 0.15));
    const pw = R.range(60, 100), ph = R.range(70, 120); g.fillStyle = R.pick(['#cfc2a0', '#bfae88', '#d8ccb0', '#b8a080']); g.fillRect(-pw / 2, -ph / 2, pw, ph);
    g.fillStyle = 'rgba(40,30,20,0.7)'; g.fillRect(-pw * 0.35, -ph * 0.38, pw * 0.7, 8);
    for (let y = -ph * 0.2; y < ph * 0.4; y += 8) g.fillRect(-pw * 0.38, y, pw * R.range(0.4, 0.76), 3);
    g.restore();
  }
}

export const ATLAS = {};

export async function buildAtlas(ctx) {
  const cv = new OffscreenCanvas(W, HMAX), g = cv.getContext('2d', { willReadFrequently: true });
  const R = rng('grounds-atlas');
  let cx = 0, cy = 0, rowH = 0; const PAD = 8;
  const cells = [];
  const cell = (name, w, h, fill, fn) => {
    if (cx + w + PAD * 2 > W) { cx = 0; cy += rowH; rowH = 0; }
    const x = cx + PAD, y = cy + PAD; cx += w + PAD * 2; rowH = Math.max(rowH, h + PAD * 2);
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(g, w, h); g.restore();
    // uv rect with v up: [u0, v0(bottom), u1, v1(top)] in texture space (v down)
    ATLAS[name] = { u0: x / W, u1: (x + w) / W, v0: y + h, v1: y, aspect: w / h };
    cells.push({ x: x - PAD, y: y - PAD, w: w + PAD * 2, h: h + PAD * 2, fill });
  };
  for (let i = 0; i < 4; i++) cell('banner' + i, 384, 1024, [0, 0, 0], (g, w, h) => heraldry(g, w, h, i));
  cell('willow', 512, 1024, [200, 200, 190], (g, w, h) => FOLIAGE.willow(g, w, h, R));
  cell('withy', 512, 1024, [200, 200, 200], (g, w, h) => FOLIAGE.withy(g, w, h, R));
  cell('vine', 512, 1024, [190, 190, 190], (g, w, h) => FOLIAGE.vine(g, w, h, R));
  for (const k of ['spray', 'broad', 'ivy', 'fern', 'grass', 'flowers', 'twigs', 'bigleaf', 'palm', 'herbs', 'yew']) cell(k, 496, 496, k === 'flowers' ? [150, 170, 120] : [190, 190, 190], (g, w, h) => FOLIAGE[k](g, w, h, R));
  cell('broad2', 496, 496, [190, 190, 190], (g, w, h) => FOLIAGE.broad(g, w, h, R));
  cell('clock', 240, 240, [40, 38, 34], clockFace);
  cell('notice', 240, 240, [74, 56, 40], (g, w, h) => notice(g, w, h, R));
  for (const [k, s] of Object.entries(SIGNS)) if (s[3]) cell('hang_' + k, 240, 240, [50, 40, 30], (g, w, h) => hanging(g, w, h, s, R));
  for (const [k, s] of Object.entries(SIGNS)) cell('sign_' + k, 496, 112, [50, 40, 30], (g, w, h) => sign(g, w, h, s, R));
  if (cy + rowH > HMAX) throw new Error('grounds atlas overflow');
  // keep only the rows in use, rounded so every mip level stays whole
  const H = Math.min(HMAX, Math.ceil((cy + rowH) / 256) * 256);
  for (const a of Object.values(ATLAS)) { a.v0 /= H; a.v1 /= H; }

  const img = g.getImageData(0, 0, W, H).data;
  for (const c of cells) {
    const [r, gg, b] = c.fill;
    for (let y = c.y; y < c.y + c.h; y++) for (let x = c.x, o = (y * W + x) * 4; x < c.x + c.w; x++, o += 4) {
      const a = img[o + 3];
      if (a === 0) { img[o] = r; img[o + 1] = gg; img[o + 2] = b; }
    }
  }
  const gpu = ctx.gpu, mips = 9;
  const tex = gpu.createTexture({ label: 'grounds.atlas', size: [W, H, 1], format: 'rgba8unorm', mipLevelCount: mips, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_DST });
  gpu.device.queue.writeTexture({ texture: tex }, img, { bytesPerRow: W * 4 }, [W, H, 1]);
  // coverage-preserving mips so cutouts keep their density at distance
  const pipe = await gpu.compute('grounds.atlasmip', /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let d = textureDimensions(dst); if (id.x >= d.x || id.y >= d.y) { return; }
  let p = vec2i(id.xy) * 2;
  var acc = vec3f(0); var wsum = 0.0; var a = 0.0;
  for (var i = 0; i < 4; i++) { let c = textureLoad(src, p + vec2i(i & 1, i >> 1), 0); let w = c.a + 0.02; acc += c.rgb * w; wsum += w; a += c.a; }
  textureStore(dst, id.xy, vec4f(acc / wsum, min(1.0, a * 0.25 * 1.12)));
}`);
  const enc = gpu.device.createCommandEncoder(); const pass = enc.beginComputePass(); pass.setPipeline(pipe);
  for (let m = 1; m < mips; m++) {
    pass.setBindGroup(0, gpu.bindGroup(pipe, [tex.createView({ dimension: '2d', baseMipLevel: m - 1, mipLevelCount: 1 }), tex.createView({ dimension: '2d', baseMipLevel: m, mipLevelCount: 1 })]));
    pass.dispatchWorkgroups(Math.ceil((W >> m) / 8), Math.ceil((H >> m) / 8));
  }
  pass.end(); gpu.device.queue.submit([enc.finish()]);
  return tex.createView({ dimension: '2d' });
}

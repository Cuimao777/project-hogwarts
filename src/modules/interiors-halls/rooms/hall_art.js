// Woven house banners for the Great Hall, painted at load and drawn through the shared surface shader
// with a private bind group.
import { rng } from '../../../engine/math.js';
import { startPaint, takePaint } from '../paintjobs.js';
import { HOUSE } from '../art.js';

const S = 1024, TAU = Math.PI * 2;
const cv = (w = S, h = S) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const sh = (h, k) => css(rgb(h).map((v) => Math.min(255, v * k)));

// ---- minimal drawing context compatible with the heraldic beasts in art.js ----
function path(g, pts, close = true) {
  g.beginPath();
  const n = pts.length, P = (i) => pts[close ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    if (b[2] && c[2]) { g.lineTo(c[0], c[1]); continue; }
    const k1 = b[2] ? 0 : 1 / 6, k2 = c[2] ? 0 : 1 / 6;
    g.bezierCurveTo(b[0] + (c[0] - a[0]) * k1, b[1] + (c[1] - a[1]) * k1, c[0] - (d[0] - b[0]) * k2, c[1] - (d[1] - b[1]) * k2, c[0], c[1]);
  }
  if (close) g.closePath();
}
function sample(pts, n) {
  const o = [], L = pts.length, P = (i) => pts[Math.max(0, Math.min(L - 1, i))];
  for (let i = 0; i < L - 1; i++) for (let j = 0; j < n; j++) {
    const u = j / n, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    o.push([0, 1, 2].map((k) => { const A = a[k] ?? 0, B = b[k] ?? 0, C = c[k] ?? 0, D = d[k] ?? 0; return 0.5 * (2 * B + (C - A) * u + (2 * A - 5 * B + 4 * C - D) * u * u + (3 * B - A - 3 * C + D) * u * u * u); }));
  }
  o.push([...pts[L - 1]]); return o;
}
function limb(g, pts, n = 8) {
  const s = sample(pts, n), L = [], R = [];
  for (let i = 0; i < s.length; i++) {
    const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const w = Math.max(0, s[i][2]) / 2;
    L.push([s[i][0] - ty * w, s[i][1] + tx * w]); R.push([s[i][0] + ty * w, s[i][1] - tx * w]);
  }
  g.beginPath(); L.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
  const e = s[s.length - 1]; if (e[2] > 0.5) { const a = s[s.length - 2]; const an = Math.atan2(e[1] - a[1], e[0] - a[0]); g.arc(e[0], e[1], e[2] / 2, an + Math.PI / 2, an - Math.PI / 2, true); }
  for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]);
  const f = s[0]; if (f[2] > 0.5) { const a = s[1]; const an = Math.atan2(f[1] - a[1], f[0] - a[0]); g.arc(f[0], f[1], f[2] / 2, an + Math.PI / 2, an - Math.PI / 2, true); }
  g.closePath();
}
function beastCtx(g, fill, line, dark, accent) {
  const C = {
    g, fill, line, dark, accent,
    part(fn, col = fill, lw = 9) { fn(); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = line; g.lineWidth = lw; g.stroke(); g.fillStyle = col; g.fill(); },
    stroke(pts, lw = 5, col = line) { path(g, pts, false); g.strokeStyle = col; g.lineWidth = lw; g.lineCap = 'round'; g.stroke(); },
    limb(pts, col, lw) { C.part(() => limb(g, pts), col, lw); },
    poly(pts, col, lw) { C.part(() => path(g, pts), col, lw); },
    tuft(x, y, a, len, w, col = fill, bend = 0.3) {
      const c = Math.cos(a), s = Math.sin(a);
      C.limb([[x, y, w], [x + c * len * 0.5 - s * len * bend * 0.5, y + s * len * 0.5 + c * len * bend * 0.5, w * 0.8], [x + c * len - s * len * bend, y + s * len + c * len * bend, 0]], col, 6);
    },
  };
  return C;
}
function beast(g, house, cx, cy, size, pal) {
  g.save(); g.translate(cx - size / 2, cy - size / 2); g.scale(size / 1000, size / 1000);
  HOUSE[house].beast(beastCtx(g, ...pal)); g.restore();
}

// ---- ornament ----
const circ = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
function leaf(g, x, y, len, w, a) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.4, -w, len, 0); g.quadraticCurveTo(len * 0.4, w, 0, 0); g.fill(); g.restore(); }
function star(g, x, y, r, n = 8, k = 0.4, rot = -Math.PI / 2) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, rr = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }
function fleur(g, x, y, s) {
  g.save(); g.translate(x, y); g.scale(s, s);
  leaf(g, 0, 10, 60, 16, -Math.PI / 2);
  for (const d of [-1, 1]) { g.save(); g.scale(d, 1); limb(g, [[4, 8, 12], [22, -14, 14], [34, -6, 10], [30, 8, 0]]); g.fill(); leaf(g, 4, 18, 22, 7, 0.9); g.restore(); }
  g.fillRect(-18, 8, 36, 8); leaf(g, 0, 16, 22, 8, Math.PI / 2);
  g.restore();
}
function scroll(g, x, y, s, d, len = 1) {
  // curling vine
  g.save(); g.translate(x, y); g.scale(d * s, s);
  g.lineCap = 'round';
  limb(g, [[0, 0, 9], [30, 40 * len, 8], [20, 100 * len, 7], [-10, 140 * len, 6], [0, 200 * len, 5], [30, 230 * len, 3], [40, 210 * len, 0]]); g.fill();
  for (let i = 0; i < 6; i++) { const t = i / 6, yy = 20 + t * 190 * len, xx = 14 + Math.sin(t * 5) * 14; leaf(g, xx, yy, 34 - t * 12, 11, i % 2 ? 0.3 : 2.6); }
  g.restore();
}
function archPath(g, cx, top, w, bot) {
  const hw = w / 2, spr = top + w * 0.62;
  g.beginPath(); g.moveTo(cx - hw, bot); g.lineTo(cx - hw, spr);
  g.quadraticCurveTo(cx - hw, top + w * 0.18, cx, top); g.quadraticCurveTo(cx + hw, top + w * 0.18, cx + hw, spr);
  g.lineTo(cx + hw, bot); g.closePath();
}

const PAL = {
  gryffindor: { f: '#6e1612', f2: '#4a0e0e', c: '#c39a48', d: '#96702e', l: '#3a1c0c', a: '#d8c8a8', metal: 1 },
  slytherin: { f: '#1a3c2a', f2: '#10281c', c: '#aeb2ae', d: '#7e8484', l: '#1a2020', a: '#4a7a54', metal: 1 },
  ravenclaw: { f: '#1c2a52', f2: '#131c3a', c: '#a87844', d: '#7e5428', l: '#2a1a0e', a: '#c8a878', metal: 1 },
  hufflepuff: { f: '#a87c2a', f2: '#86601e', c: '#2a2520', d: '#403a32', l: '#100e0c', a: '#d6cab0', metal: 0 },
};

/** Tail profile shared with the geometry: fraction of width cut from the foot at u. */
export const TAIL = 0.42;
export const tailCut = (u) => (1 - Math.abs(u - 0.5) * 2) * TAIL;
export const ASPECT = 3;

function banner(g, m, house) {
  const P = PAL[house], R = rng('hb' + house), W = 512, H = W * ASPECT;
  const outline = (c, inset) => {
    c.beginPath(); c.moveTo(inset, inset); c.lineTo(W - inset, inset);
    for (let i = 0; i <= 20; i++) { const u = 1 - i / 20, x = inset + u * (W - 2 * inset); c.lineTo(x, H - inset * 1.3 - tailCut(x / W) * W); }
    c.closePath();
  };
  for (const [c, k] of [[g, false], [m, true]]) {
    c.save(); c.setTransform(S / W, 0, 0, S / H, 0, 0);
    const gold = k ? (P.metal ? '#c8c8c8' : '#000') : P.c, dim = k ? (P.metal ? '#707070' : '#000') : P.d;
    c.fillStyle = k ? '#000' : P.f; c.fillRect(0, 0, W, H);
    if (!k) {
      const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, P.f2); gr.addColorStop(0.35, P.f); gr.addColorStop(0.7, P.f); gr.addColorStop(1, P.f2);
      c.fillStyle = gr; c.fillRect(0, 0, W, H);
      // damask ground
      c.fillStyle = sh(P.f, house === 'hufflepuff' ? 0.9 : 1.22); c.globalAlpha = 0.55;
      for (let y = 0, r = 0; y < H + 100; y += 110, r++) for (let x = (r % 2) * 64; x < W + 64; x += 128) {
        fleur(c, x, y, 0.9);
        c.strokeStyle = c.fillStyle; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y - 70); c.quadraticCurveTo(x + 70, y, x, y + 60); c.quadraticCurveTo(x - 70, y, x, y - 70); c.stroke();
      }
      c.globalAlpha = 1;
    }
    // border band
    outline(c, 0); c.save(); c.clip();
    c.strokeStyle = k ? '#000' : P.f2; c.lineWidth = 110; outline(c, 0); c.stroke();
    c.restore();
    c.strokeStyle = gold; c.lineJoin = 'miter';
    c.lineWidth = 9; outline(c, 14); c.stroke();
    c.lineWidth = 5; outline(c, 54); c.stroke();
    c.lineWidth = 2; outline(c, 64); c.stroke();
    c.fillStyle = dim;
    for (let y = 40; y < H - 70; y += 44) for (const x of [34, W - 34]) { star(c, x, y, 13, 4, 0.45, 0); c.fill(); circ(c, x, y + 22, 3.5); c.fill(); }
    for (let x = 78; x < W - 60; x += 44) { star(c, x, 34, 13, 4, 0.45, 0); c.fill(); }
    // chief: a row of small arches
    c.strokeStyle = gold; c.lineWidth = 5;
    for (let i = 0; i < 5; i++) { const x = 112 + i * 72; archPath(c, x, 96, 60, 200); c.stroke(); c.fillStyle = gold; star(c, x, 160, 15, 8, 0.4); c.fill(); }
    c.fillStyle = gold; c.fillRect(76, 204, W - 152, 7); c.fillRect(76, 218, W - 152, 3);
    // great arch framing the charge
    const top = 270, bot = 900, aw = 350;
    if (!k) { archPath(c, W / 2, top, aw, bot); const gr = c.createRadialGradient(W / 2, 600, 20, W / 2, 600, 320); gr.addColorStop(0, sh(P.f, 1.15)); gr.addColorStop(1, P.f2); c.fillStyle = gr; c.fill(); }
    c.strokeStyle = gold; c.lineWidth = 10; archPath(c, W / 2, top, aw, bot); c.stroke();
    c.lineWidth = 3; archPath(c, W / 2, top + 18, aw - 30, bot - 14); c.stroke();
    c.fillStyle = gold;
    for (const s of [-1, 1]) { star(c, W / 2 + s * 150, 290, 24, 8, 0.35); c.fill(); circ(c, W / 2 + s * 175, bot, 12); c.fill(); }
    star(c, W / 2, top - 8, 26, 4, 0.4); c.fill();
    star(c, W / 2, 380, 34, 12, 0.45); c.fill();
    // charge
    if (k) { if (P.metal) beast(c, house, W / 2, 650, 330, ['#d0d0d0', '#000', '#909090', '#333']); }
    else {
      c.save(); c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = 14; c.shadowOffsetY = 5;
      beast(c, house, W / 2, 650, 330, [P.c, P.l, P.d, P.a]); c.restore();
    }
    // lower ornament: descending lozenges and vines
    c.fillStyle = gold; c.strokeStyle = gold;
    c.fillRect(W / 2 - 3, bot + 10, 6, 330);
    for (let i = 0; i < 4; i++) {
      const y = 960 + i * 82, r = 46 - i * 9;
      c.beginPath(); c.moveTo(W / 2, y - r); c.lineTo(W / 2 + r * 0.8, y); c.lineTo(W / 2, y + r); c.lineTo(W / 2 - r * 0.8, y); c.closePath();
      c.fillStyle = k ? '#000' : P.f2; c.fill(); c.lineWidth = 6; c.stroke();
      c.fillStyle = gold; star(c, W / 2, y, r * 0.6, 4, 0.4); c.fill();
    }
    c.fillStyle = dim;
    for (const s of [-1, 1]) { scroll(c, W / 2 + s * 90, 930, 1.25, s, 1.25); c.fillStyle = gold; fleur(c, W / 2 + s * 130, 1330, 0.8); c.fillStyle = dim; }
    c.restore();
  }
  // age: uneven dye, weave, soot toward the top, wear
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 46; i++) {
    const x = R() * S, y = R() * S, r = 60 + R() * 240, gr = g.createRadialGradient(x, y, 0, x, y, r);
    const col = R() < 0.7 ? '18,10,4' : '230,210,170';
    gr.addColorStop(0, `rgba(${col},${0.16 * R()})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let y = 0; y < S; y += 3) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,240,220'},${R() * 0.05})`; g.fillRect(0, y, S, 2 + R() * 8); }
  for (let i = 0; i < 5000; i++) { g.fillStyle = R() < 0.6 ? 'rgba(0,0,0,0.12)' : 'rgba(255,240,220,0.07)'; g.fillRect(R() * S, R() * S, 2 + R() * 6, 1); }
  const vg = g.createLinearGradient(0, 0, S, 0); vg.addColorStop(0, 'rgba(10,5,0,0.35)'); vg.addColorStop(0.15, 'rgba(10,5,0,0)'); vg.addColorStop(0.85, 'rgba(10,5,0,0)'); vg.addColorStop(1, 'rgba(10,5,0,0.35)');
  g.fillStyle = vg; g.fillRect(0, 0, S, S);
  // mute
  g.globalCompositeOperation = 'saturation'; g.fillStyle = 'rgba(128,128,128,0.18)'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'source-over';
  m.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 2500; i++) { m.fillStyle = 'rgba(0,0,0,0.35)'; m.fillRect(R() * S, R() * S, 3 + R() * 8, 1 + R() * 2); }
}

let HC = null;
/** Paint one banner: rgb in gamma 2, alpha = metal mask. */
export function bakeHallArt(h) {
  if (!HC) { const lut = new Uint8Array(256); for (let i = 0; i < 256; i++) { const v = i / 255, l = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); lut[i] = Math.round(Math.sqrt(l) * 255); } HC = [cv()[1], cv()[1], lut]; }
  const [g, m, lut] = HC;
  for (const c of [g, m]) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }
  banner(g, m, h);
  const d = g.getImageData(0, 0, S, S).data, md = m.getImageData(0, 0, S, S).data;
  for (let p = 0; p < d.length; p += 4) { d[p] = lut[d[p]]; d[p + 1] = lut[d[p + 1]]; d[p + 2] = lut[d[p + 2]]; d[p + 3] = md[p]; }
  return d;
}
const job = () => ['hall', import.meta.url, 'bakeHallArt', bakeHallArt, Object.keys(PAL).map((h) => [h])];
export const prewarmHallArt = () => { if (typeof OffscreenCanvas !== 'undefined') startPaint(...job()); };

/** Returns { mat(house), kit(room) }. Falls back to the shared banners. */
export async function hallArt(W) {
  const M = W.mats, ctx = W.ctx, shd = M.shader;
  const fb = { mat: (h) => 'art_banner_' + h, kit: (room) => room.kit('banners'), live: false };
  if (!ctx.gpu || !shd?.makeBindGroup || !M.tex?.mipPipe || typeof OffscreenCanvas === 'undefined') return fb;
  try {
    const houses = Object.keys(PAL);
    const fill = async (w) => { (await takePaint(...job())).forEach((d, i) => w.put(i, d)); HC = null; };
    const arr = M.store.create('halls.hallart', S, houses.length, { refill: fill });
    try { await fill(arr); } catch (e) { arr.abort(); throw e; }
    arr.finish();
    houses.forEach((h, i) => {
      if (!M.ids.has('hb_' + h)) M.variant('hb_' + h, 'art_banner_gryffindor', { color: [1.25, 1.25, 1.25], roughness: 0.8, sheen: 0.5, translucency: 0.3, params: [i, 1 / 6, 3, 0], params2: [0.4, 0.35, 1, 0.05] });
    });
    const bindGroup = arr.bind(shd);
    return { live: true, mat: (h) => 'hb_' + h, kit: (room) => { room.kitCfg.banners = { tier: 1, shadow: false, opts: { bindGroup } }; return room.kit('banners'); } };
  } catch (e) { console.warn('[halls] hall art failed', e); return fb; }
}

// Hand-inked map drawn from the master plan and terrain.
import { rng, clamp, lerp, smoothstep, esc } from '../util.js';
import { h, bi, btn, flourish } from './dom.js';
import { parchmentCanvas, makeNoise } from './textures.js';
import { BRUSH, SERIF } from './style.js';
import { GROUPS } from '../places.js';
import { HOUSES, floorName, one } from '../names.js';
import { tr, isZh } from '../../../i18n/lang.js';

const INK = '58,38,22', RED = '128,38,26';
const ink = (a = 1) => `rgba(${INK},${a})`;

// Three sheets, each with its own extent (metres) and drawing scale.
const SHEETS = {
  castle: { zh: '城堡', en: 'Castle', cx: 52, cz: -52, w: 600 },
  grounds: { zh: '场地', en: 'Grounds', cx: 60, cz: -230, w: 1640 },
  world: { zh: '湖山', en: 'Realm', cx: 60, cz: 330, w: 4500 },
};
const ASPECT = 1.36;

export function createMap(G, close) {
  const { ctx } = G, P = ctx.plan, T = ctx.terrain;
  const places = G.places.list();
  const sheets = {};
  const view = { sheet: 'grounds', zoom: 1, x: 0, y: 0, floor: null, hot: null };
  let W = 0, H = 0, dpr = 1, dirty = true, raf = 0, alive = true, paper = null;

  const cv = h('canvas');
  const g2 = cv.getContext('2d');
  const tip = h('div', { class: 'tip' });
  const loading = h('div', { class: 'loading' }, tr('墨迹未干…', 'The ink is drying…'));
  const floors = h('div', { class: 'floors' });
  const sheetEl = h('div', { class: 'sheet' }, cv, loading, floors, tip);

  // ------------------------------------------------------------ side list
  const tabs = h('div', { class: 'tabs' });
  for (const [k, s] of Object.entries(SHEETS)) tabs.append(btn([s.zh, s.en], () => setSheet(k), { id: k }));
  const search = h('input', { type: 'search', placeholder: tr('寻访何处…', 'Search…'), spellcheck: false });
  const list = h('div', { class: 'list gp-scroll' });
  const items = new Map();
  function fillList() {
    const q = search.value.trim().toLowerCase();
    list.textContent = ''; items.clear();
    const order = { castle: ['castle', 'houses', 'classes', 'courts', 'below', 'grounds', 'wilds', 'views'], grounds: ['grounds', 'castle', 'houses', 'courts', 'classes', 'below', 'wilds', 'views'], world: ['wilds', 'grounds', 'views', 'castle', 'houses', 'classes', 'courts', 'below'] }[view.sheet];
    for (const gk of order) {
      const [zh, en] = GROUPS[gk];
      const ps = places.filter((p) => p.group === gk && (!q || p.zh.includes(q) || p.en.toLowerCase().includes(q) || p.id.includes(q)));
      if (!ps.length) continue;
      list.append(h('h3', { html: bi(zh, en) }));
      for (const p of ps) {
        const b = h('button', { tabindex: '-1', html: `<span>${p.house ? `<i style="background:${HOUSES[p.house]?.color}"></i>` : ''}${bi(p.zh, p.en)}</span>` });
        b.onclick = () => travel(p);
        b.onmouseenter = () => { view.hot = p; dirty = true; };
        b.onmouseleave = () => { if (view.hot === p) { view.hot = null; dirty = true; } };
        items.set(p.id, b); list.append(b);
      }
    }
  }
  search.addEventListener('input', fillList);
  search.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); search.blur(); close(); }
    else if (e.key === 'Enter') { const b = list.querySelector('button'); b?.click(); }
    e.stopPropagation();
  });
  fillList();

  const head = h('h2', { html: bi('舆图', 'Map') });
  const noteText = () => tr('点选地名即可前往 · 滚轮缩放', 'Click a place to travel · scroll to zoom');
  const note = h('div', { class: 'note', html: noteText() });
  const root = h('div', { class: 'gp-map gp-wood' }, sheetEl,
    h('aside', null, head, h('div', { html: flourish() }), tabs, search, list, note));
  root.addEventListener('mousedown', (e) => e.stopPropagation());

  function travel(p) { close(); G.travel(p.id); }

  // floor selector for the castle sheet
  const FLOORS = [null, -4, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7];
  const flLabel = h('span', { style: 'margin-right:6px' }, tr('楼层', 'Floor')); floors.append(flLabel);
  const flTitle = (f) => (f === null ? tr('外观', 'Roofs') : one(floorName(f)));
  for (const f of FLOORS) {
    const b = h('button', { tabindex: '-1', title: flTitle(f) }, f === null ? tr('外观', 'Roofs') : P.levelName(f));
    b.onclick = (e) => { e.stopPropagation(); setFloor(f); };
    b.onmousedown = (e) => e.stopPropagation();
    b._f = f; floors.append(b);
  }
  function setFloor(f) { view.floor = f; for (const b of floors.querySelectorAll('button')) b.classList.toggle('sel', b._f === f); dirty = true; }

  // ------------------------------------------------------------ transforms
  const base = () => W / SHEETS[view.sheet].w; // px per metre at zoom 1
  const scale = () => base() * view.zoom;
  const toS = (x, z) => [(x - view.x) * scale() + W / 2, (z - view.y) * scale() + H / 2];
  const toW = (sx, sy) => [(sx - W / 2) / scale() + view.x, (sy - H / 2) / scale() + view.y];

  function setSheet(k) {
    view.sheet = k; view.zoom = 1; view.x = SHEETS[k].cx; view.y = SHEETS[k].cz;
    for (const b of tabs.children) b.classList.toggle('sel', b.dataset.id === k);
    floors.style.display = k === 'castle' ? 'flex' : 'none';
    fillList(); list.scrollTop = 0;
    ensureSheet(k); dirty = true;
  }

  // ------------------------------------------------------------ sheet painting
  const pending = {};
  function ensureSheet(k) {
    if (sheets[k]) { loading.style.display = 'none'; return Promise.resolve(sheets[k]); }
    loading.style.display = 'grid';
    pending[k] ||= paintSheet(k).then((c) => { sheets[k] = c; if (view.sheet === k) loading.style.display = 'none'; dirty = true; return c; });
    return pending[k];
  }
  const breathe = () => new Promise((r) => setTimeout(r, 0));

  async function paintSheet(k) {
    const S = SHEETS[k], PW = 2048, PH = Math.round(PW / ASPECT);
    // paint a margin beyond the nominal frame so panning and odd aspects stay covered
    const ext = 1.25, mw = S.w * ext, mh = (S.w / ASPECT) * ext, x0 = S.cx - mw / 2, z0 = S.cz - mh / 2, s = PW / mw;
    const c = document.createElement('canvas'); c.width = PW; c.height = PH;
    const g = c.getContext('2d');
    paper ||= parchmentCanvas(1024, 752, { seed: 5, edges: false, base: [226, 208, 170] });
    g.drawImage(paper, 0, 0, PW, PH);
    const X = (x) => (x - x0) * s, Y = (z) => (z - z0) * s;
    const R = rng('map-' + k);

    // height field
    const n = k === 'world' ? 300 : 260, m = Math.round(n / ASPECT), cell = mw / (n - 1);
    const Hf = new Float32Array(n * m), F = new Float32Array(n * m);
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < n; i++) {
        const x = x0 + i * cell, z = z0 + j * cell, hh = T.heightFast(x, z);
        Hf[j * n + i] = hh;
        F[j * n + i] = hh > 1 ? Math.max(T.forestAt(x, z), k === 'castle' ? 0 : T.woodsAt(x, z, hh) * 0.75) : 0;
      }
      if (j % 40 === 39) await breathe();
    }
    const at = (i, j) => Hf[clamp(j, 0, m - 1) * n + clamp(i, 0, n - 1)];
    const hAt = (x, z) => { const fi = clamp((x - x0) / cell, 0, n - 1.001), fj = clamp((z - z0) / cell, 0, m - 1.001), i = fi | 0, j = fj | 0, u = fi - i, v = fj - j; return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v); };

    // washes: water, woodland, relief
    const wc = document.createElement('canvas'); wc.width = n; wc.height = m;
    const wg = wc.getContext('2d'), im = wg.createImageData(n, m), N = makeNoise(9);
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const q = j * n + i, hh = Hf[q], o = q * 4, nz = N(i / n, j / n, 16, 3);
      if (hh < 0) {
        const d = smoothstep(0, 60, -hh);
        im.data[o] = lerp(120, 70, d); im.data[o + 1] = lerp(140, 98, d); im.data[o + 2] = lerp(128, 104, d); im.data[o + 3] = (70 + d * 70) * (0.75 + nz * 0.5);
      } else {
        const sh = clamp(((at(i + 1, j) - at(i - 1, j)) + (at(i, j + 1) - at(i, j - 1))) / cell, -1.5, 1.5);
        const f = F[q];
        const dark = clamp(-sh, 0, 1) * 0.9;
        const a = f * 60 + dark * 90 + smoothstep(250, 800, hh) * 25;
        im.data[o] = lerp(110, 84, f); im.data[o + 1] = lerp(78, 96, f); im.data[o + 2] = lerp(45, 58, f); im.data[o + 3] = clamp(a * (0.6 + nz * 0.8), 0, 150);
      }
    }
    wg.putImageData(im, 0, 0);
    g.imageSmoothingQuality = 'high';
    g.filter = 'blur(3px)'; g.drawImage(wc, 0, 0, (n * cell) * s, (m * cell) * s); g.filter = 'none';

    // contours by marching squares
    const contour = (level, style, width) => {
      g.strokeStyle = style; g.lineWidth = width; g.lineCap = 'round'; g.beginPath();
      const cs = cell * s;
      for (let j = 0; j < m - 1; j++) for (let i = 0; i < n - 1; i++) {
        const a = Hf[j * n + i] - level, b = Hf[j * n + i + 1] - level, c2 = Hf[(j + 1) * n + i + 1] - level, d = Hf[(j + 1) * n + i] - level;
        const code = (a > 0 ? 8 : 0) | (b > 0 ? 4 : 0) | (c2 > 0 ? 2 : 0) | (d > 0 ? 1 : 0);
        if (code === 0 || code === 15) continue;
        const px = i * cs, py = j * cs;
        const top = [px + (cs * a) / (a - b), py], rt = [px + cs, py + (cs * b) / (b - c2)], bt = [px + (cs * d) / (d - c2), py + cs], lf = [px, py + (cs * a) / (a - d)];
        const seg = (p, q) => { g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); };
        switch (code) {
          case 1: case 14: seg(lf, bt); break; case 2: case 13: seg(bt, rt); break; case 3: case 12: seg(lf, rt); break;
          case 4: case 11: seg(top, rt); break; case 6: case 9: seg(top, bt); break; case 7: case 8: seg(lf, top); break;
          case 5: seg(lf, top); seg(bt, rt); break; case 10: seg(top, rt); seg(lf, bt); break;
        }
      }
      g.stroke();
    };
    const stepC = k === 'world' ? 80 : k === 'grounds' ? 20 : 10;
    for (let l = stepC; l < 1400; l += stepC) contour(l, ink(l % (stepC * 5) === 0 ? 0.26 : 0.13), l % (stepC * 5) === 0 ? 1.6 : 1.1);
    // water lining, the engraver's way
    const lines = k === 'world' ? [[-3, 0.4], [-8, 0.28], [-15, 0.2], [-25, 0.13], [-38, 0.08]] : k === 'grounds' ? [[-1.5, 0.4], [-4, 0.28], [-8, 0.2], [-14, 0.13], [-22, 0.08]] : [[-1, 0.4], [-3, 0.3], [-6, 0.22], [-10, 0.16], [-16, 0.11], [-24, 0.07]];
    for (const [l, a] of lines) contour(l, `rgba(40,58,60,${a})`, 1.3);
    contour(0, ink(0.85), 2.6); contour(0.4, ink(0.25), 5);
    await breathe();

    // hachures on steep ground
    g.lineCap = 'round';
    const hs = k === 'world' ? 3 : 2;
    g.strokeStyle = ink(0.4); g.lineWidth = 1.2; g.beginPath();
    for (let j = 1; j < m - 1; j += 1) for (let i = (j % 2); i < n - 1; i += hs) {
      const hh = Hf[j * n + i]; if (hh < 0.5) continue;
      const dx = (at(i + 1, j) - at(i - 1, j)) / (2 * cell), dz = (at(i, j + 1) - at(i, j - 1)) / (2 * cell), sl = Math.hypot(dx, dz);
      if (sl < (k === 'world' ? 0.55 : 0.7) || R() < 0.25) continue;
      if (k === 'world' && j % 2) continue;
      const L = clamp(sl * 9, 5, 16), px = (i + R() - 0.5) * cell * s, py = (j + R() - 0.5) * cell * s;
      g.moveTo(px, py); g.lineTo(px - (dx / sl) * L, py - (dz / sl) * L);
    }
    g.stroke();

    const path = (pts, close) => { g.beginPath(); pts.forEach((p, i) => { const x = X(p[0]), y = Y(p[p.length - 1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); if (close) g.closePath(); };
    const wobble = (pts, amp, close, segLen = 14) => {
      const out = [], N2 = pts.length;
      for (let i = 0; i < (close ? N2 : N2 - 1); i++) {
        const a = pts[i], b = pts[(i + 1) % N2], ax = X(a[0]), ay = Y(a[a.length - 1]), bx = X(b[0]), by = Y(b[b.length - 1]);
        const L = Math.hypot(bx - ax, by - ay), q = Math.max(1, Math.round(L / segLen));
        for (let t = 0; t < q; t++) out.push([lerp(ax, bx, t / q) + (R() - 0.5) * amp, lerp(ay, by, t / q) + (R() - 0.5) * amp]);
      }
      if (!close) { const b = pts[N2 - 1]; out.push([X(b[0]), Y(b[b.length - 1])]); }
      g.beginPath(); out.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (close) g.closePath();
    };
    const sketch = (pts, close = true, w = 1.8, a = 0.85) => { g.strokeStyle = ink(a); g.lineWidth = w; wobble(pts, 1.2, close); g.stroke(); g.strokeStyle = ink(a * 0.35); g.lineWidth = w * 0.7; wobble(pts, 3.2, close); g.stroke(); };

    // streams
    for (const st of P.streams) { g.strokeStyle = 'rgba(52,78,84,.75)'; g.lineWidth = clamp(st.width * s, 1.6, 9); g.lineJoin = 'round'; path(st.points); g.stroke(); g.strokeStyle = 'rgba(220,215,190,.35)'; g.lineWidth *= 0.35; g.stroke(); }

    // little wave marks
    g.strokeStyle = 'rgba(40,58,60,.4)'; g.lineWidth = 1.3;
    for (let i = 0; i < 260; i++) {
      const x = x0 + R() * mw, z = z0 + R() * mh; if (hAt(x, z) > -12) continue;
      const px = X(x), py = Y(z), w = 7 + R() * 8;
      g.beginPath(); g.moveTo(px - w, py); g.quadraticCurveTo(px - w / 2, py - 4, px, py); g.quadraticCurveTo(px + w / 2, py - 4, px + w, py); g.stroke();
    }

    // mountains as drawn peaks on the wide sheet
    const glyphs = [];
    if (k === 'world') {
      for (let j = 4; j < m - 4; j += 7) for (let i = 4; i < n - 4; i += 8) {
        const ii = clamp(i + R.int(-3, 3), 3, n - 4), jj = clamp(j + R.int(-3, 3), 3, m - 4), hh = at(ii, jj);
        if (hh < 260 || F[jj * n + ii] > 0.5) continue;
        let peak = true; for (let a = -3; a <= 3; a += 3) for (let b = -3; b <= 3; b += 3) if (at(ii + a, jj + b) > hh + 12) peak = false;
        if (peak || R() < 0.3) glyphs.push({ y: jj * cell * s, x: ii * cell * s, t: 'm', s: 14 + smoothstep(250, 900, hh) * 26 + R() * 8 });
      }
    }
    // trees
    const tstep = k === 'world' ? 62 : k === 'grounds' ? 24 : 13;
    for (let z = z0; z < z0 + mh; z += tstep) for (let x = x0; x < x0 + mw; x += tstep) {
      const tx = x + (R() - 0.5) * tstep * 1.1, tz = z + (R() - 0.5) * tstep * 1.1;
      const i = clamp(Math.round((tx - x0) / cell), 0, n - 1), j = clamp(Math.round((tz - z0) / cell), 0, m - 1), f = F[j * n + i];
      if (f < 0.25 || R() > f * 1.1) continue;
      if (P.groundList.some((q) => q.clearR && q.center && Math.hypot(tx - q.center[0], tz - q.center[1]) < q.clearR)) continue;
      if (P.forest.clearings.some((q) => Math.hypot(tx - q.center[0], tz - q.center[1]) < q.radius)) continue;
      glyphs.push({ x: X(tx), y: Y(tz), t: T.forestAt(tx, tz) > 0.4 && R() < 0.7 || Hf[j * n + i] > 200 ? 'p' : 't', s: (k === 'world' ? 9 : k === 'grounds' ? 12 : 17) * (0.75 + R() * 0.5) });
    }
    await breathe();

    // roads under the trees
    for (const p of P.paths) {
      const major = p.kind === 'road' || p.kind === 'drive' || p.kind === 'street';
      if (k === 'world' && !major && p.kind === 'track' && !p.id.startsWith('forest')) continue;
      g.setLineDash(major ? [] : p.kind === 'track' ? [2, 7] : [9, 6]);
      if (major && k !== 'world') { g.strokeStyle = ink(0.6); g.lineWidth = Math.max(5, p.width * s + 3); path(p.samples); g.stroke(); g.strokeStyle = 'rgba(232,216,180,.95)'; g.lineWidth = Math.max(2.4, p.width * s); g.stroke(); }
      else { g.strokeStyle = `rgba(110,52,28,${major ? 0.8 : 0.7})`; g.lineWidth = major ? 2.6 : 2.2; path(p.samples); g.stroke(); }
      g.setLineDash([]);
    }
    // railway
    g.strokeStyle = ink(0.8); g.lineWidth = 2; path(P.railway.points); g.stroke();
    g.lineWidth = 7; g.lineCap = 'butt'; g.setLineDash([1.6, 11]); g.stroke(); g.setLineDash([]); g.lineCap = 'round';
    // boat route
    if (k !== 'castle') { g.strokeStyle = `rgba(${RED},.5)`; g.lineWidth = 2; g.setLineDash([3, 9]); path(P.geom.smoothPath(P.boatRoute.path, 30)); g.stroke(); g.setLineDash([]); }

    glyphs.sort((a, b) => a.y - b.y);
    for (const q of glyphs) drawGlyph(g, q, R);
    await breathe();

    // grounds features
    for (const q of Object.values(P.grounds)) {
      if (!q.center) continue;
      const cx = X(q.center[0]), cy = Y(q.center[1]);
      if (q.kind === 'pitch') {
        g.save(); g.translate(cx, cy); g.rotate(-q.yaw);
        const rx = (q.size[0] / 2) * s, ry = (q.size[1] / 2) * s;
        g.fillStyle = 'rgba(120,130,70,.28)'; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fill();
        g.strokeStyle = ink(0.85); g.lineWidth = 2; g.stroke();
        g.setLineDash([4, 5]); g.beginPath(); g.ellipse(0, 0, rx * 1.25, ry * 1.7, 0, 0, 7); g.lineWidth = 1.2; g.stroke(); g.setLineDash([]);
        g.beginPath(); g.moveTo(0, -ry); g.lineTo(0, ry); g.stroke(); g.beginPath(); g.arc(0, 0, ry * 0.3, 0, 7); g.stroke();
        for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + 0.26; g.fillStyle = ink(0.7); g.fillRect(Math.cos(a) * rx * 1.25 - 4, Math.sin(a) * ry * 1.7 - 4, 8, 8); }
        for (const sd of [-1, 1]) for (let i = -1; i <= 1; i++) { g.beginPath(); g.arc(sd * rx * 0.86, i * ry * 0.3, Math.max(2, ry * 0.09), 0, 7); g.stroke(); }
        g.restore();
      } else if (q.houses) {
        for (const hs2 of q.houses) { const poly = P.geom.rectPoly(hs2.center, hs2.size, hs2.yaw); path(poly, true); g.fillStyle = 'rgba(150,170,140,.5)'; g.fill(); sketch(poly, true, 1.5); g.save(); g.translate(X(hs2.center[0]), Y(hs2.center[1])); g.rotate(-hs2.yaw); g.strokeStyle = ink(0.4); g.lineWidth = 1; g.beginPath(); for (let t = -0.4; t <= 0.4; t += 0.2) { g.moveTo(-hs2.size[0] * s / 2, t * hs2.size[1] * s); g.lineTo(hs2.size[0] * s / 2, t * hs2.size[1] * s); } g.stroke(); g.restore(); }
      } else if (q.kind === 'garden' || q.kind === 'field' || (q.kind === 'lawn' && q.size)) {
        const poly = P.geom.rectPoly(q.center, q.size, q.yaw);
        path(poly, true); g.fillStyle = q.kind === 'garden' ? 'rgba(130,95,50,.25)' : 'rgba(120,130,70,.16)'; g.fill();
        g.setLineDash(q.kind === 'garden' ? [] : [6, 5]); sketch(poly, true, 1.3, 0.6); g.setLineDash([]);
        if (q.kind === 'garden') { g.save(); path(poly, true); g.clip(); g.translate(cx, cy); g.rotate(-q.yaw); g.strokeStyle = ink(0.35); g.lineWidth = 1.2; g.beginPath(); const e = Math.max(...q.size) * s; for (let t = -e; t < e; t += 7) { g.moveTo(-e, t); g.lineTo(e, t); } g.stroke(); g.restore(); }
      } else if (q.kind === 'tree') drawGlyph(g, { x: cx, y: cy + 8, t: 't', s: k === 'world' ? 16 : 30, big: true }, R);
      else if (q.size) { const poly = P.geom.rectPoly(q.center, [Math.max(q.size[0], 8 / s), Math.max(q.size[1], 6 / s)], q.yaw); path(poly, true); g.fillStyle = q.kind === 'monument' ? 'rgba(250,245,230,.9)' : 'rgba(120,80,50,.7)'; g.fill(); sketch(poly, true, 1.8); }
    }

    // village
    {
      const V = P.village, VR = rng('village');
      const streets = [V.highStreet, ...V.lanes];
      for (let i = 0; i < V.houseCount; i++) {
        const st = streets[i % 3 === 0 ? 1 + (i % V.lanes.length) : 0], si = VR.int(0, st.length - 2), u = VR();
        const a = st[si], b = st[si + 1], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), sd = VR.sign() * VR.range(14, 40);
        const x = a[0] + dx * u - (dz / L) * sd, z = a[1] + dz * u + (dx / L) * sd;
        if (k === 'world') drawHouse(g, X(x), Y(z), 7 + VR() * 4, VR); else { const poly = P.geom.rectPoly([x, z], [12, 9], Math.atan2(-dz, dx)); path(poly, true); g.fillStyle = 'rgba(120,80,50,.6)'; g.fill(); sketch(poly); }
      }
      const sh = V.landmarks.shrieking_shack; if (sh) drawHouse(g, X(sh[0]), Y(sh[1]), 13, VR);
      drawHouse(g, X(P.station.center[0]), Y(P.station.center[1]), 12, VR);
    }

    // castle
    for (const b of P.bridges) {
      if (!b.from) continue;
      g.lineCap = 'butt'; g.strokeStyle = ink(0.9); g.lineWidth = Math.max(5, b.width * s + 3); path([b.from, b.to]); g.stroke();
      g.strokeStyle = '#dcc79c'; g.lineWidth = Math.max(2, b.width * s - 1); g.stroke(); g.lineCap = 'round';
    }
    if (k === 'castle') {
      g.setLineDash([7, 6]); g.strokeStyle = ink(0.5); g.lineWidth = 2;
      path(P.harbour.tunnel.path); g.stroke(); path(P.harbour.passage.path); g.stroke();
      g.beginPath(); g.arc(X(P.harbour.basin.center[0]), Y(P.harbour.basin.center[1]), P.harbour.basin.radius * s, 0, 7); g.stroke(); g.setLineDash([]);
      for (const c2 of P.courtyards) { g.fillStyle = 'rgba(150,120,80,.18)'; g.beginPath(); g.arc(X(c2.center[0]), Y(c2.center[1]), c2.radius * s, 0, 7); g.fill(); g.setLineDash([2, 6]); g.strokeStyle = ink(0.45); g.lineWidth = 1.5; g.stroke(); g.setLineDash([]); }
    }
    const blds = P.buildings.filter((b) => !b.underground && b.footprint).sort((a, b) => a.topY - b.topY);
    if (k === 'world') drawCastleIcon(g, X(40), Y(-30), R);
    else {
      // cast shadow
      g.fillStyle = 'rgba(60,38,20,.22)';
      for (const b of blds) { const o = clamp((b.topY - P.G) * 0.12, 2, 16) * (k === 'castle' ? 1 : 0.5); g.save(); g.translate(o, o); path(b.footprint, true); g.fill(); g.restore(); }
      for (const b of blds) drawBuilding(g, b, X, Y, s, k, R, sketch, path);
    }

    // fold creases
    for (const [fx, vert] of [[0.36, 1], [0.64, 1], [0.5, 0]]) {
      const L = vert ? PW : PH, p = fx * L, gr = vert ? g.createLinearGradient(p - 14, 0, p + 14, 0) : g.createLinearGradient(0, p - 14, 0, p + 14);
      gr.addColorStop(0, 'rgba(90,60,30,0)'); gr.addColorStop(0.48, 'rgba(90,60,30,.13)'); gr.addColorStop(0.52, 'rgba(255,245,220,.22)'); gr.addColorStop(1, 'rgba(255,245,220,0)');
      g.fillStyle = gr; vert ? g.fillRect(p - 14, 0, 28, PH) : g.fillRect(0, p - 14, PW, 28);
    }
    return { c, x0, z0, mw, mh };
  }

  // ------------------------------------------------------------ live drawing
  const MAJOR = { world: ['hogsmeade', 'station_platform', 'quidditch_pitch', 'hagrid_hut', 'gates', 'raven_head', 'unicorn_glade', 'acromantula_hollow', 'thestral_grove', 'shrieking_shack', 'glen_viaduct', 'ancient_tree'],
    grounds: ['front_steps', 'greenhouses', 'hagrid_hut', 'whomping_willow', 'quidditch_pitch', 'flying_lawn', 'paddock', 'shore_walk', 'white_tomb', 'gates', 'forest_fork', 'harbour_landing', 'great_hall'],
    castle: ['great_hall', 'entrance_hall', 'stair_well', 'library', 'astronomy_deck', 'owlery', 'headmaster_office', 'hospital_wing', 'belfry', 'divination_classroom', 'courtyard', 'kitchens', 'potions_classroom', 'gryffindor_common', 'slytherin_common', 'ravenclaw_common', 'hufflepuff_common', 'outer_ward', 'ror_corridor'] };
  const castleProxy = { id: 'front_steps', zh: '霍格沃茨', en: 'Hogwarts', pos: [40, 64, -40], group: 'castle', proxy: true };

  function onFloor(r, f) { if (f === null) return true; if (r.spansFloors) return f >= r.spansFloors[0] && f <= r.spansFloors[1]; return r.floor === f; }
  function markers() {
    if (view.sheet === 'castle') return places.filter((p) => !p.view && (p.room ? onFloor(p.room, view.floor) : view.floor === null || view.floor === 0 || (p.id === 'harbour_landing')));
    const ids = MAJOR[view.sheet], l = ids.map((id) => places.find((p) => p.id === id)).filter(Boolean);
    if (view.sheet === 'world') l.unshift(castleProxy);
    return l;
  }

  const REGION = {
    world: [['禁林', 'The Forbidden Forest', -1250, -480, 32], ['黑湖', 'The Black Lake', -560, 760, 40]],
    grounds: [['禁林', 'Forbidden Forest', -640, -330, 26], ['黑湖', 'The Black Lake', 120, 250, 30]],
    castle: [['黑湖', 'The Black Lake', 60, 128, 22]],
  };

  let hits = [];
  function draw() {
    dirty = false;
    const g = g2; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#d6c096'; g.fillRect(0, 0, W, H);
    const sh = sheets[view.sheet]; if (!sh) return;
    const [ox, oy] = toS(sh.x0, sh.z0), s = scale();
    g.imageSmoothingQuality = 'high';
    g.drawImage(sh.c, ox, oy, sh.mw * s, sh.mh * s);

    if (view.sheet === 'castle' && view.floor !== null) drawFloor(g);

    // region lettering
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [zh, en, x, z, size] of REGION[view.sheet]) {
      if (view.floor !== null && view.sheet === 'castle') break;
      const [px, py] = toS(x, z), fs = size * Math.sqrt(view.zoom) * clamp(W / 1100, 0.75, 1.2);
      g.fillStyle = ink(0.62);
      if (isZh() || !en) { g.font = `${fs}px ${BRUSH}`; spaced(g, zh.replace(/ /g, ''), px, py, fs * 0.9); }
      else { g.font = `italic ${fs * 0.8}px ${SERIF}`; spaced(g, en, px, py, fs * 0.12); }
    }

    // markers + labels with simple collision avoidance
    hits = [];
    const fk = clamp(W / 1100, 0.7, 1.15);
    const boxes = [[0, 0, 270 * fk + 30, 100 * fk + 30], [W - 140 * fk, H - 170 * fk, W, H], [0, H - 60, view.sheet === 'castle' ? 420 : 240, H]];
    const sparseLabels = view.sheet === 'castle' && view.floor === null && view.zoom < 1.7;
    const ms = markers().slice();
    const prio = (p) => (p === view.hot ? -1 : p.proxy ? 0 : p.house ? 1 : ['great_hall', 'astronomy_deck', 'library', 'stair_well', 'owlery', 'headmaster_office', 'entrance_hall'].includes(p.id) ? 2 : 3);
    const placed = ms.map((p) => ({ p, s: toS(p.pos[0], p.pos[2]) })).filter((o) => o.s[0] > -20 && o.s[1] > -20 && o.s[0] < W + 20 && o.s[1] < H + 20);
    for (const o of placed) boxes.push([o.s[0] - 6, o.s[1] - 6, o.s[0] + 6, o.s[1] + 6]);
    placed.sort((a, b) => prio(a.p) - prio(b.p));
    const fs = clamp(W / 68, 13, 17);
    for (const o of placed) {
      const { p } = o, [px, py] = o.s, hot = view.hot && view.hot.id === p.id;
      const label = isZh() || !p.en ? p.zh.replace('公共休息室', '塔').replace('赫奇帕奇塔', '赫奇帕奇').replace('斯莱特林塔', '斯莱特林') : p.en.replace(/ Common Room$/i, '');
      const big = p.proxy;
      g.font = `${big ? '600 ' : ''}${big ? fs * 1.5 : fs}px ${BRUSH}`;
      const tw = g.measureText(label).width + 6, th = (big ? fs * 1.5 : fs) + 4;
      const cands = big ? [[0, 44]] : [[0, -15], [0, 16], [tw / 2 + 10, 0], [-tw / 2 - 10, 0], [tw / 2, -14], [-tw / 2, -14], [tw / 2, 15], [-tw / 2, 15], [0, -30], [0, 31]];
      let spot = null;
      if (!(sparseLabels && !hot && !MAJOR.castle.includes(p.id))) for (const [dx, dy] of cands) {
        const b = [px + dx - tw / 2, py + dy - th / 2, px + dx + tw / 2, py + dy + th / 2];
        if (b[0] < 8 || b[2] > W - 8 || b[1] < 8 || b[3] > H - 8) continue;
        if (!boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) { spot = [dx, dy, b]; break; }
      }
      if (!spot && hot) spot = [0, -16, [0, 0, 0, 0]];
      if (spot) { boxes.push(spot[2]); o.label = [label, px + spot[0], py + spot[1], g.font]; o.box = spot[2]; }
      hits.push(o);
    }
    for (const o of placed) {
      const { p } = o, [px, py] = o.s, hot = view.hot && view.hot.id === p.id;
      if (p.proxy) { if (hot) ring(g, px, py, 34); continue; }
      const col = p.house ? HOUSES[p.house].color : `rgb(${RED})`, r = hot ? 7 : 4.6;
      if (hot) ring(g, px, py, 13);
      g.beginPath(); g.moveTo(px, py - r * 1.25); g.lineTo(px + r, py); g.lineTo(px, py + r * 1.25); g.lineTo(px - r, py); g.closePath();
      g.fillStyle = col; g.fill(); g.lineWidth = 1.4; g.strokeStyle = 'rgba(245,232,200,.95)'; g.stroke();
    }
    g.lineJoin = 'round';
    for (const o of placed) {
      if (!o.label) continue;
      const [t, x, y, f] = o.label, hot = view.hot && view.hot.id === o.p.id;
      g.font = f; g.strokeStyle = 'rgba(236,220,184,.8)'; g.lineWidth = 3.5; g.strokeText(t, x, y);
      g.fillStyle = hot ? `rgb(${RED})` : '#2e2015'; g.fillText(t, x, y);
    }
    if (view.hot && !placed.some((o) => o.p.id === view.hot.id)) { const [px, py] = toS(view.hot.pos[0], view.hot.pos[2]); ring(g, px, py, 12); }

    drawPlayer(g);
    drawFurniture(g);
  }

  function ring(g, x, y, r) { g.strokeStyle = `rgba(${RED},.8)`; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y, r, r * 0.92, 0.3, 0.2, 6.1); g.stroke(); g.lineWidth = 0.8; g.beginPath(); g.ellipse(x + 1, y, r + 3, r + 1, -0.2, 1, 6.6); g.stroke(); }
  function spaced(g, t, x, y, gap) { const ch = [...t], w = ch.map((c) => g.measureText(c).width), tot = w.reduce((a, b) => a + b, 0) + gap * (ch.length - 1); let cx = x - tot / 2; ch.forEach((c, i) => { g.fillText(c, cx + w[i] / 2, y); cx += w[i] + gap; }); }

  function drawFloor(g) {
    g.fillStyle = 'rgba(228,212,176,.72)'; g.fillRect(0, 0, W, H);
    const f = view.floor;
    for (const r of P.rooms) {
      if (r.virtual || r.magical || !onFloor(r, f) || !r.footprint) continue;
      g.beginPath(); r.footprint.forEach((p, i) => { const [x, y] = toS(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath();
      g.fillStyle = r.house ? HOUSES[r.house].color + '55' : r.named ? 'rgba(160,90,40,.30)' : r.kind === 'corridor' || r.kind === 'landing' ? 'rgba(250,240,215,.7)' : 'rgba(150,120,80,.18)';
      g.fill(); g.strokeStyle = ink(r.named ? 0.9 : 0.55); g.lineWidth = r.named ? 1.6 : 1; g.stroke();
    }
  }

  function drawPlayer(g) {
    const cam = ctx.camera; let [x, y] = toS(cam.position[0], cam.position[2]);
    const f = cam.forward, a = Math.atan2(f[2], f[0]);
    const out = x < 10 || y < 10 || x > W - 10 || y > H - 10;
    x = clamp(x, 16, W - 16); y = clamp(y, 16, H - 16);
    g.save(); g.translate(x, y);
    if (!out) {
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 60); gr.addColorStop(0, `rgba(${RED},.35)`); gr.addColorStop(1, `rgba(${RED},0)`);
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 60, a - 0.5, a + 0.5); g.closePath(); g.fill();
      const t = (performance.now() / 1600) % 1;
      g.strokeStyle = `rgba(${RED},${0.6 * (1 - t)})`; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, 8 + t * 16, 0, 7); g.stroke();
    }
    g.rotate(a);
    g.beginPath(); g.moveTo(11, 0); g.lineTo(-7, -7); g.lineTo(-3, 0); g.lineTo(-7, 7); g.closePath();
    g.fillStyle = '#a3261a'; g.fill(); g.strokeStyle = '#f6e8c8'; g.lineWidth = 1.8; g.stroke();
    g.restore();
  }

  function drawFurniture(g) {
    const k = clamp(W / 1100, 0.7, 1.15);
    // neat line
    g.strokeStyle = ink(0.7); g.lineWidth = 2; g.strokeRect(10, 10, W - 20, H - 20); g.lineWidth = 0.8; g.strokeRect(15, 15, W - 30, H - 30);
    // cartouche
    g.save(); g.translate(34 * k + 6, 30 * k + 6); g.scale(k, k);
    g.fillStyle = 'rgba(234,219,184,.86)'; g.strokeStyle = ink(0.8); g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(250, 0); g.lineTo(250, 62); g.quadraticCurveTo(250, 78, 232, 78); g.lineTo(140, 78); g.lineTo(125, 90); g.lineTo(110, 78); g.lineTo(18, 78); g.quadraticCurveTo(0, 78, 0, 62); g.closePath(); g.fill(); g.stroke();
    g.lineWidth = 0.7; g.strokeRect(5, 5, 240, 68);
    g.fillStyle = '#2e2015'; g.textAlign = 'center';
    if (isZh()) { g.font = `27px ${BRUSH}`; spaced(g, '霍格沃茨', 125, 30, 12); g.font = `16px ${BRUSH}`; } else { g.font = `600 25px ${SERIF}`; spaced(g, 'HOGWARTS', 125, 30, 5); g.font = `italic 15px ${SERIF}`; }
    g.fillStyle = ink(0.8); g.fillText(isZh() ? { castle: '城堡', grounds: '城堡场地', world: '霍格沃茨及其周边' }[view.sheet] : { castle: 'Hogwarts Castle', grounds: 'The Castle Grounds', world: 'Hogwarts & its Environs' }[view.sheet], 125, 58);
    g.restore();
    // compass rose
    g.save(); g.translate(W - 78 * k, H - 84 * k); g.scale(k, k);
    g.fillStyle = 'rgba(234,219,184,.6)'; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.fill();
    g.strokeStyle = ink(0.7); g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, 36, 0, 7); g.stroke();
    for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.2832; g.beginPath(); g.moveTo(Math.cos(a) * 36, Math.sin(a) * 36); g.lineTo(Math.cos(a) * (i % 4 ? 38.5 : 40), Math.sin(a) * (i % 4 ? 38.5 : 40)); g.stroke(); }
    for (const [n, L, w, o] of [[4, 26, 6, Math.PI / 4], [4, 46, 8, 0]]) for (let i = 0; i < n; i++) {
      g.save(); g.rotate(o + (i * Math.PI) / 2);
      g.beginPath(); g.moveTo(0, -L); g.lineTo(w, -w); g.lineTo(0, 0); g.closePath(); g.fillStyle = i === 0 && !o ? `rgb(${RED})` : ink(0.85); g.fill();
      g.beginPath(); g.moveTo(0, -L); g.lineTo(-w, -w); g.lineTo(0, 0); g.closePath(); g.fillStyle = '#ecdcb8'; g.fill(); g.strokeStyle = ink(0.85); g.lineWidth = 0.8; g.stroke();
      g.restore();
    }
    g.fillStyle = `rgb(${RED})`; g.font = `18px ${BRUSH}`; g.textAlign = 'center'; g.fillText(tr('北', 'N'), 0, -60);
    g.restore();
    // scale bar
    const target = 140 / scale(), pow = Math.pow(10, Math.floor(Math.log10(target))), nice = [1, 2, 5, 10].map((v) => v * pow).find((v) => v >= target * 0.7);
    const L = nice * scale(), bx = view.sheet === 'castle' ? W - 170 * k - L : 40, by = H - 40;
    for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#ecdcb8' : ink(0.85); g.fillRect(bx + (L / 4) * i, by, L / 4, 5); }
    g.strokeStyle = ink(0.85); g.lineWidth = 1; g.strokeRect(bx, by, L, 5);
    g.font = `italic 13px ${SERIF}`; g.fillStyle = ink(0.9); g.textAlign = 'center'; g.fillText(nice >= 1000 ? `${nice / 1000} km` : `${nice} m`, bx + L / 2, by - 11);
  }

  // ------------------------------------------------------------ interaction
  const local = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function pick(x, y) {
    let best = null, bd = 16;
    for (const o of hits) {
      const d = Math.hypot(o.s[0] - x, o.s[1] - y) - (o.p.proxy ? 26 : 0);
      if (d < bd) { bd = d; best = o; }
      else if (!best && o.box && x > o.box[0] && x < o.box[2] && y > o.box[1] && y < o.box[3]) { best = o; bd = 8; }
    }
    return best;
  }
  let drag = null;
  cv.addEventListener('mousedown', (e) => { drag = { p: local(e), x: view.x, y: view.y, moved: false }; });
  const onMove = (e) => {
    if (!drag) return;
    const [x, y] = local(e), dx = x - drag.p[0], dy = y - drag.p[1];
    if (Math.hypot(dx, dy) > 4) { drag.moved = true; sheetEl.classList.add('drag'); tip.style.display = 'none'; }
    if (drag.moved) { view.x = drag.x - dx / scale(); view.y = drag.y - dy / scale(); clampView(); dirty = true; }
  };
  const onUp = (e) => {
    if (!drag) return;
    const d = drag; drag = null; sheetEl.classList.remove('drag');
    if (d.moved || e.target !== cv) return;
    const o = pick(...local(e));
    if (o) { if (o.p.proxy) setSheet('castle'); else travel(o.p); }
  };
  addEventListener('mousemove', onMove); addEventListener('mouseup', onUp);
  function clampView() { const S = SHEETS[view.sheet], lim = S.w * (0.62 - 0.5 / view.zoom) + 1; view.x = clamp(view.x, S.cx - lim, S.cx + lim); view.y = clamp(view.y, S.cz - lim / ASPECT, S.cz + lim / ASPECT); }
  cv.addEventListener('mousemove', (e) => {
    if (drag?.moved) return;
    const o = pick(...local(e)), p = o ? o.p : null;
    cv.style.cursor = p ? 'pointer' : '';
    if (p !== view.hot) {
      items.get(view.hot?.id)?.classList.remove('hot');
      view.hot = p; dirty = true;
      if (p) {
        const b = items.get(p.id); if (b && !p.proxy) { b.classList.add('hot'); }
        const sub = p.proxy ? tr('点击展开城堡图', 'Click to open castle plan') : (p.room ? one(floorName(p.floor)) + ' · ' : '') + tr('点击前往', 'Click to travel');
        tip.innerHTML = `${bi(p.zh, p.en)}<small>${esc(sub)}</small>`;
        tip.style.display = 'block';
        const tw = tip.offsetWidth, th = tip.offsetHeight;
        tip.style.left = clamp(o.s[0] + 16, 8, W - tw - 8) + 'px'; tip.style.top = clamp(o.s[1] + 14, 8, H - th - 8) + 'px';
      } else tip.style.display = 'none';
    }
  });
  cv.addEventListener('mouseleave', () => { tip.style.display = 'none'; items.get(view.hot?.id)?.classList.remove('hot'); view.hot = null; dirty = true; });
  cv.addEventListener('wheel', (e) => {
    e.preventDefault(); e.stopPropagation();
    const [x, y] = local(e), before = toW(x, y);
    const nz = view.zoom * Math.pow(0.88, Math.sign(e.deltaY));
    const order = ['castle', 'grounds', 'world'], i = order.indexOf(view.sheet);
    if (nz > 3.2 && i > 0) { setSheet(order[i - 1]); return; }
    if (nz < 0.8 && i < 2) { setSheet(order[i + 1]); return; }
    view.zoom = clamp(nz, 0.85, 4);
    const after = toW(x, y); view.x += before[0] - after[0]; view.y += before[1] - after[1]; clampView(); dirty = true;
  }, { passive: false });

  function resize() {
    const r = sheetEl.getBoundingClientRect(); dpr = Math.min(2, devicePixelRatio || 1);
    if (r.width !== W || r.height !== H) { W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); dirty = true; }
  }
  let last = 0;
  const loop = (t) => { if (!alive) return; raf = requestAnimationFrame(loop); if (!root.isConnected) return; resize(); if (dirty || t - last > 80) { last = t; draw(); } };

  const room = ctx.world.interiorRoom && P.room(ctx.world.interiorRoom);
  setFloor(room && room.floor < 0 ? (FLOORS.includes(room.floor) ? room.floor : room.floor === -3 ? -2 : -4) : null);

  const api = {
    root, view,
    open(sheet) {
      alive = true; cancelAnimationFrame(raf);
      const c = ctx.camera.position, inside = Math.abs(c[0] - 52) < 300 && Math.abs(c[2] + 48) < 180 && c[1] < 320;
      setSheet(sheet || (ctx.world.interiorRoom || (inside && G.mode === 'explore') ? 'castle' : Math.hypot(c[0] - 90, c[2] + 190) < 800 ? 'grounds' : 'world'));
      resize(); draw(); raf = requestAnimationFrame(loop);
      return ensureSheet(view.sheet).then(() => { resize(); draw(); });
    },
    close() { alive = false; cancelAnimationFrame(raf); tip.style.display = 'none'; view.hot = null; search.blur(); },
    setSheet: (k) => { setSheet(k); return ensureSheet(k).then(() => { resize(); draw(); }); },
    setFloor: (f) => { setFloor(f); draw(); },
    hover(id) { view.hot = places.find((p) => p.id === id) || null; draw(); },
    redraw() { resize(); draw(); },
    relabel() {
      loading.textContent = tr('墨迹未干…', 'The ink is drying…');
      for (const b of tabs.children) { const s = SHEETS[b.dataset.id]; b.innerHTML = bi(s.zh, s.en); }
      search.placeholder = tr('寻访何处…', 'Search…');
      head.innerHTML = bi('舆图', 'Map'); note.innerHTML = (api.noteText || noteText)();
      flLabel.textContent = tr('楼层', 'Floor');
      for (const b of floors.querySelectorAll('button')) { b.title = flTitle(b._f); if (b._f === null) b.textContent = flTitle(null); }
      fillList(); tip.style.display = 'none'; dirty = true;
    },
    /** Internals for touch gestures (gameplay-touch). */
    touch: { canvas: cv, tip, pick, travel, toW, toS, scale, clampView, hits: () => hits, size: () => [W, H], dirty: () => { dirty = true; }, sheet: setSheet },
  };
  return api;
}

// ---------------------------------------------------------------- ink glyphs
function drawGlyph(g, q, R) {
  const { x, y, s } = q;
  g.lineJoin = 'round'; g.lineCap = 'round';
  if (q.t === 'm') {
    const w = s * 1.25, lean = (R() - 0.5) * s * 0.4, px = x + lean, py = y - s;
    g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * 0.4, y - s * 0.45, px, py); g.quadraticCurveTo(x + w * 0.35, y - s * 0.5, x + w, y);
    g.fillStyle = 'rgba(228,211,174,.92)'; g.fill();
    g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(x + w * 0.35, y - s * 0.5, x + w, y); g.lineTo(x + w * 0.1, y); g.quadraticCurveTo(px + w * 0.15, y - s * 0.5, px, py); g.fillStyle = ink(0.2); g.fill();
    g.strokeStyle = ink(0.4); g.lineWidth = 1; g.beginPath();
    for (let i = 1; i < 6; i++) { const t = i / 6; g.moveTo(lerp(px, x + w * 0.15, t), lerp(py, y, t)); g.lineTo(lerp(px, x + w, t) - 2, lerp(py, y, t) + s * 0.12); }
    g.stroke();
    g.strokeStyle = ink(0.75); g.lineWidth = 1.7; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * 0.4, y - s * 0.45, px, py); g.quadraticCurveTo(x + w * 0.35, y - s * 0.5, x + w, y); g.stroke();
    return;
  }
  g.fillStyle = ink(0.16); g.beginPath(); g.ellipse(x + s * 0.3, y, s * 0.5, s * 0.16, 0, 0, 7); g.fill();
  g.strokeStyle = ink(0.8); g.lineWidth = Math.max(1, s * 0.09);
  g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - s * 0.5); g.stroke();
  if (q.t === 'p') {
    g.beginPath();
    g.moveTo(x, y - s * 1.5); g.lineTo(x + s * 0.28, y - s * 0.95); g.lineTo(x + s * 0.14, y - s * 0.95); g.lineTo(x + s * 0.45, y - s * 0.35); g.lineTo(x - s * 0.45, y - s * 0.35); g.lineTo(x - s * 0.14, y - s * 0.95); g.lineTo(x - s * 0.28, y - s * 0.95); g.closePath();
    g.fillStyle = 'rgba(196,190,150,1)'; g.fill(); g.fillStyle = 'rgba(70,84,52,.45)'; g.fill(); g.stroke();
    g.beginPath(); g.moveTo(x, y - s * 1.4); g.lineTo(x + s * 0.4, y - s * 0.38); g.lineTo(x + s * 0.05, y - s * 0.38); g.closePath(); g.fillStyle = ink(0.3); g.fill();
  } else {
    const r = s * 0.52, cy = y - s * 0.9;
    g.beginPath();
    for (let i = 0; i <= 7; i++) { const a = (i / 7) * 6.283, a2 = a + 0.45, rr = r * (0.9 + R() * 0.2); const px = x + Math.cos(a) * rr, py = cy + Math.sin(a) * rr; if (!i) g.moveTo(px, py); else g.quadraticCurveTo(x + Math.cos(a2 - 0.9) * rr * 1.35, cy + Math.sin(a2 - 0.9) * rr * 1.35, px, py); }
    g.fillStyle = 'rgb(214,202,160)'; g.fill(); g.fillStyle = q.big ? 'rgba(110,110,50,.4)' : 'rgba(100,112,60,.35)'; g.fill(); g.stroke();
    g.beginPath(); g.arc(x + r * 0.1, cy + r * 0.1, r * 0.65, -0.2, 1.7); g.strokeStyle = ink(0.4); g.stroke();
    if (q.big) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = R() * 6.28; g.moveTo(x + Math.cos(a) * r * 0.3, cy + Math.sin(a) * r * 0.3); g.lineTo(x + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8); } g.stroke(); }
  }
}
function drawHouse(g, x, y, s, R) {
  g.lineWidth = 1.2; g.strokeStyle = ink(0.85); g.lineJoin = 'round';
  g.fillStyle = '#e6d4ac'; g.fillRect(x - s / 2, y - s * 0.6, s, s * 0.6); g.strokeRect(x - s / 2, y - s * 0.6, s, s * 0.6);
  g.beginPath(); g.moveTo(x - s * 0.65, y - s * 0.6); g.lineTo(x + (R() - 0.5) * 2, y - s * 1.25); g.lineTo(x + s * 0.65, y - s * 0.6); g.closePath(); g.fillStyle = 'rgba(130,70,40,.85)'; g.fill(); g.stroke();
}
function drawCastleIcon(g, x, y, R) {
  g.save(); g.translate(x, y + 18); g.lineJoin = 'round';
  const halo = g.createRadialGradient(0, -24, 10, 0, -24, 70); halo.addColorStop(0, 'rgba(232,216,180,.95)'); halo.addColorStop(1, 'rgba(232,216,180,0)'); g.fillStyle = halo; g.fillRect(-80, -100, 160, 150);
  const tower = (tx, w, hgt, roof) => {
    g.fillStyle = '#e8d8b4'; g.strokeStyle = ink(0.95); g.lineWidth = 1.6;
    g.fillRect(tx - w / 2, -hgt, w, hgt); g.fillStyle = ink(0.25); g.fillRect(tx + w * 0.1, -hgt, w * 0.4, hgt); g.strokeRect(tx - w / 2, -hgt, w, hgt);
    g.beginPath(); g.moveTo(tx - w / 2 - 2, -hgt); g.lineTo(tx, -hgt - roof); g.lineTo(tx + w / 2 + 2, -hgt); g.closePath(); g.fillStyle = `rgba(${RED},.85)`; g.fill(); g.stroke();
    g.fillStyle = ink(0.9); g.fillRect(tx - 1.2, -hgt + 6, 2.4, 5);
  };
  tower(-8, 12, 52, 22); tower(14, 11, 44, 18); tower(-30, 10, 34, 16);
  g.fillStyle = '#e8d8b4'; g.fillRect(-40, -20, 84, 20); g.strokeRect(-40, -20, 84, 20);
  g.beginPath(); for (let i = -40; i < 44; i += 8) { g.rect(i, -24, 4, 4); } g.fillStyle = ink(0.8); g.fill();
  tower(34, 12, 30, 14); tower(-44, 10, 26, 12); tower(2, 14, 28, 14);
  g.fillStyle = ink(0.9); g.beginPath(); g.arc(2, -4, 4, Math.PI, 0); g.lineTo(6, 0); g.lineTo(-2, 0); g.fill();
  g.restore();
}
function drawBuilding(g, b, X, Y, s, k, R, sketch, path) {
  const hgt = clamp((b.apexY - 64) / 160, 0, 1);
  const tower = b.kind === 'tower' || b.kind === 'turret';
  const cx = X(b.center[0]), cy = Y(b.center[1]);
  const tone = tower ? `rgb(${lerp(196, 170, hgt)},${lerp(160, 112, hgt)},${lerp(118, 84, hgt)})` : `rgb(${lerp(206, 184, hgt)},${lerp(184, 156, hgt)},${lerp(146, 122, hgt)})`;
  const outline = () => { if (b.shape === 'round' && !(b.facets && b.facets < 12)) { g.beginPath(); g.arc(cx, cy, b.radius * s, 0, 7); } else path(b.footprint, true); };
  outline(); g.fillStyle = b.id === 'great_hall' ? 'rgb(196,140,104)' : tone; g.fill();
  if (k === 'castle') {
    g.save(); outline(); g.clip();
    if (b.shape === 'round') {
      const r = b.radius * s;
      g.fillStyle = ink(0.2); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r + 2, -0.8, 2.36); g.fill();
      g.strokeStyle = ink(0.35); g.lineWidth = 1; g.beginPath();
      const form = b.roof?.form;
      if (form === 'battlement') { g.arc(cx, cy, r * 0.78, 0, 7); }
      else for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
      g.stroke();
    } else {
      g.translate(cx, cy); g.rotate(-(b.yaw || 0));
      let L = b.size[0] * s, Wd = b.size[1] * s; const alongZ = b.roof?.axis === 'z' || (!b.roof?.axis && Wd > L);
      if (alongZ) { g.rotate(Math.PI / 2); [L, Wd] = [Wd, L]; }
      const form = b.roof?.form;
      // which side faces the light
      const ang = -(b.yaw || 0) + (alongZ ? Math.PI / 2 : 0), sgn = Math.cos(ang) - Math.sin(ang) > 0 ? 1 : -1;
      if (form === 'battlement' || form === 'none') { g.strokeStyle = ink(0.4); g.lineWidth = 1.2; g.strokeRect(-L / 2 + 5, -Wd / 2 + 5, L - 10, Wd - 10); g.setLineDash([3, 4]); g.lineWidth = 3; g.strokeRect(-L / 2 + 2, -Wd / 2 + 2, L - 4, Wd - 4); g.setLineDash([]); }
      else {
        const inset = form === 'gable' ? 0 : Math.min(Wd / 2, L / 2);
        g.fillStyle = ink(0.2); g.beginPath(); g.moveTo(-L / 2, (sgn * Wd) / 2); g.lineTo(-L / 2 + inset, 0); g.lineTo(L / 2 - inset, 0); g.lineTo(L / 2, (sgn * Wd) / 2); g.fill();
        g.strokeStyle = ink(0.16); g.lineWidth = 1; g.beginPath(); for (let t = -L / 2; t < L / 2; t += 6) { g.moveTo(t, 0); g.lineTo(t, (sgn * Wd) / 2); } g.stroke();
        g.strokeStyle = ink(0.6); g.lineWidth = 1.3; g.beginPath(); g.moveTo(-L / 2 + inset, 0); g.lineTo(L / 2 - inset, 0);
        if (inset) for (const sx of [-1, 1]) for (const sy of [-1, 1]) { g.moveTo(sx * (L / 2 - inset), 0); g.lineTo((sx * L) / 2, (sy * Wd) / 2); }
        g.stroke();
      }
    }
    g.restore();
    if (b.shape === 'round') { outline(); g.strokeStyle = ink(0.9); g.lineWidth = b.tier === 'minor' ? 1.3 : 2; g.stroke(); g.fillStyle = ink(0.8); g.beginPath(); g.arc(cx, cy, 1.8, 0, 7); g.fill(); }
    else sketch(b.footprint, true, 2, 0.9);
  } else { outline(); g.strokeStyle = ink(0.85); g.lineWidth = 1.1; g.stroke(); }
}

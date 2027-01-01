// Touch gestures for gameplay's map: drag to pan, pinch to zoom, tap to travel.
import { el, clamp, esc } from './core.js';
import { tr } from '../../i18n/lang.js';

const ORDER = ['castle', 'grounds', 'world'];

export function attachMap(map, close) {
  const M = map.touch; if (!M || map.root._tc) return;
  map.root._tc = true;
  const cv = M.canvas, view = map.view, sheet = cv.parentElement;
  cv.dataset.tcGestures = '';

  const aside = map.root.querySelector('aside'), h2 = aside.querySelector('h2');
  const head = el('div', 'tc-maphead'); h2.before(head); head.append(h2);
  const x = el('button', 'tc-x', '×', head); x.setAttribute('aria-label', tr('关闭', 'Close')); x.dataset.tc = 'close';
  x.addEventListener('click', (e) => { e.stopPropagation(); close(); });
  const note = aside.querySelector(':scope > .note');
  map.noteText = () => tr('轻点地名前往 · 双指缩放', 'Tap a place to travel · pinch to zoom');
  if (note) note.innerHTML = map.noteText();

  const tools = el('div', 'tc-maptools', null, sheet);
  const zoomBy = (k) => { const [W, H] = M.size(); step(view.zoom * k, W / 2, H / 2, true); };
  for (const [id, t, k] of [['zoomin', '+', 1.5], ['zoomout', '−', 1 / 1.5]]) {
    const b = el('button', '', t, tools); b.dataset.tc = id;
    b.addEventListener('click', (e) => { e.stopPropagation(); zoomBy(k); });
  }

  /** Zoom about a screen point. Crossing the limits changes sheet, as the wheel does. */
  function step(nz, sx, sy, cross) {
    const i = ORDER.indexOf(view.sheet);
    if (cross && nz > 3.2 && i > 0) { M.sheet(ORDER[i - 1]); return false; }
    if (cross && nz < 0.8 && i < 2) { M.sheet(ORDER[i + 1]); return false; }
    const before = M.toW(sx, sy);
    view.zoom = clamp(nz, 0.85, 4);
    const after = M.toW(sx, sy);
    view.x += before[0] - after[0]; view.y += before[1] - after[1];
    M.clampView(); M.dirty();
    return true;
  }

  /** Forgiving hit test for fingers. */
  function pick(px, py) {
    const o = M.pick(px, py); if (o) return o;
    let best = null, bd = 30;
    for (const q of M.hits()) {
      let d = Math.hypot(q.s[0] - px, q.s[1] - py);
      if (q.box) { const dx = Math.max(q.box[0] - px, 0, px - q.box[2]), dy = Math.max(q.box[1] - py, 0, py - q.box[3]); d = Math.min(d, Math.hypot(dx, dy) + 10); }
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }
  function mark(o) {
    const p = o?.p || null;
    if (p === view.hot) return;
    view.hot = p; M.dirty();
    if (!p) { M.tip.style.display = 'none'; return; }
    const [W, H] = M.size();
    M.tip.innerHTML = `${esc(tr(p.zh, p.en))}<small>${p.proxy ? tr('展开城堡图', 'Open castle plan') : tr('前往', 'Travel')}</small>`;
    M.tip.style.display = 'block';
    const tw = M.tip.offsetWidth, th = M.tip.offsetHeight;
    M.tip.style.left = clamp(o.s[0] - tw / 2, 8, Math.max(8, W - tw - 8)) + 'px';
    M.tip.style.top = clamp(o.s[1] - th - 28 < 8 ? o.s[1] + 30 : o.s[1] - th - 28, 8, Math.max(8, H - th - 8)) + 'px';
  }

  const pts = new Map();
  let g = null;
  const local = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const pair = () => { const [a, b] = [...pts.values()]; return { c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])) }; };
  const rebase = (multi) => {
    if (pts.size >= 2) { const { c, d } = pair(); g = { multi: true, moved: true, d, z: view.zoom, w: M.toW(...c), locked: g?.locked }; }
    else if (pts.size === 1) { const p = [...pts.values()][0]; g = { multi, moved: multi, p, x: view.x, y: view.y, t: performance.now() }; }
    else g = null;
  };

  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch {}
    pts.set(e.pointerId, local(e));
    rebase(pts.size > 1);
    if (pts.size === 1) mark(pick(...g.p)); else mark(null);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId) || !g) return;
    const p = local(e); pts.set(e.pointerId, p);
    if (pts.size >= 2) {
      const { c, d } = pair(), nz = g.z * (d / g.d);
      if (!g.locked && !step(nz, c[0], c[1], true)) { rebase(true); g.locked = true; return; }
      view.zoom = clamp(nz, 0.85, 4);
      const now = M.toW(...c); view.x += g.w[0] - now[0]; view.y += g.w[1] - now[1];
      M.clampView(); M.dirty();
      return;
    }
    const dx = p[0] - g.p[0], dy = p[1] - g.p[1];
    if (!g.moved && Math.hypot(dx, dy) > 10) { g.moved = true; mark(null); }
    if (g.moved) { view.x = g.x - dx / M.scale(); view.y = g.y - dy / M.scale(); M.clampView(); M.dirty(); }
  });
  const end = (e, cancel) => {
    if (!pts.has(e.pointerId)) return;
    const was = g; pts.delete(e.pointerId); rebase(true);
    if (!was || was.moved || was.multi) return;
    mark(null);
    if (cancel) return;
    const o = pick(...was.p);
    if (o) { if (o.p.proxy) M.sheet('castle'); else M.travel(o.p); }
  };
  cv.addEventListener('pointerup', (e) => end(e, false));
  cv.addEventListener('pointercancel', (e) => end(e, true));
  // keep the mouse path out of it
  for (const k of ['mousedown', 'mouseup', 'mousemove', 'mouseleave']) cv.addEventListener(k, (e) => e.stopImmediatePropagation(), true);
  cv.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  cv.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
}

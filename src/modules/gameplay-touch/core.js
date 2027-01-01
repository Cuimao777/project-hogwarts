// Shared touch layer: joystick, drag-to-look, multi-touch buttons, popovers and page guards.
// Used by the full world (app.js) and the lite edition (lite/touch.js). Keep it free of gameplay imports.
import { icon } from './icons.js';
import { CORE_CSS } from './style.js';

export { icon };
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Single language when the host provides one (src/i18n/lang.js); the lite edition stays bilingual.
const LANG = () => globalThis.hogwartsLang;
const pick = (zh, en, both) => (LANG() ? LANG().tr(zh, en && String(en).trim()) : both);
export const bi = (zh, en) => (LANG() ? `<span class="zh">${esc(pick(zh, en))}</span>` : `<span class="zh">${esc(zh)}</span>${en && en !== zh ? `<span class="en">${esc(en)}</span>` : ''}`);
export function el(tag, cls, html, parent) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  if (tag === 'button') { e.type = 'button'; e.tabIndex = -1; }
  if (parent) parent.append(e);
  return e;
}

const isField = (t) => !!t?.closest?.('input:not([type=range]):not([type=checkbox]):not([type=button]), textarea, select, [contenteditable=""], [contenteditable="true"]');

// ------------------------------------------------------------------ fullscreen
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
export const canFullscreen = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
export const isFullscreen = () => !!fsEl();
export async function toggleFullscreen() {
  try {
    if (fsEl()) { await (document.exitFullscreen || document.webkitExitFullscreen).call(document); return false; }
    const d = document.documentElement, req = d.requestFullscreen || d.webkitRequestFullscreen;
    if (!req) return null;
    await req.call(d, { navigationUI: 'hide' });
    try { await screen.orientation?.lock?.('landscape'); } catch {}
    return true;
  } catch { return null; }
}

// ------------------------------------------------------------------ magic bridge
/**
 * Drives water-magic's own mouse handlers with synthetic events, so casting, holding, counter-casting
 * and rune strokes behave exactly as they do with a mouse. Other handlers never see these events.
 */
export function magicBridge(engine) {
  const I = engine.input, m = I.mouse;
  const svc = () => engine.services.get('magic');
  const send = (type, button, locked) => {
    const e = { type, button, buttons: type === 'mousedown' ? (button === 2 ? 2 : 1) : 0, movementX: 0, movementY: 0, clientX: m.x * innerWidth, clientY: m.y * innerHeight, isTrusted: false, touch: true, preventDefault() {}, stopPropagation() {} };
    const was = m.locked; m.locked = locked;
    try { for (const h of I.handlers) if (h.type === type && /magic/.test(h.owner || '')) { if (h.fn(e) === true) break; } }
    catch (err) { console.warn('[touch] magic', err); }
    finally { m.locked = was; }
  };
  const has = () => I.handlers.some((h) => h.type === 'mousedown' && /magic/.test(h.owner || ''));
  let held = false, pen = false;
  const B = {
    get available() { return !!svc(); },
    get drawing() { return pen; },
    get holding() { return held; },
    /** Press the cast button: acts like a left press under pointer lock (Levioso carries while held). */
    press() {
      const s = svc(); if (!s) return;
      if (!has()) { s.cast?.(s.selected, { source: 'player' }); return; }
      if (s.selected === 'runes' && !s.carrying) { s.cast('runes', { source: 'player', assisted: true }); return; }
      held = true; send('mousedown', 0, true);
    },
    release() { if (!held) return; held = false; send('mouseup', 0, true); },
    /** Cast at a point of the view (0..1). */
    castAt(u, v) {
      const s = svc(); if (!s) return;
      if (s.carrying) { B.press(); B.release(); return; }
      if (s.selected === 'runes' || !has()) { s.cast(s.selected, { source: 'player', dir: engine.camera.ray(u, v).dir, live: true, ...(s.selected === 'runes' ? { assisted: true } : {}) }); return; }
      if (held) B.release();
      m.x = u; m.y = v; send('mousedown', 0, false); send('mouseup', 0, false);
    },
    counter() {
      const s = svc(); if (!s) return;
      if (!has()) { s.dismiss?.(); return; }
      if (held) B.release();
      send('mousedown', 2, true); send('mouseup', 2, true);
    },
    // The stroke begins once the finger travels, so a second finger can still turn the gesture into a look.
    penDown(u, v) {
      if (!has()) return false;
      if (held) B.release();
      pen = { u, v, t: performance.now(), live: false }; return true;
    },
    penMove(u, v) {
      if (!pen) return;
      if (!pen.live) {
        if (Math.hypot((u - pen.u) * innerWidth, (v - pen.v) * innerHeight) < 7) return;
        pen.live = true; m.x = pen.u; m.y = pen.v; send('mousedown', 0, false);
      }
      m.x = clamp(u, 0, 1); m.y = clamp(v, 0, 1);
    },
    /** Returns true when the gesture was a tap. */
    penUp(cancel) {
      if (!pen) return false;
      const p = pen; pen = false;
      if (p.live) {
        if (cancel) for (const h of I.handlers) if (h.type === 'mousemove' && /magic/.test(h.owner || '')) h.fn({ movementX: 50, movementY: 0 });
        send('mouseup', 0, false);
        return false;
      }
      return !cancel && performance.now() - p.t < 600 ? [p.u, p.v] : false;
    },
    cancel() { B.release(); B.penUp(true); },
  };
  return B;
}

// ------------------------------------------------------------------ layer
/**
 * host: {
 *   canvas, css, wood,
 *   look(dx, dy)            pixels dragged
 *   stick(x, y, run)        x right, y forward, each -1..1
 *   tap(x, y)               short tap on the scene
 *   pen: { active(), down(u,v), move(u,v), up(cancel) }
 *   pinch(k)                optional; k > 1 spreads
 *   activity()
 * }
 */
export function createLayer(host) {
  const canvas = host.canvas, html = document.documentElement;
  html.classList.add('tc-on');
  let meta = document.querySelector('meta[name=viewport]');
  const metaWas = meta?.content;
  if (!meta) { meta = el('meta'); meta.name = 'viewport'; document.head.append(meta); }
  meta.content = 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover';
  const style = el('style'); style.dataset.owner = 'gameplay-touch'; style.textContent = CORE_CSS + (host.css || '');
  document.head.append(style);

  // Between the canvas and #ui, so every existing panel and any later overlay stays on top of the controls.
  const root = el('div', 'tc'); root.dataset.owner = 'gameplay-touch';
  if (host.wood) root.style.setProperty('--tc-wood', host.wood);
  canvas.after(root);
  const hud = el('div', 'tc-hud', null, root);
  const frame = el('div', 'tc-frame', `<span>${bi('单指书写 · 轻点铭刻法印 · 双指环顾', 'Draw · tap for a sigil · two fingers look')}</span>`, hud); frame.hidden = true;
  const stickEl = el('div', 'tc-stick', `<svg viewBox="0 0 100 100" fill="currentColor"><path d="M50 8l4 6h-8zM50 92l4-6h-8zM8 50l6-4v8zM92 50l-6 4v-8z"/></svg><div class="runlbl">${bi('疾行', ' Run')}</div>`, hud);
  const knob = el('div', 'tc-knob', null, stickEl), runLbl = stickEl.querySelector('.runlbl');
  const bar = el('div', 'tc-bar', null, hud), bar2 = el('div', 'tc-bar right', null, hud);
  const aux = el('div', 'tc-aux', null, hud), pad = el('div', 'tc-pad', null, hud), mid = el('div', 'tc-mid', null, hud);
  const hintEl = el('div', 'tc-hint', '', hud);
  const aim = el('div', 'tc-aim', null, root); aim.hidden = true;
  const probe = el('div', '', null, root); probe.style.cssText = 'position:absolute;visibility:hidden;left:var(--tc-l);bottom:var(--tc-b);width:var(--S);height:var(--S)';

  const offs = [];
  const on = (t, type, fn, o) => { t.addEventListener(type, fn, o); offs.push(() => t.removeEventListener(type, fn, o)); };

  const L = { root, hud, bar, bar2, aux, pad, mid, stickEl, stick: { x: 0, y: 0, run: false, live: false }, stickOn: true, runOn: true, enabled: true, pop: null, buttons: new Map(), lastTouch: 0, touches: 0 };

  // ---------------------------------------------------------------- guards
  const mine = (t) => t === canvas || (root.contains(t) && !t.closest('.tc-pop'));
  const foreign = (t) => !!t?.closest?.('[data-touch-ui]');
  const blocked = () => document.body.dataset.dialogue !== undefined;
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };
  on(window, 'touchstart', (e) => {
    L.lastTouch = performance.now();
    if (foreign(e.target)) return;
    if (mine(e.target)) stop(e);
    else if (e.touches.length > 1 && !isField(e.target) && !e.target.closest?.('[data-tc-gestures]')) stop(e);
  }, { passive: false });
  on(window, 'touchmove', (e) => {
    if (foreign(e.target)) return;
    if (mine(e.target) || (e.touches.length > 1 && !e.target.closest?.('[data-tc-gestures]'))) stop(e);
  }, { passive: false });
  for (const g of ['gesturestart', 'gesturechange', 'gestureend']) on(document, g, stop, { passive: false });
  on(window, 'dblclick', (e) => { if (!isField(e.target) && !foreign(e.target)) stop(e); }, { passive: false });
  on(window, 'contextmenu', (e) => { if (!isField(e.target) && !foreign(e.target)) stop(e); });
  on(window, 'selectstart', (e) => { const t = e.target.nodeType === 1 ? e.target : e.target.parentElement; if (!isField(t) && !foreign(t)) stop(e); });
  on(window, 'dragstart', (e) => { if (!isField(e.target) && !foreign(e.target)) stop(e); });
  // Compatibility mouse events that slip through after a touch must not reach the engine.
  on(window, 'mousedown', (e) => {
    if (e.target !== canvas) return;
    if (e.sourceCapabilities?.firesTouchEvents || performance.now() - L.lastTouch < 700) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
  on(window, 'wheel', (e) => { if (e.ctrlKey) stop(e); }, { passive: false });

  // ---------------------------------------------------------------- geometry
  let geo = { x: 90, y: 300, r: 62 };
  const measure = () => {
    const w = innerWidth, h = innerHeight, s = Math.min(w, h);
    html.style.setProperty('--tc-u', String(clamp(s / 400, 0.92, 1.3).toFixed(3)));
    html.classList.toggle('tc-short', h < 560);
    const r = probe.getBoundingClientRect();
    geo = { x: r.left + r.width / 2 + 14, y: r.top + r.height / 2 - 8, r: r.width / 2 || 62 };
    if (!stickPtr) placeStick(geo.x, geo.y);
    checkRotate();
  };
  const placeStick = (x, y) => { stickEl.style.transform = `translate(${x}px, ${y}px)`; };

  // ---------------------------------------------------------------- rotate hint
  const rot = el('div', 'tc-rotate', `${icon('rotate')}<b>请横屏游玩</b><i>Turn your device sideways</i>`, document.body);
  rot.dataset.owner = 'gameplay-touch';
  const skip = el('button', '', '仍然竖屏 · Continue anyway', rot);
  const relabel = () => {
    if (!LANG()) return;
    frame.firstChild.innerHTML = bi('单指书写 · 轻点铭刻法印 · 双指环顾', 'Draw · tap for a sigil · two fingers look');
    runLbl._k = null;
    rot.querySelector('b').textContent = pick('请横屏游玩', 'Turn your device sideways');
    rot.querySelector('i').style.display = 'none';
    skip.textContent = pick('仍然竖屏', 'Continue anyway');
  };
  let rotSkipped = false;
  skip.addEventListener('click', () => { rotSkipped = true; checkRotate(); });
  function checkRotate() {
    // The on-screen keyboard shrinks the viewport; that is not a rotation.
    if (isField(document.activeElement)) return;
    const portrait = innerHeight > innerWidth * 1.05 && innerWidth < 900;
    if (!portrait) rotSkipped = false;
    const show = portrait && !rotSkipped;
    if (show && !rot.classList.contains('on')) releaseAll();
    rot.classList.toggle('on', show);
  }

  // ---------------------------------------------------------------- pointers
  const ptrs = new Map(); // pointerId -> record
  let stickPtr = null, lookPtr = null, penPtr = null, pinchD = 0;
  const uv = (x, y) => [clamp(x / innerWidth, 0, 1), clamp(y / innerHeight, 0, 1)];

  function setStick(x, y, run) {
    const s = L.stick;
    if (s.x === x && s.y === y && s.run === run) return;
    s.x = x; s.y = y; s.run = run;
    stickEl.classList.toggle('run', run);
    host.stick?.(x, y, run);
  }
  function moveStick(p) {
    const R = geo.r * 0.8;
    let dx = p.x - p.cx, dy = p.y - p.cy; const d = Math.hypot(dx, dy), k = d / R;
    // dragging far past the rim pulls the base along
    if (k > 1.9) { const pull = d - R * 1.9; p.cx += (dx / d) * pull; p.cy += (dy / d) * pull; dx = p.x - p.cx; dy = p.y - p.cy; placeStick(p.cx, p.cy); }
    const n = Math.hypot(dx, dy) || 1, mag = Math.min(1, k);
    knob.style.transform = `translate(${(dx / n) * mag * R}px, ${(dy / n) * mag * R}px)`;
    const dead = 0.12, out = mag < dead ? 0 : Math.min(1, (mag - dead) / 0.78);
    const fwd = -dy / n;
    const run = L.runOn && (L.stick.run ? k > 1.15 && fwd > 0.5 : k > 1.35 && fwd > 0.6);
    setStick(out ? (dx / n) * out : 0, out ? fwd * out : 0, run);
  }
  function endStick() {
    stickPtr = null; L.stick.live = false;
    stickEl.classList.remove('live'); knob.style.transform = ''; placeStick(geo.x, geo.y);
    setStick(0, 0, false);
  }

  const scenePtrs = () => [...ptrs.values()].filter((p) => p.kind === 'look' || p.kind === 'pen' || p.kind === 'pinch');
  const spread = () => { const [a, b] = scenePtrs(); return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };

  function down(e) {
    const t = e.target;
    if (!t || foreign(t)) return;
    const inside = root.contains(t);
    if (!inside && t !== canvas) return;
    L.lastActive = performance.now(); host.activity?.();
    if (inside && t.closest('.tc-pop')) return;
    if (blocked()) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isField(document.activeElement)) document.activeElement.blur();
    const p = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: 0, kind: '' };
    const b = inside ? t.closest('.tc-btn') : null;
    if (b?._tc) {
      e.preventDefault();
      p.kind = 'btn'; p.b = b; ptrs.set(p.id, p);
      try { b.setPointerCapture(e.pointerId); } catch {}
      b.classList.add('down');
      if (L.pop && b._tc.pop !== L.pop.name) closePop();
      safe(() => b._tc.down?.(p));
      return;
    }
    if (L.pop) { closePop(); return; }
    if (!L.enabled || t !== canvas) return;
    const penOn = !!host.pen?.active();
    const nearStick = Math.hypot(p.x - geo.x, p.y - geo.y) < geo.r * 1.15;
    const inZone = L.stickOn && !stickPtr && (penOn ? nearStick : p.x < innerWidth * 0.38 && p.y > innerHeight * 0.3);
    ptrs.set(p.id, p);
    if (inZone) {
      p.kind = 'stick'; stickPtr = p; L.stick.live = true;
      // touching the resting stick grabs it in place; elsewhere the base centres under the thumb
      const grab = Math.hypot(p.x - geo.x, p.y - geo.y) < geo.r * 0.5;
      p.cx = grab ? geo.x : clamp(p.x, geo.r, innerWidth - geo.r); p.cy = grab ? geo.y : clamp(p.y, geo.r, innerHeight - geo.r);
      placeStick(p.cx, p.cy); stickEl.classList.add('live'); moveStick(p);
      return;
    }
    const others = scenePtrs();
    if (others.length) {
      for (const o of others) { o.multi = true; if (o.kind === 'pen') { host.pen.up(true); penPtr = null; } o.kind = host.pinch && !penOn ? 'pinch' : 'look'; }
      p.multi = true; p.kind = others[0].kind; lookPtr = others[0]; pinchD = spread();
      return;
    }
    if (penOn && host.pen.down(...uv(p.x, p.y)) !== false) { p.kind = 'pen'; penPtr = p; return; }
    p.kind = 'look'; lookPtr = p;
  }

  function move(e) {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY; p.moved = Math.max(p.moved, Math.hypot(p.x - p.x0, p.y - p.y0));
    L.lastActive = performance.now();
    switch (p.kind) {
      case 'stick': moveStick(p); break;
      case 'look': if (p === lookPtr && (p.moved > 6 || p.dragging || p.multi)) { const first = !p.dragging; p.dragging = true; host.look?.(first && !p.multi ? p.x - p.x0 : dx, first && !p.multi ? p.y - p.y0 : dy); } break;
      case 'pen': host.pen.move(...uv(p.x, p.y)); break;
      case 'pinch': { const d = spread(); if (d > 10 && pinchD > 10) host.pinch(d / pinchD); pinchD = d; break; }
      case 'btn': if (p.b._tc) safe(() => p.b._tc.move?.(p, dx, dy)); break;
    }
  }

  function up(e, cancel) {
    const p = ptrs.get(e.pointerId); if (!p) return;
    ptrs.delete(p.id);
    finish(p, cancel);
  }
  function finish(p, cancel) {
    const tap = !cancel && !p.multi && p.moved < 12 && performance.now() - p.t0 < 450;
    switch (p.kind) {
      case 'stick': endStick(); if (tap) safe(() => host.tap?.(p.x, p.y)); break;
      case 'pen': penPtr = null; host.pen.up(cancel); break;
      case 'look': case 'pinch': {
        const rest = scenePtrs();
        lookPtr = rest[0] || null; if (lookPtr) { lookPtr.kind = 'look'; lookPtr.dragging = true; }
        if (tap) safe(() => host.tap?.(p.x, p.y));
        break;
      }
      case 'btn': {
        const d = p.b._tc; p.b.classList.remove('down');
        if (!d) break;
        safe(() => d.up?.(p, cancel));
        if (!cancel && d.tap && p.moved < 40) safe(() => d.tap(p));
        break;
      }
    }
  }
  function safe(f) { try { return f(); } catch (err) { console.warn('[touch]', err); } }
  function releaseAll() {
    const all = [...ptrs.values()]; ptrs.clear();
    for (const p of all) finish(p, true);
    aim.hidden = true;
  }
  on(window, 'pointerdown', down);
  on(window, 'pointermove', move);
  on(window, 'pointerup', (e) => up(e, false));
  on(window, 'pointercancel', (e) => up(e, true));
  on(window, 'blur', releaseAll);
  on(document, 'visibilitychange', () => { if (document.hidden) releaseAll(); });
  // a dialogue opened by another module takes over
  const mo = new MutationObserver(() => { if (blocked()) { releaseAll(); closePop(); } host.dialogue?.(blocked()); });
  mo.observe(document.body, { attributes: true, attributeFilter: ['data-dialogue'] });

  // ---------------------------------------------------------------- buttons
  /**
   * def: { id, icon, zh, en, tap, down, move, up, hold(on), cls, on, dim, hot, badge, pop }
   */
  function button(def) {
    const b = el('button', 'tc-btn');
    b.dataset.tc = def.id;
    paint(b, def);
    return b;
  }
  function paint(b, def) {
    if (def.hold && !def.down) { def.down = () => def.hold(true); def.up = () => def.hold(false); }
    b._tc = def;
    const pill = /pill/.test(def.cls || '');
    const key = [def.icon, def.zh, def.en, def.badge, pill, LANG()?.get()].join('|');
    if (b._key !== key) {
      b._key = key;
      const lbl = bi(def.zh, def.en);
      b.innerHTML = (def.icon ? icon(def.icon) : '') + (pill ? `<span class="lbl">${lbl}</span>` : lbl) + (def.badge ? `<span class="badge">${esc(def.badge)}</span>` : '');
      b.setAttribute('aria-label', pick(def.zh, def.en, `${def.zh} ${def.en || ''}`.trim()));
    }
    const cls = `tc-btn ${def.cls || ''}${!pill && (LANG()?.get() === 'en' ? String(pick(def.zh, def.en)).length > 6 : String(def.zh).length > 3) ? ' long' : ''}${def.on ? ' on' : ''}${def.dim ? ' dim' : ''}${def.hot ? ' hot' : ''}${b.classList.contains('down') ? ' down' : ''}`;
    if (b.className !== cls) b.className = cls;
  }
  /** Reconcile a container with a list of defs (null leaves a gap). Held buttons survive updates. */
  function fill(box, defs, cols) {
    const sig = defs.map((d) => d?.id || '-').join(',') + '#' + (cols || '');
    if (box._sig !== sig) {
      const old = new Map();
      for (const c of box.children) if (c.dataset.tc) { old.set(c.dataset.tc, c); L.buttons.delete(c.dataset.tc); }
      const ids = new Set(defs.filter(Boolean).map((d) => d.id));
      for (const p of [...ptrs.values()]) if (p.kind === 'btn' && box.contains(p.b) && !ids.has(p.b.dataset.tc)) { ptrs.delete(p.id); finish(p, true); }
      box._sig = sig;
      if (cols) box.style.gridTemplateColumns = `repeat(${cols}, auto)`;
      const kids = defs.map((d) => {
        if (!d) return el('div', 'cell');
        let b = old.get(d.id);
        if (b) paint(b, d); else b = button(d);
        box.append(b); L.buttons.set(d.id, b); return b;
      });
      box.replaceChildren(...kids);
      if (box === pad) root.style.setProperty('--tc-padw', pad.offsetWidth + 'px');
      return;
    }
    defs.forEach((d, i) => { if (d) paint(box.children[i], d); });
  }

  // ---------------------------------------------------------------- popovers
  function closePop() { if (!L.pop) return; const p = L.pop; L.pop = null; p.el.remove(); html.classList.remove('tc-popped'); safe(() => p.onClose?.()); host.changed?.(); }
  function openPop(name, where, build, onClose) {
    if (L.pop?.name === name) { closePop(); return null; }
    closePop();
    const box = el('div', 'tc-pop ' + where, null, root); box.dataset.pop = name;
    const syncs = [];
    const api = {
      name, el: box, onClose, syncs,
      sync() { for (const f of syncs) f(); },
      head(zh, en, out) { const h = el('h4', '', bi(zh, en), box); if (!out) return h; const o = el('output', '', '', h); syncs.push(() => { const v = out(); if (o.textContent !== v) o.textContent = v; }); return o; },
      /** items: [{id, zh, en, icon, fn, sel(), live(), cls, keep}] */
      grid(n, items) {
        const g = el('div', 'tc-grid', null, box); g.style.setProperty('--n', n);
        for (const it of items) {
          if (!it) continue;
          const b = el('button', 'tc-opt ' + (it.cls || ''), (it.icon ? icon(it.icon) : '') + bi(it.zh, it.en), g);
          b.dataset.opt = it.id;
          b.addEventListener('click', (e) => { e.stopPropagation(); if (it.close) closePop(); safe(() => it.fn(b)); if (L.pop === api) api.sync(); host.changed?.(); });
          if (it.sel || it.live) syncs.push(() => { if (it.sel) b.classList.toggle('sel', !!it.sel()); if (it.live) b.classList.toggle('live', !!it.live()); });
        }
        return g;
      },
      range(id, min, max, step, get, set, cls) {
        const r = el('input', cls || '', null, box); r.type = 'range'; r.min = min; r.max = max; r.step = step; r.dataset.opt = id;
        let drag = false;
        r.addEventListener('pointerdown', () => (drag = true));
        for (const k of ['pointerup', 'pointercancel', 'change']) r.addEventListener(k, () => (drag = false));
        r.addEventListener('input', () => { safe(() => set(+r.value)); api.sync(); });
        r.value = get();
        syncs.push(() => { if (!drag) r.value = get(); });
        return r;
      },
      note(zh, en) { return el('div', 'tc-note', bi(zh, en), box); },
      close: closePop,
    };
    L.pop = api; html.classList.add('tc-popped');
    build(api); api.sync(); host.changed?.();
    return api;
  }

  // ---------------------------------------------------------------- misc
  let hintT = 0;
  function hint(zh, en, secs = 4) {
    clearTimeout(hintT);
    if (!zh) { hintEl.classList.remove('on'); return; }
    hintEl.innerHTML = bi(zh, en); hintEl.classList.add('on');
    hintT = setTimeout(() => hintEl.classList.remove('on'), secs * 1000);
  }
  function setAim(x, y, cancel) {
    if (x == null) { aim.hidden = true; return; }
    aim.hidden = false; aim.style.transform = `translate(${x}px, ${y}px)`; aim.classList.toggle('cancel', !!cancel);
  }
  function setStickMode(onOff, run) {
    if (!onOff && stickPtr) { ptrs.delete(stickPtr.id); endStick(); }
    L.stickOn = !!onOff; stickEl.hidden = !onOff; root.classList.toggle('nostick', !onOff);
    L.runOn = !!run; runLbl.hidden = !run;
    if (run && runLbl._k !== run[0]) { runLbl._k = run[0]; runLbl.innerHTML = bi(run[0], ' ' + run[1]); }
  }

  if (LANG()) {
    relabel();
    offs.push(LANG().on(() => { relabel(); closePop(); hint(null); for (const b of L.buttons.values()) if (b._tc) paint(b, b._tc); }));
  }
  on(window, 'resize', measure);
  on(window, 'orientationchange', () => setTimeout(measure, 200));
  measure();

  return Object.defineProperties(L, Object.getOwnPropertyDescriptors({
    fill, button, paint, openPop, closePop, hint, setAim, setStickMode, releaseAll, measure, uv,
    get count() { return ptrs.size; },
    get blocked() { return blocked(); },
    setPen(v) { frame.hidden = !v; },
    setGone(v) { if (v === root.classList.contains('gone')) return; root.classList.toggle('gone', v); if (v) { releaseAll(); closePop(); } },
    setEnabled(v) { L.enabled = !!v; if (!v) releaseAll(); },
    destroy() {
      releaseAll(); closePop(); mo.disconnect(); offs.forEach((f) => f()); root.remove(); rot.remove(); style.remove();
      html.classList.remove('tc-on', 'tc-short', 'tc-popped'); if (metaWas) meta.content = metaWas;
    },
  }));
}

/**
 * Cast-button behaviour shared by both editions.
 * Tap casts at the centre. Dragging off the button moves a reticle and casts there on release.
 * For hold spells the press casts at once and dragging steers the view.
 * o: { holdMode(), press(), release(), cast(u,v), look(dx,dy), enabled() }
 */
export function castHandlers(L, o) {
  const target = (p) => {
    const k = 2.4;
    return [clamp(innerWidth / 2 + (p.x - p.x0) * k, 20, innerWidth - 20), clamp(innerHeight / 2 + (p.y - p.y0) * k, 20, innerHeight - 20)];
  };
  const cancelled = (p) => p.aiming && p.y > innerHeight - 6;
  return {
    down(p) {
      if (o.enabled && !o.enabled()) { p.dead = true; return; }
      p.hold = !!o.holdMode?.();
      if (p.hold) o.press();
    },
    move(p, dx, dy) {
      if (p.dead) return;
      if (p.hold) { if (p.moved > 8 || p.aiming) { p.aiming = true; o.look(dx * 1.3, dy * 1.3); } return; }
      if (!p.aiming && p.moved > 16) p.aiming = true;
      if (p.aiming) L.setAim(...target(p), cancelled(p));
    },
    up(p, cancel) {
      L.setAim(null);
      if (p.dead) return;
      if (p.hold) { o.release(); return; }
      if (cancel || cancelled(p)) return;
      if (p.aiming) o.cast(...L.uv(...target(p))); else o.cast(null);
    },
  };
}

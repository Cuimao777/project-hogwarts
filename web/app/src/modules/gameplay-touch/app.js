// Touch controls for every gameplay mode, magic, cinematics and the letter.
import { createLayer, magicBridge, castHandlers, el, clamp, toggleFullscreen, isFullscreen, canFullscreen } from './core.js';
import { ADAPT_CSS } from './adapt.js';
import { HELP, MAGIC_HELP, HINTS, VARIANTS, COUNTER, GATES } from './text.js';
import { attachMap } from './maptouch.js';
import { glyph } from '../gameplay/ui/dom.js';
import { uiTextures } from '../gameplay/ui/textures.js';
import { weatherName, seasonName } from '../gameplay/names.js';
import { SCALES } from '../gameplay/timelapse.js';
import { tr, isZh, setLang, onLang } from '../../i18n/lang.js';

const safe = (f, d) => { try { const r = f(); return r === undefined ? d : r; } catch { return d; } };
const D = (id, ic, zh, en, o = {}) => ({ id, icon: ic, zh, en, ...o });

export function createTouch(ctx, profile) {
  const E = ctx.engine, cam = ctx.camera, W = ctx.world, clock = ctx.clock;
  const svc = (n) => ctx.services.get(n);
  const gp = svc('gameplay'), G = gp?.debug || null;
  const magic = magicBridge(E);
  const S = { ctx: '', crouch: false, boost: false, cruise: false, orbit: false, lookMode: false, panel: true, hinted: new Set(), pinch: 0, held: new Set(), lastFilm: null, back: null };

  // ------------------------------------------------------------ input plumbing
  const hold = (code, on) => { if (!gp) return; if (on) S.held.add(code); else S.held.delete(code); gp.input.hold(code, !!on); };
  const holdKey = (code) => ({ hold: (on) => hold(code, on) });
  const key = (code, shiftKey = false) => {
    for (const type of ['keydown', 'keyup']) window.dispatchEvent(new KeyboardEvent(type, { code, shiftKey, bubbles: true, cancelable: true }));
  };
  const toast = (zh, en, secs) => gp?.toast([zh, en], secs ? { secs } : undefined);
  const letterX = () => { const l = svc('letter'); return l?.active ? l.debug : null; };

  function look(dx, dy) {
    const sens = G?.settings.sensitivity || 1, inv = G?.settings.invertY ? -1 : 1;
    const k = 0.0042 * sens * clamp(700 / Math.max(innerWidth, 500), 0.7, 1.15);
    const X = letterX();
    if (X) { X.mouse((dx * k) / 0.0022 * 0.8, ((dy * k) / 0.0022) * 0.8 * inv); return; }
    if (!gp) { cam.yaw -= dx * k; cam.pitch = clamp(cam.pitch - dy * k, -1.55, 1.55); return; }
    if (G.mode === 'cinematic') {
      S.cineDrag = (S.cineDrag || 0) + Math.abs(dx) + Math.abs(dy);
      if (S.ctx === 'cinematic' && S.cineDrag > 40) { S.cineDrag = 0; gp.setMode('free'); }
      return;
    }
    gp.input.look(dx * k, dy * k * inv);
  }

  function syncShift() { hold('ShiftLeft', L.stick.run || S.boost); }
  function stick(x, y, run) {
    const X = letterX();
    if (X) {
      for (const [c, on] of [['KeyW', y > 0.35], ['KeyS', y < -0.35], ['KeyD', x > 0.35], ['KeyA', x < -0.35]]) { if (on) X.keys.add(c); else X.keys.delete(c); }
      return;
    }
    if (!gp) return;
    switch (S.ctx) {
      case 'follow': { // the stick orbits and zooms instead of abandoning the follow
        S.orbitStick = [x, y]; return;
      }
      case 'ride': gp.input.stick(0, y < -0.6 ? -1 : 0); return;
      case 'sit': gp.input.stick(Math.hypot(x, y) > 0.6 ? x : 0, Math.hypot(x, y) > 0.6 ? y : 0); return;
      case 'owl':
        if (G.owl.control !== 'possess') {
          if (Math.hypot(x, y) > 0.6 && (y > 0.3 || Math.abs(x) > 0.5)) { G.owl.setControl('possess'); }
          else return gp.input.stick(0, 0);
        }
        break;
    }
    gp.input.stick(x, y);
    if (run && S.crouch) setCrouch(false);
    syncShift();
  }
  function setCrouch(v) { S.crouch = !!v; hold('KeyC', S.crouch); }

  // Analogue movement for the stock free camera, which only understands keys.
  if (G?.free) {
    const base = G.free.update.bind(G.free);
    G.free.update = (dt) => {
      const I = G.input, b = E.controllers.get('fly');
      if (!b || I.blocked || !(I.stickX || I.stickY) || I.down('KeyW', 'KeyA', 'KeyS', 'KeyD')) return base(dt);
      const ax = I.stickX, az = I.stickY, ay = (I.down('KeyE', 'KeyR') ? 1 : 0) - (I.down('KeyQ', 'KeyC') ? 1 : 0);
      const v0 = b.vel.slice(), p0 = [...cam.position];
      base(dt); // look and wheel
      const fast = I.down('ShiftLeft', 'ShiftRight');
      let sp = b.speed * (fast ? 5 : 1) * (I.down('Backquote') ? 0.15 : 1);
      if (W.interior > 0.5) sp = Math.min(sp, fast ? 20 : 5);
      const f = cam.forward, r = cam.right, k = 1 - Math.exp(-8 * dt);
      for (let i = 0; i < 3; i++) { const t = (f[i] * az + r[i] * ax + (i === 1 ? ay : 0)) * sp; b.vel[i] = v0[i] + (t - v0[i]) * k; cam.position[i] = p0[i] + b.vel[i] * dt; }
    };
  }
  // Analogue thrust on the broom.
  if (G?.flight) {
    const F = G.flight, base = F.update.bind(F);
    F.update = (dt) => {
      const y = G.input.blocked ? 0 : G.input.stickY;
      if (y <= 0 || y >= 0.999 || G.input.down('KeyW')) return base(dt);
      const c = F.cruise; F.cruise = c * (0.25 + 0.75 * y);
      try { base(dt); } finally { F.cruise = (F.cruise / (0.25 + 0.75 * y)); }
    };
  }

  const nudge = (d) => { // d > 0: faster / closer
    if (!gp) return;
    gp.input.wheel(-d * 2);
    setTimeout(() => {
      if (['free', 'freeze', 'sandbox', 'timelapse'].includes(S.ctx)) { const v = G.free.speed; L.hint(`速度 ${v < 10 ? v.toFixed(1) : Math.round(v)} 米/秒`, `Camera speed ${v < 10 ? v.toFixed(1) : Math.round(v)} m/s`, 1.2); }
      else if (S.ctx === 'director') { const v = G.director.speed; L.hint(`速度 ${v < 10 ? v.toFixed(1) : Math.round(v)} 米/秒`, `Camera speed ${v < 10 ? v.toFixed(1) : Math.round(v)} m/s`, 1.2); }
      else if (S.ctx === 'owl' && G.owl.control === 'possess') L.hint(`速度 ${Math.round(G.owl.speed)} 米/秒`, `Flight speed ${Math.round(G.owl.speed)} m/s`, 1.2);
    }, 60);
  };
  const PINCH = new Set(['free', 'freeze', 'sandbox', 'timelapse', 'director', 'owl', 'follow']);

  const penOn = () => !!G && G.svc.magic.enabled && G.svc.magic.selected() === 'runes' && !G.svc.magic.carrying && !S.lookMode && ['walk', 'swim', 'boat', 'sit', 'broom', 'free'].includes(S.ctx);

  function tap(x, y) {
    const X = letterX();
    if (X) { if (X.gate && !X.autoplay && X.gate.gate.id !== 'approach') X.act(); return; }
    if (S.ctx === 'director' && !G.director.playing) { G.director.autoFocus = false; G.director.focusAt(x / innerWidth, y / innerHeight); }
  }

  let wood = '';
  try { wood = uiTextures().wood; } catch {}
  const host = {
    canvas: E.canvas, css: ADAPT_CSS, wood, look, stick, tap,
    pen: { active: penOn, down: (u, v) => magic.penDown(u, v), move: (u, v) => magic.penMove(u, v), up: (c) => { const t = magic.penUp(c); if (t) magic.castAt(t[0], t[1]); } },
    pinch: null,
    activity() { L.root.classList.remove('idle'); S.cineDrag = L.count ? S.cineDrag : 0; },
    changed() { S.dirty = true; },
    dialogue(on) { if (on) releaseInput(); },
  };
  const pinch = (k) => { S.pinch += Math.log(k); while (Math.abs(S.pinch) > 0.16) { const d = Math.sign(S.pinch); S.pinch -= d * 0.16; gp.input.wheel(-d); } };
  const L = createLayer(host);
  L.lastActive = performance.now();

  const restore = L.button(D('restore', 'eye', '显示', 'Show', { cls: 'tc-restore', tap: () => { gp.setUIVisible(true); refresh(); } }));
  restore.hidden = true; L.root.append(restore);
  const prog = el('div', 'tc-prog', '<i></i>', L.hud); prog.hidden = true;

  if (G) {
    G.touch = { help: HELP, magicHelp: MAGIC_HELP };
    G.unlock();
    // 4K stills are too heavy for a phone; take the shot at screen size.
    const shot = G.screenshot;
    G.screenshot = (w, h, name) => shot(0, 0, name);
    const M = G.svc.magic, info = M.info.bind(M);
    M.info = (id) => { const d = info(id); return id === 'runes' && d ? { ...d, descriptionZh: '单指在空中书写，轻点铭刻法印', descriptionEn: 'Draw in the air with one finger; tap to inscribe a sigil' } : d; };
  }

  function releaseInput() {
    L.releaseAll(); magic.cancel();
    for (const c of [...S.held]) hold(c, false);
    gp?.input.stick(0, 0);
    S.crouch = S.boost = S.cruise = S.orbit = false; S.orbitStick = null; S.pinch = 0;
    const X = svc('letter')?.debug; if (X?.keys) { X.keys.clear(); X.exitHold = -1; }
  }

  // ------------------------------------------------------------ context
  function context() {
    const l = svc('letter');
    if (l) {
      const st = safe(() => l.state, {});
      if (st.active) { if (l.loading || l.debug?.warming) return 'none'; if (st.ended) return 'letterend'; return st.gate === 'approach' ? 'letterwalk' : 'letter'; }
      if (st.prompt || st.loading) return 'none';
    }
    const c = svc('cinematics');
    if (!G) return c?.playing ? 'film' : 'none';
    if (!G.active || !G.mode) return 'none';
    if (G.external && G.mode !== 'cinematic') return c?.playing ? 'film' : 'none';
    if (G.ui?.modal) return 'modal';
    if (G.ui?.hidden) return 'hidden';
    switch (G.mode) {
      case 'explore': return G.walker.state;
      case 'fly': return G.submode === 'free' ? 'free' : 'broom';
      case 'cinematic': return G.cinematic.external && c?.playing && !c.attract ? 'film' : 'cinematic';
      default: return G.mode;
    }
  }

  // ------------------------------------------------------------ popovers
  function skyPop(P) {
    const sb = G.sandbox, done = () => G.ui?.refresh();
    P.head('时刻', 'Time of day', () => W.timeString);
    P.range('time', 0, 24, 0.05, () => W.hour, (v) => { sb.setTime(Math.min(v, 23.99)); done(); });
    const sun = safe(() => W.sunTimes(), null) || { rise: 6, set: 18 };
    const t = (id, zh, en, h) => ({ id, zh, en, fn: () => { sb.setTime(h); done(); } });
    P.grid(6, [
      { id: 'earlier', zh: '−1时', en: '−1 h', fn: () => { sb.setTime(W.hour - 1); done(); } },
      t('dawn', '晨', 'Dawn', sun.rise + 0.5), t('noon', '午', 'Noon', 12.5), t('dusk', '昏', 'Dusk', sun.set - 0.3), t('night', '夜', 'Night', 23),
      { id: 'later', zh: '+1时', en: '+1 h', fn: () => { sb.setTime(W.hour + 1); done(); } },
    ]);
    P.head('季节', 'Season');
    P.grid(4, ['spring', 'summer', 'autumn', 'winter'].map((s) => { const [zh, en] = seasonName(s); return { id: 'season:' + s, zh, en, sel: () => W.seasonName === s, fn: () => { sb.setSeason(s); done(); } }; }));
    P.head('天气', 'Weather');
    P.grid(5, Object.keys(W.presets).filter((w) => w !== 'custom').map((w) => { const [zh, en] = weatherName(w); return { id: 'weather:' + w, zh, en, sel: () => W.weatherName === w, fn: () => { sb.setWeather(w); done(); } }; }));
  }

  function morePop(P) {
    const l = svc('letter'), c = svc('cinematics');
    P.head('更多', 'More');
    P.grid(4, [
      { id: 'help', icon: 'help', zh: '说明', en: 'Help', close: true, fn: () => gp.showPanel('help') },
      { id: 'hide', icon: 'hide', zh: '隐去界面', en: 'Hide UI', close: true, fn: () => gp.setUIVisible(false) },
      { id: 'shot', icon: 'camera', zh: '留影', en: 'Snapshot', close: true, fn: () => G.screenshot() },
      { id: 'debug', icon: 'bug', zh: '调试', en: 'Debug', close: true, fn: () => gp.showPanel('debug', !G.ui.el.debug?.isConnected) },
      { id: 'prevview', icon: 'prev', zh: '上一景', en: 'Prev view', fn: () => G.nextView(-1) },
      { id: 'nextview', icon: 'pin', zh: '下一景', en: 'Next view', fn: () => G.nextView(1) },
      c?.list ? { id: 'films', icon: 'film', zh: '影片', en: 'Films', fn: () => setTimeout(() => L.openPop('films', 'tl', filmsPop)) } : null,
      l?.prompt ? { id: 'letter', icon: 'letter', zh: '来信', en: 'The Letter', close: true, fn: () => l.prompt() } : null,
      { id: 'step', icon: 'step', zh: '单帧', en: 'Step', fn: () => { clock.freeze(true); clock.step(1); } },
      { id: 'invert', icon: 'look', zh: '反转纵轴', en: 'Invert Y', sel: () => G.settings.invertY, fn: () => { G.settings.invertY = !G.settings.invertY; G.saveSettings(); } },
      { id: 'lang', icon: 'cycle', zh: 'English', en: '中文', close: true, fn: () => setLang(isZh() ? 'en' : 'zh') },
    ]);
    P.head('视角灵敏度', 'Look sensitivity', () => (+G.settings.sensitivity).toFixed(2));
    P.range('sens', 0.3, 2.5, 0.05, () => G.settings.sensitivity, (v) => { G.settings.sensitivity = v; G.saveSettings(); }, 'plain');
    const atmo = svc('atmosphere');
    if (atmo?.setQuality) {
      P.head('画质', 'Quality');
      P.grid(4, [['low', '低', 'Low'], ['medium', '中', 'Medium'], ['high', '高', 'High'], ['ultra', '极高', 'Ultra']].map(([q, zh, en]) => ({ id: 'q:' + q, zh, en, sel: () => atmo.quality === q, fn: () => atmo.setQuality(q) })));
    }
  }

  function filmsPop(P) {
    const c = svc('cinematics');
    P.head('影片', 'Films');
    const list = safe(() => c.list({ info: true }), []).filter((f) => f && f.available !== false);
    P.grid(2, list.map((f) => ({ id: 'film:' + f.id, zh: f.titleZh || f.title, en: f.titleZh ? f.title : '', sel: () => (f.id === 'attract' ? c.attract : c.current === f.id), close: true, fn: () => gp.setMode('cinematic', { id: f.id, force: true, silent: true }) })));
  }

  function selectSpell(id) {
    G.svc.magic.select(id); S.lookMode = false;
    const [zh, en] = G.svc.magic.label(id);
    if (id !== 'runes') { if (HINTS[id]) L.hint(...HINTS[id], 4.5); else L.hint(zh, en, 1.6); }
    refresh();
  }
  function spellsPop(P) {
    const M = G.svc.magic, m = svc('magic');
    P.head('咒语', 'Spells');
    const ids = M.spells().filter((id) => id !== 'nox');
    P.grid(4, ids.map((id) => { const [zh, en] = M.label(id); return { id: 'spell:' + id, icon: glyph(id), zh, en, close: true, sel: () => M.selected() === id, live: () => (id === 'lumos' && m.lumosActive) || (id === 'patronus' && m.patronus?.active), fn: () => selectSpell(id) }; }));
    const cur = M.selected(), v = VARIANTS[cur], d = M.info(cur);
    P.head('变化', 'Variants');
    P.grid(v ? 3 : 2, [
      v ? { id: 'variant', zh: v[0], en: v[1], close: true, fn: () => m.cast(v[2], { source: 'player', ...v[3] }) } : null,
      { id: 'counter', zh: (COUNTER[cur] || ['反制', 'Counter'])[0], en: (COUNTER[cur] || ['反制', 'Counter'])[1], close: true, fn: () => magic.counter() },
      { id: 'dismiss', zh: '解除全部', en: 'Dismiss all', close: true, fn: () => m.dismiss?.() },
    ]);
    if (d) P.note(d.descriptionZh || d.dzh || '', d.descriptionEn || d.den || '');
  }

  // ------------------------------------------------------------ button sets
  const muted = () => !!safe(() => svc('audio')?.muted, false);
  const muteBtn = () => D('mute', muted() ? 'mute' : 'sound', muted() ? '已静音' : '声音', muted() ? 'Muted' : 'Sound', { on: muted(), tap: () => { if (letterX()) key('KeyO'); else G.toggleMute(); refresh(); } });
  const fullBtn = () => D('fullscreen', isFullscreen() ? 'unfull' : 'full', '全屏', 'Full', { on: isFullscreen(), tap: async () => {
    const r = canFullscreen() ? await toggleFullscreen() : null;
    if (r === null) L.hint('此浏览器不支持全屏，可“添加到主屏幕”', 'Fullscreen is unavailable here. Try Add to Home Screen', 4);
    refresh();
  } });
  const popBtn = (id, ic, zh, en, where, build, o) => D(id, ic, zh, en, { pop: id, on: L.pop?.name === id, tap: () => L.openPop(id, where, build), ...o });
  const freeze = () => { if (G.mode === 'freeze' && !clock.frozen) gp.unfreeze(); else clock.toggle(); refresh(); };

  function globalBar() {
    const fz = clock.frozen || G.mode === 'freeze';
    return [
      D('menu', 'menu', '菜单', 'Menu', { tap: () => { gp.showPanel('menu'); refresh(); } }),
      D('map', 'map', '地图', 'Map', { tap: () => { gp.showPanel('map'); refresh(); } }),
      D('freeze', fz ? 'play' : 'freeze', fz ? '恢复' : '凝时', fz ? 'Resume' : 'Freeze', { on: fz, tap: freeze }),
      popBtn('sky', 'sky', '天时', 'Sky', 'tl', skyPop),
      svc('audio') ? muteBtn() : null, fullBtn(),
      popBtn('more', 'more', '更多', 'More', 'tl', morePop),
    ].filter(Boolean);
  }

  const cast = castHandlers(L, {
    enabled: () => G?.svc.magic.enabled,
    holdMode: () => G.svc.magic.selected() === 'levioso' || G.svc.magic.carrying,
    press: () => magic.press(), release: () => { magic.release(); refresh(); },
    cast: (u, v) => { if (u == null) { magic.press(); magic.release(); } else magic.castAt(u, v); },
    look,
  });
  function magicBtns(big = true) {
    const M = G.svc.magic; if (!M.enabled) return null;
    const id = M.selected() || 'lumos', carry = M.carrying, [zh] = M.label(id);
    const [cz, ce] = carry ? COUNTER.carry : COUNTER[id] || ['反制', 'Counter'];
    return {
      id, carry,
      cast: D('cast', carry ? 'down' : glyph(id), carry ? '放下' : id === 'runes' ? '法印' : '施咒', carry ? 'Drop' : id === 'runes' ? 'Sigil' : 'Cast', { ...cast, cls: big ? 'big' : '', on: carry }),
      counter: D('counter', 'counter', cz, ce, { tap: () => { magic.counter(); refresh(); } }),
      spells: popBtn('spells', 'book', short(zh, 4), 'Spells', 'br', spellsPop),
      near: D('near', 'near', '拉近', 'Pull', { tap: () => gp.input.wheel(1) }),
      far: D('far', 'far', '推远', 'Push', { tap: () => gp.input.wheel(-1) }),
      pen: D('penmode', S.lookMode ? 'quill' : 'look', S.lookMode ? '书写' : '环顾', S.lookMode ? 'Draw' : 'Look', { on: S.lookMode, tap: () => { S.lookMode = !S.lookMode; refresh(); } }),
    };
  }
  const upDown = (u = 'KeyE', d = 'KeyQ', a = ['上升', 'Up'], b = ['下降', 'Down']) => [D('up', 'up', ...a, holdKey(u)), D('down', 'down', ...b, holdKey(d))];
  const speedBtns = (a = ['加快', 'Faster'], b = ['减慢', 'Slower']) => [D('faster', 'plus', ...a, { tap: () => nudge(1) }), D('slower', 'minus', ...b, { tap: () => nudge(-1) })];
  const panelBtn = () => D('panel', 'panel', '面板', 'Panel', { on: S.panel, tap: () => { S.panel = !S.panel; G.ui.setPanelHidden(!S.panel); refresh(); } });
  const pill = (d, big) => Object.assign(d, { cls: 'pill' + (big ? ' big' : '') });
  const short = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) : s; };

  function interactBtn() {
    const t = G.interaction.target;
    const zh = t ? short(String(t.label[0]).split(' ')[0], 4) : '互动', en = t ? short(String(t.label[1] || (/[a-z]/i.test(t.label[0]) ? t.label[0] : 'Use')).split(/[ ·]/)[0], 9) : 'Use';
    return D('interact', 'hand', zh, en, { hot: !!t, dim: !t, tap: () => { if (!gp.interact() && !t) L.hint('附近没有可互动之物', 'Nothing to use here', 1.5); refresh(); } });
  }
  function exitFilm() {
    const c = svc('cinematics');
    if (G && G.mode === 'cinematic') { const b = S.back; gp.setMode(b && b !== 'cinematic' && b !== 'freeze' && b !== 'owl' ? b : 'free'); }
    else c?.stop?.();
    refresh();
  }
  const filmBtns = () => {
    const c = svc('cinematics');
    return [
      D('prev', 'prev', '上一镜', 'Back', { cls: 'pill', tap: () => c.prev?.() }),
      D('pause', c.paused ? 'play' : 'pause', c.paused ? '继续' : '暂停', c.paused ? 'Play' : 'Pause', { cls: 'pill', on: !!c.paused, tap: () => { c.pause(!c.paused); refresh(); } }),
      D('skip', 'next', '跳过', 'Skip', { cls: 'pill', tap: () => (G?.mode === 'cinematic' ? G.cinematic.next() : c.skip?.() ?? c.next?.()) }),
      D('exit', 'exit', '退出', 'Exit', { cls: 'pill', tap: exitFilm }),
    ];
  };

  /** Returns { bar, bar2, pad, cols, row, aux, mid, stick, run } */
  function layout(c) {
    const o = { bar: G ? null : [], bar2: [], pad: [], cols: 3, aux: [], mid: [], stick: true, run: ['加速', 'Faster'] };
    const mb = G && ['walk', 'swim', 'boat', 'sit', 'broom', 'free'].includes(c) ? magicBtns(c !== 'free' && c !== 'broom') : null;
    const extra = mb ? (mb.carry ? [mb.near, mb.far] : mb.id === 'runes' ? [mb.pen] : []) : [];
    switch (c) {
      case 'walk': case 'swim': {
        const swim = c === 'swim', t = G.interaction.target;
        const jump = swim ? D('jump', 'up', '上浮', 'Rise', { hold: (on) => { if (on) G.walker.jump(); hold('KeyR', on); } })
          : D('jump', 'jump', '跳跃', 'Jump', { down: () => { if (S.crouch) setCrouch(false); G.walker.jump(); } });
        const crouch = swim ? D('crouch', 'down', '下潜', 'Dive', holdKey('KeyC'))
          : D('crouch', 'crouch', '蹲下', 'Crouch', { on: S.crouch, tap: () => { setCrouch(!S.crouch); refresh(); } });
        const follow = t?.type === 'npc' && G.inspected === null ? D('follow', 'follow', '跟随', 'Follow', { tap: () => { const id = G.inspected ?? G.interaction.target?.npc?.id; if (id != null) gp.follow(id); refresh(); } }) : null;
        o.run = swim ? ['疾泳', 'Faster'] : ['奔跑', 'Run'];
        const top = [follow, ...extra].filter(Boolean);
        while (top.length && top.length < 3) top.unshift(null);
        if (mb) o.pad = [...top.slice(-3), interactBtn(), mb.spells, mb.counter, crouch, jump, mb.cast];
        else o.pad = [...top.slice(-3), crouch, jump, Object.assign(interactBtn(), { cls: 'big' })];
        break;
      }
      case 'boat': case 'sit': {
        const act = Object.assign(interactBtn(), { cls: 'big', icon: c === 'boat' ? 'exit' : 'walk' });
        o.run = c === 'boat' ? ['疾划', 'Row hard'] : null;
        o.pad = mb ? [...(extra.length ? [...Array(3 - extra.length).fill(null), ...extra] : []), mb.spells, mb.counter, mb.cast, null, null, act] : [null, null, act];
        break;
      }
      case 'ride':
        o.stick = false;
        o.pad = [pill(D('abandon', 'counter', '折返', 'Turn back', { tap: () => { gp.input.stick(0, -1); setTimeout(() => gp.input.stick(0, 0), 300); } }))]; o.row = true;
        break;
      case 'follow': {
        const pace = G.walker.follow?.pace || 1;
        const [a, b] = speedBtns(['拉近', 'Nearer'], ['拉远', 'Farther']);
        o.run = null;
        o.pad = [a, b, D('pace', 'gauge', `×${pace}`, 'Speed', { on: pace > 1, tap: () => { G.walker.cyclePace(); G.ui.el.card?.refresh(); refresh(); } }),
          D('unfollow', 'stop', '止步', 'Stop', { cls: 'big', tap: () => { gp.follow(null); refresh(); } })];
        o.cols = 4;
        break;
      }
      case 'broom': {
        const [u, d] = upDown(), chase = G.flight.view === 'chase';
        const view = D('view', 'eye', '视角', 'View', { on: chase, tap: () => { if (S.orbit) { S.orbit = false; hold('KeyC', false); } G.flight.toggleView(); refresh(); } });
        const boost = D('boost', 'boost', '疾驰', 'Boost', { on: S.boost, tap: () => { S.boost = !S.boost; if (S.boost && !S.cruise && L.stick.y <= 0) { S.cruise = true; hold('KeyW', true); } syncShift(); refresh(); } });
        const cruise = D('cruise', 'lock', '巡航', 'Cruise', { on: S.cruise, tap: () => { S.cruise = !S.cruise; hold('KeyW', S.cruise); if (!S.cruise && S.boost) { S.boost = false; syncShift(); } refresh(); } });
        const orbit = chase ? D('orbit', 'orbit', '环绕', 'Orbit', { on: S.orbit, tap: () => { S.orbit = !S.orbit; hold('KeyC', S.orbit); refresh(); } }) : null;
        o.run = ['疾驰', 'Boost']; o.cols = 4;
        const top = [orbit, ...extra].filter(Boolean);
        while (top.length && top.length < 4) top.unshift(null);
        o.pad = mb ? [...top, mb.counter, mb.spells, view, u, cruise, boost, mb.cast, d] : [...top, null, view, u, cruise, boost, d];
        if (!mb) o.cols = 3;
        if (!mb && orbit) o.pad = [null, null, orbit, null, view, u, cruise, boost, d];
        break;
      }
      case 'free': case 'freeze': {
        const [u, d] = upDown(), [a, b] = speedBtns();
        if (c === 'freeze') {
          o.cols = 3;
          o.pad = [a, D('step', 'step', '单帧', 'Step', { tap: () => { clock.freeze(true); clock.step(1); } }), u, b, D('resume', 'play', '恢复', 'Resume', { cls: 'big', tap: freeze }), d];
        } else {
          const main = D('tobroom', 'broom', '扫帚', 'Broom', { tap: () => { gp.setMode('fly'); refresh(); } });
          const walk = D('towalk', 'walk', '漫步', 'Walk', { tap: () => { gp.setMode('explore'); refresh(); } });
          if (mb) { o.cols = 4; o.pad = [...(extra.length ? [...Array(4 - extra.length).fill(null), ...extra] : []), mb.spells, a, main, u, mb.cast, b, walk, d]; }
          else o.pad = [a, main, u, b, walk, d];
        }
        break;
      }
      case 'owl': {
        if (G.owl.control === 'possess' && !S.hinted.has('owlposs')) { S.hinted.add('owlposs'); L.hint(null); }
        const O = G.owl, poss = O.control === 'possess', [u, d] = upDown('KeyE', 'KeyQ', ['攀升', 'Climb'], ['俯冲', 'Dive']);
        const [a, b] = poss ? speedBtns() : speedBtns(['拉近', 'Nearer'], ['拉远', 'Farther']);
        const pos = D('possess', 'possess', poss ? '放开' : '附身', poss ? 'Release' : 'Possess', { cls: 'big', on: poss, dim: !G.svc.owls.canPossess, tap: () => { O.setControl(poss ? 'follow' : 'possess'); refresh(); } });
        const next = D('nextowl', 'owl', '下一只', 'Next', { tap: () => { O.cycle(1); refresh(); } });
        const view = D('view', 'eye', '视角', 'View', { on: O.view === 'eyes', tap: () => { O.toggleView(); refresh(); } });
        o.run = poss ? ['冲刺', 'Burst'] : null;
        if (poss) { o.cols = 4; o.pad = [a, next, view, u, b, D('prevowl', 'prev', '上一只', 'Prev', { tap: () => { O.cycle(-1); refresh(); } }), pos, d]; }
        else o.pad = [a, next, view, b, null, pos];
        break;
      }
      case 'director': {
        const Dr = G.director, [u, d] = upDown();
        const play = D('play', Dr.playing ? 'stop' : 'play', Dr.playing ? '停止' : '播放', Dr.playing ? 'Stop' : 'Play', { on: Dr.playing, dim: Dr.keys.length < 2, tap: () => { if (Dr.playing) Dr.stop(); else Dr.play(); refresh(); } });
        if (Dr.playing) { o.pad = [pill(play, true)]; o.row = true; o.stick = false; break; }
        const add = D('addkey', 'key', '记录', 'Add key', { badge: Dr.keys.length || '', tap: () => { const i = Dr.addKey(); toast(`关键帧 ${i + 1}`, `Keyframe ${i + 1}`); refresh(); } });
        const foc = D('focus', 'focus', '对焦', 'Focus', { tap: () => { Dr.autoFocus = false; Dr.focusAt(0.5, 0.5); } });
        o.pad = [panelBtn(), foc, u, add, play, d];
        break;
      }
      case 'sandbox': {
        const [u, d] = upDown();
        const ev = (id, ic, zh, en) => { const e = G.sandbox.events.find((q) => q.id === id); return e && safe(() => e.can(), false) ? D('ev-' + id, ic, zh, en, { tap: () => { if (!gp.trigger(id)) toast('此刻无法唤起', 'Nothing answers'); } }) : null; };
        const evs = [ev('lightning', 'bolt', '闪电', 'Bolt'), ev('meteors', 'meteor', '流星', 'Meteors'), ev('bells', 'bell', '钟声', 'Bells'), ev('gust', 'wind', '狂风', 'Gust')].filter(Boolean);
        o.pad = [evs[0] || null, panelBtn(), u, evs[1] || null, evs[2] || null, d];
        break;
      }
      case 'timelapse': {
        const T = G.timelapse, [u, d] = upDown(), sc = SCALES[T.scale];
        o.pad = [panelBtn(), D('rate', 'gauge', `${+T.rate.toFixed(1)}×`, '', { tap: () => { const R = [0.5, 1, 2, 4]; T.setRate(R.find((r) => r > T.rate + 0.01) || R[0]); G.ui.refresh(); refresh(); } }), u,
          D('scale', 'cycle', sc.zh, sc.en.replace(/^A (.)/, (_, ch) => ch.toUpperCase()), { tap: () => { T.cycle(1); refresh(); } }),
          D('pause', T.paused ? 'play' : 'pause', T.paused ? '继续' : '暂停', T.paused ? 'Play' : 'Pause', { on: T.paused, tap: () => { T.pause(); refresh(); } }), d];
        break;
      }
      case 'cinematic': {
        o.stick = false; o.row = true;
        o.pad = [
          svc('cinematics')?.list ? pill(popBtn('films', 'film', '影片', 'Films', 'br', filmsPop)) : null,
          pill(D('skip', 'next', '下一镜', 'Next')),
          pill(D('exit', 'ghost', '接管', 'Take over', { tap: () => { gp.setMode('free'); refresh(); } })),
          pill(D('tofly', 'broom', '飞行', 'Fly', { tap: () => { gp.setMode('fly'); refresh(); } })),
          pill(D('towalk', 'walk', '漫步', 'Walk', { hot: true, tap: () => { gp.setMode('explore'); refresh(); } }), true),
        ].filter(Boolean);
        o.pad.find((b) => b.id === 'skip').tap = () => G.cinematic.next();
        break;
      }
      case 'film':
        o.stick = false; o.row = true; o.bar = []; o.pad = filmBtns();
        break;
      case 'letter': case 'letterwalk': {
        const l = svc('letter'), g = l.state.gate;
        o.bar = []; o.stick = c === 'letterwalk'; o.run = null;
        o.bar2 = [muteBtn(), D('leave', 'exit', '离开', 'Leave', {
          hold: (on) => { const x = letterX(); if (!x) return; if (on) { x.key('KeyQ', true); S.leaveT = performance.now(); } else { x.key('KeyQ', false); if (performance.now() - S.leaveT < 350 && x.leaving < 0) L.hint('按住「离开」片刻即可退出', 'Hold Leave for a moment to exit', 2.2); } },
        })];
        if (g && GATES[g]) {
          const [zh, en, hz, he] = GATES[g];
          o.mid = [D('act', g === 'approach' ? 'walk' : 'letter', zh, en, { cls: 'pill tc-gate', tap: () => { l.act(); refresh(); }, sub: tr(hz, he) })];
        }
        break;
      }
      case 'letterend': {
        const l = svc('letter');
        o.bar = []; o.stick = false;
        // the letter shows its own choice; stand in only when it does not
        if (!document.querySelector('.lt-end')) o.mid = [D('replay', 'replay', '再读一次', 'Replay', { cls: 'pill', tap: () => l.replay() }), D('return', 'exit', '回到城堡', 'Return', { cls: 'pill', tap: () => l.stop({ fade: true }) })];
        break;
      }
      default: o.bar = []; o.stick = false;
    }
    if (o.bar === null) o.bar = globalBar();
    return o;
  }

  // ------------------------------------------------------------ adapting existing DOM
  let seenUI = null;
  function adaptUI() {
    const U = G?.ui; if (!U) return;
    if (seenUI !== U) {
      seenUI = U;
      const t0 = U.toast;
      U.toast = (t, o) => t0(Array.isArray(t) && t[1] === 'Press I to restore' ? ['界面已隐去，轻点眼睛恢复', 'Tap the eye to restore'] : t, o);
      const pr = U.root.querySelector('.gp-prompt');
      pr?.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); gp.interact(); refresh(); });
      pr?.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
      new MutationObserver(() => { decorate(); if (!!U.modal !== (S.ctx === 'modal')) refresh(); }).observe(U.el.modals, { childList: true, subtree: true });
      new MutationObserver(decorate).observe(U.el.tools, { childList: true });
    }
    decorate();
  }
  function decorate() {
    const U = G.ui, veil = U.el.modals.firstElementChild;
    if (veil && !veil._tc) {
      veil._tc = true;
      if (U.modal === 'menu') { const x = el('button', 'tc-x', '×', veil); x.dataset.tc = 'close'; x.setAttribute('aria-label', tr('关闭', 'Close')); x.addEventListener('click', (e) => { e.stopPropagation(); U.closeModal(); }); }
      if (U.modal === 'map' && U.getMap()) attachMap(U.getMap(), () => U.closeModal());
      S.dirty = true;
    }
    const menu = veil?.querySelector('.gp-menu');
    if (menu && !menu._tc) {
      menu._tc = true;
      for (const n of menu.querySelectorAll('li .n')) if (/^F\d$/.test(n.textContent)) n.textContent = '◇';
      for (const b of menu.querySelectorAll('footer button')) if (b.querySelector('kbd')?.textContent === 'F8') b.textContent = tr('留影', 'Snapshot');
      const foot = menu.querySelector('footer');
      if (foot) { const b = el('button', '', tr('调试', 'Debug'), foot); b.dataset.tc = 'debug'; b.addEventListener('click', () => { U.closeModal(); U.toggle('debug', true); }); }
    }
    const side = U.el.side;
    if (side && !side._tc && side.classList.contains('gp-side')) {
      side._tc = true;
      const x = side.querySelector(':scope > .x');
      if (x) { const n = x.cloneNode(true); n.title = ''; n.addEventListener('click', (e) => { e.stopPropagation(); S.panel = false; U.setPanelHidden(true); refresh(); }); x.replaceWith(n); }
      for (const n of side.querySelectorAll('.note')) if (/Click the scene|单击画面/.test(n.textContent)) n.textContent = tr('轻点画面任意处对焦', 'Tap the scene to focus');
      for (const b of side.querySelectorAll('.btn')) if (b.textContent === '4K still') b.textContent = 'Snapshot';
    }
    if (side && G.mode === 'director') { const n = side.querySelector('.keys-list .note'); if (n && /Enter/.test(n.textContent)) n.textContent = tr('点「记录」保存当前机位', 'Add stores this shot'); }
  }

  function adaptLetter() {
    const root = document.querySelector('.lt-root'); if (!root) return;
    const note = root.querySelector('.lt-note');
    if (note && !note._tc) { note._tc = true; note.innerHTML = tr('约三分钟 · 请打开声音 · 按住「离开」退出', 'About three minutes. Sound on. Hold Leave to exit.'); }
    const inp = root.querySelector('.lt-in');
    if (inp && !inp._tc) {
      inp._tc = true;
      inp.setAttribute('enterkeyhint', 'go'); inp.setAttribute('autocapitalize', 'words'); inp.setAttribute('autocorrect', 'off'); inp.setAttribute('inputmode', 'text');
      const veil = inp.closest('.lt-veil'), vv = window.visualViewport;
      const fit = () => {
        if (!inp.isConnected) { vv?.removeEventListener('resize', fit); vv?.removeEventListener('scroll', fit); return; }
        const h = vv ? vv.height : innerHeight, typing = document.activeElement === inp && (h < 330 || h < S.fullH * 0.8);
        veil.classList.toggle('tc-typing', typing);
        veil.style.setProperty('--tc-vt', (vv ? vv.offsetTop : 0) + 'px');
      };
      inp.addEventListener('focus', () => { fit(); setTimeout(fit, 350); });
      // wait so that a tap on a button lands before the layout moves back
      inp.addEventListener('blur', () => setTimeout(fit, 250));
      vv?.addEventListener('resize', fit); vv?.addEventListener('scroll', fit);
      for (const b of veil.querySelectorAll('.lt-b')) b.addEventListener('pointerdown', (e) => { if (veil.classList.contains('tc-typing')) e.preventDefault(); });
      fit();
    }
    for (const i of root.querySelectorAll('.lt-end i')) i.remove();
    const ov = svc('letter')?.debug?.S?.overlay;
    if (ov && !ov._tc) {
      ov._tc = true; const text = ov.text;
      ov.text = (id, ...a) => (GATES[id] || id === 'exit' ? undefined : text(id, ...a));
    }
  }

  // ------------------------------------------------------------ refresh
  ctx.events.on('gameplay:mode', (e) => {
    if (e.mode === 'cinematic' && e.previous && e.previous !== 'cinematic' && e.previous !== 'freeze') S.back = e.previous === 'fly' ? (S.prevSub === 'free' ? 'free' : 'fly') : e.previous;
    if (e.mode !== 'cinematic') S.back = e.mode === 'freeze' ? S.back : null;
    S.prevSub = e.submode;
    if (e.mode === 'director' || e.mode === 'sandbox' || e.mode === 'timelapse') { if (e.previous !== e.mode) S.panel = true; }
    S.dirty = true;
  });
  ctx.events.on('gameplay:playback', (e) => { if (!e.playing && G.ui) G.ui.setPanelHidden(!S.panel); });
  ctx.events.on('magic:select', () => { S.lookMode = false; S.dirty = true; });
  document.addEventListener('fullscreenchange', () => { S.dirty = true; });
  onLang(() => { L.paint(restore, restore._tc); S.dirty = true; });

  function refresh() {
    S.dirty = false;
    if (!document.activeElement || document.activeElement === document.body || document.activeElement === E.canvas) S.fullH = innerHeight;
    S.fullH ||= innerHeight;
    adaptUI(); adaptLetter();
    const c = context();
    if (c !== S.ctx) {
      const prev = S.ctx;
      const kin = (a, b) => (a === 'walk' && b === 'swim') || (a === 'swim' && b === 'walk') || (a.startsWith('letter') && b.startsWith('letter') && a !== 'letterend' && b !== 'letterend');
      if (kin(prev, c)) { for (const k of [...S.held]) hold(k, false); S.crouch = false; if (c === 'letter') svc('letter')?.debug?.keys.clear(); syncShift(); }
      else { releaseInput(); L.closePop(); }
      S.ctx = c; S.lookMode = false; S.cineDrag = 0; L.lastActive = performance.now();
      L.root.dataset.ctx = c; L.root.classList.remove('idle');
      host.pinch = PINCH.has(c) ? pinch : null;
      const hk = c === 'walk' ? 'explore' : c;
      if (HINTS[hk] && !S.hinted.has(hk) && G?.settings.hints !== false) { S.hinted.add(hk); L.hint(...HINTS[hk], c === 'cinematic' ? 7 : 5); }
      else if (!kin(prev, c)) L.hint(null);
    }
    restore.hidden = c !== 'hidden';
    const gone = c === 'none' || c === 'modal' || c === 'hidden' || (!!G?.ui?.el.debug?.isConnected && innerHeight < 560);
    L.setGone(gone);
    if (gone) return;

    const o = layout(c);
    // while reading an NPC card on a phone the card's own buttons are enough
    if (G?.ui?.el.card && c !== 'follow' && innerHeight < 560 && (c === 'walk' || c === 'swim')) o.pad = [];
    L.setStickMode(o.stick, o.stick && o.run);
    L.fill(L.bar, o.bar); L.fill(L.bar2, o.bar2); L.fill(L.aux, o.aux);
    L.pad.classList.toggle('row', !!o.row);
    L.fill(L.pad, o.pad, o.row ? 0 : o.cols);
    L.fill(L.mid, o.mid);
    for (const d of o.mid) if (d.sub) { const lbl = L.buttons.get(d.id)?.querySelector('.lbl'); if (lbl && !lbl.querySelector('small')) el('small', '', d.sub, lbl); }

    // keep the cluster clear of an open side panel or card
    let side = 0;
    const U = G?.ui, panel = U && (U.el.side?.classList.contains('gp-side') && !U.root.classList.contains('panel-hidden') ? U.el.side : U.el.card && !U.el.card.classList.contains('mini') ? U.el.card : null);
    if (panel && innerWidth > innerHeight) side = Math.round(panel.offsetWidth + 4);
    if (side !== S.side) { S.side = side; document.documentElement.style.setProperty('--tc-side', side + 'px'); L.root.classList.toggle('sided', side > 0); }
    const pen = penOn(); L.setPen(pen); L.root.classList.toggle('pen', pen);
    prog.hidden = c !== 'film';
    L.pop?.sync();
  }

  let acc = 0, errs = 0;
  function update() {
    const dt = clock.realDt;
    try {
      if (S.ctx === 'follow' && S.orbitStick && G.walker.follow) {
        const [x, y] = S.orbitStick, F = G.walker.follow;
        if (x) gp.input.look(x * 1.6 * dt, 0);
        if (y) F.dist = clamp(F.dist * Math.exp(-y * 1.2 * dt), 1.4, 14);
      }
      if (S.ctx === 'broom' && S.cruise && L.stick.y < -0.5) { S.cruise = S.boost = false; hold('KeyW', false); syncShift(); S.dirty = true; }
      if (S.ctx === 'film') {
        const c = svc('cinematics');
        prog.firstChild.style.transform = `scaleX(${clamp(c?.progress || 0, 0, 1).toFixed(3)})`;
        L.root.classList.toggle('idle', !c?.paused && performance.now() - L.lastActive > 5000);
      } else if (S.ctx === 'letter') L.root.classList.toggle('idle', !L.mid.childElementCount && performance.now() - L.lastActive > 6000);
      else if (S.ctx === 'letterwalk' || S.ctx === 'letterend') L.root.classList.remove('idle');
      if ((acc += dt) > 0.1 || S.dirty || dt === 0) { acc = 0; refresh(); }
    } catch (e) { if (errs++ < 3) console.warn('[touch]', e); }
  }

  const api = {
    active: true, profile,
    get context() { return S.ctx; },
    get stick() { return { ...L.stick }; },
    get touches() { return L.count; },
    get popover() { return L.pop?.name || null; },
    get drawing() { return penOn(); },
    buttons: () => [...L.buttons.keys()],
    open(name) { const b = L.buttons.get(name); b?._tc.tap?.({}); return L.pop?.name || null; },
    close: () => L.closePop(),
    refresh, release: releaseInput,
    layer: L,
  };
  return { api, update };
}

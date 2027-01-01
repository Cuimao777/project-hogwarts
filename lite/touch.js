// Touch controls for the lite edition, built on the same layer as the full world.
import { touchWanted, applyProfile, applyTrimControls } from '../src/modules/gameplay-touch/device.js';
import { createLayer, magicBridge, castHandlers, clamp, toggleFullscreen, isFullscreen, canFullscreen } from '../src/modules/gameplay-touch/core.js';
import { SPELLS } from './presets.js';
import { ICONS } from './art.js';

/** Before modules load. */
export function liteProfile(params) { return applyProfile(params, { lite: true }); }
/** After the engine exists: hand the scale to the renderer so the resolution slider keeps working. */
export function liteScale(engine, prof) {
  if (!prof.added.scale) return;
  engine.params.delete('scale');
  engine.renderer.settings.renderScale = +prof.added.scale; engine._resize();
}

const T = 'html.tc-on', S = 'html.tc-on.tc-short';
const CSS = `
${T} .lt-bar, ${T} .lt-hint, ${T} .lt-chip kbd, ${T} .lt-chip [data-id=help] { display: none !important; }
${T} .lt-chip { left: var(--tc-l); top: var(--tc-t); }
${T} .lt-chip button { min-height: calc(46px * var(--tc-u)); border-radius: 6px; background: rgba(28,19,12,.74); }
${T} .lt-panel { left: var(--tc-l); top: var(--tc-t); max-height: calc(100% - var(--tc-t) - var(--tc-b)); width: min(360px, 48vw); z-index: 3; }
${T} .lt .x { width: 44px; height: 44px; right: 6px; top: 6px; font-size: 26px; line-height: 42px; opacity: .85; }
${T} .lt .btn { min-height: 44px; }
${T} .lt-tabs button { min-height: 44px; }
${T} .lt input[type=range] { height: 36px; margin: 0 0 4px; touch-action: pan-y; }
${T} .lt input[type=range]::-webkit-slider-runnable-track { height: 5px; }
${T} .lt input[type=range]::-webkit-slider-thumb { width: 20px; height: 20px; margin-top: -7.5px; }
${T} .lt-body, ${T} .lt-help { touch-action: pan-y; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
${T} .lt-tip { left: 50%; right: auto; transform: translateX(-50%); bottom: auto; top: calc(var(--tc-t) + 58px * var(--tc-u)); max-width: 60vw; white-space: normal; }
${T} .lt.open .lt-tip { left: auto; right: var(--tc-r); transform: none; max-width: 44vw; }
${T} .lt-frozen { right: auto; left: 50%; transform: translateX(-50%); top: auto; bottom: calc(var(--tc-b) + 60px); white-space: nowrap; }
${T} .lt-stats { right: var(--tc-r); top: calc(var(--tc-t) + 58px * var(--tc-u)); }
${T} .lt-help { z-index: 5; top: 50%; max-height: calc(100% - var(--tc-t) - var(--tc-b)); }
${T} .lt-help dl > div { grid-template-columns: 130px 1fr; }
${T} .lt-help dt { white-space: normal; }
${S} .lt-chip button { padding: 4px 12px; gap: 7px; font-size: 14px; }
${S} .lt-chip .en { display: none; }
${S} .lt-panel header { padding: 8px 14px 0; }
${S} .lt-panel header h2, ${S} .lt-panel header .orn { display: none; }
${S} .lt-tabs { margin: 0 40px 4px 0; } ${S} .lt-tabs button { padding: 3px 0; font-size: 14px; } ${S} .lt-tabs button .en { font-size: 11px; }
${S} .lt-body { padding: 0 8px 14px 16px; margin: 0 8px 8px 0; }
${S} .lt h3 { margin: 10px 0 6px; }
${S} .lt-toast { top: calc(var(--tc-t) + 64px); } ${S} .lt-toast .zh { font-size: 21px; } ${S} .lt-toast .en { font-size: 13px; } ${S} .lt-toast .orn { width: 150px; margin-top: 3px; }
${S} .lt.open .lt-toast { left: 72%; }
${S} .lt-help { width: calc(100vw - var(--tc-l) - var(--tc-r)); padding: 14px 22px; }
${S} .lt-help h2 { font-size: 19px; } ${S} .lt-help .orn { margin: 4px auto 8px; }
${S} .lt-help dl { columns: 2; column-gap: 24px; font-size: 14px; } ${S} .lt-help dl > div { grid-template-columns: 104px 1fr; gap: 10px; padding: 4px 0; }
${S} #fatal .card { padding: 18px 24px; max-height: 100%; overflow: auto; }
html.tc-popped .lt-toast, html.tc-popped .lt-tip, html.tc-popped .lt-frozen { visibility: hidden; }
.tc.lite-open .tc-hint { left: 48%; right: 4%; bottom: auto; top: 40%; }
`;

const HELP = [
  ['左摇杆 Stick', '前后左右飞行', 'Fly'], ['推到底 Push far', '加速', 'Faster'], ['升 / 降', '按住上升 / 下降', 'Hold to rise / sink'],
  ['右侧拖动 Drag', '环顾四周', 'Look around'], ['快 / 慢', '调节速度，也可双指缩放', 'Speed; pinch works too'],
  ['咒语 Spells', '选择并施放咒语', 'Choose and cast a spell'], ['施咒 Cast', '向正前方施咒', 'Cast ahead'], ['拖动施咒', '瞄准，松手施放', 'Drag off Cast to aim'],
  ['反制 Counter', '收回咒语', 'Counter-cast'], ['符文 Runes', '单指书写，轻点铭刻，双指环顾', 'Draw, tap for a sigil, two fingers look'],
  ['左上角', '时刻、季节、天气与胜景', 'Top left: sky and views'], ['下一景', '下一处景致', 'Next view'], ['凝时 Freeze', '凝滞时光', 'Freeze time'], ['更多 More', '留影、隐藏界面、说明', 'Snapshot, hide UI, help'],
];

const D = (id, icon, zh, en, o = {}) => ({ id, icon, zh, en, ...o });
const glyph = (id) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">${ICONS[id] || ICONS.lumina}</svg>`;
const COUNTER = { runes: ['擦除', 'Erase'], incendio: ['熄灭', 'Snuff'], lumina: ['收回', 'Recall'], patronus: ['遣散', 'Dismiss'], lumos: ['熄灭', 'Douse'] };

export function createLiteTouch(engine, api, cam, ui, prof) {
  if (prof?.level === 'trim') prof.controls = applyTrimControls(engine);
  if (!ui || !touchWanted(engine.params)) return null;
  const root = ui.root, spells = ui.spells, magic = magicBridge(engine), clock = engine.clock;
  const act = (n, e = {}) => engine.input.actions.get('lite_' + n)?.fn(e);
  const list = spells ? SPELLS.filter((s) => spells.has(s[0])) : [];
  const st = (cam.stick = { x: 0, y: 0, v: 0, run: false });
  let lookMode = false, pinchAcc = 0, dirty = true;

  const look = (dx, dy) => { const k = 0.0042 * clamp(700 / Math.max(innerWidth, 500), 0.7, 1.15) * (engine.camera.fov / 55); cam.look[0] -= dx * k; cam.look[1] -= dy * k; };
  const speed = (k, show = true) => { cam.speed = clamp(cam.speed * k, 1, 800); if (show) cam.onSpeed?.(cam.speed); };
  const isOpen = () => root.classList.contains('open');
  const penOn = () => !!spells && spells.selected === 'runes' && !lookMode && !clock.frozen;
  const castAt = (u, v) => spells.cast(spells.selected, u == null ? undefined : engine.camera.ray(u, v).dir);

  const host = {
    canvas: engine.canvas, css: CSS, wood: root.style.getPropertyValue('--wood'), look,
    stick: (x, y, run) => { st.x = x; st.y = y; st.run = run; },
    tap: () => { if (isOpen() && innerHeight < 560) { ui.setOpen(false); dirty = true; } },
    pen: { active: penOn, down: (u, v) => { spells.showWand(); return magic.penDown(u, v); }, move: (u, v) => magic.penMove(u, v), up: (c) => { const t = magic.penUp(c); if (t) castAt(t[0], t[1]); } },
    pinch: (k) => { pinchAcc += Math.log(k); speed(k, false); if (Math.abs(pinchAcc) > 0.2) { pinchAcc = 0; cam.onSpeed?.(cam.speed); } },
    changed: () => { dirty = true; },
  };
  const L = createLayer(host);
  ui.setOpen(false);

  const dl = root.querySelector('.lt-help dl');
  if (dl) dl.innerHTML = HELP.map(([k, zh, en]) => `<div><dt><kbd>${k}</kbd></dt><dd><span class="zh">${zh}</span> <span class="en">${en}</span></dd></div>`).join('');
  const x = root.querySelector('.lt-panel .x'); if (x) x.title = '';
  if (spells) spells.runeHint = true; // our own wording replaces the mouse hint

  const restore = L.button(D('restore', 'eye', '显示', 'Show', { cls: 'tc-restore', tap: () => { ui.setHidden(false); refresh(); } }));
  restore.hidden = true; L.root.append(restore);

  const pick = (id) => { lookMode = false; spells.cast(id); const s = list.find((q) => q[0] === id); if (s && id !== 'runes') L.hint(s[3], s[4], 2.5); refresh(); };
  const spellsPop = (P) => {
    P.head('咒语', 'Spells');
    P.grid(4, list.map(([id, zh, en]) => ({ id: 'spell:' + id, icon: glyph(id), zh, en, close: true, sel: () => spells.selected === id, live: () => spells.active(id), fn: () => pick(id) })));
    P.grid(1, [{ id: 'clear', icon: glyph('clear'), cls: 'wide', zh: '消散', en: 'Dismiss all magic', close: true, fn: () => act('clear') }]);
    P.note('轻点施咒，或从「施咒」拖出以瞄准', 'Tap Cast, or drag off it to aim');
  };
  const morePop = (P) => {
    P.head('更多', 'More');
    P.grid(3, [
      { id: 'help', icon: 'help', zh: '说明', en: 'Help', close: true, fn: () => ui.setHelp(true) },
      { id: 'hide', icon: 'hide', zh: '隐去界面', en: 'Hide UI', close: true, fn: () => ui.setHidden(true) },
      { id: 'shot', icon: 'camera', zh: '留影', en: 'Snapshot', close: true, fn: () => act('shot') },
      { id: 'prevview', icon: 'prev', zh: '上一景', en: 'Prev view', fn: () => act('view', { shiftKey: true }) },
      { id: 'time', icon: 'clock', zh: '+2 小时', en: '+2 hours', fn: () => act('time') },
      { id: 'weather', icon: 'sky', zh: '换天气', en: 'Weather', fn: () => act('weather') },
      { id: 'season', icon: 'cycle', zh: '换季节', en: 'Season', fn: () => act('season') },
      { id: 'stats', icon: 'bug', zh: '帧率', en: 'Frame rate', sel: () => root.querySelector('.lt-stats')?.classList.contains('on'), fn: () => act('stats') },
    ]);
  };
  const cast = castHandlers(L, { cast: castAt, look });
  const vert = (d) => ({ hold: (on) => { st.v = on ? d : 0; } });

  function refresh() {
    dirty = false;
    const off = root.classList.contains('off'), helping = root.classList.contains('helping'), open = isOpen();
    restore.hidden = !off;
    L.setGone(off || helping);
    if (off || helping) return;
    L.root.classList.toggle('lite-open', open);
    L.setStickMode(!open, ['加速', 'Faster']);
    const fz = clock.frozen;
    L.fill(L.bar2, [
      D('nextview', 'pin', '下一景', 'Next', { tap: () => act('view') }),
      D('freeze', fz ? 'play' : 'freeze', fz ? '恢复' : '凝时', fz ? 'Resume' : 'Freeze', { on: fz, tap: () => { act('freeze'); refresh(); } }),
      D('fullscreen', isFullscreen() ? 'unfull' : 'full', '全屏', 'Full', { on: isFullscreen(), tap: async () => { const r = canFullscreen() ? await toggleFullscreen() : null; if (r === null) L.hint('此浏览器不支持全屏，可“添加到主屏幕”', 'Fullscreen is unavailable here. Try Add to Home Screen', 4); refresh(); } }),
      D('more', 'more', '更多', 'More', { pop: 'more', on: L.pop?.name === 'more', tap: () => L.openPop('more', 'tr', morePop) }),
    ]);
    const up = D('up', 'up', '上升', 'Up', vert(1)), down = D('down', 'down', '下降', 'Down', vert(-1));
    const fast = D('faster', 'plus', '加快', 'Faster', { tap: () => speed(1.5) }), slow = D('slower', 'minus', '减慢', 'Slower', { tap: () => speed(1 / 1.5) });
    if (spells) {
      const id = spells.selected, s = list.find((q) => q[0] === id) || list[0], [cz, ce] = COUNTER[id] || ['反制', 'Counter'];
      const top = id === 'runes' ? [null, null, D('penmode', lookMode ? 'quill' : 'look', lookMode ? '书写' : '环顾', lookMode ? 'Draw' : 'Look', { on: lookMode, tap: () => { lookMode = !lookMode; refresh(); } }), null] : [];
      L.fill(L.pad, [...top, fast, D('spells', 'book', s[1], 'Spells', { pop: 'spells', on: L.pop?.name === 'spells', tap: () => L.openPop('spells', 'br', spellsPop) }),
        D('counter', 'counter', cz, ce, { tap: () => { if (id === 'fireworks') act('clear'); else magic.counter(); } }), up,
        slow, D('clear', 'clear', '消散', 'Clear', { tap: () => act('clear') }), D('cast', glyph(id), id === 'runes' ? '法印' : '施咒', id === 'runes' ? 'Sigil' : 'Cast', { ...cast, cls: 'big' }), down], 4);
    } else L.fill(L.pad, [fast, up, slow, down], 2);
    const pen = penOn(); L.setPen(pen); L.root.classList.toggle('pen', pen);
    L.pop?.sync();
  }

  new MutationObserver(() => refresh()).observe(root, { attributes: true, attributeFilter: ['class'] });
  let acc = 0;
  engine.systems.push({ owner: 'lite', realTime: true, fn: (dt) => { if ((acc += dt) > 0.15 || dirty) { acc = 0; try { refresh(); } catch (e) { console.warn('[touch]', e); } } } });
  refresh();
  setTimeout(() => L.hint('左侧摇杆飞行，推到底加速；右侧拖动环顾', 'Left stick to fly, push far to speed up. Drag right to look', 7), 2500);
  return { layer: L, profile: prof, get touches() { return L.count; }, get drawing() { return penOn(); }, get stick() { return { ...st }; }, refresh };
}

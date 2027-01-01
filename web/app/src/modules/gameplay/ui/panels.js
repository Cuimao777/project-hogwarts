// Menus and control panels.
import { h, bi, btn, slider, check, choice, select, syncAll, flourish, crest, glyph, langLabel, toggleLang } from './dom.js';
import { tr, isZh, getLang, setLang } from '../../../i18n/lang.js';
import { esc, clamp, DEG, fmtHour, call, has, val, toArray, pretty } from '../util.js';
import { MODES, FREE_CAM, HOUSES, weatherName, seasonName, WEEKDAYS, word, splitBi, one, roomName, placeZh, zhNum } from '../names.js';
import { KEYMAP, keyName } from '../keymap.js';
import { LETTERBOX } from '../director.js';
import { SCALES } from '../timelapse.js';
import { textOf, placeOf } from '../services.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const h3 = (zh, en) => h('h3', { html: bi(zh, en) });
const guard = (el) => { el.addEventListener('mousedown', (e) => e.stopPropagation()); el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true }); el.addEventListener('contextmenu', (e) => e.preventDefault()); return el; };

// ------------------------------------------------------------------ menu
const letterOf = (G) => { const l = G.ctx.services.get('letter'); return typeof l?.prompt === 'function' ? l : null; };
export function menuPanel(G, ui) {
  const ol = h('ol');
  const entry = (m, n, cur, off, go) => h('li', { class: (cur ? 'cur ' : '') + (off ? 'off' : '') },
    h('button', { tabindex: '-1', onclick: go, html: `<span class="n">${n}</span><span class="zh">${bi(m.zh, m.en)}</span><span class="d">${bi(m.dzh, m.den)}</span>` }));
  MODES.forEach((m, i) => {
    const cur = G.mode === m.id && G.submode !== 'free';
    const off = m.id === 'owl' && !G.svc.owls.available;
    ol.append(entry(m, ROMAN[i], cur, off, () => { ui.closeModal(); if (m.id === 'freeze' && G.mode === 'freeze') G.unfreeze(); else G.setMode(m.id, { gesture: true }); }));
    if (m.id === 'fly') ol.append(entry(FREE_CAM, 'F2', G.mode === 'fly' && G.submode === 'free', false, () => { ui.closeModal(); G.setMode('free'); }));
  });
  const letter = letterOf(G);
  if (letter) ol.append(entry({ zh: '来信', en: 'The Letter', dzh: '那封迟到了很多年的信', den: 'The Letter That Never Came' }, 'F6', false, false, () => { letter.prompt(); ui.closeModal(); }));
  const cine = G.svc.get('cinematics');
  const films = cine && !cine.fallback && !cine.placeholder && has(cine, 'play') ? toArray(call(cine, 'list', { info: true })).filter((f) => f && typeof f === 'object' && f.id !== undefined && f.available !== false) : [];
  const dur = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '∞');
  const showFilms = () => {
    if (!ol.isConnected) return;
    const list = h('ol', { class: 'films gp-scroll' },
      entry({ zh: '返回', en: 'Back', dzh: '', den: '' }, '‹', false, false, () => list.replaceWith(ol)),
      window.hogwartsIntro ? entry({ zh: '开场动画', en: 'Opening Film', dzh: '', den: '' }, dur(99), false, false, () => { ui.closeModal(); window.hogwartsIntro.play({ gesture: true }); }) : null,
      films.map((f) => entry({ zh: f.titleZh || f.title || String(f.id), en: f.titleZh ? f.title : '', dzh: '', den: '' }, dur(f.duration), false, false, () => { ui.closeModal(); G.setMode('cinematic', { id: f.id, force: true }); })));
    list.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    ol.replaceWith(list);
  };
  const link = (k, zh, en, fn) => h('button', { tabindex: '-1', onclick: fn, html: `<kbd>${k}</kbd>${bi(zh, en)}` });
  const a = G.svc.audio.svc(), muted = a && val(a, 'muted', 'isMuted');
  const lang = h('button', { class: 'lang', tabindex: '-1', 'data-id': 'lang', title: 'Language / 语言', onclick: toggleLang }, langLabel());
  const foot = h('footer', null, lang,
    films.length > 1 ? link('▶', '影片', 'Films', showFilms) : null,
    link('M', '舆图', 'Map', () => ui.toggle('map', true)), link('H', '说明', 'Help', () => ui.toggle('help', true)),
    a ? link('O', muted ? '开启声音' : '静音', muted ? 'Unmute' : 'Mute', () => G.toggleMute()) : null,
    link('I', '隐去界面', 'Hide UI', () => { ui.closeModal(); ui.setHidden(true); }),
    link('F8', '留影', '4K still', () => { ui.closeModal(); G.screenshot(3840, 2160); }));
  const el = h('div', { class: 'gp-menu' }, h('h2', { html: tr('霍格沃茨', 'Hogwarts') }), h('div', { html: flourish(), style: 'width:260px;margin-left:-40px' }), ol, foot);
  el.addEventListener('click', (e) => e.stopPropagation());
  return el;
}

// ------------------------------------------------------------------ help
export function helpPanel(G, ui) {
  const cur = G.mode === 'fly' && G.submode === 'free' || G.mode === 'freeze' ? 'free' : G.mode === 'cinematic' ? 'timelapse' : G.mode === 'sandbox' ? 'free' : G.mode;
  const keys = (k) => (/[\u4e00-\u9fff]/.test(k) || k.includes('+') ? [keyName(k).replace(/\s*\+\s*/, '+')] : k.split(' ').filter((x) => x !== '/')).map((x) => `<kbd>${esc(x)}</kbd>`).join('');
  // live spell bindings from the magic team, when it registered any
  const live = G.ctx.input.listActions().filter((a) => /magic/i.test(a.owner || '') && a.description);
  const secs = (G.touch?.help || KEYMAP).map((s) => {
    let rows = s.keys;
    if (G.touch?.help) return s.id === 'magic' && !G.svc.magic.available ? null : h('section', { class: s.id === cur ? 'cur' : '' }, h3(s.zh, s.en), h('dl', { html: rows.map(([k, zh, en]) => `<dt><kbd>${esc(keyName(k))}</kbd></dt><dd>${bi(zh, en)}</dd>`).join('') }));
    if (s.id === 'global' && letterOf(G)) rows = [...rows, ['F6', '那封迟到的信', 'The Letter That Never Came']];
    if (s.id === 'magic') {
      if (!G.svc.magic.available) return null;
      if (live.length && !G.svc.magic.controls().length) rows = [s.keys[0], ...live.slice(0, 14).map((a) => [String(a.code).replace(/^Key|^Digit/, '').replace('BracketLeft', '[').replace('BracketRight', ']'), ...splitBi(a.description)])];
    }
    if (s.id === 'magic' && G.svc.magic.controls().length) rows = [['左键', '施咒', 'Cast'], ['右键', '取消 / 反向', 'Counter-cast'], ['[ ]', '更换咒语', 'Cycle spells'], ['法术', '详见上方分页', 'See the Spells tab']];
    return h('section', { class: s.id === cur ? 'cur' : '' }, h3(s.zh, s.en), h('dl', { html: rows.map(([k, zh, en]) => `<dt>${keys(k)}</dt><dd>${bi(zh, en)}</dd>`).join('') }));
  });
  const el = h('div', { class: 'gp-help gp-paper' },
    h('button', { class: 'x', tabindex: '-1', onclick: () => ui.closeModal() }, '×'),
    h('header', { html: `<h2>${bi('游学须知', 'Field notes')}</h2>${flourish()}` }),
    ...helpPages(G, h('div', { class: 'cols gp-scroll' }, secs)));
  el.addEventListener('click', (e) => e.stopPropagation());
  return guard(el);
}

function helpPages(G, cols) {
  const M = G.svc.magic, ctl = M.available ? (M.controls().length && G.touch?.magicHelp) || M.controls() : [];
  if (!ctl.length) return [cols];
  const ids = M.spells().filter((id) => M.info(id));
  const names = new Set(ids.map((id) => M.label(id)[0]));
  const page = h('div', { class: 'spells gp-scroll', style: 'display:none' }, ids.map((id) => {
    const d = M.info(id), k = M.key(id);
    return h('div', { html: `${glyph(id)}<b>${bi(M.label(id))}${k ? `<kbd>${esc(k)}</kbd>` : ''}</b><p>${bi(d.descriptionZh || d.dzh || d.description || '', d.descriptionEn || d.den || '')}</p>` });
  }), h('div', { class: 'wide' }, h3('施咒手法', 'Casting'), h('dl', { html: ctl.filter((c) => !names.has(c.zh)).map((c) => `<dt><kbd>${esc(isZh() ? String(c.key).replace(/Left mouse/i, '左键').replace(/Right mouse/i, '右键').replace(/Left drag/i, '左键拖动').replace(/\(hold\) on Levioso/i, '按住 · 漂浮咒').replace(/\(Runes\)/i, '· 符文') : keyName(String(c.key)))}</kbd></dt><dd>${bi(c.zh || c.en, c.zh ? c.en : '')}</dd>`).join('') })));
  const tabs = choice([[0, '操作', 'Controls'], [1, '法术', 'Spells']], () => (page.style.display === 'none' ? 0 : 1), (v) => { cols.style.display = v ? 'none' : ''; page.style.display = v ? '' : 'none'; }, { cls: 'pages' });
  return [tabs, cols, page];
}

// ------------------------------------------------------------------ shared world controls
function timeRow(G) { return slider({ label: ['时刻', 'Time of day'], min: 0, max: 24, step: 0.05, get: () => G.ctx.world.hour, set: (v) => G.sandbox.setTime(v), fmt: fmtHour }); }
function weatherSelect(G) {
  const W = G.ctx.world;
  return select(Object.keys(W.presets).map((w) => { const [zh, en] = weatherName(w); return [w, one(zh, en)]; }), () => W.weatherName, (w) => G.sandbox.setWeather(w));
}
function side(title, panes, onClose) {
  const body = h('div', { class: 'body gp-scroll' }), tabs = h('div', { class: 'tabs' });
  const show = (i) => { [...tabs.children].forEach((b, k) => b.classList.toggle('sel', k === i)); [...body.children].forEach((p, k) => (p.style.display = k === i ? '' : 'none')); body.scrollTop = 0; };
  panes.forEach(([id, zh, en, kids], i) => {
    tabs.append(h('button', { tabindex: '-1', 'data-tab': id, html: bi(zh, en), onclick: (e) => { e.currentTarget.blur(); show(i); } }));
    body.append(h('div', { class: 'pane' }, kids));
  });
  show(0);
  const el = guard(h('div', { class: 'gp-side gp-wood' }, onClose ? h('button', { class: 'x', tabindex: '-1', title: tr('隐藏 (I)', 'Hide (I)'), onclick: onClose }, '×') : null,
    h('header', { html: '<h2>' + bi(title) + '</h2>' + flourish() }, tabs), body));
  el.tab = (id) => show(Math.max(0, panes.findIndex((p) => p[0] === id)));
  return el;
}
const fmtDist = (d) => (d >= 1000 ? (d / 1000).toFixed(1) + ' km' : d >= 100 ? d.toFixed(0) + ' m' : d >= 10 ? d.toFixed(1) + ' m' : d.toFixed(2) + ' m');

// ------------------------------------------------------------------ director
export function directorPanel(G, ui) {
  const D = G.director, cam = G.ctx.camera, post = G.ctx.post.settings;
  const STOPS = [0, 22, 16, 11, 8, 5.6, 4, 2.8, 2, 1.4, 1.0];
  const keyList = h('ol', { class: 'keys-list' });
  const playBtn = btn(['播放', 'Play'], () => (D.playing ? D.stop() : D.play()), { id: 'play' });
  const scrub = slider({ label: ['进度', 'Scrub'], min: 0, max: 1, step: 0.001, get: () => D.t, set: (v) => { D.stop(); D.seek(v); }, fmt: (v) => (v * D.duration).toFixed(1) + ' s' });
  const lens = choice([[14, '14'], [24, '24'], [35, '35'], [50, '50'], [85, '85'], [135, '135']].map(([v, l]) => [v, l, '']), () => Math.round(cam.focalLength), (v) => { cam.focalLength = v; syncAll(el); }, { cls: 'grid3' });
  lens.style.gridTemplateColumns = 'repeat(6,1fr)';
  const hasDof = !!G.ctx.post.getEffect?.('dof') || (G.ctx.post.effects || []).some((e) => e.slot === 'dof');
  const pLens = [
    h3('镜头', 'Lens'),
    slider({ label: ['焦距', 'Focal length'], min: 10, max: 300, log: true, get: () => cam.focalLength, set: (v) => (cam.focalLength = v), fmt: (v) => Math.round(v) + ' mm' }),
    lens,
    slider({ label: ['光圈', 'Aperture'], min: 0, max: STOPS.length - 1, step: 1, get: () => { if (!cam.aperture) return 0; let b = 1; STOPS.forEach((s, i) => { if (i && Math.abs(s - cam.aperture) < Math.abs(STOPS[b] - cam.aperture)) b = i; }); return b; }, set: (i) => (cam.aperture = STOPS[i]), fmt: () => (cam.aperture ? 'f/' + (+cam.aperture).toFixed(1) : tr('关', 'Off')) }),
    slider({ label: ['对焦距离', 'Focus'], min: 0.2, max: 3000, log: true, get: () => cam.focusDistance, set: (v) => { cam.focusDistance = v; D.focusTarget = null; D.autoFocus = false; }, fmt: fmtDist }),
    h('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, check(['自动对焦', 'Auto focus'], () => D.autoFocus, (v) => { D.autoFocus = v; if (v && !cam.aperture) cam.aperture = 2.8; }), btn(['中心对焦', 'Centre'], () => D.focusAt(0.5, 0.5))),
    h('div', { class: 'note' }, hasDof ? tr('单击画面任意处对焦', 'Click the scene to focus') : tr('景深效果不可用', 'Depth of field unavailable')),
    h3('曝光与构图', 'Exposure & frame'),
    slider({ label: ['曝光', 'Exposure'], min: -4, max: 4, step: 0.1, get: () => cam.exposure, set: (v) => (cam.exposure = v), fmt: (v) => (v > 0 ? '+' : '') + v.toFixed(1) + ' EV' }),
    slider({ label: ['横滚', 'Roll'], min: -45, max: 45, step: 0.5, get: () => cam.roll / DEG, set: (v) => (cam.roll = v * DEG), fmt: (v) => v.toFixed(1) + '°' }),
    choice(LETTERBOX.map(([a, zh, en]) => [a, zh, en]), () => D.letterbox || 0, (a) => D.setLetterbox(a), { cls: 'grid3', short: true }),
  ];
  const pFrame = [h3('天时', 'Sky'), timeRow(G), weatherSelect(G)];
  const pMove = [
    h3('运镜', 'Movement'),
    slider({ label: ['速度', 'Speed'], min: 0.2, max: 400, log: true, get: () => D.speed, set: (v) => (D.speed = v), fmt: (v) => (v < 10 ? v.toFixed(1) : v.toFixed(0)) + ' m/s' }),
    slider({ label: ['平滑', 'Smoothing'], min: 0, max: 1, step: 0.01, get: () => D.smoothing, set: (v) => (D.smoothing = v), fmt: (v) => Math.round(v * 100) + '%' }),
    h3('关键帧', 'Keyframes'),
    h('div', { class: 'btns' }, btn(['记录', 'Add'], () => D.addKey(), { id: 'addkey', title: 'Enter' }), playBtn, btn(['清空', 'Clear'], () => D.clearKeys())),
    keyList,
    slider({ label: ['时长', 'Duration'], min: 2, max: 120, log: true, get: () => D.duration, set: (v) => { D.duration = Math.round(v); D.persist(); }, fmt: (v) => Math.round(v) + ' s' }),
    scrub,
    check(['循环', 'Loop'], () => D.loop, (v) => D.setLoop(v)),
    check(['缓入缓出', 'Ease in and out'], () => D.ease, (v) => (D.ease = v)),
    check(['播放时隐藏面板', 'Hide panel on play'], () => D.hideOnPlay, (v) => (D.hideOnPlay = v)),
    check(['显示轨迹', 'Show path'], () => D.showPath, (v) => D.setShowPath(v)),
  ];
  pFrame.push(h3('影调', 'Grade'), slider({ label: ['快门', 'Motion blur'], min: 0, max: 1, step: 0.05, get: () => cam.shutter || 0, set: (v) => (cam.shutter = v) }),
      [['vignette', '暗角', 'Vignette', 0, 1], ['saturation', '饱和', 'Saturation', 0, 2], ['contrast', '反差', 'Contrast', 0.6, 1.6], ['grain', '颗粒', 'Grain', 0, 0.08], ['bloom', '辉光', 'Bloom', 0, 0.3]]
        .filter(([k]) => typeof post[k] === 'number').map(([k, zh, en, a, b]) => slider({ label: [zh, en], min: a, max: b, step: (b - a) / 200, get: () => post[k], set: (v) => (post[k] = v) })));
  pLens.push(h('div', { class: 'grid3 stack', style: 'margin-top:14px' }, btn(['留影', '4K still'], () => G.screenshot(3840, 2160)), btn(['隐去', 'Hide UI'], () => ui.setHidden(true), { title: 'I' }), btn(['复位', 'Reset'], () => D.reset())));
  const el = side(['执镜', 'Director'], [['lens', '镜头', 'Lens', pLens], ['frame', '天光', 'Light', pFrame], ['move', '运镜', 'Camera', pMove]], () => ui.setHidden(true));
  let sig = '';
  el.refresh = () => {
    const s = D.keys.map((k) => k.position.join() + k.focal).join('|');
    if (s !== sig || !keyList.childNodes.length) {
      sig = s; keyList.textContent = '';
      if (!D.keys.length) keyList.append(h('div', { class: 'note' }, tr('按 Enter 记录当前机位', 'Enter stores this shot')));
      D.keys.forEach((k, i) => keyList.append(h('li', { onclick: () => { D.gotoKey(i); syncAll(el); } }, h('b', null, ROMAN[i] || String(i + 1)),
        h('span', null, `${Math.round(k.focal)}mm · ${k.position.map((v) => Math.round(v)).join(', ')}`),
        h('button', { title: '以当前机位替换 Replace', tabindex: '-1', onclick: (e) => { e.stopPropagation(); D.updateKey(i); } }, '↻'),
        h('button', { title: '删除 Remove', tabindex: '-1', onclick: (e) => { e.stopPropagation(); D.removeKey(i); } }, '×'))));
    }
    playBtn.innerHTML = D.playing ? bi('停止', 'Stop') : bi('播放', 'Play');
    playBtn.disabled = D.keys.length < 2;
    syncAll(el);
  };
  el.refresh();
  return el;
}

// ------------------------------------------------------------------ sandbox
function controlWidget(c) {
  const label = splitBi(c.label || pretty(String(c.id).split('.').pop()));
  const get = () => { try { return typeof c.get === 'function' ? c.get() : c.value; } catch { return undefined; } };
  const set = (v) => { try { if (typeof c.set === 'function') c.set(v); else c.value = v; } catch (e) { console.warn(`[gameplay] control ${c.id}:`, e?.message || e); } };
  let type = c.type;
  const v0 = get();
  if (!type) type = c.action ? 'button' : c.options ? 'select' : typeof v0 === 'boolean' ? 'toggle' : 'range';
  let w;
  if (type === 'button' || type === 'action' || type === 'trigger') {
    w = h('div', { class: 'ctl' }, btn(label, () => { try { (c.action || c.fn || c.run || c.onClick || c.set)?.call(c); } catch (e) { console.warn(`[gameplay] control ${c.id}:`, e?.message || e); } }));
  } else if (type === 'toggle' || type === 'checkbox' || type === 'bool' || type === 'boolean') {
    w = check(label, get, set);
  } else if (type === 'select' || type === 'enum' || type === 'dropdown') {
    let o = typeof c.options === 'function' ? c.options() : c.options || [];
    o = Array.isArray(o) ? o.map((x) => (Array.isArray(x) ? [x[0], String(x[1] ?? x[0])] : x && typeof x === 'object' ? [x.value ?? x.id, String(x.label ?? x.name ?? x.value ?? x.id)] : [x, String(x)])) : Object.entries(o).map(([k, v]) => (typeof v === 'string' ? [k, v] : [v, k]));
    w = h('div', { class: 'ctl' }, h('div', { class: 'top', html: `<span>${bi(label)}</span>` }), select(o, get, set));
  } else if (type === 'color' || type === 'colour') {
    const toHex = (v) => (typeof v === 'string' ? v : Array.isArray(v) ? '#' + v.slice(0, 3).map((x) => Math.round(clamp(x, 0, 1) * 255).toString(16).padStart(2, '0')).join('') : '#ffffff');
    const inp = h('input', { type: 'color', value: toHex(v0) });
    inp.oninput = () => { const n = parseInt(inp.value.slice(1), 16); set(Array.isArray(v0) ? [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] : inp.value); };
    inp.onchange = () => inp.blur();
    w = h('div', { class: 'ctl top' }, h('span', { html: bi(label) }), ' ', inp);
  } else if (type === 'text' || type === 'string') {
    const inp = h('input', { type: 'text', value: v0 ?? '', style: 'width:100%;font:inherit;background:rgba(0,0,0,.4);color:inherit;border:1px solid #6f552c;padding:3px 6px' });
    inp.onchange = () => { set(inp.value); inp.blur(); };
    inp.onkeydown = (e) => { if (e.key === 'Enter' || e.key === 'Escape') inp.blur(); };
    w = h('div', { class: 'ctl' }, h('div', { html: bi(label) }), inp);
  } else {
    const min = c.min ?? 0, max = c.max ?? (typeof v0 === 'number' && v0 > 1 ? v0 * 2 : 1), step = c.step ?? (max - min) / 100;
    const dec = clamp(Math.ceil(-Math.log10(step) - 1e-6), 0, 4);
    const s = slider({ label, min, max, step, get, set, fmt: (v) => (typeof c.format === 'function' ? c.format(v) : (+v).toFixed(dec)) });
    const [, inp, out] = [...s.children];
    w = h('div', { class: 'ctl' }, h('div', { class: 'top' }, h('span', { html: bi(label) }), out), inp);
    w.sync = s.sync;
  }
  w.dataset.control = c.id;
  return w;
}

const GROUP_ZH = { rendering: '天光', atmosphere: '天光', castle: '城堡', terrain: '山川', 'terrain-grounds': '场地', grounds: '场地', water: '湖水', 'water-magic': '魔法', magic: '魔法', 'water-physics': '物理', interiors: '内室', 'interiors-halls': '厅堂', halls: '厅堂', 'interiors-enchanted': '灵物', enchanted: '灵物', characters: '众生', npcs: '众生', 'characters-creatures': '生灵', creatures: '生灵', gameplay: '操控', 'gameplay-audio': '声音', gameplay_audio: '声音' };

export function sandboxPanel(G, ui) {
  const S = G.sandbox, W = G.ctx.world, svc = G.svc;
  const seasons = choice(['spring', 'summer', 'autumn', 'winter'].map((s) => [s, ...seasonName(s)]), () => W.seasonName, (s) => { S.setSeason(s); syncAll(el); }, { cls: 'grid4 stack' });
  const pct = (v) => Math.round(v * 100) + '%';
  const windDir = (a) => { const deg = ((a / DEG) % 360 + 360) % 360; return (isZh() ? ['→东', '→东南', '→南', '→西南', '→西', '→西北', '→北', '→东北'] : ['→E', '→SE', '→S', '→SW', '→W', '→NW', '→N', '→NE'])[Math.round(deg / 45) % 8]; };

  const evBox = h('div', { class: 'grid3 stack' });
  const buildEvents = () => {
    evBox.textContent = '';
    for (const e of S.events) {
      const ok = !!e.can();
      if (e.extra && !ok) continue;
      evBox.append(btn([e.zh, e.en], (ev, b) => { const r = S.trigger(e.id); b.classList.add('sel'); setTimeout(() => b.classList.remove('sel'), 350); if (!r) G.toast(['此刻无法唤起', 'Nothing answers']); }, { id: e.id, disabled: !ok, title: ok ? one(e.zh, e.en) : tr('暂不可用', 'Unavailable') }));
    }
  };
  buildEvents();

  const npcMax = Math.max(svc.npcs.count() || 0, val(svc.get('npcs'), 'maxPopulation', 'capacity', 'max') || 2000);
  let popT = 0, popV = null;
  const pop = svc.npcs.canSetPopulation
    ? slider({ label: ['人数', 'Population'], min: 0, max: Math.min(npcMax, 5000), step: 10, get: () => popV ?? svc.npcs.count() ?? 0, set: (v) => { popV = v; clearTimeout(popT); popT = setTimeout(() => { S.setPopulation(v); popV = null; }, 250); } })
    : h('div', { class: 'note' }, tr('学生尚未到校', 'NPC service unavailable'));

  const groups = h('div');
  const open = new Set([...S.controls().keys()].filter((g) => !/gameplay/.test(g)).slice(0, 1));
  const buildControls = () => {
    groups.textContent = '';
    const all = [...S.controls()].sort((a, b) => (/gameplay/.test(a[0]) ? 1 : 0) - (/gameplay/.test(b[0]) ? 1 : 0));
    if (!all.length) groups.append(h('div', { class: 'note' }, tr('暂无可调项', 'Nothing registered')));
    for (const [g, list] of all) {
      const gz = GROUP_ZH[String(g).replace(/^_wip_/, '')];
      const d = h('details', { open: open.has(g) }, h('summary', { html: `${bi(gz, pretty(String(g).replace(/-/g, ' ')))}<small>${list.length}</small>` }));
      let built = false; const fill = () => { if (!built) { built = true; for (const c of list) d.append(controlWidget(c)); } };
      if (open.has(g)) fill();
      d.addEventListener('toggle', () => { if (d.open) { open.add(g); fill(); } else open.delete(g); });
      groups.append(d);
    }
  };
  buildControls();

  const override = (k, label, cur) => {
    const r = slider({ label, min: 0, max: 1, step: 0.01, get: cur, set: (v) => S.setOverride(k, v), fmt: (v) => (W.overrides[k] === undefined ? tr('自动 ', 'Auto ') : '') + pct(v) });
    return r;
  };
  const ror = svc.get('requirement');
  let forms = toArray(val(ror, 'forms')).map((f) => (typeof f === 'object' ? f.id ?? f.name : f)).filter(Boolean);
  // the placeholder service lists forms but can neither build nor enter them
  if (ror?.placeholder || !(has(ror, 'isBuilt') || has(ror, 'enter') || has(ror, 'info'))) forms = [];

  const pWorld = [
    h3('四时', 'Season'), seasons,
    slider({ label: ['岁序', 'Year phase'], min: 0, max: 0.999, step: 0.005, get: () => W.season, set: (v) => S.setSeason(v), fmt: pct }),
    h3('天时', 'Time & weather'), timeRow(G),
    h('div', { class: 'grid4', style: 'margin-bottom:8px' }, [[6.5, '晨', 'Dawn'], [12.5, '午', 'Noon'], [18, '昏', 'Dusk'], [23, '夜', 'Night']].map(([t, zh, en]) => btn([zh, en], () => { S.setTime(t); syncAll(el); }, { short: true }))),
    weatherSelect(G),
    slider({ label: ['渐变', 'Transition'], min: 0, max: 30, step: 1, get: () => S.transition, set: (v) => (S.transition = v), fmt: (v) => v + ' s' }),
    h3('魔法事件', 'Events'), evBox,
  ];
  const pLife = [];
  const pEnv = [
    h3('风', 'Wind'),
    slider({ label: ['风力', 'Strength'], min: 0, max: 2, step: 0.05, get: () => W.wind.strength, set: (v) => S.setWind({ strength: v }) }),
    slider({ label: ['风向', 'Heading'], min: 0, max: 360, step: 5, get: () => ((((W.wind.angle / DEG) % 360) + 360) % 360), set: (v) => S.setWind({ angle: v * DEG }), fmt: (v) => windDir(v * DEG) }),
    slider({ label: ['阵风', 'Gusts'], min: 0, max: 1, step: 0.05, get: () => W.wind.gust, set: (v) => S.setWind({ gust: v }), fmt: pct }),
  ];
  pLife.push(h3('众生', 'Inhabitants'), pop,
    S.canStage ? h('div', { class: 'btns' }, [['feast', '晚宴', 'Feast'], ['class_change', '课间', 'Class change'], ['courtyard', '庭院', 'Courtyard'], ['study', '窗边读书', 'Study'], ['quidditch', '魁地奇', 'Quidditch'], ['clear', '清场', 'Clear']].filter(([id]) => { const l = val(svc.get('npcs'), 'stages'); return !Array.isArray(l) || l.includes(id); }).map(([id, zh, en]) => { const b = btn([zh, en], () => { S.stage(id); b.sync(); }); b.sync = () => b.classList.toggle('sel', S.isStaged(id)); return b; })) : '');
  pEnv.push(h3('环境', 'Environment'),
    override('wetness', ['湿度', 'Wetness'], () => W.effectiveWetness),
    override('snowCover', ['积雪', 'Snow cover'], () => W.effectiveSnow),
    slider({ label: ['云量', 'Cloud cover'], min: 0, max: 1, step: 0.01, get: () => W.weatherTarget.cloudCover, set: (v) => W.setWeather({ name: W.weatherName, cloudCover: v }, 0.5), fmt: pct }),
    slider({ label: ['雾气', 'Fog'], min: 0, max: 1, step: 0.01, get: () => W.weatherTarget.fog, set: (v) => W.setWeather({ name: W.weatherName, fog: v }, 0.5), fmt: pct }),
    slider({ label: ['雨量', 'Rain'], min: 0, max: 1, step: 0.01, get: () => W.weatherTarget.rain, set: (v) => W.setWeather({ name: W.weatherName, rain: v }, 0.5), fmt: pct }),
    slider({ label: ['流速', 'Time scale'], min: 0.05, max: 8, log: true, get: () => G.ctx.clock.timeScale, set: (v) => (G.ctx.clock.timeScale = Math.abs(v - 1) < 0.08 ? 1 : v), fmt: (v) => v.toFixed(2) + '×' }),
    h('div', { class: 'btns' },
      btn(['复归自然', 'Release overrides'], () => { S.releaseWind(); S.setOverride('wetness', null); S.setOverride('snowCover', null); G.ctx.clock.timeScale = 1; syncAll(el); }),
      btn(['万家灯火', 'All lights'], () => call(svc.get('roomLights'), 'setAll', 1), { short: true }),
      btn(['灯火如常', 'Auto lights'], () => call(svc.get('roomLights'), 'releaseAll'), { short: true })));
  if (forms.length && has(ror, 'open')) pLife.push(h3('有求必应屋', 'Room of Requirement'), h('div', { class: 'btns' }, forms.map((f) => btn([call(ror, 'info', f)?.zh || (placeZh(f) || placeZh('ror_' + f) || pretty(f)).replace(/^.*· /, ''), call(ror, 'info', f)?.name || pretty(f)], () => { const r = has(ror, 'enter') ? call(ror, 'enter', f) : call(ror, 'open', f); if (r === null || r === false) G.toast(['此刻无法唤起', 'Nothing answers']); })), btn(['关闭', 'Close'], () => call(ror, 'close'))));
  const el = side(['造境', 'Sandbox'], [['world', '天时', 'World', pWorld], ['life', '众生', 'Life', pLife], ['env', '环境', 'Climate', pEnv], ['mods', '机巧', 'Tweaks', [h3('语言', 'Language'), choice([['en', 'English', 'English'], ['zh', '中文', '中文']], getLang, (v) => setTimeout(() => setLang(v)), { cls: 'grid2' }), h3('诸般机巧', 'Module controls'), groups]]], () => ui.setHidden(true));
  let n = G.ctx.engine.controls.size;
  el.refresh = () => { if (n !== G.ctx.engine.controls.size) { n = G.ctx.engine.controls.size; buildControls(); } syncAll(el); };
  el.rebuild = () => { buildEvents(); buildControls(); };
  return el;
}

// ------------------------------------------------------------------ time lapse
export function lapsePanel(G) {
  const L = G.timelapse, W = G.ctx.world;
  const clockEl = h('b'), info = h('span'), bar = h('i');
  const pause = btn(['停', 'Pause'], () => L.pause(), { short: true });
  const el = guard(h('div', { class: 'gp-lapse gp-wood' },
    h('div', { class: 'clock' }, clockEl, info, h('div', { class: 'bar' }, bar)),
    h('div', null,
      h('div', { class: 'btns' }, choice(Object.entries(SCALES).map(([k, s]) => [k, s.zh, s.en]), () => L.scale, (k) => L.setScale(k)), pause),
      slider({ label: ['快慢', 'Pace'], min: 0.25, max: 4, log: true, get: () => L.rate, set: (v) => L.setRate(v), fmt: (v) => v.toFixed(1) + '×' }))));
  el.refresh = () => {
    const p = Math.max(0, L.progress()), sc = SCALES[L.scale];
    const [sz, se] = seasonName(W.seasonName);
    if (sc.year) { clockEl.textContent = tr(sz + '季', se || sz); info.innerHTML = bi(`${W.timeString} · 第${Math.floor(p) + 1}年`, `${W.timeString} · Year ${Math.floor(p) + 1}`); }
    else { const d = WEEKDAYS[W.weekday] || WEEKDAYS[0]; clockEl.textContent = W.timeString; info.innerHTML = L.scale === 'week' ? bi(`${d[0]} · 第${Math.floor(p * 7) + 1}日`, `${d[1]} · Day ${Math.floor(p * 7) + 1}`) : bi(`${d[0]} · ${sz}`, `${d[1]} · ${se || sz}`); }
    bar.style.width = ((p % 1) * 100).toFixed(1) + '%';
    pause.textContent = L.paused ? tr('续', 'Resume') : tr('停', 'Pause');
    syncAll(el);
  };
  el.refresh();
  return el;
}

// ------------------------------------------------------------------ npc card
export function describe(G, v) {
  if (v === null || v === undefined || v === '') return ['', ''];
  const t = textOf(v);
  let [zh, en] = t && typeof t === 'object' ? splitBi(t) : word(t);
  if (typeof v === 'object') {
    if (v.labelZh || v.zh || v.textZh) { zh = v.labelZh || v.zh || v.textZh; en = v.en || v.labelEn || (typeof t === 'string' ? t : ''); }
    const where = placeOf(v);
    if (where) { const w = whereName(G, where); if (!zh) return ['前往' + w[0], w[1] ? 'To ' + w[1] : '']; if (w[0] !== zh && !zh.includes(w[0])) { const we = w[1] || w[0]; if (en && we && !en.toLowerCase().includes(we.toLowerCase())) en += ' · ' + we; else if (!en) en = zh + ' · ' + we; zh += ' · ' + w[0]; } }
  }
  return [zh, en];
}
function whereName(G, id) {
  if (!id || typeof id !== 'string') return ['', ''];
  const r = G.ctx.plan.room(id.split('#')[0]);
  if (r) return roomName(r);
  const z = placeZh(id);
  return z ? [z, pretty(id)] : word(id);
}

export function npcCard(G, n, following) {
  const H = HOUSES[n.house];
  const who = [];
  if (H) who.push(tr(H.zh, H.en));
  if (typeof n.year === 'number' && n.year > 0 && n.year < 10) who.push(tr(zhNum(n.year) + '年级', 'Year ' + n.year));
  const role = one(describe(G, n.role));
  if (role && !(n.role === 'student' && who.length)) who.push(role);
  const title = n.title && !/^year \d+ student$/i.test(n.title) ? n.title : '';
  const name = one(n.nameZh, textOf(n.name)) || tr('无名之人', 'A stranger');
  const goal = h('div'), state = h('div'), say = h('p', { class: 'say', style: 'display:none' });
  const head = h('div', { class: 'crest', html: `${crest(n.house)}<div><h2>${esc(name)}</h2><div class="who">${esc(who.join(' · '))}</div>${title && (!isZh() || /[\u3400-\u9fff]/.test(title)) ? `<div class="en">${bi(title)}</div>` : ''}</div>` });
  const fact = (k, el) => h('div', { class: 'fact' }, h('small', null, k), el);
  let sched = null, list = null, pace = null;
  const el = guard(h('div', { class: 'gp-card gp-paper' + (following ? ' mini' : '') }, head));
  if (!following) {
    el.append(h('button', { class: 'x', tabindex: '-1', onclick: () => G.inspect(null) }, '×'), h('div', { html: flourish() }));
    el.append(fact(tr('此刻', 'NOW'), state), fact(tr('去意', 'GOAL'), goal), say, h3('日程', 'Schedule'));
    list = h('ol', { class: 'gp-scroll' }); el.append(list);
    sched = G.svc.npcs.schedule(n.id);
    if (!sched.length) list.append(h('div', { class: 'note' }, tr('日程不详', 'No schedule known')));
    for (const e of sched) {
      let w = e.where ? whereName(G, e.where) : null;
      if (e.whereZh && (!w || !w[1] || !/[\u3400-\u9fff]/.test(w[0]))) w = [e.whereZh, e.whereEn || ''];
      const what = describe(G, e.what);
      const li = h('li', { html: `<time>${esc(e.time)}</time><span>${bi(what)}${w && w[0] && !what[0].includes(w[0]) ? `<span class="w">${bi(w)}</span>` : ''}</span>` });
      li._e = e; list.append(li);
    }
    el.append(h('footer', null, btn(['跟随', 'Follow'], () => G.follow(n.id), { id: 'follow' }), h('span', { class: 'note', html: '<kbd>Enter</kbd>' })));
  } else {
    pace = btn('×1', () => { G.walker.cyclePace(); el.refresh(); }, { id: 'pace', title: '加快时间 Hurry time' });
    el.append(fact(tr('跟随中', 'FOLLOWING'), goal), say, h('footer', null, btn(['止步', 'Stop'], () => G.follow(null), { id: 'unfollow' }), h('span', { class: 'note', html: '<kbd>E</kbd>' }), pace, h('span', { class: 'note', html: '<kbd>R</kbd>' })));
  }
  let last = '', scrolled = false;
  el.refresh = () => {
    const c = G.svc.npcs.get(n.id); if (!c) return false;
    const g = describe(G, c.goal), s = describe(G, c.state), w = c.room ? whereName(G, c.room) : ['', ''];
    const hr = G.ctx.world.hour, sig = [g[0], s[0], w[0], Math.floor(hr * 4)].join('|');
    if (pace) { const t = `${fmtHour(hr)}  ×${G.walker.follow?.pace || 1}`; if (pace.textContent !== t) pace.textContent = t; }
    if (sig === last) return true; last = sig;
    goal.innerHTML = g[0] ? bi(g) : following && s[0] ? bi(s) : '—';
    state.innerHTML = s[0] ? bi(w[0] ? `${one(s)} · ${one(w)}` : s) : w[0] ? bi(w) : '—';
    if (list) for (const li of list.children) {
      const e = li._e; if (!e || e.start === null) continue;
      const end = e.end ?? 24, now = end > e.start ? hr >= e.start && hr < end : hr >= e.start || hr < end;
      li.className = now ? 'now' : end <= hr && end > e.start ? 'past' : '';
      if (now && !scrolled) { scrolled = true; requestAnimationFrame(() => (list.scrollTop = Math.max(0, li.offsetTop - list.offsetTop - 50))); }
    }
    return true;
  };
  el.say = (t) => { const [zh, en] = Array.isArray(t) ? t : [t, '']; say.innerHTML = tr(`「${bi(zh, en)}」`, `“${bi(zh, en)}”`); say.style.display = ''; };
  el.id_ = n.id;
  el.refresh();
  return el;
}

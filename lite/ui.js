// Bilingual overlay: time, season, weather, viewpoints and spells.
import { WEATHER, SEASONS, TIMES, VIEWS, SPELLS } from './presets.js';
import { createSpells } from './spells.js';
import { paintTextures, corner, flourish, ICONS } from './art.js';

const el = (tag, cls, html, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.append(e); return e; };
const bi = (zh, en) => `<span class="zh">${zh}</span> <span class="en">${en}</span>`;
const SEASON_PHASE = { spring: 0.125, summer: 0.375, autumn: 0.625, winter: 0.875 };
const PACE = [['hold', '静止', 'Hold', 0], ['slow', '缓行', 'Slow', 2400], ['fast', '流转', 'Fast', 240]];

export function createUI(engine, api, cam, { view } = {}) {
  const W = engine.world, I = engine.input, svc = (n) => engine.services.get(n);
  const root = el('div', 'lt passthrough open', null, engine.uiRoot);
  [0, 90, 180, 270].forEach((r, i) => root.style.setProperty('--c' + i, corner(r)));
  try { const T = paintTextures(); root.style.setProperty('--wood', T.wood); root.style.setProperty('--paper', T.paper); } catch (e) { console.warn(e); }

  const syncs = [];
  const sync = () => { for (const f of syncs) f(); };
  const button = (parent, id, zh, en, fn, cls = 'btn') => {
    const b = el('button', cls, bi(zh, en), parent); b.dataset.id = id; b.type = 'button';
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(b); b.blur(); engine.canvas.focus({ preventScroll: true }); sync(); });
    return b;
  };
  const grid = (parent, n) => { const g = el('div', 'grid', null, parent); g.style.setProperty('--n', n); return g; };
  const head = (parent, zh, en, out) => { const h = el('h3', '', bi(zh, en), parent); return out ? el('output', '', '', h) : h; };
  const choice = (parent, group, n, items, get, set) => {
    const g = grid(parent, n);
    const bs = items.map(([id, zh, en]) => [id, button(g, `${group}:${id}`, zh, en, () => set(id))]);
    syncs.push(() => { const v = get(); for (const [id, b] of bs) b.classList.toggle('sel', id === v); });
    return g;
  };
  const slider = (parent, id, cls, min, max, step, get, set) => {
    const s = el('input', cls, null, parent); s.type = 'range'; s.min = min; s.max = max; s.step = step; s.dataset.id = id;
    let drag = false;
    s.addEventListener('pointerdown', () => (drag = true));
    addEventListener('pointerup', () => { if (drag) { drag = false; s.blur(); engine.canvas.focus({ preventScroll: true }); } });
    s.addEventListener('input', () => { set(+s.value); paint(); sync(); });
    const paint = () => s.style.setProperty('--p', ((s.value - min) / (max - min)) * 100 + '%');
    syncs.push(() => { if (!drag) { s.value = get(); paint(); } });
    return s;
  };

  // ---------------------------------------------------------------- toasts
  const toastEl = el('div', 'lt-toast', '', root); let toastT = 0;
  const toast = (zh, en, small = false, ms = 2600) => {
    if (small) return showTip(zh, en, ms);
    toastEl.innerHTML = `<div class="zh">${zh}</div><span class="en">${en}</span>${flourish}`;
    toastEl.classList.toggle('small', small); toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), ms);
  };

  // ---------------------------------------------------------------- world actions
  const refresh = () => { W.update(0, engine.clock.time); engine.renderer.refreshEnvironment(); };
  const unfreeze = () => { if (engine.clock.frozen) engine.clock.freeze(false); };
  let tween = null;
  const setTime = (h, glide) => {
    h = ((h % 24) + 24) % 24;
    if (!glide || engine.clock.frozen) { tween = null; W.setTime(h); refresh(); return; }
    let d = h - W.hour; if (d > 12) d -= 24; if (d < -12) d += 24;
    tween = { from: W.hour, d, t: 0, dur: Math.min(2.2, 0.6 + Math.abs(d) * 0.2) };
  };
  const setSeason = (s) => { W.setSeason(s); refresh(); };
  const setWeather = (w, t = 3) => { unfreeze(); W.setWeather(w, t); engine.renderer.refreshEnvironment(); };
  let sun = W.sunTimes(), sunAt = W.season;
  const sunTimes = () => { if (Math.abs(sunAt - W.season) > 0.005) { sun = W.sunTimes(); sunAt = W.season; } return sun; };
  const hourOf = ([, , , k, v]) => (k === 'h' ? v : (k === 'r' ? sunTimes().rise : sunTimes().set) + v);

  // ---------------------------------------------------------------- viewpoints
  addShoreView(engine);
  const groups = VIEWS.map(([zh, en, list]) => [zh, en, list.map(([id, vz, ve, ...alt]) => { const f = [id, ...alt].find((k) => engine.viewpoints.has(k)); return f && [f, vz, ve]; }).filter(Boolean)]).filter((g) => g[2].length);
  const views = groups.flatMap((g) => g[2]);
  let current = view;
  const goView = (id) => {
    const v = views.find((q) => q[0] === id); if (!v) return;
    current = id; engine.gotoView(id); cam.adapt(); cam.moved = 0;
    toast(v[1], v[2]);
  };

  // ---------------------------------------------------------------- chip & panel
  const chip = el('div', 'lt-chip', null, root);
  const chipBtn = el('button', '', '', chip); chipBtn.dataset.id = 'open';
  chipBtn.addEventListener('click', () => { setOpen(true); engine.canvas.focus({ preventScroll: true }); });
  const helpBtn = el('button', '', `${bi('操作', 'Controls')}<kbd>?</kbd>`, chip); helpBtn.dataset.id = 'help';
  helpBtn.addEventListener('click', () => { setHelp(); engine.canvas.focus({ preventScroll: true }); });

  const panel = el('aside', 'lt-panel wood framed', null, root);
  const x = el('button', 'x', '×', panel); x.dataset.id = 'close'; x.title = '收起 Hide (Tab)';
  x.addEventListener('click', () => { setOpen(false); engine.canvas.focus({ preventScroll: true }); });
  const header = el('header', '', `<h2>霍格沃茨<span class="en">Hogwarts</span></h2>${flourish}`, panel);
  const tabs = el('nav', 'lt-tabs', null, header), body = el('div', 'lt-body', null, panel);
  const panes = {}; let tab = 'sky';
  for (const [id, zh, en] of [['sky', '天时', 'Sky'], ['views', '胜景', 'Views'], ['more', '余兴', 'More']]) {
    panes[id] = el('section', 'lt-pane', null, body);
    const b = button(tabs, 'tab:' + id, zh, en, () => { tab = id; body.scrollTop = 0; }, '');
    syncs.push(() => { b.classList.toggle('sel', tab === id); panes[id].classList.toggle('sel', tab === id); });
  }
  const setOpen = (on = !root.classList.contains('open')) => { root.classList.toggle('open', on); sync(); };
  const setHelp = (on = !root.classList.contains('helping')) => root.classList.toggle('helping', on);
  const setHidden = (on = !root.classList.contains('off')) => root.classList.toggle('off', on);

  // sky
  {
    const P = panes.sky;
    const clock = head(P, '时辰', 'Time of day', true);
    const day = slider(P, 'time', 'day', 0, 24, 0.05, () => W.hour, (v) => setTime(Math.min(v, 23.99)));
    syncs.push(() => {
      clock.textContent = W.timeString; const s = sunTimes(), pc = (h) => ((h / 24) * 100).toFixed(1) + '%';
      day.style.setProperty('--a', pc(s.rise - 1.2)); day.style.setProperty('--r', pc(s.rise)); day.style.setProperty('--s', pc(s.set)); day.style.setProperty('--b', pc(s.set + 1.2));
    });
    const g = grid(P, 5);
    for (const t of TIMES) button(g, 'time:' + t[0], t[1], t[2], () => setTime(hourOf(t), true));
    let pace = 'slow'; if (!engine.params.has('daylength') && !engine.capture) W.dayLength = 2400;
    choice(P, 'pace', 3, PACE, () => pace, (id) => { pace = id; W.dayLength = PACE.find((p) => p[0] === id)[3]; if (W.dayLength) unfreeze(); });

    head(P, '四时', 'Season');
    choice(P, 'season', 4, Object.entries(SEASONS).map(([k, v]) => [k, ...v]), () => W.seasonName, (s) => setSeason(SEASON_PHASE[s]));
    const yr = slider(P, 'season', 'year', 0, 0.999, 0.005, () => W.season, (v) => setSeason(v));
    yr.style.margin = '10px 0 0';

    head(P, '天象', 'Weather');
    choice(P, 'weather', 4, Object.entries(WEATHER).filter(([k]) => W.presets[k]).map(([k, v]) => [k, ...v]), () => W.weatherName, (w) => setWeather(w));
  }
  // views
  for (const [zh, en, list] of groups) { head(panes.views, zh, en); choice(panes.views, 'view', 3, list, () => current, goView); }

  // ---------------------------------------------------------------- spells
  const spells = createSpells(engine);
  const tip = el('div', 'lt-tip', '', root); let tipT = 0;
  const showTip = (zh, en, ms = 0) => { tip.innerHTML = bi(zh, en); tip.classList.add('on'); clearTimeout(tipT); if (ms) tipT = setTimeout(() => tip.classList.remove('on'), ms); hint.classList.add('gone'); };
  const hideTip = () => tip.classList.remove('on');
  const hint = el('div', 'lt-hint', [['WASD', '飞行', 'Fly'], ['拖动', '环顾', 'Drag to look'], ['Q E', '升降', 'Down / up'], ['Shift', '加速', 'Faster'], ['H', '隐藏界面', 'Hide UI'], ['?', '帮助', 'Help']]
    .map(([k, zh, en]) => `<span class="k"><kbd>${k}</kbd>${zh}<span class="en">${en}</span></span>`).join(''), root);
  setTimeout(() => hint.classList.add('gone'), 14000);

  const list = spells ? SPELLS.filter((s) => spells.has(s[0])) : [];
  if (spells) {
    const bar = el('div', 'lt-bar wood', null, root);
    const bs = list.map(([id, zh, en, dz, de], i) => {
      const b = el('button', 'spell', `<span class="k">${i + 1}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${ICONS[id] || ICONS.lumina}</svg>${bi(zh, en)}`, bar);
      b.dataset.id = 'spell:' + id; b.type = 'button';
      b.addEventListener('click', () => { hideTip(); spells.cast(id); b.blur(); engine.canvas.focus({ preventScroll: true }); sync(); });
      b.addEventListener('mouseenter', () => showTip(dz, de, 3500)); b.addEventListener('mouseleave', hideTip);
      return [id, b];
    });
    const c = el('button', 'spell minor', `<span class="k">X</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round">${ICONS.clear}</svg>${bi('消散', 'Clear')}`, bar);
    c.dataset.id = 'spell:clear'; c.type = 'button';
    c.addEventListener('click', () => { hideTip(); unfreeze(); spells.clear(); c.blur(); engine.canvas.focus({ preventScroll: true }); sync(); });
    c.addEventListener('mouseenter', () => showTip('解除所有魔法', 'Dismiss all magic', 3000)); c.addEventListener('mouseleave', hideTip);
    syncs.push(() => { for (const [id, b] of bs) { b.classList.toggle('sel', spells.selected === id); b.classList.toggle('live', spells.active(id)); } });
    spells.onCast = (id, h) => {
      const b = bs.find((q) => q[0] === id)?.[1];
      if (b) { b.classList.remove('cast'); void b.offsetWidth; b.classList.add('cast'); }
      if (id === 'tempestas' && h?.weather && WEATHER[h.weather]) setTimeout(() => toast(...WEATHER[h.weather], true), 1300);
      if (id === 'runes' && !spells.runeHint) { spells.runeHint = true; showTip('按住左键在空中书写，右键拖动环顾', 'Left-drag to write in the air, right-drag to look', 5000); }
      sync();
    };
  }

  // more
  {
    const P = panes.more, atmo = svc('atmosphere'), castle = svc('castle'), boats = svc('boats'), grounds = svc('grounds'), rl = svc('roomLights');
    head(P, '奇景', 'Spectacles');
    const g = grid(P, 3);
    button(g, 'fx:lightning', '闪电', 'Lightning', () => { unfreeze(); try { if (atmo?.strike) atmo.strike({}); else W.strike(); } catch { W.strike(); } });
    if (atmo?.meteor) button(g, 'fx:meteor', '流星雨', 'Meteors', () => { unfreeze(); if (W.night < 0.6) { setTime(22.5); setWeather('starry', 0); } atmo.meteor({ count: 10 }); });
    if (boats?.fleet) button(g, 'fx:fleet', '灯船', 'Lantern boats', () => { unfreeze(); boats.fleet(8, 'boat_crossing', { lantern: true, startAt: 0.35 }); toast('灯船启航', 'The lantern boats set out', true); });
    if (castle?.ringBell) button(g, 'fx:bell', '钟声', 'Bells', () => { unfreeze(); castle.ringBell(8); });
    if (grounds?.callTrain) button(g, 'fx:train', '列车', 'Call train', () => { unfreeze(); grounds.callTrain(); toast('列车将至', 'The train is on its way', true); });
    if (rl?.setAll) {
      let lit = false;
      const b = button(g, 'fx:lights', '万窗齐明', 'All windows', () => { lit = !lit; if (lit) rl.setAll(1); else rl.releaseAll(); });
      syncs.push(() => b.classList.toggle('sel', lit));
    }
    head(P, '时光', 'Moments');
    const g2 = grid(P, 3);
    const fz = button(g2, 'act:freeze', '凝时', 'Freeze', () => engine.clock.toggle());
    syncs.push(() => fz.classList.toggle('sel', engine.clock.frozen));
    button(g2, 'act:shot', '留影', 'Snapshot', () => snapshot());
    button(g2, 'act:hide', '隐去界面', 'Hide UI', () => setHidden(true));
    if (spells) {
      head(P, '魔杖', 'Wand');
      choice(P, 'wand', 3, [['auto', '施咒时', 'Casting'], ['on', '常显', 'Always'], ['off', '隐藏', 'Hidden']], () => spells.wandMode, (m) => spells.setWand(m));
    }
    if (atmo?.setQuality) {
      head(P, '画质', 'Quality');
      choice(P, 'quality', 4, [['low', '低', 'Low'], ['medium', '中', 'Medium'], ['high', '高', 'High'], ['ultra', '极高', 'Ultra']], () => atmo.quality, (q) => atmo.setQuality(q));
    }
    const so = head(P, '分辨率', 'Resolution', true);
    const base = engine.renderer.settings.renderScale || 1;
    slider(P, 'scale', '', 0.5, 1, 0.05, () => (engine.renderer.settings.renderScale || 1) / base, (v) => { engine.params.delete('scale'); engine.renderer.settings.renderScale = base * v; engine._resize(); });
    syncs.push(() => (so.textContent = Math.round(((engine.renderer.settings.renderScale || 1) / base) * 100) + '%'));
    const g3 = grid(P, 2);
    const st = button(g3, 'act:stats', '帧率', 'Frame rate', () => stats.classList.toggle('on'));
    syncs.push(() => st.classList.toggle('sel', stats.classList.contains('on')));
    button(g3, 'act:help', '操作说明', 'Controls', () => setHelp(true));
  }

  el('div', 'lt-frozen', bi('时光凝滞', 'Time stands still'), root);
  const stats = el('div', 'lt-stats' + (engine.params.has('stats') ? ' on' : ''), '', root);

  // help
  const help = el('div', 'lt-help', `<h2>操作<span class="en"> Controls</span></h2>${flourish}<dl>${[
    ['W|A|S|D', '前后左右飞行', 'Fly'], ['E|Q', '上升 / 下降', 'Up / down'], ['拖动 Drag', '环顾四周', 'Look around'], ['←|↑|→|↓', '转动视角', 'Turn'],
    ['Shift', '加速', 'Faster'], ['`', '缓行', 'Slower'], ['滚轮 Wheel', '调节速度', 'Adjust speed'],
    ['1 – 8', '施放咒语', 'Cast a spell'], ['左键 Click', '向所指处施咒', 'Cast at the cursor'], ['右键 Right-click', '收回咒语', 'Counter-cast'], ['X', '解除所有魔法', 'Dismiss magic'],
    ['V', '下一处景致', 'Next view'], ['T', '时辰推进', 'Advance time'], ['N', '变换天气', 'Next weather'], ['J', '轮转季节', 'Next season'],
    ['Space', '凝滞时光', 'Freeze time'], ['P', '保存留影', 'Save a snapshot'], ['Tab', '开合面板', 'Toggle panel'], ['H', '隐藏界面', 'Hide interface'], ['F3', '帧率', 'Frame rate'],
  ].map(([k, zh, en]) => `<div><dt>${k.split('|').map((q) => `<kbd>${q}</kbd>`).join('')}</dt><dd>${bi(zh, en)}</dd></div>`).join('')}</dl>`, root);
  const hx = el('button', 'x', '×', help); hx.dataset.id = 'help:close'; hx.addEventListener('click', () => setHelp(false));

  async function snapshot() {
    const blob = await api.captureBlob({ format: 'png' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `hogwarts-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    toast('留影已存', 'Snapshot saved', true, 1600);
  }

  // ---------------------------------------------------------------- keys
  for (const a of I.listActions()) if (a.owner === 'water-magic' || a.owner === 'water') I.unbind(a.name);
  const bind = (name, code, fn) => I.bind('lite_' + name, code, (e) => { fn(e); sync(); }, name, 'lite');
  list.forEach(([id], i) => bind('spell' + i, 'Digit' + (i + 1), () => spells.cast(id)));
  if (spells) bind('clear', 'KeyX', () => { unfreeze(); spells.clear(); });
  bind('freeze', 'Space', () => engine.clock.toggle());
  bind('panel', 'Tab', () => { if (root.classList.contains('off')) { setHidden(false); setOpen(true); } else setOpen(); });
  bind('hide', 'KeyH', () => setHidden());
  bind('help', 'Slash', () => { setHidden(false); setHelp(); });
  bind('help2', 'F1', () => { setHidden(false); setHelp(); });
  bind('esc', 'Escape', () => { if (root.classList.contains('off')) setHidden(false); else if (root.classList.contains('helping')) setHelp(false); else setOpen(false); });
  bind('shot', 'KeyP', () => snapshot());
  bind('stats', 'F3', () => stats.classList.toggle('on'));
  bind('view', 'KeyV', (e) => { const i = views.findIndex((v) => v[0] === current); goView(views[(i + (e.shiftKey ? -1 : 1) + views.length) % views.length][0]); });
  bind('time', 'KeyT', (e) => setTime((tween ? tween.from + tween.d : W.hour) + (e.shiftKey ? -2 : 2), true));
  const cycle = (keys, cur, e) => keys[(keys.indexOf(cur) + (e.shiftKey ? -1 : 1) + keys.length) % keys.length];
  bind('weather', 'KeyN', (e) => { const w = cycle(Object.keys(WEATHER).filter((k) => W.presets[k]), W.weatherName, e); setWeather(w); toast(...WEATHER[w], true, 1800); });
  bind('season', 'KeyJ', (e) => { const s = cycle(Object.keys(SEASONS), W.seasonName, e); setSeason(s); toast(SEASONS[s][0], SEASONS[s][1], true, 1800); });
  cam.onSpeed = (s) => showTip(`飞行速度 ${s < 10 ? s.toFixed(1) : Math.round(s)} 米/秒`, 'Flight speed', 1200);

  // ---------------------------------------------------------------- per frame
  let chipKey = '';
  syncs.push(() => {
    root.classList.toggle('frozen', engine.clock.frozen);
    const w = WEATHER[W.weatherName] || [W.weatherName, ''], s = SEASONS[W.seasonName], k = W.timeString + w[0] + s[0];
    if (k !== chipKey) { chipKey = k; chipBtn.innerHTML = `<i class="gem"></i><span class="clock">${W.timeString}</span><span class="sep">·</span><span>${s[0]}</span><span class="sep">·</span><span>${w[0]} <span class="en">${w[1]}</span></span><kbd>Tab</kbd>`; }
  });
  let acc = 0;
  engine.systems.push({ owner: 'lite', realTime: true, fn: (dt) => {
    if (tween) {
      tween.t = Math.min(1, tween.t + dt / tween.dur); const u = tween.t * tween.t * (3 - 2 * tween.t);
      W.setTime(tween.from + tween.d * u); engine.renderer.refreshEnvironment();
      if (tween.t >= 1) tween = null;
    }
    if ((acc += dt) < 0.25) return; acc = 0;
    if (current && cam.moved > 25) current = null;
    sync();
    if (stats.classList.contains('on')) {
      const f = engine.perf.frames.slice(-60), avg = f.reduce((a, b) => a + b, 0) / (f.length || 1), g = engine.gpu.timer;
      stats.textContent = `${avg ? (1 / avg).toFixed(0) : '-'} fps  ${(avg * 1000).toFixed(1)} ms\n${g?.enabled ? `GPU ${g.total.toFixed(1)} ms  ` : ''}CPU ${engine.perf.cpu.toFixed(1)} ms\n${engine.renderer.width}×${engine.renderer.height}`;
    }
  } });
  sync();
  engine.canvas.focus({ preventScroll: true });
  toast('霍格沃茨', 'Hogwarts', false, 3200);

  return { spells, views: views.map((v) => v[0]), get view() { return current; }, goView, setTime, setWeather, setSeason, setOpen, setHelp, setHidden, root };
}

/** A low vantage on the western shore looking across the water at the castle, good for spellcasting. */
function addShoreView(engine) {
  const T = engine.terrain;
  for (const x of [-300, -320, -280, -340, -360]) {
    let z = 400; while (z > -200 && T.heightFast(x, z) < 0.8) z -= 1;
    const h = T.heightFast(x, z - 4);
    if (z <= -200 || h > 6) continue;
    engine.registerViewpoint('lite_shore', { position: [x, h + 2.4, z - 4], target: [-20, 62, 50], fov: 62 });
    return;
  }
}

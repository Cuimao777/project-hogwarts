// F3 developer panel. Every number comes from engine.getStats(); missing values read 'n/a'.
import { h } from './dom.js';
import { esc, call, toArray } from '../util.js';

const NA = 'n/a';
const ok = (v) => v !== undefined && v !== null && v !== '' && !(typeof v === 'number' && !isFinite(v));
const num = (v, d = 0, unit = '') => (!ok(v) ? NA : typeof v === 'number' ? v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) + unit : String(v));
const big = (v) => (!ok(v) ? NA : v >= 1e6 ? (v / 1e6).toFixed(2) + ' M' : v >= 1e4 ? (v / 1e3).toFixed(1) + ' k' : String(v));

const MAIN_VIEWS = [['none', '正常 Lit'], ['wireframe', '线框 Wire'], ['normals', '法线 Normals'], ['depth', '深度 Depth'], ['material', '材质 Material'], ['shadows', '阴影 Shadows'], ['lod', 'LOD']];
const SHOTS = [[0, 0, '当前 Native'], [1920, 1080, '1080p'], [2560, 1440, '1440p'], [3840, 2160, '4K'], [7680, 4320, '8K']];

export function debugPanel(G, ui) {
  const { ctx } = G, E = ctx.engine, R = ctx.renderer;
  const fps = h('b'), graph = h('canvas', { width: 480, height: 76 });
  const kv = h('div', { class: 'kv' }), extra = h('div', { class: 'kv' });
  const gpu = h('div', { class: 'bars' }), cpu = h('div', { class: 'bars' }), vram = h('div', { class: 'bars' });
  const tools = h('div'), errs = h('div', { class: 'err' }), errHead = h('h4'), status = h('div', { style: 'opacity:.7;min-height:1em;word-break:break-all' });
  const cells = new Map();
  const put = (box, k, label, v, wide) => {
    let c = cells.get(k);
    if (!c) { c = h('em'); box.append(h('div', { class: wide ? 'wide' : '', 'data-stat': k }, h('span', null, label), c)); cells.set(k, c); }
    const s = ok(v) ? String(v) : NA;
    if (c.textContent !== s) { c.textContent = s; c.className = s === NA ? 'na' : ''; }
  };

  const B = (label, fn, id) => { const b = h('button', { class: 'b', tabindex: '-1', 'data-id': id }, label); b.onclick = () => { fn(b); syncTools(); }; return b; };
  const syncs = [];
  const syncTools = () => syncs.forEach((f) => f());

  // ---- NPC paths: prefer the NPC team's own layer, else draw from npcs.query() ----
  const ownLayer = () => ctx.debug.list().map((l) => l.name).find((n) => n !== 'gameplay.npcPaths' && /npc|agent|crowd|character/i.test(n) && /path|route|nav/i.test(n));
  let pathLayer = null, pathCache = [], pathT = 0;
  const ensurePaths = () => (pathLayer ||= ctx.debug.layer('gameplay.npcPaths', (L) => {
    const now = performance.now();
    if (now - pathT > 400) {
      pathT = now; pathCache = [];
      for (const n of G.svc.npcs.query(ctx.camera.position, 160).slice(0, 250)) { const p = G.svc.npcs.path(n); if (p) pathCache.push({ n, p }); }
    }
    for (const { n, p } of pathCache) {
      const hue = { gryffindor: [1, 0.3, 0.2], slytherin: [0.2, 1, 0.4], ravenclaw: [0.3, 0.5, 1], hufflepuff: [1, 0.85, 0.2] }[n.house] || [0.9, 0.9, 0.9];
      let i0 = 0, bd = Infinity; p.forEach((q, i) => { const d = Math.hypot(q[0] - n.position[0], q[1] - n.position[1], q[2] - n.position[2]); if (d < bd) { bd = d; i0 = i; } });
      const idx = typeof n.raw.pathIndex === 'number' ? n.raw.pathIndex : Math.min(p.length - 1, i0 + (i0 < p.length - 1 ? 1 : 0));
      L.path([n.position, ...p.slice(idx)].map((q) => [q[0], q[1] + 0.25, q[2]]), hue);
    }
  }, { onTop: true, dynamic: true }));

  function buildTools() {
    tools.textContent = ''; syncs.length = 0;
    const modes = Object.keys(R.debugModes || {});
    const cur = () => R.debugName || 'none';
    const row1 = h('div', { class: 'bt' });
    for (const [m, l] of MAIN_VIEWS) {
      const b = B(l, () => R.setDebugMode(cur() === m ? 'none' : m), 'view-' + m);
      b.disabled = !modes.includes(m);
      syncs.push(() => b.classList.toggle('sel', cur() === m)); row1.append(b);
    }
    const others = modes.filter((m) => !MAIN_VIEWS.some((v) => v[0] === m));
    if (others.length) {
      const s = h('select', { tabindex: '-1' }, h('option', { value: '' }, '更多 more…'), others.map((m) => h('option', { value: m }, m)));
      s.onchange = () => { R.setDebugMode(s.value || 'none'); s.blur(); syncTools(); };
      syncs.push(() => (s.value = others.includes(cur()) ? cur() : '')); row1.append(s);
    }
    const row2 = h('div', { class: 'bt' });
    const layerBtn = (name, label, id) => {
      const b = B(label, () => ctx.debug.toggle(name), id);
      b.disabled = !ctx.debug.layers.has(name);
      syncs.push(() => b.classList.toggle('sel', !!ctx.debug.layers.get(name)?.enabled)); return b;
    };
    const pl = ownLayer();
    if (pl) row2.append(layerBtn(pl, 'NPC 路径 Paths', 'npc-paths'));
    else {
      const b = B('NPC 路径 Paths' + (G.svc.npcs.available ? '' : ' (n/a)'), () => { const L = ensurePaths(); pathT = 0; ctx.debug.toggle(L.name); }, 'npc-paths');
      b.disabled = !G.svc.npcs.available; syncs.push(() => b.classList.toggle('sel', !!pathLayer?.enabled)); row2.append(b);
    }
    row2.append(layerBtn('colliders', '碰撞体 Colliders', 'colliders'));
    const fc = B('自由摄像机 Free cam', () => G.setMode('free'), 'freecam');
    syncs.push(() => fc.classList.toggle('sel', G.mode === 'fly' && G.submode === 'free')); row2.append(fc);
    const fz = B('冻结 Freeze', () => ctx.clock.toggle(), 'freeze');
    syncs.push(() => fz.classList.toggle('sel', ctx.clock.frozen)); row2.append(fz);
    row2.append(B('单帧 Step', () => { ctx.clock.freeze(true); ctx.clock.step(1); }, 'step'), B('×10', () => { ctx.clock.freeze(true); ctx.clock.step(10); }, 'step10'));
    const row3 = h('div', { class: 'bt' }, h('span', { class: 'lbl' }, '图层'));
    for (const l of ctx.debug.list()) if (l.name !== 'colliders' && l.name !== pl && !l.name.startsWith('gameplay.')) row3.append(layerBtn(l.name, l.name, 'layer-' + l.name));
    const top = B('透视 x-ray', () => (ctx.debug.overlay = !ctx.debug.overlay), 'xray'); syncs.push(() => top.classList.toggle('sel', !!ctx.debug.overlay)); row3.append(top);
    const row4 = h('div', { class: 'bt' }, h('span', { class: 'lbl' }, '截图'));
    const maxDim = ctx.device?.limits?.maxTextureDimension2D || 8192;
    for (const [w, hh, l] of SHOTS) {
      const b = B(l, async () => { status.textContent = 'Rendering…'; const r = await G.screenshot(w || undefined, hh || undefined); status.textContent = r ? 'Saved ' + r : 'Screenshot failed'; }, 'shot-' + (w || 'native'));
      b.disabled = w > maxDim; row4.append(b);
    }
    row4.append(B('复制机位 Copy cam', () => { const c = ctx.camera, f = (a) => a.map((v) => v.toFixed(1)).join(','); const t = c.position.map((v, i) => v + c.forward[i] * 50); const s = `--cam ${f(c.position)} --look ${f(t)} --fov ${c.fov.toFixed(0)}`; status.textContent = s; navigator.clipboard?.writeText(s).catch(() => {}); }, 'copycam'));
    tools.append(row1, row2, row3, row4, status);
    syncTools();
  }
  buildTools();

  const el = h('div', { class: 'gp-debug' },
    h('header', null, fps, graph, B('×', () => ui.toggle('debug', false), 'close')),
    h('div', { class: 'body' }, h('h4', null, '性能 PERFORMANCE'), kv, h('h4', null, '调试 DEBUG'), tools,
      h('div', { class: 'cols' }, h('div', null, h('h4', null, 'GPU 各通道 ms'), gpu), h('div', null, h('h4', null, 'CPU 各模块 ms'), cpu, h('h4', null, 'VRAM 估算 MB'), vram)),
      h('h4', null, '其他 OTHER'), extra, errHead, errs));
  el.addEventListener('mousedown', (e) => e.stopPropagation());
  el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

  const bars = (box, entries, d = 2, limit = 40) => {
    if (!entries.length) { box.innerHTML = `<span style="opacity:.4">${NA}</span>`; return; }
    const max = Math.max(1e-6, ...entries.map((e) => (typeof e[1] === 'number' ? e[1] : 0)));
    box.innerHTML = entries.slice(0, limit).map(([k, v]) => typeof v === 'number'
      ? `<div><i style="width:${((v / max) * 100).toFixed(1)}%"></i><span>${esc(k)}</span><em>${v.toFixed(d)}</em></div>`
      : `<div class="bad"><span>${esc(k)}</span><em>${esc(v)}</em></div>`).join('');
  };
  const desc = (o) => Object.entries(o || {}).sort((a, b) => (typeof b[1] === 'number' ? b[1] : 1e9) - (typeof a[1] === 'number' ? a[1] : 1e9));

  function drawGraph() {
    const g = graph.getContext('2d'), f = E.perf?.frames || [], w = graph.width, hh = graph.height;
    g.clearRect(0, 0, w, hh);
    const N = 160, top = 50;
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, hh - (16.67 / top) * hh, w, 1);
    for (let i = 0; i < N; i++) {
      const v = f[f.length - N + i]; if (v === undefined) continue;
      const ms = v * 1000, y = Math.min(hh, (ms / top) * hh);
      g.fillStyle = ms > 33.4 ? '#d9695a' : ms > 18 ? '#d9b25a' : '#8fae7a';
      g.fillRect((i * w) / N, hh - y, w / N - 0.5, y);
    }
  }

  el.refresh = () => {
    let s;
    try { s = E.getStats(); } catch { s = {}; }
    const C = s.custom || {};
    // engine.getStats() defaults these to 0; only trust them when a provider registered the key.
    const prov = (k, alt) => (C[k] !== undefined ? C[k] : alt !== undefined && alt !== null ? alt : undefined);
    fps.innerHTML = `${ok(s.fps) ? s.fps.toFixed(0) : NA}<small>FPS</small>`;
    drawGraph();
    put(kv, 'fps', 'FPS 帧率', num(s.fps, 1));
    put(kv, 'avgFps', '平均帧率 Avg', num(s.avgFps, 1));
    put(kv, 'low1Fps', '1% Low FPS', num(s.low1Fps, 1));
    put(kv, 'gpuMs', 'GPU 帧时间', num(s.gpuMs, 2, ' ms'));
    put(kv, 'cpuMs', 'CPU 帧时间', num(s.cpuMs, 2, ' ms'));
    put(kv, 'drawCalls', 'Draw Calls', num(s.drawCalls));
    put(kv, 'triangles', '三角形 Triangles', big(s.triangles));
    put(kv, 'pipelines', '着色管线 Pipelines', num(s.pipelines));
    put(kv, 'resolution', '渲染分辨率', s.resolution ? `${s.resolution[0]}×${s.resolution[1]}` : NA);
    put(kv, 'vramMB', '显存估算 VRAM', num(s.vramMB, 0, ' MB'));
    put(kv, 'buildings', '已加载建筑', C.buildings === undefined && C.groundsBuildings === undefined ? NA : s.groundsBuildings ? `${num(s.buildings)} (${s.castleBuildings}+${s.groundsBuildings})` : num(s.buildings ?? prov('buildings')));
    put(kv, 'npcs', 'NPC 数量', num(prov('npcs', G.svc.npcs.count())) + (ok(C.npcsNear) ? ` (${num(C.npcsNear)} near)` : ''));
    put(kv, 'animals', '动物数量', num(prov('animals', call(G.svc.get('creatures'), 'count'))));
    put(kv, 'particles', '粒子数量', num(s.particles));
    put(kv, 'lights', '动态光源', ok(s.lights) ? `${num(s.lights)}${ok(s.lightsTotal) ? ' / ' + num(s.lightsTotal) : ''}` : NA);
    put(kv, 'weather', '天气 Weather', s.weather);
    put(kv, 'time', '世界时间', ok(s.time) ? `${s.time}  d${s.day ?? '?'}${s.frozen ? ' ❚❚' : ''}` : NA);
    put(kv, 'season', '季节 Season', ok(s.season) ? `${s.season} (${s.seasonPhase ?? '?'})` : NA);
    put(kv, 'position', '世界坐标 XYZ', s.position ? s.position.map((v) => v.toFixed(2)).join(', ') : NA, true);
    put(kv, 'room', '所在 Room / 模式', `${s.room || 'outdoors'}  ·  ${G.mode || 'inactive'}${G.submode ? '/' + G.submode : ''}${G.mode === 'explore' ? '/' + G.player.state : ''}`, true);

    bars(gpu, desc(s.gpuPasses), 2, 200);
    bars(cpu, desc(s.modules), 2, 100);
    bars(vram, desc(s.vramByOwner), 0, 16);

    put(extra, 'gpu', 'GPU', s.gpu && s.gpu.trim(), true);
    put(extra, 'shadowTriangles', 'Shadow tris', big(s.shadowTriangles));
    put(extra, 'secondaryTriangles', 'Secondary tris', big(s.secondaryTriangles));
    put(extra, 'instances', 'Instances vis/all', ok(s.instances) ? `${big(s.visibleInstances)} / ${big(s.instances)}` : NA);
    put(extra, 'batches', 'Batches', num(s.batches));
    put(extra, 'hitches', 'Hitches >50ms', num(s.hitches));
    put(extra, 'boot', 'Load time', E.boot?.totalMs ? num(E.boot.totalMs / 1000, 1, ' s') : NA);
    put(extra, 'wetness', 'Wetness / snow', ok(s.wetness) ? `${s.wetness} / ${s.snow}` : NA);
    put(extra, 'simTime', 'Sim time', num(s.simTime, 1, ' s'));
    put(extra, 'colliders', 'Colliders', num(ctx.collision?.world?.colliders?.size));
    put(extra, 'interact', 'Interactables', num(ctx.interact?.registry?.items?.size));
    const mem = performance.memory; put(extra, 'heap', 'JS heap', mem ? num(mem.usedJSHeapSize / 1048576, 0, ' MB') : NA);
    put(extra, 'surface', 'Surface', G.mode === 'explore' ? G.walker.surface : NA);
    for (const [k, v] of Object.entries(C)) if (!['buildings', 'npcs', 'animals'].includes(k)) put(extra, 'c.' + k, k, typeof v === 'number' ? num(v, Number.isInteger(v) ? 0 : 2) : typeof v === 'object' ? JSON.stringify(v) : v);

    const er = toArray(window.hogwarts?.getErrors?.());
    errHead.style.display = errs.style.display = er.length ? '' : 'none';
    if (er.length) { errHead.textContent = `错误 ERRORS (${er.length})`; const t = er.slice(-6).map((e) => `[${e.source}] ×${e.count} ${String(e.message).split('\n')[0]}`).join('\n'); if (errs.textContent !== t) errs.textContent = t; }
    syncTools();
  };
  return el;
}

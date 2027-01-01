// First script on the page: checks for WebGPU, inflates the bundled code and starts it.
(function () {
  'use strict';
  var R = window.__lite;
  var esc = function (s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); };
  var TEXT = {
    gpu: ['无法启用 WebGPU', 'WebGPU is not available',
      '霍格沃茨需要支持 WebGPU 的浏览器。请使用最新版的 <b>Chrome</b> 或 <b>Edge</b> 打开此文件，并在浏览器设置中开启“使用图形加速”。',
      'Hogwarts needs a browser with WebGPU. Open this file in an up-to-date <b>Chrome</b> or <b>Edge</b> and turn on graphics acceleration in the browser settings. <code>chrome://gpu</code> shows the current status.'],
    old: ['浏览器版本过旧', 'This browser is too old',
      '请使用最新版的 <b>Chrome</b> 或 <b>Edge</b> 打开此文件。', 'Please open this file in an up-to-date <b>Chrome</b> or <b>Edge</b>.'],
    lost: ['图形设备已断开', 'The graphics device was lost',
      '显卡驱动重置或显存不足。请刷新页面重试，或在地址后加上 <code>?rq=low</code> 以较低画质运行。',
      'The GPU driver reset or ran out of memory. Reload the page, or add <code>?rq=low</code> to the address for lighter settings.'],
    boot: ['城堡未能苏醒', 'Hogwarts could not start',
      '加载时出现了问题。请刷新页面重试，并确认使用的是最新版 Chrome 或 Edge。',
      'Something went wrong while loading. Reload the page and make sure you are using an up-to-date Chrome or Edge.'],
  };
  R.fail = function (kind, detail) {
    var t = TEXT[kind] || TEXT.boot, f = document.getElementById('fatal');
    f.innerHTML = '<div class="card" role="alert"><div class="crest">HOGWARTS</div><h2>' + t[0] + '</h2><h3>' + t[1] + '</h3><p>' + t[2] + '</p><p class="en">' + t[3] + '</p>' +
      (detail ? '<div class="detail">' + esc(detail) + '</div>' : '') + '</div>';
    f.className = 'on';
    var b = document.getElementById('boot'); if (b) b.style.display = 'none';
    window.__hogwartsFatal = window.__hogwartsFatal || (t[1] + (detail ? ': ' + detail : ''));
    if (!window.hogwarts) window.hogwarts = { status: 'error', fatal: window.__hogwartsFatal, ready: Promise.resolve() };
  };

  function run(code) {
    var s = document.createElement('script'); s.textContent = code;
    var err = null, h = function (e) { err = e.error || new Error(e.message); };
    window.addEventListener('error', h); document.body.appendChild(s); window.removeEventListener('error', h);
    s.remove();
    if (err) throw err;
  }

  async function start() {
    if (!navigator.gpu) return R.fail('gpu', window.isSecureContext ? 'navigator.gpu is undefined' : 'This page is not in a secure context.');
    if (typeof DecompressionStream === 'undefined') return R.fail('old', 'DecompressionStream is undefined');
    var adapter = null;
    try { adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); } catch (e) { return R.fail('gpu', e.message); }
    if (!adapter) return R.fail('gpu', 'No WebGPU adapter found.');
    var t0 = performance.now();
    var code = new TextDecoder().decode(await R.gunzip(R.blob('code')));
    // workers are cut from the same text: [path, entry, [[start, end], ...]]
    var cut = code.indexOf('\n'), table = JSON.parse(code.slice(2, cut));
    var prelude = document.getElementById('lite-runtime').textContent;
    Object.keys(table).forEach(function (p) {
      R.workers[p] = prelude + '\n__lite.define([\n' + table[p].map(function (r) { return code.slice(r[0], r[1]); }).join(',\n') + '\n]);\n__lite.load(' + JSON.stringify(p) + ');';
    });
    R.stats.inflateMs = Math.round(performance.now() - t0);
    run(code);
    await R.load(R.config.entry);
  }
  start().catch(function (e) { console.error(e); R.fail('boot', (e && e.message) || String(e)); });
})();

#!/usr/bin/env node
// Automated capture harness for PROJECT HOGWARTS. Safe to run concurrently.
// Run `node tools/capture.mjs --help` for usage.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer, ROOT } from './server.mjs';
import { launchBrowser } from './browser.mjs';

const HELP = `Usage: node tools/capture.mjs [options]

Output
  --out <file>            Output .png/.jpg (default captures/shot.png). With several views, {view} is substituted.
  --res <WxH>             Resolution (default 1920x1080). e.g. 3840x2160
  --quality <1-100>       JPEG quality (default 92)
  --ui                    Capture via the browser compositor, including DOM UI

Scene state
  --view <a,b,c>          Named viewpoint(s); 'all' captures every viewpoint
  --cam x,y,z             Camera position
  --look x,y,z            Camera target
  --yaw <deg> --pitch <deg> --fov <deg> --focal <mm> --exposure <ev>
  --time <hours|HH:MM>    Time of day
  --weather <name>        clear, cloudy, overcast, fog, rain, storm, thunderstorm, afterrain, snow, blizzard, ...
  --season <name|0..1>    spring, summer, autumn, winter or phase
  --snow <0..1> --wet <0..1>
  --debug <mode>          normals, depth, albedo, material, shadows, lod, wireframe, ao, ...
  --sim <seconds>         Advance simulation by N seconds before capture
  --state '<json>'        Arbitrary state passed to hogwarts.apply()
  --eval '<js>'           JS evaluated in the page before capture (h = window.hogwarts; use "return" in multi-statement code)
                          Any of --eval/--state/--script accepts @path/to/file to read from a file.
  --batch <file.json>     Array of shots: [{ out, view, time, weather, season, cam, look, eval, ... }]

Loading
  --modules a,b           Load only these modules (plus core modules)
  --exclude a,b           Skip these modules
  --params 'k=v&k2=v2'    Extra URL params
  --settle <frames>       Frames to render before capture (default 30)
  --timeout <sec>         Load timeout (default 180)

Video
  --video <file.mp4>      Deterministic fixed-timestep video (needs ffmpeg)
  --frames <dir>          Write a PNG frame sequence instead of / in addition to video
  --duration <sec> --fps <n>
  --path 'view1,view2'    Interpolate camera between viewpoints over the duration
  --script '<js>'         Per-frame JS; variables t (0..1), time (sec), i, n, h (=window.hogwarts) in scope
  --timelapse <hours>     Advance time of day by this many hours over the clip

Other
  --bench <sec>           Measure real-time performance for N seconds (uncapped) and print stats
  --stats                 Print stats JSON after each shot
  --list                  List viewpoints, modules, weathers
  --verbose               Print all console output
  --strict                Exit non-zero on any console/WebGPU/module error
  --headed                Use an offscreen headed window
  --allow-any-gpu         Do not fail if the adapter is not NVIDIA
`;

function parseArgs(argv) {
  const o = {};
  const flags = new Set(['ui', 'stats', 'list', 'verbose', 'strict', 'headed', 'allow-any-gpu', 'help']);
  for (let i = 0; i < argv.length; i++) {
    let a = argv[i];
    if (!a.startsWith('--')) throw new Error(`Unexpected argument ${a}`);
    a = a.slice(2);
    const eq = a.indexOf('=');
    if (eq > 0) { o[a.slice(0, eq)] = a.slice(eq + 1); continue; }
    if (flags.has(a)) { o[a] = true; continue; }
    if (i + 1 >= argv.length) throw new Error(`Missing value for --${a}`);
    o[a] = argv[++i];
  }
  for (const k of ['eval', 'state', 'script']) if (typeof o[k] === 'string' && o[k].startsWith('@')) o[k] = fs.readFileSync(o[k].slice(1), 'utf8');
  return o;
}

const vec = (s) => (s === undefined ? undefined : Array.isArray(s) ? s : String(s).split(',').map(Number));
const num = (s) => (s === undefined ? undefined : Number(s));

function stateFrom(o) {
  const st = {};
  if (o.state) Object.assign(st, typeof o.state === 'string' ? JSON.parse(o.state) : o.state);
  if (o.view) st.view = o.view;
  if (o.cam) st.position = vec(o.cam);
  if (o.position) st.position = vec(o.position);
  if (o.look) st.target = vec(o.look);
  if (o.target) st.target = vec(o.target);
  for (const k of ['yaw', 'pitch', 'fov', 'focal', 'exposure', 'snow', 'wet', 'sim', 'focus', 'aperture', 'timeScale', 'dayRate']) if (o[k] !== undefined) st[k] = num(o[k]);
  for (const k of ['time', 'weather', 'season', 'debug']) if (o[k] !== undefined) st[k] = o[k];
  return st;
}

function decodeDataUrl(d) { return Buffer.from(d.slice(d.indexOf(',') + 1), 'base64'); }
function writeOut(file, buf) {
  const abs = path.resolve(file);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, buf);
  return abs;
}
export function hasFfmpeg() {
  try { return spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0; } catch { return false; }
}

/**
 * Programmatic API:
 *   const cap = await openCapture({ width, height, modules: 'castle,terrain' });
 *   await cap.shot({ view: 'lake', time: 18 }, 'captures/a.png');
 *   await cap.close();
 */
export async function openCapture(opts = {}) {
  const width = opts.width || 1920, height = opts.height || 1080;
  const server = await startServer({ random: true });
  let browser;
  try {
    browser = await launchBrowser({ width: Math.min(width, 3840), height: Math.min(height, 2160), headless: !opts.headed, uncapped: !!opts.uncapped });
  } catch (e) { await server.close(); throw e; }
  const isNoise = (l) => /powerPreference option is currently ignored|Automatic fallback to software WebGL/.test(l.text);
  const errors = [];
  browser.onLog = (l) => {
    if (isNoise(l)) return;
    const bad = l.level === 'error' || l.level === 'exception' || l.level === 'assert';
    if (bad) errors.push(l);
    if (opts.verbose || bad || l.level === 'warning') {
      if (!opts.quiet) console.error(`[${l.level}] ${l.text}${l.url && bad ? `  (${l.url})` : ''}`);
    }
  };
  const q = new URLSearchParams(opts.params || '');
  if (!opts.live) q.set('capture', '1');
  q.set('w', String(width));
  q.set('h', String(height));
  if (opts.modules) q.set('modules', opts.modules);
  if (opts.exclude) q.set('exclude', opts.exclude);
  if (opts.ui) q.set('ui', '1');

  const close = async () => { await browser.close(); await server.close(); };
  try {
    const t0 = Date.now();
    await browser.goto(server.url + '?' + q.toString());
    const timeout = (opts.timeout || 180) * 1000;
    for (;;) {
      const st = await browser.eval(`window.hogwarts ? window.hogwarts.status : (window.__hogwartsFatal ? 'fatal' : 'none')`);
      if (st === 'ready') break;
      if (st === 'error' || st === 'fatal') throw new Error('Engine failed to start: ' + await browser.eval(`String(window.__hogwartsFatal || (window.hogwarts && window.hogwarts.fatal) || 'unknown')`));
      if (st === 'none' && Date.now() - t0 > 15000) throw new Error('window.hogwarts never appeared (script load error?)');
      if (Date.now() - t0 > timeout) throw new Error(`Timed out waiting for engine (status=${st})`);
      await new Promise((r) => setTimeout(r, 200));
    }
    const info = await browser.eval('window.hogwarts.adapter');
    if (!opts.quiet) console.error(`[capture] GPU: ${info.vendor} ${info.architecture} ${info.description || ''} | loaded in ${((Date.now() - t0) / 1000).toFixed(1)}s on port ${server.port}`);
    if (!opts.allowAnyGpu && !/nvidia/i.test(info.vendor + info.description)) throw new Error(`WebGPU is not on the NVIDIA GPU (${JSON.stringify(info)}). Pass --allow-any-gpu to override.`);
  } catch (e) { await close(); throw e; }

  const settleN = opts.settle ?? 30;
  const cap = {
    browser, errors, url: server.url, width, height,
    eval: (js, t) => browser.eval(js, t),
    apply: (st) => browser.eval(`window.hogwarts.apply(${JSON.stringify(st)})`),
    settle: (n = settleN) => browser.eval(`window.hogwarts.settle(${n})`, 300000),
    stats: () => browser.eval('window.hogwarts.getStats()'),
    async grab(format = 'png', quality = 92) {
      if (opts.ui) return browser.screenshot({ format, quality });
      return decodeDataUrl(await browser.eval(`window.hogwarts.capture({format:${JSON.stringify(format)},quality:${quality / 100}})`, 120000));
    },
    async shot(st, file, extra = {}) {
      await cap.apply(st);
      if (extra.eval) {
        const src = extra.eval.trim().replace(/;+\s*$/, '');
        const r = await browser.eval(`(async()=>{ const h = window.hogwarts;
          const AF = Object.getPrototypeOf(async function(){}).constructor; let f;
          try { f = new AF('h', ${JSON.stringify(`return (${src}\n);`)}); } catch { f = new AF('h', ${JSON.stringify(extra.eval)}); }
          return await f(h); })()`);
        if (r !== undefined && !opts.quiet) console.log('[eval]', typeof r === 'string' ? r : JSON.stringify(r, null, 1));
      }
      await cap.settle(extra.settle ?? settleN);
      if (!file) return null;
      const fmt = /\.jpe?g$/i.test(file) ? 'jpeg' : 'png';
      return writeOut(file, await cap.grab(fmt, opts.quality || 92));
    },
    async engineErrors() { return browser.eval('window.hogwarts.getErrors()'); },
    close,
  };
  return cap;
}

async function captureVideo(cap, o) {
  const fps = Number(o.fps || 30), duration = Number(o.duration || 5);
  const n = Math.max(1, Math.round(fps * duration));
  const useFF = !!o.video && hasFfmpeg();
  if (o.video && !useFF) console.error('[capture] ffmpeg not found; writing PNG frames instead.');
  const dir = o.frames ? path.resolve(o.frames) : (useFF ? null : path.resolve(o.video.replace(/\.\w+$/, '') + '_frames'));
  if (dir) fs.mkdirSync(dir, { recursive: true });
  let ff, ffDone;
  if (useFF) {
    fs.mkdirSync(path.dirname(path.resolve(o.video)), { recursive: true });
    ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
      '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.resolve(o.video)],
      { stdio: ['pipe', 'inherit', 'inherit'] });
    ffDone = new Promise((r, j) => ff.on('close', (c) => (c === 0 ? r() : j(new Error('ffmpeg exited ' + c)))));
  }
  const setup = { fps, n, path: o.path ? o.path.split(',') : null, timelapse: o.timelapse ? Number(o.timelapse) : 0 };
  await cap.eval(`(()=>{ const h=window.hogwarts; const s=${JSON.stringify(setup)};
    window.__cap = { s, t0: h.getState().time, script: ${o.script ? `async (t,time,i,n,h)=>{ ${o.script} }` : 'null'} };
    h.beginFixedStep(1/s.fps); })()`);
  const fmt = dir ? 'png' : 'jpeg';
  for (let i = 0; i < n; i++) {
    await cap.eval(`(async()=>{ const h=window.hogwarts, c=window.__cap, s=c.s, i=${i}, n=s.n, t=n>1?i/(n-1):0;
      if (s.path) h.setCameraPath(s.path, t);
      if (s.timelapse) h.setTime((c.t0 + s.timelapse*t) % 24);
      if (c.script) await c.script(t, i/s.fps, i, n, h);
      if (i===0) await h.settle(10);
      await h.stepFrames(1); })()`);
    const buf = await cap.grab(fmt, 95);
    if (dir) fs.writeFileSync(path.join(dir, `frame_${String(i).padStart(5, '0')}.png`), buf);
    if (ff && !ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (i % fps === 0) console.error(`[capture] frame ${i}/${n}`);
  }
  await cap.eval('window.hogwarts.endFixedStep()');
  if (ff) { ff.stdin.end(); await ffDone; console.log(path.resolve(o.video)); }
  if (dir) console.log(dir);
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) { console.log(HELP); return; }
  const [width, height] = (o.res || '1920x1080').toLowerCase().split('x').map(Number);
  const cap = await openCapture({
    width, height, modules: o.modules, exclude: o.exclude, params: o.params, ui: o.ui,
    settle: o.settle !== undefined ? Number(o.settle) : 30, timeout: num(o.timeout), quality: num(o.quality),
    verbose: o.verbose, headed: o.headed, allowAnyGpu: o['allow-any-gpu'], uncapped: !!o.bench,
  });
  let failed = false;
  try {
    if (o.list) {
      console.log(JSON.stringify(await cap.eval('window.hogwarts.list()'), null, 1));
    } else if (o.video || o.frames) {
      await cap.shot(stateFrom(o), null, { eval: o.eval });
      await captureVideo(cap, o);
    } else {
      let shots;
      if (o.batch) {
        const base = stateFrom(o);
        shots = JSON.parse(fs.readFileSync(o.batch, 'utf8')).map((s, i) => ({
          st: { ...base, ...stateFrom(s) }, eval: s.eval, settle: s.settle,
          out: s.out || path.join(o.out || 'captures', `${String(i).padStart(2, '0')}_${s.view || 'shot'}.png`),
        }));
      } else {
        let views = o.view ? o.view.split(',') : [undefined];
        if (o.view === 'all') views = (await cap.eval('window.hogwarts.list()')).viewpoints;
        const out = o.out || path.join(ROOT, 'captures', 'shot.png');
        shots = views.map((v) => {
          let f = out;
          if (f.includes('{view}')) f = f.replace('{view}', v || 'shot');
          else if (views.length > 1) f = f.replace(/(\.\w+)$/, `_${v}$1`);
          return { st: stateFrom({ ...o, view: v }), eval: o.eval, out: f };
        });
      }
      for (const s of shots) {
        const noFile = o.bench && !o.out && !o.batch;
        const f = await cap.shot(s.st, noFile ? null : s.out, s);
        if (f) console.log(f);
        if (o.bench) console.log(JSON.stringify(await cap.eval(`window.hogwarts.benchmark(${Number(o.bench)})`, (Number(o.bench) + 60) * 1000), null, 1));
        else if (o.stats) console.log(JSON.stringify(await cap.stats(), null, 1));
      }
    }
    const engErr = await cap.engineErrors();
    const total = Math.max(engErr.length, cap.errors.length);
    if (total) {
      console.error(`[capture] ${total} error(s) reported:`);
      for (const e of engErr) console.error(`  - [${e.source}] ${e.message}`);
      if (o.strict) failed = true;
    }
  } finally { await cap.close(); }
  if (failed) process.exitCode = 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error('[capture] FAILED:', e.message || e); process.exitCode = 1; });
}

// Minimal raw-CDP browser driver. Each launch gets an isolated temp profile and
// only the process tree spawned here is ever killed.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CANDIDATES = [
  process.env.HOGWARTS_BROWSER,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

export function findBrowser() {
  for (const c of CANDIDATES) if (fs.existsSync(c)) return c;
  throw new Error('No Chrome/Edge found. Set HOGWARTS_BROWSER to a browser executable.');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const race = (p, ms) => { let t; return Promise.race([p, new Promise((r) => { t = setTimeout(r, ms); })]).finally(() => clearTimeout(t)); };
const live = new Set();
function killTree(child) {
  if (!child || child.exitCode !== null || !child.pid) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  else child.kill('SIGKILL');
}
process.on('exit', () => { for (const b of live) b.killSync(); });
for (const sig of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(sig, () => { for (const b of live) b.killSync(); process.exit(130); });

export async function launchBrowser({ width = 1920, height = 1080, headless = true, extraArgs = [], uncapped = false } = {}) {
  const exe = findBrowser();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'hogwarts-cap-'));
  const args = [
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync',
    '--disable-background-networking', '--disable-component-update', '--disable-default-apps',
    '--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu',
    '--enable-webgpu-developer-features', '--use-angle=d3d11',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion',
    '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--hide-scrollbars',
    '--force-device-scale-factor=1', '--force-color-profile=srgb',
    `--window-size=${width},${height}`,
    ...(headless ? ['--headless=new'] : ['--window-position=-4000,-4000']),
    ...(uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
    ...extraArgs,
    'about:blank',
  ];
  const child = spawn(exe, args, { stdio: 'ignore', windowsHide: headless });
  const cleanupDir = () => { try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} };
  const entry = { killSync: () => { killTree(child); cleanupDir(); } };
  live.add(entry);

  const portFile = path.join(profile, 'DevToolsActivePort');
  let wsUrl;
  for (let i = 0; i < 300; i++) {
    if (child.exitCode !== null) break;
    try {
      const [port, p] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
      if (port && p) { wsUrl = `ws://127.0.0.1:${port}${p}`; break; }
    } catch {}
    await sleep(100);
  }
  if (!wsUrl) { entry.killSync(); live.delete(entry); throw new Error('Browser failed to start (no DevTools port).'); }

  const ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('CDP connect failed')); });
  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id) {
      const p = pending.get(msg.id);
      if (!p) return;
      pending.delete(msg.id);
      if (msg.error) p.rej(new Error(`${p.method}: ${msg.error.message}`)); else p.res(msg.result);
    } else if (msg.method) {
      for (const fn of listeners.get(msg.method) || []) fn(msg.params, msg.sessionId);
    }
  };
  ws.onclose = () => { for (const p of pending.values()) p.rej(new Error('CDP connection closed')); pending.clear(); };

  const send = (method, params = {}, sessionId) => new Promise((res, rej) => {
    const id = nextId++;
    pending.set(id, { res, rej, method });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const on = (method, fn) => { if (!listeners.has(method)) listeners.set(method, []); listeners.get(method).push(fn); };

  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => send(m, p, sessionId);

  const logs = [];
  const fmtArg = (a) => a.value !== undefined ? (typeof a.value === 'string' ? a.value : JSON.stringify(a.value)) : (a.description || a.unserializableValue || a.type);
  on('Runtime.consoleAPICalled', (p, sid) => {
    if (sid !== sessionId) return;
    const loc = p.stackTrace?.callFrames?.[0];
    logs.push({ level: p.type, text: p.args.map(fmtArg).join(' '), url: loc ? `${loc.url}:${loc.lineNumber + 1}` : '' });
    api.onLog?.(logs[logs.length - 1]);
  });
  on('Runtime.exceptionThrown', (p, sid) => {
    if (sid !== sessionId) return;
    const d = p.exceptionDetails;
    logs.push({ level: 'exception', text: d.exception?.description || d.text, url: `${d.url || ''}:${(d.lineNumber || 0) + 1}` });
    api.onLog?.(logs[logs.length - 1]);
  });
  on('Log.entryAdded', (p, sid) => {
    if (sid !== sessionId) return;
    const e = p.entry;
    logs.push({ level: e.level, text: e.text, url: e.url || '', source: e.source });
    api.onLog?.(logs[logs.length - 1]);
  });

  await S('Page.enable');
  await S('Runtime.enable');
  await S('Log.enable');

  const api = {
    logs, onLog: null, send: S, on, pid: child.pid,
    async setViewport(w, h) {
      await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    },
    async goto(url) {
      const loaded = new Promise((r) => on('Page.loadEventFired', (_, sid) => sid === sessionId && r()));
      const r = await S('Page.navigate', { url });
      if (r.errorText) throw new Error(`Navigation failed: ${r.errorText}`);
      await race(loaded, 30000);
    },
    async eval(expression, timeoutMs = 120000) {
      let t;
      const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new Error(`eval timed out after ${timeoutMs}ms: ${expression.slice(0, 120)}`)), timeoutMs); });
      try {
        const r = await Promise.race([S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }), timeout]);
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      } finally { clearTimeout(t); }
    },
    async screenshot({ format = 'png', quality = 92 } = {}) {
      const r = await S('Page.captureScreenshot', { format, ...(format === 'jpeg' ? { quality } : {}), captureBeyondViewport: false, fromSurface: true });
      return Buffer.from(r.data, 'base64');
    },
    async close() {
      try { await race(send('Browser.close'), 2000); } catch {}
      for (let i = 0; i < 20 && child.exitCode === null; i++) await sleep(100);
      killTree(child);
      try { ws.close(); } catch {}
      live.delete(entry);
      await sleep(200);
      cleanupDir();
    },
  };
  await api.setViewport(width, height);
  return api;
}

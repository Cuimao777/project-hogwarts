#!/usr/bin/env node
// Opt-in LAN server for phones and tablets. Wraps tools/server.mjs in HTTPS with a locally generated
// self-signed certificate, because WebGPU needs a secure context.
// Usage: node tools/serve-mobile.mjs [--port 8443] [--host 0.0.0.0] [--open] [--new-cert] [--no-qr] [--allow dir,dir]
// Remote clients get read-only access to the game files. The default server (tools/server.mjs) is unchanged.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer, ROOT } from './server.mjs';
import { makeCertificate, qrMatrix, qrText, qrSvg } from './mobile-kit.mjs';

const CERT_DIR = path.join(ROOT, 'tmp', 'mobile-cert');
const LITE = 'dist/hogwarts-lite.html';
const READ_ENDPOINTS = new Set(['/__modules', '/__versions', '/__list']);
// Top-level folders remote clients may read. Everything else (tmp, tools, docs, captures, deliverables) stays private.
const PUBLIC_DIRS = ['src', 'assets'];

export function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) for (const a of list || []) {
    if (a.family !== 'IPv4' && a.family !== 4) continue;
    if (a.internal || a.address.startsWith('169.254.')) continue;
    let score = /^192\.168\./.test(a.address) ? 30 : /^10\./.test(a.address) ? 20 : /^172\.(1[6-9]|2\d|3[01])\./.test(a.address) ? 10 : 0;
    if (/vEthernet|WSL|VirtualBox|VMware|Hyper-V|docker|vbox|Loopback|Tailscale|ZeroTier|tun|tap|Clash|Mihomo|Meta/i.test(name)) score -= 25;
    if (/wi-?fi|wlan|wireless|ethernet|以太网|无线/i.test(name)) score += 5;
    out.push({ address: a.address, name, score });
  }
  return out.sort((a, b) => b.score - a.score);
}

function loadCertificate(hosts, renew) {
  const cf = path.join(CERT_DIR, 'cert.pem'), kf = path.join(CERT_DIR, 'key.pem');
  if (!renew) try {
    const cert = fs.readFileSync(cf, 'utf8'), key = fs.readFileSync(kf, 'utf8'), x = new crypto.X509Certificate(cert);
    const fresh = Date.parse(x.validTo) - Date.now() > 14 * 864e5;
    if (fresh && hosts.every((h) => (net.isIPv4(h) ? x.checkIP(h) : x.checkHost(h)))) return { cert, key, x };
  } catch {}
  const c = makeCertificate(hosts);
  fs.mkdirSync(CERT_DIR, { recursive: true });
  fs.writeFileSync(cf, c.cert); fs.writeFileSync(kf, c.key, { mode: 0o600 });
  return { ...c, x: new crypto.X509Certificate(c.cert) };
}

const isLoopback = (a = '') => a === '::1' || a.startsWith('127.') || a.startsWith('::ffff:127.');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Normalised project-relative path, or null when it tries anything unusual. */
function relPath(p) {
  if (/[\0\\:]/.test(p)) return null;
  const parts = p.split('/').filter((s) => s && s !== '.');
  if (parts.some((s) => s === '..' || s.startsWith('.') || /[. ]$/.test(s) || /~\d/.test(s))) return null;
  return parts.join('/');
}

function page({ urls, qr, local, lite, fingerprint, base = '' }) {
  const card = (href, zh, en, dz, de, main) => `<a class="c${main ? ' main' : ''}" href="${base}${href}"><b>${zh}</b><i>${en}</i><p>${dz}</p><p class="en">${de}</p></a>`;
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>霍格沃茨 Hogwarts</title>
<style>
body{margin:0;min-height:100vh;box-sizing:border-box;padding:max(20px,env(safe-area-inset-top)) max(20px,env(safe-area-inset-right)) max(20px,env(safe-area-inset-bottom)) max(20px,env(safe-area-inset-left));display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;color:#efe4cc;background:radial-gradient(ellipse at 50% 30%,#2a1e14,#0d0a07 75%);font-family:Garamond,'Palatino Linotype',Georgia,'Noto Serif SC','Songti SC','STSong',serif;text-align:center}
h1{margin:0;font-weight:normal;letter-spacing:.4em;margin-right:-.4em;color:#e2c88f;font-size:28px}
.sub{letter-spacing:.5em;font-size:13px;opacity:.6;margin-top:-10px}
.row{display:flex;flex-wrap:wrap;gap:14px;justify-content:center;max-width:980px}
.c{display:block;box-sizing:border-box;width:280px;max-width:100%;padding:16px 18px;color:inherit;text-decoration:none;background:linear-gradient(180deg,rgba(184,149,90,.12),rgba(0,0,0,.3));border:1px solid rgba(184,149,90,.5);box-shadow:inset 0 0 0 3px rgba(15,9,5,.7),inset 0 0 0 4px rgba(184,149,90,.2)}
.c.main{color:#2e2015;background:radial-gradient(ellipse at 50% 40%,#e9d9b6,#d3bb8c);border-color:#6f552c;box-shadow:inset 0 0 24px rgba(110,70,25,.4)}
.c.main b{color:#7c2a1c}
b{display:block;font-weight:normal;font-size:20px;letter-spacing:.16em;color:#e2c88f} i{opacity:.75}
p{margin:8px 0 0;font-size:14px;line-height:1.5} p.en{font-style:italic;opacity:.72;font-size:13px;margin-top:4px}
.qr{display:flex;gap:20px;align-items:center;text-align:left;flex-wrap:wrap;justify-content:center}.qr svg{width:220px;height:220px;display:block}
code{font:16px Consolas,monospace;color:#e2c88f} small{opacity:.5;font:11px Consolas,monospace;word-break:break-all;max-width:520px;display:block;margin-top:10px}
#warn{display:none;max-width:640px;color:#f0b0a0}
@media (max-height:500px) and (min-width:640px){body{gap:10px}h1{font-size:20px}.sub{display:none}.row{flex-wrap:nowrap;gap:10px}.c{flex:1;width:auto;padding:10px 12px}b{font-size:17px}p{font-size:13px;margin-top:6px}p.en{font-size:12px}}
</style></head><body>
<h1>霍格沃茨</h1><div class="sub">HOGWARTS</div>
${local && qr ? `<div class="qr">${qrSvg(qr)}<div><p>用同一局域网内的手机扫码</p><p class="en">Scan with a phone on the same network</p>${urls.map((u) => `<p><code>${esc(u)}</code></p>`).join('')}<p>证书为本机自签，浏览器提示时选择“继续访问”。</p><p class="en">The certificate is self-signed. Choose to proceed when the browser warns.</p><small>SHA-256 ${esc(fingerprint)}</small></div></div>` : ''}
<div id="warn"><p>此浏览器无法使用 WebGPU。请用新版 Chrome（安卓）或 iOS 26 以上的 Safari 打开。</p><p class="en">WebGPU is unavailable in this browser. Use a recent Chrome on Android or Safari on iOS 26 or later.</p></div>
<div class="row">
${lite ? card('/' + LITE + '?mobile=1', '精简版', 'Lite edition', '城堡外观、湖山、天气与咒语。最轻的选择，仍约需 2 GB 显存，适合高端平板或旗舰手机。', 'Castle exterior, landscape, weather and spells. The lightest option, still about 2 GB of graphics memory; for high-end tablets and flagship phones.', true) : ''}
${card('/index.html?mobile=1', '轻量世界', 'Trimmed world', '可行走、骑扫帚。去掉室内与场地，约需 2 GB 显存，适合高性能平板。', 'Walking and broom flight without interiors. About 2 GB of graphics memory; for powerful tablets.')}
${card('/index.html', '完整世界', 'Full world', '约 5 GB 显存与 2 GB 内存，面向桌面显卡。手机通常无法加载。', 'About 5 GB of VRAM and 2 GB of heap, built for desktop GPUs. Phones usually cannot load it.')}
</div>
${lite ? `<a style="color:#e2c88f;opacity:.7;font-size:14px;padding:8px" href="${base}/${LITE}">精简版（含霍格莫德与魁地奇球场）· Lite with grounds</a>` : ''}
<script>(async()=>{let ok=false;try{ok=!!(navigator.gpu&&await navigator.gpu.requestAdapter())}catch(e){}if(!ok)document.getElementById('warn').style.display='block'})()</script>
</body></html>`;
}

export async function startMobileServer({ port = 8443, host = '0.0.0.0', renew = false, allow = [], treatLocalAsRemote = false, quiet = false } = {}) {
  const lan = lanAddresses(), addresses = lan.map((a) => a.address);
  const hostname = os.hostname().toLowerCase().replace(/[^a-z0-9.-]/g, '');
  const hosts = [...new Set(['localhost', '127.0.0.1', ...addresses, ...(hostname ? [hostname, hostname + '.local'] : [])])];
  const { cert, key, x } = loadCertificate(hosts, renew);
  const inner = await startServer({ random: true, host: '127.0.0.1' });
  const dirs = new Set([...PUBLIC_DIRS, ...allow]);
  const agent = new http.Agent({ keepAlive: true, maxSockets: 64 });
  let bound = 0, urls = [], qr = null;

  const reply = (res, code, type, body) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(body); };
  const deny = (res, why) => reply(res, 403, 'application/json; charset=utf-8', JSON.stringify({ error: 'forbidden', reason: why }));

  const proxy = (req, res, target, rewrite) => {
    const headers = { host: `127.0.0.1:${inner.port}` };
    if (req.headers.range) headers.range = req.headers.range;
    if (req.headers['content-type']) headers['content-type'] = req.headers['content-type'];
    const up = http.request({ host: '127.0.0.1', port: inner.port, path: target, method: rewrite ? 'GET' : req.method, headers, agent }, (r) => {
      if (rewrite && r.statusCode === 200) {
        const chunks = []; r.on('data', (c) => chunks.push(c));
        r.on('end', () => reply(res, 200, r.headers['content-type'], req.method === 'HEAD' ? undefined : rewrite(Buffer.concat(chunks).toString('utf8'))));
        return;
      }
      res.writeHead(r.statusCode, { ...r.headers, 'x-content-type-options': 'nosniff' });
      r.pipe(res);
    });
    up.on('error', () => { if (!res.headersSent) reply(res, 502, 'text/plain', 'upstream error'); else res.destroy(); });
    res.on('close', () => up.destroy());
    if (rewrite || req.method === 'GET' || req.method === 'HEAD') up.end(); else req.pipe(up);
  };

  const handle = (req, res) => {
    const local = !treatLocalAsRemote && isLoopback(req.socket.remoteAddress);
    let url, pathname;
    try { url = new URL(req.url, 'https://localhost'); pathname = decodeURIComponent(url.pathname); } catch { return reply(res, 400, 'text/plain', 'bad request'); }
    const read = req.method === 'GET' || req.method === 'HEAD';
    if (!read && !local) { req.resume(); return deny(res, 'read-only for remote clients'); }

    if ((pathname === '/' && !url.search) || pathname === '/__mobile') return reply(res, 200, 'text/html; charset=utf-8', page({ urls, qr, local, lite: fs.existsSync(path.join(ROOT, LITE)), fingerprint: x.fingerprint256 }));
    if (pathname === '/favicon.ico') { res.writeHead(204); return res.end(); }
    if (pathname === '/__hogwarts') return reply(res, 200, 'application/json; charset=utf-8', JSON.stringify({ app: 'project-hogwarts', mobile: true }));

    const allowed = (rel) => rel !== null && dirs.has(rel.split('/')[0]) && rel.includes('/');
    if (pathname.startsWith('/__')) {
      if (local) return proxy(req, res, url.pathname + url.search);
      if (!READ_ENDPOINTS.has(pathname)) return deny(res, 'endpoint disabled for remote clients');
      if (pathname === '/__list' && !allowed(relPath(url.searchParams.get('dir') || ''))) return deny(res, 'outside the game folders');
      return proxy(req, res, pathname + url.search);
    }
    const rel = pathname === '/' ? 'index.html' : relPath(pathname);
    if (rel === 'index.html') return proxy(req, res, '/index.html', (html) => html.replace('<head>', '<head><script>window.__hogwartsMobile=true</script>'));
    if (rel === 'lite') { res.writeHead(302, { location: '/' + LITE + url.search }); return res.end(); }
    if (!local && rel !== LITE && !allowed(rel)) return deny(res, 'outside the game folders');
    if (rel === null) return deny(res, 'bad path');
    // forward the normalised path so both servers agree on what is being read
    return proxy(req, res, '/' + rel.split('/').map(encodeURIComponent).join('/') + url.search);
  };

  const tls = https.createServer({ cert, key, minVersion: 'TLSv1.2' }, (req, res) => { try { handle(req, res); } catch (e) { if (!quiet) console.error(e); res.destroy(); } });
  tls.on('tlsClientError', () => {});
  // Plain http on the same port is redirected to https.
  const plain = http.createServer((req, res) => {
    const h = /^[\w.-]+(:\d+)?$/.test(req.headers.host || '') ? req.headers.host : `${addresses[0] || '127.0.0.1'}:${bound}`;
    res.writeHead(301, { location: `https://${h}${req.url.startsWith('/') ? req.url : '/'}`, connection: 'close' }); res.end();
  });
  const sockets = new Set();
  const front = net.createServer((s) => {
    sockets.add(s); s.on('close', () => sockets.delete(s)); s.on('error', () => {});
    s.setTimeout(15000, () => s.destroy());
    s.once('data', (buf) => { s.setTimeout(0); s.pause(); s.unshift(buf); (buf[0] === 22 ? tls : plain).emit('connection', s); process.nextTick(() => s.resume()); });
  });
  const listen = (p) => new Promise((res, rej) => { front.once('error', rej); front.listen({ port: p, host, exclusive: true }, () => { front.removeListener('error', rej); res(); }); });
  for (let i = 0; ; i++) {
    try { await listen(port ? +port + i : 0); break; }
    catch (e) { if ((e.code !== 'EADDRINUSE' && e.code !== 'EACCES') || i > 20) { await inner.close(); throw e; } }
  }
  bound = front.address().port;
  urls = (addresses.length ? addresses : ['127.0.0.1']).map((a) => `https://${a}:${bound}/`);
  qr = qrMatrix(urls[0]);
  // The QR page for this computer, over plain http on loopback so that no certificate warning gets in the way.
  const desk = http.createServer((req, res) => reply(res, 200, 'text/html; charset=utf-8', page({ urls, qr, local: true, lite: fs.existsSync(path.join(ROOT, LITE)), fingerprint: x.fingerprint256, base: `https://localhost:${bound}` })));
  await new Promise((r) => desk.listen(0, '127.0.0.1', r));
  return {
    port: bound, urls, qr, addresses, localUrl: `http://127.0.0.1:${desk.address().port}/`,
    cert: { san: x.subjectAltName || '', fingerprint: x.fingerprint256, validTo: x.validTo },
    close: async () => { for (const s of sockets) s.destroy(); agent.destroy(); await new Promise((r) => front.close(() => r())); desk.closeAllConnections?.(); await new Promise((r) => desk.close(() => r())); await inner.close(); },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  if (args.includes('--help')) { console.log('node tools/serve-mobile.mjs [--port 8443] [--host 0.0.0.0] [--open] [--new-cert] [--no-qr] [--allow dir,dir]'); process.exit(0); }
  const s = await startMobileServer({ port: +opt('port', 8443), host: opt('host', '0.0.0.0'), renew: args.includes('--new-cert'), allow: (opt('allow', '') || '').split(',').filter(Boolean) });
  console.log('\nPROJECT HOGWARTS · 手机访问 / mobile access\n');
  if (!s.addresses.length) console.log('没有找到局域网地址。No LAN address found.\n');
  else if (s.qr && !args.includes('--no-qr')) console.log(qrText(s.qr) + '\n');
  console.log(`在手机上打开 / Open on your phone:  ${s.urls[0]}`);
  for (const u of s.urls.slice(1)) console.log(`                                    ${u}`);
  console.log(`本机查看二维码 / QR page here:      ${s.localUrl}`);
  console.log(`\n证书指纹 SHA-256: ${s.cert.fingerprint}`);
  console.log('手机需与电脑在同一局域网。证书为自签名，浏览器警告时选择“高级 → 继续访问”。');
  console.log('Same network required. The certificate is self-signed: choose Advanced > Proceed.');
  console.log('若 Windows 防火墙询问，请允许专用网络访问。Allow private networks if Windows Firewall asks.');
  console.log('远程设备只读，仅能访问游戏文件。Remote clients are read-only.');
  console.log('按 Ctrl+C 停止 / Press Ctrl+C to stop.\n');
  if (args.includes('--open')) {
    const cmd = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', s.localUrl]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [s.localUrl]];
    spawn(cmd[0], cmd[1], { stdio: 'ignore', detached: true }).unref();
  }
  const bye = () => s.close().finally(() => process.exit(0));
  process.on('SIGINT', bye); process.on('SIGTERM', bye);
}

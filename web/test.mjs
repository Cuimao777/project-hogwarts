#!/usr/bin/env node
// End-to-end check of the hosted site against a stand-in for X.
//   node web/build.mjs && node web/test.mjs [--browser] [--shots dir]
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createSite } from './server.mjs';
import { safeNext } from './auth.mjs';

const args = process.argv.slice(2), shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : null;
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
const ok = (m) => console.log('ok   ' + m);

// stand-in X
const X = { codes: new Map(), revoked: 0, meStatus: 200, lastAuth: '' };
const xs = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); let body = ''; for await (const c of req) body += c;
  const f = new URLSearchParams(body), j = (s, o) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (u.pathname === '/authorize') {
    const code = crypto.randomUUID(); X.codes.set(code, Object.fromEntries(u.searchParams));
    res.writeHead(302, { location: `${u.searchParams.get('redirect_uri')}?state=${u.searchParams.get('state')}&code=${code}` }); return res.end();
  }
  if (u.pathname === '/2/oauth2/token') {
    X.lastAuth = req.headers.authorization || '';
    const g = X.codes.get(f.get('code')); X.codes.delete(f.get('code'));
    const ch = crypto.createHash('sha256').update(f.get('code_verifier') || '').digest('base64url');
    if (!g || g.code_challenge !== ch || g.redirect_uri !== f.get('redirect_uri')) return j(400, { error: 'invalid_request' });
    return j(200, { access_token: 'tok' });
  }
  if (u.pathname === '/2/users/me') return req.headers.authorization === 'Bearer tok' && X.meStatus === 200 ? j(200, { data: { id: '42', username: 'ada', name: 'Ada <b>L</b>' } }) : j(X.meStatus, {});
  if (u.pathname === '/2/oauth2/revoke') { X.revoked++; return j(200, { revoked: true }); }
  j(404, {});
});
const xbase = await listen(xs);
const env = { X_CLIENT_ID: 'cid', X_CLIENT_SECRET: 'csecret', SESSION_SECRET: crypto.randomBytes(32).toString('hex'), X_AUTHORIZE_URL: xbase + '/authorize', X_API_BASE: xbase };
const site = createSite({ env, log: {} }), base = await listen(site.server);
const get = (p, o = {}) => fetch(p.startsWith('http') ? p : base + p, { redirect: 'manual', ...o });
const jar = (r) => r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ');

async function signIn(next = '/') {
  const a = await get('/auth/x/login?next=' + encodeURIComponent(next));
  const b = await get(a.headers.get('location'));
  return get(b.headers.get('location'), { headers: { cookie: jar(a) } });
}

try {
  assert.equal((await get('/')).status, 200);
  assert.equal((await get('/media/trailer.mp4', { headers: { range: 'bytes=0-99' } })).status, 206);
  ok('landing page and trailer are public');
  for (const p of ['/play', '/play.html', '/lite', '/%70lay.html']) assert.equal((await get(p)).status, 302, p);
  for (const p of ['/src/main.js', '/%73rc/main.js', '/assets/intro/loading.m4a']) assert.equal((await get(p)).status, 401, p);
  for (const p of ['/package.json', '/web/auth.mjs', '/..%2fauth.mjs', '/src/..%2f..%2fauth.mjs']) assert.equal((await get(p)).status, 404, p);
  ok('game is gated and nothing else is served');

  const r = await signIn('/play?quality=low');
  assert.equal(r.headers.get('location'), '/play?quality=low');
  const cookie = jar(r);
  assert.match(cookie, /^hw_session=/);
  assert.ok(r.headers.getSetCookie().every((c) => /HttpOnly/.test(c) && /SameSite=Lax/.test(c)));
  assert.equal(X.lastAuth, 'Basic ' + btoa('cid:csecret'));
  assert.equal(X.revoked, 1);
  const me = await (await get('/auth/me', { headers: { cookie } })).json();
  assert.equal(me.user.username, 'ada');
  assert.equal((await get('/play', { headers: { cookie } })).status, 200);
  ok('PKCE sign-in works and opens the game');

  const [n, v] = cookie.split('='); const [body, sig] = v.split('.');
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), id: '1' })).toString('base64url');
  assert.equal((await get('/src/main.js', { headers: { cookie: `${n}=${forged}.${sig}` } })).status, 401);
  const a = await get('/auth/x/login');
  assert.equal((await get('/src/main.js', { headers: { cookie: jar(a).replace('hw_oauth', 'hw_session') } })).status, 401);
  const cb = (await get(a.headers.get('location'))).headers.get('location');
  assert.equal((await get(cb)).headers.get('location'), '/?auth=expired');
  assert.equal((await get(cb.replace(/state=[^&]+/, 'state=nope'), { headers: { cookie: jar(a) } })).headers.get('location'), '/?auth=expired');
  assert.equal((await get('/auth/x/callback?error=access_denied')).headers.get('location'), '/?auth=denied');
  X.meStatus = 402; assert.equal((await signIn()).headers.get('location'), '/?auth=busy'); X.meStatus = 200;
  for (const bad of ['//evil.com', 'https://evil.com', '/\\evil.com', '/\t/evil.com']) assert.equal(safeNext(bad), '/');
  ok('forged cookies, bad state and foreign redirects are refused');

  assert.equal((await get('/auth/logout')).status, 405);
  assert.equal((await get('/auth/logout', { method: 'POST', headers: { origin: 'https://evil.com' } })).status, 403);
  assert.match((await get('/auth/logout', { method: 'POST', headers: { origin: base } })).headers.get('set-cookie'), /Max-Age=0/);
  ok('sign-out');

  const bare = createSite({ env: {} }), b2 = await listen(bare.server);
  assert.equal((await get(b2 + '/play')).status, 302);
  assert.equal((await (await get(b2 + '/auth/me')).json()).configured, false);
  const open = createSite({ env: { AUTH_MODE: 'optional' } }), b3 = await listen(open.server);
  assert.equal((await get(b3 + '/play')).status, 200);
  open.server.closeAllConnections(); open.server.close();
  ok('closed without credentials, open with AUTH_MODE=optional');

  if (args.includes('--browser')) {
    const { launchBrowser } = await import('../tools/browser.mjs');
    const sleep = (ms) => new Promise((s) => setTimeout(s, ms));
    const b = await launchBrowser({ width: 1280, height: 720 });
    const shot = async (nm) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, nm + '.jpg'), await b.screenshot({ format: 'jpeg', quality: 85 })); } };
    const until = async (e, ms = 10000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await b.eval(e).catch(() => false)) return; await sleep(200); } throw new Error('timeout: ' + e); };
    try {
      await b.goto(b2 + '/'); await until(`document.getElementById('login').getAttribute('aria-disabled')==='true'`); await shot('0_closed');
      await b.goto(base + '/play'); await until(`!document.getElementById('gate').hidden`); await sleep(400); await shot('1_gate');
      await b.eval(`document.getElementById('watch').click()`); await until(`document.querySelector('video').currentTime>0.3`);
      await b.eval(`document.getElementById('close').click()`);
      await b.eval(`document.getElementById('login').click()`);
      await until(`location.pathname==='/play' && !!window.hogwarts`);
      ok('browser: trailer plays and sign-in returns to the game');
      await until(`hogwarts.status!=='loading'`, 180000);
      assert.equal(await b.eval('hogwarts.status'), 'ready', await b.eval('String(hogwarts.fatal||"")'));
      const info = await b.eval(`({ms:hogwarts.engine.boot.totalMs,cache:hogwarts.engine.boot.cache,errs:(hogwarts.getErrors?.()||[]).length,name:localStorage.getItem('hogwarts.letter.name')})`);
      console.log('     ', JSON.stringify(info).slice(0, 400));
      assert.equal(info.errs, 0);
      await until(`hogwartsIntro.state==='gate'`); await sleep(1200); await shot('2_game');
      ok('browser: full world loads from the hosted build');
      await b.goto(base + '/'); await until(`!!document.querySelector('.card.rec')`); await sleep(400); await shot('3_home');
      await b.eval(`document.getElementById('lang').click()`); await shot('4_home_zh');
      await b.eval(`document.getElementById('lang').click()`);
      await b.setViewport(390, 844); await sleep(300); await shot('5_phone');
      assert.ok(await b.eval('document.documentElement.scrollWidth<=innerWidth'));
      await b.setViewport(1280, 720);
      await b.eval(`document.getElementById('logout').click()`); await until(`!document.getElementById('gate').hidden && document.getElementById('who').hidden`);
      ok('browser: landing page, language switch and sign-out');
    } finally { await b.close(); }
  }
  bare.server.closeAllConnections(); bare.server.close();
  console.log('all passed');
} finally { for (const s of [site.server, xs]) { s.closeAllConnections(); s.close(); } }

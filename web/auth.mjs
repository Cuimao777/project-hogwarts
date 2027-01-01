// Sign in with X (OAuth 2.0 authorization code + PKCE) on web-standard Request/Response and Web Crypto,
// so it runs unchanged on Node, edge workers and serverless functions.
// Sessions are stateless signed cookies. The X access token is used once to read the profile and then dropped.

const enc = new TextEncoder(), dec = new TextDecoder();
const SESSION = 'hw_session', FLOW = 'hw_oauth';
const SESSION_AGE = 30 * 86400, FLOW_AGE = 600;

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const rand = (n = 32) => b64u(crypto.getRandomValues(new Uint8Array(n)));
const now = () => Math.floor(Date.now() / 1000);

export function readConfig(env = {}) {
  const s = (k) => String(env[k] ?? '').trim();
  return {
    clientId: s('X_CLIENT_ID'),
    clientSecret: s('X_CLIENT_SECRET'),
    // Falls back to a key derived from the client secret, so one secret is enough.
    sessionSecret: s('SESSION_SECRET') || (s('X_CLIENT_SECRET') ? 'hogwarts-session-v1:' + s('X_CLIENT_SECRET') : ''),
    publicUrl: s('PUBLIC_URL').replace(/\/+$/, ''),
    // 'required' (default) gates the game behind sign-in; 'optional' lets guests play too.
    mode: s('AUTH_MODE') === 'optional' ? 'optional' : 'required',
    authorizeUrl: s('X_AUTHORIZE_URL') || 'https://x.com/i/oauth2/authorize',
    apiBase: (s('X_API_BASE') || 'https://api.x.com').replace(/\/+$/, ''),
  };
}

function cookies(req) {
  const out = {};
  for (const part of (req.headers.get('cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  }
  return out;
}

/** Only same-site absolute paths survive, so the login flow can't be used as an open redirect. */
export function safeNext(v) {
  if (typeof v !== 'string' || v.length > 500 || !/^\/(?![/\\])/.test(v) || /[\\\u0000-\u001f]/.test(v)) return '/';
  try { const u = new URL(v, 'https://x.invalid'); return u.origin === 'https://x.invalid' && !u.pathname.startsWith('/auth/') ? u.pathname + u.search : '/'; } catch { return '/'; }
}

export function createAuth(cfg, { fetch: doFetch = (...a) => fetch(...a), log = console } = {}) {
  const configured = !!(cfg.clientId && cfg.sessionSecret.length >= 32);
  let keyP;
  const key = () => (keyP ||= crypto.subtle.importKey('raw', enc.encode(cfg.sessionSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']));

  async function seal(kind, data, age) {
    const body = b64u(enc.encode(JSON.stringify({ ...data, k: kind, exp: now() + age })));
    return body + '.' + b64u(await crypto.subtle.sign('HMAC', await key(), enc.encode(body)));
  }
  async function open(kind, token) {
    if (!configured || !token || token.length > 3000) return null;
    try {
      const [body, sig, extra] = token.split('.');
      if (!body || !sig || extra !== undefined) return null;
      if (!(await crypto.subtle.verify('HMAC', await key(), unb64u(sig), enc.encode(body)))) return null;
      const d = JSON.parse(dec.decode(unb64u(body)));
      return d.k === kind && d.exp > now() ? d : null;
    } catch { return null; }
  }

  const origin = (req) => cfg.publicUrl || new URL(req.url).origin;
  const cookie = (req, name, value, age) => `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${origin(req).startsWith('https:') ? '; Secure' : ''}`;
  const redirect = (to, set = []) => {
    const h = new Headers({ location: to, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' });
    for (const c of set) h.append('set-cookie', c);
    return new Response(null, { status: 302, headers: h });
  };
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

  async function user(req) {
    const d = await open('s', cookies(req)[SESSION]);
    return d ? { id: d.id, username: d.u, name: d.n, avatar: d.a } : null;
  }

  async function login(req, url) {
    if (!configured) return redirect('/?auth=unavailable');
    const verifier = rand(48), state = rand(24);
    const challenge = b64u(await crypto.subtle.digest('SHA-256', enc.encode(verifier)));
    const q = new URLSearchParams({
      response_type: 'code', client_id: cfg.clientId, redirect_uri: origin(req) + '/auth/x/callback',
      scope: 'tweet.read users.read', state, code_challenge: challenge, code_challenge_method: 'S256',
    });
    const flow = await seal('f', { v: verifier, s: state, next: safeNext(url.searchParams.get('next')) }, FLOW_AGE);
    return redirect(`${cfg.authorizeUrl}?${q.toString().replace(/\+/g, '%20')}`, [cookie(req, FLOW, flow, FLOW_AGE)]);
  }

  async function callback(req, url) {
    const clear = cookie(req, FLOW, '', 0);
    const fail = (why, detail) => { if (detail) log.warn?.(`[auth] ${why}: ${detail}`); return redirect(`/?auth=${why}`, [clear]); };
    if (!configured) return fail('unavailable');
    const flow = await open('f', cookies(req)[FLOW]);
    const p = url.searchParams;
    if (p.get('error')) return fail(p.get('error') === 'access_denied' ? 'denied' : 'failed');
    if (!flow || !p.get('code') || p.get('state') !== flow.s) return fail('expired');

    const form = new URLSearchParams({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: origin(req) + '/auth/x/callback', code_verifier: flow.v });
    const headers = { 'content-type': 'application/x-www-form-urlencoded' };
    if (cfg.clientSecret) headers.authorization = 'Basic ' + btoa(`${cfg.clientId}:${cfg.clientSecret}`);
    else form.set('client_id', cfg.clientId);
    try {
      const t = await doFetch(cfg.apiBase + '/2/oauth2/token', { method: 'POST', headers, body: form.toString(), signal: AbortSignal.timeout(10000) });
      if (!t.ok) return fail('failed', `token endpoint ${t.status}`);
      const { access_token: token } = await t.json();
      if (!token) return fail('failed', 'no access token');
      const r = await doFetch(cfg.apiBase + '/2/users/me?user.fields=profile_image_url', { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(10000) });
      // Best effort: we never need the token again.
      const revoke = new URLSearchParams({ token, token_type_hint: 'access_token' });
      if (!cfg.clientSecret) revoke.set('client_id', cfg.clientId);
      const done = doFetch(cfg.apiBase + '/2/oauth2/revoke', { method: 'POST', headers, body: revoke.toString(), signal: AbortSignal.timeout(3000) }).catch(() => {});
      if (!r.ok) { await done; return fail(r.status === 402 || r.status === 429 ? 'busy' : 'failed', `users/me ${r.status}`); }
      const me = (await r.json()).data;
      await done;
      if (!me?.id || !me.username) return fail('failed', 'empty profile');
      const avatar = /^https:\/\/pbs\.twimg\.com\//.test(me.profile_image_url || '') ? me.profile_image_url : '';
      const session = await seal('s', { id: String(me.id), u: String(me.username).slice(0, 30), n: String(me.name || me.username).slice(0, 60), a: avatar }, SESSION_AGE);
      return redirect(safeNext(flow.next), [clear, cookie(req, SESSION, session, SESSION_AGE)]);
    } catch (e) { return fail('failed', e?.name || 'network'); }
  }

  /** Handles /auth/*. Returns a Response, or null for other paths. */
  async function handle(req) {
    const url = new URL(req.url), path = url.pathname;
    if (!path.startsWith('/auth/')) return null;
    if (path === '/auth/logout') {
      if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
      const o = req.headers.get('origin');
      if (o && o !== origin(req) && o !== url.origin) return json({ error: 'forbidden' }, 403);
      return new Response(null, { status: 204, headers: { 'set-cookie': cookie(req, SESSION, '', 0), 'cache-control': 'no-store' } });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return json({ error: 'method_not_allowed' }, 405);
    if (path === '/auth/me') return json({ configured, required: cfg.mode === 'required', user: await user(req) });
    if (path === '/auth/x/login') return login(req, url);
    if (path === '/auth/x/callback') return callback(req, url);
    return json({ error: 'not_found' }, 404);
  }

  /** For gated paths: null lets the request through, otherwise the response to send. */
  async function guard(req) {
    if (cfg.mode !== 'required' || (await user(req))) return null;
    const url = new URL(req.url);
    let p = url.pathname; try { p = decodeURIComponent(p); } catch {}
    if (isPage(p)) return redirect('/?auth=signin&next=' + encodeURIComponent(safeNext(url.pathname + url.search)));
    return json({ error: 'sign_in_required' }, 401);
  }

  return { configured, mode: cfg.mode, handle, guard, user };
}

const isPage = (p) => p === '/play' || p === '/play.html' || p === '/lite' || p === '/lite.html';
/** Paths that need a session. The landing page, its media and the trailer stay public. */
export const isGated = (p) => isPage(p) || p.startsWith('/src/') || p.startsWith('/assets/') || p.startsWith('/game/');

# Hosted edition

A landing page with "Sign in with X" in front of the game. No dependencies and no database.

```
npm run web:build   # writes web/out/
npm run web:start   # serves it on $PORT (default 8080)
npm run web:test    # sign-in flow against a stand-in for X; add -- --browser for a full browser run
```

| File | Role |
|---|---|
| `build.mjs` | Copies the game into `web/out/` as a static site. |
| `shim.js` | Injected into `play.html`. Answers the dev server's `/__*` endpoints in the browser. |
| `auth.mjs` | X OAuth 2.0 (PKCE) and signed session cookies, written against `Request`/`Response` and Web Crypto. |
| `server.mjs` | Node adapter: routes `/auth/*`, guards game files, serves static files with gzip and ranges. |
| `site/` | Landing page. Detects the GPU and recommends the full or lite edition. |

On another runtime, serve `web/out/` statically, map `/play` and `/lite` to their `.html` files, send `/auth/*` to `auth.handle(request)`, and call `auth.guard(request)` for every path where `isGated(path)` is true.

## Environment

| Name | |
|---|---|
| `X_CLIENT_ID` | OAuth 2.0 client ID from the X developer console. |
| `X_CLIENT_SECRET` | OAuth 2.0 client secret. |
| `PUBLIC_URL` | Public origin of the site, e.g. `https://example.com`. Recommended behind a proxy. |
| `SESSION_SECRET` | Optional, 32+ characters. Required only for a public client without a secret. |
| `AUTH_MODE` | `required` (default) or `optional` to let guests play. |

Without credentials the game stays closed and only the trailer is available.

## X app setup

In the [X developer console](https://console.x.com), create an app, enable OAuth 2.0, choose **Web App** (confidential client), and register the callback URL `https://<your-site>/auth/x/callback`. The scopes requested are `users.read` and `tweet.read`. Each sign-in makes one `GET /2/users/me` call; sessions then last 30 days.

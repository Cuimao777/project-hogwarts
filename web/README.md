# Hosted edition

A static build of the game with a landing page that checks the visitor's GPU and recommends the full or lite edition. No dependencies and no backend.

```
npm run web:build   # writes web/out/
npm run web:start   # serves it on $PORT (default 8080)
npm run web:test    # add -- --browser for a full browser run
```

| File | Role |
|---|---|
| `build.mjs` | Copies the game into `web/out/`. |
| `shim.js` | Injected into `play.html`. Answers the dev server's `/__*` endpoints in the browser. |
| `server.mjs` | Optional Node static server with gzip and byte ranges. |
| `app.mjs`, `pack.mjs` | Build for Grok Build Apps in `web/app/`. The game sources are downloaded as one pack and served by a service worker, because the host rate-limits hundreds of module requests. |
| `site/` | Landing page. |

Any static host can serve `web/out/` at the root of a domain.

## Grok Build Apps

`web/app/` is the folder published as a Grok Build app. It is generated and committed, because the platform only uploads committed files.

```
npm run web:app         # regenerates web/app/
npm run web:app:start   # serves it locally
npm run web:app:test    # regenerates and checks it
```

`app.mjs` runs `build.mjs` and then:

- moves the trailer, the loading music and every `.bin` cache to `web/app/__cursor/assets/`, and points the built code there. This keeps the upload under the 50 MB gzipped limit. The folder is gitignored, so run `npm run web:app` before each publish.
- maps `/play` and `/lite` to `play.html` and `lite.html` in `vercel.json`, with small redirect pages as a fallback.
- leaves `og:image` relative. The platform makes it absolute.

After changing the game, run `npm run web:app:test`, commit `web/app/` and publish again.

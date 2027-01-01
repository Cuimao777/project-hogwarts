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
| `site/` | Landing page. |

Any static host can serve `web/out/` at the root of a domain.

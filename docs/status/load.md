# load: startup time optimisation

Live startup went from about 42 s to about 24.5 s (−41%). Capture startup went from 39.3 s to 27.7 s (−30%).

## Results

Measured with `node tools/bench.mjs --load-only --reload` at 1920x1080, high quality, `view=establishing`, on an RTX 5080 and a Ryzen 7 9800X3D in headless Chrome. "Cold" is a fresh browser profile; "warm" is a reload in the same profile. "Before" is the pre-change tree in `tmp/load/base/`, run back to back with the current tree. No ffmpeg encode or other test browser was running during these runs.

| Seconds | Cold before | Cold after | Warm before | Warm after |
|---|---|---|---|---|
| rendering | 2.6 | 1.9 | 2.4 | 1.5 |
| terrain | 3.5 | 3.3 | 3.6 | 2.8 |
| terrain-grounds | 3.6 | 2.1 | 3.5 | 1.9 |
| castle | 6.8 | 4.8 | 8.2 | 4.5 |
| water | 2.7 | 1.6 | 2.9 | 1.3 |
| interiors-enchanted | 4.1 | 1.2 | 3.2 | 1.0 |
| interiors | 4.2 | 3.6 | 3.9 | 3.6 |
| interiors-halls | 3.3 | 2.1 | 3.1 | 2.0 |
| characters | 0.7 | 0.0 | 0.6 | 0.1 |
| characters-creatures | 1.8 | 0.2 | 1.7 | 0.3 |
| other modules | 0.2 | 0.1 | 0.2 | 0.1 |
| engine, world and script | 1.5 | 1.3 | 1.3 | 2.9 |
| all modules incl. import and start | 35.2 | 22.8 | 35.0 | 21.0 |
| pipeline wait after modules | 4.8 | 0.2 | 5.0 | 0.3 |
| first frame | 0.4 | 0.3 | 0.3 | 0.2 |
| **Total** | **41.8** | **24.6** | **41.6** | **24.5** |

- Capture mode (`--capture`, cold, nothing deferred): 39.3 s → 27.7 s.
- Per-module figures overlap in the "after" columns, because GPU work started by one module now runs while later modules initialise. Compare totals first.
- In the warm "after" run, 2.4 s passed before the main script started (0.6 s before). The same gap appeared in earlier runs and was not investigated.
- An earlier back-to-back pair on the working copy (`tmp/load/work`) gave 40.2 → 22.2 s cold and 41.5 → 22.4 s warm. Expect a couple of seconds of variation between runs.
- Under heavy CPU load from video encoding the gain shrinks: one pair measured 51.6 → 46.1 s cold and 45.0 → 45.9 s warm, with the encode load changing between runs.
- Raw results are in `tmp/load/final/q-*.json`.

## What changed

### Persistent cache
`src/engine/cache.js` looks in two places: a pre-baked cache on disk in `src/engine/baked/`, which works on the first visit, and then IndexedDB (`hogwarts-cache`), filled by earlier visits.

- Invalidation uses content hashes served by `/__versions` in `tools/server.mjs`. An entry names a `scope` (files or folders under `src/`, hashed together with everything they import) and may add a `sig` of its inputs. Without a scope, the owner module, `src/engine` and `src/world` are hashed.
- On-disk entries use the binary format in `src/engine/pack.js` and carry a checksum. Missing, stale, corrupt or rejected entries fall back to normal generation.
- Without `/__versions` (a plain static server) or with `?nocache`, generators run directly.

| Entry | Size | Generation time |
|---|---|---|
| `interiors-halls/paint2.*` (6 entries: ent, huf, ink, rav, hall, gry) | 31.8 MB | 6.5 s |
| `characters/meshlib` | 24.9 MB | 2.9 s |
| `castle/ivy` | 10.2 MB | 2.7 s |
| `interiors/layout` | 7.9 MB | 2.5 s |
| `terrain/trees` | 6.8 MB | 0.4 s |
| `engine/pipelines` (364 recorded pipelines) | 4.6 MB | – |
| `water/idol` | 2.5 MB | 1.2 s |
| **Total, 12 entries** | **88.7 MB** | **16.2 s** |

### Overlapped work
- `ctx.background(promise)` lets GPU texture bakes and compiles finish while later modules load. Loading waits for them before the first frame. Used by terrain, terrain-grounds, water, interiors and interiors-enchanted. Castle bakes its textures while generating geometry.
- A new optional module hook `warm(ctx)` starts independent GPU work once the renderer exists. Used by interiors-halls and characters-creatures.
- On a cache miss, ivy, the character mesh library and the water idol are computed in workers. Castle artwork is painted in a worker. `?noworkers` turns these workers off.
- `polySDFIndex` in `src/world/plan/geom.js` speeds up repeated polygon distance queries with identical results. Tree scattering skips out-of-reach polylines.

### Pipeline precompilation
`src/engine/precompile.js` records the pipelines a boot requests and starts compiling them as soon as the device exists on later boots. A recorded pipeline is used only when WGSL source and descriptor match exactly. In live play, spell effects and (for an outdoor opening) portrait painting compile after the first frame.

### Deferred far pipelines
In live play, `engine.deferFarPipelines()` and `engine.bootVisible()` (`src/engine/lazyPipes.js`) wait only for mesh pipelines needed around the opening camera. The other 73–80 compile in the background, nearest first, taking roughly 17 s. A draw that needs one promotes it. On a camera cut, the previous frame is held for up to 4 s while the destination's pipelines compile. `renderer.whenIdle()` still waits for everything. Deferral is off in `?capture`, in lite, and with `?nolazy`, `?noearly`, `?debug` or `?letter`.

### Shader compile cost
Repeated call sites of expensive functions were merged, since each inlined copy adds compile time: `terrain/terrainShader.js`, `interiors-halls/shader.js` and `interiors-enchanted/paint/backdrop.js`.

### Server
`tools/server.mjs` supports single HTTP byte ranges (206/416) and adds media MIME types.

## Maintaining the cache

```
node src/engine/tools/bake-cache.mjs              # bake missing or stale entries, refresh the pipeline list
node src/engine/tools/bake-cache.mjs --fresh      # regenerate everything
node src/engine/tools/bake-cache.mjs --capture    # also record capture-mode pipelines
node src/engine/tools/bake-cache.mjs --only capture
node src/engine/tools/bake-cache.mjs --info       # list entries, mark stale ones
node src/engine/tools/bake-cache.mjs --clean      # delete src/engine/baked/
```

Rerun the bake after editing generators, `src/world` or shared shaders. Until then, stale entries are regenerated on each cold start. `/__bake` accepts writes only while the bake tool runs.

Useful URL flags: `?nocache`, `?noprecompile`, `?precompile=N` (compile concurrency), `?nolazy`, `?nowarm`, `?noearly`. `hogwarts.getBoot()` reports `cache`, `precompile` and `lazy` statistics.

## Verification

- `bake-cache.mjs`: 11 data hits, no misses or rejections; `--info` shows 12 entries, 88.7 MB, none stale.
- `npm test` passed, including `tools/selftest-cache.mjs` (packing, invalidation, fallback, byte ranges).
- `node tools/smoke.mjs` and `node tools/smoke.mjs --live` passed with all 17 modules.
- `node tools/build-lite.mjs` built a 13.36 MB file; `node lite/build/verify.mjs --quick` passed 100/100. Lite uses only the IndexedDB tier and does not defer pipelines.
- Consistency, from the earlier comparison in `tmp/load/cmpA` and `cmpB`: 24 of 25 state groups identical. terrain-grounds had 3 more instances (9828 against 9825) with the same batch and triangle counts. Mean pixel difference over 10 views was at most 0.22/255 (Great Hall).

### Jumping right after load
`tmp/load/final/jump.mjs` teleports in live mode and records the first rendered frame, one 0.4 s later and one 4 s later. In some runs background compilation was paused so that every destination was reached with its pipelines still deferred.

| Destination | Wait before first frame | Draws missing on the first frame |
|---|---|---|
| Great Hall | 3.5–4.2 s | Portraits, ghosts, some relief and cutout detail for up to about 2.7 s |
| Gryffindor common room | 0.4–3.7 s | Portraits and streamed minor interiors |
| Slytherin common room | 2.8 s | One creature contact shadow, briefly |
| Stairwell portraits | 1.6 s | None |
| Library | 1.4 s | Glass for about 0.9 s |
| Hogsmeade high street | 2.1 s | None |
| Forest | 0.8–4.0 s | None |

No holes in walls, floors, terrain or other structure were visible. The cost is a freeze of up to 4 s on the old frame when teleporting in the first seconds of play. The same jumps with `?nolazy` took 0.03–0.1 s.

Frame hitches after a jump (up to about 250 ms in the Great Hall) also occur with `?nolazy` (up to 290 ms), as does the late arrival of `interiors_minor`. One 533 ms gap was seen in the Slytherin common room, which had no comparison run. The slowest Great Hall result came from a run in which loading itself took 38 s, so background load probably inflated it.

### Fix made during verification
Jobs promoted by a draw or a camera cut stayed in the queue after finishing, so the deferred scheduler never shut down and kept scanning the scene for the rest of the session. `LazyPipes.start` now ignores finished jobs when checking for completion.

## Limits
- About 360 pipelines take 23–24 s to compile even fully in parallel. This sets the floor for capture mode.
- Warm starts are no faster than cold ones. The disk cache already serves the first visit, and Chrome's shader cache is too small to hold this set of pipelines.
- Castle geometry (614 MB) and GPU textures are too large to cache.
- Only the default opening and `view=establishing` have recorded deferral hints. A first boot with another `?view=` starts precompiling the far pipelines as well.
- `smoke.mjs --live` drives frames manually, so it does not exercise the hold on camera cuts.

Originals of changed files are in `tmp/load/backup/`, with new files listed in `ADDED.txt`.

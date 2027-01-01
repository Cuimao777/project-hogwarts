# Standalone lite edition

`dist/hogwarts-lite.html` is a single 13.3 MiB file (13,949,440 bytes). Double-click it to open in Chrome or Edge. It runs from `file://` with no server and makes no network requests.

## Building

```
node tools/build-lite.mjs                      # writes dist/hogwarts-lite.html
node tools/build-lite.mjs --no-grounds         # leave out terrain-grounds
node tools/build-lite.mjs --out tmp/lite/x.html --modules rendering,terrain,castle
node tools/build-lite.mjs --no-cache           # repack the terrain data even if unchanged
node tools/build-lite.mjs --dump tmp/lite/dump # also write the transformed modules
node lite/build/verify.mjs                     # full check over file:// in headless Chrome
node lite/build/verify.mjs --quick --shots captures/lite --json tmp/lite/verify.json
```

The build needs only Node. A cold build takes about 25 s. Repacked terrain data is cached in `tmp/lite/cache/`, so later builds take about 1 s. Rerun it after any change under `src/`.

Nothing in `src/` is edited. The few adjustments live in the `PATCHES` table of `tools/build-lite.mjs` and are applied while bundling. If a patch target is missing or matches more than once, the build stops and names the file. It also stops when `terrain.bin` is stale or a cache has an unexpected layout.

| File | Role |
|---|---|
| `tools/build-lite.mjs` | Module list, source patches, page assembly |
| `lite/build/lexer.mjs`, `bundle.mjs` | Dependency-free ES module bundler |
| `lite/build/pack.mjs`, `lite/codec.js` | Encoder and decoder for the reduced terrain data |
| `lite/build/harness.mjs`, `verify.mjs` | Browser test driver |
| `lite/index.html`, `boot.js`, `runtime.js`, `style.css` | Page shell, WebGPU check, module runtime, virtual files, workers |
| `lite/main.js`, `data.js`, `dataWorker.js` | Startup and background data preparation |
| `lite/ui.js`, `art.js`, `presets.js`, `camera.js`, `spells.js` | Overlay, viewpoints, free camera, spell staging |

## How it works

- **Modules.** Each ES module becomes a strict-mode factory. Static and dynamic imports, re-exports, import cycles and live bindings are supported. Computed `import()` calls pull in the matching files of the same module. Every transformed module is syntax-checked during the build.
- **Workers.** Chrome refuses module workers created from blob URLs on `file://`, so each worker gets a classic blob script containing just the modules it needs.
- **`import.meta.url` and `fetch`.** Modules see a virtual origin. `fetch` answers `/__modules`, `/__versions`, `/__list` and embedded files, and refuses everything external.
- **Embedding.** Code and data are gzipped, stored as base64 and inflated with `DecompressionStream`.

| Payload | Source | Embedded (before base64) | Treatment |
|---|---|---|---|
| Code (339 files) | 5.1 MiB | 1.6 MiB | gzip |
| Heightfield and ecology | 15.5 MiB | 3.0 MiB | See below |
| Cliff meshes | 17.7 MiB | 5.3 MiB | See below |
| Foliage atlas | 14.0 MiB | none | Redrawn at startup in up to four workers |

- **Heightfield.** The delta grids are dropped and ground queries read the embedded heights. The 1 m grid around the castle keeps its resolution at 2 cm precision. The 4 m grid keeps full resolution over the playable area (x -1792 to 2304, z -1536 to 2304) at 6 cm precision and is halved outside it. The distant vista is halved beyond 8 km. Ecology fields follow the same scheme with coarser steps. Everything is expanded back to the original grid sizes at load.
- **Cliffs.** All 1.76 M triangles of the detailed meshes are kept. Split vertices are welded, positions are stored on a shared 3 to 8 cm lattice with neighbour prediction, and crease normals are recomputed at load. The distant LOD is kept for the castle crag and the gorge only.

## Included

Modules: `rendering`, `terrain`, `terrain-grounds`, `castle`, `water`, `water-physics`, `water-magic`.

- The full castle exterior with its time-driven window lighting, chimney smoke, banners and carved sculpture. Without students, the library windows stay lit until after midnight.
- Sky, volumetric clouds and fog, shadows, all 14 weather presets, seasons, snow and wetness.
- Landscape, cliffs, forests, ground cover, streams and waterfalls.
- The Black Lake, its underwater scenery and the boats, including the evening lantern fleet.
- Grounds: Quidditch pitch, Hagrid's hut, Whomping Willow, greenhouses, bridges, Hogsmeade, railway and train.
- **Free camera.** WASD to move, E/Q up and down, drag to look, arrow keys to turn, Shift faster, `` ` `` slower, wheel sets speed. Speed adapts to altitude at each viewpoint. There are no Ctrl bindings.
- **Overlay** in Chinese and English, styled after the full game's walnut, brass and parchment interface.
  - Sky: time slider, five presets that follow the season's sunrise and sunset, three clock speeds, four seasons with a year slider, 14 weathers.
  - Views: 33 viewpoints in four groups.
  - More: lightning, meteors, lantern boats, bells, train, all windows lit, freeze, snapshot, hide interface, wand visibility, quality, resolution, frame rate, help.
  - Keys: Tab panel, H hide, V next view, T time, N weather, J season, Space freeze, P snapshot, F3 frame rate, ? help.
- **Spells** on keys 1 to 8, the spell bar, or a click in the scene: Lumos, Patronus, Lumina, Runes (freehand drawing with the left button), Ventus, Tempestas, Incendio and fireworks. Right click counters, X clears. The wand appears while casting.
  - Spells are staged for a flying camera. The guardian circles in front of the viewer at eye height, and effects grow with altitude. Fireworks are drawn with engine particles because the magic module's own burst is too faint at landscape distances.
- A bilingual notice when WebGPU is missing, startup fails or the GPU device is lost.
- The usual URL parameters still work (`?view=`, `?time=`, `?weather=`, `?season=`, `?rq=low`, `?exclude=terrain-grounds`, `?stats`). `?errors` shows the engine error box. `window.hogwarts` is available, with `hogwarts.lite` for the overlay.

## Omitted

- All interiors (`interiors`, `interiors-halls`, `interiors-enchanted`). Windows show the castle's interior impostors and doors stay shut.
- Students and staff, creatures, owls, the squid and ghosts. Owls were left out to save load time.
- The gameplay module (walking, broom, owl riding, map, sandbox, photo mode) and audio. Boats cannot be boarded.
- Cinematics and the letter easter egg.
- Accio, Levioso, Reparo, Alohomora and the rain shield are not offered in the interface. Their code and the outdoor prop clusters are still present.

## Measurements

RTX 5080, headless Chrome 159 with a fresh profile, 1920x1080, `high` quality. Other jobs were using the CPU and GPU during testing.

**Load**, from navigation to the first frame: 30.5 s and 30.8 s in two runs, 41 to 54 s in earlier runs under heavier load. In back-to-back runs the lite file took 41 s and the served build with the same modules took 43 s, so bundling adds no measurable cost.

| Phase (30.8 s run) | Seconds |
|---|---|
| Page, code inflation, engine, world | 1.6 |
| rendering | 2.4 |
| terrain | 3.4 |
| terrain-grounds | 6.1 |
| castle | 8.2 |
| water | 2.7 |
| water-magic and physics | 0.1 |
| Remaining pipeline compilation and first frame | 5.5 |

Terrain decoding and foliage generation run in workers alongside startup.

**Frame time.** "Frame" is uncapped throughput from `hogwarts.benchmark`, best of two 1.5 s samples. The two columns are separate runs of the same scenes.

| Scene | Frame, run 1 | Frame, run 2 | GPU, run 1 / 2 | CPU | Triangles |
|---|---|---|---|---|---|
| Over the lake, afternoon | 4.5 ms | 4.4 ms | 4.4 / 4.3 ms | 1.0 to 1.6 ms | 1.36 M |
| South crag, rainy night | 4.0 ms | 10.6 ms | 3.9 / 10.5 ms | 1.1 to 1.6 ms | 1.74 M |
| Forbidden Forest, day | 4.7 ms | 6.5 ms | 4.7 / 6.5 ms | 0.9 to 1.1 ms | 1.19 M |

The engine reports about 2.6 GB of GPU memory.

**Verification.** `lite/build/verify.mjs` passed 130 of 130 checks using real mouse and keyboard events: every button, slider and viewpoint, camera movement, each spell, hotkeys, the missing-WebGPU notice, no console or engine errors, and no external requests. Edge 159 was smoke-tested with rendering, terrain and magic only.

Screenshots are in `captures/lite/`.

## Known issues

- Startup takes around 30 s because the whole world is generated procedurally on every visit. `--no-grounds` or `?exclude=terrain-grounds` saves roughly 5 s.
- The free camera passes through buildings and trees. Inside the castle it finds empty shells. It is kept above the terrain.
- Beyond the playable area the terrain is coarser than in the full build. Collision heights follow the embedded grid, so they can differ slightly from the full build between grid points and on partly protected ground.
- Distant cliffs on Raven Head and at the great falls always draw at full detail.
- With Runes selected, left-drag draws. Use right-drag or the arrow keys to look around.
- Lumos has little to light in open air. Ventus is faint over water at night. The guardian can swing toward the edge of the frame on its circuit.
- Fireworks already in the air fade out on their own after Clear is pressed.
- On short windows the panel scrolls. The open panel covers the left edge of the opening view.
- Integrated GPUs start on `medium` quality with a reduced resolution. This path and the device-lost notice were not tested on real hardware.
- The bundler handles the module syntax used in this project. Top-level `await` nested inside brackets is not detected, though the build would fail on it. A live binding shadowed by a local of the same name inside an import cycle could be rewritten wrongly.

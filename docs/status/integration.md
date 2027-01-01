# Integration and performance: first pass

## Summary
- Load time fell from 69 s to 45 s in a back-to-back pair. The wait for pipelines after the modules dropped from about 30 s to 4 s in every run.
- Draw calls fell by 57% (3,490 → 1,490 per frame on average) with the same triangles drawn.
- Buffer uploads fell from 18–37 MB to 0.2–1.2 MB per frame. This was the largest single gain: at the lake reveal the same session went from 25–30 to about 150 fps.
- Tighter culling and staggered shadows add a further 14% (171 → 195 fps over seven segments).
- The original build averaged 42 fps over those segments and the new one 195 fps, in separate sessions under different background load.
- At 1080p high every segment exceeded 60 fps in at least one run. 1440p high ran at about 155 fps outdoors and 73 fps in the Great Hall.
- VRAM at load fell by 85 MB to 4.66 GB.
- Findings for modules owned by other teams are in `docs/requests/integration.md`.

## Conditions
RTX 5080 (16 GB), 1920×1080, high preset, live mode. Other teams were using the same machine throughout and held 9–13 GB of VRAM before each run, so the full world often pushed the card past its limit. Load times for identical code varied by 50%, and single frame-time runs were sometimes several times slower than their repeat. Comparisons below therefore use back-to-back runs or toggles inside one session, and report the better of two repeats.

`npm run bench` (`tools/bench.mjs`) records all of this. It boots without `?capture` so that streaming and deferral behave as in play, visits eleven segments with a moving camera, and submits frames uncapped with at most three in flight. A hitch is a frame longer than both 33 ms and twice the median. Raw results are in `captures/integration/`.

## Load time and VRAM
| Module | Before (s) | After (s) | VRAM before (MB) | VRAM after (MB) | VRAM after route (MB) |
|---|---|---|---|---|---|
| engine | | | 372 | 256 | 262 |
| rendering | 2.3 | 2.1 | 263 | 262 | 310 |
| terrain | 3.2 | 3.6 | 510 | 536 | 536 |
| terrain-grounds | 2.7 | 3.7 | 503 | 482 | 482 |
| castle | 4.3 | 5.3 | 690 | 693 | 693 |
| water-physics | 0.0 | 0.0 | 0 | 0 | 0 |
| water | 4.5 | 3.1 | 138 | 157 | 136 |
| interiors-enchanted | 2.6 | 4.2 | 332 | 652 | 652 |
| interiors | 2.9 | 4.8 | 783 | 464 | 652 |
| interiors-halls | 4.0 | 6.0 | 972 | 974 | 974 |
| characters | 0.6 | 1.2 | 82 | 84 | 84 |
| characters-creatures | 2.3 | 3.3 | 86 | 86 | 100 |
| water-magic | 2.1 | 0.3 | 11 | 11 | 11 |
| gameplay-audio | 0.0 | 0.0 | 0 | 0 | 0 |
| gameplay | 0.1 | 0.1 | 2 | 2 | 2 |
| gameplay-cinema | 0.0 | 0.1 | 4 | 4 | 4 |
| All modules incl. start | 32.9 | 39.1 | | | |
| Pipeline wait after modules | 33.9 | 3.7 | | | |
| **Total** | **69.1** | **44.9** | **4,746** | **4,661** | **4,895** |

Before and after were measured back to back on the same snapshot of the other modules. After-times include each module's `start()`. Per-module times rise because pipelines now compile while later modules load; the saving shows in the pipeline wait. Most per-module VRAM differences are re-attribution (see Debug panel).

| Runs | Total load (s) | Pipeline wait (s) |
|---|---|---|
| Before, quieter | 69.1, 66.8 | 33.9, 31.0 |
| Before, busy | 76.9, 111.4 | 29.6, 38.1 |
| After, quieter | 44.9, 40.2 (1280×720) | 3.7 |
| After, busy | 59.6–74.3 (five runs) | 3.4–4.3 |
| After, busy, background compilation off | 78.5 | 20.0 |

Reloading in the same browser profile gave no further gain (59.6 → 62.0 s).

What changed:
- **Leaner mesh shaders.** Debug-view code moved into separate pipelines compiled on first use. This alone cut compile time per pipeline by 50–60% (for example 5.2 → 2.5 s and 8.2 → 3.3 s). Custom material functions are included only in shaders that use them, and pipelines are reused when their source is unchanged.
- **Overlapped compilation.** Pipelines for geometry already in the scene compile in the background, six at a time, while later modules load (`?noearly` disables it). Compilation starts without waiting for shader validation, and error scopes no longer block between modules.
- **Module-level overlap.** Water starts its long compiles first and builds the lakebed, boats and effects alongside them (4.5 → 3.1 s). Magic compiles its effect pipelines after the first frame (2.1 → 0.3 s). Grounds imports its parts in parallel.
- **Hooks for other modules.** `prepare(ctx)` for concurrent pre-loading, `ctx.cache` for persistent generated data, `ctx.defer(fn)` and `ctx.progress(f)`. `init` itself stays sequential because modules depend on each other's order. No owned module needed the cache or a worker: their CPU generators take about 150 ms or less, and the costly ones belong to other teams.
- **Loading screen** with a weighted progress bar, per-module steps, bilingual labels, percentage and elapsed time. Weights come from the previous visit, and the final stage counts compiled pipelines. `hogwarts.getBoot()` reports timings.
- **VRAM.** The Room of Requirement portal view allocates on first use (about 55 MB), the grounds atlas keeps only the rows in use (21 MB), and large shared buffers grow by half instead of doubling. The remaining large allocations in owned modules are fully used 1k texture arrays and the portrait atlas; shrinking them would cost visible quality.

## Frame time
### Original build against the new build
Separate sessions, each after one warm-up lap, better of two runs. The last column is an earlier run of the new build whose frame pacing understated fps.

| Segment | Original build FPS | CPU ms | GPU ms | Draw calls | Earlier run of new build: FPS / GPU ms |
|---|---|---|---|---|---|
| Lake reveal | 31 | 6.2 | 4.4 | 2,056 | 169 / 3.9 |
| Aerial | 29 | 6.2 | 4.8 | 2,692 | 134 / 4.3 |
| Courtyard | 60 | 6.0 | 4.0 | 4,157 | 91 / 3.8 |
| Entrance hall | 47 | 6.8 | 5.2 | 4,534 | 135 / 4.8 |
| Great Hall dinner | 51 | 6.8 | 7.3 | 4,724 | 114 / 6.3 |
| Corridors, class change | 46 | 7.5 | 4.8 | 3,861 | 126 / 4.1 |
| Stairwell | 48 | 6.5 | 4.3 | 3,920 | 124 / 3.9 |
| Forest | 26 | 6.0 | 37.8 | 1,771 | 26 / 38.2 |
| Storm | 61 | 9.9 | 4.4 | 2,472 | 144 / 4.0 |
| Blizzard | 34 | 11.4 | 4.8 | 3,757 | 135 / 4.1 |
| Winter | 40 | 17.4 | 8.6 | 4,459 | 96 / 4.1 |

Over the first seven segments the original averaged 42 fps (CPU 6.6 ms, render 4.5 ms, GPU 5.0 ms, 38 hitches) and the new build 195 fps (CPU 3.2 ms, render 1.4 ms, GPU 4.4 ms, 2 hitches). Another full-world session started during the original run, so part of the CPU gap is background load. Most of the frame-time gap is real, though. The original re-uploaded the whole span between the first and last changed instance every frame, and that cost falls outside both the CPU and GPU timers. Restoring that behaviour inside one session, together with the old culling and shadows, reproduced it. Those two alone account for about 6% here.

| Lake reveal, same session | Upload per frame | FPS |
|---|---|---|
| Whole-span upload | 33 MB | 25, 30 |
| Paged upload | 0.2 MB | 158, 146 |

Across six segments uploads went from 18–37 MB to 0.2–1.2 MB per frame (`captures/integration/upload_ab.txt`). `npm run bench -- --ab` now includes this switch.

### Culling and shadow scheduling alone
Each segment ran four times in one session, alternating between the previous culling and shadow scheduling and the new behaviour. Both sides used paged uploads.

| Segment | FPS old → new | 1% low | CPU ms | of which render | GPU ms | Hitches / 400 | Draw calls |
|---|---|---|---|---|---|---|---|
| Lake reveal | 234 → 248 | 135 → 142 | 2.7 → 2.7 | 1.5 → 1.4 | 3.8 → 3.8 | 0 → 0 | 2,056 → 1,390 |
| Aerial | 228 → 233 | 146 → 135 | 2.5 → 2.0 | 1.5 → 1.2 | 4.3 → 4.2 | 1 → 0 | 2,705 → 1,486 |
| Courtyard | 179 → 181 | 99 → 71 | 4.1 → 3.8 | 2.0 → 1.6 | 3.9 → 3.9 | 1 → 0 | 4,110 → 1,771 |
| Entrance hall | 189 → 211 | 118 → 127 | 3.2 → 2.5 | 1.9 → 1.3 | 4.9 → 4.6 | 0 → 0 | 3,747 → 1,581 |
| Great Hall dinner | 135 → 151 | 37 → 58 | 4.3 → 3.8 | 2.1 → 1.5 | 6.8 → 6.3 | 2 → 0 | 3,505 → 1,505 |
| Corridors, class change | 118 → 157 | 16 → 49 | 4.5 → 3.9 | 2.1 → 1.4 | 4.4 → 4.2 | 9 → 2 | 3,671 → 1,551 |
| Stairwell | 178 → 229 | 91 → 119 | 4.4 → 3.5 | 2.1 → 1.3 | 4.2 → 3.9 | 1 → 0 | 3,785 → 1,335 |
| Forest † | 25 → 28 | 16 → 8 | 5.0 → 6.4 | 2.7 → 3.8 | 38.3 → 36.2 | 24 → 40 | 1,772 → 762 |
| Storm † | 166 → 229 | 8 → 65 | 2.6 → 2.7 | 1.8 → 1.6 | 4.1 → 4.0 | 8 → 26 | 2,514 → 1,356 |
| Blizzard † | 103 → 112 | 25 → 6 | 5.3 → 4.0 | 3.5 → 3.5 | 4.3 → 4.1 | 5 → 6 | 3,742 → 1,622 |
| Winter † | 68 → 57 | 18 → 12 | 8.7 → 5.6 | 5.1 → 2.7 | 8.2 → 15.7 | 19 → 53 | 4,533 → 2,021 |
| **Mean, first seven** | **171 → 195** | 52 → 85 | 3.7 → 3.2 | 1.9 → 1.4 | 4.6 → 4.4 | 14 → 2 | 3,368 → 1,517 |

CPU and GPU are medians; render is the mean CPU time in `renderer.render`. † marks segments disturbed by other load on the machine. In the storm segment the same code ran at 70 and 229 fps back to back. Other runs measured 4–5.5 ms GPU for storm, blizzard and winter, and up to 148 fps in winter.

**Forest.** The 36 ms here is a symptom of exhausted VRAM. The first shadow cascade took 17–25 ms instead of 0.7 ms whenever the terrain's 60 MB leaf texture had been moved out of video memory; identical copies of that texture were randomly fast or slow in the same session. Later in this same session the forest ran at 184 fps (5.0 ms GPU), and with fewer modules loaded it always did. The original build showed the same slowdown.

What changed:
- **Draw submission.** CPU culling now mirrors the GPU test per batch and view, exactly for small batches and by clusters for large ones, so empty indirect draws are skipped. An audit against GPU counters found no missed draws. Pipelines are cached per draw, the instance list is bound once per pass, and transparent sorting no longer allocates.
- **Uploads and allocation.** Instance and bone buffers upload only the 16 KB pages that changed. Culling buffers are reused across scene rebuilds, and several per-frame allocations in the renderer are gone.
- **Sun shadows.** In live play cascades refresh every 1, 2, 4 and 8 frames, at most one outer cascade per frame, with slack in the fitted spheres so small camera moves do not force a redraw. Sun direction is quantised more coarsely. In a forest test with fewer modules this lowered GPU time from 5.9 to 3.5–4.1 ms.
- **Local light shadows** refresh only when geometry inside their reach changes, and background refreshes are spread out. The shelter map refreshes at most every 20 frames while geometry streams.
- **Water.** Planar reflections are skipped indoors when no opening can show the lake, and the wave simulation idles there. Rebuilding the wave spectrum after a wind change takes 4 ms instead of 37 ms.
- **Collision.** Raycasts reject colliders outside the segment's bounds before the exact test.
- Capture mode keeps the previous shadow and reflection behaviour so that stills stay deterministic.

Remaining hitches come mostly from other modules: NPC replanning on time jumps (150–400 ms), synchronous interior streaming (40 ms and more) and creature model installation (up to about 170 ms).

## Quality presets
| Preset | Aerial | Great Hall | Forest | VRAM (MB) |
|---|---|---|---|---|
| low 1080p | 131 fps, 7.2 ms | 150 fps, 5.7 ms | 33 fps, 43.5 ms | 4,868 |
| medium 1080p | 188 fps, 4.3 ms | 80 fps, 6.3 ms | 226 fps, 4.2 ms | 4,886 |
| high 1080p | 214 fps, 4.5 ms | 109 fps, 6.9 ms | 184 fps, 5.0 ms | 4,912 |
| ultra 1080p | 193 fps, 5.0 ms | 10 fps, 98.1 ms | 10 fps, 93.2 ms | 5,161 |
| high 1440p | 154 fps, 6.3 ms | 73 fps, 12.6 ms | 156 fps, 6.4 ms | 5,102 |

Presets now also scale shadow cadence, reflection resolution, `terrain.treeDetail` and `characters.quality`, and emit `quality:changed`. Where measurements were clean, GPU cost rises steadily from low to ultra (earlier run, low to high: aerial 3.8, 4.0, 4.2 ms and Great Hall 5.1, 5.9, 6.3 ms; this run, forest medium to high 4.2 → 5.0 ms). The spread is modest because most geometry ignores the preset; a global draw-distance scale was left out to protect hand-offs between separately batched LODs.
Ultra adds about 250 MB for 4096² shadow maps and collapsed to 10 fps in two of three views, in both runs. That pattern matches the VRAM exhaustion seen in the forest, but the machine was too busy to confirm it on a free card. The same applies to the slow low-preset readings, which were each the first measurement after a change.

## Day length
- `DEFAULT_DAY_LENGTH` in `src/engine/worldState.js` is 4800 s (200 s per in-world hour). `world.secondsPerHour` returns the current pace, or the default while time is held. Capture mode still holds time.
- The sandbox has a `gameplay.dayLength` control (24, 48, 80, 120 min, hold).
- No other hardcoded 1440 assumptions were found in scope. Time-lapse, cinematics and the letter save and restore `dayLength`. Weather transitions, drying and snow run on simulation seconds. The remaining 1440 defaults are in `characters` (see `docs/requests/integration.md`).
- Following a student at ×12 now covers a full day in about 6.7 minutes (previously 2).

## Keys
- Slow movement moved from `Ctrl` to `` ` `` (`Backquote`, left of 1) in walking, broom, owl, free camera, director and the engine free camera. Every letter key is already owned in `docs/PHASE2.md`. `Alt` was dropped from the free camera for the same reason.
- Diving while swimming is `C` only. `gameplay.input.hold('ControlLeft')` still works for existing automation.
- Help overlay, `docs/status/gameplay.md`, `docs/ARCHITECTURE.md` and `docs/PHASE2.md` are updated. Measured: with the new key held, the distance covered in a one-second test fell from 30 to 4.5 m in free camera and from 2.9 to 1.4 m on foot; `Ctrl` no longer changes speed.

## Ground in cellars
`collision.groundAt(x, z, maxY)` now returns the built floor when terrain passes through an enclosed room above it. It applies only when a finite `maxY` is given, a walkable surface lies inside the room no more than 16 m below the terrain, and that surface is not a `shell:` placeholder. Unbuilt rooms, outdoor ground and unbounded queries behave as before; `{ terrain: true }` opts out. Gameplay's own ground query follows the same rule.
In the full world this changed 80 sampled points in 8 rooms, all underground (`kitchens`, `hufflepuff_common`, `slytherin_common`, Slytherin dormitories, `potions_classroom`, `lake_tower.B1`) and all onto `int:` or `halls:` floors. `collision.raycast` can still hit terrain inside such a room.

## Fallback module list
`FALLBACK_MODULES` lists all 16 modules, including `gameplay-cinema` and `gameplay-letter`. Without `/__modules` the loader probes each entry and skips absent ones.

## Requests handled
| Request | Result |
|---|---|
| magic: exposure readout | `atmosphere.getExposure()` returns `{exposure, base, correction, luminance, log2Luminance, valid}`. Magic uses it. |
| enchanted: broom in the Room of Requirement | Broom and magic props also sit on the `noReflect` layer. The broom was additionally being clamped back to the world bounds on take-off; flight is now confined to the pocket room and can leave through the portal. |
| water: magic under water | Effects draw after the underwater composite (order 920) with per-effect extinction. |
| terrain: waterfall foam | Foam follows `landscape.waterfalls` and is lighter and tighter, most of all for low falls. |
| halls: indoor dust | Dust thins automatically in rooms longer than 50 m; `atmosphere.setRoomDust(room, k)` overrides it. An existing reduction through `tune.indoorDust` is respected. |
| enchanted: ror_corridor plan conflict | Plan door and tapestry moved to the positions the module had resolved (x 15.5 and 10.5). |
| creatures: squid placement | The sandbox lets creatures place the squid in view when no position is given. |
| gameplay: hearths and surfaces | `grounds.getFires()`; timber structures on the grounds carry `surface: 'wood'`. |
| letter: menu and help | Entry in the mode menu and `F6` in help, shown only when the service exists. Public `uiVisible`, `closePanel()`, `unfreeze()`, `externalCinematic`, `cancelFade()`, `syncMagic()`. |
| letter: audio | `audio.sample(name, variant)` returns a dry buffer; `audio.bus(name)` returns a mixer input. |
| cinema: small hooks | `world.setSeason(p, {quiet:true})`, `seed` and `strokes` on `strike`, `scatter` on `meteor`, `speed` on the Patronus, and a film list in the mode menu. |

Already satisfied before this pass: gameplay announces following with `gameplay:follow`, magic hits practice targets, grounds publishes berths and perches, and the rendering internals water and halls rely on are unchanged.
Left open: shadows and GI for the view back through the Room of Requirement portal (optional, needs a second shadow setup). `docs/requests/cinema.md` and an addition to `docs/requests/halls.md` arrived near the end of the pass. Still open from them: instant restore of displaced objects and a larger Accio flock, long-range fireworks, independent sky rotation, local fog volumes, a blizzard look for long views, pre-warming the next shot, per-fleet lantern brightness, sharper or remapped clouds for the Great Hall ceiling, and the suggested move of one hero cloud. Levelling the forest glades belongs to `terrain`, whose baked cache depends on the base terrain.

## Slytherin windows
The dense leading is gone. `castle` disables leading on `thick` glass and adds a light iron grille of two uprights and one transom; `halls` omits its own grille when the castle glazes the windows. Fish, kelp, rock and light shafts read clearly through the glass (`captures/integration/slytherin_window.jpg`).
One defect remains in the middle window (`w_slytherin_3`, x = 39): a vertical stone face cuts through the left side of the reveal. It is the battered foundation of `castle.slytherin_bastion`, which spreads to z = 76.4 inside the window tunnel (`captures/integration/slytherin_window_mid.jpg`). Reported to castle.

## Debug panel and debug modes
Checked in the full world at the courtyard in rain.

| Stat | Shown | Check |
|---|---|---|
| NPCs | 1,040 (248 near) | Equals `npcs.list().length`. The nearby count is new. |
| Animals | 1,093 | Equals `creatures.count()`: every kind except the 6 ghosts. 578 are fish. |
| Particles | 50,458 | Engine particles plus the `extraParticles*` providers of 11 modules. Grounds counts all chimney puffs in the world (about 2,600). |
| Lights | 406 / 596 | Active / registered. The total now includes lights from providers; before, it could be lower than the active count. |
| Buildings | 279 (53+226) | Castle buildings plus grounds structures. Previously only the 53 castle buildings. |
| VRAM | 5,131 MB | Per-module rows sum to the total and agree with raw WebGPU allocations within 2 MB. |

VRAM accounting now counts each mip exactly, charges the 320 MB portrait atlas to `interiors-enchanted` (it was charged to `interiors`), charges secondary views to their owners and splits the shared instance buffer by use. The panel lists up to 16 owners and adds hitch count and load time. Per-module CPU includes `addSystem` callbacks.

All eleven debug functions in SPEC section 19 work from the panel (`captures/integration/debug_modes.jpg`): wireframe, normals, depth, material, shadows, LOD, NPC paths (17k lines), colliders, free camera, single step (one 16.7 ms tick while frozen) and high-resolution screenshot (2560×1440 written, resolution restored).
Adjustments: debug views compile their own pipelines on first use, so the first opening takes a few seconds. Shaded areas in the shadow view keep a faint outline. Debug lines are pulled slightly forward so collider edges on surfaces stay visible, and the collider and room layers follow the camera.

## Tests
- `npm run test:gpu` now runs the engine self-test and then `tools/smoke.mjs`. `npm run test:engine` and `npm run test:smoke` run them separately.
- The smoke test loads every published module, visits nine places with staged crowds, weather and seasons, and fails on any module error, a blank frame, missing stats, a broken debug layer or an uncaught exception. It also checks freeze and step and the fallback module discovery. `--live` exercises deferred loading; `--out dir` saves stills.
- `npm test` additionally checks cellar ground, day length, seeded lightning, manifest coverage, syntax of every module entry point, and that no movement binding uses Ctrl.
- All three passed on the live tree with 16 modules (`captures/integration/smoke.txt`, `smoke.jpg`).

## For the next pass
- Repeat `npm run bench -- --ab --repeat 2 --warm --presets` on an idle machine, especially for the forest and the ultra preset.
- Adopt `prepare`, `ctx.cache` and `ctx.defer` in the modules with heavy CPU generation, and give more modules a quality lever.
- Address the remaining cinema and halls requests listed above.

# Findings from the first integration pass

For the modules that were mid-pass. Measurements come from `npm run bench` on the full world at 1920×1080, high preset, live mode, on a shared RTX 5080. Line numbers refer to the published modules at the time of writing. Load ranges include pipeline compilation that now overlaps module loading. Results and method: `docs/status/integration.md`.

## New engine facilities worth adopting
- `async prepare(ctx)` on a module runs for every module at once, before any `init`. Use it to fetch data or start workers. The result arrives as `ctx.prepared`.
- `await ctx.cache.get(key, make, {deps})` keeps generated, structured-cloneable data in IndexedDB until the sources change.
- `ctx.defer(fn)` moves non-critical work after the first frame in live play. Capture mode still waits for it.
- `ctx.progress(0..1)` advances the loading bar inside a long `init`.
- `quality:changed {level}` and `renderer.settings.quality` announce preset changes. Only `terrain.treeDetail` and `characters.quality` follow them today.
- `ctx.gpu.claimLabels(ctx.id, 'prefix.')` attributes resources created outside your hooks to your module.
- `renderer.createView({ lazy: true })` allocates targets on first use.

## characters
1. **Time jumps stall for 150–400 ms.** `Simulation.repopulate()` (`sim/sim.js:1188`) replans all 1,040 agents in one frame. About 60% is `ensurePlan` → `sched.planFor` / `_studentPlan` / `_leisure` (`sim/schedule.js:345, 352, 602`) and the rest mostly `_enRoute` (`sim.js:1268`). `repopulate` clears `a.plan` even when the day has not changed. Keeping same-day plans, and placing agents near the camera first and the rest over later frames, would remove most of it. Every press of `T` and every cinematic cut with a new hour pays this cost.
2. **Largest CPU cost per frame.** `characters` uses 1.2–1.7 ms per frame in crowds on a quiet machine and 2–4 ms on a busy one, more than every other module combined. In the stairwell at class change `_move` (`sim.js:965`) and `_pose` (`sim.js:1047`) lead, followed by `art/renderer.js` `update` and raycasts from `sim/space.js`.
3. **Recurring one-frame spikes.** Frames of 20–80 ms attributed to `characters` recur between jumps (23 ms in the Great Hall, 31 ms in the courtyard, 82 ms after switching to winter). The isolated simulation in Node showed none between jumps, so these likely come from route rebuilds against real collision (`router.tree`, `router.build`, `router.measure`) or from replanning after a season change. `thinkBudget` (`sim.js:218`) counts agents and allows about 18 replans in one frame; a time limit would bound it.
4. **Old day length.** The default is now 4800 s. `sim.js:93` still falls back to 1440 when the world starts with time held (capture mode), and `test/harness.mjs:17`, `test/day.mjs:9` and `test/suite.mjs:118, 124` default to 1440. Use `world.secondsPerHour` or `DEFAULT_DAY_LENGTH`.

## interiors
1. **Streaming hitches.** `runtime/render.js:446` builds cells synchronously for up to 40 ms (120 ms when urgent) during normal movement, and line 445 allows 400 ms after a jump. Frames of 41–42 ms in `interiors` were recorded twice in the stairwell, and the module's worst frame in one session was 418 ms. Handing non-urgent cells to the sliced `workQueue()` path, or lowering the 40 ms allowance, would help.
2. **Load.** 4.8–9.7 s including background pipeline compilation. `solveLayout` (`layout/solve.js:13`, about 1.6 s) and the dry furnishing pass (`runtime/world.js` `records`, about 1.3 s) are pure CPU work and candidates for `ctx.cache` or a worker.
3. **VRAM.** `interiors.texA` and `texB` take 384 MB (`core/textures.js:757`). `bakeTextures` already accepts a resolution; tying it to the quality preset would save about 290 MB on low.
4. **Over-reserved instances.** Prop pools start at 256 instances each (`runtime/kit.js:16`, `cap: o.cap || 256`). Outdoors, 121k slots were reserved and 3k used. Start smaller and let `grow()` (`runtime/render.js:182`) expand them.
5. `runtime/render.js:210` calls the private `scene._writeBatch`. It still works.

## interiors-halls
1. **Heaviest module.** 974 MB of VRAM: `halls.texA`/`texB` 341 MB (`texgen.js:533`, size fixed at 1024 in `materials.js:139`), `halls.art` 187 MB (`art.js:794`), `stu.ink` 43 MB for one desk (`rooms/stu_art.js:698`). All 36 rooms (about 4 M triangles) are built at load and stay resident. Building common rooms and dormitories on approach would cut both load and memory.
2. **Great Hall cost.** The Great Hall at dinner is the most expensive view: 6.3 ms GPU, of which 3.3 ms opaque and 0.6 ms prepass, for 5.1 M triangles. The three `halls.great_hall.fade*` layers (`rooms/hall_fade.js`) add about 0.4 ms in the `water` pass.
3. **Load.** 5.6–9.6 s. Materials take about 1.9 s and the Great Hall 1.2 s. One frame of 135 ms was also recorded in this module.
4. `atmosphere.setRoomDust('great_hall', k)` replaces the per-frame override of `tune.indoorDust` in `rooms/hall_light.js:231-241`. The override keeps working.

## castle
1. **Foundation inside a Slytherin window.** A stone face from `castle.slytherin_bastion` crosses the reveal of `w_slytherin_3` near x = 40.3, y = -15 to -11, z = 76 to 76.4 (`captures/integration/slytherin_window_mid.jpg`). The battered skirt in `foundation()` (`build/found.js:85-100`) spreads 7.4 m beyond the 11 m tower radius, down to y = -44. `interiorVolumes()` (`core/clip.js:71`) protects the room only up to z = 76. Limit `maxOut` for this tower, stop its skirt above the vault (y > -9), or add the tunnels of `underwater` windows to the protected volumes in `build/clear.js`.
2. **Load.** 5.3–7.7 s. `generate()` (`build/castle.js:19`) runs synchronously on the main thread. The sculpture workers (`main.js:27`) could start in `prepare`.
3. **VRAM.** 693 MB. The ivy atlases take 85 MB (`life/leafAtlas.js:286`).
4. `core/cull.js` overrides `scene.batchVisible` and `scene.lodVisible`. The engine now does the same exact test for every batch and bypasses this override, so the file can go. Any other override of those methods switches the engine back to the slower path.

## terrain
1. **Forest shadows collapse when VRAM is oversubscribed.** At `land_forest` the first shadow cascade costs 0.7 ms normally and 17–25 ms when the 60 MB `land.leaves` array (`veg/forest.js:33`) has been moved to system memory. This happened in most full-world runs while other teams held 10–12 GB. Sampling one or two mips coarser in shadow views (`leafLod`, `veg/treeShader.js:95`) brought it to 0.6–3 ms even then. Later in the same session, once memory was free, the same view ran at 184 fps (5.0 ms GPU).
2. **Load.** 3.6–5.4 s. Fetching and unpacking `cache/terrain.bin` and `cache/leaves.bin` (about 0.9 s) could start in `prepare`. `createWater` for streams (about 1 s) waits for the terrain mesh.
3. **VRAM.** 536 MB. `land.impA`, `impB` and `impBare` take 136 MB, and each 4×4 atlas uses 9 of 16 cells (`veg/impostor.js:45`). `land.impBare` reserves a layer for every variant, though only deciduous ones fill it.
4. The glades requested in `docs/requests/creatures.md` are still on steep ground.

## characters-creatures
1. **Install hitch.** `Prewarm.drain()` (`core/prewarm.js:83`) installs a whole model in one frame. `creatures.stats().prewarm.worstInstallMs` was 134 ms, and a 173 ms spike with a scene rebuild was seen in the Great Hall. The module's worst frame in another session was 248 ms. Splitting `J.rig` and `J.install` across frames, or recording which key is slow, would help.
2. **Load.** 3.3–6.3 s. The six systems load one after another (`main.js:39`); owls took 2.0 s and the squid 1.3 s in one run. Importing them together and overlapping their shader compiles would shorten this.
3. Cinema reports that crows can lose their landing spot in a fast time-lapse and disable the wild-bird system (`birds/wild.js`, see `docs/requests/cinema.md`).

## gameplay-cinema
- No errors. `dayLength` is saved and restored correctly.
- In live play, outer shadow cascades refresh every 2–8 frames and local light shadows trickle in. Cuts reset both. Offline renders through `tools/capture.mjs` keep the previous behaviour. If `offline` is ever used outside capture mode, set `renderer.immediate = true`.
- `warmSync` (`core.js:351`) renders six extra frames inside one frame at each cut.
- From `docs/requests/cinema.md`, these hooks now exist: `world.setSeason(p, {quiet:true})`, `atmosphere.strike({seed, strokes})` (same bolt as reseeding `world.rand`), `atmosphere.meteor({scatter})` in radians, `magic.cast('patronus', {speed})` in m/s, and a film list in the mode menu built from `cinematics.list({info:true})`. The existing workarounds keep working. The larger requests are deferred to the next pass.

## gameplay-letter
- The menu entry and `F6` help row are in place. `gameplay.closePanel()`, `unfreeze()`, `externalCinematic`, `cancelFade()`, `syncMagic()` and `uiVisible` replace the `debug.*` accesses in `main.js:44` and `takeover.js:57-60, 230`.
- `audio.sample('owl')` returns the dry call directly, in place of the `renderOffline` detour in `sound.js:59`.
- `gameplay.suspend(true)` leaves an external cinematic running, because `gameplay-cinema` relies on that. Keep leaving cinematic mode first, as `takeover.js:59` does.
- The verification scripts named in `docs/status/letter.md` live in `tmp/letter/`. Moving them into the module or `tools/` would keep them.

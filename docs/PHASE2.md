# Phase 2: parallel production brief

Read this together with `SPEC.md`, `docs/ARCHITECTURE.md` and `docs/WORKSTREAMS.md`. Where this file differs from WORKSTREAMS.md, this file wins.

## Teams and folders

| Team | Folder(s) | Services owned | GPU budget @1080p | CPU budget |
|---|---|---|---|---|
| Rendering & atmosphere | `src/modules/rendering/`, `rendering-*/` | atmosphere | 5 ms (incl. shadows, post) | 0.5 ms |
| Castle exterior | `src/modules/castle/`, `castle-*/` | castle | 3.5 ms | 0.3 ms |
| Landscape & vegetation | `src/modules/terrain/`, `terrain-veg*/` | landscape | 3 ms | 0.5 ms |
| Grounds & landmarks | `src/modules/terrain-grounds/` | grounds | 1 ms | 0.3 ms |
| Black Lake & boats | `src/modules/water/`, `water-lake*/` | water, boats | 2 ms (incl. reflection) | 0.3 ms |
| Magic & physics | `src/modules/water-magic/`, `water-physics/` | magic, physics | 0.7 ms | 0.5 ms |
| Interior fabric & stairs | `src/modules/interiors/`, `interiors-core*/` | interiors, stairs | 3 ms indoors | 0.7 ms |
| Great Hall & houses | `src/modules/interiors-halls/` | halls | 4 ms indoors | 0.7 ms |
| Portraits, armour, RoR | `src/modules/interiors-enchanted/` | portraits, armour, requirement | 1.5 ms indoors | 0.5 ms |
| Students & staff | `src/modules/characters/`, `characters-npc*/` | npcs | 1.5 ms | 2.5 ms |
| Creatures & ghosts | `src/modules/characters-creatures/` | creatures, owls, squid, ghosts | 1 ms | 1 ms |
| Gameplay, UI, audio | `src/modules/gameplay/`, `gameplay-audio/` | gameplay, audio | 0.3 ms | 0.5 ms |

Cinematics (`cinematics` service) and the easter egg are built in a later phase. Do not build them now, but implement every hook listed for your team.

Budgets are guidance. The whole world must hold 60 fps at native 1080p on the RTX 5080. Keep your module's load time to a few seconds and total VRAM for the world under about 8 GB. Other teams share the GPU while you work, so treat noisy timings with care and prefer `--modules <yours>` for measuring.

## Working in parallel

- Write only in your folders, `captures/<team>/`, `tmp/<team>/`, `docs/requests/<team>.md`, `docs/status/<team>.md`.
- `src/engine`, `src/world`, `src/main.js`, `index.html`, `tools/`, `package.json` are frozen for everyone except the rendering lead.
- About a dozen agents capture against the same tree. Keep your `index.js` loadable at all times. Develop risky rewrites in a `_`-prefixed scratch module (e.g. `src/modules/_wip_<team>/`) or in side files, and swap them in once they load. Delete scratch modules before you finish.
- While iterating, capture with `--modules` subsets at 1280x720 as `.jpg`, batch several shots per run, and run one capture at a time. Do a full-world capture near the end. If another team's module errors during your full-world capture, note it and carry on; never edit their files.
- Never kill node/chrome processes you did not start. Other unrelated projects run on this machine.
- No git commits, no external assets, no CDN, no third-party engines. Everything procedural and offline.
- All world animation runs on simulation time so that Space freezes it. Visibility/streaming logic that depends on the camera must keep working while frozen (`alwaysUpdate: true`).
- When `ctx.isCapture` is true, do not hijack the camera, show modal UI, or wait for user input.
- Report custom particle counts with `ctx.stats('extraParticles_<team>', fn)`. Expose useful tunables and triggers through `ctx.control(...)`; the sandbox panel lists them automatically.
- If the time of day or season is jumped (`time:set`, `season:changed`, or a discontinuous change in `world.hour`), settle your simulation into a plausible state for the new time promptly. Captures and cinematics rely on this.

## Quality bar

The phase 1 screenshots in `captures/phase1/` show the starting point: smooth blobby cliffs, flat lighting, toy-like towers with identical window grids, lollipop trees, a brick-box Great Hall. The user explicitly rejects that look and values a breathtaking core over a long checklist.

- Judge your work only from rendered captures that you actually open and look at. Run several rounds of capture, critique, fix.
- Look for the usual procedural tells: uniform repetition, razor-sharp unbevelled boxes, axis-aligned placement, flat albedo, visible tiling, missing contact/occlusion, oversaturated colour, uniform density, objects floating or intersecting, scale that reads as miniature.
- Physically plausible albedo (weathered stone mostly around 0.08-0.25 linear, fresh snow no higher than about 0.85), roughness variation, bevels that catch light, grime in cavities, wear on edges.
- Bake expensive procedural texture detail into generated textures at load time where that is cheaper or better than per-pixel noise. Generating textures with code (canvas, typed arrays, compute) is encouraged.
- Restraint with glow. Warm candle amber, aged gold, moonlight silver. No neon purple.
- Be honest in your final report. Separate what is fully implemented, approximated, and missing.

## Shared contracts added for phase 2

### Interior ownership
`src/world/ownership.js` exports `roomOwner(room)`, `doorOwner(door)`, `stairOwner(stair)`. Import it from `../../world/ownership.js`.
- halls: great_hall, entrance_hall, high_table_chamber, hero_study, the four `*_common` rooms, all 28 `*_dorm_N` rooms, the marble staircase, and door leaves touching any halls room.
- enchanted: the five `ror_*` forms in `plan.pockets.ror`, the ror door and tapestry inside `ror_corridor`, plus portraits and armour placed on walls throughout the castle.
- core: every other room, door and stair, including `stair_well` and `ror_corridor`.

Each owner builds floor, walls, ceiling, window reveals up to the castle's wall depth, colliders, lights and furniture for its rooms. For a connecting passage (`door.via`) between owners, the door owner builds the passage. `interiors` (core) calls `castle.releaseShellCollision(id)` for every building that has interiors; halls also calls it for its own buildings.

`interiors` service (core) must forward `isBuilt`, `getSeats`, `getSpawnPoints`, `setDoor` to the `halls` service when `roomOwner`/`doorOwner` says so. `halls` implements the same four methods. Both listen to `door:open` / `door:close` for their own doors and emit `door:changed`.

Seats: `{ pos:[x,y,z], yaw, kind:'bench'|'chair'|'stool'|'sofa'|'bed'|'floor'|'stand', house? }`. `pos` is the point on the floor directly below the sitter's pelvis; `yaw` follows the plan convention (forward = (sin yaw, cos yaw)). Add `height` (seat height above pos, default 0.45).

Keep nav paths walkable: do not put colliders or large furniture across `ctx.nav` edges inside your rooms. If you must reroute, add or reconnect edges through `ctx.nav`.

Wall slots for portraits and armour: enchanted chooses placements from plan geometry and avoids doors and windows. To limit clashes, enchanted publishes `portraits.slots()` and `armour.slots()` returning `[{room, pos, normal, width, height}]`, and loads at `order: 35` (before interiors at 40 and halls at 42) so that core and halls can query `ctx.services.get('portraits')?.slots?.()` during their own init and keep tall furniture off those spots. Enchanted must compute slots from the plan alone.

### Interaction payloads
Use the standard kinds and actions from WORKSTREAMS.md.
- `ignite` / `extinguish`: candles and torches; keep `state.lit`.
- `levitate` `{source, spell}`: owner releases the object to magic control. `move` `{position:[x,y,z], yaw?, rotation?:[x,y,z,w]}`: owner places the object there immediately. `release` `{velocity?:[x,y,z]}`: magic has let go. The object keeps its own 3D state wherever it ends up. If the `physics` service exists the owner may hand the body to it; otherwise the owner drops it to the floor below with `collision.groundHeight`. Owners of movable props register `position` as a function.
- `break` / `repair` on kind `breakable`; keep `state.broken`.
- `open` / `close` / `unlock` on `door` and `secret`; keep `state.open`, `state.locked`.
- `use` for generic player interaction, with a short `prompt` string (Chinese and English, e.g. `'开门 Open'`).
Provide a healthy number of interactables in the Great Hall, common rooms, library, classrooms and hero_study.

### Magic spell ids
`lumos`, `nox`, `incendio` (ignite candles in sequence), `accio` (books fly out), `levioso` (levitate), `reparo`, `alohomora` (open hidden doors), `patronus` (original guardian animal), `ventus` (local wind), `tempestas` (change weather; `opts.weather`), `lumina` (particles), `runes` (draw volumetric runes).
`magic.cast(spell, {origin, dir, target, source, ...opts})`. `magic.spawnLight({position,color,intensity,radius,life})`.
Handle `magic:letter` `{path:[[x,y,z],...], duration}` by flying a glowing letter along the path, and expose `magic.letter` → `{position, active}`.
Handle `fx:burst` `{kind, position, color}` with kinds at least `sparkle`, `dust`, `splash`, `embers`, `poof`, `shield`.

### NPC staging
`npcs.stage(name, opts)` arranges a scene for cinematics and returns a handle `{release()}`. Names: `feast` (several hundred students seated in the Great Hall), `class_change` (crowds pouring through the stair well and corridors), `courtyard` (busy courtyards), `study` (a student reading at anchor `hero_window_seat`), `clear` (remove crowds near `opts.position`). `npcs.get(id)` returns at least `{id, name, house, year, role, position, forward, state, goal, room, path}`.
The student at `hero_window_seat` should be present by default in the evening and night.

### Creatures staging
`owl:flyby` `{near, dir, target?}`; `owl:deliver` `{room, count}`; `creature:spawn` `{kind, position, yaw?, script?, duration?}` where `script` may be `sleep`, `idle`, `flyby`, `perch`, `cross`. `creatures.spawn(kind, o)` returns an id. A cat sleeps at anchor `hero_cat` by default.
`owls.get(id)` → `{id, position, forward, velocity, state, carrying}`. Add `owls.possess(id)` / `owls.release(id)` / `owls.steer(id, {dir, speed, flap})` so gameplay can drive an owl in OWL mode.
`squid.appear({position, mode})`. Ghosts: `ghosts.list()`, `ghosts.summon({position, path})`.

### Boats
`boats.list()`, `boats.getPose(id)` → `{position, yaw, forward, velocity, seat:[x,y,z], bow:[x,y,z]}`, `boats.board(id)`, `boats.leave()`, `boats.steer(id, {throttle, turn})`, `boats.launch(route, opts)` where route is `'boat_crossing'` or an array of points and opts `{speed, lantern, startAt}` (startAt 0..1 along the route); returns the boat id. `boats.fleet(n, route, opts)` launches a small fleet of lantern boats.

### Atmosphere
`atmosphere.strike(o)`, `atmosphere.meteor({count, dir})`, `atmosphere.addFootprint(pos, yaw, size)`, `atmosphere.setCloudSea(k)`, `atmosphere.setGrade({...})` for cinematic grading overrides, `atmosphere.setQuality(level)`.
Lightning with `hold` seconds keeps the bolt visible (useful for freeze tests).

### Audio event names
Emit `audio:play` `{name, position?, volume?}`. Names: `bell`, `door_open`, `door_close`, `door_locked`, `thunder`, `stair_move`, `stair_grind`, `owl`, `wings`, `splash`, `oars`, `fire`, `magic_cast`, `magic_chime`, `lumos`, `ignite`, `page`, `book_fly`, `shatter`, `repair`, `secret_open`, `armour`, `ghost`, `crowd`, `chatter`, `footstep_stone`, `footstep_wood`, `footstep_grass`, `footstep_snow`, `train_whistle`, `knock`, `whoosh`, `cat`, `squid`. Audio must tolerate unknown names. Gameplay also derives ambience on its own from world state and the standard events.

### Input ownership
- Global: `Space` freeze, `Period` step, `F3` stats, `F9` screenshot.
- Gameplay: number keys `Digit1`-`Digit8` for modes, `KeyW A S D Q E C R`, `ShiftLeft`, `Backquote` (slow; replaces `ControlLeft`, which triggered browser shortcuts), `Tab`, `KeyM` map, `KeyH` help, `KeyP`, `KeyO`, `KeyI`, `Escape`, `Enter`, `KeyT KeyN KeyJ KeyV`, `F2`, `F4`, `F8`, and the mouse wheel. `KeyE` interacts in explore mode.
- Letter (`gameplay-letter`): `F6`.
- Magic: mouse buttons, `KeyL KeyF KeyG KeyB KeyX KeyZ KeyK KeyY KeyU`, and `BracketLeft`/`BracketRight` to cycle spells.
- Gameplay calls `magic.setEnabled(bool)` and may call `magic.select(spell)`; magic implements both.

## Handoff
Before finishing, write `docs/status/<team>.md`: what is implemented, what is approximated and how, what is missing, the public service/event/control API you added, viewpoints worth looking at, measured cost, and known issues. List any notable artistic inventions there too.

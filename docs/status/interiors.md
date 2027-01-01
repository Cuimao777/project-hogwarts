# Interiors status

Module `src/modules/interiors/` (order 40, `alwaysUpdate: true`), services `interiors` and `stairs`. It builds every room, door and staircase that `src/world/ownership.js` assigns to `core`.

| Census (`interiors.report()`) | Count |
|---|---|
| Rooms built | 941 of 962 planned; the other 21 filler rooms were merged into neighbours |
| Rooms reachable on foot from `entrance_hall` | 940 / 941 |
| Named rooms reachable on foot | 62 / 63 (`chamber_of_secrets` is reached only through its scripted passage) |
| Staircases built and walkable | 141 / 141, in 312 flights |
| Moving / hidden / conditional / trick stairs | 10 / 7 / 2 / 2 |
| Rooms with bespoke dressing | 55, plus the Tower of Stairs |
| Rooms furnished procedurally | 885 |
| Doors | 571 leaves (23 secret, 1 locked, 13 exterior), 343 open archways, 23 shared with `halls` |
| Seats | 9,507, of which 364 are for teachers |
| Interactables | 6,668 (2,119 candles, 851 torches, 827 books, 663 movable props, 1,466 breakables, 141 switches, 30 fixtures, 571 doors) |
| Nav edges walked with `collision.moveCharacter` | 2,437 passed, 0 failed |

Layout of the code: `core/` (geometry, textures, materials, effects), `layout/` (cleanup, links, stairs, nav, collision), `fabric/` (shells and stair meshes), `kit/` (props and fixtures), `runtime/` (streaming, doors, items, stairs service, tests), `packs/<name>/` (content).

## Implemented

### Tower of Stairs
- Balustraded galleries on 16 levels above the ground floor, 81 arcade bays, 46 hanging lanterns, torches, house banners, tall traceried windows and an octagonal ribbed vault. The ground floor has a cloister, a carpeted entrance flight and an inlaid compass floor.
- 35 straight, curved and landing-split stone flights with ribbed or stepped undersides. Warm lamplight at the bottom gives way to daylight from the upper windows.
- The s4 camera rail, the way out through `w_stair_exit` and the cinematic rise are clear of geometry. Wall dressing avoids portrait slots; the enchanted layout hangs 465 there.
- About 590k triangles (265k at low detail), 1,419 static and 62 dynamic colliders, 230 nav nodes.

### Moving staircases
- Nine flights in the well: three pivot on a turntable (`grand_1`, `grand_4`, `grand_8`), two swing about their midpoint (`grand_3`, `grand_6`) and four rise a storey (`grand_2`, `grand_5`, `sweep_3`, `sweep_6`). The tenth is `swivel_stair`, whose upper turn winds down into the lower one.
- A move takes 6.5 to 8 s: unlatch and lift, a slow start and long braking run, then docking with a small rebound. Dust falls from the edges and bursts at both ends, flank runes glow, and `stair_grind` and `stair_move` are timed to the motion.
- Kinematic colliders, side guards and end stops carry riders (at most 0.01 m drift in tests). Iron gates close empty landings, and a player can summon a flight from one.
- The nav edge is disabled with state `moving` during travel and reconnected with new endpoints on arrival. A route from the ground to level 16 exists even while every flight is in transit.
- Flights move by themselves about every 14 s (at most three at once) and on `stairs:move`. Automatic motion is off in capture mode.

### Trick, conditional and hidden stairs
- `trick_stair` and `rickety_stair`: three treads vanish, the player drops 0.6 m, is held for about 1.5 s and is lifted out. NPCs pass normally.
- `friday_stair` switches branch on Fridays through iron gates and a seven-day dial. `moon_stair` opens only at night. Both toggle nav, settle on time jumps and never shut a player in.
- `gargoyle_stair` is an escalator that carries the player up at 1.25 m/s.
- 17 secret doors (tapestries, stone slabs, sliding panels, bookcases, a kitchen dresser, moon doors) guard the seven hidden stairs and four attic entrances.
- Six secret passage entrances: the one-eyed witch, Gregory the Smarmy, the caved-in mirror and three unnamed ones. The serpent tap in Myrtle's bathroom leads to the Chamber of Secrets and a round door there leads back.

### Fabric and layout cleanup
- `layout/solve.js` turns the plan skeleton into a buildable layout. Overlapping rooms are resolved by priority (other owners, the well, towers, hero rooms, named rooms, corridors, filler): 200 rooms clipped, 21 absorbed, 11 split, 25 opened onto a neighbour.
- 121 walls carved where paths cross them, 197 passages re-planned (184 routed, 13 direct), 41 doors moved, 98 impractical links dropped and their nav edges disabled, 6 stairs re-housed inside their buildings. Any room left isolated is reconnected. 437 junction nodes on corridor spines let walkers turn straight into doorways; across 1,864 sampled routes this cut hairpin turns from 1,264 to 231 and average length by 11%.
- Shared partitions are about 0.4 m thick. Corridor faces stay on the plan line so portraits sit flush.
- Floors, walls, reveals and ceilings (rib, groin and barrel vaults, domes, beams, coffers, radial and roof timbers) with plinths, cornices, moulded architraves, columns with capitals and worn treads. Four hero classrooms and the hospital wing gained a second storey at the expense of filler rooms above.
- Outside the well, stairs are built as 56 helical, 46 dog-leg, 2 straight and 2 tunnelled staircases, styled for the plan's spiral, wooden, stone, narrow and sweeping kinds.
- 36 GPU-baked procedural texture layers with roughness, normals and cavity occlusion. All materials use `interior: true`.

### Streaming and collision
- Each room, passage and stairwell is a cell. Cells are generated on demand, chosen through doorways and sightlines (closed doors block what lies beyond), and evicted beyond 140 resident cells. From outside, rooms behind see-through windows stream in within 70 m, or 126 m for hero rooms.
- Hero rooms within about 60 m are prebuilt. For 38 of the bespoke rooms geometry generation is spread over frames, and so is mesh preparation for all rooms. During normal movement a hero room that is not ready yet appears a few frames late unless the camera is inside it. The low and medium quality presets shorten streaming ranges, and low bakes textures at half resolution. Heavy sunlit rooms cast shadows from a simplified proxy, and shadow-only lids keep sunlight out of sealed rooms.
- Structural collision (about 22,500 boxes and 5,300 analytic surfaces) and nav exist from load. Furniture colliders, seats and spawns are computed without geometry: at load for named rooms, on first query or in the background for the rest. They persist after a room is evicted.
- `castle.releaseShellCollision` is called for every furnished building. Streaming follows `requirement.viewFocus` inside the Room of Requirement.

### Hero rooms
- **Library:** lierne vault, towering oak stacks, walkable gallery, six rolling ladders, green reading lamps, astronomical clock, 93 seats, 80 levitatable books. **Restricted Section:** caged stacks, chained books, a rattling tome, and a gate and rope that follow `door_restricted`.
- **Headmaster's office:** round room under a starry dome, armillary chandelier, 23 animated silver instruments, Pensieve, phoenix, Sorting Hat, mezzanine, and a dressed arrival for the spiral stair.
- **Potions and dungeons:** vaulted classroom with specimen jars and glowing, fuming cauldrons; office and locked store; three corridors; deathday party, second lab, duelling hall, cells, anatomy theatre, ossuary and crypt.
- **Classrooms:** Defence (hanging dragon skeleton, gallery, detectors), Charms (tiered benches, floating feathers), Transfiguration (half-changed objects, a morphing showpiece), Runes (rotating rune rings, standing stones), Divination (drapes, teacups, crystal balls), Classroom Eleven (enchanted forest), Astronomy, History, Arithmancy and Muggle Studies, with offices for the staff.
- **Hospital wing** with 20 beds under a hammerbeam roof, and the matron's office. **Prefects' bathroom** with 88 jewelled taps, foam and a mermaid window. **Staff room** with 34 mismatched chairs, a boggart wardrobe and talking gargoyles. **Myrtle's bathroom.**
- **Kitchens:** four 58 m tables under the house tables, hearths with spits, walls of copper pots and 62 self-working utensils. Cellars, the pear door, the barrel entrance and the Hufflepuff tunnels.
- **Owlery:** open windows, timber roosts, straw, droppings and 330 `interiors.roost_N` anchors. **Clock room** with a working movement and dials that follow the world clock. **Belfry** with five bells that swing on `bell:ring`. Astronomy deck instruments.
- **Trophy room**, **ror_corridor** (door and tapestry bays kept bare), **fat_lady_corridor**, armour gallery, antechamber, Mirror of Erised classroom, Filch's office and the trapdoor room.

### Filler rooms
113 archetypes across classroom, office, study, quarters, store, cellar, gallery, disused, attic, corridor, landing and tower room, with 240 dedicated props and 14 palettes. Neighbours get different archetypes and each building favours fitting themes. A room builds in a few milliseconds with a median of roughly 15k triangles. Living quarters get denser furnishing, rugs over bare floor and stronger practical lights; corridors carry more wall furniture, votive niches, banners and lamps. Classrooms with 150 m² of usable floor seat 28 or more and every classroom has a teacher seat.

### Lighting, doors, interaction
- Torches, sconces, lanterns, chandeliers, candles, braziers and hearths follow each room's `lightGroup`. Only lights of visible cells within about 70 m are submitted. Corridors use spaced pools of warm light.
- Door leaves have colliders, open when the player or an NPC approaches, on `door:open` and through `setDoor`, and close again behind them. Secret and locked doors need the player to interact or cast a spell.
- Candles and torches (`ignite`, `extinguish`), books and chairs (`levitate`, `move`, `release`, `repair`), jars and vases (`break`, `repair`), doors and secrets (`open`, `close`, `unlock`) and generic `use` switches with bilingual prompts.

## Approximated
- Secret passages are short tunnels followed by a fade and teleport. The six outdoor ones are one way.
- `friday_stair` changes route with gates; the stair itself is fixed. Swivel stair segments shrink away as they wind down.
- Five of the moving flights travel to another landing on the same level, because a rigid flight cannot reach the plan's alternate level with its foot fixed. `stairs.move(id, planAlternate)` maps the plan id onto that landing, and `stairs:moving` / `stairs:settled` report the real landing id.
- Stair collision is smooth ramps or analytic helices under the visible treads.
- The prefects' bath is a raised basin with shader water and a collider that keeps players out. Dungeon puddles and pools are glossy surfaces.
- 19 windows exist on the inside only, in the hospital wing, Myrtle's bathroom, McGonagall's study and the Charms, Transfiguration and Runes classrooms. Windows that are not see-through show lit glazing.
- Released objects fall with simple gravity and bounce and settle upright. Broken objects become a shard pile. Item state resets when a room is evicted or time jumps.
- Interior bounce light and light shafts are per-room shader terms and layered cards.
- The Chamber of Secrets has a colossal carved face and serpent heads on its pillars, but lighter dressing than the other hero rooms.

## Missing
- No entrances for `passage_willow` (outdoors) or `passage_hogshead`.
- Seven named passages use procedural dressing: `forbidden_corridor`, `charms_corridor`, `east_wing_corridor`, `deep_stair_foot`, `slytherin_threshold`, `slytherin_passage_w`, `slytherin_passage_e`.
- The five cellar archetypes are unused in practice, since every underground room they fit has bespoke dressing.
- Seven exterior doors in the plan were dropped because they clash with other openings or lead into another building.
- Galleries inside hero rooms are walkable but have no NPC nav.

## API

### `interiors`
```
isBuilt(room)  getSeats(room)  getSpawnPoints(room)  setDoor(id, open, {instant})  getDoor(id)   // forwarded to halls
listDoors() -> [{id, open, secret, pos, room}]     openAllDoors(on)
getFires(room?) -> [{position, room}]
isVisible(room)  windowLive(windowId)              // is geometry drawn right now
roomAt(pos)  current  rooms(kind|'hero')
getView(room, i)  goto(room, i)  refresh()  forceLight(v|null)
walkTest(from, to, {foreign, fallback, secret})  walkAll()  majorRooms()  walkMajor({from, rooms})
report()  info()
owleryFurnished  ringBells(kind, duration)
stairWell.info()  stairWell.movers()  stairWell.pose(id, u)   // u < 0 releases
special.secrets() .tricks() .triggerTrick(id) .passages() .escalators() .setEscalator(id, on) .state() .override({weekday, night}|null)
```
Seats follow the PHASE2 format and may carry `teacher`, `role: 'teacher'` or `staff`. `getSeats('stair_well.N')` filters by level. Movable items expose `getRotation()`, `halfExtents` and `home`. Door items carry `width`, `height` and `normal`, and floor colliders carry `surface`.

### `stairs`
```
list({moving, kind, hidden})  get(idOrKey) -> {id, key, state, target, from, targets, moving, hidden, trick, conditional, position}
move(id?, target?)  moveMany(count, {position})  freezeAll(bool)  frozen  setAuto(bool)  reset()  count()
```
`state` is `idle` or `moving` for movers, `fixed` for plain stairs, and `open`, `closed`, `diverted`, `rising` or `stopped` for gated stairs and the escalator. `target` may be a node id, an index into `targets`, or the plan's own `b` or alternate id.

### Events and controls
- In: `quality:changed`, `stairs:move {id?, ids?, count?, target?, position?}`, `stairs:freeze {frozen}`, `door:open`, `door:close`, `bell:ring`, `time:set`, `season:changed`.
- Out: `stairs:moving`, `stairs:settled {id, key, from, to, duration}`, `door:changed {id, open}`, `passage:used {id, from, to}`, `bell:ring`, `owl:summon`, `audio:play`, `fx:burst`.
- Controls (`interiors.*`): `gain`, `bounce`, `day`, `haze`, `range`, `interval`, `autoStairs`, `freezeStairs`, `moveStairs`, `autoDoors`, `openDoors`, `allLit`.
- URL: `intlight=1`, `intonly=a,b`, `intpacks=a,b`, `inttex=512`. Stats: `extraParticles_interiors`, `interiors_cells`, `interiors_lights`.

## Viewpoints
`s4_bottom`, `s4_mid`, `s4_exit`, and `interiors.goto('stair_well', 0..4)`. Every bespoke room has `int_<room>` and often `int_<room>_1`, `_2`. Worth seeing: `int_library` (21:00), `int_headmaster_office` (21:00), `int_potions_classroom`, `int_clock_room`, `int_divination_classroom`, `int_classroom_eleven`, `int_prefects_bathroom`, `int_kitchens`, `int_restricted_section`, `int_astronomy_classroom`. Captures are in `captures/interiors/`.

## Measured cost
RTX 5080, 1920x1080, `--modules interiors`. Whole-frame GPU time including the renderer's own passes, 10th percentile because other teams shared the GPU.

| View | GPU ms | Draws | Triangles |
|---|---|---|---|
| Well, bottom | 2.4 to 2.5 | 379 | 0.56M |
| Well, middle | 2.6 | 294 | 0.54M |
| Library | 3.1 | 335 | 0.92M |
| Potions classroom | 2.8 to 2.9 | 338 | 0.38M |
| Headmaster's office | 3.5 | 312 | 0.28M |
| Dungeon corridor | 2.7 | 281 | 0.35M |
| Keep corridor | 2.3 to 2.6 | 258 | 0.34M |

- CPU: under 0.1 ms per frame when idle, 0.15 to 0.75 ms on average while walking and streaming.
- Load: 3.7 to 5 s. VRAM: about 400 to 770 MB depending on what has been visited.

## Verification
- `node tmp/interiors/final_walk.mjs`: 79 of 80 routes walked in the engine from `entrance_hall` (18.8 km). The Chamber of Secrets is skipped. Stretches inside `halls` rooms are skipped in that run.
- After the corridor junctions were added, 16 of 16 routes passed in the engine with `halls` loaded, walking the stretches through `halls` rooms too, and all 2,437 edges passed.
- The round trip between Myrtle's bathroom and the Chamber of Secrets was checked in live gameplay (`tmp/interiors/chtest.mjs`).
- `node tmp/interiors/r2/stairtest.mjs` (full world): all 10 moving stairs accept their plan alternate. Moving three busy flights during a class change affected 95 NPCs: 61 chose to wait, 21 to detour and 12 to grumble; 33 had rerouted within 6 s and none was routed across a moving flight. A player standing on four flights was carried 1 to 12 m with no measurable drift.
- All 29 boundaries with `halls` rooms are walkable in both directions, including `door_667`.
- `node tmp/interiors/well/test.mjs` and `node tmp/interiors/special/t.mjs` cover the well and the special stairs.
- `node tools/capture.mjs --modules interiors --strict` exits cleanly.

## Known issues
- Seventeen bespoke rooms, mostly dungeons, still generate their geometry in one step, and a few sliced rooms keep one long section. On five simulated walks the worst frame fell from 32–199 ms to 11–73 ms and frames over 20 ms fell from 28 to 9 (`tmp/interiors/r2/stream.mjs`, measured on a busy machine).
- The library and headmaster's office exceed the 3 ms guidance when the whole frame is counted.
- `s4_bottom` is crowded; the top of the shaft shows through a narrow opening.
- 19 see-through castle windows have no matching interior opening and keep the impostor. Six back onto the corners of connecting passages, six straddle a room corner, two overlap 4 m arches, four back onto spiral stair shafts and one meets a round landing obliquely. An opening on our side would have to be shifted away from the facade opening or cut into a doorway, so they were left closed.
- Some NPCs may still double back at doors in irregular corridors and inside rooms with a single nav node.
- Auto-exposure flattens dark rooms such as the Restricted Section and the dungeons.
- Portraits overlap the lower `trick_stair` gate and the upper `cellar_secret` gate. The gallery rail in the headmaster's office crosses the lower edge of the upper portraits.
- Animated ladders, open gate leaves and some decorative gates lack matching collision.
- The `classes2` pack keeps about 170 MB of painted textures once visited.
- The well adjusts the renderer's private room record through `atmosphere._debug`. `castle/core/link.js` reads `interiors._world`; `isVisible` and `windowLive` are the public replacement.

## Inventions
The turning and rising flights with glowing runes and summonable landings; the swivelling screw stair and the seven-day dial; the library's astronomical clock and orrery; the rattling tome under an iron canopy; the armillary chandelier; the working clock movement; the fire-breathing dragon skeleton; the morphing transfiguration showpiece and the rune rings; the duelling hall, anatomy theatre, ossuary and founders' crypt; the feast bell that lifts courses through the kitchen ceiling; the colossal face in the Chamber of Secrets; the turning House Cup; the arithmancy engine.

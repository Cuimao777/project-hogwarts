# halls: Great Hall, Entrance Hall, common rooms, dormitories, window study

Module `src/modules/interiors-halls/` (order 42), service `halls`. All 36 rooms owned by `halls` are built: `great_hall`, `entrance_hall`, `high_table_chamber`, `hero_study`, the four `*_common` rooms and the 28 dormitories, plus their doors and the marble staircase.

Captures are in `captures/halls/` (1920x1080, full world). Most room shots there were taken with nearby crowds cleared; `hall_feast*`, `*_with_students` and the study window shots include NPCs.

## Ceiling sky follow-up
The shots this pass replaced are kept in `captures/halls/before_sky/`. New shots: `hall_day_window`, `hall_sunset_window`, `hall_dawn_ceiling`, `hall_dusk_ceiling` and `hall_lightning_ceiling`.
- **Sky.** `hall_sky.js` no longer paints its own sky. It samples the renderer's sky (`skyClear`, `skyClouds` / `rxCloudPano`, `skyRadiance`) through a wide fisheye that lifts the lower sky into the vault. Sky at 4° outdoors appears at about 15° indoors, and 46-49° appears at 65°. At golden hour and dawn the dome also leans gently toward the sun, so the glow keeps the real sun's bearing. Grading is limited to exposure, contrast, saturation and a light warm/cool split. Colours, cloud cover, cloud positions and transitions follow the outside world.
- **Transitions.** Toward night, overcast, fog and the cloud sea the bend relaxes smoothly to zero. Where the bend is under about 4°, clouds blend into the full-resolution traced buffer. Stars and the moon stay in their true places.
- **Hall light.** Golden hour is still warm. The fill now keeps more of the cool sky overhead and the warmth sits mainly in the directional key, which follows the real sun's bearing. Reflections and dissolving stone take their colour from the real sky.
- **Lightning.** The procedural cell pattern is gone. A directional glow around the strike is shaped by the contrast of the storm clouds in the frame, and is applied in the same frame as `world.lightning.flash`.
- **Window seat.** The green cushion that hid the reader's lap now rests further along the wall behind her. Crowd routing around the dais uses `npcs.wrapHallRouter`.

## Polish pass
Captures from before this pass are kept in `captures/halls/before/`; the refreshed shots replace them in `captures/halls/`. `hall_candle_closeup`, `hall_sunset_ceiling` and `study_cat` are new. The API, seat layout and room composition are unchanged.
- **Study anchors.** `hero_fireplace` and `hero_cat` now sit in view of `s3_window`, where the fireplace and cat already stood. Marmalade, placed by the creatures team, is the only cat and sleeps on a low cushion at floor height.
- **Candles.** 2,100 candles form a two-tier canopy over the tables, in drifts with gaps. The canopy starts at 3.3 m, with about 25 lower accents from 2.6 m. Length, thickness, lean and flame size vary, distant flames soften, and the upper vault is mostly clear. Near candles show light scattering through the wax and a teardrop flame with a faint blue base.
- **Vault.** Fewer, slimmer ribs that dissolve sooner along a longer tail. They withdraw further in the starlight mood. Each wall now dissolves along one continuous skyline, so no masonry floats free.
- **Sky.** Lightning rakes in from one side in window-shaped shafts. The painted sky from this pass has since been replaced (see above).
- **Night lighting.** Stronger, warmer pools over the tables, deeper shadow in the aisles and on the upper walls, and less haze.
- **Common rooms.** Slytherin is darker, with caustics gathered near the windows, deeper emerald and warmer candle accents. Hufflepuff sunbeams are about 60% lighter. The 'Dormitories' sign in Gryffindor is gone.
- **Cost.** Shaders compile while textures bake, the vault's two passes share geometry, and there are fewer ribs and candles. Savings are small, roughly 10 MB of VRAM.

## Implemented

### Shared
- 32 GPU-baked tileable PBR textures (ashlar, flagstone, wood, cloth, velvet, leather, tarnished metal, marble, damask, carving, quilt, tartan and more) and 35 painted artworks (heraldry, banners, rugs, tapestries, star charts, manuscripts), painted in background workers. Several rooms add their own painted art. All surfaces use `interior: true` materials.
- Bevelled, turned and upholstered furniture built from a shared modelling kit.
- Layered hearth fire with embers and heat shimmer, torch flames and candle flames that lean in local wind.
- 1,366 seats and about 630 interactables (candles, torches, books, goblets, movable chairs, breakable vases and jugs, sittable seats), spawn points and colliders in every room. Colliders are tagged `halls:<roomId>` and floors carry a `surface` for footsteps.
- 38 working doors. Ordinary doors open on approach; secret doors need interaction, `setDoor` or Alohomora. `front_doors` and `great_hall_doors` start open.
- Lights follow each room's light group. Common rooms and dorms keep a low floor level, and `hero_study` stays fully lit at night.
- Distance culling in three tiers (shell, furniture, detail). `hero_study`, the Great Hall and Ravenclaw stay visible from outside at 220-320 m. The castle reads `debug.byId` / `tierVis` to swap its window impostors.
- Eleven walk tests across the seams with core interiors passed, including both tower stairs.

### Great Hall
- Clustered piers, deep multi-order pointed arcades, blind tracery, carved corbels, a corbelled gallery, and splayed reveals for every plan window. The owl clerestory openings are clear and carry perch anchors.
- Stone-to-sky dissolve: an open vault of a few transverse arches fades toward the crown into `enchanted_ceiling`. Upper walls darken and dissolve along a continuous skyline that holds the west clerestory and rises over the end windows.
- Four house tables with 512 bench seats tagged by `house`. Stepped dais with 19 staff chairs (`staff: true`), including a gilded headmaster's chair and an oversized gamekeeper's chair.
- Woven banners, four gem hourglasses and four monumental fireplaces.
- About 3,060 instanced pieces of gold and silver tableware, jugs and food, with separate breakfast and dinner menus. Food appears at mealtimes and when a crowd of NPCs is eating.
- 2,100 floating candles in a layered canopy, with individual drift, lean, wax drips and teardrop flames. They react to air currents, `wind:gust`, the owl post and the main doors. Dimming snuffs them in a ragged wave.
- Lighting: about 65 candle clusters, downward pools over the tables, up to 24 per-candle lights near the camera and a baked irradiance volume. About 140 lights in total.
- Sky influence: cool by day, golden at sunset, blue at night. By day `hall_sky.js` shows the renderer's sky through a wide fisheye, and at golden hour draws the sun-side horizon up into the vault. Lightning is applied in the same frame as `world.lightning.flash`.
- The `candle_galaxy` rail is clear. Nav paths and crowd routing go around the tables and dais.

### Entrance Hall and chamber
- Flagstones with a compass medallion, wall torches, an 8 m marble staircase with balustrades, runner and walkable balconies.
- Four 6 m gem hourglasses in side niches, linked to those in the Great Hall.
- Iron-bound oak front doors and traceried Great Hall doors that swing open.
- The chamber behind the high table has a fireplace, a dense hang of portraits, armchairs and a hidden sliding panel to the servants' stair.

### Common rooms
- **Gryffindor** (70 seats): large hearth with a gilt lion panel, squashy armchairs, chesterfields, tapestries, layered rugs, chess, gobstones, homework clutter. The Fat Lady portrait swings open onto a round hole.
- **Slytherin** (70 seats): low rib-vaulted dungeon, green lamps on chains, carved serpent chimneypiece, skulls. Animated caustics are projected through each window and fade toward the inner wall, and the windows show the real lake. A hidden stone slab slides into the wall.
- **Ravenclaw** (50 seats): star-painted dome, tall arched windows, sculpted marble Rowena, bookcases, astrolabes, telescopes and a turning orrery overhead. The eagle knocker asks a riddle and the door opens itself for players and NPCs.
- **Hufflepuff** (44 seats): round timber-domed burrow, badger-carved mantel, about 120 plants, copperware, round doors and warm sunbeams with shadowed pools.

### Window study
- Composed for `s3_window`: fireplace at `hero_fireplace` on the back wall, a cat cushion at `hero_cat`, window seat exactly at `hero_window_seat`, books and candles throughout.
- Desk top exactly at `study_desk` height. Quill with individual barbs in a brass inkwell, handwritten parchment with wet ink, and a burning candle at `study_desk_candle`. Use `camera.near` of about 0.02 for close-ups.

### Dormitories
One instanced template per house, mirrored and varied between rooms, 209 beds in total (`kind: 'bed'`, yaw from head to foot). Gryffindor and Ravenclaw have 10 four-posters each, Slytherin 4-6, Hufflepuff 5 wooden beds.

## Approximated
- **Ceiling sky.** In fair daylight the ceiling shows the real sky with its directions remapped, so clouds sit higher than they do outside. Remapped clouds come from the renderer's 768x384 panorama. At golden hour the clear sky is lifted further than the clouds in front of it. Overcast, storms and the night sky are shown unchanged.
- Candle light is aggregated. Shadows from the ceiling key light, lightning and tables are analytic masks. Moonlight direction is steered for composition.
- Distant candles are thinned so the far end of the hall stays legible. Looking steeply up, nearby candles are thinned and shortened.
- Sun through stained glass is broken up by an invisible shadow lattice.
- While the camera is in the Great Hall, `atmosphere.tune.indoorDust` is scaled to 0.15-0.5 and restored on leaving.
- Slytherin caustics and Hufflepuff sun pools are screen-space projections. Hufflepuff beams use fixed directions.
- Passwords and riddles are a single interaction with a subtitle. The Fat Lady is a still painting. Chess and clocks only play a sound.
- Hourglass fill changes in steps. Dropped props fall straight down and settle upright.
- Rooms are culled by distance. All geometry is generated at load.
- Without `water` or `interiors`, stand-in lake life and short corridors are drawn.

## Missing
- The Great Hall galleries are decorative and unreachable.
- Bed curtains cannot be drawn. The broom cupboard and door wicket are decorative.
- One shared stair serves each tower, as in the plan.
- Three windows that collide with stairs or a door have no interior opening (w0124, w0125, w0242).

## API
Service `halls`:

| Member | Description |
|---|---|
| `isBuilt(roomId)`, `rooms()` | Whether a room exists; list of built rooms. |
| `getSeats(roomId)`, `getSpawnPoints(roomId)` | Seats `{pos, yaw, kind, height, house?, staff?}` and spawns `{pos, yaw}`. |
| `setDoor(id, open=true, {instant?})`, `getDoor(id)`, `listDoors()` | Door state `{id, open, locked, secret, t, pos, position, room}`. Extra ids: `ravenclaw_door`, `ent_servants_door`, `<house>_dorm_N_door`. |
| `setMood({candles, sky, fade})` | 0..1 levels for the Great Hall, `fade` in seconds. `{auto:true}` or `null` restores automatic control. Low candles with high sky also draw the vault ribs back. |
| `getMood()` | `{candles, sky, target:{candles, sky}, auto, feast}`. |
| `setFeast(on)` | `true`, `false`, `'breakfast'`, `'dinner'`, or `null` for the schedule. `isFeast()`, `getFeast()`. |
| `setHousePoints(house, v)`, `getHousePoints(house?)` | 0..1 or 0..500. Also accepts an object of houses. |
| `gust(strength, dir)` | Stir the candle canopy. |
| `getFires(roomId?)` | Lit hearths `[{position, room}]`. |
| `getView(roomId, i?)`, `getRoomLevel(roomId)`, `getHallInfo()`, `stats()` | Suggested camera and diagnostics. |

Events: listens to `door:open`, `door:close`, `halls:mood` (same payload as `setMood`), `halls:setFeast`, `wind:gust`, `owl:deliver`. Emits `door:changed`, `halls:feast {on, meal}`, `portrait:say`, `audio:play`.

Movable interactables expose `getRotation()`, `halfExtents` and `home`.

Controls: interior light gain, automatic doors, open all doors, hall candles, sky light, dim to starlight, automatic mood, feast, gust, candle drift, candlelight strength, four house point sliders.

Stats: `extraParticles_halls`, `hallsRooms`. URL `?halls=great_hall,hero_study` builds only those rooms.

## Viewpoints
- Plan views: `great_hall`, `great_hall_ceiling`, `s2_candles`, `s2_sky` (with `setMood({candles:0.05})`), `s3_window`, `study_desk`, `entrance_hall` and each `*_common`.
- Added: `halls_hall_axis`, `halls_hall_from_doors`, `halls_hall_among_candles`, `halls_hall_up`, `halls_hall_west` (17:00), `halls_hall_table`, `halls_hall_high_table`, `halls_entrance_from_stair`, `halls_entrance_hourglasses`, `halls_high_table_chamber`, `halls_gryffindor_hearth`, `halls_gryffindor_portrait`, `halls_slytherin_back`, `halls_slytherin_hearth`, `halls_ravenclaw_statue`, `halls_ravenclaw_knocker`, `halls_hufflepuff_entry`, `halls_dorm_<house>`.

## Cost
RTX 5080, 1920x1080, `--modules interiors-halls`. Added GPU time is the frame minus the same frame with rooms hidden. Other teams were loading the GPU, so figures are approximate.

| View | Added GPU | Triangles drawn |
|---|---|---|
| Great Hall, night | 2.4-2.8 ms | 1.5-1.9 M |
| Great Hall, day | 2.5-4.5 ms (noisy) | 1.9 M |
| Entrance Hall | 2.2-2.7 ms | 1.6 M |
| Common rooms | 1.0-1.4 ms | 0.3-0.6 M |
| Window study | 1.9-3.0 ms | 0.37 M |
| Tower dormitory | about 1.5 ms | 1.1 M |

CPU is under 0.1 ms per frame. Load takes about 5-6 s, more when the machine is busy. The module holds about 4 M unique triangles, 8,900 instances and roughly 1 GB of VRAM.

## Known issues
- The west clerestory storey has only a few metres to dissolve below the roof, so its top edge is firmer than the other walls.
- Food is simple up close. The back door shows behind the headmaster's chair.
- Clouds in the remapped ceiling are softer than in the traced sky. At sunset the ceiling on the sun side is somewhat warmer than the sky in the west windows, which the glazing also dims.
- Night lighting in Ravenclaw and its dorms is even. The statue's face and hands are simplified.
- Load time is at the long end of the guideline, and VRAM use is fairly high.
- The straight segment of `candle_galaxy` passes 0.3 m from the front door jamb.
- Outside capture mode some painted art appears a moment after load.

## Inventions
The open dissolving vault with ghost arches, the corbelled gallery, hourglasses inside the Great Hall, the balconies beside the marble stair, the hanging orrery, the salvaged anchor and ship's wheel in Slytherin, dancing cacti in Hufflepuff, the central brazier in Gryffindor dorms, and the celestial relief over the study fireplace.

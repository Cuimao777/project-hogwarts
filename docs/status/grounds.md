# Grounds & landmarks (`terrain-grounds`)

Module `src/modules/terrain-grounds/`, order 15, service `grounds`. Everything is generated at load time: geometry, 24 tileable PBR texture sets baked on the GPU, and a canvas-painted atlas for foliage, heraldry and signs. The old stream and waterfall blockout is gone; the terrain team owns those.

## Implemented

- **Quidditch pitch.** Oval mown turf with chalk lines and worn goal areas. Six gilded hoops. 17 raised timber stands in house colours, including a staff box with a commentator's pulpit and scoreboard, linked by low terraces. Canvas, banners, flags and bunting move in the wind. Stands have walkable stairs and seats. Changing rooms, broomshed, entrance arch.
- **Greenhouses.** Four walk-in Victorian iron-and-glass houses (pitched, curvilinear, gothic, domed) with condensation, grime and night glow in the glass shader. About 19 plant types, including mandrakes, writhing tentacula, snappers, devil's snare and faintly glowing pods, fungi and moonflowers. Potting shed, cold frames, and a fenced kitchen garden whose crops shrink in winter.
- **Hagrid's hut.** Thatched timber hut with a stone chimney, smoke and warm windows. Pumpkin patch with giant pumpkins, yard clutter, a small stone byre, and a fenced paddock with a field shelter.
- **Whomping Willow.** Skinned gnarled tree with about 170 bones. It sways when idle and thrashes toward the camera when approached. Pressing the knot calms it. Leaves drop in winter.
- **Gates and drive.** Stone piers with SDF-sculpted winged boars, animated wrought-iron leaves, railings, boundary walls and lanterns along the drive.
- **Shore and wayside.** White marble tomb on a balustraded terrace, benches and lanterns on the shore walk, a jetty and boatshed, signposts at junctions, fences, drystone walls, sheepfolds, carts, woodpiles and flying-lawn markers.
- **Bridges.** Masonry arch bridges for all three `plan.bridges` entries with `ground` (drove 3 arches, coach 3, forest 1), fitted to the sampled banks, with walkable deck collision and nav points lifted onto the deck.
- **Hogsmeade.** About 190 buildings packed along the High Street and a net of back lanes. The five plan landmarks sit at their plan positions; seven more named shops from the books fill the High Street. 25 instanced cottage archetypes with per-instance palettes and crooked warps. About 60 smoking chimneys, 16 household light groups that go dark at staggered hours, plus shop, inn and lamp groups. The Shrieking Shack stands on the hillside with boarded windows, a leaning tower and dead trees.
- **Railway.** Track with sleepers and embankments, the 16-arch Glen Viaduct, tunnel portals at both ends, a level crossing, signals and telegraph poles. Curved station platform with canopy, lamps, clock, signal box, water tower, goods shed and the boat landing.
- **Train.** Scarlet 4-6-2 locomotive with working wheels and rods, tender and four corridor coaches. It runs a timetable (arrive, dwell, depart, return), whistles at the viaduct, tunnels, crossings and departure, and has a headlamp, lit windows and depth-sorted steam.
- **General.** Buildings sample `ctx.terrain` and extend foundations below it. Materials respond to snow and wetness; icicles appear in snow. Nearly everything has 2-3 LODs. About 3,400 colliders.

## Approximated

- Steam and chimney smoke are billboards using a pre-raymarched puff texture with directional self-shadowing. They are not true volumes.
- Windows show interior-mapped rooms. Houses, the hut, shops and the shack have no interiors.
- Distant night sparkle uses camera-facing glow sprites.
- The timetable is a fixed ~15 minute cycle. On a time jump its phase is chosen from the hour so a service is usually in view; at 15:30 the train is entering the viaduct.
- Cloth and plant motion is vertex animation without collision.
- Ordinary village houses reuse 25 archetypes, varied by scale, palette and rotation.

## Missing

- Interiors for the hut, shops and shack; the secret tunnels are not built.
- The willow reacts only to the camera and to API calls, and does no damage.
- The train cannot be boarded. Bogie wheels on the coaches do not turn.
- No villagers or animals (other teams own those).

## API: `ctx.services.get('grounds')`

| Member | Description |
|---|---|
| `places` | Map of id → `{id, name, kind, position, pos, center, y, radius, door?, inside?, yaw?, ...}`. Covers every `plan.grounds` id plus bridges, shops, station, viaduct and jetties. `quidditch_pitch` adds `hoops`, `stands`, `entrance`; `whomping_willow` adds `knot`, `tunnel`, `reach`. |
| `getPlace(id)`, `listPlaces(kind?)` | Lookups. |
| `getTrain()` | Live object `{position, velocity, direction, speed, state, visible, length, cars, s, heading}`. `state` is `arriving`, `boarding`, `departing`, `passing` or `away`. |
| `callTrain(opts?)` | Brings the train through. `opts` may be a string or `{at: 'viaduct'\|'station'\|[x,y,z]\|s, lead, eta, direction, speed, stop, dwell, hold, freeze, whistle}`. Default: nearest point on the line within 600 m of the camera, otherwise the viaduct. Returns the train state plus `eta`, `target`, `release()`. |
| `releaseTrain()`, `trainSchedule()`, `railPoint(s, offset, h)`, `railInfo` | Timetable and track queries. |
| `willow`, `provokeWillow(sec, target?)`, `calmWillow(sec)` | `willow` has `position`, `agitation`, `radius`, `setEnabled`. |
| `setGates(open, instant?)` | Swing the entrance gates. |
| `getSeats(near?, r=50)` | Standard seat records for benches and stands. |
| `berths`, `fires`, `villageHouses`, `houses`, `buildings` | Published data for other teams. |
| `viewpoints`, `lightGroups()`, `setLights(v)`, `info()` | Views, lighting override (`null` releases) and build stats. |

Events emitted: `audio:play` (`train_whistle`, `whoosh`, `knock`, `door_open`, `door_close`, `secret_open`), `willow:thrash {position, active}`, `fx:burst`. Events handled: `train:call` (same options as `callTrain`), `willow:provoke {duration, position}`.
Controls: `callTrain`, `trainSpeed`, `trainWhistle`, `willow`, `gates`, `smoke`, `lights`, `forceLights`. Interactables: `grounds.gates`, `grounds.willow_knot`, `grounds.hut_door`. Perch anchors `grounds_perch*` are added to the plan. URL param `gparts=a,b` builds only some parts.

## Viewpoints

All prefixed `grounds_`. Best: `pitch`, `pitch_goals`, `greenhouse_in`, `greenhouses`, `hut`, `hut_back`, `willow`, `gates`, `gates_boar`, `tomb`, `jetty`, `drove_bridge`, `village`, `village_far` (night), `highstreet`, `inn`, `shack`, `viaduct`, `viaduct_near`, `station`. Captures are in `captures/grounds/`.

## Cost

Measured at 1920x1080 on the RTX 5080 with only this module loaded, while other teams shared the GPU.

- Load: 4-6 s, about 2.2 s of it shader compilation and texture baking.
- GPU: typically 0.3-0.8 ms for opaque, shadow and transparent passes. Some samples spiked to several ms under contention.
- CPU: typically 0.05-0.2 ms per frame.
- Geometry: 1.5 M triangles built across all LODs; 50k-370k drawn per view. 360 batches, about 500 MB VRAM (roughly 250 MB textures, 85 MB atlas, the rest geometry).
- About 2,600 smoke particles and up to 150 active lights at night in the village.

## Known issues

- Load time is at the upper end of "a few seconds", and VRAM use is fairly heavy.
- The willow crown is dense and somewhat blobby; during a strike foliage can clip the ground.
- The boar statues read well at a distance but are soft up close.
- The tomb terrace stands tall on the lake side because the bank is steep. The Shrieking Shack needs a long stair for the same reason.
- The village has more than twice the plan's `houseCount` to look dense, and the clearing around it is rather bare.
- Greenhouse glow pods look a little like lanterns. Coach interiors are crude up close.
- Draped paths and some props can intersect the landscape team's grass and trees. `grounds_forest_bridge` may be blocked by foliage.
- Striped stand roofs still look somewhat festive.

## Inventions

The locomotive *Caledon Wyrm* with wing-shaped smoke deflectors; the Hogsmeade tolbooth clock tower, market cross, lantern strings, owl loft and quay; the back lanes; the lakeside jetty and boatshed; the stone byre; the balustraded tomb terrace with a carved feather; the tunnel portals; the signal box and water tower; several of the magical plants.

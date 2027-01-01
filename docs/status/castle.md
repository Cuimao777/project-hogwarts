# Castle exterior — status

Code lives in `src/modules/castle/`. Everything is generated at load from `ctx.plan`; there are no asset files. Captures are in `captures/castle/`. The pairs in `before/` and `after/` show the art pass from identical cameras, rendered with `castle,terrain,terrain-grounds,water`; `07_cinema_night` imitates the cinematics' lighting (92% of room groups lit, glow 1.5). Images directly in `captures/castle/` predate that pass. `after/07_cinema_night.jpg` also predates the fuller cinematic reveal lighting.

| Folder | Contents |
|---|---|
| `core/` | Geometry builder, build context, LOD commit and merging, interior clipping, interior handshake, night light composition, macro occlusion volume |
| `kit/` | Arch curves, moulding profiles, tracery, parametric parts, carved sculpture |
| `mat/` | Block layouts, GPU texture bake, masonry/roof/glass shaders, interior mapping, painted glass and dials |
| `build/` | Facades, later additions (`accrete.js`), foundations, generic ranges and towers, tower crowns (`caps.js`), skyline, bridges, cliff works, cliff seams (`junction.js`), landward defences (`outworks.js`) |
| `build/heroes/`, `build/courts/`, `build/harbour/` | Bespoke buildings, courtyards, underground harbour |
| `life/` | Ivy, cloth, smoke, flames, vanes, icicles, distant glints |
| `relief/` | Streamed near-field geometric relief |

## Implemented

**Kit.** Arch curves for round, segmental, lancet, equilateral, tudor, ogee, trefoil and shouldered heads, swept with real moulding profiles (seven surround families, hood moulds, string courses, plinths, cornices, corbel courses). Tracery is generated from curves: cusped lancet, stepped lancets, Y, intersecting, geometric, reticulated, flowing, perpendicular, Norman paired lights, cross mullions, stout stone mullions and mullioned lights with small arched heads, and rayonnant, flowing and wheel roses. Parts cover buttresses in five forms, single and double flying buttresses, pinnacles, corbel tables, machicolations, crenellations, balustrades, iron railings, chimney stacks with pots and paired flues, conical, bell-cast, flared, witch-hat, ogee, needle and broach spires with crockets and lucarnes, flèches, lantern stages, bartizans, plain, coped, crocketed and crow-stepped gables, five dormer types, finials, niches, arcades, steps, portcullis, oak doors with strapwork, lanterns, torches and braziers. Every part honours three LOD levels.

**Sculpture.** 27 carved pieces (4 gargoyles, 4 grotesques, 6 robed figures, 4 heraldic beasts, 3 reliefs, 3 label stops, 3 capitals), modelled with SDFs and parametric meshes and baked in web workers. 70 statues and 85 gargoyles are placed.

**Eras.** Each of the seven plan styles has its own walling, trim, arch, surround, tracery, buttress, eave, gable, roof pitch, turret roof, chimney and dormer (`build/styles.js`). Each era has its own stone: dark whinstone for the founders, warm buff sandstone for the Romanesque, grey-buff freestone for Early English, honey and pale limestone for Decorated and Perpendicular, grey granite for the tower houses and red sandstone for the baronial work (albedo about 0.07–0.32). About forty buildings override their era's stone or roof, a few are lime-harled, and every building gets a slight cast of its own in `build/finish.js`. History shows as blocked windows, iron tie plates, repair patches snapped to the block layout, odd stones from another bed, fallen harling, patched slate, soot-blackened chimney heads, long ranges split into building campaigns, later upper storeys in different stone, and campaign breaks on tall towers.

**Skyline.** The composition peaks on the Astronomy Tower and the Tower of Stairs and steps down through the keep's corner towers, the house towers, crossing towers on long ranges and five infill towers. Most plain cones have given way to other crowns (`build/caps.js`): bell-cast and flared caps, Rhenish helms, pepperpots, timber hoardings under broad roofs, crow-stepped cap houses, bartizans and open battlements. Crow-stepped gables and huddled chimney stacks appear on more ranges, and dormers gather in uneven groups. Totals: about 265 spires and crowns, 760 pinnacles, 205 turrets and 200 chimneys.

**Hero buildings** (15 bespoke builds):
- Great Hall: two-tier pierced flying buttresses with statue niches and gargoyles, four-light traceried windows under crocketed gablets, six-light end windows, rayonnant rose, blind arcading, ridge cresting, two lead flèches, four corner spires.
- Entrance front: deeply recessed multi-order portal, gabled frontispiece, interlaced arcading, broad stair with guardian beasts and braziers.
- Astronomy Tower: open battlemented deck on deep brackets, three lamp-lit galleries, diminishing buttress stages, a cascade of sub-spires, and a slender stair spire beside the deck that carries the highest point.
- Tower of Stairs and keep: flyers off the keep roof, two lantern stages, crocketed stone spire with three tiers of lucarnes.
- Gryffindor: Scottish tower house with bartizans, chimney breasts, cap house and a witch-hat roof. Ravenclaw: colonnaded balcony, ribbed copper dome and ogee needle. West Tower: rubble shaft, owl holes, timber perches and an open timber lantern. Bell Tower: four working clock dials and a swinging bell in an open chamber. Also the headmaster's tower, library wing, both gate towers, Slytherin vault and badger sett.
- Bridges: multi-arch gorge bridge with cutwaters, refuges, wayside shrines and a lower bracing tier; high bridge on one great arch with a covered gallery and lantern; enclosed links between buildings.

**Generic fabric.** Later additions in `build/accrete.js` break up the window grids: 58 projecting bays that frame one or two columns of windows, 25 external chimney stacks, 9 lean-tos on the ground or on brackets, corbelled wall turrets, paired windows under a shared sill and hood, companion lights, and string courses and buttress runs that stop and start. About 260 non-see-through windows are blocked up, dropped, replaced by a smaller light or hidden behind an addition. Surrounds and tracery vary by building campaign. These join the projecting screens (34), corbelled galleries (6), forebays, cross gables, oriels, chimney breasts, pediments, shutters and balconettes. The dormitory stages of both house towers and the flanks of the gate towers are dressed by hand (`build/heroes/houses.js`, `more.js`); every dormitory window is see-through, so the additions there frame windows or sit in the gaps between columns.

**Rooting.** Foundations run 20 m below the lowest ground under each building, with battered skirts, talus, raking buttresses and blind substructure arches. Thirteen runs of terraces, retaining walls and arcades, eleven cliff bastions, two cliff stairs, a lit undercroft, an aqueduct fragment, the cistern outfall and two landward curtain walls.

**Landward defences** (`build/outworks.js`). A gatehouse with an 11 m passage straddles the drive at about (2, -163). An outer curtain with seven towers runs east from it and west around the lawn, with a postern on the path to the hut and three pedestrian arches. Ten terraces and revetments step down below the Great Hall, east of the drive and on the north-east and north-west shoulders, and four arrowhead outworks stand on the corners. Every piece is tested against outdoor nav routes, the grounds where the crowd gathers and their approaches, arrival points, benches and props, and is left out if it clashes.

**Cliff seams** (`build/junction.js`). At 76 places where masonry meets the crag, bedded rock outcrops climb into the footings or stepped courses of masonry tooth down into the rock, with ivy trailing over the seam. The harbour mouth, the badger sett, waterfalls, bridges and see-through windows are avoided.

**Harbour.** Three-order water gate in a rock buttress with an ivy curtain; ribbed rock tunnel; domed basin with quay, jetties and 14 berths; stepped passage with domed turning chambers; spiral stair and gatehouse at the exit. Fully collidable. Stalactites grow in five habits (carrot, straw, tiered, drapery, fused mass) with side shoots, and the cave rock carries mineral banding, calcite runs, iron stains and green damp near the water, lit by a few cool fill lights.

**Materials.** 74 materials. Block layouts (cyclopean, Norman, ashlar, snecked, rubble, flags, slate, fish-scale, stone slate, lead, copper) are baked on the GPU. Rough stones have flat, faceted split faces, struck-off corners, nicked edges and recessed lime mortar. Each block gets a world-unique tint and roughness; macro noise hides tiling and varies tone at building scale. A per-facade atlas holds rain streaks under sills, courses and copings, soot, rising damp, cracks and occlusion under eaves and around applied masses. Lichen favours exposed and north faces, moss follows ledges and damp, and bases darken toward the ground. Roofs are darker and cooler than the walls: blue-grey, purple, green and banded slate, mossy slate on older ranges, stone slate, shingle, weathered lead and a little verdigris copper. A 3 m occupancy volume (`core/volume.js`) adds macro occlusion in crevices, where masses meet and at the foot of walls.

**Near-field relief.** Within 32 m of the camera, individual slates and stone blocks are streamed as real geometry on about 410 recorded wall and roof surfaces, aligned with the baked texture and fading out with distance. Rubble relief is shallow and steep-edged; slates are thinner, more tilted, slipped and chipped. Cut-outs follow arched heads, so blocks fill the spandrels.

**Windows.** About 1,630 plan windows, including 811 of 816 see-through windows. See-through windows are real openings with tracery and transparent glass; `w_hero` has near-clear glass and only light cusping in the head; `open` windows are unglazed. Others are recessed with interior-mapped rooms (four room kinds, furniture, curtains, lamp) behind leaded glass. Square windows sit in deeper chamfered reveals behind stout stone mullions and diamond leading, some with hood moulds. Stained glass is dark by day and glows at night.

**Night.** Glow follows each window's `lightGroup`, scaled by a per-window gain from `core/night.js`. Lights gather in 21 hand-placed clusters with shared warmth and varied intensity; between them only the odd window is lit. When a director forces most room groups on by hand (cinematics, the letter experience, `roomLights.setAll`), the clustering relaxes: nearly every forced window lights with varied intensity, the decorative lights and glints held back by the clusters come on, and clusters and landmarks stay brightest. The effect ramps in between 50% and 75% of groups forced and switches at once on cuts. Normal evening play keeps the clusters. The Great Hall, Tower of Stairs, entrance, library, bell tower, both tower common rooms, the headmaster's office and the astronomy classroom burn brighter as focal points, keep a glow while their group is merely dimmed (above 0.08), and carry a faint halo at long range. The strong gains apply mainly at distance. Up close, light pools low in each opening and falls off toward the head and reveals, mullions read as silhouettes, most rooms have curtains, and lamplight spills onto the reveals. About 1,080 extra small lights (slits, lucarnes, lanterns, braziers, galleries) and about 240 real point lights.

**Life.** About 220 sites of ivy and Virginia creeper (roughly 18,000 m²) with individual leaves and woody stems, including dense old growth on facades and trailing curtains on the cliffs. Creeper turns red in autumn and drops its leaves in winter. Eight broad, heavy standards (6.5–13 m) with slow waves, deep folds and a sagging lower edge replace the 36 small pennants. The one on `lake_tower` stays where the blizzard film frames it; the other poles end in finials and one small courtyard flag remains. 63 heraldic banners, 78 smoke plumes, 145 soft multi-tongued flames, 22 weathervanes that hunt about the wind, and icicles with snow lips along 13.9 km of eaves that grow with snow cover.

**Courtyards.** All seven courts have fitted paving with borders, channels and medallions: vaulted cloister and fountain in the main court (streams that break into droplets, a broken veil over the rims, spray where they land), scholars' garden with reflecting pool, physic garden, well yard, training ward, lake overlook and walled outer ward. Nav routes and court centres are kept clear.

**Contracts.** Generated meshes are clipped against every room volume, inter-building passage and the harbour, and foundations of other buildings are kept out of the tunnels of underwater windows; kit instances inside rooms are dropped and colliders crossing nav routes are trimmed. Halls-owned windows stop their tunnel 0.25 m behind the glass as halls requested, and the `badger_sett` chimneys are shallow so they stay above the Hufflepuff ceiling. Added masses are kept clear of see-through windows on their own and on neighbouring walls.

## Approximated
- Non-see-through rooms are shader impostors. See-through windows show the same impostor while their interior is not live; it dissolves over about a second when the interior streams in and returns in half a second. It switches at once for 1.5 s after a camera cut and in captures.
- Lamplight spill on reveals is baked per vertex. Macro occlusion comes from a coarse volume and painted bands.
- Fountain streams are crossed ribbons with procedural droplets.
- Real interiors seen from outside at night get a modest brightness lift on warm pixels (`lift` control).
- Similar windows share instanced templates, stretched to the exact plan size.
- Distant lamps and landmark halos are additive sprites. Flames and smoke are camera-facing cards; cloth motion is analytic.
- Relief self-shadowing is approximate. Beyond 32 m, and on unrecorded surfaces, depth comes from parallax and normal maps.
- Harbour light levels adapt to camera exposure so the cave reads the same by day and night.
- The cistern outfall sits on the `lip` published in `landscape.waterfalls`. Without that service it infers the lip from the terrain.
- Colliders are boxes, cylinders and ramps.
- Without interiors, fallback oak door leaves, a cap over the Astronomy stair well and stand-in instruments on that deck are shown.

## Missing
- Five see-through windows that overlap doorways in the plan (w0125, w0537, w0619, w0864, w0866) are omitted; interiors omit them too. 49 non-see-through windows that are buried or clash with doors are also omitted.
- Of 152 minor plan turrets, 77 are adopted, some shifted or lifted to clear real windows. The rest are replaced by composed turrets or by the bespoke hero designs. Their 303 decorative windows are kept, with their light groups, only on unmoved turrets.
- About 260 non-see-through plan windows are deliberately blocked, dropped or covered to loosen the grids.
- Added masses (crossing towers, infill towers, bastions, galleries, bays, lean-tos, the undercroft, the crowning spire, the gatehouse and outworks) have no interiors. The outer curtain has no walkable wall walk.
- Exterior torches and braziers are not interactable.
- The plan's `alterations` text is not interpreted literally; history is procedural.

## API

Service `castle`:

| Member | Purpose |
|---|---|
| `getShell(id)`, `releaseShellCollision(id)`, `buildings` | As in phase 1. Minor turrets resolve to their parent's shell. |
| `seeThrough`, `setRoomBuilt(room, v)` | `true`; force a room's windows to real (true), impostor (false) or automatic (null). |
| `ringBell(seconds=8, sound=true)` | Swing the great bell. |
| `setGlow(v)` | Window glow multiplier. |
| `harbour` | `{built, mouth, landing, exit, berths:[{id,pos,yaw,tie}]}` |
| `seats()`, `getSeats()` | 179 seats `{pos,yaw,kind,height}`. |
| `getFires()`, `chimneys()` | Torch and brazier positions; smoking chimney tops. |
| `life.set(key, v)`, `life.settings` | `smoke`, `glow`, `fire` (0–3), `ivy`, `ice` (bool). |
| `relief.setEnabled(b)`, `setRange(m)`, `setStrength(k)` | Near-field relief. |
| `ready`, `info()`, `viewpoints` | Promise for streamed sculpture; build statistics; registered view names. |

- **Events:** listens to `bell:ring` (`kind:'alarm'` rings longer), `time:set`, `camera:cut`, `cinematic:start|end|shot` and `letter:start|stop`; emits `audio:play {name:'bell'}` from `ringBell`.
- **Controls:** `glow`, `extra`, `weather`, `impostor`, `lift`, `parallax`, `ring`, `lifeSmoke`, `lifeIvy`, `lifeIce`, `lifeGlow`, `relief`, `reliefRange`, `reliefDepth`.
- **Stats:** `buildings`, `spires`, `castle_spires`, `castle_pinnacles`, `castle_chimneys`, `castle_turrets`, `castle_windows`, `castle_extraLights`, `castle_statues`, `castle_gargoyles`, `castle_reliefBlocks`, `extraParticles_castle`.
- **Light groups:** `castle:glow0`–`glow5` (decorative windows; all lit until about midnight, then going out in turn between 23:55 and 02:20, each cluster together. Only `glow0`, the landmark group, at 0.55 and `glow1` at 0.25 remain through the small hours), `castle:reveal` (decorative windows that light only when most room groups are forced on), `castle:lamps`, `castle:beacon`, `castle:dark`. Manual overrides and a disabled `roomLights.schedule` are respected.
- **Anchors** (`castle.*`, about 500): 239 `perch` (some also `roof`, `owl`, `crow`), 179 `seat`, 14 `mooring`/`berth`, `castle.great_bell`, `castle.gatehouse`, harbour points, `fountain`, `well`, `pool`, `sundial`, `duel`, `overlook`, planters and beds.
- **Colliders** (about 1,540, surface `stone`): `shell:<id>`, `castle`, `castle.court`, `castle.steps`, `castle.terrace`, `castle.outwork`, `castle_harbour`, `front_steps`, and one tag per bridge. Lights beside flames are tagged `fire`.
- **Interactables:** `castle.seat.N` (kind `seat`).
- **Nav:** `door:front_doors` gains a point on the landing; `harbour_passage` follows the built stairs and its head moves inside the gatehouse.
- **URL params:** `castleOnly=a,b`, `castleNoClip`, `castleNoMerge`, `castleNoSculpt`, `relief=0`, `reliefRange=N`.

## Viewpoints
All prefixed `castle_`. Best: `south` (golden hour or night), `bridge`, `harbour_basin`, `harbour_gate`, `ravenclaw`, `hall_flank`, `great_hall` (night), `hall_front`, `bell`, `cloister_court`, `cloister_walk`. Others: `entrance`, `astronomy`, `stairs`, `gryffindor`, `owlery`, `library`, `court`, `north`, `cliffside`, `west_court`, `herb_court`, `well_court`, `north_court`, `lake_terrace`, `outer_ward`, `harbour_stair`. Plan views `s5_year` at 18:30, `s1_reveal`, `west` and `gorge` suit the skyline.

## Cost
Measured at 1920x1080 on the RTX 5080 with `--modules castle`, as the difference in GPU time with castle batches shown and hidden (10th percentile per pass).

| View | GPU ms | Draw calls | Visible tris | Shadow tris |
|---|---|---|---|---|
| `lake` | 0.38 | 390 | 0.52 M | 0.3 M |
| `establishing` | 0.43 | 360 | 0.55 M | 0.2 M |
| `lake`, night | 0.47 | 440 | 0.52 M | 0.5 M |
| 200 m out | 1.15 | 530 | 1.12 M | 0.7 M |
| `castle_south`, night | 1.10 | 480 | 0.92 M | 0.5 M |
| `castle_great_hall` | 1.42 | 790 | 1.96 M | 4.6 M |
| `castle_great_hall`, winter | 1.38 | 810 | 2.09 M | 5.3 M |
| `castle_court` | 1.46 | 760 | 2.00 M | 3.9 M |
| Close to a wall, with relief | 1.52 | 680 | 1.76 M | 5.0 M |
| `castle_harbour_basin` | 1.25 | 630 | 0.93 M | 1.7 M |

- **Change:** the art pass added up to about 0.25 ms. Before it, relief added 0.2–0.45 ms up close and living dressing 0.04–0.1 ms typically; the split was not measured again.
- **CPU:** the module's own update costs 0.01–0.02 ms. Submitting its draw calls adds about 0.1–0.2 ms to the engine's frame time. More kit variants are merged into chunks and small LOD chains are collapsed; much of the drop in draw calls and submission time comes from engine changes made during the pass.
- **Geometry:** 98 chunks with three LODs (4.2 M / 1.09 M / 0.32 M triangles), switching near 70–90 m and 260–320 m. About 8,800 instances in 69 instanced batches; 264 rarely used variants are merged into their chunks.
- **Load:** about 6.5 s in capture mode, where carved sculpture is awaited; 10–13 s when the machine is busy. Sculpture workers start in `prepare`, and in normal play sculpture streams in after start. `init` reports progress through `ctx.progress`.
- **Memory:** about 880 MB of VRAM.
- `node tools/capture.mjs --strict` passes with castle, terrain, grounds, water, halls, cinematics and the letter. A full-world run with every published module, and frames from the `black_lake`, `blizzard` and `tour` films and the letter reveal, reported no errors. No outwork collider touches an outdoor nav route.

## Known issues
- Plan window positions are fixed, so on facades made up mostly of see-through windows the underlying grid still shows between the additions.
- Seven see-through windows face a neighbouring building, roof or enclosed passage within 3 m, where the plan places them in tight gaps. About 65 decorative windows are partly hidden the same way or by added sub-spires.
- The Great Hall's west flank faces a narrow court, so it can only be seen obliquely or from above. The hall is hidden from `s1_reveal`, where the Tower of Stairs and the other landmarks serve as focal points.
- Shots that force fewer than half of the room groups on, such as the blizzard flight to the hero window, keep the clustered lighting. Without `npcs`, the library's default schedule is 0.05 after 20:30, below the focal floor, so it stays dark unless another module lights it.
- Seen from `aerial_north` the landward defences are modest in scale; the crowd lawns and paths limit how far they can spread.
- `core/link.js` reads internal state of `interiors` and `halls` to know which rooms are live. If that changes it falls back to `isBuilt` with a distance fade.
- Relief covers only recorded surfaces (not buttresses, gables, roof kicks or the new bays).
- `terrain` reads `__castle.C.courts.list` to clear grass under court paving. The main cloister shades some decorative ground-floor windows. Herb plants look simple up close.
- In the harbour, the last leg of the passage runs up to 4 m below the plan polyline to stay underground, the gatehouse aprons end abruptly, and the cavern reflects as a dark shell when seen from the lake.
- Masonry and cliff seams without colliders can intersect the landscape's sculpted rock. The crowd grounds kept clear by the outworks are copied by hand into `build/outworks.js`. The crowning spire reaches y≈310, above the plan's nominal castle bounds (280).
- A camera cut into an unvisited close view costs a one-off 2–18 ms to generate relief.

## Artistic inventions
The stair spire with gilded armillary rings and a beacon beside the open Astronomy deck; the copper dome of Ravenclaw; the gilded crown on the Tower of Stairs; the clock stage and upper bell chamber; wayside shrines on the gorge bridge; the cliff undercroft, bastions and outer curtain walls; the gatehouse on the drive, the western curtain and the arrowhead outworks; Rhenish helms and timber hoardings; the cistern spout house; the spiral stair and gatehouse at the harbour exit; the training ward, physic garden and outer ward market cross.

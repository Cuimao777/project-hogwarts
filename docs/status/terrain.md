# Landscape & vegetation (`terrain`)

Module `src/modules/terrain/`, order 10, service `landscape`. Built landmarks live in `terrain-grounds`. Everything is procedural. The expensive parts (heightfield, cliff meshes, foliage atlas) are baked offline into `src/modules/terrain/cache/`; material textures, bark, tree meshes and impostors are generated at load.

## Implemented

- **Landform.** About thirty authored crests (horns, ridges, broad shoulders, table mountains) with spurs, cols and corries, separated by twelve U-shaped glacial glens, laid out in several depth layers out to 16 km. The result goes through stream-power incision, multi-scale droplet erosion, slope-aligned gullies, broken crag bands and thermal relaxation with a varying angle of repose. Lowland gets drumlin hummocks and rocky knolls. Raven Head has a notched, ribbed crest.
- **Protected ground.** Locked cells are untouched. Paths, streams, the railway, bridges, outdoor nav links, `plan.grounds`, the village, station and forest clearings keep their base height, and the new landform is fitted smoothly around them. The shore and inner grounds stay close to the base terrain.
- **Height queries.** The baked delta is installed with `ctx.terrain.setRefinement` and three grids are registered with `addCache`: 1 m over the castle and inner grounds (1 km), 4 m over the playable world (8 km), 32 m over the vista (32 km). `heightFast` costs roughly 40 ns.
- **Terrain mesh.** CDLOD quadtree, 12 levels from 0.5 m spacing to a 32 km root, with geomorphing in the vertex shader. `plan.terrainHoles` are cut per pixel.
- **Cliffs.** 1.8 M triangles of sculpted rock over the castle crag, the gorge, Raven Head and the escarpments of the two great falls, in 167 chunks with two LODs. The rock is assembled from convex fracture blocks (`gen/crags.js`) seated on the same broad envelope as before, so footprints and silhouettes hold. Each block has planar faces, an arris and chipped shoulders; neighbours share joint direction and bedding. A second, smaller set of chamfered facets breaks up the faces. Overhangs are propped from below during meshing so undersides become steep bevels, vertices are pulled onto plane intersections for crisp edges, and normals split at creases. The ground around each great fall is meshed finer. About 5,600 fractured boulders lie at cliff feet, along the waterline and in streams.
- **Hero rock.** The three sea stacks and the near face of Raven Head (west of x = 700, blending out by 745) get a separate treatment built on one shared structural grain: a gently tilted bedding and two joint sets (`GRAIN` in `gen/geology.js`).
  - Each stack (`gen/stacks.js`) is a single fused mass of shafts that all rise from the lake bed. Every face is divided into panels by the shared joints and beds. The taper is taken in set-backs at bed boundaries, lower courses carry the ones above, and exposed arrises are chamfered by a varying amount. Two finer scales of fracture follow the same grain. A wave-cut notch runs round the waterline and clusters of fallen blocks lie at the foot.
  - Lean, footprint and overall profile follow the earlier stacks. Rock stays at least 8 m from the boat course of the opening cinematic (6 m before).
  - On the headland (`gen/headland.js`) faces turn toward the shared joint bearings and tops gather on shared beds. Narrow crevices between masses are packed solid by a morphological closing of the distance field, junctions are filleted, and bedding ledges and finer fracture run across the whole face. The waterline is undercut and talus banks against the foot.
  - Both are meshed finer than before (about 0.45 m on stacks, 1.25 m on the headland) and then simplified with locked chunk borders (`gen/simplify.js`), so the triangle count rises only slightly.
- **Cliff shading.** Per-block tone, crevice occlusion, a faceted fracture texture that holds detail at mid distance, lichen, turf and small trees on ledges, a darker wet band at the waterline, and spray-soaked rock around the great falls. Turf creeps over the seam where rock meets terrain, most of all west of the harbour. The orange-and-blue mottling is much reduced everywhere. Hero rock has its own bedded fracture texture, projected in the structural frame at four scales from 41 m down to 0.7 m, with quiet albedo, stronger relief, sparse bedding partings and turf held to true ledges.
- **Fit to the castle.** Rock is kept out of building footprints, low rooms, the harbour mouth, the Slytherin vault and the water in front of its windows, the badger sett windows and other low windows. It may climb part of an exposed plinth but not the wall above. Talus avoids the boat route.
- **Terrain shading.** Fourteen 1024² GPU-generated texture sets: two gneiss/schist rocks, one hero rock, grass, heather, bracken, soil, scree, shingle, path, leaf litter, snow, macro breakup and distant crag relief. Rock is triplanar at several scales. Layers blend by slope, altitude, moisture, curvature and drainage with height-aware edges, anti-tiling and macro variation. Wetness darkens and glosses surfaces; with the full renderer, rain, puddles and lying snow go through its weather path. High ground holds snow outside winter, lingering in gullies. Open hillsides at distance get stepped rocky outcrops, a second scale of relief and mottling of heath and bracken.
- **Trees.** A generator grows a branch skeleton per species and dresses it with alpha-cutout sprays. Scots pine, spruce, larch, oak, birch, beech, rowan, wild cherry, alder, and for the Forbidden Forest a gnarled oak, black fir, ancient yew and dead snag. Hazel and juniper form the understorey. 34 variants, six bark types, 55 foliage tiles including matching bare twigs. Sprays are built from clumps with contact shading and ragged outlines; the near LOD uses smaller, more numerous cards. Normals blend the crown volume with each bough's own mass, and occlusion follows local foliage density. Limbs curve and taper continuously, and tips that would leave the foliage are cut back.
- **Tree LODs.** Three mesh LODs plus a nine-view impostor (eight sides and top) baked on the GPU, with a separate bare-branch version. About 162,000 trees and 16,000 shrubs. Mesh trees stream around the camera; impostors reach 5-8 km. The handover from mesh to impostor is a dithered cross-fade over the last 12% of the range.
- **Forest layout.** Masses with dense cores, glades, clumped ragged edges, outlying pioneers, riparian alder lines, and a treeline that rises in shelter and falls on exposed ground. Species mix follows altitude, moisture and proximity to water. The Forbidden Forest grows taller and darker with depth. Small trees cling to cliff ledges.
- **Giant trees.** The Elder Oak at `ancient_tree` (about 50 m tall and 60 m across), the Lakeside Beech at `beech_tree`, and three more listed under inventions. The Elder Oak, the Lakeside Beech and the Gallowglass Oak use dedicated sprays of many small leaves.
- **Seasons.** Driven continuously by `world.season` on the GPU, so timelapses and jumps need no rebuild. Each species has its own leaf-out, turn and fall dates, offset per tree and per cluster. Spring reads at a distance through fresh yellow-green growth, whole groves in white and blush blossom, gorse in flower and drifts of meadow flowers. Autumn colour is muted and varies within each crown between gold, russet, umber and lingering green. Blossom on cherry and rowan, rowan berries, individual leaf drop to bare twigs, snow on branches. Bare crowns keep roughly half of their sprays, which saves about 1 ms in winter woods. Heather flowers in late summer (around 0.44), bracken rusts in autumn. Up to 1,600 falling leaves drift near the camera in autumn, with a few petals in spring.
- **Ground cover.** GPU grass in four rings out to 90 m, about half again as dense as before, with drifts of tall and short sward and small flower heads. Toward its far edge it takes on the ground's lighting while the terrain carries matching sward variation. 34 kinds of streamed cover plus small stones: ferns, bracken, heather, rushes, tussocks, reeds, eight wildflowers and four massed flower drifts, gorse, bramble, shrubs, logs and stumps. The woodland floor has leaf litter, twigs, fallen branches, moss hummocks, surface roots, wood sorrel, weeds and nettles, with larger ferns and thicker undergrowth in the Forbidden Forest. Reed beds fill both `lake_reed_beds_*` anchors and other sheltered shores.
- **Wind.** Trunk bend, branch sway and leaf flutter from the shared `windAt`, including local gusts. A travelling gust field moves across grass, canopy and distant terrain sheen.
- **Streams and falls.** All four streams are fitted to the real bed, with step-pools, asymmetric channels, stones and wakes, plus gravel bars and cut banks inside the 1 m grid. The gorge floor fills wall to wall. Water has two-phase flow, refraction, peaty absorption, foam and shelf ice in deep winter. Every fall has layered sheets, a foam pool, spray and mist. The two great falls drop through a gully between tiered rock shoulders (`gen/chute.js`, `water/cascade.js`). Three or four strands each follow their own route over three staggered shelves, fanning out and splitting around a rock tooth, with crossed sheets for volume and spray at each impact. Mist is thin and drifting. The viewpoints for these falls keep their earlier framing.
- **Coexistence.** Vegetation avoids paths, the pitch, building sites, `plan.grounds`, the railway and the viaduct arches. In `start()`, trees, boulders, reeds and grass overlapping other teams' static colliders or blocking their viewpoints are removed, and crag rock is drawn back from stairs, terraces, bridges and towers.
- **Grass exclusion.** Grass and ground cover are cleared automatically under every castle collider that meets the ground (`castle`, `castle.court`, `castle.terrace`, `castle.steps`, `castle.outwork` and anything else the castle module owns), including thin walls and long walls on slopes, so new outer walls are covered without changes here. Court paving has no colliders; its exact outline is read from the castle build (`__castle.C.courts.list`), with a stored outline of `outer_ward` as fallback. Other areas can be cleared through `excludeGrass`.
- **Collision.** Up to about 120 trunk cylinders and 60 boulder spheres near the camera, plus permanent cylinders for the giants.

## Approximated

- Foliage is cards with crown-shaped normals. Lighting is wrapped diffuse with forward transmission, strongest on thin outer foliage when backlit, and a two-tap softened shadow.
- Light shafts under closed canopy come from sun-aligned openings cut into the shadow casters only.
- Impostors use analytic self-shadowing. Trees are scattered over the central 8 km square. Beyond 1.5-3 km a seasonal canopy tint fills in the ground beneath them.
- Waterfalls are layered transparent sheets and mist is billboards. Stream reflections mix sky with an estimate of banks and canopy.
- Snow is shading only. Grass and cover shrink under it.
- Rock clearance around buildings uses footprint SDFs and room bounds at bake time, the same room shapes `plan.insideInterior` tests.
- If `terrain.bin` is missing or stale, a coarser heightfield is generated at load. A missing `cliffs.bin` leaves bare heightfield cliffs and no sea stacks.
- Blossom groves recolour existing broadleaf trees in spring. Distant gorse, meadow flowers and hillside outcrops are shading only.

## Missing

- No cross-fade between the three mesh LODs of a tree or between cliff LODs.
- No collision for cliff overhangs; collision follows the heightfield beneath.
- No courtyard planting, no interactive vegetation (trampling, burning, felling by spells).
- No audio events of its own. Gameplay derives waterfall ambience from the plan.

## API: `ctx.services.get('landscape')`

| Member | Description |
|---|---|
| `treeCount`, `shrubCount` | Live counts. `trees` aliases `treeCount`. |
| `treesNear(pos, r=50, {limit=500, shrubs=false})` | Nearest first, with giants listed ahead. `pos` is `[x,y,z]`, `[x,z]` or `{x,z}`. Each entry: `{id, species, name, position, height, crownRadius, trunkRadius, conifer, evergreen, shrub, distance, giant?}`. |
| `biomeAt(x, z)`, `biomes` | One of `lake stream shore reedbed path grounds lawn meadow heath bracken bog woodland pinewood forbidden_forest scree crag alpine`. |
| `sampleAt(x, z)` | `{height, slope, moist, curv, ao, scree, canopy, conifer, heather, bracken, forbid, lawn, rock, flow, pathDistance, streamDistance}`. |
| `canopyAt(x, z)`, `heightAt(x, z)` | Canopy density 0..1; rendered ground height. |
| `giants` | `[{id, name, species, position, height, trunkRadius}]`. |
| `waterfalls`, `streams`, `streamAt(x, z, r=30)` | Fitted falls `{id, name, top, bottom, width, drop, lip, lipOffset, dir, path}`, courses `{id, name, width, length, points}`, nearest surface `{id, y, distance, dir, speed, width}`. |
| `clearTrees(pos, r=10)` | Permanently removes trees and shrubs in the radius, sparing giants; returns the count. |
| `excludeGrass(shape, r?, opts?)`, `restoreGrass(id)`, `grassExcludedAt(x, z)` | Keep grass and ground cover off an area at any time after `init`. See below. |
| `setWind(k)`, `setVisible(what, on)` | Wind gain; `what` is `terrain`, `trees`, `grass`, `cover` or `water`. |
| `coexist`, `loadTimes` | Results of the coexistence pass and load timings. |

Waterfall `lip` is the world point `[x, y, z]` where the sheet clears the rock and starts to fall, at the height of `top`. `lipOffset` is its horizontal distance downstream of `top` along `dir` (`[x, 0, z]`). `path` samples the centre line of the main sheet.

`excludeGrass` returns an id, or `null` with a warning for an invalid shape. Points may be `[x, z]`, `[x, y, z]` or `{x, z}`.

```js
const land = ctx.services.get('landscape');
land.excludeGrass([x, z], 6);                                   // circle
land.excludeGrass({ center: [x, z], size: [12, 4], yaw: 0.3 }); // box, same yaw convention as colliders
land.excludeGrass({ min: [x0, z0], max: [x1, z1] });            // axis-aligned box
land.excludeGrass([[x0, z0], [x1, z1], [x2, z2]]);              // polygon, or { polygon }
land.excludeGrass({ path: [[x0, z0], [x1, z1]], width: 3 });    // strip along a polyline
land.excludeGrass({ sdf: (x, z) => d, bounds: [x0, z0, x1, z1] }); // signed distance, negative inside; or test(x, z) -> bool
const id = land.excludeGrass(shape, { margin: 0.5, strength: 1 });
land.restoreGrass(id);
```

`margin` (default 0.3 m) widens the cleared area; grass returns to full density about 2 m beyond it. `strength` below 1 thins grass instead of removing it. `grassExcludedAt` returns 0..1, where 0.6 and above means no grass. Exclusion lives on a 2 m raster covering x and z from -1792 to 2304. Trees are unaffected; use `clearTrees` for those.

Controls (`terrain.*`): `wind`, `treeDetail`, `terrainDetail`, `grassRange`, `grassDensity`, `coverRange`, `leaves`, `mist`, `showTrees`, `showGrass`, `showCover`, `showWater`, `showEcology`.
Stats: `trees`, `extraParticles_terrain`. Collider tags `terrain:tree`, `terrain:trunk`, `terrain:rock`.
URL params: `treedensity=0.5`, `notrees`, `nograss`, `nocover`, `nostreams`, `noleaves`, `nocoexist`, `noretract`, `landnocache`, `landdebug`.
The `terrain_cliff` material can be reused for matching rock: `extra.x` is occlusion, `extra.y` relative height, `extra.z` nearness to the terrain seam, `extra.w` block tone (0 for none), `color.r` moss, `color.g` tint.
Rebake with `node src/modules/terrain/tools/bake.mjs`, then `bakeCliffs.mjs` (`--only castle,gorge` rebakes single regions); `bakeLeaves.mjs` after editing `veg/leafTex.js`.

## Viewpoints

All prefixed `land_`. Best: `crag`, `vista`, `rail_glen`, `raven_head`, `pinewood`, `wood`, `forest`, `deep_forest`, `meadow`, `bracken` (autumn), `heath` (season 0.44), `beech`, `elder_oak`, `south_burn_falls`, `west_burn_falls`, `linn_falls`, `burn`, `rapids`, `reeds`. The plan view `s5_year` suits the seasons. Woodland viewpoints are chosen at load and clear a short sight line. `elder_oak` looks up the West Fork path through an opened glade.

Captures from the polish pass are in `captures/terrain/after/`, taken with castle, grounds and water. The matching earlier shots are in `captures/terrain/before/`; `after/s1_start.jpg` pairs with `before/full_s1.jpg`. The hero rock pass is compared in `captures/terrain/before2/` and `captures/terrain/after2/`. Files directly in `captures/terrain/` predate the polish pass.

## Cost

Measured at 1920x1080 on the RTX 5080 with only terrain and rendering loaded. The landscape share is the sum of opaque, prepass, shadow, water and transparent passes. Other jobs were sharing the GPU during these runs, so the figures are the best of several samples and are approximate.

| View | Landscape passes | Whole frame | Triangles (main) |
|---|---|---|---|
| `s5_year` | 1.6 ms | 3.5 ms | 0.5 M |
| `land_crag` | 1.2 ms | 4.4 ms | 0.8 M |
| `land_meadow` | 1.5 ms | 3.4 ms | 0.8 M |
| `land_south_burn_falls` | 1.6 ms | 4.7 ms | 0.7 M |
| `land_wood` | 2.6 ms (opaque, prepass, shadow) | 4.6 ms | 1.1 M |
| `land_forest` | 3.0 ms | 4.3 ms | 1.4 M |
| `land_deep_forest` | 3.0 ms | 4.4 ms | 1.5 M |
| `land_wood`, winter | 3.8 ms | 5.2 ms | 1.2 M |

- 270-850 draw calls. About 5-15% more triangles than before the polish pass.
- CPU is under 0.1 ms standing still. Flying through forest at 0.5 m per frame, streaming averages 0.1 ms with peaks near 2 ms. Cover generation is budgeted at 1.5 ms per frame and mesh trees are refilled every 40 m. Jumps over 100 m fill all cover at once.
- Load 3-6 s, more when the machine is busy, plus up to 0.6 s for the coexistence pass. Caches total 47 MB.
- After the hero rock pass, landscape passes measure about 1.5 ms at `s1_start`, 1.1 ms at the prow and 2.2 ms at `land_raven_head`. The cliff cache grew by about 5%.
- From `docs/requests/integration.md`: tree shadows sample the leaf atlas 1.5 mips coarser, which avoids the shadow cost spike when video memory is oversubscribed, and the three caches start downloading in `prepare`.

## Known issues

- Dense forest sits at the 3 ms budget and can exceed it in winter. Shadows are the largest share. `terrain.treeDetail` trades it down.
- Switches between tree mesh LODs and between cliff LODs are still hard.
- Up close, some foliage cards still read as flat, shrubs look blobby, and lower limbs below the crown remain bare. Moss hummocks are simple.
- Outside the hero area the block-built cliffs can still look boxy in places. On the stacks, some courses read as regular and a few clefts between shafts stay deep. Parts of the gorge wall are plain heightfield.
- Automatic exclusion under court paving depends on the castle's internal court data. `excludeGrass` is the supported route if that changes.
- Lone trees still dot a few steep slopes. The massifs are taller and steeper than real Highland hills.
- Castle masonry without colliders can still intersect rock. The in-progress castle's cistern outfall is half buried in the base terrain.
- Stream bed carving is in `heightFast` and the rendered mesh but not in `ctx.terrain.heightAt`. Outside the 1 m grid, banks are coarser and streams look more canal-like.
- Linn Falls lands about 25 m upstream of its plan `bottom`, where the real drop is, so the lake's own foam there is offset and heavy. That foam belongs to the water module; see `docs/requests/terrain.md`.
- Removing trees at runtime leaves the forest-floor tint behind. The ground around Hogsmeade is plain pasture.
- Paths and stream banks are only shaded inside the 4 km square from -1792 to 2304.
- Load time and cache size are on the heavy side.

## Inventions

Grandmother Pine (905, -330), the Hollow Yew (-740, -503) and the Gallowglass Oak (-1700, -213). The hanging lichen and buttressed, twisted oaks of the Forbidden Forest. The massifs informally called Beinn Mhor and Sgurr nan Creag, and the great glen running west-south-west from the loch.
- Still open from `docs/requests/integration.md`: tighter impostor atlases, overlapping stream construction with the terrain mesh, and levelling the creature glades.

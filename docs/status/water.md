# Water and boats: status

Module `src/modules/water/` (order 30, `alwaysUpdate`). Provides `water` and `boats`.

## Polish round
This round reworked the view up through the surface, rebuilt the merpeople village, regrouped floating leaves, and fixed grazing glitter, regular splash rings and lantern light passing through hulls. It also added storm spray and a control for the submerged squid shadow. The overall surface look at `s1_reveal`, with the fleet and at golden hour is kept. Before and after captures are in `captures/water/before/` and `captures/water/after/`, with side-by-side sheets in `captures/water/compare/`.

## Implemented

**Surface**
- Displacement is a sum of 24 directional wave components (1.3 to 26 m) with a JONSWAP-like spectrum, plus impact rings and moving swells. The same function runs on the CPU and in WGSL, so `heightAt` and `normalAt` match the rendered surface.
- Sea state follows world wind, building over about 10 s and settling over about 25 s. Calm nights are near glassy; storms reach roughly 0.75 m significant height. Waves fade in shallows and sheltered water.
- Shading detail comes from four 256² FFT cascades (83, 19.3, 4.7 and 1.21 m tiles) with mip-mapped slope variance, drifting gust patches and far-field wind lanes.
- CDLOD quadtree surface mesh.

**Shading**
- Planar reflection (`lakeReflection`) at half resolution with depth-aware distortion and anisotropic blur from slope variance.
- Vertically stretched glitter for bright reflected sources, weighted toward warm lamplight at night. Each streak fans out slightly, and at grazing angles the glints break into short horizontal flecks laid out in view-angle space, so they no longer line up like a comb. Analytic anisotropic glints for lanterns and nearby point lights.
- Roughness-aware Fresnel, screen-space refraction, absorption toward dark green-black, in-scattering, backlit crest glow, sun and moon glitter paths.
- Low sun and moon are occluded by distant mountains through a coarse horizon grid.
- Shoreline lapping and foam, wind streaks in rough weather, soft contact with geometry, foam below waterfalls.
- Storm whitecaps break in ragged segments on the lee face of the higher crests. Up to 600 GPU spray puffs lift off passing crests and blow downwind.
- The reflection pass is off when no lake is in view or the camera is in a windowless room, and drops resolution when little water is visible or the sea is rough.

**Interaction**
- Procedural rain rings.
- Impacts are irregular. Each ring has its own seed, a bulging front and uneven strength (matched on CPU and GPU), and its crests break into arcs. Ripple impulses have ragged footprints, splashes add off-centre and delayed secondary hits, and steep slopes saturate softly and carry chop.
- A 512² wave-equation ripple grid covering 76.8 m around the camera, and a 384 m wake field that keeps foam and turbulence for tens of seconds.
- Analytic Kelvin wakes for up to 16 movers.
- Large movers (wake size 8 or more, including the squid) raise a travelling swell. Without a creatures module, `squid:appear` stages a stand-in swell.
- Large submerged bodies show as a dark shape through the surface, even from a low camera at night. When the creatures module draws its own squid silhouette, `settings.shadow` scales that contribution. Otherwise water draws a soft silhouette of its own for stand-in and generic swells.
- Local wind sources such as ventus roughen the surface.

**Seasons and weather**
- Autumn leaves collect in drifts along stretches of shore, clump against posts, jetty edges and moored hulls, and trail off in thin wind lines. Open water holds only a few strays. Size, width, curl, tilt, colour and wetness vary per leaf; dry leaves ride high and curled, sodden ones lie flat, darker and glossier. Placement is generated in 12 m tiles within about 30 m of the camera.
- Local raymarched surface mist at dawn, dusk and on calm nights, reduced when the full atmosphere renderer is present.
- Thin shore ice in deep winter, with cracks, frost, snow and broken floes at the edge.

**Underwater**
- Depth-dependent absorption and in-scattering, eye adaptation with depth.
- Looking up, the world above is compressed into a Snell window. Travelling swell and ripples bend the image, steep ripple faces break it into slivers near the edge, and the rim shimmers with a faint colour fringe. Absorption and softening grow with the path through the water. Scenery low over the horizon gets a gentler wobble so the castle stays recognizable.
- A second view above the surface supplies that scenery. It uses one fitted frustum when possible and otherwise cycles three tiles into a 1536² dome cache, so looking straight up shows no seam. Sun and moon glow is masked by scenery.
- Outside the window, total internal reflection shows darker, faceted water with a silvery sheen toward the rim, the mirrored lakebed in the shallows and a screen-space mirror of nearby submerged objects.
- Below about 14 m the medium turns colder and greyer. It brightens overhead, falls off to darkness below and in the distance, and carries drifting silt banks, low silt haze and uneven pools of light on the bed.
- Raymarched light shafts, caustics traced from the FFT field on the bed and on objects, suspended particles.
- Silt and shingle detail on the lakebed, about 20,000 instances of rocks, drowned timber, grass, pondweed and kelp, with dense weed forests at the `weed` anchors and crags outside the Slytherin windows.
- Merpeople village: 33 crude stone dwellings in ten uneven hamlets. There are three kinds: lopsided mounds of overlapping slabs, long barrows under heavy capstones, and crooked cairn towers. About a quarter are ruined. Stone is hewn and chipped, furred with algae, hung with weed and silted at the foot.
- At its heart stands a colossal broken idol, sunk to the waist and leaning, with a sheared crown and shoulder. The fallen shoulder lies half buried nearby. Scattered offerings and votive stones replace the old plinth.
- Around it: kerbed weed gardens planted in rows, tethered floats, cages and husks swaying on lines, garlands strung between roofs, a broken line of standing stones, a toppled gateway, and loose patches of half-buried flagstones and shingle. Silt drifts bank against everything.
- A ring of boulders and giant ribs marks the squid lair.
- Split waterline with a meniscus band when the camera straddles the surface.

**Rooms and harbour**
- Enclosed volumes below y = 0 stay dry. From inside them the medium is applied only beyond the walls, with caustic light thrown into the room. When `halls` has built the room, its own caustics are used and extinction behind the glass is scaled to 0.6.
- Water fills the harbour tunnel and basin, sheltered from wind and daylight.

**Boats**
- Clinker-built rowing boat, 4.6 m by 1.6 m: lapped strakes, copper fastenings, ribs, thwarts, knees, floorboards, brass rowlocks, oars, optional cargo, six liveries. Three LODs (31k, 7k, 0.6k triangles).
- Hexagonal lantern swinging on a curved prow post, with a flickering point light, halo and reflection. The hull, gunwale and thwarts shadow the boat's own lantern per pixel, with a little bounce fill. Lanterns light themselves at dusk, in gloom and in the harbour.
- Buoyancy from eight sample points, inertia, hull drag, wind drift and heel, idle rocking, collisions with shore, structures and other boats. Water is masked out of the hull.
- Autopilot along `boat_crossing` or custom paths, fleets in loose formation. When the harbour exists, boats follow the tunnel and path-find to free berths; otherwise they wait outside the mouth.
- Boats moor at berths published by castle and grounds, or at fallback spots on the shore. Each is an interactable (`use`, prompt `上船 Board boat`).
- A first pull forward on a bow-in boat swings it toward open water.
- Outside capture, an ambient fleet of seven crosses between 19:30 and 00:30.
- Without gameplay, `E` boards and leaves and WASD steers.

## Approximated
- FFT waves and the ripple grid affect shading only. Geometry and buoyancy use the analytic model.
- Refraction from below is art-directed (`settings.window`, 0.62 by default, a window of about 65° half-angle) so scenery near the horizon stays readable. Set it to 0 for physical Snell refraction. The wobble is a stylised wave field scaled to the viewer's depth.
- Deep water is clearer and brighter than physics allows, to keep the village legible. The idol and hamlets get a soft baked key light.
- Submerged geometry from other teams is relit in screen space. The share owed to local lights is estimated.
- Village lamplight is baked per vertex. The silt floor is visual only and has no collision.
- Total internal reflection mirrors only submerged objects that are on screen.
- Lantern shadowing traces an analytic hull. It covers only the boat's own lantern on its own hull, and it falls back to unshadowed light if a future lighting chunk does not call `lightAttenuation` inside `shadeSurface`.
- Leaves bob and wander in place. Jetties are known only by their colliders, so clumps along a single box collider sit at assumed pile spacing.
- The submerged silhouette is art-directed from low viewpoints. `settings.shadow` scales the creatures' silhouette by comparing the frame before and after their pass.
- Ice is visual. It slows boats but has no collision, and `heightAt` ignores its flattening.
- Boat handling is arcade-leaning: about 5.5 m/s at 0.75 throttle and 9.5 m/s at full.
- Kelvin wakes are straight behind the current heading; the wake field carries the curved trail.

## Missing
- No breaking surf.
- No passengers in fleet boats (`boats.getSeats` is available for that).
- Boats cannot capsize or be lifted by magic.
- Lakebed dressing is not regenerated on `terrain:changed`.

## API

### `water`
Core, unchanged in signature: `level`, `heightAt(x,z)`, `normalAt(x,z)`, `depthAt(x,z)`, `isUnderwater(p)`, `disturb({position,radius,strength})`, `addWake({follow,size})`, `reflection`.

Additions:
- `splash({position, radius, strength, sound?, fx?})` ripple, foam, spray and sound.
- `addWake` also takes `id, strength, foam, duration, velocity, position, swell, shadow`. The handle has `remove()`, `set(pos)`, `enabled`, `strength`, and `swell` for large movers.
- `addSwell({follow|position, dir, length, width, strength, duration, shadow})` returns `{remove}`. `shadow` scales the silhouette water draws for it; `false` turns it off.
- `isWater(x,z)`, `shoreDistance(x,z)` (positive over water), `inHarbour(x,z)`, `raycast(origin, dir, maxDist)`.
- `state` → `{waveHeight, wind, mist, ice, leaves, underwater, cameraMode}`.
- `settings` live tunables (`reflections, reflScale, waves, chop, glitter, distort, clarity, mist, leaves, ice, caustics, godrays, window, wobble, shadow, spray, interiorCaustics, ...`). For `mist`, `leaves` and `ice`, -1 means automatic.
  - `shadow` (0 to 3, default 1): strength of the dark shape under the surface. At 1 the creatures' squid silhouette is untouched.
  - `wobble` (0 to 3, default 1): refraction wobble seen from below. `belowAbs` (0.8) and `rim` (1) scale the extra absorption and the rim shimmer.
  - `deepMood` (0 to 1, default 1): the colder, darker grading of deep water.
  - `spray` (0 to 2, default 1): storm spray and breaking lips.

### `boats`
Ids are strings. Every call taking an id also accepts an object from `list()`.
- `list(filter?)` → `[{id, position, yaw, state, place, moored, boarded, lit, speed, fleet, route}]`. States: `moored idle sailing ridden arrived`.
- `get(id)`, `count()`, `nearest(pos, r)`, `current`.
- `getPose(id)` → `{position, yaw, pitch, roll, forward, up, right, velocity, speed, seat, bow, lantern, view, matrix, state, lit, boarded, progress}`. `seat` is on the stern bench; `view` is the rider's eye.
- `board(id)`, `leave(id?)`.
- `steer(id, {throttle, turn})`, both in -1..1, `turn` +1 steers right. Input on an autopiloted boat takes over unless it was launched with `locked`.
- `launch(route, {speed, lantern, startAt, endAt, loop, reverse, offset, boat, id, persist, linger, locked, dock, oars, onArrive})` → id. `speed` is m/s (default 4.5).
- `fleet(n, route, {..., spacing, spread, keep})` → array of ids with `.id` and `.release()`. Replaces earlier fleets unless `keep`.
- `spawn({position, yaw, lantern, livery, cargo, id, persist})`, `remove(id)`, `clear(all?)`, `stop(id)`, `setSpeed(id, v)`, `setLantern(id, on|'auto')`, `setPose(id, {position, yaw})`, `impulse(id, v)`.
- `getSeats(id)` in the shared seat format, `route(name)` → `{length, total, at(u)}`, `moorings()`, `settings`, `size`.

Launched and spawned boats are temporary and are cleaned up after arriving, once out of sight. Pass `persist: true` to keep them. Abandoned moored boats return home.

### Events
- Emitted: `boat:boarded {id}`, `boat:left {id}`, `boat:launched {id, route}`, `boat:arrived {id, route, position}`, `boat:fleet {id, ids, route}`, `water:disturb`, `water:splash`, `water:wake`, `audio:play` (splash, knock, and oars when gameplay is absent).
- Handled: `water:disturb`, `water:splash`, `water:wake` (repeat with the same `id` to move it, `remove: true` to end), `squid:appear`, `squid:hide`, `boat:launch`, `boats:fleet {n, route, ...}`, `boats:clear`, `gameplay:boat`, `terrain:changed`.

### Controls and flags
Sandbox controls for reflections, wave height, ripples, distortion, glitter, clarity, caustics, god rays, underwater window, underwater wobble, submerged shadow, storm spray, mist, leaves, ice, splash, swell, fleet launch and clear, evening procession, boat speed and lantern brightness. URL flags: `boats=0`, `lakebed=0`, `fleet=0`. Stats: `extraParticles_water`, `boats`.

## Viewpoints
`s1_reveal`, `s1_start`, `lake_low` at night, and `water_under_castle`, `water_snell`, `water_shallows`, `water_shore`, `water_weed`, `water_village`, `water_slytherin_window`, `water_harbour`, `water_boats`. `water_under_castle` and `water_village` were reframed in the polish round. Captures from before and after it are in `captures/water/before/` and `captures/water/after/`; `15b` and `19b` reuse the old camera positions. They were taken with the in-progress castle, terrain, grounds and creatures. `captures/water/full_world_s1_reveal.jpg` uses the full published world. The numbered files directly in `captures/water/` are the original set.

## Cost
Measured at 1920x1080 on the RTX 5080 with the in-progress castle, terrain, grounds and creatures, taking the least contended sample.

| View | Own passes | Reflection | Total |
|---|---|---|---|
| s1_reveal, night | 0.39 ms | 0.65 ms | 1.0 ms |
| lake, day | 0.45 | 0.57 | 1.0 |
| storm | 0.72 | 0.57 | 1.3 |
| rain close-up | 1.00 | 0.65 | 1.65 |
| jetty | 0.61 | 0.53 | 1.1 |
| underwater, looking up | 0.56 | 0.27 | 0.8 |
| underwater, straight up | 0.53 | 0.25 | 0.8 |
| weed forest | 0.30 | 0 | 0.3 |
| village | 0.48 | 0 | 0.5 |

Storm spray costs about 0.02 ms. Boats, leaves and lakebed geometry are drawn in the engine's opaque pass and are not in these figures; the whole opaque pass in the village, including other teams' geometry, measured about 0.5 ms. The village has about 240,000 vertices. CPU is typically 0.05 to 0.2 ms, about 0.15 ms with a fleet of ten nearby. Generating leaves after a camera jump to the shore takes about 10 ms once. VRAM is about 140 MB. Load takes 3 to 7 s, about 1 s of it for the lakebed and village.

## Known issues
- The lantern hangs ahead of the bow and off to starboard, so the forward starboard planking is genuinely lit. The shadowing change is subtle from most angles.
- Whitecaps can still look blobby from directly above, and storm spray reads as soft puffs.
- In the tiled refraction mode, moving objects above water update every third frame, and the first frames after a camera cut fill in over three frames.
- The meniscus line is nearly straight on calm water.
- Transparent effects drawn before the underwater composite are fogged by the depth behind them. Magic draws after it.
- The idol's face and the garden crops look simple up close.
- The dense leading once seen in the Slytherin windows is gone. See `docs/status/integration.md`.

## Inventions
The village layout and its three dwelling types, the sunken crowned idol with a dying ember in one eye socket, offerings at its foot, tethered bladders, cages and leashed husks, cultivated weed, pearl lamps, bioluminescent weed, the giant skeleton in the squid lair, and the crook-mounted lantern swung to starboard.

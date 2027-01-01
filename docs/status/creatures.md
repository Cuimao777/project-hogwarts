# Creatures & ghosts: status

Module `src/modules/characters-creatures/` (order 55, `alwaysUpdate`). Services `creatures`, `owls`, `squid`, `ghosts`. Stats `animals`, `extraParticles_creatures`.

Everything is generated in code. Bodies are SDF sculpts meshed with surface nets or wrapped lofts, skinned in a shared WGSL shader, with GPU-baked feather, fur, scale and skin textures. Captures are in `captures/creatures/`.

## Polish round
This round rebuilt the squid shadow in world space, resculpted the sleeping cat, reworked the hippogriff and unicorn, softened owl flight, made the daily post fly in for real, protected followed owls, moved model building off the main thread and made lake life easier to see through the Slytherin windows. Every earlier call still works. Before and after captures are in `captures/creatures/before/` and `captures/creatures/after/`, with side-by-side sheets in `captures/creatures/compare/`.

- **Squid shadow.** The shape now comes from the real submerged body and stays registered with it when the scene is frozen and orbited. Placement is chosen once in `appear`. New `glimpse` (one passing arm) and `swell` (surface swell only) modes. A follow-up made requested appearances a little more legible.
- **Loading.** Model builds start in `prepare`, the six systems load together, and finished models are installed before the first frame.
- **Sleeping cat.** A new curled sculpt with a folded haunch, tucked paws and the head resting on them, a baked irregular tabby coat, eight shells of fur with guard tufts, a rim sheen and slow breathing. The same model serves every `creatures.spawn('cat', {script:'sleep'})`.
- **Hippogriff.** Eagle skull with a hooked bill and an overhanging brow, layered hackles running down the neck into the coat, feathered forelegs, fuller folded wings and legs tucked in flight.
- **Unicorn.** Finer anatomy, a satin coat with faint dappling, a long flowing mane and tail, and a faint pearly sheen.
- **Owls.** Shingled contour feathers over the torso, tail coverts, extra covert rows, flight feathers that bend along their length, a stroke that travels out along the wing, and a swept dive in place of the bunched one.

## Implemented

### Owls (`birds/`)
- 320 persistent individuals: 96 tawny, 77 barn, 64 brown, 32 eagle, 29 screech, 22 snowy. Each has a name, temperament (eight kinds), size, energy, boldness, nocturnality, a home perch and its own plumage blended from two or three morphs per species.
- Model: one seamless torso, neck and head wrapped over a sculpt, with a sculpted facial disc and ruff, large eyes with blinking lids and catchlights, hooked bill, ear tufts, talons on IK legs, loose feathers on the head and overlapping rows of contour feathers over the back and belly. Each wing has 23 individual flight feathers under several covert layers on both faces. Feathers spread, twist and bend through the stroke, the hand trails the shoulder, and the wing morphs into a folded shell when perched. 40 bones, three LODs (about 20k / 4k / 1.1k triangles).
- Perched life: sleep, preen, ruffle, wing stretch, shuffle, saccadic head tracking of the viewer.
- Flight is steering based: heading, pitch and speed integration, coordinated banking with a stabilised head, flap and glide cycling, climbs, dives, takeoff crouch and landing flare. Fliers avoid plan building volumes, roofs and bridges and sometimes route over them.
- Daily rhythm: about 100 owls aloft at night and 25 by day, fewer in storms. Tasks are hunting over the lawns, weaving between towers, circling, visiting perches, carrying post out toward Hogsmeade, and an occasional spiral through the stair well.
- Breakfast post at 08:00 (09:15 at weekends). Couriers fly in from wherever they are. About 45 s beforehand they leave their roosts and gather in the sky outside the hall. 90 owls enter through the `owl_entrance` windows, sweep low along the aisles, drop letters, parcels, newspapers, scrolls and the odd howler to seated students (`npcs.postRecipients` / `deliverPost`), and some linger on the tables. Jumping to that time finds the post already in the air.
- Perches: the 330 roost anchors published by interiors, every anchor tagged `perch`, and rooftop spots derived from the plan when few anchors exist. Without interiors a fallback timber roost and shell are built.
- A followed owl is never relocated, recruited for the post or a fly-by, or rescaled, and it is simulated every frame. Following is detected from `gameplay:owl`, from `owls.follow(id)`, or when a caller keeps polling one owl with `owls.get` or `creatures.get`.
- `captures/creatures/owl_day.log` records one owl's state changes over a simulated day.

### Giant squid (`lake/squid*.js`)
- About 50 m long, 39k triangles, eight arms and two tentacles on independent verlet chains, jet-pulsed swimming, chromatophore waves.
- Lurks around `squid_lair`. Every 5 to 12 minutes it may appear near the viewer: a shadow, a passing arm or only a swell at most times, a lazy raised arm or a surfacing on warm, dry days. It passes the Slytherin windows every few minutes while someone is inside.
- Disturbs the water through `water.addWake`, `disturb` and `splash`.
- Submerged shadow: the depth and normals of the rendered body are captured before the water is drawn (`creatures.squidBody`) and combined with a soft volume built in world space from the simulated body and arms. The result is blurred and composited over the surface (`creatures.squidShadow`, afterWater 10) with ripple wobble, a travelling swell and disturbed reflections. `water.settings.shadow` scales it.
- Spontaneous appearances stay faint: the mantle dips forward and most arms trail down, so only part of the body reads.
- Requested `shadow` appearances (any `appear`, `squid:appear` or spawn) show more of the outline. The mantle rides nearly level, four arms trail in separate lanes and fade toward their tips, and blur, murk and the diffuse mass are reduced. The lanes are chosen once in `appear`, with the arm nearest the viewer riding lowest. Visibility follows the requested depth, and `strength` above 1 is eased in (at most 1.3x). Without a `position` the squid is placed far enough out for most of its length to fit the frame.

### Ghosts (`ghosts/`)
Six original apparitions with pearly translucent shading, a faint point light, cloth on a verlet chain with shader flutter, and a refractive wake. They drift between waypoints in their haunts, pass through walls, turn to watch the viewer and speak a line when approached. Two extra ghosts join the Great Hall at mealtimes.

### Ecosystem
| Kind | Count | Habitat and behaviour |
|---|---|---|
| crow, raven | 50, 7 | Three flocks and three raven groups. Circle towers, forage on lawns and flush when approached, perch, roost at night. |
| bat | 96 | Eight colonies at the harbour, towers, courtyards and shore. Out from dusk, absent in winter and rain. |
| firefly | 14 swarms | Shore and forest edges on calm summer evenings. |
| hippogriff | 5 | Paddock. Walk, trot, preen, paw, bow to a visitor, fly circuits by day, rest at night. Five coats. |
| unicorn | 3 | Mare and golden foal, plus a silver yearling near the Elder Oak. Shy, flee when approached. |
| thestral | 6 | Forest grove. Stand still for long spells, glide more at night, approach the curious. |
| deer | 29 | Six red deer herds with stags along the forest edge. Graze, rest at midday, flee together. |
| rabbit | 35 | Seven warrens. Most active at dawn and dusk, hide in rain. |
| cat | 11 | Marmalade asleep at `hero_cat`; the caretaker's cat prowls corridors on the nav graph and runs to fetch him; six house cats; three outdoor cats. |
| centaur | 3 | Watch, draw a bow, speak, withdraw. |
| spider | 8 | Acromantula colony with an elder in Spider Hollow. Stalk and rear. |
| eyes | up to 5 pairs | Appear in the deep forest at night and vanish when approached. |
| fish | about 580 | 34 shoals of roach, perch, trout and pike in the shallows, weed and outside the Slytherin windows. Scatter from divers and the squid. |
| grindylow | 38 | Weed forests. Mob divers in groups. |
| merfolk | 14 | Village. Sentries with spears bar the way. |

Quadrupeds share a procedural gait (walk, trot, gallop, bound) with IK legs, slope alignment and poses for grazing, lying, sitting, bowing and rearing.

### LOD and simulation tiers
- Up to three mesh LODs per species, frustum and distance culling, per-species draw distances (70 m for cats to 700 m for flying owls).
- Simulation runs every frame near the camera and at 2 to 20 Hz further out. Pose solving is throttled with distance and under load; distant fliers, crows, bats and fish use baked cycles.
- `prepare` fetches every system's sources and starts up to three background workers on all models: owls, squid, ghosts and corvids first, then land and lake animals. In `init` the texture bake and all shader compiles overlap. Kinds and controls keep their fixed order.
- Models finished by `start` are installed behind the loading screen. `start` waits up to 1.5 s for stragglers. Anything later is installed in slices (rig, then staging and upload per LOD) within about 2 ms a frame, and the finished batches join the scene together so the engine rebuilds its layout once for the group. Buffer space for late models is reserved during load. If an animal comes into view before its model is ready, that model jumps the queue and the animal appears when it lands.
- `animals` counts living creatures currently active in the world. Roosting bats, hidden crows and rabbits, ghosts, fireflies and eyes are excluded. Fish are included.

## Approximated
- **Squid shadow.** The lake absorbs about 0.4 per metre, so the real body alone is nearly invisible a few metres down. Its visibility is extended with the composite described above, seen along the same straight ray the water uses. From a camera just above the surface a truly foreshortened body only reads within roughly 10 to 40 m. The faint light in the stirred water around it is artistic.
- **Owl post.** In the daily post a courier is moved only when it is unseen and more than 420 m from the hall, or shut in a room with no way out; it then joins 160 m out. Requested and staged deliveries (`owls.deliver`, `owl:deliver` without a natural source, `source:'cinematic'`) still place distant couriers straight into the inbound stream so they arrive at once. When the viewer is in the hall, about half the deliveries favour the stretch in front of them. Owls keep their true size; carried mail of unfollowed owls is drawn larger with distance. The automatic post always uses at least 90 owls.
- Window transits and the last metres of a landing are guided curves.
- Avoidance uses plan volumes, so decorative spires, buttresses and interior furniture can be clipped.
- Post to Hogsmeade turns back 400 to 600 m out. Delivery to a room without an owl entrance becomes an outbound post flight.
- The named forest glades sit on steep slopes in the current terrain, so unicorns, thestrals and centaurs settle on the gentlest ground within about 260 m.
- Three fish shoals are relocated near a diver to keep open water populated, and two shoals pace past whichever Slytherin window is watched. Fish outside those windows are drawn about twice life size, and fish and squid seen through the glass are lit against an estimate of the water's brightness. The squid's mottling and top light are exaggerated there so its body stands out from the green water.
- Crows without a free perch disappear into the trees.
- Hippogriffs bow to anyone who comes close.

## Missing
- Thestral invisibility and carriages, riding, combat, spider webs, merfolk song.
- Other creatures from the research notes (poltergeist, house-elves, werewolf, troll, dementors, phoenix and so on).
- Foot locking on slopes and per-foot terrain IK. No collision between land animals and most props.

## API

### `creatures`
`count(kind?)`, `counts()`, `kinds()`, `list(kind?)` (ids; fish, fireflies and eyes only when a kind is given), `get(id)`, `query(pos, r, kind?)`, `nearest(pos, kind?)`, `spawn(kind, o) -> id`, `remove(id)`, `clear()`, `settle()`, `setCalm(bool)`, `stats()`, `prewarm(kinds?)`, `setGlassGain(k)`, `act(id, action, seconds?)`, `hide({position, radius, kind?})`.
`prewarm` returns a promise that resolves when the background model builds are done; listed kinds go first. `stats().prewarm` reports progress. `worstInstallMs` and `worstKey` cover only installs after loading, `atLoad` and `loadMs` those done during load, `eager` the models taken from workers in `init`, and `perKey` the main-thread cost of each model. `stats().timing` entries overlap, so they add up to more than `loadMs`. `setGlassGain` scales the lighting of lake life seen through submerged windows (default 1, 0 restores plain lighting).
`act` changes what a land animal on the ground is doing and returns whether it did. Actions: `idle`, `graze`, `rest`, `sleep`, `sit`, `groom`, `preen`, `paw`, `alert`, `watch`, `bow`, `rear`, `stretch`, `aim`. Without `seconds` a spawned animal holds the action and a resident keeps it for 10 s. Afterwards a spawned animal goes idle and a resident resumes its routine. Flying animals, posed spawns and curled sleeping cats refuse.
`hide` removes resident land animals inside a circle (default radius 80 m around the camera; `kind` may be a list) and returns `{release(), count, ids, active}`. Animals that wander in or are resettled there are hidden too. Spawned animals, birds and lake life are unaffected.
`get` returns `{id, kind, name, position, forward, velocity, state, ...}`.
Spawn options: `{position, yaw, script, duration, scale, variant, species, count, dir, carry, pose, defer}`. A spawn builds its model on the spot if it is not ready yet. `defer: true` lets it appear a moment later instead (the default for sleeping cats). Scripts: `idle`, `sleep`, `perch`, `flyby`, `cross`; land animals also accept `graze`, `sit`, `bow`, `rear`, `rest`, `fly`. Kinds: `owl` (or `barn_owl` etc.), `squid`, `ghost` (or a ghost id), `crow`, `raven`, `bat`, `firefly`, `unicorn`, `unicorn_foal`, `thestral`, `hippogriff`, `deer`, `stag`, `cat`, `caretaker_cat`, `rabbit`, `centaur`, `spider`, `eyes`, `fish`, `grindylow`, `merfolk`, `mermaid`.

### `owls`
`list(filter?)`, `get(id)` → `{id, name, nameZh, species, temperament, size, position, forward, velocity, speed, state, task, carrying, room, flying, goal, followed}`, `count()`, `nearest(pos, flying?)`, `census()`, `species()`.
`possess(id)`, `steer(id, {dir, speed, flap})`, `release(id)`.
`flyby({near, dir, target, count, species, speed, carry})`, `deliver({room, count, natural, staged, spread} | {npc} | {position})`, `summon({position, land, yaw, duration, follow, carry})`, `land(id, position, o)`, `setActivity(k)`, `watch(id)`, `unwatch(id)`, `history(id)`, `follow(id | null)`, `following`.
- `deliver` with `natural: true` or `staged: false` makes couriers fly the whole way. `natural: false` or `staged: true` forces the immediate arrival. By default only `source: 'creatures'` and `source: 'npcs'` are natural. `stats().owls.flown` and `.relocated` count each.
- `follow(id)` marks an owl as followed and `follow(null)` clears it. `following` is the current id. An explicitly followed owl sent to `land` flies there instead of being moved closer. `watch(id)` also protects the owl from recruitment until `unwatch(id)`.

### `squid`
`appear({position, mode, duration, dir, heading, side, speed, instant, exact, depth, lead, strength, swell, arm, arms})`, `hide(instant?)`, `pass({side, distance, speed, duration, instant, lead, at})`, `setFrequency(k)`, `state` → `{mode, phase, position, velocity, forward, visible, length}`.

| Option | Meaning |
|---|---|
| `mode` | `shadow` (default), `surface`, `tentacle`, `window`, `glimpse`, `swell`. `glimpse` (also `passing_arm`, `passing`, `skim`) shows one arm gliding just under the surface. `swell` (also `swell_only`, `hint`, `ripple`, `wake`) shows only the disturbed surface. `arm` still means `tentacle`. |
| `position` | `[x,y,z]`, `[x,z]` or `{x,y,z}`. x and z are honoured exactly: `state.position` starts there. Without it, a spot in view is chosen once inside `appear` and never changed afterwards. |
| `dir`, `heading`, `yaw` | Direction of travel, as a vector or as radians (`atan2(x, z)`). Also `direction`, `forward`. When given, the course is held exactly. Otherwise `side` (±1) picks which way it crosses the view. |
| `depth` | Metres below the surface. Defaults: shadow 5.2, glimpse 9, swell 12, surface 2.4, tentacle 6. `exact: true` with a negative `position.y` also pins the depth. Without either, `position.y` is ignored as before. |
| `exact` | Holds the course even without a heading. |
| `lead` | Start this many metres behind `position`. |
| `arrive` | Kept for callers that pre-offset `position` by the earlier run-up of `speed * min(duration, 30) * 0.4` metres. When present and `lead` is not, that run-up is applied. |
| `strength` | Scales the submerged shadow (default 1, also `intensity`). |
| `swell` | Scales the surface swell and disturbance (default 1). |
| `arm`, `arms` | In `shadow`, `arm: true` brings one arm close under the surface and `arm: 'surface'` lifts it partly out. `arms` sets how many arms ride near the surface (4 in a requested shadow, 3 in a spontaneous one, 1 in glimpse). Beyond four, every other arm rides deeper. |
| `speed`, `duration`, `instant` | m/s, seconds, and skip the rise. |
| `natural` | `true` gives the fainter look and placement of a spontaneous appearance. |
| `distance` | `pass` / `window` only: metres off the glass (default 8.5). |
| `at`, `lead` in a pass | `at` is the world x where the body starts (a position is also accepted). `lead` starts it that many metres behind `at`, or behind the usual reference x (the camera's, or the window's) when `at` is omitted. Defaults are `lead: 45`, or `lead: -2` when instant. |

`squid:appear` emitted for `glimpse` and `swell` carries `mode: 'shadow'` and `variant` with the actual mode, so existing listeners keep working. `state.mode` reports the actual mode.

### `ghosts`
`list()`, `get(id)`, `count()`, `summon({position, path, id, speed, loop, once, duration, yaw, snap}) -> id`, `dismiss(id?)`, `setEnabled(bool)`.

### Events
In: `owl:flyby` (sets `e.owl`), `owl:deliver`, `owl:summon`, `owl:follow` (`{id}`), `gameplay:mode`, `creature:spawn` (sets `e.id`), `creature:remove`, `squid:appear`, `squid:hide`, `ghost:summon`, `ghost:dismiss`, `gameplay:owl`.
Out: `owl:delivered`, `creature:spawned`, `creature:alert`, `creature:bow`, `creature:attack`, `creature:say`, `ghost:summoned`, `ghost:touch`, `ghost:say`, `squid:appear`, `squid:hide`, `squid:pass`, `audio:play`.

### Controls and params
`owlActivity`, `owlPost`, `owlFlyby`, `autoPost`, `squid_shadow`, `squid_surface`, `squid_tentacle`, `squid_window`, `squid_glimpse`, `squid_swell`, `squid_hide`, `squid_freq`, `ghosts`, `ghostSummon`, `hippogriffFly`. URL: `?creatures=owls,squid,ghosts,birds,land,lake`, `?owls=N`, `?prewarm=0` (build models on demand). Debug layer `creatures_owls`.

## Viewpoints
`creatures_owlery`, `creatures_paddock`, `creatures_unicorns`, `creatures_thestrals`, `creatures_centaurs`, `creatures_spiders`, `creatures_merfolk`. Also `great_hall` at 08:05, `s1_reveal` with `squid:appear` and no position, `hero_study` for the cat, `water_slytherin_window`.

## Cost
Measured with `--modules characters-creatures` at 1920x1080 on the RTX 5080 while other teams shared the machine. GPU cost is the difference between frames with and without creatures drawn, so treat it as rough.

| Scene | Drawn | CPU ms | GPU ms |
|---|---|---|---|
| Castle overview, day | 18 | 0.12 | under 0.1 |
| Castle overview, night | 35 | 0.10 | under 0.1 |
| Inside the owlery | 253 | 0.4 | 0.3 to 1.2 across runs |
| Great Hall during the post | about 200 incl. mail | 0.6 | 0.1 to 0.3 |
| Paddock | 4 to 9 | 0.1 to 0.3 | 0.1 to 0.3 |
| Underwater among shoals | 150 | 0.1 to 0.5 | 0.1 |
| Squid shadow at `s1_reveal` | - | 0.13 | under 0.1 |

Load time is 2.3 to 3.5 s on a shared machine, nearly all of it compiling the shared creature shader. All models together take about 3 s of worker time on a quiet machine. With terrain, castle and water loaded, every model was ready before `start` and installing the 16 land and lake models took 40 to 90 ms in total behind the loading screen. When installs were forced into play, the slowest slice was about 5 ms. Hero quadrupeds use 45k to 50k triangles at LOD 0 and the sleeping cat 65k including fur shells. The table predates the polish round.

A full-world run loaded every module without errors, reported about 1100 animals, and gameplay's OWL mode took possession of an owl. The engine attributed 0.86 ms CPU to this module in that run.

## Known issues
- Inside a crowded owlery the GPU cost can approach or pass the 1 ms budget. The high-detail owl LOD was pulled in from 9 m to 6.5 m after the last measurement.
- If this module is loaded almost alone, a few models may still be building after load and an animal can appear late. In capture mode, or without worker support, models are still built synchronously when needed.
- Because explicit positions are now honoured exactly, `squid:appear` at the `squid_reveal` anchor seen from `s1_reveal` puts the squid far out near the horizon. Omit `position` to have it placed in view.
- If the clock is started less than about 45 s before breakfast, natural couriers arrive late because they fly from the owlery.
- Owl wings still pass through an awkward shape mid-fold. Flight feathers are driven in groups of two or three.
- The walking cats, rabbits and the centaur and merfolk faces are the weakest models. The hippogriff's bow is stiff, its tucked forelegs compress in flight, and the join between neck and breast can still show. The unicorn's mane falls on one side only.
- Thestrals are hard to make out under dense canopy.
- Ghosts can show overlapping inner surfaces.
- Some perch anchors from other teams sit slightly off the visible surface.
- Most original captures used the work-in-progress castle and halls modules, which were not live yet, so some before and after pairs differ in their surroundings.

## Artistic inventions
The six ghosts: Brother Aldous Vey the Lamplighter, Lady Ysolde Marrow the Veiled Astronomer, Sir Corvane Ashgrove the Oathless Knight, Mistress Hester Quill the Unfinished Scholar, Old Tobin Reed the Ferryman, Wren Halloway the Chorister. Named hippogriffs (Stormfeather, Brasswing, Emberhoof, Nightplume, Rosethorn), centaurs (Rhoswen, Maelor, Cadoc), cats and owls. The squid's 50 m size, reddish hide and the faint luminescence of the water it stirs. Summer fireflies by the lake.

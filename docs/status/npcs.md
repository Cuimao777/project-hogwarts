# Students & staff (`characters`)

Module `src/modules/characters/`, order 50, service `npcs`, stat `npcs`. `sim/` is the crowd simulation (runs headless in node), `art/` is the character renderer and animation, `fx.js` and `bedding.js` hold small effects, `main.js` wires them to the engine. `contract.js` documents the interface between the two halves. Creatures and ghosts belong to `characters-creatures`.

## Implemented

### People
- 1040 people by default, adjustable from 0 to 2400. Identities are deterministic and survive population changes.
- 44 staff: 18 hand-authored (headmaster, deputy, subject masters, flying instructor, matron, librarian, caretaker, gamekeeper), 18 assistant tutors so parallel classes have teachers, and 8 helpers. The rest are students across four houses and seven years, including 24 prefects, a Head Boy and Head Girl, and four Quidditch squads of ten.
- Every person has a unique original name, year, house, appearance, 12 personality traits, a weekly timetable, a current goal, friends and rivals, favourite haunts, fatigue, hunger, mood, wetness, and a short memory of up to 8 events. Traits shape choices, punctuality, reactions and animation energy.
- Students belong to cliques of 2-5 who share plans, walk together and sit together.

### Schedule
- Three lesson periods on weekdays (09:00-10:30, 11:15-12:45, 14:15-15:45) over 13 subjects, with electives from year 3, flying for juniors, free periods for seniors, and one night Astronomy class per weeknight.
- Activities: waking, breakfast, owl post, lessons, breaks, reading, chatting, spell practice, flying lessons, Quidditch practice and matches, spectating, free flying, library, homework, lakeside walks, lounging, snow play, clubs, detention, infirmary, visiting the gamekeeper, posting letters, dinner, feasts, common room, dormitory, sleep, night patrols and sneaking through secret passages. Patrols can catch sneaks and send them to bed.
- Weekends: later mornings, a Saturday Quidditch match with spectators, a Sunday feast. Seasons shift outdoor and study preferences, add exams in summer, snow play and winter cloaks in winter, lighter dress in summer, and Hallowe'en, Christmas and End-of-Term feasts.
- Weather moves outdoor plans indoors, cancels or relocates outdoor lessons in heavy rain, and keeps some hardy seniors outside under a shield.
- The Great Hall seats about 530-600, so meals run in staggered sittings, some students take packed lunches, and latecomers queue or eat nearby.
- `bell:ring` at every lesson boundary, at 18:00 and at curfew. Classroom doors open as the end bell rings and classes file out over several seconds.
- Two readers take turns at `hero_window_seat` from early evening until 06:00. The evening reader is a fifth-year with a curated look (see Characters).

### World integration
- `roomLights.schedule.fn` is wrapped. Occupied rooms are lit, dormitories go dark as their occupants fall asleep, and an ambient share of windows stays lit: about 71% of plan windows at 21:30, 62% at 23:30, 38% at 01:00 and 19% at 03:00. Manual overrides are respected.
- `door:open` / `door:close` for doors crowds pass through.
- Seats and spawn points come from `interiors` / `halls` (`getSeats`, `getSpawnPoints`), including seats that arrive late. Unfurnished rooms get fallback seating derived from plan data (Great Hall tables from `layout.tables`) and simple stand-in furniture.
- Outdoors, crowds adapt to what other teams built: courtyard fountains and benches (`castle.seats` or seat-tagged anchors), Quidditch stands with their stairs and goal hoops, glasshouse benches, and avoidance of trees.
- Courtyard crowds gather in a handful of well separated clusters beside fountains, plinths and benches, with open ground between. Benches are favoured, and people also sit on steps found from colliders (stepped plinths and short flights). About one clique in six spends its free time in a court strolling abreast and chatting.

### Navigation
- Cached reverse Dijkstra trees per destination, three access profiles (student, staff, secret) and three cost variants to spread traffic. Requests are served within about 0.7 ms per frame.
- Each walker keeps a lane on the right of the path. Lane widths are fitted lazily to real collision, and local grid paths lead around furniture.
- Near tier (60 m indoors, about 90 m outdoors, at most 360 people): steering, local avoidance, yielding to the player, corner smoothing. Far tier: progress along the path in interleaved slices.
- `nav:changed`: affected walkers wait, grumble (`npc:say`) or detour according to patience, temper, urgency and whether they have been caught out before. Some take secret passages. Anyone standing on a moving stair rides it and walks off at the new landing.
- Time jumps repopulate the world for the new hour, including people part-way along their routes. Typically 80-300 ms; around 0.5 s with full interiors, and occasionally longer on a heavily loaded machine.
- Time-lapse: days longer than about 530 s run normally; below that walkers speed up; below 200 s distant people jump between activities; below 16 s a slowly drifting representative crowd replaces the schedule. Scripted per-frame `setTime` streams are recognised as time-lapse.

### Pacing on a 1440 s day
One in-world hour is 60 s and the castle is several hundred metres across. The simulation responds with look-ahead departures, a brisk 2.1 m/s walk and jogging when late, double periods, nearby consecutive classrooms, field lessons that take a whole morning, packed lunches, substitution of unreachable leisure with something nearby, broom commutes for flyers, and up to 3x catch-up for people nobody can see. The catch-up eases in and out near the camera. During normal play visible and followed characters walk everywhere. Relocation is limited to time jumps, staging, heavy time-lapse, and seats that an interior supplies late. A followed character's remaining day is replanned around real walking pace.

| Monday | 1440 s | 3600 s | 4800 s |
|---|---|---|---|
| In class 10 min after each bell | 97% / 94% / 89% | 100% / 100% / 100% | 100% / 100% / 100% |
| Average share walking 07:00-21:00 | 31% | 26% | 23% |
| Walking share of six followed characters | 33-53% | not measured | 16-29% |

`docs/requests/npcs.md` recommends 4800 s. Any length in the 3600-4800 s range works without changes.

### Reactions
- Sudden rain: people run for the nearest doorway, some hunched with an arm over their heads. A minority, mostly seniors and staff (111 of about 490 in the test), casts a rain shield through `magic.cast('shield', {source:'npc', ...})`, or an own canopy when `magic` is absent.
- `crowd:react` kinds `lookup`, `cheer`, `gather`, `flee`. Also meteors, lightning, nearby player spells, a surfacing squid, summoned ghosts, and the caretaker answering his cat's `creature:alert`.
- Glances at the player and occasional greetings. Conversation circles with a rotating speaker and listeners who look at them. Friends greet and rivals snipe in passing.
- Visible breath in the cold, `surface:footprint` in snow, carried lantern and wand lights, practice sparks, snowballs, quiet footsteps.
- 155 bilingual lines in 47 categories.

### Characters
- 52-bone skeleton, 4-influence GPU skinning, 161 modular parts built at load, per-person body and face morphs.
- Four student outfits (school robes with house trim and optional striped scarf, Quidditch kit with a flying cloak, winter cloak, summer shirtsleeves), 29 hair styles, 6 beards, glasses, prefect badges.
- 11 staff archetypes with 15 costumes and 11 hats.
- 24 procedural animations with IK, crossfades, gaze and per-person variation: idle, walk, run, sneak, sit, eat, talk, listen, read, write, cast, cheer, lookup, sleep, wake, fly, grumble, wait, teach, receive, shield, cower, watch, tend. Gait matches ground speed and adapts to stairs. Seated characters find the table in front of them.
- Robes, scarves, sleeves and hair sway with motion and wind.
- Four LODs to 10 / 24 / 60 / 450 m, capped at 32 / 120 / 520 / 1280 characters, about 18k / 3.3k / 830 / 280 triangles each. Beyond 160 visible characters, distant ones in the same situation share poses. Characters in rooms that cannot be seen are culled.

### Art pass
Before and after captures with matching names are in `captures/npcs/artpass/before/` and `captures/npcs/artpass/after/`; side-by-side sheets are `captures/npcs/artpass/compare_*.jpg`. The public API is unchanged.
- **Robes** hang nearly straight from the shoulders in irregular vertical folds, modelled in the mesh and reinforced by drape normals. Hems are narrower and shoulders rounder. Staff robes follow the same cut. When walking, the cloth follows each leg with a little lag and nearby robes are pushed out by the knees and shins in the vertex shader.
- **Faces** at the nearest LOD have a denser head with brow ridge, cheekbones, shaped nose, eyelids and modelled ears. Painted features are softer, skin has roughness zones and warm occlusion, and student proportions are slightly younger.
- **Hair** has stronger strand texture, a two-lobe anisotropic highlight that follows the combed direction, a softer hairline, slimmer locks, loose strands and ragged ends.
- **Hands** rest with the fingers together in a gentle cascade and the thumb tucked in, hanging clear of the robe.
- **Window reader.** Whoever sits at `hero_window_seat` is turned three-quarters toward the glass, curled up with knees raised and the book on her lap. A soft warm key lights her face and page. She turns a page in two of every three 14 s cycles and looks out of the window in the third. She keeps full detail from a distance.
- **Flyers** lean over the broom with both hands on the shaft and knees tucked. Quidditch players wear a cloak that streams behind. Chasers attack in a loose formation, carry and pass the quaffle and shoot at the hoops; keepers guard the real hoops and sometimes save.
- **Feast.** Diners shuffle along the bench, turn slightly and use six seated postures. Forks, food and goblets are aimed at the real plate, mouth and hand. Each house is capped to the seats at its own table; previously a staged feast larger than the Hall spilled students onto other tables. Seats and banners take the same house order from the plan, and a count in the live Hall found no student at the wrong table, staged or at a normal dinner. Hufflepuff gold is a little warmer.

## Approximated
- Cloth is driven by spring chains, vertex ripple and a simple leg push for nearby walkers.
- Feet on stairs follow the slope and ignore individual treads.
- Eyes and mouths are painted on a shaped head, with blinking and mouth movement.
- Sleepers in bed show only their head on a pillow; the body is a shaped quilt.
- Mounting a broom and getting in or out of bed snap.
- Quidditch is choreographed flight with passes, shots and saves. There are no bludgers or snitch, and the score is not exposed.
- Sleepers beyond the number of beds, and some overflow in crowded rooms, are hidden.
- Planning distances between arbitrary rooms are estimated through hubs.
- Friendships and rivalries are fixed at generation.

## Missing
- No Hogsmeade visits, villagers or boat arrivals.
- No lip sync, facial expressions beyond blink and mouth, or hand-authored dialogue trees.
- Characters do not appear in planar reflections.
- At most 1280 characters are drawn at once.

## API: `ctx.services.get('npcs')`
Ids are integers from 1. Lookups also accept a staff key (`'head'`, `'deputy'`, `'caretaker'`, `'keeper'`, ...) or a name.

| Member | Description |
|---|---|
| `count()`, `setPopulation(n)`, `maxPopulation` | Population size, up to 2400. |
| `get(id)` | `{id, name, house, year, role, job, title, position, forward, yaw, velocity, speed, state, activity, anim, goal, goalEn, room, place, destination, indoors, hidden, seated, height, path}` |
| `query(pos, r, filter?)`, `nearest(pos, filter?)`, `list(filter?)` | Filters: object (`house, year, role, state, activity, room, place, staff, moving, indoors, team, name, limit`), string, or function. |
| `getSchedule(id, dayOffset?)` | `[{start, end, time, depart, activity, label, labelZh, place, placeName, subject, teacher, current}]` |
| `getTimetable(id)` | Weekly lessons by weekday. |
| `inspect(id)` | Full dump: appearance, personality, needs, sleep, meal, friends, rivals, haunts, memory, schedule, timetable, reactions, plus a readable `text`. |
| `pick(origin, dir, maxDist?)` | Ray pick. |
| `stage(name, opts?)`, `stages`, `releaseAll()` | Returns `{id, name, ok, count, ids, active, release()}`. Staged scenes survive time jumps. |
| `follow(id \| null)`, `following` | Marks someone as watched. Also driven by `gameplay:follow`. |
| `talk(id)`, `say(id, text)`, `setLanguage('en'\|'zh'\|'both')` | Speech. |
| `react(kind, pos, radius, opts?)`, `sendTo(id, place \| pos, opts?)`, `repopulate()` | Direct control. |
| `census()`, `density(pos, r?)`, `bells()`, `today()`, `stats()` | Aggregate state. `density` is 0..1 liveliness for ambience. |
| `postRecipients(n)`, `deliverPost(id \| pos)` | Owl post hand-over. |
| `wrapHallRouter(fn)` | Lets the Great Hall owner extend local routing. |

Stages (all accept `duration`, `seed`, `walkBack`):
- `feast` `{count, staff, focus, position}`: each house fills only its own table.
- `class_change` `{count, room, position, here}`: through the stair well by default, or past a chosen room.
- `courtyard` `{count, place, focus, weather}`: clustered groups, seated readers and walking pairs. About 270 people by default.
- `study` `{id}`: the reader in the window seat. The first page turn comes about 5 s after staging and again at 19 s; she looks out of the window from about 30 to 36 s. The 42 s pattern then repeats.
- `clear` `{position, radius, room}`
- `quidditch` `{teams, focus, crowd}`, `flying` `{count, place}`, `lesson` `{room, subject, count}`, `lineup` `{position, yaw, poses, spacing, ids, staff, outfit}`

**Emits:** `bell:ring {kind, hour, period, label, source}`, `door:open`/`door:close {id, source}`, `npc:state {id, state, room}` (nearby and followed only), `npc:say {id, text, en, zh, position, kind, name}`, `npc:post {id, position}`, `owl:deliver {room, count, source}`, `surface:footprint`, `audio:play`.

**Listens:** `time:set`, `season:changed`, `weather:changed`, `nav:changed`, `crowd:react`, `owl:deliver`, `owl:delivered`, `sky:meteor`, `weather:lightning`, `magic:effect`, `bell:ring` (external `lesson_end` and `alarm`), `door:changed`, `terrain:changed`, `gameplay:follow`, `gameplay:inspect`, `squid:appear`, `ghost:summoned`, `creature:alert`.

**Interactables:** the 24 nearest people are registered as kind `npc` with `use` and `talk`.

**Controls:** population, walking pace, chatter, occupancy lighting, show paths, character detail, stage buttons, crowd flow here, release, cheer, ring bell. **URL params:** `npcs=N`, `npcstage=a,b`, `npclang=en|zh|both`, `npcfurniture=0`, `npccull=0`. **Debug layer:** `npcPaths`. **Stats:** `npcs`, `npcsNear`, `npcsWalking`.

## Viewpoints
- `npcs_feast` at 08:00 or 19:00, or with `npcstage=feast`.
- `npcs_courtyard` at 17:00, or with `npcstage=courtyard`.
- `npcs_pitch` at 16:45 or Saturday noon; `npcs_flying` with `npcstage=flying`.
- `stair_well` or `s4_bottom` at 10:40; `hero_study` or `s3_window` after 19:00, or with `npcstage=study`; `gryffindor_common` at 21:00; `establishing` at 21:30 and 03:00.

## Measured cost
1920x1080, `--modules characters`, uncapped, RTX 5080. GPU is the sum of opaque, prepass and shadow passes. Other teams were loading the machine, so treat these as indicative. Raw output: `captures/npcs/bench.txt`.

| Scene | Visible | CPU ms | GPU ms |
|---|---|---|---|
| Feast | 541 | 0.9-1.0 | 0.9 |
| Courtyard | 188 | 0.5-0.6 | 0.4 |
| Class change | 228 | 0.8-1.0 | 0.25 |
| Live 17:00 courtyard | 404 | 1.2 | 0.55 |
| Feast, population 2000 | 671 | 1.8-2.0 | 1.2-1.9 |

After the art pass, measured the same way (`captures/npcs/artpass/bench.txt`), everything stays inside the 1.5 ms GPU and 2.5 ms CPU budget:

| Scene | Visible | CPU ms | GPU ms |
|---|---|---|---|
| Feast | 539 | 0.8 | 1.0 |
| Courtyard | 178 | 0.6 | 0.55 |
| Class change | 227 | 0.6 | 0.3 |
| Live 17:00 courtyard | 433 | about 2.0 | 0.8 |
| Feast, population 2000 | 669 | 1.7 | 1.1 |

Simulation alone during a live class change averages 0.4-0.6 ms per frame (p99 about 2.8 ms). Load takes 0.5-1.2 s on a quiet machine. VRAM is about 80 MB.

## Verification
Logs are in `captures/npcs/test_*.txt`. After the art pass the suite passed again (`captures/npcs/artpass/test_suite.txt`) and a full 3600 s day ran cleanly (`captures/npcs/artpass/test_day_3600s.txt`).
- `node src/modules/characters/test/day.mjs [--follow] [--daylength 4800] [--day 5]`: traces six people through 24 hours with an hourly census.
- `node src/modules/characters/test/repath.mjs`: disabling a busy stair affected 124 students (42 detour, 50 wait, 32 grumble); all 124 arrived.
- `node src/modules/characters/test/suite.mjs`: 12 behavioural and API checks pass.
- In the interiors team's in-progress stair well, moving four stairs put 44 riders aboard; all rode and walked off, and no walker was left off the floor.
- `node tools/capture.mjs --modules characters --strict` and a full-world capture ran without errors.

Castle, interiors and halls were still placeholders in the live tree, so most captures in `captures/npcs/` use those teams' work-in-progress builds. The art pass was also checked against the live castle and halls (`captures/npcs/artpass/after/*_castle*.jpg`).

## Known issues
- On the default day a followed tower resident walks for hours of in-world time and is often late. Lunch is brief for many.
- Occasional one-frame hitches of 10-20 ms or more when many routes are rebuilt at once.
- Distant off-screen walkers advance in coarse steps, and a walker crossing the tier boundary can shift by 1-2 m.
- Hair is still built from opaque locks, so close-ups show some clumping. Eyes read dimly on deep skin tones.
- A cushion on the built window seat hides part of the reader's lap from `s3_window`.
- Legs can still poke through narrow robes in deep crouches and at a run.
- Staged corridor crowds bunch toward the middle of the corridor.
- The night dimming is subtle in wide shots because the castle keeps its own decorative glow groups lit.
- Bedding is a generic fit and can intersect unusual beds or cushions.

## Inventions
- All names, the staff roster and their rivalries, and the spoken lines.
- The three-period timetable, meal sittings, packed lunches, clubs and the roster of weekly feasts and fixtures.
- The two readers who take turns at the window seat.
- The umbrella-like rain canopy fallback and the patchwork and house-coloured quilts.

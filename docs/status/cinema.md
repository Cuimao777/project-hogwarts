# Cinematics: status

Module `src/modules/gameplay-cinema/` (order 95, `alwaysUpdate`), service `cinematics`. Render tool `tools/cinema-render.mjs` with helpers in `tools/cinema-lib.mjs`. Draft renders are in `captures/cinema/`. Hooks wanted from other teams are in `docs/requests/cinema.md`.

Every film is staged live in the world through the other modules' services. Nothing is pre-rendered or composited from stills.

## Films

| Id | Title | Length | Shots |
|---|---|---|---|
| `tour` | Hogwarts: The Tour / 霍格沃茨之旅 | 90 s | 21 |
| `black_lake` | Above the Black Lake / 黑湖之上 | 36 s | 1 |
| `black_lake_15` | Above the Black Lake (15 s) / 黑湖揭幕 | 15 s | 1 |
| `candle_galaxy` | A Galaxy of Ten Thousand Candles / 万烛星河 | 38.5 s | 3 |
| `blizzard` | Castle in the Blizzard / 暴风雪中的城堡 | 32.5 s | 5 |
| `stairs_awaken` | Awakening of the Moving Stairs / 魔法楼梯的觉醒 | 39.5 s | 1 |
| `year` | A Year at Hogwarts / 霍格沃茨的一年 | 30 s | 1 |
| `attract` | Attract loop / 巡游 | about 10 min per cycle | 14 films |

### `black_lake` and `black_lake_15`
One continuous take. The camera rides 20 cm above the water off the starboard quarter of a lantern boat, in the lee of the great sea stack off Raven Head. Fog drifts over the dark water (0–9 s). A snowy owl swoops over the lens and glides ahead (3.6 s). As the boat rounds the stack the fog thins and the lit castle slides out from behind the rock with its reflection (10–15 s). Lightning strikes in the cloud behind the castle (18.4 s). The camera leaves the boat and climbs; the squid's shadow crosses beneath the reflections (22–26 s). The take ends 150 m up on the castle, lake and mountains.
`black_lake_15` keeps every beat: owl at 0.1 s, reveal around 4–6 s, lightning at 7.4 s, squid at 10–12 s, ending 95 m up.

### `candle_galaxy`
The Great Hall doors open and the camera pushes through over a feast of about 500 students (0–7 s). A glowing letter crosses in front of the lens and the camera chases it, banking, through the candle canopy (7.6–16 s). The camera lets the letter go and tilts up to the Milky Way, which turns while meteors fall (16–23 s). A close shot across a table shows students lifting their faces (23–28.5 s). In the last shot the candles go out in a wave as the camera rises and tilts up, leaving the hall in starlight (28.5–38.5 s).

### `blizzard`
Wide of the castle in a night storm (0–5.5 s); a standard thrashing on `lake_tower` (5.5–9.5 s); snow driving between the towers (9.5–14.5 s); the snow-covered forest (14.5–18.5 s); a 14 s flight through the storm down to `w_hero`, ending on the `s3_window` sightline with the fire, candles, the sleeping cat and the reader, who turns a page at 30 s.

### `stairs_awaken`
One continuous rise. Looking up the Tower of Stairs from its floor, the bell rings (0.4 s) and nine flights swing in sequence from bottom to top (1.2–17.5 s) while 800 students move between classes. Two ghosts cross the well (around 11 s and 16.5 s) and two groups of owls dive past (around 13 s and 19 s). The camera pauses at the great portraits on the south wall while sitters walk between frames (23–27 s), then accelerates out through `w_stair_exit` (31.9 s) and climbs through the cloud deck to 880 m.

### `year`
Locked camera on the western shore, with a foreground tree, the shore path, the lake and the whole castle. Four day/night cycles of 7.5 s, one per season. The world's own clock advances through `dayLength`, and `world.season` drifts continuously, holding through each day and turning over at night. Daylight takes half of each cycle and each twilight gets about 0.9 s. Weather, clouds, wind and the lake's mist, waves and ice are driven alongside. About 80 students are staged on the shore path and lake terrace, four boats cross, and an owl passes every 2.2 s. Castle windows light each night by themselves.

### `tour`
| t | Shot | t | Shot |
|---|---|---|---|
| 0 | Lantern boat, owl, reveal, lightning | 44.5 | In among the Quidditch chasers |
| 7 | Great Hall doors open on the feast | 48.5 | Spires at golden hour |
| 11 | Express on the viaduct | 52 | Whole castle at golden hour, owls |
| 15.5 | Rising through the stair tower: bell, ghost, owls | 56.5 | Gryffindor common room |
| 20.5 | Library in sun shafts | 59.5 | Ravenclaw: a student inscribes a sigil |
| 24 | Hufflepuff common room | 63 | Chasing the letter up into the galaxy |
| 27 | Slytherin, squid past the windows | 69 | Patronus skimming the lake |
| 30.5 | Unicorn and foal | 73.5 | Time-lapse from autumn night to winter night |
| 34 | Hippogriff bows | 78.5 | The warm window in the snow |
| 37.5 | Flying alongside a hippogriff | 82.5 | Pull back under the Milky Way: owl flies home, meteors, title |
| 41.5 | Quidditch pack over the stands | | |

### `attract`
Alternates eight gentle pieces (32–48 s each, shots of 9–18 s joined by dips to black) with the spectacles and the tour: `amb_evening`, `black_lake`, `amb_houses`, `candle_galaxy`, `amb_morning`, `stairs_awaken`, `amb_wilds`, `year`, `amb_halls`, `blizzard`, `amb_winter`, `amb_heavens`, `tour`, `amb_starlight`. Pieces whose content is missing are skipped.

## Implemented

### Sequencer (`core.js`, `curve.js`, `rig.js`)
- Arc-length centripetal Catmull-Rom splines; timed paths with continuous speed and no overshoot; named easings, trapezoid ramps and speed curves.
- Keyframed tracks for numbers, vectors and objects (monotone cubic, linear, step, per-key easing). Any track may be a function.
- Separate camera and look-at sources: fixed point, path, timed keys, orbit, function, attachment to an actor, look-ahead, or a blend of two.
- Camera tracks: `fov` or `focal`, `focus` (metres, `'look'`, a point or an actor), `aperture`, `roll`, `exposure`, `shutter`, `near`, `frame` (subject placement), `shake`.
- Attach-to-target cameras with smoothed heading for boats, the letter, owls, the Patronus, flying beasts, the train, the squid and NPCs. Each actor has an authored fallback pose.
- Cuts, seamless joins (`cut:false`), per-shot and per-film fades with colour, fade tracks, and in-frame titles.
- World tracks: `time`, `season`, `fog`, `mist`, `weather`, `snow`, `wet`, `wind`, `cloudSea`, `moon`, `clouds`, `tune`, `grade`, `post`, `water`, `candles`, `sky`, `rush`, and custom `drive` functions. Per-shot `env` sets the state at the cut; times may be sun-relative (`'golden'`, `'dusk'`, `{sun}`).
- Cues at shot or film time, as functions or named actions (`mood sound lightning meteors owl squid ghost crowd react bell stairs portraits letter cast burst door spawn weather emit train`).
- `seek` rebuilds the shot and simulates forward from its start, firing state cues silently and recovering the music mood.
- At every cut the camera is placed first, the world jump is consumed, staging runs, the simulation is pre-rolled, and warm-up frames settle streaming, TAA and exposure (6 live, 24 offline).
- Offline playback reseeds `Math.random` per shot. Camera, tracks and staged actors repeat exactly.
- Letterbox (2.2:1 by default), fades and titles are drawn in an `afterPost` pass, so they appear in captures and do not affect metering.

### State
`world.js` snapshots time, day, day length, season, weather and its transition, wetness, snow, overrides, wind, moon, atmosphere tuning, grade, cloud sea, post and water settings, light groups and controls. Staging scopes release crowds, creatures, boats, spells, doors, stairs and portraits when the shot ends. Ambient fleet, automatic stairs and doors, and random squid appearances are held off during playback.

### Integration
- CINEMATIC mode calls `enter({source:'gameplay', loop:true})`, which starts the attract loop. Gameplay's own title and key hint stay visible there. Films started explicitly hide the HUD.
- `Enter`/`R`/`V` call `next()`: the next shot in gentle pieces and the tour, the next film during a spectacle. `Space` freezes and hides the letterbox; resuming continues. Taking over with `WASD` stops playback and leaves the player at that place, hour and weather.
- `play(id)` goes through gameplay when it is active, so those keys work. A single film started that way flows into the attract loop when it ends.
- Played directly (no gameplay, or `{direct:true}`), the world and camera are fully restored afterwards. `Escape` stops and `Enter` skips.
- Music moods go to `audio.setMood`, one-shots to `audio:play`. The previous mood is restored.

### Render tool
`node tools/cinema-render.mjs <id>[,<id>] | all | spectacles [--res 1920x1080] [--fps 30] [--audio] [--from s --to s] [--crf 18] [--codec libx264]`.
Frames are stepped at a fixed timestep and encoded in segments of about 10 s whose boundaries snap to cuts. A failed segment restarts the browser (three retries); `--resume` continues an interrupted render, soundtrack included. `--audio` records moods, sounds, listener and ambience on the film clock, renders them with `audio.renderOffline`, normalises loudness and muxes AAC. `--sheet [--n 12 | --per-shot 2 | --times 1,5] [--each]` writes a contact sheet; `--report` prints what each staging call achieved. `--help` lists the rest.

## Approximated
- **Galaxy rotation.** The sky turns by advancing the clock about 1.4 hours, reinforced by roughly 10° of camera roll.
- **Fog on the lake.** A local raymarched fog bank (`atmos.js`) supplements the global fog so that it can part on cue.
- **Moon in `year`.** The sun follows the real clock. The moon is steered along an authored arc each night so that it crosses the frame.
- **Students in `year`** walk on the shore path in the foreground. Courtyards are too small to read from a camera that holds the whole castle.
- **Crowds in `stairs_awaken`** are already moving when the bell rings.
- **Blizzard wide shots** use a thinned custom storm, because the full preset hides distant land.
- **Scale.** Staged owls are drawn 1.4–2.3× life size, the letter 2.1× and the Patronus 1.6× so that they read on screen. The finale owl carries a faint fill light.
- **Staging through internals.** Seating students in rooms, choreographing Quidditch riders, timing the reader's page turn, and directing land animals use guarded access to other modules' internals. See `docs/requests/cinema.md`.
- The boat's speed is trimmed to follow an authored schedule, and the camera follows that schedule with a damped correction toward the real hull. The letter chase follows the letter's authored path.

## Missing
- Cross-dissolves between shots (only cuts and dips through a colour).
- Pre-warming the next shot ahead of a live cut.
- Passengers in the boats.
- Accio in the library and fireworks over the castle were tried and dropped.

## API

```
cinematics.play(id, {at, loop, repeat, paused, fadeIn, fadeOut, letterbox, titles, hideUI, keepCamera, restore, direct, onEnd, then})
    -> {id, time, duration, playing, stop(), seek(t)} | false
stop()  seek(t)  pause(b)  resume()  next()  skip()  prev()
enter(o)  start(o|id)  tour(o)  exit()
list({all, info})  info(id)  shots(id?) -> [{id, start, duration, cues}]
time  duration  progress  playing  paused  current  shot  attract
register(def)  unregister(id)  setLetterbox(aspect|0|null)  settings
report() -> {log, missing, failures}   soundtrack()
offline {begin, frame, render, warm, skip, end}   // used by the render tool
```
`play` also accepts a film definition object. Aliases include `s1`–`s5`, `trailer`, `demo`, `timelapse`.

**Events:** `cinematic:start {id, title, duration, source}`, `cinematic:shot {id, shot, index, t}`, `cinematic:cue {id, cue, data:{t, shot, score, ...}}`, `cinematic:end {id, reason:'end'|'stopped'|'replaced', completed}`. Also emits `camera:cut` and the standard staging events.

**URL:** `?cine=<id>`, `&cinet=<seconds>`, `&cineloop`, `&cinebox=<aspect|0>`, `&cinetitles=0`.
**Controls:** `play_<id>`, `stop`, `letterbox`, `titles`. Films are also listed under 影片 Films in the mode menu. **Stats:** `cinematic`.

### Authoring
```js
cinematics.play({ id: 'demo', mood: 'wonder', fadeIn: 1, fadeOut: 1, shots: [
  { id: 'a', dur: 8, env: { time: 'golden', season: 'autumn', weather: 'clear' },
    cam: [[-420, 120, 190], [-380, 112, 230]], look: [0, 120, -30], ease: 'glide', fov: [[0, 44], [8, 40]],
    cues: [[3, 'owl', { near: [-400, 115, 200], dir: [1, 0, 0] }]] },
  { id: 'b', dur: 6, setup: (s) => s.boat([[0, 0, 500], [0, 0, 300]], { speed: 5 }),
    cam: { attach: 'boat', offset: [3, 0.5, -4] }, look: { attach: 'boat', part: 'lantern' } },
] });
```
Reusable shots live in `films/shots.js`.

## Viewpoints
`?cine=black_lake&cinet=18`, `?cine=candle_galaxy&cinet=10`, `?cine=blizzard&cinet=29`, `?cine=stairs_awaken&cinet=10`, `?cine=year&cinet=18`, `?cine=tour&cinet=82.5`.

## Cost
@@COST@@

## Verification
@@VERIFY@@

## Known issues
@@ISSUES@@

## Inventions
The boat course that hides the castle behind the sea stack off Raven Head; the parting fog bank; the structure of the tour as one night arrival, one school day and the turn into winter; the homeward owl that opens and closes the tour; the eight ambient pieces and their titles.

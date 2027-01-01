# Requests from `npcs`

## Engine / gameplay: a longer default day
At the default `dayLength` of 1440 s one in-world hour lasts 60 s. Walking distances from the Great Hall are 150-550 m to the dormitories, 220 m to the courtyard, 280 m to the library, 520 m to the greenhouses, 610-620 m to the shore and the astronomy deck, and 780-830 m to the pitch and paddock. At a natural 1.5 m/s a tower resident needs four to six in-world hours to reach breakfast.

The simulation compensates (see `docs/status/npcs.md`, "Pacing"), but someone followed at real walking pace still spends 33-53% of the day walking and often reaches lessons late.

We recommend **`world.dayLength = 4800`** (80 minutes; 200 s per in-world hour) as the default for exploration, or at least as an easily found option. The simulation adapts by itself to any value from 1200 s upward and switches to its relaxed timetable at 2640 s and above.

| Monday, 1040 people | 1440 s day | 4800 s day |
|---|---|---|
| In class 10 min after the three bells | 97% / 94% / 89% | 100% / 100% / 100% |
| Average share of the school walking, 07:00-21:00 | 31% | 23% |
| Share of the day a followed character walks (6 traced) | 33-53% | 16-29% |
| Skipped / substituted activities | 50 / 97 | 8 / 3 |
| Walking speed / off-screen catch-up | 2.1 m/s / 3x | 1.7 m/s / 2.1x |

Logs: `captures/npcs/test_day*.txt`.

## Castle: decorative window glow
`npcs` drives every `room:*` and facade light group through `roomLights.schedule.fn`. About 70% of plan windows are lit at 21:30 and about 19% at 03:00. The castle's own `castle:glow0-5` groups keep three of six groups fully lit all night, which flattens that contrast in wide shots. Please let more of them go out after midnight, or read the level from `roomLights.schedule.fn('castle:glow' + i, null, hour, night)`.

## Halls and interiors: beds
- A bed seat is read as: `pos` on the floor under the middle of the mattress, `yaw` pointing from the head toward the foot, `height` at the top of the mattress. Please keep that convention.
- Each dormitory houses about 35 students and has roughly 5-10 beds. Sleepers without a bed are hidden. That is acceptable; more beds simply show more sleepers.
- Decorative cushions, bolsters and books left on made beds sit where a sleeper's head goes. We cover them with our own pillow and quilt. Leaving the head end of some beds clear would look better.

## Interiors: classrooms
- A class is about 35 students. Classrooms with 28 or more seats are preferred for the timetable; overflow stands or sits on the floor.
- Mark the teacher's place with `teacher: true` (or `role: 'teacher'`) on a seat or spawn point.
- Keep `listDoors()` returning `{id, pos}` so crowds open the right leaves.

## Halls: routing around the dais
`interiors-halls/rooms/hall_nav.js` patches `npcs.sim.places.hallRoute`. That keeps working, but please use the public hook instead:
`npcs.wrapHallRouter((base) => daisRouter(base, cx, y, cz))`.

## Gameplay / cinematics
- `npcs.get(id)` no longer treats repeated polling as following. Use `npcs.follow(id)` or the `gameplay:follow` event.
- `npcs.stage('class_change', {room})` or `{position, here:true}` fills a chosen corridor; `npcs.stage('quidditch', {focus:[x,y,z]})` keeps play near a point.

## Halls: window seat
The reader at `hero_window_seat` now sits turned three-quarters toward the glass, about 0.15 m from the anchor, with her knees drawn up toward the candle table. The green cushion on the window side (`L(-e * 0.5, -0.2)` in `buildWindowSeat`) stands between her lap and `s3_window`. Laying it flat or moving it further along the wall would open up the view.

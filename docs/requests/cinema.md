# Requests from `cinema`

The films in `src/modules/gameplay-cinema/` stage their scenes through the documented service APIs. Where a hook was missing, `stage.js` reaches into another module's internals behind a guard and falls back to the public call when those internals are absent. Each item below names the public hook that would replace the workaround. Until then, please keep the internals named here working, or tell us when they change.

## Already provided
The first integration pass added these, and `gameplay-cinema` uses them:
- `world.setSeason(p, {quiet:true})` for continuous seasonal drift inside a shot.
- `seed` and `strokes` on `atmosphere.strike`.
- `scatter` on `atmosphere.meteor`. The films still place meteors one at a time.
- `speed` on `magic.cast('patronus')`.
- A film list in the gameplay mode menu.

## characters (`npcs`)
1. **Fill a room.** A stage such as `npcs.stage('room', {room, count, house, acts, focus, face, avoid:[[pos, r]], seed})` that seats students in any room, prefers seats near `focus` and facing `face`, and keeps `avoid` circles empty. Common rooms and the library in the tour need this. Workaround: `populate()` registers a temporary stage on `npcs.sim.staging` and uses `pick`, `put`, `evict` and `sim.places.get(room).seats`. Fallback: `npcs.sendTo(id, room, {instant:true})`, which cannot choose seats or hand the students back.
2. **Scripted Quidditch flight.** `npcs.stage('quidditch', {paths})` where `paths[i]` is a list of points or `(t) => [x,y,z]` for one rider, plus `handle.pass(i)` and `handle.shoot(pos)`. `focus` alone leaves the pack scattered and lagging, so a tracking camera cannot frame it. Workaround: `match()` overrides `sim.flight._target` for the length of the shot and writes `g.focus`, `g.u/v/h` and `g.ball`. Fallback: a moving `focus` array.
3. **Crowds that arrive after the bell.** `class_change` places everyone mid-route at once, so the stair tower is already busy when the bell rings. An option like `{arrive: 6}` would start walkers just outside the tower and let them pour in over six seconds. `{spread}` or a tighter default would also help: with 800 staged, the 0.55 spread along each route leaves many of them in distant corridors and the flights look only moderately full.
4. **Timing for the reader.** `npcs.stage('study', {pageAt, gazeAt})` in seconds from staging. Workaround: `reader()` offsets the internal stage clock `t`.
5. **Cheaper time jumps.** Each cut to a new hour or season costs 60–300 ms, most of it in repopulation. See item 1 under `characters` in `docs/requests/integration.md`. A mode in which only the area near the camera is repopulated during a cinematic would be enough. The tour shares one hour across neighbouring shots to avoid some of these jumps.
6. **A posed caster.** `lineup` works for placing one student in a casting pose. A public `npcs.place(id, {position, yaw, anim, prop})` returning a release handle would be clearer.

## characters-creatures
1. **Bug: crows lose their landing spot in a fast time-lapse.** `setFlock()` in `birds/wild.js` clears `b.spot` (directly for `circle`, or through `assign`) while a bird is in `mode === 'land'`. `tickBird` then throws on `s.pos` at `birds/wild.js:211`, and after six errors the wild-bird system is switched off. Seen in `year`. Sending such birds back to `fly` fixes it. Workaround: `guardBirds()` wraps `creatures.debug.birds.update` during time-lapse shots.
2. **Change an animal's action mid-shot.** `creatures.act(id, action, seconds)`, for example `idle` to `bow` or `graze` to `alert`. Workaround: `creatures.debug.land.setAct`. Fallback: the animal keeps the script it was spawned with.
3. **Flight paths for winged beasts.** `creatures.spawn('hippogriff', {script:'flyby', path, speed, flap})`, with `flap` a number or `(t) => 0..1`. Workaround: `beastFly()` moves a waypoint in `a.fl.legs` and sets `a.f.gliding` and `a.f.cycleT`. Fallback: a straight flyby.
4. **Clear resident animals.** `creatures.hide({position, radius, kind})` returning `{release()}`, like `npcs.stage('clear')`. The existing `creatures.clear()` only removes spawned animals. Workaround: setting `hidden` on `creatures.debug.land.all`.
5. **Lead for the Slytherin pass.** Honour `lead` (or `at`, an x position) in `squid.pass` / `mode:'window'`. Today an instant pass starts 2 m past the camera's x and a normal one 45 m before it.
6. **Owl paths.** `owls.flyby({path, speed, flap})` would save possessing and steering an owl. Nice to have; `lead` and `speed` already work well.

## water-magic
1. **Put displaced objects back at once.** `magic.clear({restore:true})` or an accio option that returns borrowed books to their shelves immediately. Without it a cinematic leaves library books out of place, which is one reason the accio beat was dropped. A larger, more legible flock (20 or more books, with a `scale` option) would read better in a wide library shot.
2. **Fireworks for long shots.** `burst('fireworks', p, {scale: 8..12})` over the castle was not visible from about 450 m across the lake. A display meant for that distance would suit a finale.

## rendering (`atmosphere`)
1. **Sky rotation.** A way to turn the star field and Milky Way independently of the clock, such as `atmosphere.setSkyRotation(radians)`. `candle_galaxy` advances the clock about 1.4 hours and adds up to 18° of camera roll.
2. **Local fog volumes.** A bounded fog bank with density, height and erosion that can be animated per shot. `atmos.js` draws its own for the Black Lake opening.
3. **Long views in a blizzard.** The `blizzard` preset hides the castle and forest from a few hundred metres. The wide shots use a thinned custom preset instead. A storm look that keeps distant silhouettes readable would be welcome.

## engine
- A way to prepare the next shot (streaming, crowd placement) before a live cut, so that cuts stop stalling.

## castle
- `castle.flags()` listing the positions of the standards, so that flag shots survive layout changes. The blizzard shot frames the one on `lake_tower` by coordinates.
- `castle.setLit({share, level})` for cinematic window lighting. `world.js` sets each `room:` and `facade:` light group by hand.
- An option to dim fire lights near a point. The approach to the hero window scales `intensity` on lights tagged `fire`.

## terrain
- The Black Lake reveal depends on the western edge of the great sea stack at (462, 812). When the stacks were rebuilt, the castle came into view about 13 m earlier along the course and the timing had to be moved (`REVEAL_SHIFT` in `films/black_lake.js`). Please keep that silhouette, or mention changes here.

## interiors-halls
- The sleeping cat is hard to find from outside `w_hero`. Raising `hero_cat` onto a stool or the window seat, in view of `s3_window`, would make that beat read.

## water
- Lanterns on distant fleet boats vanish into the castle's reflections. A per-fleet lantern brightness would let the flotilla read during the climb.

# Magic and physics: status

Modules `src/modules/water-magic/` (order 60, `alwaysUpdate`) and `src/modules/water-physics/` (order 25). They provide `magic` and `physics`.

## Controls

Gameplay enables magic in EXPLORE and FLY. Without a gameplay module it is on by default. Keys cast at the centre of the view and also select that spell.

| Input | Action |
|---|---|
| Left mouse | Cast the selected spell |
| Right mouse | Counter-cast (see below) |
| `[` / `]` | Previous / next spell. While carrying: pull closer / push away |
| Mouse wheel | Same as `[` / `]` in EXPLORE (routed by gameplay) |
| `L` | 荧光闪烁 Lumos / 诺克斯 Nox |
| `F` | 火焰熊熊 Incendio |
| `B` | 飞来咒 Accio |
| `G` | 漂浮咒 Levioso (press again to drop) |
| `X` | 恢复如初 Reparo |
| `K` | 阿拉霍洞开 Alohomora |
| `Z` | 旋风咒 Ventus |
| `U` | 流萤 Lumina |
| `Y` | 呼神护卫 Patronus (press again to dismiss) |
| `Shift+U` | 符文 Runes: selects runes and inscribes a sigil |
| `Shift+Z` | 呼风唤雨 Tempestas |
| `Shift+L` | 避雨咒 Pluvia Ward (rain shield), toggle |
| `Shift+F` | Snuff surrounding flames |
| `Shift+B` | Summon a single object to hand |
| `Shift+G` | Leave an object hovering in place for 30 s |
| `Shift+K` | Douse every nearby light |
| `Shift+X` | Dismiss all lingering magic |
| `Shift+Y` | Call the guardian again, replacing the current one |
| Left drag (Runes) | Draw in the air. A short click inscribes a sigil |
| Left hold (Levioso) | With pointer lock, hold to carry and release to drop. A click picks up and the next click drops |

Right mouse, by context: throws a carried object; with Runes erases the last drawing; with Accio sends books home; with Incendio snuffs flames; with Lumina ends the oldest swarm; with Patronus dismisses it; with Reparo breaks the object under the cursor. Otherwise it casts Nox.

Without pointer lock, clicks aim at the cursor and dragging still turns the camera. `E` on magic's own props summons a book, lights a lantern, or breaks and mends an urn.

## Implemented

**Physics.** Fixed 90 Hz sequential-impulse solver for spheres, boxes and capsules. Bodies collide with `ctx.collision` (boxes, cylinders, spheres, ramps) and terrain, and with each other. Gravity, friction, restitution, linear and angular damping, sleeping and waking, impulses at a point, forces, a ray guard against tunnelling, kinematic and spring-held bodies, force fields, and multi-point buoyancy with drag against the `water` service.

**Wand.** Carved walnut wand with a twisted grip and silver inlay that glows in the spell's colour. Look sway, walk bob, breathing, nine casting gestures with recoil, retraction near walls, and aiming while carrying or drawing. An optional gloved hand is off by default. The wand shows only when magic is enabled in a first-person view, and in captures only with `?wand` or `magic.showWand(true)`.

**Effects renderer.** One custom pass after transparency, also drawn into the lake reflection: filaments, wisps, fire and lightning strands, true 3D tubes, GPU swarms, CPU particles, analytic in-scatter glows, raymarched mist and fire, depth-projected decals, screen-space heat haze and shock distortion, and shell meshes. Dynamic lights go through `ctx.lights`. Everything runs on simulation time and holds when frozen.

**Spells.** Each has anticipation, travel or release, impact and afterglow, and checks world collision.
- **Lumos / Nox.** A point light at the wand tip that lights walls, floor and characters. Nox leaves a curl of smoke and can snuff an aimed candle.
- **Incendio.** Flame hops from candle to candle in a spreading wave (up to 160 within 22 m). In the Great Hall it also raises the floating candles through `halls.setMood`. If everything is lit the wave rekindles them; with nothing nearby it throws a gout of fire that scorches, pushes bodies, or raises steam on water.
- **Accio.** Up to seven books tug free, fly curved paths and circle in front of the caster for 90 s, or come to hand. Magic's own books open and flap.
- **Levioso.** Spring-damped carry with lag and lean, a tether, collision while carried, and release into physics with momentum. Dropped objects stay where they land. If the owner neither simulates nor uses physics, a temporary body drops the object.
- **Reparo.** Magic's urns shatter into physics shards whose fall is recorded and rewound. For other owners, shards of light reassemble into a silhouette before `repair` is called. With nothing broken it returns displaced props.
- **Alohomora.** A layered clockwork of light with a sliding key, stepping tumblers and withdrawing bolts, tracing the doorway. Unlocks and opens doors, secrets and containers, including the Room of Requirement.
- **Patronus.** A procedurally built silver heron with about 260 individual feathers, crest, hackles and streamers. It flaps, glides and banks, avoids obstacles, scales itself and its circuit to the room, lights its surroundings, sheds wisps and motes, and dissolves after 16 s.
- **Ventus.** A gust followed by a 7 s vortex. Drives `world.addWindSource`, `wind:gust` and a physics vortex. Debris follows place and season: leaves, blossom, snow, spray over water, paper indoors.
- **Tempestas.** A branching bolt climbs to a wheel in the sky, steering around towers and hills, then emits `weather:set`. The next weather follows the current one, the season and the time of day.
- **Lumina.** About 1,400 motes in orbiting streams for 24 s, with wandering lights.
- **Runes.** Freehand strokes and four assisted sigils (`ward`, `moon`, `orrery`, `knot`) drawn as 3D tubes with braided filaments, sparks and light. They last 40 s.
- **Shield.** A translucent ribbed canopy with rain ripples and drips, or a spherical ward.

**Other.** Flying letter with a light trail, 15 `fx:burst` kinds, `spawnLight`, selection and enabling, and a small indicator shown only when `gameplay` is absent. Practice targets that expose a `hit` action are struck by Incendio, Accio and Levioso.

**NPC casting.** `source: 'npc'` uses a cheap path: bolts, motes or a small glyph, with distance culling beyond 90 m, at most 60 active and 30 per second. Up to 200 shields. NPC Lumos and Shield are real.

**Outdoor props.** Seven small clusters (about 90 bodies) of crates, barrels, trunks, books, stools, lanterns, cauldrons and breakable urns. Placement avoids paths, nav edges, doors, trees, reeds and other teams' landmarks. Lanterns follow dusk and dawn.

## Approximated
- Books owned by other teams are rigid. They rock in flight and trail loose leaves instead of flapping. Rotation is sent only when the owner exposes it or the item is a book.
- For other owners' breakables the reassembly is a generic urn-like silhouette of light. It assumes repair happens at the original spot and learns otherwise after the first repair.
- Carried objects collide through a few rays, so large props can clip corners.
- Ventus rotation in the shared wind field is four tangential sources plus one radial source. Ventus does not move other teams' props.
- Effect brightness compensates for exposure. Indoors, lit debris gets a fill estimated from the renderer's exposure meter.
- Under water, effects are drawn after the lake's composite (order 920) and attenuated per effect by the submerged length of the sight line.
- In live play effect pipelines compile just after the first frame.
- The doorway traced by Alohomora is always a pointed arch.
- The shield is visual and does not block the renderer's rain.
- Tempestas under an ordinary ceiling strikes the ceiling and still changes the weather.
- Buoyancy samples one to eight points. `cylinder` shapes are treated as capsules.

## Missing
- Prop state lasts for the session only and is not saved.
- No joints or constraints in physics. The player does not collide with loose props.
- Freehand runes are not recognised as gestures.
- Spell lights cast no shadows.
- The heron only flies. It does not land or walk.

## API

### `magic`
- `cast(spell, opts)` → handle `{spell, position, active, stop(), cancel(), ...}` or null. Common opts: `origin, dir, target` (point, item or item id), `source, duration, radius, instant, silent`. Omitting `origin` casts from the player's wand.
  - lumos `on, intensity`; nox `all, radius`; incendio `extinguish, single, blast, max`; accio `count, mode:'come', single, returnHome`; levioso `anchor, distance, height, to, throw, nearest` (handle: `moveTo(p), release(v)`); reparo `single, all`; alohomora `form`; patronus `path, center, scale, speed, turn, force, hold, flap, bank` (handle: `forward, dismiss()`); ventus `height, strength, drift`; tempestas `weather, params, transition, freezeBolt`; lumina `color, color2, count`; runes `sigil, size, distance, normal, onSurface, color, drawTime, points, strokes`; shield `kind:'rain'|'bubble', follow, height, color, on`.
- `spells` → `[{id, index, zh, en, name, nameZh, nameEn, label, key, hotkey, code, shift, description, descriptionZh, descriptionEn}]`. Also `spellIds`, `getSpellInfo(id)`, `canCast(id)`.
- `select(id)`, `cycle(±1)`, `next()`, `prev()`, `selected`, `setEnabled(bool)`, `enabled`, `controls` → `[{key, zh, en}]`.
- `spawnLight({position, color, intensity, radius, life, attack, fade, flicker, size, follow})` → light with `remove(fade)`.
- `letter` → `{position, active, forward, velocity, progress, stop}`. `sendLetter(o)` takes the `magic:letter` payload.
- `burst(kind, position, {color, scale, intensity})`, `burstKinds`: `sparkle dust splash embers poof shield smoke fire snow leaves confetti steam magic shockwave fireworks`. Common aliases work; unknown kinds fall back to sparkle.
- NPCs: `cast(id, {source:'npc', id, origin, dir, target, follow, color})`. `practice` is accepted. `interact:true` or an item target lets an NPC work real objects; `full:true` runs the full spell. `npcCast(id, origin, dir, opts)`, `shield(id, follow, on, opts)`, `stop(id)`.
- `runes` → `{sigils, draw(points, o), inscribe(center, normal, {name, size, life}), begin, extend, end, clear}`.
- State: `lumosActive`, `carrying` (item id or null), `patronus` → `{active, position, forward, scale}`, `wandTip`, `wandVisible`, `stats`.
- `showWand(on, {hand})`, `dismiss()`, `clear()`, `sites`, `resetProps()`, `addProp(type, groundPos, {yaw, scale, lit})`.

### `physics`
- `addBody({position, shape, mass, onTransform(position, quaternion, body), ...})`. Shapes `{type:'box', half:[x,y,z]}`, `{type:'sphere', r}`, `{type:'capsule', r, h}` with `h` the full height along Y. Options: `id, quaternion|rotation|yaw, velocity, angularVelocity, density, restitution, friction, damping, linearDamping, angularDamping, rollingFriction, gravityScale, buoyancy` (above 1 floats), `waterDrag, windFactor, lockRotation, kinematic, held, asleep, canSleep, collideBodies, collideWorld, group, ignore, filter, item, tag, userData, transient, onCollide({body, other, collider, speed, impulse, point, normal}), onSleep, onSplash`.
- `removeBody, getBody, list, count, clear, findByItem`. Every call accepts a body or its id.
- `impulse(b, v, at?)`, `angularImpulse`, `applyForce`, `setVelocity(b, v, w)`, `setTransform(b, p, q)`, `setMass`, `setGravityScale`, `wake`, `sleep`, `getMatrix`.
- `setKinematic(b, on)`, `moveKinematic(b, p, q)`, `hold(b, target, {stiffness, damping, angularStiffness, rotation, maxSpeed})`, `setHeld(b, on, target, o)`, `setTarget(b, p, q)`, `release(b, velocity?)`.
- `explode(p, r, strength)`, `addField({type:'vortex'|'radial'|'directional'|'custom', position, radius, strength, direction, lift, swirl, inward, height, life, fn})` → `{remove}`, `raycast`, `query`, `settle`, `gravity`, `enabled`, `stats`.

### Events
- In: `magic:cast {spell, origin, dir, target, source, ...opts}`, `magic:letter {path, duration, from, to, speed, scale, color, hold, id, onArrive}`, `fx:burst {kind, position, color, scale}`, `magic:stop {id, spell}`. Physics also reacts to other teams' `wind:gust`.
- Out: `magic:effect {spell, position, origin, dir, source, caster?, target?, count?, ...}`, `magic:select {spell, id, zh, en, key, index, info}`, `magic:enabled {enabled}`, `magic:letter:arrived {position, id}`, `physics:impact`, `physics:splash`, plus `wind:gust`, `weather:set`, `door:open`, `crowd:react`, `audio:play`.

### For owners of interactables
The standard contract is enough. Optional extras: `getRotation()` or `quaternion`, `halfExtents`, `home`, `normal`, `width` and `height` on doors, `doorId`, `body` (a physics body), tag `animated_repair` when the owner animates its own repair, and a `hit` action on practice targets. `move` also carries `tilt`, `flutter` and `open`.

### Sandbox controls and flags
Magic: `intensity, lightScale, density, lumos, runeLife, hand, wand`, buttons `cast_patronus, cast_lumina, cast_runes, cast_ventus, cast_tempestas, cast_incendio, cast_accio, cast_lumos, letter, clear, resetProps`. Physics: `gravity, enabled, wakeAll`, debug layer `physics`. URL flags: `?wand`, `?hand`, `?nomagicprops`. Stats: `extraParticles_magic, magicEffects, physicsBodies, physicsAwake`.

## Viewpoints
`magic_courtyard` (reading table, best for Accio and Incendio), `magic_steps` (luggage), `magic_lawn` (practice corner for Reparo and Ventus), `magic_shore` (by the jetty), `magic_westcourt`, `magic_landing`, and `magic_shed` (or `magic_hut` without grounds). Patronus and Tempestas look best at night from the western shore or the lawn before the front steps.

Captures are in `captures/magic/`. Pairs ending `_a` and `_b` show one frozen moment from two angles. Most were taken with the in-progress castle and halls, which were not yet published. `full_world.jpg` uses the published world. The scratch test room was removed from `src/modules/` as PHASE2 asks; a copy is kept in `tmp/magic/testroom/`.

## Cost
1920x1080, RTX 5080, magic and physics with a test room. Timings were noisy while other teams shared the machine.

| Case | CPU ms | GPU ms |
|---|---|---|
| Idle | 0.02 | 0 |
| Lumos | 0.12 | 0.03 |
| Lumina | 0.15 | 0.06 |
| Runes (one sigil) | 0.5 | 0.03 |
| Ventus | 0.35 | 0.14 |
| Patronus | 0.7–1.3 | 0.12 |
| 100 NPC shields and 20 casts | 0.15 | 0.03 |
| Lumos, Lumina, Runes and Patronus indoors | 1.9 | 0.2 |
| 100 active bodies / settled | 1.1 / 0.05 | – |

GPU figures cover magic's own passes and exclude the cost of its lights and props inside the engine passes. VRAM is about 11 MB. Load takes 2 to 3 s.

## Known issues
- The Patronus exceeds the 0.5 ms CPU guidance because its mesh is rebuilt on the CPU every frame. Several sigils at once also exceed it.
- Fine gold motes read weakly against bright, busy interiors such as the candlelit Great Hall.
- The gathering streaks before the Patronus are busy in first person.
- The gloved hand is crude up close, which is why it is off by default.
- When time is frozen the wand stays in the world and floats if the camera moves away.
- At most four of magic's urns can be broken at once; the oldest is restored.
- With the core interiors still in progress, integration there was checked only against a few rooms. Halls, the Room of Requirement and NPC casting were checked in full.
- Indoor exposure following reads `atmosphere.getExposure()` and falls back to fixed values without it.

## Inventions
The silver heron guardian with ornamental streamers; the sigils Warding Star, Moon Gate, Orrery and Thistle Knot and their stave glyphs; the clockwork lock of Alohomora; the backward-running dial of Reparo; the celestial wheel of Tempestas; the name Pluvia Ward (避雨咒) and the ribbed canopy of light.

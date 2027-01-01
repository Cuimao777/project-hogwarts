# enchanted: living portraits, armour and the Room of Requirement

Module `src/modules/interiors-enchanted/` (`order: 35`, `alwaysUpdate`). Services `portraits`, `armour`, `requirement`. Everything is generated procedurally at load time.

## Implemented

### Portraits
- **655 placements** computed deterministically from plan geometry in `layout.js`: 465 in a salon hang up `stair_well`, 190 across the entrance hall, the chamber behind the High Table, the headmaster's office, galleries, the trophy room, the armoury and nearly forty corridors and vestibules. Doors, windows, stair flights and overlapping rooms are avoided. Slots are published before any heavy work starts.
- At start-up each frame is snapped onto the wall collider the interiors teams built. Frames left over an opening the plan does not show (seven with the current interiors build, mostly secret stair entrances) are withdrawn and their sitters lodge with a neighbour.
- **16 frame designs** in six shapes (rectangle, oval, round, round arch, gothic arch, octagon) from 0.8 to 3.4 m, in gilt, baroque gilt with crests, carved oak and ebony. Gilding shows wear through to red bole and grime in the recesses. Three LODs, instanced.
- **Paintings.** Each sitter is authored as soft relief primitives, sculpted and lit on the GPU with a single raking key, then repainted by a brush-stroke pass. Twelve kinds of background (drapery, landscape, library, window, sea, forest, night, study, hall, larder, ruins, plain ground) are varied per frame. The canvas shader adds craquelure, brush relief, yellowed varnish, grime and a varnish sheen, scaled by the sitter's age.
- **Sitters** are persistent individuals with a unique name, role, dates, temperament and traits. They sleep, read, chat in turns with neighbours, glance about, blink, and hold props (book, goblet, quill, fan). They follow the player and passing students with their eyes and head, greet, nod, scold or snub a staring player according to temperament, scold runners, startle or cheer at spells, and speak a line when addressed.
- Sitters walk out of frame, leaving the background empty, and walk into another frame (up to three per frame). They return home after 21:00 and mostly sleep at night. `agitate(level)` sends many of them hurrying between frames; alarm and lesson-end bells and moving stairs also stir them.
- **Cost control.** Every layer lives in a 128x160 atlas tier; the 64 most prominent layers near the camera are repainted at 512x640 into an LRU cache. Only frames within 36 m animate, the nearest 40 at full rate and the rest at a reduced rate. Distant sitters tick coarsely.

### Armour
- **67 suits**: 20 in `armour_gallery`, a pair flanking the front doors, the rest along corridors. Four harnesses (gothic, Milanese, blackened, parade) with halberd, glaive or partisan, 21 bones, two-bone IK, three LODs. Plate has blotched tarnish, bright rubbed edges and a structured reflection.
- Suits occasionally turn their helmets after the player or students, shift weight, regrip their weapon, look around, lift the visor or laugh. They react to spells and alarm bells, and respond when greeted.
- Seven suits patrol between 22:00 and 05:00, halting and saluting or barring the way if the player stands in front of them.

### Room of Requirement
- **Fittings.** The plan puts the tapestry inside a 6 m arch and the door against another, so both sit in the nearest free vault bays: door at (15.5, 106, 0), tapestry at (10.5, 108.1, -5). The tapestry shows a dancing master and three swaying trolls.
- **Opening.** Pacing the marked stretch three times (player position from `gameplay`, otherwise the camera) grows an ornate stone and gilt door out of the wall over about five seconds. Also available through `requirement.open(form)`, the interactable on the wall, alohomora, `ror:open`, and sandbox controls.
- **Choice.** Without an explicit form the room weighs time of day, rain, snow, fog, cloud, the weekend, spells cast in the last four minutes and the pace of the pacing. An explicit choice is made by interacting with the tapestry, `requirement.choose(form)` or the `rorForm` control.
- **Portal.** One `createPortalView` serves both directions into `plan.pockets.ror`. Near the threshold the portal surface becomes a screen-filling card so the near plane never clips it. Crossing moves the player through `gameplay.transform` or moves the camera. Inside, the main view shows `portalOnly | fx | noReflect`; the previous mask is restored on exit. The corridor wall collider is cut open while the door stands open, and every room has its own collision.
- **Lighting.** Each room has its own rig: a key light with a baked shadow map, volumetric in-scattering, a grid of flickering point lights (up to about 100 per room), six dynamic lights, gradient ambient, a floor occlusion field and height fog. Spell lights from the engine are included. A small exposure offset eases in after entering.
- Rooms are built on first use (0.1-0.4 s) and kept. The door withdraws 20 s after its visitor has gone more than 45 m away.

| Form | Short name | Contents |
|---|---|---|
| `ror_secret_library` | `library` | Ribbed nave between three storeys of shelving, stairs to the first gallery, reading tables, a turning armillary, a readable tome, a flock of drifting books, movable tomes. |
| `ror_training_room` | `training` | Hammerbeam hall with duelling stage, 22 spring-mounted dummies, 9 targets (4 moving), 8 breakable urns, levitatable cushions, crates and books, four braziers and a summoning circle. 72 interactables; hits are scored. |
| `ror_hidden_warehouse` | `warehouse` | Cathedral-scale nave and aisles filled with towers of stacked furniture from about fifty prop types, winding alleys, a diadem on a bust, a vanishing cabinet, a stranded boat, searchable trunks. |
| `ror_fireside_lounge` | `lounge` | Panelled refuge with a great hearth that can be stoked or snuffed, sofas and armchairs, tea, window seats, chess table, writing desk. |
| `ror_star_chamber` | `stars` | Open rotunda on a floating spire under a private sky (galaxy, nebulae, stars, ringed planet, moon, meteors) mirrored in the floor. Great orrery, floating brass instruments, constellations, a telescope. Spells stir the sky. |

## Approximated
- Sitter animation is 2D: layered sprites that slide, lean and tilt, with shader-driven eyes, lids, mouth and a slight head warp. Walking is a sideways glide with a bob.
- Metal reflections in the castle modulate the renderer's room reflection with a procedural pattern of windows and lamps.
- Point lights in pocket rooms cast no shadows; only the key light does. Contact darkening comes from a baked floor field and screen-space AO.
- Released props fall and bounce on their own simple simulation. They are not handed to the physics service.
- Patrolling armour has no collider while walking. Trunks and the vanishing cabinet respond without an opening animation.
- The upper library gallery is scenery; only the first gallery is reachable.

## Missing
- No lip-synced or voiced dialogue; portraits have 30 fixed lines.
- Sitter state lasts for the session and is not saved.
- No students are scheduled inside the Room of Requirement.

## API

```js
portraits.slots()                    // [{id, room, pos, normal, width, height, yaw, kind, anchor}]
portraits.list(filter?)              // filter: room id, {room} or predicate
portraits.get(idOrName)              // {id, name, title, role, born, died, temperament, room, position, normal, width, height,
                                     //  frame, background, state, activity, location, destination, atHome, empty, occupants, partner, visits}
portraits.agitate(level, seconds?)   // 0..1; 0 calms. Without seconds it holds until changed.
portraits.agitation, portraits.ready // current level; promise resolved once the paintings exist
portraits.count(), nearest(pos), visit(id, to?), recall(), talk(id), stats()
portraits.setState(id, state, seconds)  // idle sleep read chat watch greet scold startle nod shun talk cheer

armour.slots(), armour.list(filter?), armour.get(id), armour.count()
armour.salute(opts?)                 // nearby suits, or all if none are near. opts: id, room id, position, radius or {id, room, position, radius, all, duration}
armour.act(id, act, seconds)         // adjust shift visor scan salute present laugh startle bow
armour.patrol(true|false|null)       // force on, off, or follow the clock

requirement.open(form?, {instant, animate, silent})  // returns the full id or null
requirement.close({instant}), requirement.forms, requirement.current, requirement.inside, requirement.isOpen
requirement.need()                   // {form, reason, scores}
requirement.choose(form|'auto'), requirement.choice
requirement.enter(form?), requirement.leave(), requirement.info(form), requirement.list(), requirement.state(), requirement.preload(form?)
requirement.getView(form), requirement.isBuilt(id), requirement.getSeats(id), requirement.getSpawnPoints(id), requirement.getFires()
requirement.viewFocus                // point outside the door while inside, else null
requirement.door, requirement.tapestry, requirement.slots(), requirement.aliases
```
`open`, `enter`, `choose`, `info` and `getView` accept short names, full ids and common aliases (`observatory`, `hidden`, `fireside`, ...). `isBuilt`, `getSeats` and `getSpawnPoints` take full ids, since `library` is also a real castle room.

**Events emitted:** `ror:opened {form, name, reason}`, `ror:closed {form}`, `ror:entered`, `ror:exited`, `ror:pace {passes, needed}`, `ror:choice {form}`, `ror:practice {target, score, position}`, `portrait:say {id, name, text, zh, en, position}`, `armour:salute {count, position}`.
**Events handled:** `ror:open {form}`, `ror:close`, `door:open`/`door:close` with id `ror_door`, `magic:effect`, `bell:ring`, `stairs:moving`, `time:set`, `season:changed`.
**Controls:** `agitate`, `recall`, `salute`, `patrol`, `rorForm`, `rorOpen`, `rorEnter`, `rorClose`.
**URL params:** `?ror=<form>` opens a form at start, `?ench=portraits,armour,ror` limits what loads, `?enchsync` waits for portraits in live play.

## Viewpoints
`ench_ror_secret_library`, `ench_ror_training_room`, `ench_ror_hidden_warehouse`, `ench_ror_fireside_lounge`, `ench_ror_star_chamber` (arriving in a pocket opens that form), `ench_ror_door` (call `requirement.open()` first), `ench_well_portraits`, `ench_well_wide`, `ench_gallery`, `ench_armour`.

## Verification
- `--strict` capture of this module with temporary test walls over all five rooms, the well, the armoury and the door: no errors.
- Scripted camera walk and gameplay walk through the door in both directions inside the interiors team's build: pacing opens the door, the walker enters all five rooms and is stopped by walls and railings, the view mask and exposure are restored.
- Functional script covering visiting, agitation, gradual and jumped nightfall, patrols, salute, controls, every interactable action in every room, and real spells (incendio, reparo, levioso, accio, ventus) on dummies, targets and urns.
- Full-world capture with no errors from this module; traversal worked there too. Interiors and halls were still placeholders in that build, so castle shots were taken with their work-in-progress modules.

## Measured cost (RTX 5080, 1920x1080, shared machine)
| | GPU | CPU |
|---|---|---|
| Stair well, ~400 active portraits | 0.3-1.0 ms | 0.2-0.3 ms |
| Armoury | about 0.05 ms | 0.07 ms |
| Pocket rooms | 0.3-0.6 ms of geometry passes; 1.3-1.5 ms whole frame | < 0.05 ms |

Load: 4-6 s in capture mode, nearly all shader compilation. In live play the paintings finish compiling in the background. VRAM: 655 MB at load (about 320 MB portrait atlas, 270 MB material textures), 830 MB with all five rooms built.

## Known issues
- Seen from inside, the corridor through the exit portal is lit without the main camera's shadows and GI, so brightness shifts slightly on stepping out. Entering is seamless.
- Sitters read as stylised, somewhat sculptural figures up close, and some hair and beards look lumpy.
- A few frames overlap vault corbels or other decoration that has no collider.
- The first opening of a form stalls for up to about 0.4 s while it builds.
- Objects other teams draw on the default layer, such as the broom, are invisible inside pocket rooms.
- In live play portraits appear a few seconds after the world starts.

## Inventions
The sitters and their names, the ten temperaments, the observatory adrift on an inverted spire with its own sky, the scoring in the practice hall, and the way the room reads the visitor's need from weather, hour, recent spells and gait.

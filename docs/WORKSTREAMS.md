# Workstreams and contracts

## 1. Ground rules for parallel work

1. Write only inside your own folders. Put captures in `captures/<workstream>/` and scratch files in `tmp/<workstream>/`.
2. `src/engine/`, `src/world/`, `src/main.js`, `index.html`, `tools/*.mjs`, `package.json` are **shared and frozen**. If you need a change there, record it in `docs/requests/<workstream>.md` and work around it locally.
3. Need another module? Create `src/modules/<workstream>-<name>/index.js`. It is discovered automatically.
4. Prefix everything global with your workstream or a clear domain: materials, material functions, WGSL helpers, light groups, nav nodes, interactable ids, input actions, debug layers.
5. Never import from another workstream's folder. Talk through `ctx.services`, `ctx.events`, `ctx.plan`, `ctx.nav`, `ctx.interact`, `ctx.collision`.
6. Every service owned by another workstream may be missing (`?modules=` isolation). Use `ctx.services.get(x)?.foo()` or `ctx.services.use(x, cb)` and keep working without it.
7. Extend the plan only through `plan.extend.*`. Do not mutate plan records.
8. Animate on simulation time only. Report real counts through `ctx.stats`.
9. Before handing back: `node tools/capture.mjs --modules <yours> --strict` and one full-world capture.

## 2. Ownership

| # | Workstream | Owns | Scope |
|---|---|---|---|
| 1 | rendering | `src/modules/rendering/`, `src/modules/rendering-*/` | Sky, atmosphere, clouds, fog, shadows, GI, AO, lighting model, post/TAA, weather rendering, snow & wetness response, footprints |
| 2 | castle | `src/modules/castle/`, `castle-*/` | Castle exterior shells, roofs, bridges over the gorge, courtyards' fabric, window openings, front steps, harbour mouth & tunnel rock, cliff-side masonry |
| 3 | terrain | `src/modules/terrain/`, `terrain-*/` | Heightfield refinement & mesh, vegetation, forest, greenhouses, hut, willow, pitch, paths, grounds bridges, streams & waterfalls, railway, viaduct, train, Hogsmeade, station |
| 4 | water | `src/modules/water/`, `water-*/` (e.g. `water-magic`, `water-physics`) | Lake surface & underwater, boats, rigid-body physics, wand magic, spell particles |
| 5 | interiors | `src/modules/interiors/`, `interiors-*/` | All rooms, 142 staircases, doors, furniture, candles & torches, portraits, armour, Room of Requirement, enchanted ceiling geometry |
| 6 | characters | `src/modules/characters/`, `characters-*/` | NPCs, schedules, crowds, rigs & animation, ghosts, owls and all creatures including fish and the giant squid |
| 7 | gameplay | `src/modules/gameplay/`, `gameplay-*/` | Modes & controllers, UI, debug panel, cinematics, audio, director, easter egg |

Global shader slots `gTex0–2`, `gTexArray`, `gTex3D`, `gTex3D1`, `gData` belong to rendering; `gTex3` is held for terrain. Of the 32 `world.user` slots (claimed by name with `renderer.setUser('<workstream>_x', …)`), rendering may take up to 24. Everyone else should prefer `@group(3)` bindings on their own shaders.

### Boundaries that commonly collide
- **Walls & windows.** Castle builds from the outer face inward through `window.depth`; interiors builds from `room` bounds outward to meet it. Both use `plan.windows` verbatim. For `seeThrough: true` windows the castle cuts a real opening; the castle owns frames, tracery and glass.
- **Intrusions.** Exterior geometry must stay out of other rooms (`plan.insideInterior`). Where two enterable buildings overlap, interiors owns the overlap.
- **Doors.** Castle builds exterior door surrounds; interiors builds all leaves, including `front_doors`, and their colliders.
- **Shell collision.** Castle registers coarse colliders tagged `shell:<buildingId>`. When interiors furnishes a building it calls `castle.releaseShellCollision(id)` and supplies its own.
- **Harbour.** Castle: mouth, tunnel, basin rock, passage. Water: boats. Terrain: cut `terrain.holes` and dress the exit.
- **Terrain holes & water.** Terrain omits surface inside `plan.terrainHoles`. Water must not render inside enclosed rooms below y=0.
- **Bridges.** `bridge.ground` → terrain; otherwise castle.
- **Courtyards.** Castle owns paving, cloisters and courtyard props; terrain may add planting.
- **Layers.** Interior-only dressing goes on layer `interior` (skips lake reflection). Characters on `characters`.
- **Input.** Gameplay owns mode switching and the number keys. Magic uses mouse buttons and `KeyL KeyF KeyG KeyB KeyX KeyZ`. `Space`, `Period`, `F3`, `F9` stay global.

## 3. Services

Provided by core (always present): `plan terrain collision nav interact roomLights water`.

| Service | Owner | Expected API |
|---|---|---|
| `roomLights` | core | `set(roomId, 0..1, fade)`, `get(roomId)`, `release(roomId)`, `releaseAll()`, `setAll(v, filter)`, `groupOf(roomId)`, `schedule.enabled`, `schedule.fn` |
| `water` | water (core fallback) | `level`, `heightAt(x,z)`, `normalAt(x,z)`, `depthAt(x,z)`, `isUnderwater(p)`, `disturb({position,radius,strength})`, `addWake({follow,size}) → {remove}` |
| `atmosphere` | rendering | `env`, `settings`, `post`, `strike(o)`, `setExposureBias(ev)`, `refresh()`; add `addFootprint(pos,yaw)`, `meteor(o)`, `setCloudSea(k)` |
| `grounds` | terrain | add `getTrain() → {position,velocity}`, `places` |
| `castle` | castle | `getShell(id)`, `releaseShellCollision(id)`, `buildings` |
| `interiors` | interiors | `isBuilt(roomId)`, `getSeats(roomId) → [{pos,yaw,kind}]`, `getSpawnPoints(roomId)`, `setDoor(doorId, open)` |
| `stairs` | interiors | `list()`, `get(id) → {state,target}`, `move(id, targetNode?)`, `freezeAll(bool)` |
| `portraits` | interiors | `list()`, `get(id)`, `agitate(level)` |
| `requirement` | interiors | `open(form)`, `close()`, `forms`, `current` |
| `physics` | water | `addBody({position,shape,mass,onTransform}) → body`, `removeBody(b)`, `impulse(b,v)` |
| `boats` | water | `list()`, `board(id)`, `launch(route)`, `getPose(id)` |
| `magic` | water | `cast(spell, {origin,dir,target,source})`, `spells`, `spawnLight(o)` |
| `npcs` | characters | `count()`, `get(id)`, `query(pos,r)`, `nearest(pos)`, `list(filter)`, `setPopulation(n)`, `getSchedule(id)` |
| `creatures` | characters | `count()`, `list(kind)`, `get(id)`, `spawn(kind,o)` |
| `owls` | characters | `list()`, `get(id) → {position,forward,state}`, `summon(o)` |
| `squid` | characters | `appear({position,mode})`, `hide()`, `state` |
| `gameplay` | gameplay | `mode`, `setMode(name)`, `player → {position,yaw}` |
| `cinematics` | gameplay | `play(id)`, `stop()`, `list()` |
| `audio` | gameplay | `play(name,{position,volume})`, `setMood(m)` |

Names and the listed members are the contract; add more freely.

## 4. Events

Payloads are plain objects. Past tense = happened; imperative = request.

| Event | Emitter → listeners | Payload |
|---|---|---|
| `engine:ready` | core | `{}` |
| `time:set` `time:hour` `time:day` `time:freeze` `time:resume` | core | `{hour}` `{hour,day}` `{day}` `{time}` |
| `season:changed` | core | `{season, phase}` |
| `weather:set` | anyone → core | `{weather \| params, transition}` |
| `weather:changed` `weather:settled` `weather:lightning` | core | `{weather,previous,transition,params}` … `{position,intensity,seed,distance}` |
| `lightning:strike` | anyone → core | `{position?, intensity?, hold?}` |
| `wind:gust` | anyone → core | `{position,radius,strength,direction?,life}` |
| `light:set` / `light:group` | anyone → core / core | `{room, on \| intensity, fade}` / `{id,intensity}` |
| `camera:cut` `camera:room` `controller:changed` | core | `{view}` `{room,previous,building}` `{name}` |
| `nav:changed` | core (batched per frame) | `{version, changes:[{id,a,b,reason,stairId,enabled}]}` |
| `terrain:changed` | core | `{version}` |
| `interact:<action>` | core | `{id,kind,item,source,spell}` |
| `stairs:move` | cinematics/magic → interiors | `{id?, count?, target?}` |
| `stairs:moving` `stairs:settled` | interiors → all | `{id, from, to, duration}` |
| `door:open` `door:close` / `door:changed` | anyone → interiors / interiors | `{id, source}` / `{id, open}` |
| `bell:ring` | characters or cinematics → all | `{kind:'lesson_start'\|'lesson_end'\|'hour'\|'curfew'\|'alarm', hour}` |
| `npc:state` `npc:say` | characters | `{id,state,room}` `{id,text,position}` |
| `crowd:react` | anyone → characters | `{kind:'lookup'\|'cheer'\|'flee'\|'gather', position, radius}` |
| `owl:flyby` `owl:deliver` | cinematics → characters | `{near:[x,y,z], dir}` `{room:'great_hall', count}` |
| `squid:appear` `squid:hide` | anyone → characters | `{position, mode:'shadow'\|'surface'\|'tentacle'}` |
| `creature:spawn` | anyone → characters | `{kind, position, script?}` |
| `sky:meteor` | anyone → rendering | `{count, dir?}` |
| `surface:footprint` | characters/gameplay → rendering | `{position, yaw, size}` |
| `water:disturb` `water:wake` `water:splash` | anyone ↔ water | `{position,radius,strength}` |
| `magic:cast` / `magic:effect` | gameplay → water / water → all | `{spell,origin,dir,target}` `{spell,position}` |
| `magic:letter` | cinematics → water | `{path, duration}` |
| `audio:play` | anyone → gameplay | `{name, position?, volume?}` |
| `fx:burst` | anyone → water | `{kind, position, color?}` |
| `cinematic:start` `cinematic:cue` `cinematic:end` | gameplay | `{id}` `{id,cue,data}` |
| `ror:opened` `ror:closed` | interiors | `{form}` |

## 5. Recipes

**NPC toggles a room light** — windows outside follow automatically because they share `room.lightGroup`.
```js
ctx.services.get('roomLights').set(npc.room, 1, 0.8);      // on entering
ctx.services.get('roomLights').set(npc.room, 0, 1.5);      // last one out
// hand full control to the simulation: roomLights.schedule.fn = (group, room, hour, night) => ...
```
Interior fixtures join the same group: `ctx.lights.add({ ..., group: room.lightGroup })`.

**Moving staircase**
```js
const st = ctx.plan.stairs.find((s) => s.moving), edges = ctx.nav.edgesForStair(st.id);
edges.forEach((e) => ctx.nav.setEdgeEnabled(e.id, false, 'moving'));
ctx.events.emit('stairs:moving', { id: st.id, from: st.b, to: st.alternates[0], duration: 6 });
// each frame: ctx.collision.move(collider, pos, yaw); batch.setMatrix(0, m);
ctx.nav.reconnect(edges[0].id, { b: ctx.nav.accessNode(target, endPos), points: [startPos, endPos] });
ctx.events.emit('stairs:settled', { id: st.id, to: target });
// NPC side
ctx.events.on('nav:changed', () => { for (const a of agents) if (a.path && !ctx.nav.isPathValid(a.path, a)) a.replan(); });
```

**Magic finds props and lights the corridor**
```js
// owner (interiors)
ctx.interact.register({ id:`interiors.book.${i}`, kind:'book', position:()=>book.pos, tags:['levitatable'], state:{},
  actions:{ levitate(){...}, move({position}){...}, release(){...}, repair(){...} } });
// consumer (water-magic)
const { origin, dir } = ctx.camera.ray(0.5, 0.5);
const hit = ctx.interact.raycast(origin, dir, 25, { action:'levitate' });
if (hit) ctx.interact.act(hit.item, 'levitate', { spell:'levioso', source:'player' });
for (const { item } of ctx.interact.query(origin, 15, { kind:['candle','torch'], action:'ignite' })) ctx.interact.act(item, 'ignite');
const wand = ctx.lights.add({ position:origin, color:[0.8,0.9,1], intensity:15, radius:14 });
```
Standard actions: `ignite extinguish levitate move release break repair open close unlock use`. Standard kinds: `door candle torch book prop breakable secret seat container switch npc`.

**Cinematic cues**
```js
ctx.events.emit('lightning:strike', { position: ctx.plan.anchor('lightning_reveal').pos, intensity: 1.2 });
ctx.events.emit('squid:appear', { position: ctx.plan.anchor('squid_reveal').pos, mode: 'shadow' });
ctx.events.emit('owl:flyby', { near: ctx.camera.position });
ctx.events.emit('bell:ring', { kind: 'lesson_end' });
ctx.events.emit('stairs:move', { count: 5 });
ctx.events.emit('sky:meteor', { count: 6 }); ctx.events.emit('crowd:react', { kind: 'lookup', radius: 100, position: p });
```

**Creatures sample ground and water**
```js
const y = ctx.terrain.heightFast(x, z), m = ctx.terrain.masksAt(x, z);       // m.forest, m.water, m.slope
const water = ctx.services.get('water'), surf = water.heightAt(x, z), depth = water.depthAt(x, z);
const floor = ctx.collision.groundHeight(x, z, y + 1);                         // includes bridges and floors
water.disturb({ position: [x, surf, z], radius: 6, strength: 1 });
const perches = ctx.plan.findAnchors('perch');
const owlDoors = ctx.plan.windows.filter((w) => w.tags.includes('owl_entrance'));
```
For thousands of agents per frame prefer `heightFast`, `forestAt`, `woodsAt` over `masksAt`. Register a baked grid with `terrain.addCache` if you generate one.

## 6. Plan notes and deliberate inventions

- Front doors face **north**, following the author's sketch; the lake is south, the Forest west/north-west, the pitch north-east. Entering southward puts the Great Hall on the right (west) with its doors in the long east wall. The novels' late sun through the front doors is not reproduced by this orientation.
- Hogsmeade and its station share the far south-eastern shore; the coach road loops around the root of Raven Head, the invented headland that stages the reveal.
- Invented for the spec: Tower of Stairs and its moving flights, Bell Tower, gorge and bridges, outer ward, cliff galleries, the Window Study (`hero_study`, window `w_hero`).
- Slytherin lies in `slytherin_vault` at y = −16, reached by two long stairs; Hufflepuff sits in the half-buried `badger_sett` whose round windows face south over the slope.
- Each `*_dorm_N` stands for one year group's dormitories. Generated filler rooms (`<building>.<floor>.<i>`) may be merged or ignored visually by interiors, but keep their nav nodes connected or reroute them.
- `stair_well` is one 30×30 m void from G to level 16; `w_stair_exit` is its fly-out window. Room of Requirement forms live in `plan.pockets.ror`.
- Records carry `canon: 'canon' | 'inferred' | 'invented'`.

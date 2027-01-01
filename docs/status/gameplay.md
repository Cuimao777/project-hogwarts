# gameplay: modes, UI, debug panel, audio

Modules: `src/modules/gameplay/` (service `gameplay`, order 90) and `src/modules/gameplay-audio/` (service `audio`).
`gameplay` lists `gameplay-audio` as a dependency, so `--modules gameplay` loads both. Either works without the other.

## Startup behaviour

- Normal launch: CINEMATIC drift with a title that fades after about 7 s, followed by a one-line key hint. Any movement key, mouse drag or wheel hands control to the free camera at once.
- `?view=` or `?cam=` starts in the free camera without the title.
- Capture mode (`ctx.isCapture`): gameplay stays dormant. It does not touch the camera, build UI, create the broom, register controls or start audio. `?ui` builds the UI but still leaves the camera alone until a mode is chosen. `?mode=<name>` activates that mode and the UI. Calling `gameplay.setMode()` or `gameplay.teleport()` from `--eval` also activates it.
- URL params: `mode`, `lapse=day|week|year`, `panel=menu|help|map|map-castle|map-grounds|map-world|debug|title`, `stats`, `notitle`, `mute`, `announce` (show the mode banner in capture).

## Key map

### Everywhere
| Key | Action |
|---|---|
| `1`–`8` | CINEMATIC, EXPLORE, FLY, OWL, DIRECTOR, TIME LAPSE, FREEZE, SANDBOX |
| `3` again | Toggle broom / free camera |
| `4` again | Next owl |
| `6` again | Next time-lapse scale |
| `7` again | Resume time |
| `F2` | Free camera (again: broom) |
| `F6` | The Letter That Never Came, when `gameplay-letter` is loaded (also in the mode menu) |
| `Tab` | Mode menu; its footer opens the film list when `gameplay-cinema` is loaded |
| `Esc` | Close the top panel, NPC card, playback or follow; otherwise open the menu |
| `M` | Map and fast travel |
| `H` | Help (controls and spells) |
| `Space` | Freeze / resume time (engine binding, untouched) |
| `.` | Step one frame (engine binding) |
| `I` | Hide / show UI |
| `O` | Mute / unmute |
| `P` | Lock / unlock the pointer |
| `V` | Next viewpoint (`Shift+V` previous) |
| `T` | Time +1 h (`Shift+T` −1 h) |
| `N` | Next weather (`Shift+N` previous) |
| `J` | Next season (`Shift+J` previous) |
| `F3` | Debug panel |
| `F4` | Cycle debug view (`Shift+F4` back) |
| `F8` | 4K screenshot (3840×2160) |
| `F9` | Screenshot at window size (engine binding) |
| Arrow keys | Look around in every mode |

### CINEMATIC
| Key | Action |
|---|---|
| `Enter`, `R`, `V` | Next shot |
| `WASD`, `Q`, `E`, `C`, arrows, drag, wheel | Take over with the free camera |

### EXPLORE
| Key | Action |
|---|---|
| `W A S D` | Walk, swim, or row and steer a boat |
| Mouse | Look (click captures the pointer) |
| `Shift` | Run / swim faster / row harder |
| `` ` `` (Backquote, left of 1) | Walk slowly |
| `C` | Crouch; dive while swimming |
| `R` | Jump, climb a ledge up to 1.5 m, rise while swimming, climb out onto a jetty |
| `Q` | Rise while swimming |
| `E` | Interact: doors, objects, talk to an NPC, board or leave a boat, sit or stand, stop following |
| `Enter` | Follow the inspected or targeted NPC; stop following |
| `R` while following | Time ×1 / ×4 / ×12 |
| Wheel | Cycle spells (pull / push a carried object); camera distance while following |
| `S` | Abandon an assisted stair climb |

### FLY (broom)
| Key | Action |
|---|---|
| `W` / `S` | Thrust / brake and reverse |
| `A` / `D`, mouse | Steer |
| `Shift` | Boost |
| `` ` `` | Slow flight |
| `E` or `R` / `Q` or `C` | Climb / descend |
| Wheel | Cruise speed (chase view: distance) |
| `Enter` | Rider / chase view |
| Hold `C` in chase view | Orbit the camera |

### Free camera, FREEZE, SANDBOX, TIME LAPSE
| Key | Action |
|---|---|
| Drag (or `P` to lock) | Look |
| `W A S D` | Move |
| `E` / `Q` (also `R` / `C` outside TIME LAPSE) | Up / down |
| `Shift` / `` ` `` | Fast / slow |
| Wheel | Adjust speed |
| `R` (TIME LAPSE) | Day → week → year (`Shift+R` back) |
| `Enter` (TIME LAPSE) | Pause / resume |

### OWL
| Key | Action |
|---|---|
| `V` / `Shift+V` | Next / previous owl |
| `Enter` | Possess / follow. `W`, `A` or `D` while following also possesses |
| `R` | Chase view / owl's eyes |
| Mouse, `A` `D` | Orbit (follow) or steer (possess) |
| `W` / `S` | Faster / slower |
| `E` / `Q` or `C` | Climb / dive |
| `Shift` / `` ` `` | Burst / slow |
| Wheel | Distance (follow) or speed (possess) |

### DIRECTOR
| Key | Action |
|---|---|
| Click | Focus on that point |
| Drag | Pan |
| `W A S D`, `E` / `Q` | Move, up / down |
| `Shift` / `` ` ``, wheel | Fast / slow, adjust speed |
| `Enter` | Add keyframe |
| `R` | Play / stop |
| `I` | Hide UI |

Magic keys belong to `water-magic` (mouse buttons, `L F G B X Z K Y U`, `[` `]`). The help overlay reads them from `magic.controls` and `magic.spells`.

## Implemented

**Modes**
- CINEMATIC hands off to a `cinematics` service when one exists (tries `enter`/`start`/`tour`, else `play(id)`), chains to the next entry on `cinematic:end`, and falls back to its own tour on failure. The built-in tour has 21 slow dolly and orbit moves around named viewpoints, gliding between compatible shots and fading between the rest. Interior shots are used only when that room is built.
- EXPLORE: acceleration, gravity, 0.48 m step-up, stairs and ramps, analytic ground providers (spiral stairs), cliff refusal, moving and rotating platforms, head bob, landing dip, surface-dependent footsteps with snow footprints, swimming and diving with a wake, boats, interaction prompts, sitting, NPC inspection and following. External camera moves and portal transforms are adopted with momentum preserved.
- FLY: modelled broom (about 33k triangles, custom shader, twigs that move in the airstream), banking, momentum, boost to about 115 m/s, speed FOV, wind rush, spray over the lake, optional collision sliding, chase view. The free camera is the engine's unconstrained controller.
- OWL: follows or possesses any owl, preferring airborne ones nearby; cycles; chase and eye views.
- DIRECTOR: focal length, aperture, focus distance, click-to-focus from the GPU depth buffer, continuous autofocus, exposure, roll, motion blur, time, weather, grade, speed, smoothing, keyframes saved in localStorage, spline playback with scrubbing and looping, path preview, letterbox rendered into the frame.
- TIME LAPSE: a day in 48 s, a week in 70 s, a year in 30 s, with adjustable pace. The previous day length is restored on exit.
- FREEZE: the body stays put and the camera flies. Resuming returns to the previous mode. DIRECTOR, TIME LAPSE and SANDBOX keep their own controller while frozen.
- SANDBOX: season, time, weather, wind, wetness, snow, cloud, fog, rain, time scale, lights, NPC population and staging, events (lightning, squid, owls, stairs, bells, meteors, plus extras when their owner exists) and every control in `engine.controls`.
- Magic is enabled in EXPLORE and FLY while unfrozen and no modal is open. The selected spell shows dimly in the lower left while walking and briefly on change while flying.

**UI**: title, mode menu, help, map with three sheets (castle with floor plans, grounds, realm), search, zoom and fast travel to 64 places, location whisper, subtitles, toasts. Textures are generated on canvas; ornaments are inline SVG; fonts are local serif stacks with CJK fallbacks.

**Debug panel**: all 19 stats and 11 functions of SPEC 19, every GPU pass, per-module CPU, VRAM by owner, custom stats, recent errors, screenshots up to 8K. `buildings`, `npcs` and `animals` read `n/a` when nothing provides them.

**Audio**: fully synthesized. Buffers are baked in a worker after the first user gesture.
- Ambience: wind by strength, gusts and altitude; leaves; rain and rain on glass; streams, waterfalls, lake lapping; eight kinds of birdsong by day; crickets on summer nights; muffled exteriors indoors; room tone for each house, stone, hall and dungeon; drips, clocks, creaks; crowd murmur from NPC density with cutlery at meals; fire crackle; underwater filtering; four generated reverbs.
- All 34 named one-shots plus extras (gravel, carpet and water steps, swimming, cheer, freeze). Unknown names are ignored and listed in `audio.info().unknown`.
- Sounds are also inferred from standard events. An inferred sound is dropped when another team plays a sound of the same family at the same moment nearby. Thunder is delayed by distance and never doubled.
- Generative score: celesta, harp, strings, flute, horn, low brass, timpani, choir. Moods `exploration`, `night`, `wonder`, `tension`, `reveal`, chosen automatically unless set.

## Approximated
- Footstep surfaces come from collider tags when present, otherwise from room kind and terrain masks.
- Rooms, castle bridges and the harbour landing that nobody has built get invisible fallback floors. Spiral or very steep plan stairs without geometry offer an assisted climb on `E`.
- Hearths are found through `getFires()`, tagged anchors and interactables, or guessed from broad warm lights near the floor, or assumed in rooms tagged `fireplace`.
- The year time-lapse compresses the seasons into ten sunrises.
- Thunder delay is compressed for distant strikes. Spatialization is stereo panning with distance and air absorption, without HRTF or per-wall occlusion.
- Broom collision uses a single forward ray plus terrain look-ahead.
- The follow camera trails the NPC's breadcrumbs and pulls in at walls.
- Voices in chatter and crowd are formant babble.

## Missing
- No gamepad or touch controls, no key rebinding.
- No visible player body; the chase view shows an empty broom.
- No collision between the player and NPCs (NPCs avoid the player themselves).
- No video export from DIRECTOR.
- Cinematics and the easter egg belong to a later phase; only their hooks exist.

## `gameplay` API
```
mode, submode ('broom'|'free'|null), previousMode, active, modes, thirdPerson, inputCaptured
setMode(name, {silent, scale, owl, control, id, submode, force})   // 'free' and aliases accepted
player {position, yaw, camYaw, pitch, forward, eye, velocity, speed, state, onGround, room, mode,
        active, boat, following, frozen, thirdPerson, radius, height}
```
`player.position` is at the feet in EXPLORE and at the camera or rider elsewhere. `yaw` uses the plan convention, `camYaw` the camera's. `state`: `walk swim dive boat sit ride follow broom free` or the mode name. `player.active` is true on foot and on the broom.
```
teleport(target, {mode, fade, view, exact})   // id, name, [x,y,z], {position, target|yaw, feet}, {npc}, {owl}
transform(matrix4)                            // portal traversal, keeps velocity
places(), location
inspect(id|null), follow(id|null), board(id), leaveBoat(), sit(seat|null), interact(), target
owl {select(id, 'follow'|'possess'), next(), prev(), possess(bool), id, control}
director {addKey, removeKey, clearKeys, load(keys,{duration,loop}), play(), stop(), seek(u), sample(u),
          focusAt(u,v), setLetterbox(aspect), reset(), speed, smoothing, duration}
timelapse {setScale, cycle, setRate, pause, progress, scale}
trigger(eventId, opts), events()
screenshot(w, h, name)
toast([zh,en]|string, {secs}), whisper([zh,en]), subtitle(text, seconds), setUIVisible(b), showPanel(name, on)
fade(v)  // 0 black, 1 clear
setLetterbox(aspect), suspend(bool)
uiVisible, closePanel(), unfreeze(), externalCinematic, cancelFade(), syncMagic()   // for modules that borrow the camera
input {hold(code,on), look(dx,dy), release()}, step(seconds, dt, {render}), ready(), debug
```
Events emitted: `gameplay:mode {mode,submode,previous}`, `gameplay:teleport`, `gameplay:location {id,name,nameZh}`, `gameplay:inspect {id}`, `gameplay:follow {id|null}`, `gameplay:boat {id,aboard}`, `gameplay:owl {id,control}`, `gameplay:shot`, `gameplay:playback`, `gameplay:timelapse {scale}`.
Controls: sensitivity, invertY, headBob, walkSpeed, fov, broomCollision, broomSpeed, stairAssist, dayLength, whispers.

## `audio` API
```
play(name, {position, volume, rate, delay, variant, pan, reverb}) -> handle {stop, setVolume} | null
setMood(m)   // exploration night wonder tension reveal silence auto, plus aliases
mood, moods, sounds, allSounds, has(name), ambiences
start(), started, state, muted, setMuted(b), toggleMute(), setVolume(bus, v), getVolume(bus)
setParam('rush'|'sceneMood', v), setEnvironment(o|null), getEnvironment(), stopAll(), preload(), levels(), info()
renderOffline({duration, events, mood, ambience, listener, seed, sampleRate, volume, fadeIn, fadeOut, normalize, format})
startRecording(), stopRecording()   // result can be passed straight to renderOffline
sample(name, variant)   // Promise<AudioBuffer|null>, dry, works before start()
bus('master'|'music'|'ambience'|'sfx'|'ui')   // input node on the shared context, null before start()
```
`renderOffline` resolves to a 16-bit stereo WAV `ArrayBuffer` with a `stats` property. `format` may be `'pcm'`, `'buffer'` or `'blob'`. Events: `{t, name, position, volume}`, `{t, mood}`, `{t, ambience}`, `{t, listener}`.
Listens to `audio:play`, `audio:mood`, `audio:stop`, `cinematic:cue` (`data.mood`, `data.sound`, or cue `mood:<m>` / `reveal`). Emits `audio:started`, `audio:moodChanged`.

## Verification
- `node tools/capture.mjs --modules gameplay --ui --strict --eval @tmp/gameplay/harness_test.js`: 23 checks pass.
- `tmp/gameplay/s_func.mjs`: about 80 checks with stand-in services (collision, stairs, ramps, platforms, swimming, boats, follow, owls, director, 4K capture, panels).
- `tmp/gameplay/live.mjs`: normal launch with trusted input, including pointer lock, audio unlock and map travel.
- Integration against other teams' work in progress: NPCs, owls, squid, boats, magic, halls, interiors and the Room of Requirement portal. The walker completed 497 of 498 sampled interior nav edges; the remaining one also fails with the reference controller.
- Audio was checked numerically only. One-shot peaks −6 to −14 dBFS; ambience RMS −38 (quiet castle) to −22 (storm); score RMS −27 to −20; a source on the left is 10 dB louder in the left channel.

## Measured cost
- CPU: 0.01–0.03 ms in fixed-step tests; about 0.1 ms live while walking or flying. Audio about 0.02 ms on the main thread. Dormant: 0.001 ms.
- GPU at 1080p: broom about 0.1 ms in rider view and up to about 0.35 ms in a close chase view; letterbox pass 0.01 ms.
- Load: under 0.1 s. First map sheet about 0.3 s.

## Viewpoints
`?mode=explore` at the front steps; `?mode=fly&view=lake`; `?mode=director&view=establishing`; `?panel=map-world`. Captures are in `captures/gameplay/`.

## Known issues
- Moving staircases and ghosts did not exist yet when this was tested; platform riding was verified with a test platform.
- Slow movement moved from `Ctrl` to `` ` `` (Backquote) so that it cannot trigger browser shortcuts such as `Ctrl+W`. Diving uses `C` only.
- After `Esc` releases the pointer, the browser may refuse to recapture it until the next click.
- In capture mode transient text stays on screen and FPS in the debug panel reflects the fixed 60 Hz step.
- On the castle overview sheet some labels are dropped for lack of room; zooming in or choosing a floor reveals them.
- The mix has not been judged by ear.

## Artistic inventions
Chinese mode names (观览, 漫步, 飞行, 游魂, 化枭, 执镜, 流年, 凝时, 造境); Chinese names for invented buildings; abstract house crests and spell glyphs; the walnut, leather and brass broom; the engraved-style map; the score's motifs and each house's room tone.

# touch: touch-screen controls and mobile access

Module `src/modules/gameplay-touch/` (order 98, depends on `gameplay`, service `touch`). The lite edition shares its core through `lite/touch.js`. LAN access is `start-mobile.bat` → `tools/serve-mobile.mjs`.

## Activation
- Touch controls turn on by themselves when the primary pointer is coarse (phones, tablets). `?touch=1` forces them on, `?touch=0` off. A Windows laptop with a touch screen and a trackpad keeps desktop controls unless `?touch=1` is given.
- On desktop and in capture mode the module builds nothing and changes nothing. Capture mode ignores detection; only an explicit `?touch=1` enables it there.
- With `?modules=...` include `gameplay-touch` in the list.

## Controls
Left thumb: analogue joystick in the lower left. It centres under the thumb when touched nearby. Pushing forward past the rim runs or boosts. Right thumb: drag to look. Several fingers work together (move, look and press a button).

| Context | Controls |
|---|---|
| Everywhere | Top left: Menu, Map, Freeze/Resume, Sky (time slider and presets, season, weather), Sound, Fullscreen, More (help, hide UI, snapshot, debug, previous/next viewpoint, films, the Letter, step, invert Y, sensitivity, quality) |
| EXPLORE | Interact (or tap the prompt), jump, crouch (toggle), cast, counter, spell picker, follow when facing someone |
| Swimming / boat / seated | Hold Dive or Rise / stick rows, Leave boat / Stand up. Turn back during an assisted stair climb |
| Following an NPC | Speed ×1/×4/×12, Stop, nearer/farther. Stick orbits and zooms, pinch zooms |
| FLY | Stick thrusts and turns. Hold Up/Down, Boost, Cruise (hands-free thrust, pull back to cancel), View, Orbit in chase view, spells |
| Free camera | Up/Down, Faster/Slower or pinch, switch to broom or walking, spells |
| OWL | Possess/Release, Next/Prev owl, View, speed or distance, Climb/Dive. Pushing the stick also possesses |
| FREEZE | Resume, Step one frame, free movement |
| TIME LAPSE | Day/week/year, Pause, Pace, panel toggle |
| DIRECTOR | Tap to focus, Add key, Play/Stop, centre focus, panel toggle |
| SANDBOX | Panel toggle and quick events (lightning, meteors, bells or gust) |
| CINEMATIC | Films, Next, Take over, Fly, Walk. Dragging also takes over |
| Films | Back, Pause, Skip, Exit, progress line. Controls dim after 5 s; tap to bring them back. Exit returns to the mode you came from |
| The Letter | Drag to look, stick to walk to the window, tap the prompt (or the scene) to take and open, hold Leave to exit, mute. Replay and Return at the end |

### Magic
- Tap Cast to cast ahead. Drag off Cast to move a reticle and release to cast there; dragging to the bottom edge cancels.
- Levioso: hold Cast to carry, drag to steer, release to drop. A tap picks up and a second tap drops. Pull, Push and Throw appear while carrying.
- Counter follows the spell (throw, erase, return books, snuff, recall, dismiss, break, Nox).
- The spell picker also offers the Shift variants and Dismiss all.
- Runes: one finger draws, a tap inscribes a sigil, two fingers look. A toggle switches one-finger drags back to looking.
- Casts go through water-magic's own input handlers, so behaviour matches the mouse.

## Interface
- Menus, help, map, NPC card, side panels, time lapse and debug panel get larger targets (about 40–46 px), safe-area insets and a compact layout under 560 px of height. Panels that relied on `Esc` have a close button. The × on side panels collapses the panel only.
- Map: drag to pan, pinch or +/− to zoom (crossing the limits changes sheet), tap a place to travel. Hit areas are enlarged for fingers.
- Keyboard hints are hidden or reworded: prompts, help, spell descriptions, menu, NPC card, director notes, the Letter's in-frame prompts and its end buttons.
- The Letter's name field opens the on-screen keyboard and moves to a compact row at the top while typing.
- Page scrolling, pinch zoom, double-tap zoom, long-press menus and text selection are suppressed outside text fields. Portrait shows a dismissible rotate hint.
- Snapshots are taken at screen size instead of 4K.

## Opening it on a phone
1. Run `start-mobile.bat` (or `node tools/serve-mobile.mjs`). It prints an `https://<LAN address>:8443/` URL and a QR code, and opens a QR page on this computer.
2. On a phone in the same network, scan the code. The certificate is self-signed, so choose Advanced → Proceed (Safari: Show Details → visit this website).
3. Pick the lite edition, the trimmed world or the full world.

Options: `--port`, `--host`, `--open`, `--new-cert`, `--no-qr`, `--allow dir,dir`.
- The certificate (ECDSA P-256, SAN for localhost and every LAN address) is generated locally and kept in `tmp/mobile-cert/`. It is renewed when an address changes.
- `tools/server.mjs` runs unchanged on loopback behind the HTTPS front. `start.bat` still serves localhost only. Plain http on the same port redirects to https.
- Remote clients are read-only: every method except GET/HEAD, `/__save` and unknown `/__*` endpoints get 403. Only `index.html`, `src/`, `assets/` and `dist/hogwarts-lite.html` are served. A refused screenshot falls back to a download on the device.
- Firewall settings are not touched. If Windows asks, allow private networks.

## Performance profile
`preboot.js`, loaded by one script tag in `index.html`, fills in URL parameters before `src/main.js` starts. Explicit parameters win.

| Case | Effect |
|---|---|
| Phone or tablet detected | `quality=low`, `scale` ≤ 0.7 (at most about 1280×720 pixels) |
| `?mobile=1` | The above with `scale` ≤ 0.6 (about 960×540), plus `exclude=interiors,interiors-halls,interiors-enchanted,terrain-grounds`, `treedensity=0.45`, `nocover`, `noleaves`, `castleNoSculpt`, `relief=0`, `npcs=120`, `creatures=owls`, `owls=40`, `prewarm=0`, `inttex=256`, `intnoprefetch`. After loading it lowers existing controls: tree, terrain and grass detail, castle parallax, reflection scale, caustics, god rays, spray, ambient fleet, volumetric fog, spell particles |
| `?mobile=0` | No automatic changes |

`?touch=1` alone does not change quality. Without WebGPU a bilingual notice explains what is needed, with separate wording for insecure origins. On mobile a lost GPU device shows a notice with reload links.

## What a phone can realistically run
Nothing here was run on a real phone or tablet. All testing used desktop Chrome with mobile emulation, so the expectations below are estimates.

| Build | GPU memory (engine estimate) | Load on the desktop test PC |
|---|---|---|
| Full world, high, 1080p | 4.8–5.4 GB, plus 1.7–2.5 GB JS heap | about 41 s |
| Lite, high, 720p | 2.5 GB | about 29 s |
| `?mobile=1` | 2.07 GB, about 0.75 GB JS heap and buffers | about 35 s |
| Lite, `?mobile=1` | 1.89 GB, about 0.6 GB JS heap and buffers | about 22 s |

- The full world is out of reach for phones and nearly all tablets. Mobile browsers usually kill a tab well before that.
- The lite edition is the intended target, and even trimmed it needs around 2 GB of GPU memory and over a million triangles. Castle geometry and terrain account for about 1.4 GB and have no lighter setting. Expect it to work, if at all, only on high-end tablets (M-series iPad) and recent flagship phones with plenty of RAM, at reduced frame rates and with loading times of a minute or more. Mid-range phones will most likely fail to load.
- The renderer was developed on a desktop NVIDIA GPU and asks for limits above the WebGPU minimums (for example 16 storage buffers and 48 sampled textures per stage). Mobile GPUs that offer less may fail to compile some shaders.
- WebGPU requires a recent Chrome on Android or Safari on iOS/iPadOS 26 or later.
- Windows tablets and touch laptops with a capable GPU are the safest way to use these controls today. Streaming the desktop session is another option for ordinary phones.

## Lite edition
`lite/touch.js` adds the same joystick, drag look, pinch speed, Up/Down, spell picker, aimed casting, counter, clear and rune drawing. The panel starts closed behind the clock chip and is resized for phones; tapping the scene closes it. Help and hints use touch wording. `?mobile=1` also applies there (no grounds, fewer trees). `dist/hogwarts-lite.html` was rebuilt.

## API and integration
- `touch`: `active`, `context`, `stick`, `touches`, `popover`, `drawing`, `buttons()`, `open(name)`, `close()`, `refresh()`, `release()`, `profile`.
- Added to `gameplay.input`: `stick(x, y)` (analogue, −1..1, y forward) and `wheel(d)`.
- `<html>` carries the class `tc-on` in touch mode (`tc-short` under 560 px height).
- The control layer sits between the canvas and `#ui` and only handles touches that land on the canvas or its own buttons. Touches inside `[data-touch-ui]` are never intercepted. While `document.body.dataset.dialogue` is set, controls hide and held input is released.
- Lite: `hogwarts.lite.touch`.

Edits outside the module: small hooks in `gameplay/app.js`, `gameplay/ui/map.js` and `gameplay/ui/panels.js`, one script tag in `index.html`, and hooks in `lite/main.js` and `lite/camera.js`. Originals are in `tmp/touch/backup/`.

## Verification
`node tools/touch-test.mjs [--only server,main,letter,tablet,world,lite,desktop] [--keep captures/touch]` drives headless Chrome with mobile emulation and real `Input.dispatchTouchEvent` input. A full run takes about 9 minutes. All 256 checks passed; the lite section was rerun after fixing a race in one of its assertions.

| Section | Checks | Covers |
|---|---|---|
| server | 11 | HTTPS, read-only rules, private folders, certificate, QR, default server on loopback |
| main (844×390) | 146 | Every mode, three-finger input, spells, aiming, carrying, runes, menus, map gestures, panels, dialogue contract, rotate hint, overlap and target-size checks |
| letter | 26 | Name entry, walking, looking, all gates, replay, return, leaving |
| tablet (1180×820) | 17 | Layout of every mode and the main panels |
| world | 12 | `?mobile=1` with real NPCs, owls and the `gameplay-voice` dialogue |
| lite | 29 | Lite build over `file://` at phone and tablet sizes |
| desktop | 15 | Keyboard, mouse drag, spell key, map wheel, `?touch=0/1`, capture mode, missing-WebGPU notice |

The main section uses stand-in NPC and owl services. The existing `tmp/gameplay/harness_test.js` and `lite/build/verify.mjs --quick` (100/100) also pass. QR codes of versions 1–10 were decoded with OpenCV. Screenshots are in `captures/touch/`.

## Cost
0.01–0.02 ms CPU per frame. No GPU cost. Nothing is loaded beyond the detection code when inactive.

## Approximated and missing
- Walking in the Letter uses eight directions.
- No gamepad support, gyro look, haptics or layout customisation.
- Slow movement has no separate button; a partial stick push replaces it.
- iPhone Safari has no Fullscreen API; the button then suggests Add to Home Screen.

## Known issues
- The action cluster covers part of the wand.
- On-screen keyboard handling was simulated by shrinking the viewport.
- If `index.html` is served without `preboot.js`, `?mobile=1` still applies parameters and controls but cannot exclude modules.
- In portrait, after dismissing the hint, the layout is usable but cramped.

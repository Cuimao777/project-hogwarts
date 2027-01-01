# letter: THE LETTER THAT NEVER CAME 《那封迟到了很多年的信》

Module `src/modules/gameplay-letter/`, service `letter`. A 3 min 17 s interactive cinematic (197.5 s hands-free).

## Launching
- `F6` in the running world opens the name prompt.
- `?letter` opens the prompt on load. `?letter&name=...` starts at once. Add `&autoplay` (or `?letter=auto`) for hands-free play and `&t=<seconds|beat|beat:offset>` to start part-way.
- A small envelope in the bottom-right corner appears after the title fades. `?noletterhint` hides it.
- In EXPLORE, a sealed letter hovers over an old post-stand on the grass beside the approach to the front steps (about x 7, z -111). Press `E`.
- Sandbox controls `gameplay-letter.start` and `gameplay-letter.autoplay`.
- `hogwarts.service('letter').start({ name, autoplay })` or the event `letter:play`.

Controls inside: `W A S D` to walk to the window (or `E` to be guided), `E` / `Enter` / `Space` / click to take and open the letter, drag to look around, `O` mute, `Esc` or hold `Backspace` / `Q` to leave. At the end `R` replays and `Enter` returns.

## Beats
| Beat | Start (s) | Length | What happens |
|---|---|---|---|
| room | 0 | 15 | Cold coffee, monitor, papers, rain. No music. |
| knock | 15 | 7 | Knocks on the glass; the view turns. Waits for the player (14 s). |
| walk | 23.5 | 7 | Guided walk, skipped if the player walked. |
| meet | 30.5 | 17 | Sash opens, owl hops in, shakes off the rain, tilts its head, offers the letter. Waits (12 s). |
| take | 49 | 7 | The name on the envelope. |
| awaken | 56 | 11 | Screen, lamp and city die; golden motes rise. |
| unmake | 67 | 24 | The room dissolves into curling pages and embers; the lake appears; the boat assembles and its lantern lights at 85 s. |
| drift | 91 | 7 | Layered fog on the water; the castle is fully hidden. |
| reveal | 98 | 22 | Fog parts, the castle's windows come up. |
| land | 120 | 11 | Owl lands on the prow. Waits (12 s). |
| open | 132.5 | 8 | Seal cracks, flap lifts, sheet slides out and unfolds. |
| read | 140.5 | 27 | Two lines written in ink, with a 3 s hold between them. |
| rise | 167.5 | 30 | Camera climbs over the castle; title; replay or return. |

## Implemented
- **Name prompt.** Chinese and Latin names up to 28 characters, IME-safe. Empty input gives 亲爱的朋友 or Dear Friend by browser language. The last name is remembered.
- **Room.** A furnished one-room flat built procedurally: desk with monitor showing a spreadsheet and inbox, keyboard, mug of cold coffee with a skin and tide line, articulated lamp, piles of documents and folders, takeaway cup, cork board with a child's drawing, office chair with a cardigan, bed, shelves, fridge, unpacked boxes, wall clock. Shadowed lamp, screen and street light, screen-space AO, rain shadows thrown across the room.
- **Window.** Refracting beads and running drops on the glass, condensation, falling rain outside, and a defocused city baked to an HDR panorama.
- **Owl.** A rain-soaked tawny owl on its own rig. Compact body with the head flowing into the shoulders, a dished facial disc with a raised dark ruff, radial fibres, broken barring and pale brows, folded wings that wrap forward around the breast and sweep back past the tail, and short feathered legs mostly hidden by the belly. Contour feathers lie in overlapping rows with per-feather streaks and mottling and soft dithered fringes. When wet they gather into tapered, glossy clumps carrying beads of water. Dark glossy eyes with catchlights and shader-drawn lids. Its own light rig gives a warm key from the room and a cool rim from the window. The envelope hangs aside from one corner held in the bill. Disc outline and plumage markings adapt techniques from `characters-creatures`. Ruffling, shake-off spray, head tilt, pecks, hop, take-off, flight and landing.
- **Envelope and letter.** 3D envelope with the name in ink, a relief wax seal that cracks in two, a curling flap and a quarter-folded sheet. The open sheet bows, twists and curls at the corners, has a second skin for thickness, a deckled edge and a warm lantern falloff with slight flicker. Ink follows the strokes of each glyph; the baseline drifts, glyphs vary in size, slant and nib weight, and ink density changes between dips of the quill. While reading, the sheet sits left of centre with the owl seen whole beside it; on screens narrower than 3:2 the gaze drops so the owl is out of frame. Wording is exact: "Sorry we're late." 对不起，我们来晚了。 then, three seconds later, "We never forgot you." 我们从未忘记你。
- **Transition.** One continuous camera move with no cut. The room is built on the lake itself with the world masked out, so the real water and sky are revealed in place. An organic front, shared by CPU and GPU, sweeps through the room with a glowing edge and faint handwriting surfacing ahead of it. About 900 pages of varied size, curl and flutter roll up off the surfaces and join three ribbons of one shared current that winds up around the viewer. Embers lift from the front and trail the pages. Several thousand stateless motes with bokeh.
- **Boat and reveal.** Own clinker skiff with a swinging lantern. Placement and framing come from `plan.boatRoute` and the primary buildings in the plan. Six layered fog banks, each with its own crest, drift and shading, sit inside ray-marched haze. An opaque backing hides the castle until the parting begins, then the fog opens from the centre outward. The fog also covers the lake reflection. Before the lantern lights, lingering gold, a low haze and lifted moonlight fill the gap, and the lantern now lights two seconds earlier. World weather, moon, castle glow and light groups are driven and restored. Seven distant lantern boats come from the `boats` service.
- **Interaction.** Three gates with in-frame prompts and automatic continuation. Free walking with collision in the room. Limited free look elsewhere.
- **Exit and restore.** Camera, time, season, weather, moon, light groups, castle glow, post settings, atmosphere tuning, water and boat settings, audio mood, UI visibility, gameplay mode and magic state are put back.
- **Sound.** Fully synthesized. Rain on glass and open rain, clock, fridge hum, distant city, knocks, steps, latch, wings, paper, wax crack, quill, lake, wind. An original theme in D for felt piano, harp, strings, horn, choir and glass: hinted at the meeting, built through the unmaking, held back in the fog, stated in full at the reveal, nearly silent while reading, reprised on the rise. The `audio` service supplies the shared context, volume and mute, the night lake ambience and one owl call.
- **Prewarm.** On the first live start, nine later moments (world unmasking, pages, boat, fog, reveal, landing, reading, rise) are rendered behind black and the `creatures` service is asked to prewarm, within about 2.5 s. Reverb impulses are built while loading, baked samples are installed a few milliseconds at a time, and dense chords are scheduled over several frames. `?nowarm` skips the hidden frames.
- **Capture.** Everything visible is a pure function of timeline position. Prompts, fades, letterbox and title are drawn into the frame.

## `letter` API
```
start({name, autoplay, t, hold, prompts, prompt, restart, onDone:'return'}) -> Promise<bool>
stop({fade}?)   prompt()   replay()   act()   pause(bool)
seek(t)         // seconds, 'reveal' or 'reveal:8'; starts a held showing if idle
active  loading  duration  time  name  state{active,time,beat,gate,ended,autoplay,name}
beats[{id,start,duration,gate}]   keepsakes()   preload()   dispose()
renderAudio({from, to, duration, tail, sampleRate=48000, format:'wav'|'blob'|'pcm'|'buffer',
             stems:['music','ambience','sfx'], normalize, fadeIn, fadeOut, save:'letter/x.wav'})
```
`start()` without a name opens the prompt unless `autoplay` or `prompt:false`. An autoplay started through the service returns control by itself; pass `autoReturn:false` to show the closing choice. `renderAudio` returns a 16-bit WAV `ArrayBuffer` with `.stats`, like `audio.renderOffline`.
Events in: `letter:play`, `letter:exit`. Out: `letter:start`, `letter:end`, `letter:stop`. Stat: `extraParticles_letter`.

## Recording
```
node tools/capture.mjs --params "letter&hold&name=Ada&t=reveal:18" --out captures/letter/x.jpg
node tools/capture.mjs --eval "await h.service('letter').renderAudio({from:98,duration:20,save:'letter/a.wav'}); await h.service('letter').start({autoplay:true,hold:true,t:98})" \
  --script "h.service('letter').seek(98+time)" --duration 20 --fps 30 --video captures/letter/a.mp4
ffmpeg -i a.mp4 -i a.wav -c:v copy -c:a aac -shortest out.mp4
```
Add `&prompts` or `prompts:true` to include the interaction prompts. `captures/letter/soundtrack.wav` is the full track and `clip_reveal.mp4` a scored sample recorded before the polish pass.

## Approximated
- The city is a baked panorama with slight parallax, not geometry.
- No hands are shown; the envelope and letter float.
- The flap and seal sit on the same face as the name so both read in one shot.
- Handwriting uses installed system fonts (Monotype Corsiva, STKaiti, with fallbacks). Stroke order is inferred from glyph shapes.
- The stage has its own forward lighting, matched by eye to the world's exposure.
- The boat travels in a straight line toward the castle from a point past the plan's reveal index.
- Companion boats, meteors and the creatures' flyby run on world time and are not seek-exact.

## Missing
- No entry in gameplay's own menu yet (requested in `docs/requests/letter.md`; planned for integration).
- No gamepad or touch-specific controls.
- The soundtrack was checked by measurement only, not by ear.

## Cost
- Idle: about 1 ms at load and under 0.01 ms CPU per frame. Assets are built on first start (typically 3–8 s) and released three minutes after leaving.
- Active, 1080p with castle, terrain and water on a quiet GPU: 2–5.5 ms GPU for the whole frame, under 0.2 ms CPU, roughly 400 MB VRAM. The room is about 105k triangles and the owl body about 75k. After the polish pass the letter's own passes measured roughly 0.3–1.3 ms at 1080p.
- Offline audio: about 20 s for the full track. Integrated loudness about -20 LUFS, range about 14 LU.

## Verification
- `node tools/capture.mjs --modules gameplay-letter --strict --eval @tmp/letter/selftest.js`: sweeps the whole timeline without castle or water, checks seeking, playback, exact state restoration, offline audio and disposal.
- `node tmp/letter/live.mjs <modules> 1`: a real-time run in a normal browser session with trusted input, alongside gameplay, audio, cinematics, castle, terrain, water, magic and creatures. All checks passed with no engine errors: every launch path, a Chinese name, walking to the window, all three gates, replay, return, exit by `Esc` and by holding a key, automatic continuation, and identical state before and after.
- Full-world stills of every major beat are in `captures/letter/`, with no errors reported. Frames from before the polish pass are in `captures/letter/before/`; `18`–`20` are new views of the page current, the gap before the lantern and the closed fog.
- After the polish pass the self-test passed again with prewarm enabled. The full live run above predates that pass; live playback through the unmaking and reveal was rerun with sound.
- The new castle was already published in `src/modules/castle` during this work, so framing was checked against it. The old placeholder castle was no longer available to test.

## Known issues
- The envelope held by its corner still covers a little of the lower facial disc.
- The lantern's post crosses behind the letter while reading.
- No single repeatable cause was found for the hitch around the reveal. The stalls measured were first use of the fog in the reflection view (about 23 ms), a burst of audio samples arriving from the worker (about 80 ms) and work in the `creatures` module; prewarm targets these. Other stalls moved between runs while other work shared the GPU, so the improvement could not be measured cleanly.
- Starting from inside the Room of Requirement has a guard for its view mask but was not tested.
- If the browser blocks audio until a gesture, sound joins at the first key or click.
